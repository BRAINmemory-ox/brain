const { recoverAddress, personalHash, _curve } = require('./verify');
const { keccak256 } = require('./keccak');
const { P, N, GX, GY, add, mul, inv, mod } = _curve;

function addrFromPriv(d) {
  const Q = mul(d, [GX, GY]);
  const pub = Buffer.concat([
    Buffer.from(Q[0].toString(16).padStart(64, '0'), 'hex'),
    Buffer.from(Q[1].toString(16).padStart(64, '0'), 'hex')
  ]);
  return '0x' + keccak256(pub).subarray(12).toString('hex');
}

const d = 0x4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318n;
const msg = 'brain test\nwallet: ' + addrFromPriv(d) + '\nnonce: 123';
const e = BigInt('0x' + personalHash(msg).toString('hex'));
const k = 0x7a1f3c9e2b8d4a6f0c5e9b3d7a1f4c8e2b6d9a3f7c1e5b8d2a6f4c9e7b3d1a5fn;
const R = mul(k, [GX, GY]);
const r = mod(R[0], N);
const s = mod(inv(k, N) * (e + r * d), N);
const v = Number(R[1] & 1n);
const sig = '0x' + r.toString(16).padStart(64, '0') + s.toString(16).padStart(64, '0') + v.toString(16).padStart(2, '0');

const esperada = addrFromPriv(d);
const recuperada = recoverAddress(msg, sig);
console.log('address     :', esperada);
console.log('recovered   :', recuperada);
console.log('matches     :', esperada === recuperada);
console.log('other msg   :', recoverAddress(msg + 'x', sig) === esperada ? 'FAIL' : 'rejects correctly');
