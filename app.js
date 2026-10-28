'use strict';
/* Brain — a single page. Connect wallet for free → agent panel →
   key after paying 100 $BRAIN (charged per connection, one-time payment, no expiry). */

const API = location.origin + '/memory';   // the API always lives under /memory

/* ---- SOCIAL: the only two public links ---------------------------------
   Fill in these two lines once you have the links. While they stay empty,
   the buttons render dimmed and lead nowhere. */
const SOCIAL = {
  x: '',        // e.g. 'https://x.com/brainmcp'
  github: ''    // e.g. 'https://github.com/usuario/brain'
};

const TRANSFER_SEL = '0xa9059cbb';
const QUOTA = 50000;

/* ---- storage that survives odd browsers -------------------------------- */
const store = {
  get(k) {
    try { const v = localStorage.getItem(k); return v === null ? null : v; } catch { return null; }
  },
  set(k, v) {
    try { localStorage.setItem(k, v); return true; } catch { return false; }
  },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};

let KEY = store.get('pm_key');
let ADDR = store.get('pm_addr');
let SESSION = store.get('pm_session');
let PENDING = null;                 // { tx_hash, at } — payment sent, no key yet
try { PENDING = JSON.parse(store.get('pm_pending') || 'null'); } catch { PENDING = null; }
let CFG = null;
let BUSY = false;

const $ = id => document.getElementById(id);
const b64 = s => btoa(unescape(encodeURIComponent(s)));
const short = a => a.slice(0, 6) + '…' + a.slice(-4);
const num = (n, d = 2) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const int = n => Number(n || 0).toLocaleString('en-US');

function setPending(p) {
  PENDING = p;
  if (p) store.set('pm_pending', JSON.stringify(p)); else store.del('pm_pending');
}

async function loadConfig() {
  try {
    const r = await fetch(API + '/config', { cache: 'no-store' });
    CFG = r.ok ? await r.json() : null;
  } catch { CFG = null; }
}

/* ---- social ------------------------------------------------------------ */
function wireSocial() {
  const map = [['soc-x', SOCIAL.x], ['soc-gh', SOCIAL.github], ['f-x', SOCIAL.x], ['f-gh', SOCIAL.github]];
  map.forEach(([id, url]) => {
    const el = $(id); if (!el) return;
    if (url) { el.href = url; el.target = '_blank'; el.removeAttribute('aria-disabled'); el.title = ''; }
    else { el.removeAttribute('href'); el.setAttribute('aria-disabled', 'true'); el.title = 'link coming with launch'; }
  });
}

async function ping() {
  try {
    const r = await fetch(API + '/health', { cache: 'no-store' });
    if (!r.ok) throw new Error('offline');
    const j = await r.json();
    $('state').textContent = 'core active · ' + int(j.memories) + ' memories';
    $('pulse').style.background = 'var(--cyan)';
    if (j.usage) {
      $('t-wallets').textContent = int(j.usage.wallets);
      $('t-conn').textContent = int(j.usage.connections);
      $('t-req').textContent = int(j.usage.requests);
      $('t-mem').textContent = int(j.memories);
    }
  } catch {
    $('state').textContent = 'offline';
    $('pulse').style.background = 'var(--pink)';
  }
}

function transferData(to, amountWei) {
  return TRANSFER_SEL + to.toLowerCase().replace(/^0x/, '').padStart(64, '0') + BigInt(amountWei).toString(16).padStart(64, '0');
}

const priceOf = () => {
  const p = CFG && CFG.price_per_connection;
  return Number.isFinite(Number(p)) ? Number(p) : 100;
};

/* ---- chain: pay on the right network ----------------------------------- */
async function ensureChain() {
  if (!CFG || !CFG.chain_id || !window.ethereum) return true;
  try {
    const cur = await ethereum.request({ method: 'eth_chainId' });
    if (Number(BigInt(cur)) === Number(CFG.chain_id)) return true;
    const hex = '0x' + Number(CFG.chain_id).toString(16);
    try {
      await ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hex }] });
      return true;
    } catch (e) {
      toast('Switch your wallet to chain ' + CFG.chain_id + ' and try again');
      return false;
    }
  } catch { return true; }
}

