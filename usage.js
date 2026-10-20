'use strict';
/* Telemetry (server module): how many requests each wallet has made and
   when it was last seen. There are NO rates or charges here: the only
   charge in the product is 100 $BRAIN per agent connection (it is verified in
   /unlock against the on-chain Transfer).

   NOTE: the browser script is usage-meter.js — do not confuse the names. */

const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'data', 'usage.json');
const GAP_CAP = 300; // gaps longer than 5 min do not count as connected time

let db = {};
try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { db = {}; }

let dirty = false;
function flush() {
  if (!dirty) return;
  dirty = false;
  try {
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db), { mode: 0o600 });
    fs.renameSync(tmp, FILE);
  } catch {}
}
const timer = setInterval(flush, 15000);
if (timer.unref) timer.unref();

/** Marks activity and accumulates connected time since the last signal. */
function tick(owner) {
  const now = Date.now();
  const u = db[owner] || (db[owner] = { seconds: 0, last: now, first: now, requests: 0 });
  const gap = Math.max(0, Math.min(GAP_CAP, (now - (u.last || now)) / 1000));
  u.seconds += gap;
  u.last = now;
  u.requests = (u.requests || 0) + 1;
  dirty = true;
  return u;
}

function stats(owner) {
  const u = db[owner] || { seconds: 0, last: 0, first: 0, requests: 0 };
  return {
    seconds: Math.round(u.seconds),
    hours: +(u.seconds / 3600).toFixed(4),
    requests: u.requests || 0,
    first_seen: u.first ? new Date(u.first).toISOString() : null,
    last_seen: u.last ? new Date(u.last).toISOString() : null,
    seconds_since_last: u.last ? Math.round((Date.now() - u.last) / 1000) : null
  };
}

/** Global totals, with no personal data. */
function totals() {
  let seconds = 0, wallets = 0, reqs = 0;
  for (const k of Object.keys(db)) {
    seconds += db[k].seconds || 0;
    reqs += db[k].requests || 0;
    wallets++;
  }
  return {
    wallets,
    hours: +(seconds / 3600).toFixed(3),
    requests: reqs
  };
}

module.exports = { tick, stats, totals, flush };
