const { personalHash, _curve } = require('./verify');
const { keccak256 } = require('./keccak');
const { N, GX, GY, mul, inv, mod } = _curve;
const BASE = 'https://noxsecurity.tech/memory';
function addrFromPriv(d){ const Q=mul(d,[GX,GY]); const pub=Buffer.concat([Buffer.from(Q[0].toString(16).padStart(64,'0'),'hex'),Buffer.from(Q[1].toString(16).padStart(64,'0'),'hex')]); return '0x'+keccak256(pub).subarray(12).toString('hex'); }
(async()=>{
  const d=BigInt('0x'+require('crypto').randomBytes(31).toString('hex')+'1');
  const addr=addrFromPriv(d);
  const msg=`Brain\nwallet: ${addr}\nnonce: ${Date.now()}`;
  const e=BigInt('0x'+personalHash(msg).toString('hex'));
  const k=BigInt('0x'+require('crypto').randomBytes(32).toString('hex'))%N;
  const R=mul(k,[GX,GY]); const r=mod(R[0],N); const s=mod(inv(k,N)*(e+r*d),N); const v=Number(R[1]&1n);
  const sig='0x'+r.toString(16).padStart(64,'0')+s.toString(16).padStart(64,'0')+v.toString(16).padStart(2,'0');
  const a=await fetch(BASE+'/auth',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({address:addr,message:msg,signature:sig})});
  const {key}=await a.json();
  const H={authorization:'Bearer '+key,'content-type':'application/json'};
  const c1=await fetch(BASE+'/mcp',{method:'POST',headers:H,body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'nope'}})});
  const j1=await c1.json();
  const c2=await fetch(BASE+'/mcp',{method:'POST',headers:H,body:JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'remember',arguments:{text:'  multiple   spaces   in test  '}}})});
  const j2=await c2.json();
  console.log('nonexistent tool ->', JSON.stringify(j1.error));
  console.log('remember ->', j2.result ? JSON.parse(j2.result.content[0].text).ok : j2.error);
  const c3=await fetch(BASE+'/mcp',{method:'POST',headers:H,body:JSON.stringify({jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'recall',arguments:{query:'spaces'}}})});
  const j3=await c3.json(); const m=JSON.parse(j3.result.content[0].text).memories;
  console.log('recall  ->', m.length? JSON.stringify(m[0].text) : 'empty');
  await fetch(BASE+'/mcp',{method:'POST',headers:H,body:JSON.stringify({jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'forget',arguments:{id:m[0].id}}})});
  console.log('cleanup ok');
})();
