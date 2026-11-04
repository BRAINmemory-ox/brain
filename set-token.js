'use strict';
/* set-token.js — sets the $BRAIN token in the app, without touching code.
 *
 *   node set-token.js 0x<TOKEN>
 *
 * Checks that the token has code on the chain and writes
 * data/deployed.json. The app detects it within <=60 s (or on restart).
 * It signs nothing, spends no gas, deploys no contracts: the token already exists.
 */

const fs = require('fs');
const path = require('path');
const { hasCode, rpc } = require('./discover');

const DIR = path.join(__dirname, 'data');
const FILE = path.join(DIR, 'deployed.json');

const SEL_NAME = '0x06fdde03';   // name()
const SEL_SYMBOL = '0x95d89b41'; // symbol()
const SEL_DEC = '0x313ce567';    // decimals()

function decodeString(hex) {
  try {
    const s = String(hex || '0x').slice(2);
    if (s.length < 128) return null;
    const len = parseInt(s.slice(64, 128), 16);
    if (!len || len > 200 || s.length < 128 + len * 2) return null;
    const bytes = Buffer.from(s.slice(128, 128 + len * 2), 'hex');
    return bytes.toString('utf8').replace(/\0+$/, '');
  } catch { return null; }
}

async function main() {
  const token = String(process.argv[2] || '').trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(token)) {
    console.error('usage: node set-token.js 0x<TOKEN>');
    process.exitCode = 1;
    return;
  }

  if (!(await hasCode(token))) {
    console.error(JSON.stringify({ ok: false, error: 'there is no code at that address (token not deployed or wrong network)' }));
    process.exitCode = 1;
    return;
  }

  let name = null, symbol = null, decimals = null;
  try {
    name = decodeString(await rpc('eth_call', [{ to: token, data: SEL_NAME }, 'latest']));
    symbol = decodeString(await rpc('eth_call', [{ to: token, data: SEL_SYMBOL }, 'latest']));
    const d = await rpc('eth_call', [{ to: token, data: SEL_DEC }, 'latest']);
    if (d && d !== '0x') decimals = Number(BigInt(d));
  } catch {}

  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const body = { token, at: new Date().toISOString(), name, symbol, decimals };
  fs.writeFileSync(FILE, JSON.stringify(body, null, 2), { mode: 0o600 });

  console.log(JSON.stringify({ ok: true, ...body, wrote: 'data/deployed.json' }, null, 2));
  console.log('\nNow:  systemctl restart pons-memory');
  console.log('Check:  curl -s http://127.0.0.1:8741/config');
}

main().catch(e => { console.error(e.message); process.exitCode = 1; });
