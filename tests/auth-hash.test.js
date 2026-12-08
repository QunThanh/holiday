import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sha256Hex } from '../js/auth-hash.js';

test('sha256Hex matches the standard "abc" test vector', async () => {
  assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('sha256Hex hashes the empty string', async () => {
  assert.equal(await sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
});

test('sha256Hex hashes UTF-8 text', async () => {
  assert.equal((await sha256Hex('Thượng Hải'))?.length, 64);
});
