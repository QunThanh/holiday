import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const forms = [...html.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)].map((m) => m[1]);

test('every sheet form exists', () => {
  assert.equal(forms.length, 6);
});

test('pressing Enter submits the primary action, not a cancel button', () => {
  forms.forEach((body) => {
    const submitButtons = [...body.matchAll(/<button\b([^>]*)>/g)].map((m) => m[1]).filter((attrs) => !/type="button"/.test(attrs));
    assert.ok(submitButtons.length > 0, 'form without a submit button');
    assert.match(submitButtons[0], /value="ok"/, 'first submit button must be the primary action');
  });
});

test('the page itself names no particular trip', () => {
  const head = html.slice(0, html.indexOf('<main'));
  assert.doesNotMatch(head, /Thượng Hải|Hàng Châu|2026/);
});
