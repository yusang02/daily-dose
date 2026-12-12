import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CACHE_PREFIX } from '../js/config.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const sw = readFileSync(root + 'sw.js', 'utf8');
const walk = (d) => readdirSync(root + d).flatMap((n) => statSync(`${root}${d}/${n}`).isDirectory() ? walk(`${d}/${n}`) : [`${d}/${n}`]);

test('ASSETS lists every app shell file and nothing else', () => {
  const listed = [...sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]).sort();
  const actual = ['index.html', 'manifest.webmanifest', ...['css', 'js', 'icons'].flatMap(walk), ...walk('fonts').filter((f) => f.endsWith('.woff2'))].sort();
  assert.deepEqual(listed, actual);
});

test('sw.js cache prefix equals CACHE_PREFIX', () => {
  assert.equal(sw.match(/startsWith\('([^']+)'\)/)[1], CACHE_PREFIX);
  assert.ok(sw.includes('`' + CACHE_PREFIX + '${VERSION}`'));
});
