import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { pacificDay, pacificTime } from './time.mjs';

const base = 'https://mg.example.workers.dev';
function environment() {
  const visitors = new Set(), daily = new Set();
  const env = {
    ADMIN_PASSWORD: 'a-random-test-password-long-enough', SESSION_SECRET: 's'.repeat(40), IP_HASH_SECRET: 'i'.repeat(40),
    SITE_ORIGIN: 'https://maxingz.github.io',
    LOGIN_LIMIT: { limit: async () => ({ success: true }) },
    TRACK_LIMIT: { limit: async () => ({ success: true }) },
    DB: {
      prepare(sql) {
        return { sql, args: [], bind(...args) { this.args = args; return this; },
          async first() { return { count: sql.includes('daily_visitors') ? daily.size : visitors.size }; },
          async all() { return { results: [] }; } };
      },
      async batch(statements) {
        visitors.add(statements[0].args[0]); daily.add(statements[1].args.join(':'));
      }
    }
  };
  return { env, visitors };
}
function login(password, origin = base) {
  return new Request(base + '/login', { method: 'POST', headers: { Origin: origin, 'CF-Connecting-IP': '192.0.2.1' }, body: new URLSearchParams({ password }) });
}
test('admin password accepts 10 characters and rejects fewer', async () => {
  const { env } = environment();
  env.ADMIN_PASSWORD = 'test-12345';
  assert.equal((await worker.fetch(login(env.ADMIN_PASSWORD), env)).status, 303);
  env.ADMIN_PASSWORD = 'test-1234';
  assert.equal((await worker.fetch(login(env.ADMIN_PASSWORD), env)).status, 503);
});
test('no credentials, wrong password and cross-origin login reveal no counts', async () => {
  const { env } = environment();
  const page = await worker.fetch(new Request(base), env);
  assert.equal(page.headers.get('Referrer-Policy'), 'same-origin');
  assert.match(await page.text(), /administrator password/);
  assert.equal((await worker.fetch(login('wrong'), env)).status, 401);
  assert.equal((await worker.fetch(login(env.ADMIN_PASSWORD, 'https://evil.example'), env)).status, 403);
  assert.equal((await worker.fetch(login(env.ADMIN_PASSWORD, 'null'), env)).status, 403);
  const missingOrigin = login(env.ADMIN_PASSWORD);
  missingOrigin.headers.delete('Origin');
  assert.equal((await worker.fetch(missingOrigin, env)).status, 403);
});
test('correct password creates a secure session; tampering and expired sessions fail', async () => {
  const { env } = environment();
  const result = await worker.fetch(login(env.ADMIN_PASSWORD), env);
  assert.equal(result.status, 303);
  const cookie = result.headers.get('Set-Cookie');
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(cookie.includes(flag));
  const session = cookie.split(';')[0];
  const view = await worker.fetch(new Request(base, { headers: { Cookie: session } }), env);
  assert.match(await view.text(), /Unique browser visitors today/);
  const invalid = session.slice(0, -1) + (session.endsWith('a') ? 'b' : 'a');
  assert.match(await (await worker.fetch(new Request(base, { headers: { Cookie: invalid } }), env)).text(), /administrator password/);
  const originalNow = Date.now;
  try {
    Date.now = () => originalNow() + 9 * 3600000;
    assert.match(await (await worker.fetch(new Request(base, { headers: { Cookie: session } }), env)).text(), /administrator password/);
  } finally { Date.now = originalNow; }
  const logout = await worker.fetch(new Request(base + '/logout', { method: 'POST', headers: { Origin: base } }), env);
  assert.match(logout.headers.get('Set-Cookie'), /Max-Age=0/);
});
test('counts deduplicate IPs; rejects other origins and respects GPC', async () => {
  const { env, visitors } = environment();
  const track = (ip, extra = {}) => new Request(base + '/track', { method: 'POST', headers: { Origin: env.SITE_ORIGIN, 'CF-Connecting-IP': ip, ...extra } });
  assert.equal((await worker.fetch(track('192.0.2.1'), env)).status, 204);
  await worker.fetch(track('192.0.2.1'), env);
  assert.equal(visitors.size, 1);
  await worker.fetch(track('192.0.2.2'), env);
  assert.equal(visitors.size, 2);
  assert.ok([...visitors].every(id => /^[a-f0-9]{64}$/.test(id)));
  assert.equal((await worker.fetch(track('192.0.2.3', { Origin: 'https://evil.example' }), env)).status, 403);
  await worker.fetch(track('192.0.2.4', { 'Sec-GPC': '1' }), env);
  assert.equal(visitors.size, 2);
});
test('rate limits and missing secrets fail closed', async () => {
  const { env } = environment();
  env.LOGIN_LIMIT.limit = async () => ({ success: false });
  assert.equal((await worker.fetch(login(env.ADMIN_PASSWORD), env)).status, 429);
  delete env.SESSION_SECRET;
  assert.equal((await worker.fetch(new Request(base), env)).status, 503);
});
test('visit migration preserves history, counts page loads and paginates private visitor IDs', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(readFileSync(new URL('./migrations/0001_visitors.sql', import.meta.url), 'utf8'));
    db.prepare('INSERT INTO visitors VALUES (?, ?)').run('historical-id', '2026-01-01');
    db.exec(readFileSync(new URL('./migrations/0002_visit_counts.sql', import.meta.url), 'utf8'));
    db.exec(readFileSync(new URL('./migrations/0003_ip_and_pacific.sql', import.meta.url), 'utf8'));
    db.exec(readFileSync(new URL('./migrations/0004_browser_visitors.sql', import.meta.url), 'utf8'));
    db.exec(readFileSync(new URL('./migrations/0005_page_views.sql', import.meta.url), 'utf8'));
    assert.equal(db.prepare('SELECT visit_count FROM visitors').get().visit_count, 0);
    const { env } = environment();
    env.DB = {
      prepare(sql) {
        return { args: [], bind(...args) { this.args = args; return this; },
          async first() { return db.prepare(sql).get(...this.args); },
          async all() { return { results: db.prepare(sql).all(...this.args) }; },
          run() { return db.prepare(sql).run(...this.args); } };
      },
      async batch(statements) { return statements.map(statement => statement.run()); }
    };
    const track = () => new Request(base + '/track', { method: 'POST', headers: { Origin: env.SITE_ORIGIN, 'CF-Connecting-IP': '192.0.2.9' } });
    assert.equal((await worker.fetch(track(), env)).status, 204);
    db.prepare('UPDATE visitors SET ip_address = NULL, first_seen = NULL WHERE id != ?').run('historical-id');
    assert.equal((await worker.fetch(track(), env)).status, 204);
    const visitor = db.prepare('SELECT * FROM visitors WHERE id != ?').get('historical-id');
    assert.equal(visitor.visit_count, 2);
    assert.match(visitor.id, /^[a-f0-9]{64}$/);
    assert.ok(visitor.last_seen);
    assert.equal(visitor.ip_address, '192.0.2.9');
    assert.equal(visitor.first_seen, null); // Never invent an earlier timestamp for a legacy visitor.
    assert.equal(db.prepare('SELECT day FROM daily_visitors_pt').get().day, pacificDay(visitor.last_seen));
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM visitors').get().count, 2);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM daily_visitors').get().count, 1);
    const browserA = '00000000-0000-4000-8000-000000000001';
    const browserB = '00000000-0000-4000-8000-000000000002';
    const browserTrack = (id, ip, headers = {}) => new Request(base + '/track', {
      method: 'POST', headers: { Origin: env.SITE_ORIGIN, 'CF-Connecting-IP': ip, ...headers }, body: id
    });
    const viewUrl = base + '/track?view=' + browserB + '&path=/projects.html';
    const send = suffix => worker.fetch(new Request(viewUrl + suffix, browserTrack(browserA, '192.0.2.10')), env);
    assert.equal((await send('')).status, 204);
    const opened = '2025-01-01T00:00:00.000Z';
    db.prepare('UPDATE browser_visitors SET first_seen = ?, last_seen = ?').run(opened, opened);
    assert.equal((await send('&ms=65000')).status, 204);
    const timestamps = db.prepare('SELECT first_seen, last_seen FROM browser_visitors');
    const reported = timestamps.get();
    assert.equal(reported.first_seen, opened);
    assert.ok(reported.last_seen > opened);
    await send('&ms=15000');
    assert.deepEqual(timestamps.get(), reported);
    assert.equal((await worker.fetch(browserTrack(browserA, '192.0.2.11'), env)).status, 204);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM browser_visitors').get().count, 1);
    const browserVisitor = db.prepare('SELECT * FROM browser_visitors').get();
    assert.equal(browserVisitor.visit_count, 2);
    assert.equal(browserVisitor.first_seen, opened);
    assert.equal(browserVisitor.ip_address, '192.0.2.11');
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM daily_browser_visitors').get().count, 1);
    await worker.fetch(browserTrack(browserB, '192.0.2.11'), env);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM browser_visitors').get().count, 2);
    assert.equal((await worker.fetch(browserTrack('bad-id', '192.0.2.12'), env)).status, 400);
    assert.equal((await worker.fetch(browserTrack('x'.repeat(1000), '192.0.2.12'), env)).status, 400);
    await worker.fetch(browserTrack(browserA, '192.0.2.12', { 'Sec-GPC': '1' }), env);
    assert.equal(db.prepare('SELECT visit_count FROM browser_visitors WHERE id = ?').get(browserVisitor.id).visit_count, 2);
    const session = (await worker.fetch(login(env.ADMIN_PASSWORD), env)).headers.get('Set-Cookie').split(';')[0];
    const html = await (await worker.fetch(new Request(base, { headers: { Cookie: session } }), env)).text();
    assert.ok(html.includes(browserVisitor.id));
    assert.match(html, /Same IP · 1 other ID</);
    const detail = base + '/visitors/' + browserVisitor.id;
    assert.ok(!(await (await worker.fetch(new Request(detail), env)).text()).includes('/projects.html'));
    const history = await (await worker.fetch(new Request(detail, { headers: { Cookie: session } }), env)).text();
    assert.match(history, /projects\.html/);
    assert.match(history, /1m 5s/);
    assert.ok(html.includes('192.0.2.11'));
    assert.ok(!html.includes('historical-id'));
    assert.match(html, /Exclude this browser/);
    assert.match(html, /<strong>3<\/strong>Page views/);
    const publicHtml = await (await worker.fetch(new Request(base), env)).text();
    assert.ok(!publicHtml.includes(browserVisitor.id));
    assert.ok(!publicHtml.includes('192.0.2.11'));
    assert.ok(html.includes(`/visitors/${browserVisitor.id}/remove?page=1`));
    const remove = (cookie = session, origin = base, method = 'POST') => new Request(
      `${base}/visitors/${browserVisitor.id}/remove?page=2`,
      { method, headers: { Cookie: cookie, Origin: origin } }
    );
    assert.equal((await worker.fetch(remove('', base), env)).status, 401);
    assert.equal((await worker.fetch(remove(session, 'https://evil.example'), env)).status, 403);
    assert.equal((await worker.fetch(remove(session, base, 'GET'), env)).status, 405);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM browser_visitors').get().count, 2);
    // Delete all daily appearances as well as the accumulated page views.
    db.prepare('INSERT INTO daily_browser_visitors VALUES (?, ?)').run('2026-01-01', browserVisitor.id);
    const networkCount = db.prepare('SELECT COUNT(*) AS count FROM visitors').get().count;
    const removed = await worker.fetch(remove(), env);
    assert.equal(removed.status, 303);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM page_views').get().count, 0);
    assert.equal(removed.headers.get('Location'), '/?page=2');
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM browser_visitors').get().count, 1);
    assert.equal(db.prepare('SELECT SUM(visit_count) AS count FROM browser_visitors').get().count, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM daily_browser_visitors WHERE visitor_id = ?').get(browserVisitor.id).count, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM visitors').get().count, networkCount);
    assert.equal((await worker.fetch(remove(), env)).status, 303); // Repeated submission cannot subtract twice.
    await worker.fetch(browserTrack(browserA, '192.0.2.11'), env);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM browser_visitors').get().count, 2);
    assert.equal(db.prepare('SELECT visit_count FROM browser_visitors WHERE id = ?').get(browserVisitor.id).visit_count, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM daily_browser_visitors WHERE visitor_id = ?').get(browserVisitor.id).count, 1);
    for (let i = 0; i < 55; i++) db.prepare('INSERT INTO browser_visitors (id, first_seen, last_seen, ip_address) VALUES (?, ?, ?, ?)').run(`extra-${i}`, '2026-02-01', '2026-02-01', '192.0.2.15');
    const changeIp = db.prepare('UPDATE browser_visitors SET ip_address = ? WHERE id = ?');
    changeIp.run('2001:db8::1', 'extra-0');
    changeIp.run('2001:0DB8:0:0:0:0:0:2', 'extra-9');
    changeIp.run('2001:db8:0:1::2', 'extra-8');
    const secondPage = await (await worker.fetch(new Request(base + '/?page=2', { headers: { Cookie: session } }), env)).text();
    assert.match(secondPage, /Page 2 of 2/);
    assert.match(secondPage, /Shared IPv6 \/64 · 1 other ID<\/summary>\s*<a href="\/visitors\/extra-0"/);
    assert.equal(secondPage.match(/Shared IPv6 \/64/g).length, 1);
  } finally { db.close(); }
});
test('Pacific dates handle midnight and daylight saving boundaries', () => {
  assert.equal(pacificDay('2026-01-02T07:59:59Z'), '2026-01-01');
  assert.equal(pacificDay('2026-01-02T08:00:00Z'), '2026-01-02');
  assert.equal(pacificDay('2026-07-02T06:59:59Z'), '2026-07-01');
  assert.match(pacificTime('2026-03-08T09:59:59Z'), /1:59:59 AM PST/);
  assert.match(pacificTime('2026-03-08T10:00:00Z'), /3:00:00 AM PDT/);
});
