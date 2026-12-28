(() => {
  // Public endpoint only. Passwords and signing secrets belong in Cloudflare secrets.
  const WORKER_ORIGIN = 'https://mg-visitor-dashboard.awesomemax1000.workers.dev';
  const header = document.querySelector('.header-inner');
  if (header) {
    const logo = document.createElement('a');
    logo.className = 'mg-dashboard-link';
    logo.textContent = 'MG';
    logo.setAttribute('aria-label', 'MG private visitor dashboard');
    logo.href = WORKER_ORIGIN || '#';
    if (!WORKER_ORIGIN) logo.addEventListener('click', event => {
      event.preventDefault();
      const notice = document.createElement('dialog');
      notice.className = 'mg-setup-notice';
      const message = document.createElement('p');
      message.textContent = 'The private dashboard is not connected yet.';
      const close = document.createElement('button');
      close.textContent = 'Close';
      close.addEventListener('click', () => notice.close());
      notice.addEventListener('close', () => notice.remove());
      notice.append(message, close);
      document.body.append(notice);
      notice.showModal();
    });
    header.append(logo);
  }
  const exclusionKey = 'mg-analytics-excluded';
  // Dashboard links return to the site's origin, where its browser storage lives.
  const preference = new URLSearchParams(location.search).get('analytics');
  if (preference === 'exclude' || preference === 'include') {
    try {
      localStorage.setItem(exclusionKey, String(preference === 'exclude'));
      const notice = document.createElement('dialog');
      const message = document.createElement('p');
      message.textContent = preference === 'exclude' ? 'This browser is now excluded from visitor tracking.' : 'Visitor tracking is enabled for this browser.';
      const close = document.createElement('button');
      close.textContent = 'Close';
      close.onclick = () => { notice.close(); notice.remove(); };
      notice.append(message, close);
      document.body.append(notice);
      notice.showModal();
      const cleanUrl = new URL(location.href);
      cleanUrl.searchParams.delete('analytics');
      history.replaceState(null, '', cleanUrl);
    } catch { /* Storage may be disabled. Do not track this visit. */ }
    return;
  }
  if (!WORKER_ORIGIN || location.origin !== 'https://maxingz.github.io' ||
      navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  try {
    if (localStorage.getItem(exclusionKey) === 'true') return;
    let id = localStorage.getItem('mg-visitor-id');
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id || '')) {
      id = crypto.randomUUID();
      localStorage.setItem('mg-visitor-id', id);
    }
    const endpoint = new URL('/track', WORKER_ORIGIN);
    endpoint.searchParams.set('view', crypto.randomUUID());
    endpoint.searchParams.set('path', location.pathname);
    const options = { method: 'POST', body: id, credentials: 'omit', keepalive: true };
    fetch(endpoint.href, options).catch(() => {});

    let visibleSince = document.hidden ? null : performance.now();
    let elapsed = 0;
    function report() {
      if (visibleSince === null) return;
      const now = performance.now();
      elapsed += now - visibleSince;
      visibleSince = now;
      try {
        if (localStorage.getItem(exclusionKey) === 'true') return;
        endpoint.searchParams.set('ms', Math.round(elapsed));
        fetch(endpoint.href, options).catch(() => {});
      } catch { /* Storage access may have been revoked. */ }
    }
    function pause() {
      report();
      visibleSince = null;
    }
    function resume() {
      if (!document.hidden && visibleSince === null) visibleSince = performance.now();
    }
    document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
    window.addEventListener('pagehide', pause);
    window.addEventListener('pageshow', resume);
    setInterval(report, 15000);
  } catch { /* Skip tracking when a persistent browser ID cannot be saved. */ }
})();
