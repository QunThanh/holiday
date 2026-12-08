import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, queryTokens, cardMatches, highlightHtml, escapeHtml } from '../js/search.js';

const nanjing = {
  title: { vi: 'Đại lộ Nam Kinh', en: 'Nanjing Road', zh: '南京路步行街' },
  places: [],
  note: '',
  links: [],
};

test('normalize strips Vietnamese diacritics and lowercases', () => {
  assert.equal(normalize('Đại lộ Nam Kinh'), 'dai lo nam kinh');
});

test('queryTokens splits on whitespace and drops empties', () => {
  assert.deepEqual(queryTokens('  '), []);
  assert.deepEqual(queryTokens('Nam  KINH'), ['nam', 'kinh']);
});

test('cardMatches across Vietnamese, English and Chinese with AND semantics', () => {
  assert.equal(cardMatches(nanjing, null, queryTokens('nam kinh')), true);
  assert.equal(cardMatches(nanjing, null, queryTokens('NANJING')), true);
  assert.equal(cardMatches(nanjing, null, queryTokens('南京')), true);
  assert.equal(cardMatches(nanjing, null, queryTokens('nam hotpot')), false);
  assert.equal(cardMatches(nanjing, null, []), true);
});

test('cardMatches searches Chinese addresses and the day label', () => {
  const card = { title: { vi: 'A' }, places: [{ name: {}, address: '', addressZh: '南京东路20号' }] };
  assert.equal(cardMatches(card, null, queryTokens('东路')), true);
  assert.equal(cardMatches(card, { label: 'Ô Trấn', alt: 'Wuzhen' }, queryTokens('o tran')), true);
});

test('highlightHtml maps matches back to the original text', () => {
  assert.equal(highlightHtml('Đại lộ', ['dai']), '<mark>Đại</mark> lộ');
});

test('highlightHtml escapes HTML and treats regex characters literally', () => {
  assert.equal(highlightHtml('a<b & (c)', ['(c']), 'a&lt;b &amp; <mark>(c</mark>)');
  assert.equal(highlightHtml('<script>', []), '&lt;script&gt;');
});

test('highlightHtml merges overlapping matches', () => {
  assert.equal(highlightHtml('aaa', ['a', 'aa']), '<mark>aaa</mark>');
});

test('escapeHtml handles nullish values', () => {
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(`"'`), '&quot;&#39;');
});
