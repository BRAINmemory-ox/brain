'use strict';
/* $BRAIN token auto-discovery.
   The app does not need to be told anything by hand: as soon as a token exists
   (environment variable or data/deployed.json), it detects it, checks that there
   is code on the chain and adapts on its own.

   Priority:
     1. BRAIN_TOKEN from the environment
     2. data/deployed.json  {"token":"0x..."}
     3. nothing: the system keeps working as a product, with no on-chain charge */

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const { selector } = require('./keccak');

const FILE = path.join(__dirname, 'data', 'deployed.json');
const RPC = process.env.RH_RPC || 'https://rpc.mainnet.chain.robinhood.com';
const TTL = 60000;

let cache = { at: 0, cfg: null };
let inflight = null;   // deduplicates: N requests with a cold cache = 1 RPC query

/* JSON-RPC with node:http/https (no fetch: this way the process also exits cleanly
   when run as a standalone script, e.g. set-token.js) */
function rpc(method, params = []) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(RPC); } catch { return reject(new Error('bad RH_RPC')); }
    const mod = u.protocol === 'http:' ? http : https;
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params });
    const req = mod.request({
      hostname: u.hostname,
      port: u.port || (u.protocol === 'http:' ? 80 : 443),
      path: (u.pathname || '/') + (u.search || ''),
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }
    }, res => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', c => { data += c; });
      res.on('end', () => {
        try {
          const j = JSON.parse(data);
          if (j && j.error) return reject(new Error(j.error.message || 'rpc error'));
          resolve(j && j.result);
        } catch { reject(new Error('bad rpc response')); }
      });
    });
    req.setTimeout(8000, () => req.destroy(new Error('rpc timeout')));
    req.on('error', reject);
    req.end(body);
  });
}

const hasCode = async addr => {
  try { const c = await rpc('eth_getCode', [addr, 'latest']); return !!c && c !== '0x'; }
  catch { return false; }
};

const DEC_SEL = selector('decimals()');

/** token decimals; null if they cannot be read (18 is assumed, with a warning) */
async function decimalsOf(token) {
  try {
    const d = await rpc('eth_call', [{ to: token, data: DEC_SEL }, 'latest']);
    if (!d || d === '0x' || d.length < 3) return null;
    const n = Number(BigInt(d));
    return Number.isInteger(n) && n >= 0 && n <= 36 ? n : null;
  } catch { return null; }
}

/** chain id of the RPC: the wallet must be on that network in order to pay */
async function chainId() {
  try {
    const hex = await rpc('eth_chainId');
    return hex ? Number(BigInt(hex)) : null;
  } catch { return null; }
}

function readFile() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return null; }
}

/** Returns {token, decimals, ready, source, treasury, chain_id} and never throws. */
async function resolve(force = false) {
  if (!force && cache.cfg && Date.now() - cache.at < TTL) return cache.cfg;
  if (!force && inflight) return inflight;

  inflight = (async () => {
    let token = (process.env.BRAIN_TOKEN || '').toLowerCase() || null;
    let source = token ? 'env' : null;
    let decimals = Number.isInteger(Number(process.env.BRAIN_DECIMALS)) && process.env.BRAIN_DECIMALS !== ''
      ? Number(process.env.BRAIN_DECIMALS) : null;

    if (!token) {
      const f = readFile();
      if (f && f.token) {
        token = String(f.token).toLowerCase();
        source = 'deployed.json';
        if (Number.isInteger(f.decimals)) decimals = f.decimals;
      }
    }

    let okToken = false;
    if (token && /^0x[0-9a-f]{40}$/.test(token)) okToken = await hasCode(token);
    if (okToken && decimals === null) decimals = await decimalsOf(token);

    const cfg = {
      token: okToken ? token : null,
      decimals: okToken ? (decimals === null ? 18 : decimals) : null,
      ready: okToken,
      source,
      chain_id: await chainId(),
      treasury: (process.env.BRAIN_TREASURY || '0x0b0670906A8C4703F168d4c17D4249DF466810B8').toLowerCase()
    };
    cache = { at: Date.now(), cfg };
    inflight = null;
    return cfg;
  })();

  try { return await inflight; }
  catch { inflight = null; throw new Error('discover failed'); }
}

module.exports = { resolve, hasCode, rpc };
