'use strict';
/* End-to-end test against a server already running on :8741 */
const BASE = process.env.PONS_BASE || 'http://127.0.0.1:8741';

const post = (p, b, h = {}) => fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) }).then(r => r.json());
const get = (p, h = {}) => fetch(BASE + p, { headers: h }).then(r => r.json());

(async () => {
  const out = {};
  out.health = await get('/health');

  const auth = await post('/auth', { signature: 'test-signature-' + Date.now(), address: '0xabc0000000000000000000000000000000000def' });
  out.auth = { key_len: auth.key && auth.key.length, mcp: auth.mcp };
  const H = { authorization: 'Bearer ' + auth.key };

  out.initialize = await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, H);
  out.tools = (await post('/mcp', { jsonrpc: '2.0', id: 2, method: 'tools/list' }, H)).result.tools.map(t => t.name);

  const HECHOS = [
    'Prefers TypeScript over JavaScript',
    'Is building the ponsfamily ecosystem',
    'Ruled out using ORBIO as a pair because it has almost no volume',
    'His three tokens are called NOX, TALK and SCRAPT',
    'Only accepts pairs in ETH because the rest of the board does not use them',
    'The deployment VPS is Hostinger and uses nginx with a prefix per app',
    'Does not want a new backend: prefers reading the chain from the client',
    'His wallet has 0.105 ETH available',
    'The Pons curve graduates at 4.2 ETH',
    'The creator charges 3% tax plus 0.75% of the curve fee',
    'Works at night and publishes the launches between 22:00 and 04:00',
    'Hates generic plans without verifiable numbers'
  ];
  let ok = 0;
  for (const h of HECHOS) {
    const r = await post('/mcp', { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'remember', arguments: { text: h, raw_bytes: 2400 } } }, H);
    if (r.result) ok++;
  }
  out.remembered = ok;

  // real recall latency
  const qs = ['available pairs', 'launched tokens', 'how much the creator charges', 'orbio volume', 'new backend', 'deployment', 'curve', 'wallet', 'publishes the launches', 'plans'];
  const times = [];
  let lastRecall = null;
  for (let i = 0; i < 200; i++) {
    const q = qs[i % qs.length];
    const t0 = performance.now();
    const r = await post('/mcp', { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'recall', arguments: { query: q, k: 3 } } }, H);
    times.push(performance.now() - t0);
    if (i === 0) lastRecall = JSON.parse(r.result.content[0].text);
  }
  times.sort((a, b) => a - b);
  out.recall = {
    p50_ms: +times[100].toFixed(2),
    p95_ms: +times[190].toFixed(2),
    server_ms: lastRecall && lastRecall.memories.length,
    sample: lastRecall && lastRecall.memories.map(m => m.text)
  };

  const list = await get('/api/memories?key=' + encodeURIComponent(auth.key));
  out.api = { items: list.items.length, stats: list.stats };
  console.log(JSON.stringify(out, null, 2));
})();
