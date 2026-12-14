'use strict';
/* BRAIN memory store — selected public component.
   No dependencies. Facts are stored as JSON Lines and indexed in memory.
   The store keeps atomic facts, not full conversations.

   This module is a single-process storage and retrieval component. It is
   not an authentication boundary: the calling service must authenticate
   the wallet and pass the authenticated owner. The hosted dashboard,
   sessions, model calls, and token gate are not part of this repository. */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let DATA = path.join(__dirname, 'data');
let FILE = path.join(DATA, 'memories.jsonl');

const STOP = new Set(('a an and are as at be by can do does did for from has have how in into is it its my no not of on or our out than that the their them then there these they this to up was we were what when where which who why will with you your').split(/\s+/));
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

function norm(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/* Wallet addresses are case-insensitive identifiers: a checksummed address
   and its lowercase form must resolve to the same owner. */
function normalizeOwner(owner) {
  return String(owner || '').trim().toLowerCase();
}

function tokenize(s) {
  const out = [];
  for (const part of norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
    if (CJK.test(part)) {
      // Scripts written without spaces are indexed as character bigrams.
      const chars = [...part];
      if (chars.length === 1) out.push(chars[0]);
      for (let i = 0; i + 1 < chars.length; i++) out.push(chars[i] + chars[i + 1]);
    } else if (part.length > 1 && !STOP.has(part)) {
      out.push(part);
    }
  }
  return out;
}

function bytes(s) { return Buffer.byteLength(s, 'utf8'); }
function sha(s) { return crypto.createHash('sha256').update(s).digest('hex'); }

/* --- store ------------------------------------------------------------ */
const mem = [];
const byId = new Map();

function load(dir) {
  if (dir) {
    DATA = path.resolve(dir);
    FILE = path.join(DATA, 'memories.jsonl');
  }
  mem.length = 0;
  byId.clear();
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
  m.owner = normalizeOwner(m.owner);
  if (!m.owner || !m.id || byId.has(m.id)) return false;
  m.tags = Array.isArray(m.tags) ? m.tags.slice(0, 8) : [];
  delete m.raw_bytes;
  // Tags are part of the index, not decorative metadata. Tokens are always
  // rebuilt so records written by an older tokenizer are re-indexed on load.
  m.tokens = tokenize(m.text + ' ' + m.tags.join(' '));
  mem.push(m);
  byId.set(m.id, m);
  if (!quiet) fs.appendFileSync(FILE, JSON.stringify(m) + '\n');
  return true;
}

function remove(id, owner) {
  const m = byId.get(id);
  if (!m || m.owner !== normalizeOwner(owner)) return false;
  const i = mem.indexOf(m);
  if (i >= 0) mem.splice(i, 1);
  byId.delete(id);
  // Atomic rewrite of the file.
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, mem.map(x => JSON.stringify(x)).join('\n') + (mem.length ? '\n' : ''));
  fs.renameSync(tmp, FILE);
  return true;
}

/* --- lexical retrieval ------------------------------------------------ */
function recall(owner, query, k = 8) {
  const q = tokenize(query);
  const mine = mem.filter(m => m.owner === normalizeOwner(owner));
  if (!q.length || !mine.length) return [];

  // Document frequency is computed inside this owner's fact set only, so
  // another wallet's records can never change these scores.
  const df = new Map();
  for (const m of mine) {
    for (const t of new Set(m.tokens)) df.set(t, (df.get(t) || 0) + 1);
  }

  const N = mine.length;
  const out = [];
  for (const m of mine) {
    let s = 0, hit = 0;
    for (const t of q) {
      if (m.tokens.includes(t)) {
        s += Math.log(1 + N / (1 + (df.get(t) || 1)));
        hit++;
      }
    }
    if (!hit) continue;
    s *= 1 + hit / q.length;             // coverage bonus
    s *= 0.5 + (m.weight || 1) / 2;      // manual weight
    out.push({ id: m.id, text: m.text, tags: m.tags || [], score: +s.toFixed(3), at: m.at });
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, k);
}

/* --- statistics ------------------------------------------------------- */
function stats(owner) {
  const mine = mem.filter(m => m.owner === normalizeOwner(owner));
  const vocab = new Set();
  for (const m of mine) for (const t of m.tokens) vocab.add(t);
  return {
    memories: mine.length,
    bytes_stored: mine.reduce((a, m) => a + bytes(m.text), 0),
    tokens: mine.reduce((a, m) => a + m.tokens.length, 0),
    vocab: vocab.size
  };
}

function add({ owner, text, tags = [], weight = 1 }) {
  const normalizedOwner = normalizeOwner(owner);
  if (!normalizedOwner) throw new Error('owner required');
  const clean = String(text).replace(/\s+/g, ' ').trim();
  if (clean.length < 3) throw new Error('text too short');
  if (clean.length > 2000) throw new Error('text too long (2000 chars max)');
  const id = sha(normalizedOwner + '|' + clean).slice(0, 16);
  if (byId.has(id)) return { id, duplicate: true };
  insert({
    id,
    owner: normalizedOwner,
    text: clean,
    tags: Array.isArray(tags) ? tags.slice(0, 8) : [],
    weight: Math.min(3, Math.max(0.2, Number(weight) || 1)),
    at: new Date().toISOString()
  });
  return { id, duplicate: false };
}

module.exports = { load, add, remove, recall, stats, bytes, tokenize, sha, normalizeOwner };
