'use strict';
/* Brain — MCP memory server for agents.
   No dependencies. JSON-RPC 2.0 over HTTP (/mcp).
   Auth: genuinely verified EIP-191 signature -> random key per wallet.
   Hardened: per-IP rate limit, body limit, MCP session, optional SSE. */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');
const { recoverAddress } = require('./verify');
const usage = require('./usage');
const PRICE_PER_CONNECTION = Number(process.env.BRAIN_PRICE || 100);
const discover = require('./discover');

/* safety net: a malformed request must not take the service down.
   If something escapes, we exit and systemd (Restart=always) starts clean:
   sessions are signed tokens and payments live in data/paid.json, so a
   restart loses neither sessions nor payments in progress. */
process.on('unhandledRejection', e => {
  console.error('FATAL unhandledRejection:', (e && e.stack) || e);
  process.exit(1);
});
process.on('uncaughtException', e => {
  console.error('FATAL uncaughtException:', (e && e.stack) || e);
  process.exit(1);
});

const PORT = Number(process.env.PORT || 8741);
const HOST = process.env.HOST || '127.0.0.1';
const SECRET = process.env.PONS_SECRET || '';
const SLUG_TOKEN = process.env.PONS_SLUG || '';   // header that only nginx adds on /<slug>/
const BASE = process.env.PONS_BASE || `http://${HOST}:${PORT}`;
const KEYS = path.join(__dirname, 'data', 'keys.json');
const PAID = path.join(__dirname, 'data', 'paid.json');
const MAX_BODY = 512 * 1024;
const SESSION_TTL = 30 * 60 * 1000;               // 30 min per connection session
const MIN_RATIO = Math.min(1, Math.max(0.5, Number(process.env.BRAIN_MIN_RATIO || 1)));

/* only these files are served over HTTP: the server code is NOT public */
const STATIC = new Set([
  'app.js', 'orbs.js', 'app.css',
  'bg.webp', 'og.png', 'favicon.ico', 'favicon.png', 'favicon-32.png', 'icon-180.png'
]);


if (!SECRET) { console.error('FATAL: PONS_SECRET not configured'); process.exit(1); }
if (!fs.existsSync(path.dirname(KEYS))) fs.mkdirSync(path.dirname(KEYS), { recursive: true, mode: 0o700 });

const n = store.load();
const totalFacts = () => store.mem().length;

/* --- keys ------------------------------------------------------------- */
function loadKeys() { try { return JSON.parse(fs.readFileSync(KEYS, 'utf8')); } catch { return {}; } }
function saveKeys(k) {
  const tmp = KEYS + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(k), { mode: 0o600 });
  fs.renameSync(tmp, KEYS);
}
let keys = loadKeys();
try { fs.chmodSync(KEYS, 0o600); } catch {}

/* --- used payments: one transaction = one connection -------------------
   paid.json stores { tx_hash: { address, key_hash, at } }. If the same payment
   is claimed again from the same wallet the key is ROTATED (the previous one
   is revoked and a new one is issued): there is still a single connection per
   payment, but a client that lost the response does not lose its money. */
function loadPaid() { try { return JSON.parse(fs.readFileSync(PAID, 'utf8')); } catch { return {}; } }
function savePaid(p) {
  const tmp = PAID + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(p), { mode: 0o600 });
  fs.renameSync(tmp, PAID);
}
let paidTx = loadPaid();


async function rpcCall(method, params = []) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 10000);
  try {
    const res = await fetch(process.env.RH_RPC || 'https://rpc.mainnet.chain.robinhood.com', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: ac.signal
    });
    const j = await res.json();
    if (j.error) throw new Error(j.error.message || 'rpc error');
    return j.result;
  } finally { clearTimeout(t); }
}

const keyHash = k => crypto.createHash('sha256').update(String(k)).digest('hex');

/** paid agent connections a wallet holds (one key = one connection) */
function connCount(addr) {
  if (!addr) return 0;
  let n = 0;
  for (const k of Object.keys(keys)) {
    const r = keys[k];
    if (r && r.address === addr && !(r.exp && Date.now() > r.exp)) n++;
  }
  return n;
}

/** total live agent connections (all wallets) */
function totalConn() {
  let n = 0;
  for (const k of Object.keys(keys)) {
    const r = keys[k];
    if (r && !(r.exp && Date.now() > r.exp)) n++;
  }
  return n;
}

