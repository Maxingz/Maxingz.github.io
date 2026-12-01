import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { randomUUID } from 'node:crypto';

const source = readFileSync(new URL('../visitor-tracker.js', import.meta.url), 'utf8');
function visit(storage, search = '', navigator = {}) {
  const requests = [];
  const element = () => ({ append() {}, showModal() {}, close() {}, remove() {} });
  runInNewContext(source, {
    document: { querySelector: () => null, createElement: element, body: element() },
    location: { origin: 'https://maxingz.github.io', search, href: 'https://maxingz.github.io/' + search },
    navigator, crypto: { randomUUID }, URL, URLSearchParams,
    history: { replaceState() {} },
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    fetch: (url, options) => { requests.push(options); return Promise.resolve(); }
  });
  return requests;
}
test('browser ID survives reloads; separate browsers get different IDs', () => {
  const storage = new Map();
  const first = visit(storage)[0].body;
  assert.equal(visit(storage)[0].body, first);
  assert.notEqual(visit(new Map())[0].body, first);
});
test('exclusion persists, inclusion restores tracking, privacy signals skip tracking', () => {
  const storage = new Map();
  assert.equal(visit(storage, '?analytics=exclude').length, 0);
  assert.equal(visit(storage).length, 0);
  assert.equal(visit(storage, '?analytics=include').length, 0);
  assert.equal(visit(storage).length, 1);
  assert.equal(visit(storage, '', { globalPrivacyControl: true }).length, 0);
  assert.equal(visit(storage, '', { doNotTrack: '1' }).length, 0);
});
