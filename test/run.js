'use strict';
/* Local tests for the code published in this repository.
   Run with: node test/run.js */

const assert = require('assert');
const { keccak256, selector } = require('../src/keccak');
const store = require('../src/store');

// Keccak-256: the empty-string vector and a well-known ERC-20 selector.
assert.strictEqual(
  keccak256('').toString('hex'),
  'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470'
);
assert.strictEqual(selector('transfer(address,uint256)'), '0xa9059cbb');
assert.strictEqual(keccak256('brain').length, 32);
assert.notStrictEqual(keccak256('brain').toString('hex'), keccak256('brains').toString('hex'));

// Memory store: facts belong to one owner, recall stays inside that owner,
// duplicates are rejected, and deletion removes the fact.
store.load();
const ownerA = 'test-owner-a-' + Date.now();
const ownerB = 'test-owner-b-' + Date.now();

const saved = store.add({ owner: ownerA, text: 'Prefers short answers with exact numbers' });
assert.strictEqual(saved.duplicate, false);
assert.strictEqual(store.add({ owner: ownerA, text: 'Prefers short answers with exact numbers' }).duplicate, true);

const hits = store.recall(ownerA, 'short answers');
assert.strictEqual(hits.length, 1);
assert.strictEqual(hits[0].id, saved.id);
assert.strictEqual(store.recall(ownerB, 'short answers').length, 0);
assert.strictEqual(store.stats(ownerA).memories, 1);

assert.strictEqual(store.remove(saved.id, ownerB), false);
assert.strictEqual(store.remove(saved.id, ownerA), true);
assert.strictEqual(store.recall(ownerA, 'short answers').length, 0);

console.log('All tests passed.');
