'use strict';
/* _paytest.js — test bench for the charge, without touching production and without a real token.
 *
 *   node _paytest.js
 *
 * Starts a fake JSON-RPC on localhost and the real server in a temporary
 * directory pointing at that RPC, and runs the full flow:
 * sign -> /auth -> /unlock -> /mcp, plus the edge cases that matter.
 *
 * It exits with code 0 if everything passes, 1 if anything fails.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');

const SRC = __dirname;
const TMP = path.join(os.tmpdir(), 'brain-paytest-' + Date.now());
const RPCPORT = 8940;
const APPPORT = 8941;

const { keccak256 } = require(path.join(SRC, 'keccak'));
const { recoverAddress, personalHash, _curve } = require(path.join(SRC, 'verify'));
const { N, GX, GY, add, mul, inv, mod } = _curve;

/* ---------- test wallet: sign the way MetaMask would ---------- */
const priv = mod(BigInt('0x' + crypto.randomBytes(32).toString('hex')), N - 1n) + 1n;
const pub = mul(priv, [GX, GY]);
const wallet = '0x' + keccak256(Buffer.concat([
  Buffer.from(pub[0].toString(16).padStart(64, '0'), 'hex'),
  Buffer.from(pub[1].toString(16).padStart(64, '0'), 'hex')
])).subarray(12).toString('hex');

function sign(msg) {
  const e = BigInt('0x' + personalHash(msg).toString('hex'));
  const k = mod(BigInt('0x' + crypto.randomBytes(32).toString('hex')), N - 1n) + 1n;
  const R = mul(k, [GX, GY]);
  const r = mod(R[0], N);
  let s = mod(inv(k, N) * (e + r * priv), N);
  let v = Number(R[1] & 1n);
  if (s > N / 2n) { s = N - s; v ^= 1; }
  return '0x' + r.toString(16).padStart(64, '0') + s.toString(16).padStart(64, '0') + (27 + v).toString(16);
}

/* ---------- HTTP utilities ---------- */
function post(port, p, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = Buffer.from(JSON.stringify(body));
    const req = http.request({
      host: '127.0.0.1', port, path: p, method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': data.length, ...headers }
    }, res => {
      let out = '';
      res.setEncoding('utf8');
      res.on('data', c => { out += c; });
      res.on('end', () => {
        let j = null;
        try { j = out ? JSON.parse(out) : null; } catch { j = { raw: out }; }
        resolve({ status: res.statusCode, body: j });
      });
    });
    req.on('error', reject);
    req.end(data);
  });
}

const get = (port, p, headers = {}) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port, path: p, headers }, res => {
    let out = ''; res.setEncoding('utf8');
    res.on('data', c => { out += c; });
    res.on('end', () => { let j = null; try { j = JSON.parse(out); } catch {} resolve({ status: res.statusCode, body: j, raw: out }); });
  }).on('error', reject);
});

/* ---------- fake RPC ---------- */
const TOKEN = '0x' + '11'.repeat(20);
const TREASURY = '0x' + '22'.repeat(20);
const OTHER = '0x' + '33'.repeat(20);
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const DECIMALS = 18;

const pad = a => '0x' + a.toLowerCase().replace(/^0x/, '').padStart(64, '0');
const amountHex = n => BigInt(Math.round(n * 10 ** DECIMALS)).toString(16).padStart(64, '0');

const receipts = new Map();
function setTx(hash, { from, to = TREASURY, amount = 100, token = TOKEN, status = '0x1', contract = null }) {
  receipts.set(hash.toLowerCase(), {
    blockNumber: '0x1', status, to: contract || token, from,
    logs: [{
      address: token, removed: false,
      topics: [TRANSFER, pad(from), pad(to)],
      data: '0x' + amountHex(amount)
    }]
  });
}
const txHash = n => '0x' + n.toString(16).padStart(64, 'a');

