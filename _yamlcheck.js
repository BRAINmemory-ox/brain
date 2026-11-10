const fs = require('fs');
const yaml = require('C:/Users/nonam/.dsh/profiles/node_modules/js-yaml');
const p = 'C:/Users/nonam/.dsh/cordis.patch.yml';
const txt = fs.readFileSync(p, 'utf8');
const parsed = yaml.load(txt);
const brain = parsed.filter(e => e.insert && e.insert.some(i => i.id === 'brain-mcp'));
console.log(JSON.stringify({
  yaml_valido: Array.isArray(parsed),
  entradas: parsed.length,
  brain_blocks: brain.length,
  serverName: brain[0] && brain[0].insert[0].config.serverName,
  transport: brain[0] && brain[0].insert[0].config.transport,
  key_tail: (txt.match(/Bearer ([a-f0-9]{64})/) || [])[1].slice(-8)
}, null, 2));