/* ---- connect wallet (free) --------------------------------------------- */
async function connect() {
  if (BUSY) return;
  if (!window.ethereum) return toast('This browser has no wallet. Install MetaMask or Rabby.');
  BUSY = true;
  const btn = $('connect');
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Connecting…';
  try {
    const [addr] = await ethereum.request({ method: 'eth_requestAccounts' });
    const nonce = crypto.getRandomValues(new Uint32Array(2)).join('-');
    const msg = 'Brain\nwallet: ' + addr + '\nnonce: ' + nonce;
    const sig = await ethereum.request({ method: 'personal_sign', params: [msg, addr] });
    const r = await fetch(API + '/auth', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ address: addr, message: msg, signature: sig })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.session) return toast(j.error || 'Could not verify the signature');
    ADDR = j.address || addr;
    SESSION = j.session;
    store.set('pm_addr', ADDR);
    store.set('pm_session', SESSION);
    if (j.key) { KEY = j.key; store.set('pm_key', KEY); }
    render();
    if (KEY) meter();
  } catch (e) {
    const code = e && (e.code || (e.data && e.data.code));
    toast(code === 4004 ? 'Signature rejected in your wallet' : 'Could not connect — try again');
  } finally {
    BUSY = false;
    btn.disabled = false;
    if (!ADDR) btn.textContent = label;
  }
}

/* ---- claim a payment already sent (never charged twice) ---------------- */
async function claim(txHash) {
  if (!SESSION) return false;
  const r = await fetch(API + '/unlock', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: SESSION, tx_hash: txHash })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.key) return j.error || 'claim failed';
  KEY = j.key;
  store.set('pm_key', KEY);
  setPending(null);
  render();
  meter();
  toast(j.rotated ? 'Recovered · your new key is ready' : 'Connected · key issued');
  return true;
}

/* ---- pay and connect an agent ------------------------------------------ */
async function unlock() {
  if (BUSY) return;

  /* if a payment is pending, claim it first: you never pay twice */
  if (PENDING && PENDING.tx_hash) {
    const ok = await claim(PENDING.tx_hash);
    if (ok !== true) toast(ok);
    return;
  }

  if (!SESSION) return toast('Sign in with your wallet first');
  if (!CFG) return toast('Service unreachable — reload in a moment');
  if (!CFG.token) return toast('Activation opens when $BRAIN is live');
  if (!window.ethereum) return toast('This browser has no wallet.');

  const btn = $('unlock');
  BUSY = true;
  btn.disabled = true;
  btn.textContent = 'Confirm in your wallet…';
  try {
    if (!(await ensureChain())) { return; }

    const amount = BigInt(Math.round(priceOf() * (10 ** (Number.isInteger(CFG.decimals) ? CFG.decimals : 18))));
    const tx = await ethereum.request({
      method: 'eth_sendTransaction',
      params: [{ from: ADDR, to: CFG.token, data: transferData(CFG.treasury, amount), value: '0x0' }]
    });

    /* the payment is already sent: it is saved BEFORE waiting for the receipt, so
       closing the tab or reloading does not lose it */
    setPending({ tx_hash: tx, at: Date.now() });
    btn.textContent = 'Waiting for the chain…';

    let mined = false;
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 2000));
      const rec = await ethereum.request({ method: 'eth_getTransactionReceipt', params: [tx] }).catch(() => null);
      if (rec && rec.blockNumber) { mined = true; break; }
    }
    if (!mined) {
      btn.textContent = 'Payment sent · verifying…';
      toast('Payment sent. Do not pay again — reload in a minute and it will be claimed.');
      return;
    }

    const res = await claim(tx);
    if (res !== true) {
      toast('Payment sent, key pending: ' + res + '. Reload to claim it — do not pay again.');
    }
  } catch (e) {
    const code = e && (e.code || (e.data && e.data.code));
    if (code === 4004) toast('Payment rejected in your wallet');
    else if (PENDING) toast('Payment sent. Reload to claim your key — do not pay again.');
    else toast('Could not send the payment — try again');
  } finally {
    BUSY = false;
    btn.disabled = false;
    if (!KEY) btn.textContent = labelUnlock();
  }
}

const labelUnlock = () => (CFG && CFG.token)
  ? ('Connect an agent · ' + priceOf() + ' $BRAIN')
  : 'Activate memory';

function mcpConfig() { return { url: API + '/mcp', headers: { Authorization: 'Bearer ' + (KEY || '') } }; }
const configJSON = () => JSON.stringify({ mcpServers: { Brain: mcpConfig() } }, null, 2);

/* ---- rendering --------------------------------------------------------- */
function render() {
  if (ADDR) {
    $('connect').textContent = short(ADDR);
    $('wallet').textContent = ADDR + (KEY ? ' · key issued' : ' · wallet connected — pay to connect an agent');
  }

  const act = $('activate');
  if (act) act.hidden = !ADDR || !!KEY;

  const deeplink = (id, on) => {
    const el = $(id); if (!el) return;
    el.setAttribute('aria-disabled', on ? 'false' : 'true');
  };

  if (!KEY) {
    deeplink('b-cursor', false); deeplink('b-vscode', false);
    if (act && ADDR) {
      const btn = $('unlock');
      btn.disabled = !(CFG && CFG.token);
      btn.textContent = labelUnlock();
      $('actnote').textContent = (CFG && CFG.token)
        ? 'one-time fee · the key never expires · lose it and you pay again'
        : (CFG ? 'Activation opens when $BRAIN is live' : 'Service unreachable — reload in a moment');
    }
    return;
  }

  deeplink('b-cursor', true); deeplink('b-vscode', true);
  $('json').textContent = configJSON();
}