const rpcServer = http.createServer((req, res) => {
  let body = '';
  req.on('data', c => { body += c; });
  req.on('end', () => {
    let j = {};
    try { j = JSON.parse(body); } catch {}
    const method = j.method, params = j.params || [];
    let result = null;
    if (method === 'eth_getCode') result = '0x6080604052';
    else if (method === 'eth_blockNumber') result = '0x1';
    else if (method === 'eth_chainId') result = '0x1234';
    else if (method === 'eth_getTransactionReceipt') result = receipts.get(String(params[0] || '').toLowerCase()) || null;
    else if (method === 'eth_call') {
      const data = String((params[0] || {}).data || '');
      if (data.startsWith('0x313ce567')) result = '0x' + '00'.repeat(31) + DECIMALS.toString(16).padStart(2, '0'); // decimals()
      else result = '0x' + '00'.repeat(32);
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ jsonrpc: '2.0', id: j.id ?? 1, result }));
  });
});

/* ---------- starting the real server in a temporary directory ---------- */
function copyApp() {
  fs.mkdirSync(TMP, { recursive: true });
  for (const f of ['server.js', 'store.js', 'verify.js', 'keccak.js', 'usage.js', 'discover.js', 'page.html', 'app.js', 'app.css', 'orbs.js']) {
    fs.copyFileSync(path.join(SRC, f), path.join(TMP, f));
  }
}

let failures = 0, passes = 0;
function check(name, cond, detail = '') {
  if (cond) { passes++; console.log('  OK   ' + name); }
  else { failures++; console.log('  FAIL ' + name + (detail ? '  -> ' + detail : '')); }
}

let app = null, appLog = '';
const SLUG = 'test-slug-123';

