import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc } from '../js/html.js';

test('esc escapes html', () => {
  assert.equal(esc('<img src=x onerror="a">&\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
  assert.equal(esc(undefined), '');
});