function owner(req) {
  const h = req.headers.authorization || '';
  const k = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!k) return null;
  const rec = keys[keyHash(k)];
  if (!rec) return null;
  if (rec.exp && Date.now() > rec.exp) return null;
  return rec.address;
}

/* key sent but invalid or expired */
function badKey(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return false;
  const rec = keys[keyHash(h.slice(7).trim())];
  return !rec || (rec.exp && Date.now() > rec.exp);
}

/* --- sessions: signed token (HMAC), expires and survives a restart ------
   They used to be a Map in RAM: after a restart the payer lost the session and
   with it the ability to claim their payment. */
const b64u = b => Buffer.from(b).toString('base64url');

function newSession(address) {
  const body = b64u(JSON.stringify({ a: address, e: Date.now() + SESSION_TTL }));
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return body + '.' + mac;
}

function readSession(sid) {
  const parts = String(sid || '').split('.');
  if (parts.length !== 2) return null;
  const [body, mac] = parts;
  const want = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (mac.length !== want.length) return null;
  try { if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return null; } catch { return null; }
  let o;
  try { o = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
  if (!o || !/^0x[0-9a-f]{40}$/.test(String(o.a || '')) || !(Number(o.e) > Date.now())) return null;
  return { address: o.a, exp: Number(o.e) };
}

const buckets = new Map();
function limited(ip, route, max) {
  const now = Date.now();
  const key = route + '|' + ip;
  let b = buckets.get(key);
  if (!b || now - b.ts > 60000) { b = { n: 0, ts: now }; buckets.set(key, b); }
  b.n++;
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (now - v.ts > 120000) buckets.delete(k);
  }
  return b.n > max;
}

/* --- MCP tools --------------------------------------------------------- */
const TOOLS = [
  {
    name: 'remember',
    description: 'Store an atomic fact about the user or the project. Facts, not conversations: one sentence per call.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'The fact, in one sentence. Ex: "Prefers TypeScript over JavaScript".' },
        tags: { type: 'array', items: { type: 'string' } },
        weight: { type: 'number', description: 'Importance 0.2–3. Default 1.' },
        raw_bytes: { type: 'number', description: 'Bytes of the original text this fact came from (used to measure compression).' }
      },
      required: ['text']
    }
  },
  {
    name: 'recall',
    description: 'Retrieve the most relevant facts for a query.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string' }, k: { type: 'number', description: '1–20. Default 8.' } },
      required: ['query']
    }
  },
  { name: 'forget', description: 'Delete a fact by id.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  { name: 'memories_list', description: 'List stored facts, newest first.', inputSchema: { type: 'object', properties: { limit: { type: 'number' } } } }
];

function callTool(name, args, who) {
  const t0 = process.hrtime.bigint();
  const a = (args && typeof args === 'object' && !Array.isArray(args)) ? args : {};
  const textOf = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  let payload;

  if (name === 'remember') {
    const text = textOf(a.text, 2000);
    if (text.trim().length < 3) throw new Error('text required (3-2000 chars)');
    const tags = Array.isArray(a.tags) ? a.tags.filter(t => typeof t === 'string').slice(0, 8) : [];
    const weight = Number.isFinite(Number(a.weight)) ? Math.min(3, Math.max(0.2, Number(a.weight))) : 1;
    /* the owner is ALWAYS the authenticated wallet: arguments cannot override it */
    payload = { ok: true, ...store.add({ ...a, text, tags, weight, owner: who }) };
  } else if (name === 'recall') {
    const query = textOf(a.query, 500);
    if (!query.trim()) throw new Error('query required');
    payload = { memories: store.recall(who, query, Math.min(20, Math.max(1, Number(a.k) || 8))) };
  } else if (name === 'forget') {
    const id = textOf(a.id, 64);
    if (!id) throw new Error('id required');
    payload = { ok: store.remove(id, who) };
  } else if (name === 'memories_list') {
    payload = { items: store.mem().filter(m => m.owner === who).slice(-Math.min(200, Math.max(1, Number(a.limit) || 50))).reverse() };
  } else throw new Error('unknown tool: ' + name);

  return { payload, ms: Number(process.hrtime.bigint() - t0) / 1e6 };
}