function startApp(env = {}) {
  app = spawn(process.execPath, ['server.js'], {
    cwd: TMP,
    env: {
      ...process.env,
      PORT: String(APPPORT), HOST: '127.0.0.1', PONS_SECRET: 'test-secret',
      PONS_SLUG: SLUG,
      BRAIN_TOKEN: TOKEN, BRAIN_TREASURY: TREASURY, BRAIN_PRICE: '100',
      RH_RPC: 'http://127.0.0.1:' + RPCPORT,
      ...env
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  app.stdout.on('data', d => { appLog += d; });
  app.stderr.on('data', d => { appLog += d; });
}

async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try { const h = await get(APPPORT, '/health'); if (h.status === 200) return true; } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  return false;
}

(async () => {
  const probe = 'Brain\nwallet: ' + wallet + '\nnonce: 1-1';
  if (recoverAddress(probe, sign(probe)) !== wallet.toLowerCase()) {
    console.error('FATAL: the test bench does not sign correctly');
    process.exit(1);
  }

  copyApp();
  await new Promise(r => rpcServer.listen(RPCPORT, '127.0.0.1', r));
  startApp();
  const up = await waitUp();
  const stop = () => { try { app.kill(); } catch {} };

  try {
    if (!up) throw new Error('the test server did not start: ' + appLog);

    console.log('\n[1] configuration, health and surface');
    const cfg = await get(APPPORT, '/config');
    check('/config 200', cfg.status === 200, cfg.status);
    check('token detected', cfg.body.token === TOKEN, JSON.stringify(cfg.body.token));
    check('token decimals read', cfg.body.decimals === DECIMALS, JSON.stringify(cfg.body.decimals));
    check('chain_id from the RPC', cfg.body.chain_id === 4660, JSON.stringify(cfg.body.chain_id));
    check('price 100 / BRAIN', cfg.body.price_per_connection === 100 && cfg.body.pay_asset === 'BRAIN');
    const h0 = await get(APPPORT, '/health');
    check('/health 200', h0.status === 200);

    console.log('\n[2] the server code is NOT served over HTTP');
    for (const f of ['server.js', 'discover.js', 'verify.js', 'keccak.js', 'store.js', 'usage.js', 'set-token.js', 'page.html']) {
      const r = await get(APPPORT, '/' + f);
      check('/' + f + ' -> 404', r.status === 404, r.status);
    }
    const okJs = await get(APPPORT, '/app.js');
    check('/app.js -> 200 (it is served)', okJs.status === 200, okJs.status);

    console.log('\n[3] the page requires the slug header');
    const noSlug = await get(APPPORT, '/app');
    check('/app without header -> 404', noSlug.status === 404, noSlug.status);
    const withSlug = await get(APPPORT, '/app', { 'x-brain-slug': SLUG });
    check('/app with header -> 200', withSlug.status === 200 && /We came to give AI/.test(withSlug.raw), withSlug.status);

    console.log('\n[4] connecting a wallet is free and gives no key');
    const msg = 'Brain\nwallet: ' + wallet + '\nnonce: 9-9';
    const auth = await post(APPPORT, '/auth', { address: wallet, message: msg, signature: sign(msg) });
    check('/auth 200', auth.status === 200, auth.status);
    check('session issued', !!auth.body.session);
    check('key is null', auth.body.key === null);
    const session = auth.body.session;

    console.log('\n[5] a fake signature does not get in');
    const msgOther = 'Brain\nwallet: ' + OTHER + '\nnonce: 9-9';
    const bad = await post(APPPORT, '/auth', { address: OTHER, message: msgOther, signature: sign(msgOther) });
    check('signature from another wallet -> 401', bad.status === 401, bad.status);
    const malleable = sign(msg).replace(/^0x/, '');
    const hiS = '0x' + malleable.slice(0, 64) + 'f'.repeat(64) + '1b';
    const badSig = await post(APPPORT, '/auth', { address: wallet, message: msg, signature: hiS });
    check('malleable/garbage signature -> 400', badSig.status === 400, badSig.status);

    console.log('\n[6] the correct payment issues a key');
    const txOk = txHash(1);
    setTx(txOk, { from: wallet });
    const un1 = await post(APPPORT, '/unlock', { session, tx_hash: txOk });
    check('/unlock 200', un1.status === 200, JSON.stringify(un1.body));
    check('64-hex key', typeof un1.body.key === 'string' && un1.body.key.length === 64);
    check('no expiry', un1.body.expires === null);
    check('not rotated on first use', un1.body.rotated === false, JSON.stringify(un1.body.rotated));
    const key = un1.body.key;

    console.log('\n[7] one transaction = one connection (claim with rotation)');
    const un2 = await post(APPPORT, '/unlock', { session, tx_hash: txOk });
    check('claim -> 200 with a new key', un2.status === 200 && un2.body.key && un2.body.key !== key, JSON.stringify(un2.body).slice(0, 100));
    check('marked as rotated', un2.body.rotated === true);
    const oldKey = await post(APPPORT, '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { authorization: 'Bearer ' + key });
    check('the previous key is revoked -> 401', oldKey.status === 401, oldKey.status);
    const key2 = un2.body.key;
    const newKey = await post(APPPORT, '/mcp', { jsonrpc: '2.0', id: 2, method: 'tools/list' }, { authorization: 'Bearer ' + key2 });
    check('the new key works -> 200', newKey.status === 200, newKey.status);
    const meter0 = await post(APPPORT, '/api/usage', {}, { authorization: 'Bearer ' + key2 });
    check('there is still 1 connection', meter0.body.connections === 1, JSON.stringify(meter0.body.connections));

    console.log('\n[8] the owner cannot be forged from arguments');
    const inject = await post(APPPORT, '/mcp', {
      jsonrpc: '2.0', id: 3, method: 'tools/call',
      params: { name: 'remember', arguments: { text: 'fact injected into another wallet', owner: OTHER } }
    }, { authorization: 'Bearer ' + key2 });
    check('remember with a foreign owner does not fail', !!(inject.body && inject.body.result), JSON.stringify(inject.body).slice(0, 120));
    const mineList = await post(APPPORT, '/mcp', { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'memories_list', arguments: {} } }, { authorization: 'Bearer ' + key2 });
    check('the fact stays in the authenticated wallet', JSON.stringify(mineList.body).includes('fact injected'));
    const facts = await get(APPPORT, '/health');
    check('the /health counter does grow', facts.body.memories >= 1, JSON.stringify(facts.body.memories));

    console.log('\n[9] invalid payments');
    const s2 = (await post(APPPORT, '/auth', { address: wallet, message: msg, signature: sign(msg) })).body.session;
    const cases = [
      ['amount 99', { from: wallet, amount: 99 }, txHash(2)],
      ['destination that is not the treasury', { from: wallet, to: OTHER }, txHash(3)],
      ['pays another wallet', { from: OTHER }, txHash(4)],
      ['failed transaction', { from: wallet, status: '0x0' }, txHash(5)],
      ['non-existent tx', null, txHash(6)],
      ['transfer from another token', { from: wallet, token: OTHER, contract: OTHER }, txHash(7)]
    ];
    for (const [label, spec, hash] of cases) {
      if (spec) setTx(hash, spec);
      const r = await post(APPPORT, '/unlock', { session: s2, tx_hash: hash });
      check(label + ' -> rejected', r.status >= 400, 'status ' + r.status + ' ' + JSON.stringify(r.body));
    }
    const noSession = await post(APPPORT, '/unlock', { session: 'invented', tx_hash: txHash(2) });
    check('invented session -> 401', noSession.status === 401, noSession.status);

    console.log('\n[10] the session survives a service restart');
    stop();
    await new Promise(r => setTimeout(r, 400));
    startApp();
    check('service restarted', await waitUp());
    const txAfter = txHash(8);
    setTx(txAfter, { from: wallet });
    const unAfter = await post(APPPORT, '/unlock', { session: s2, tx_hash: txAfter });
    check('same session after restart -> 200', unAfter.status === 200, JSON.stringify(unAfter.body).slice(0, 120));
    check('key issued after the restart', typeof unAfter.body.key === 'string');

    console.log('\n[11] the paywall on /mcp');
    const sinClave = await post(APPPORT, '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'recall', arguments: { query: 'x' } } });
    check('without key -> -32003', sinClave.body.error && sinClave.body.error.code === -32003, JSON.stringify(sinClave.body));
    const keyMala = await post(APPPORT, '/mcp', { jsonrpc: '2.0', id: 4, method: 'tools/list' }, { authorization: 'Bearer ' + 'f'.repeat(64) });
    check('invented key -> 401', keyMala.status === 401, keyMala.status);
    const k3 = unAfter.body.key;
    const rec = await post(APPPORT, '/mcp', { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'recall', arguments: { query: 'injected' } } }, { authorization: 'Bearer ' + k3 });
    check('with key -> recall works', JSON.stringify(rec.body).includes('fact injected'));
    const badArgs = await post(APPPORT, '/mcp', { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'remember', arguments: { text: 12345 } } }, { authorization: 'Bearer ' + k3 });
    check('remember without valid text -> -32602', badArgs.body.error && badArgs.body.error.code === -32602, JSON.stringify(badArgs.body).slice(0, 120));

    console.log('\n[12] protocol and weird bodies');
    const init = await post(APPPORT, '/mcp', { jsonrpc: '2.0', id: 7, method: 'initialize', params: { protocolVersion: '1999-01-01' } });
    check('initialize does not echo an invented version', init.body.result.protocolVersion === '2025-06-18', init.body.result.protocolVersion);
    const num = await post(APPPORT, '/mcp', 5);
    check('JSON that is not an object -> -32600', num.body.error && num.body.error.code === -32600, JSON.stringify(num.body));
    const batch = await post(APPPORT, '/mcp', [{ jsonrpc: '2.0', id: 1, method: 'ping' }]);
    check('batch -> -32600', batch.body.error && batch.body.error.code === -32600, JSON.stringify(batch.body).slice(0, 80));

    console.log('\n[13] token with fee-on-transfer: configurable tolerance');
    stop();
    await new Promise(r => setTimeout(r, 400));
    startApp({ BRAIN_MIN_RATIO: '0.97' });
    check('service with 97% tolerance', await waitUp());
    const sFee = (await post(APPPORT, '/auth', { address: wallet, message: msg, signature: sign(msg) })).body.session;
    const txFee = txHash(9);
    setTx(txFee, { from: wallet, amount: 97 });
    const okFee = await post(APPPORT, '/unlock', { session: sFee, tx_hash: txFee });
    check('97 of 100 with ratio 0.97 -> accepted', okFee.status === 200, okFee.status + ' ' + JSON.stringify(okFee.body).slice(0, 90));
    const txLow = txHash(10);
    setTx(txLow, { from: wallet, amount: 96 });
    const lowFee = await post(APPPORT, '/unlock', { session: sFee, tx_hash: txLow });
    check('96 of 100 with ratio 0.97 -> rejected', lowFee.status === 400, lowFee.status);
  } catch (e) {
    failures++;
    console.log('EXCEPTION: ' + e.message);
  } finally {
    stop();
    rpcServer.close();
    await new Promise(r => setTimeout(r, 300));
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch {}
    console.log('\n---------------------------------------------');
    console.log(`  ${passes} passed · ${failures} failed`);
    if (failures) console.log('\n--- server log ---\n' + appLog.slice(-2000));
    console.log('---------------------------------------------');
    process.exitCode = failures ? 1 : 0;
  }
})();
