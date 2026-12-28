import { pacificTime } from './time.mjs';
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function shell(content) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>MG · Visitor dashboard</title><style>
  *{box-sizing:border-box}body{margin:0;background:#fffaf5;color:#302720;font:17px/1.6 system-ui,sans-serif}main{max-width:760px;margin:8vh auto;padding:24px}header{display:flex;align-items:center;justify-content:space-between;gap:16px}.logo{border:2px solid #e98137;border-radius:50%;padding:8px;color:#b94d0a;font-weight:800}h1{font-size:28px}label{display:block}input{display:block;width:100%;padding:12px;border:1px solid #b68b6a;border-radius:8px;font:inherit;margin:8px 0 18px}button{background:#ffead4;color:#713b16;border:1px solid #e98137;border-radius:8px;padding:10px 18px;font:inherit;cursor:pointer}a{color:#91430f}.counts{display:flex;flex-wrap:wrap;gap:32px}.counts strong{display:block;font-size:40px}.error{color:#a12820}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:10px;border-bottom:1px solid #dfcbbd}.note{color:#746456;font-size:14px}:focus-visible{outline:3px solid #c96220;outline-offset:3px}
  main:has(.counts){max-width:1440px;padding:32px 40px;margin:48px auto 80px}
  main:has(.counts) header{margin-bottom:40px}
  h2{margin:64px 0 20px}
  .counts{gap:40px 96px;margin:32px 0 56px}
  .note{line-height:1.8;margin:20px 0 28px;max-width:1000px}
  td,th{padding:20px 24px;vertical-align:top}
  nav{margin:24px 0 56px}
  .visitor-table-scroll{overflow-x:auto;margin-top:28px}
  .visitor-table{min-width:1180px;table-layout:fixed}
  .visitor-table th:nth-child(1){width:240px}
  .visitor-table th:nth-child(2){width:320px}
  .visitor-table th:nth-child(3){width:90px}
  .visitor-table th:nth-child(4),.visitor-table th:nth-child(5){width:265px}
  .visitor-table td:nth-child(2){overflow-wrap:anywhere}
  .visitor-remove{margin-top:16px}.visitor-remove button{padding:6px 14px;font-size:14px}
  .visitor-id{display:block;overflow-wrap:anywhere;font-size:14px;line-height:1.7}
  .matches{margin-top:8px;font-size:14px}
  .matches summary{cursor:pointer;color:#803605;background:#ffead4;padding:4px 8px;border-radius:6px;font-weight:600}
  .matches a{display:block;margin:6px 0;overflow-wrap:anywhere}
  @media(max-width:640px){main:has(.counts){padding:24px 16px;margin:16px auto 48px}.counts{gap:24px 40px}h2{margin-top:48px}td,th{padding:16px}}
  </style></head><body><main>${content}</main></body></html>`;
}
export function loginPage(error = '') {
  return shell(`<header><span class="logo">MG</span><a href="https://maxingz.github.io">Back to website</a></header><h1>Private visitor dashboard</h1><p>Enter your administrator password.</p>${error ? `<p role="alert" class="error">${escape(error)}</p>` : ''}<form action="/login" method="post"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" maxlength="256" required autofocus><button>Sign in</button></form>`);
}
function matches(label, ids) {
  if (!ids?.length) return '';
  return `<details class="matches"><summary>${label} · ${ids.length} other ID${ids.length === 1 ? '' : 's'}</summary>
    ${ids.map(id => `<a href="/visitors/${escape(id)}"><code>${escape(id)}</code></a>`).join('')}
  </details>`;
}
function visitorTable(visitors, page, pageCount) {
  return `<h2>Individual visitors</h2><p class="note">Expand a shared IP or IPv6 /64 flag to see other IDs with matching latest addresses. Different people can share a network. Visitor IDs represent browser profiles and remain the same when an IP changes. First seen records the first page load. Last visit shows the latest page load or visible-time report, which may precede closure. Page views include refreshes. Browser-based counts begin with this update; historical IP records are kept separately. Remove deletes a browser entry and its page views from all browser totals, including daily counts. A future visit will count again. Separate IP history is retained.</p><div class="visitor-table-scroll" tabindex="0" role="region" aria-label="Individual visitors table"><table class="visitor-table"><thead><tr><th>Visitor ID</th><th>Latest IP address</th><th>Page views</th><th>First seen (PT)</th><th>Last visit (PT)</th></tr></thead><tbody>${visitors.map(visitor => `<tr><td><a href="/visitors/${escape(visitor.id)}"><code class="visitor-id">${escape(visitor.id)}</code></a><form class="visitor-remove" action="/visitors/${escape(visitor.id)}/remove?page=${page}" method="post"><button type="submit" aria-label="Remove visitor ${escape(visitor.id)}">Remove</button></form></td><td>${escape(visitor.ip_address || 'Pending next visit')}${matches('Same IP', visitor.sameIp)}${matches('Shared IPv6 /64', visitor.samePrefix)}</td><td>${escape(visitor.visit_count)}</td><td>${escape(visitor.first_seen ? pacificTime(visitor.first_seen) : visitor.first_day + ' (legacy UTC date; time unknown)')}</td><td>${escape(pacificTime(visitor.last_seen))}</td></tr>`).join('') || '<tr><td colspan="5">No visitors recorded yet.</td></tr>'}</tbody></table></div><nav aria-label="Visitor pages">${page > 1 ? `<a href="/?page=${page - 1}">Previous</a> · ` : ''}Page ${page} of ${pageCount}${page < pageCount ? ` · <a href="/?page=${page + 1}">Next</a>` : ''}</nav>`;
}
export function dashboardPage(total, today, rows, visitors = [], page = 1, pageCount = 1, networks = 0, views = 0) {
  return shell(`<header><span class="logo">MG</span><form action="/logout" method="post"><button>Sign out</button></form></header><h1>Visitors</h1><div class="counts"><div><strong>${escape(total)}</strong>Unique browser visitors</div><div><strong>${escape(today)}</strong>Unique browser visitors today (PT)</div><div><strong>${escape(views)}</strong>Page views since browser tracking began</div><div><strong>${escape(networks)}</strong>Unique IPs since tracking began</div></div>${visitorTable(visitors, page, pageCount)}<h2>Recent days (Pacific Time)</h2><p class="note">Daily browser counts use Pacific Time (PST or PDT). Historical IP-only visits are not included.</p><table><thead><tr><th>Date (PT)</th><th>Unique browsers</th></tr></thead><tbody>${rows.map(row => `<tr><td>${escape(row.day)}</td><td>${escape(row.count)}</td></tr>`).join('') || '<tr><td colspan="2">No visits recorded yet.</td></tr>'}</tbody></table><p class="note">A browser ID is not an exact person or device count. Different browser profiles, private sessions, or cleared site data can create new IDs. Privacy signals and blockers may prevent counting. Latest IP addresses are visible only after administrator login.</p><h2>Your browser</h2><p>Exclude your own testing from future counts. This setting applies only to the browser where you open the link; it does not remove past visits.</p><p><a href="https://maxingz.github.io/?analytics=exclude">Exclude this browser</a> · <a href="https://maxingz.github.io/?analytics=include">Enable tracking for this browser</a></p><a href="/">Refresh counts</a>`);
}
function duration(ms) {
  if (ms == null) return 'Unavailable';
  if (ms < 1000) return '&lt;1s';
  const seconds = Math.floor(ms / 1000);
  return seconds < 60 ? seconds + 's' : Math.floor(seconds / 60) + 'm ' + seconds % 60 + 's';
}

export function historyPage(visitor, views, start) {
  const rows = views.slice(0, 50).map(view => `<tr>
    <td>${escape(pacificTime(view.started))}</td>
    <td style="overflow-wrap:anywhere">${escape(view.path)}</td>
    <td>${duration(view.visible_ms)}</td>
  </tr>`).join('');
  return shell(`<a href="/">← All visitors</a>
    <h1>Page history</h1>
    <code style="overflow-wrap:anywhere">${escape(visitor.id)}</code>
    <p>${visitor.visit_count} total page views. Earlier visits may lack page details.</p>
    <p class="note">Visible time estimates how long the page was on screen, including idle time. Refresh to see new reports. Missing reports can leave a visit untimed or undercount its duration.</p>
    <div class="visitor-table-scroll"><table>
      <thead><tr><th>Opened (PT)</th><th>Page</th><th>Visible time</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="3">No page details recorded yet.</td></tr>'}</tbody>
    </table></div>
    <nav>${start ? `<a href="?offset=${Math.max(0, start - 50)}">Newer</a>` : ''}
    ${views.length > 50 ? `<a href="?offset=${start + 50}">Older</a>` : ''}</nav>`);
}
