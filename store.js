'use strict';
/* pons-memory — core of the MCP server.
   No dependencies. One JSONL file per memory, index in RAM.
   The store keeps atomic FACTS, not conversations: that is where real
   (and measurable) compression comes from. */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA = path.join(__dirname, 'data');
const FILE = path.join(DATA, 'memories.jsonl');

const STOP = new Set(('a an and are as at be by can do does did for from has have how in into is it its my no not of on or our out than that the their them then there these they this to up was we were what when where which who why will with you your').split(/\s+/));

function norm(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
function tokenize(s) {
  return norm(s).split(/[^a-z0-9]+/).filter(t => t.length > 1 && !STOP.has(t));
}
function bytes(s) { return Buffer.byteLength(s, 'utf8'); }
function sha(s) { return crypto.createHash('sha256').update(s).digest('hex'); }

/* --- store ------------------------------------------------------------ */
const mem = [];
const byId = new Map();
let df = new Map();            // document frequency per token
let totBytes = 0;

function load() {
  if (!fs.existsSync(DATA)) fs.mkdirSync(DATA, { recursive: true });
  if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, '');
  const lines = fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean);
  for (const l of lines) {
    let m; try { m = JSON.parse(l); } catch { continue; }
    insert(m, true);
  }
  return mem.length;
}

function insert(m, quiet) {
  if (byId.has(m.id)) return false;
  m.tokens = m.tokens || tokenize(m.text);
  mem.push(m);
  byId.set(m.id, m);
  totBytes += bytes(m.text);
  for (const t of new Set(m.tokens)) df.set(t, (df.get(t) || 0) + 1);
  if (!quiet) fs.appendFileSync(FILE, JSON.stringify(m) + '\n');
  return true;
}

function remove(id, owner) {
  const m = byId.get(id);
  if (!m || m.owner !== owner) return false;
  const i = mem.indexOf(m);
  if (i >= 0) mem.splice(i, 1);
  byId.delete(id);
  totBytes -= bytes(m.text);
  for (const t of new Set(m.tokens)) df.set(t, Math.max(0, (df.get(t) || 1) - 1));
  // atomic rewrite of the file
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, mem.filter(x => x.owner).map(x => JSON.stringify(x)).join('\n') + (mem.length ? '\n' : ''));
  fs.renameSync(tmp, FILE);
  return true;
}

/* --- lexical retrieval ------------------------------------------------ */
function recall(owner, query, k = 8) {
  const q = tokenize(query);
  if (!q.length) return [];
  const N = Math.max(1, mem.length);
  const out = [];
  for (const m of mem) {
    if (m.owner !== owner) continue;
    let s = 0, hit = 0;
    for (const t of q) {
      if (m.tokens.includes(t)) {
        const idf = Math.log(1 + N / (1 + (df.get(t) || 1)));
        s += idf;
        hit++;
      }
    }
    if (!hit) continue;
    s *= 1 + hit / q.length;             // coverage bonus
    s *= 0.5 + (m.weight || 1) / 2;      // user's manual weight
    out.push({ id: m.id, text: m.text, tags: m.tags || [], score: +s.toFixed(3), at: m.at });
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, k);
}

/* --- honest statistics ------------------------------------------------ */
function stats(owner) {
  const mine = mem.filter(m => m.owner === owner);
  const b = mine.reduce((a, m) => a + bytes(m.text), 0);
  return {
    memories: mine.length,
    bytes_stored: b,
    tokens: mine.reduce((a, m) => a + m.tokens.length, 0),
    vocab: df.size
  };
}

function add({ owner, text, tags = [], weight = 1, raw_bytes = 0 }) {
  const clean = String(text).replace(/\s+/g, ' ').trim();
  if (clean.length < 3) throw new Error('text too short');
  if (clean.length > 2000) throw new Error('text too long (2000 chars max)');
  const mine = mem.filter(m => m.owner === owner).length;
  if (mine >= 50000) throw new Error('memory quota reached (50000 facts per wallet)');
  const id = sha(owner + '|' + clean).slice(0, 16);
  if (byId.has(id)) return { id, duplicate: true };
  insert({
    id, owner, text: clean, tags: Array.isArray(tags) ? tags.slice(0, 8) : [],
    weight: Math.min(3, Math.max(0.2, Number(weight) || 1)),
    raw_bytes: Number(raw_bytes) || 0,
    at: new Date().toISOString()
  });
  return { id, duplicate: false };
}

module.exports = { load, add, remove, recall, stats, bytes, tokenize, sha, mem: () => mem };