function rpc(req, who) {
  const { id = null, method, params = {} } = req;
  const ok = result => ({ jsonrpc: '2.0', id, result });
  const err = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  const p = (params && typeof params === 'object' && !Array.isArray(params)) ? params : {};

  if (method === 'initialize') {
    return ok({
      protocolVersion: '2025-06-18',
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'brain', version: '0.2.0' },
      instructions: 'Permanent memory. Use remember to store atomic facts and recall before answering anything about the user.'
    });
  }
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: TOOLS });
  if (method === 'resources/list') return ok({ resources: [] });
  if (method === 'prompts/list') return ok({ prompts: [] });
  if (method === 'tools/call') {
    if (!who) return err(-32003, 'payment required: connect an agent with 100 $BRAIN');
    try {
      const { payload } = callTool(p.name, p.arguments || {}, who);
      return ok({ content: [{ type: 'text', text: JSON.stringify(payload) }] });
    } catch (e) {
      const code = /^(unknown tool|text required|query required|id required)/.test(e.message) ? -32602 : -32603;
      return err(code, e.message);
    }
  }
  return err(-32601, 'method not found: ' + method);
}

/* --- static ------------------------------------------------------------ */
const MIME = {
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.css': 'text/css', '.js': 'text/javascript'
};

function serveFile(req, res, file) {
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  const size = fs.statSync(file).size;
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const ext = path.extname(file).toLowerCase();
  const cache = (ext === '.js' || ext === '.css') ? 'no-cache' : 'public, max-age=86400';
  const head = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': cache, 'x-content-type-options': 'nosniff' };
  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    let start = m && m[1] ? parseInt(m[1], 10) : 0;
    let end = m && m[2] ? parseInt(m[2], 10) : size - 1;
    if (!m || start >= size || start > end) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
    end = Math.min(end, size - 1);
    res.writeHead(206, { ...head, 'content-length': end - start + 1, 'content-range': `bytes ${start}-${end}/${size}` });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...head, 'content-length': size });
  fs.createReadStream(file).pipe(res);
}

