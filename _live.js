'use strict';
/* Test against the public server and generation of the install links. */
const BASE = 'https://noxsecurity.tech/memory';
const post = (p, b, h = {}) => fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) }).then(r => r.json());
const get = (p, h = {}) => fetch(BASE + p, { headers: h }).then(r => r.json());

(async () => {
  const out = {};
  const t0 = Date.now();
  out.health = await get('/health');
  out.roundtrip_ms = Date.now() - t0;

  // Canonical URL: the one MCP clients will use
  out.page = await fetch(BASE + '/').then(r => r.status);
  out.mcp_url = BASE + '/mcp';
  out.base64 = null;

  const auth = await post('/auth', { signature: 'demo-' + Date.now() + '-' + Math.random(), address: '0xdemo' });
  const H = { authorization: 'Bearer ' + auth.key };
  out.key = auth.key;

  out.init = (await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, H)).result.serverInfo;

  for (const text of ['Prefers TypeScript over JavaScript', 'His wallet holds 0.105 ETH', 'The Pons curve graduates at 4.2 ETH']) {
    await post('/mcp', { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'remember', arguments: { text, raw_bytes: 2400 } } }, H);
  }
  const times = [];
  for (let i = 0; i < 40; i++) {
    const s = performance.now();
    await post('/mcp', { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'recall', arguments: { query: 'how much ETH does the wallet hold', k: 2 } } }, H);
    times.push(performance.now() - s);
  }
  times.sort((a, b) => a - b);
  out.recall_p50_ms = +times[20].toFixed(2);
  out.recall_max_ms = +times[39].toFixed(2);

  const cfg = { url: out.mcp_url, headers: { Authorization: 'Bearer ' + auth.key } };
  const b64 = s => Buffer.from(s, 'utf8').toString('base64');
  out.cursor = 'cursor://anysphere.cursor-deeplink/mcp/install?name=ponsfamily&config=' + encodeURIComponent(b64(JSON.stringify(cfg)));
  out.vscode = 'vscode:mcp/install?' + encodeURIComponent(JSON.stringify({ name: 'ponsfamily', type: 'http', ...cfg }));
  out.json = JSON.stringify({ mcpServers: { ponsfamily: cfg } }, null, 2);

  console.log(JSON.stringify(out, null, 2));
})();
