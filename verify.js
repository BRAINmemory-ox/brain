'use strict';
/* Real wallet signature verification (EIP-191 personal_sign) with no dependencies.
   Recovers the address from (r,s,v) and compares it with the declared one.
   If they do not match, there is no key. */

const { keccak256 } = require('./keccak');

const P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2Fn;
const N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
const GX = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n;
const GY = 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n;

const mod = (a, m) => { const r = a % m; return r < 0n ? r + m : r; };

function inv(a, m) {
  let [old_r, r] = [mod(a, m), m];
  let [old_s, s] = [1n, 0n];
  while (r !== 0n) {
    const q = old_r / r;
    [old_r, r] = [r, old_r - q * r];
    [old_s, s] = [s, old_s - q * s];
  }
  if (old_r !== 1n) throw new Error('not invertible');
  return mod(old_s, m);
}

function powMod(b, e, m) {
  let r = 1n; b = mod(b, m);
  while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
  return r;
}

// points in affine coordinates: [x, y] or null (infinity)
function add(a, b) {
  if (!a) return b;
  if (!b) return a;
  let lam;
  if (a[0] === b[0]) {
    if (mod(a[1] + b[1], P) === 0n) return null;
    lam = mod(3n * a[0] * a[0] * inv(2n * a[1], P), P);
  } else {
    lam = mod((b[1] - a[1]) * inv(b[0] - a[0], P), P);
  }
  const x = mod(lam * lam - a[0] - b[0], P);
  const y = mod(lam * (a[0] - x) - a[1], P);
  return [x, y];
}

function mul(k, pt) {
  let out = null, base = pt;
  while (k > 0n) {
    if (k & 1n) out = add(out, base);
    base = add(base, base);
    k >>= 1n;
  }
  return out;
}

const enc = (b) => Buffer.from(String(b).replace(/^0x/, ''), 'hex');

function personalHash(msg) {
  const body = Buffer.from(msg, 'utf8');
  const prefix = Buffer.from('\x19Ethereum Signed Message:\n' + body.length, 'utf8');
  return keccak256(Buffer.concat([prefix, body]));
}

function recoverAddress(msg, signature) {
  const hex = String(signature || '');
  if (!/^0x[0-9a-fA-F]{130}$/.test(hex)) throw new Error('expected 65-byte signature in hex');
  const sig = enc(hex);
  let r = BigInt('0x' + sig.subarray(0, 32).toString('hex'));
  let s = BigInt('0x' + sig.subarray(32, 64).toString('hex'));
  let v = sig[64];
  if (v !== 27 && v !== 28) throw new Error('v must be 27 or 28');
  v -= 27;
  if (r <= 0n || r >= N || s <= 0n || s >= N) throw new Error('r/s out of range');
  if (s > N / 2n) throw new Error('high s (malleable signature)');

  // point R from r
  const ySq = mod(r * r * r + 7n, P);
  let y = powMod(ySq, (P + 1n) / 4n, P);
  if (mod(y * y, P) !== ySq) throw new Error('r is not on the curve');
  if ((y & 1n) !== BigInt(v)) y = P - y;
  const R = [r, y];

  const e = BigInt('0x' + personalHash(msg).toString('hex'));
  const rinv = inv(r, N);
  const u1 = mod(-e * rinv, N);
  const u2 = mod(s * rinv, N);

  const Q = add(mul(u1, [GX, GY]), mul(u2, R));
  if (!Q) throw new Error('invalid point');

  const pub = Buffer.concat([
    Buffer.from(Q[0].toString(16).padStart(64, '0'), 'hex'),
    Buffer.from(Q[1].toString(16).padStart(64, '0'), 'hex')
  ]);
  const addr = '0x' + keccak256(pub).subarray(12).toString('hex');
  return addr.toLowerCase();
}

module.exports = { recoverAddress, personalHash, _curve: { P, N, GX, GY, add, mul, inv, mod } };