/* --- server ------------------------------------------------------------ */
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const ip = String(req.headers['x-real-ip'] || req.socket.remoteAddress || '?').trim();

  const send = (code, obj, type = 'application/json', extra = {}) => {
    if (res.headersSent) return;
    res.writeHead(code, {
      'content-type': type,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      ...extra
    });
    res.end(typeof obj === 'string' ? obj : JSON.stringify(obj));
  };

  if (req.method === 'OPTIONS') {
    if (url.pathname === '/mcp') {
      return send(204, '', 'text/plain', {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'authorization, content-type, mcp-session-id, accept',
        'access-control-expose-headers': 'mcp-session-id',
        'access-control-max-age': '86400'
      });
    }
    return send(204, '');
  }

  let body = '', bodyBytes = 0, tooBig = false;
  const declared = Number(req.headers['content-length'] || 0);
  if (declared > MAX_BODY) return send(413, { error: 'payload too large' });
  req.on('data', c => {
    if (tooBig) return;
    bodyBytes += c.length;
    body += c;
    if (bodyBytes > MAX_BODY) { tooBig = true; body = ''; }
  });
  req.on('end', async () => {
    if (tooBig) return send(413, { error: 'payload too large' });

    let json = null;
    try { json = body ? JSON.parse(body) : null; } catch {}

    if (url.pathname === '/health') return send(200, { ok: true, memories: totalFacts(), uptime: process.uptime() | 0, usage: { ...usage.totals(), connections: totalConn() } });

    if (url.pathname === '/unlock' && req.method === 'POST') {
      if (limited(ip, 'unlock', 10)) return send(429, { error: 'too many requests' });
      if (!json || typeof json !== 'object') return send(400, { error: 'json body required' });
      const { session, tx_hash } = json;
      const s0 = readSession(session);
      if (!s0) return send(401, { error: 'session expired or unknown — sign again with the same wallet and post the same tx_hash' });
      if (!/^0x[0-9a-fA-F]{64}$/.test(String(tx_hash || ''))) return send(400, { error: 'tx_hash required' });

      const d = await discover.resolve();
      if (!d.ready || !d.token) return send(400, { error: 'token not deployed yet' });
      try {
        const rec = await rpcCall('eth_getTransactionReceipt', [tx_hash]);
        if (!rec || !rec.blockNumber) return send(409, { error: 'transaction pending or unknown' });
        if (String(rec.status) !== '0x1') return send(400, { error: 'transaction failed' });

        if (String(rec.to || '').toLowerCase() !== d.token) return send(400, { error: 'not a token transfer' });

        const T = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
        let paid = 0n;
        for (const l of rec.logs || []) {
          if (l.removed) continue;
          if (String(l.address || '').toLowerCase() !== d.token) continue;
          if (!l.topics || String(l.topics[0] || '').toLowerCase() !== T) continue;
          if (!/^0x[0-9a-fA-F]{64}$/.test(String(l.data || ''))) continue;
          if ('0x' + String(l.topics[1] || '').slice(26).toLowerCase() !== s0.address) continue;
          if ('0x' + String(l.topics[2] || '').slice(26).toLowerCase() !== d.treasury) continue;
          paid += BigInt(l.data);
        }
        if (paid <= 0n) return send(400, { error: 'no transfer to the treasury found' });

        /* amount using the token's real decimals (we do not assume 18) */
        const dec = Number.isInteger(d.decimals) ? d.decimals : 18;
        if (dec < 0 || dec > 36) return send(500, { error: 'token decimals unavailable' });
        const unit = 10n ** BigInt(dec);
        let need = BigInt(Math.round(PRICE_PER_CONNECTION)) * unit;
        if (MIN_RATIO < 1) need = (need * BigInt(Math.round(MIN_RATIO * 1000))) / 1000n;
        if (paid < need) {
          return send(400, {
            error: 'payment below the connection price',
            paid: Number(paid) / Number(unit),
            required: PRICE_PER_CONNECTION
          });
        }

        /* one transaction = one connection. If the same payer claims it again
           (lost the response, closed the tab, the RPC failed), the key is ROTATED:
           the previous one is revoked and there is still a single connection per payment. */
        const txKey = String(tx_hash).toLowerCase();
        const prev = paidTx[txKey];
        if (prev && prev.address && prev.address !== s0.address) {
          return send(409, { error: 'this payment belongs to another wallet' });
        }
        if (prev && prev.key_hash && keys[prev.key_hash]) delete keys[prev.key_hash];

        const key = crypto.randomBytes(32).toString('hex');
        const kh = keyHash(key);
        /* one-time payment: the key does NOT expire. You pay again only if the key is lost
           (the server stores only its SHA-256, no recovery is possible). */
        keys[kh] = { address: s0.address, at: new Date().toISOString(), exp: null, paid_wei: String(paid), tx: txKey };
        saveKeys(keys);
        paidTx[txKey] = { address: s0.address, key_hash: kh, at: new Date().toISOString(), paid_wei: String(paid) };
        savePaid(paidTx);
        return send(200, {
          key, address: s0.address, paid: Number(paid) / Number(unit), expires: null,
          rotated: !!prev
        }, 'application/json', { 'cache-control': 'no-store' });
      } catch (e) {
        console.error('unlock: failed to verify the chain:', e && e.message);
        return send(502, { error: 'could not verify the payment right now — try again in a few seconds' });
      }
    }

    if (url.pathname === '/config') {
      if (limited(ip, 'config', 60)) return send(429, { error: 'too many requests' });
      const d = await discover.resolve();
      return send(200, {
        token: d.token,
        treasury: d.treasury,
        ready: d.ready,
        source: d.source,
        price_per_connection: PRICE_PER_CONNECTION,
        pay_asset: 'BRAIN',
        chain_id: d.chain_id,
        decimals: d.decimals
      }, 'application/json', { 'cache-control': 'no-store' });
    }

    /* ---- signature auth ---- */
    if (url.pathname === '/auth' && req.method === 'POST') {
      if (limited(ip, 'auth', 10)) return send(429, { error: 'too many requests' }, 'application/json', { 'retry-after': '60' });
      if (!json || typeof json !== 'object') return send(400, { error: 'json body required' });
      const { address, message, signature } = json;
      if (!address || !message || !signature) return send(400, { error: 'address, message and signature required' });
      if (!/^0x[0-9a-fA-F]{40}$/.test(String(address))) return send(400, { error: 'invalid address' });
      if (typeof message !== 'string' || typeof signature !== 'string') return send(400, { error: 'message and signature must be strings' });
      if (message.length > 400) return send(400, { error: 'message too long' });
      if (!message.toLowerCase().includes(String(address).toLowerCase())) {
        return send(400, { error: 'message must include the address' });
      }
      let recovered;
      try { recovered = recoverAddress(message, signature); }
      catch (e) { return send(400, { error: 'invalid signature: ' + e.message }); }
      if (recovered !== String(address).toLowerCase()) return send(401, { error: 'signature does not match address' });

      /* the panel does NOT hand out a key: it is only issued after payment (/unlock) */
      const sid = newSession(recovered);
      return send(200, {
        address: recovered,
        session: sid,
        key: null,
        free: false,
        locked: true,
        price_per_connection: PRICE_PER_CONNECTION,
        pay_asset: 'BRAIN',
        mcp: BASE + '/mcp'
      }, 'application/json', { 'cache-control': 'no-store' });
    }

    /* ---- panel API ---- */
    if (url.pathname.startsWith('/api/')) {
      if (limited(ip, 'api', 120)) return send(429, { error: 'too many requests' });
      const who = owner(req);
      if (!who) {
        return send(401, { error: 'unauthorized' }, 'application/json',
          { 'www-authenticate': 'Bearer realm="brain", error="invalid_token"', 'cache-control': 'no-store' });
      }
      if (url.pathname === '/api/memories' && req.method === 'GET') {
        return send(200, { items: store.mem().filter(m => m.owner === who).slice(-100).reverse(), stats: store.stats(who) }, 'application/json', { 'cache-control': 'no-store' });
      }
      if (url.pathname === '/api/memories' && req.method === 'DELETE') {
        return send(200, { ok: store.remove(url.searchParams.get('id'), who) }, 'application/json', { 'cache-control': 'no-store' });
      }
      if (url.pathname === '/api/stats') return send(200, store.stats(who), 'application/json', { 'cache-control': 'no-store' });
      if (url.pathname === '/api/usage') return send(200, { ...usage.stats(who), memories: store.stats(who).memories, bytes_stored: store.stats(who).bytes_stored, connections: connCount(who), quota: 50000, totals: { ...usage.totals(), connections: totalConn() } }, 'application/json', { 'cache-control': 'no-store' });
      return send(404, { error: 'not found' });
    }

    /* ---- MCP ---- */
    if (url.pathname === '/mcp') {
      const cors = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'mcp-session-id' };
      if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST', ...cors }); return res.end(); }
      if (limited(ip, 'mcp', 240)) return send(429, { error: 'too many requests' }, 'application/json', cors);
      const who = owner(req);
      if (who) usage.tick(who);

      /* key sent but invalid or expired: 401 so the client asks for credentials */
      if (badKey(req)) {
        return send(401, { error: 'invalid or expired key' }, 'application/json',
          { ...cors, 'www-authenticate': 'Bearer realm="brain", error="invalid_token"' });
      }
      if (!json) return send(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }, 'application/json', cors);
      if (typeof json !== 'object' || Array.isArray(json)) {
        return send(400, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'invalid request' } }, 'application/json', cors);
      }
      if (json.method && String(json.method).startsWith('notifications/')) { res.writeHead(202, cors); return res.end(); }

      /* payment verified on-chain: required to use the memory */
      if (json.method === 'tools/call' && !who) {
        return send(200, { jsonrpc: '2.0', id: json.id ?? null, error: { code: -32003, message: 'payment required: connect an agent with 100 $BRAIN' } }, 'application/json', cors);
      }

      const out = rpc(json, who);
      const wantsSSE = String(req.headers.accept || '').includes('text/event-stream');
      const headers = { ...cors };
      if (json.method === 'initialize') headers['mcp-session-id'] = crypto.randomUUID();
      if (wantsSSE) {
        const payload = `event: message\ndata: ${JSON.stringify(out)}\n\n`;
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', ...headers });
        return res.end(payload);
      }
      return send(200, out, 'application/json', headers);
    }

    /* ---- pages ---- */
    const html = { 'cache-control': 'no-store', 'x-frame-options': 'DENY',
      'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'self'; object-src 'none'; form-action 'none'; frame-ancestors 'none'" };

    /* ---- private page: served only on /app AND with the header that nginx injects
       on the secret slug. Without it, /memory/app does not exist for anyone. ---- */
    if (url.pathname === '/app') {
      if (SLUG_TOKEN && String(req.headers['x-brain-slug'] || '') !== SLUG_TOKEN) {
        return send(404, { error: 'not found' });
      }
      return send(200, fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8'), 'text/html; charset=utf-8', html);
    }

    /* ---- static: exact allowlist (the server code is NOT served) ---- */
    const st = /^\/([A-Za-z0-9._-]+\.[A-Za-z0-9]+)$/.exec(url.pathname);
    if (st && STATIC.has(st[1])) return serveFile(req, res, path.join(__dirname, st[1]));

    send(404, { error: 'not found' });
  });
});

server.headersTimeout = 20000;
server.requestTimeout = 20000;
server.keepAliveTimeout = 10000;

server.listen(PORT, HOST, () => {
  console.log(`brain :${PORT}  memories=${totalFacts()}  host=${HOST}`);
});
