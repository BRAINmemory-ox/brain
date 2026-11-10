const fs = require('fs');
const path = require('path');
const { personalHash, _curve } = require('./verify');
const { keccak256 } = require('./keccak');
const { N, GX, GY, mul, inv, mod } = _curve;
const BASE = 'https://noxsecurity.tech/memory';

function addrFromPriv(d){ const Q=mul(d,[GX,GY]); const pub=Buffer.concat([Buffer.from(Q[0].toString(16).padStart(64,'0'),'hex'),Buffer.from(Q[1].toString(16).padStart(64,'0'),'hex')]); return '0x'+keccak256(pub).subarray(12).toString('hex'); }

(async () => {
  const d = BigInt('0x' + require('crypto').randomBytes(31).toString('hex') + '1');
  const addr = addrFromPriv(d);
  const msg = `Brain\nwallet: ${addr}\nnonce: ${Date.now()}`;
  const e = BigInt('0x' + personalHash(msg).toString('hex'));
  const k = BigInt('0x' + require('crypto').randomBytes(32).toString('hex')) % N;
  const R = mul(k, [GX, GY]);
  const r = mod(R[0], N), s = mod(inv(k, N) * (e + r * d), N), v = Number(R[1] & 1n);
  const sig = '0x' + r.toString(16).padStart(64,'0') + s.toString(16).padStart(64,'0') + v.toString(16).padStart(2,'0');

  const res = await fetch(BASE + '/auth', { method:'POST', headers:{'content-type':'application/json'},
    body: JSON.stringify({ address: addr, message: msg, signature: sig }) });
  const j = await res.json();
  if (!j.key) { console.log('auth FAILED', res.status, JSON.stringify(j)); process.exit(1); }

  const cfgPath = 'C:/Users/nonam/.dsh/cordis.patch.yml';
  const cfg = fs.readFileSync(cfgPath, 'utf8');
  if (cfg.includes('brain-mcp')) { console.log('brain-mcp already exists; leaving it untouched'); process.exit(0); }

  const stamp = new Date().toISOString().replace(/[:.]/g,'-');
  const bak = `C:/Users/nonam/.dsh/cordis.patch.yml.bak-brain-${stamp}`;
  fs.copyFileSync(cfgPath, bak);

  const block = `
# Brain (QCompress) — permanent memory over MCP HTTP.
# Key issued for the test wallet ${addr}. Replace it with yours:
# connect the wallet at https://noxsecurity.tech/memory/ and paste its key here.
- insert:
    - id: brain-mcp
      name: "@deepseek-ai/dsh-mcp-client"
      config:
        serverName: brain
        transport: streamable-http
        url: https://noxsecurity.tech/memory/mcp
        headers:
          Authorization: "Bearer ${j.key}"
`;
  fs.writeFileSync(cfgPath, cfg.trimEnd() + '\n' + block, 'utf8');

  const yaml = require('C:/Users/nonam/.dsh/profiles/node_modules/js-yaml');
  const parsed = yaml.load(fs.readFileSync(cfgPath, 'utf8'));
  console.log(JSON.stringify({
    wallet_prueba: addr, clave: j.key.slice(0,12) + '…',
    backup: path.basename(bak),
    yaml_valido: Array.isArray(parsed),
    entradas: parsed.length,
    brain_ok: JSON.stringify(parsed).includes('brain-mcp')
  }, null, 2));
})();
