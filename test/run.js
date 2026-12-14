'use strict';
/* Local tests for the code published in this repository.
   Run with: node test/run.js
   All store writes go to a temporary directory that is removed afterwards. */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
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

// The store must not export a mutable reference to every owner's records.
assert.strictEqual(store.mem, undefined);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brain-store-test-'));
try {
  store.load(dir);
  const checksummed = '0xAbC0000000000000000000000000000000000001';
  const ownerA = checksummed.toLowerCase();
  const ownerB = '0x0000000000000000000000000000000000000002';

  const saved = store.add({
    owner: checksummed,
    text: 'Prefers short answers with exact numbers',
    tags: ['reporting']
  });
  assert.strictEqual(saved.duplicate, false);
  // Checksummed and lowercase forms are the same owner.
  assert.strictEqual(
    store.add({ owner: ownerA, text: 'Prefers short answers with exact numbers' }).duplicate,
    true
  );
  assert.strictEqual(store.recall(ownerA, 'short answers').length, 1);
  assert.strictEqual(store.recall(ownerA, 'reporting').length, 1); // tags are indexed
  assert.strictEqual(store.recall(ownerB, 'short answers').length, 0);

  // Another owner's records must not change this owner's scores or vocab.
  const scoreBefore = store.recall(ownerA, 'short answers')[0].score;
  const vocabBefore = store.stats(ownerA).vocab;
  for (let i = 0; i < 20; i++) {
    store.add({ owner: ownerB, text: 'short answers unrelated wallet record ' + i });
  }
  assert.strictEqual(store.recall(ownerA, 'short answers')[0].score, scoreBefore);
  assert.strictEqual(store.stats(ownerA).vocab, vocabBefore);
  assert.strictEqual(store.stats(ownerA).memories, 1);

  // Non-Latin scripts are indexed, not discarded.
  store.add({ owner: ownerA, text: 'Предпочитает короткие ответы' });
  store.add({ owner: ownerA, text: '喜欢简短的回答' });
  assert.strictEqual(store.recall(ownerA, 'короткие').length, 1);
  assert.ok(store.recall(ownerA, '简短').length >= 1);

  assert.strictEqual(store.remove(saved.id, ownerB), false);
  assert.strictEqual(store.remove(saved.id, checksummed), true);
  assert.strictEqual(store.recall(ownerA, 'exact numbers').length, 0);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log('All tests passed.');
