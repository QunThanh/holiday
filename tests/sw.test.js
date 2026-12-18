import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const sw = fs.readFileSync(new URL('sw.js', root), 'utf8');
const list = sw.slice(sw.indexOf('APP_SHELL = ['), sw.indexOf('];'));
const shell = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);

// One missing file makes cache.addAll reject, and phones would never get the new version
test('every file of the offline shell exists', () => {
  assert.ok(shell.length > 10);
  shell.forEach((path) => assert.ok(fs.existsSync(new URL(path, root)), path));
});

test('every module is in the offline shell', () => {
  fs.readdirSync(new URL('js/', root)).filter((f) => f.endsWith('.js')).forEach((f) => assert.ok(shell.includes('js/' + f), f));
});