/* ---- deeplinks --------------------------------------------------------- */
function cursorLink() {
  const cfg = JSON.stringify(mcpConfig());
  return 'cursor://anysphere.cursor-deeplink/mcp/install?name=brain&config=' + encodeURIComponent(b64(cfg));
}
function vscodeLink() {
  const cfg = { name: 'brain', type: 'http', ...mcpConfig() };
  return 'vscode:mcp/install?' + encodeURIComponent(JSON.stringify(cfg));
}

async function copyJSON(what) {
  try { await navigator.clipboard.writeText(configJSON()); toast('Config copied · paste it into ' + what); }
  catch { toast('Your browser blocked the clipboard — copy the JSON below'); }
}

/* ---- meter ------------------------------------------------------------- */
async function meter() {
  if (!KEY) return;
  let r;
  try { r = await fetch(API + '/api/usage', { headers: { Authorization: 'Bearer ' + KEY }, cache: 'no-store' }); }
  catch { return; }
  if (r.status === 401) {
    /* the key is no longer valid on the server: it is cleared and reactivation is offered */
    KEY = null; store.del('pm_key');
    render();
    $('barnote').textContent = 'This key is no longer valid on the server. Connect an agent again.';
    toast('Key not valid anymore — connect again');
    return;
  }
  if (!r.ok) return;
  const u = await r.json();
  const conn = Number(u.connections || 0);
  const facts = Number(u.memories || 0);
  const quota = Number(u.quota || QUOTA);

  $('m-conn').textContent = int(conn);
  $('m-mem').textContent = int(facts);
  $('m-req').textContent = int(u.requests);
  $('m-last').textContent = u.seconds_since_last === null ? '—'
    : (u.seconds_since_last < 60 ? u.seconds_since_last + 's' : Math.round(u.seconds_since_last / 60) + 'm');
  $('bar').style.width = Math.min(100, (facts / quota) * 100).toFixed(1) + '%';
  $('barnote').textContent = int(facts) + ' of ' + int(quota) + ' facts stored · ' + conn + ' agent' + (conn === 1 ? '' : 's') + ' connected';

  if (u.totals) {
    $('t-wallets').textContent = int(u.totals.wallets);
    $('t-conn').textContent = int(u.totals.connections);
    $('t-req').textContent = int(u.totals.requests);
  }
}

let toastT;
function toast(msg) {
  const t = $('toast');
  if (!t) return;
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3600);
}

/* ---- wiring ------------------------------------------------------------ */
$('connect').onclick = connect;
if ($('unlock')) $('unlock').onclick = unlock;

document.querySelectorAll('[data-agent]').forEach(el => {
  el.onclick = () => {
    if (!KEY) return toast('Connect an agent first — the key is issued after the security payment');
    copyJSON(el.dataset.agent);
    $('json').classList.remove('hide');
    $('json').textContent = configJSON();
  };
});

$('b-cursor').onclick = () => {
  if (!KEY) return toast('Connect an agent first — the key is issued after the security payment');
  window.location.href = cursorLink();
};
$('b-vscode').onclick = () => {
  if (!KEY) return toast('Connect an agent first — the key is issued after the security payment');
  window.location.href = vscodeLink();
};

/* if the account or network changes, the state is rebuilt */
if (window.ethereum && window.ethereum.on) {
  window.ethereum.on('accountsChanged', accounts => {
    const next = (accounts && accounts[0]) ? String(accounts[0]).toLowerCase() : null;
    if (next !== (ADDR || '').toLowerCase()) {
      SESSION = null; store.del('pm_session');
      if (!next) { ADDR = null; store.del('pm_addr'); }
      else { ADDR = next; store.set('pm_addr', next); }
      render();
      toast(next ? 'Wallet changed · sign again to connect an agent' : 'Wallet disconnected');
    }
  });
  window.ethereum.on('chainChanged', () => { loadConfig().then(render); });
}

(async () => {
  wireSocial();
  await loadConfig();
  ping();
  if (ADDR || KEY) render();
  if (KEY) meter();
  /* pending payment from a previous attempt: claimed automatically, without charging again */
  if (PENDING && PENDING.tx_hash && SESSION) {
    const res = await claim(PENDING.tx_hash);
    if (res !== true) toast('Payment pending: reload in a minute to claim your key — do not pay again.');
  }
  setInterval(ping, 8000);
  setInterval(() => { if (KEY) meter(); }, 15000);
})();
