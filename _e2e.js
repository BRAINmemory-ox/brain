'use strict';
/* End-to-end test against the public server:
   real signature -> /auth -> key -> /api and /mcp. */
const { recoverAddress, personalHash, _curve } = require('./verify');
const { keccak256 } = require('./keccak');
const { N, GX, GY, add, mul, inv, mod } = _curve;

const BASE = 'https://noxsecurity.tech/memory';

function addrFromPriv(d) {
  const Q = mul(d, [GX, GY]);
  const pub = Buffer.concat([
    Buffer.from(Q[0].toString(16).padStart(64, '0'), 'hex'),
    Buffer.from(Q[1].toString(16).padStart(64, '0'), 'hex')
  ]);
  return '0x' + keccak256(pub).subarray(12).toString('hex');
}

function sign(msg, d) {
  const e = BigInt('0x' + personalHash(msg).toString('hex'));
  const k = BigInt('0x' + require('crypto').randomBytes(32).toString('hex')) % N;
  const R = mul(k, [GX, GY]);
  const r = mod(R[0], N);
  const s = mod(inv(k, N) * (e + r * d), N);
  const v = Number(R[1] & 1n);
  return '0x' + r.toString(16).padStart(64, '0') + s.toString(16).padStart(64, '0') + v.toString(16).padStart(2, '0');
}

(async () => {
  const d = BigInt('0x' + require('crypto').randomBytes(31).toString('hex') + '1');
  const addr = addrFromPriv(d);
  const msg = `Brain\nwallet: ${addr}\nnonce: ${Date.now()}`;
  const sig = sign(msg, d);
  const out = { addr };

  const r1 = await fetch(BASE + '/auth', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ address: addr, message: msg, signature: sig }) });
  const j1 = await r1.json();
  out.auth_ok = r1.status; out.key = j1.key ? j1.key.slice(0, 10) + '…' : null;

  // signature with a DIFFERENT key: must be rejected
  const otra = BigInt('0x' + require('crypto').randomBytes(31).toString('hex') + '1');
  const r2 = await fetch(BASE + '/auth', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ address: addr, message: msg, signature: sign(msg, otra) }) });
  out.auth_suplantacion = r2.status;

  const H = { authorization: 'Bearer ' + j1.key, 'content-type': 'application/json' };
  const r3 = await fetch(BASE + '/mcp', { method: 'POST', headers: H,
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'remember', arguments: { text: 'Audit: test memory', raw_bytes: 4000 } } }) });
  out.remember = (await r3.json()).result ? 'ok' : 'failed';

  const r4 = await fetch(BASE + '/mcp', { method: 'POST', headers: H,
    body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'recall', arguments: { query: 'audit' } } }) });
  const j4 = await r4.json();
  out.recall = JSON.parse(j4.result.content[0].text).memories.length;

  const r5 = await fetch(BASE + '/api/memories', { headers: { authorization: 'Bearer ' + j1.key } });
  out.api = r5.status;

  const r6 = await fetch(BASE + '/api/memories?key=' + j1.key);
  out.api_query_key = r6.status;

  console.log(JSON.stringify(out, null, 2));
})();
