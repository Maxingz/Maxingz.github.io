import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { randomUUID } from 'node:crypto';

const source = readFileSync(new URL('../visitor-tracker.js', import.meta.url), 'utf8');
function visit(storage, search = '', navigator = {}, events = {}) {
  const requests = [];
  const addEventListener = (name, listener) => { events[name] = listener; };
  const document = { querySelector: () => null, createElement: element, body: element(), addEventListener };
  events.hide = hidden => {
    document.hidden = hidden;
    events.visibilitychange();
  };
  function element() {
    return { append() {}, showModal() {}, close() {}, remove() {} };
  }
  runInNewContext(source, {
    document, window: { addEventListener }, performance: { now: () => events.now ?? 0 },
    setInterval(callback) { events.tick = callback; },
    location: { origin: 'https://maxingz.github.io', pathname: '/', search, href: 'https://maxingz.github.io/' + search },
    navigator, crypto: { randomUUID }, URL, URLSearchParams,
    history: { replaceState() {} },
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    fetch: (url, options) => { requests.push({ ...options, params: new URL(url).searchParams }); return Promise.resolve(); }
  });
  return requests;
}
test('visible time excludes background intervals and refreshes get distinct views', () => {
  const events = {};
  const storage = new Map();
  const requests = visit(storage, '?private=value', {}, events);
  events.now = 15000;
  events.tick();
  events.now = 17000;
  events.hide(true);
  events.now = 50000;
  events.tick();
  events.hide(false);
  events.now = 51000;
  events.pagehide();
  assert.deepEqual(requests.map(r => r.params.get('ms')), [null, '15000', '17000', '18000']);
  assert.equal(requests[0].params.get('path'), '/');
  assert.notEqual(requests[0].params.get('view'), visit(storage)[0].params.get('view'));
});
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
