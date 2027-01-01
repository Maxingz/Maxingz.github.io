/* A short tour of the city viewer, offered once. Each step points at the real control and moves on when the visitor has
   used it or presses Next. The Tour button starts it again. It only reads the page, so city.js needs no changes. */
(() => {
  const $ = (s) => document.querySelector(s);
  const touch = matchMedia('(pointer: coarse)'), compact = matchMedia('(max-width: 980px), (max-height: 560px)');
  const tap = () => (touch.matches ? 'tap' : 'click'), Tap = () => (touch.matches ? 'Tap' : 'Click');
  const store = { get: () => { try { return localStorage.getItem('city-tour'); } catch { return null; } }, set: () => { try { localStorage.setItem('city-tour', 'seen'); } catch { /* private window */ } } };

  // A mouse with one button or the wheel lit, fingertips or a map pin. The CSS moves them.
  const MOUSE = '<rect class="body" x="16" y="5" width="32" height="50" rx="16"/>', WHEEL = '<rect class="wheel" x="29.5" y="12" width="5" height="11" rx="2.5"/>';
  const LEFT = '<path class="lit" d="M31 6.5A14.5 14.5 0 0 0 17.5 21v4H31z"/>', RIGHT = '<path class="lit" d="M33 6.5A14.5 14.5 0 0 1 46.5 21v4H33z"/>';
  const SIDES = '<path class="arrow" d="M8 24l-6 6 6 6M56 24l6 6-6 6"/>';
  const GESTURES = {
    drag: ['Hold the left button and drag', `<g class="slide">${MOUSE}${LEFT}${WHEEL}</g>${SIDES}`],
    swipe: ['Swipe with one finger', `<circle class="lit slide" cx="32" cy="30" r="9"/>${SIDES}`],
    scroll: ['Roll the wheel', `${MOUSE}<rect class="lit roll" x="29.5" y="12" width="5" height="11" rx="2.5"/><path class="arrow" d="M52 20l5-6 5 6M52 38l5 6 5-6"/>`],
    pinch: ['Pinch with two fingers', '<circle class="lit apart" cx="24" cy="34" r="8"/><circle class="lit back" cx="40" cy="26" r="8"/>'],
    pan: ['Hold the right button and drag', `<g class="slide">${MOUSE}${RIGHT}${WHEEL}</g>${SIDES}`],
    slide: ['Slide two fingers together', `<g class="slide"><circle class="lit" cx="23" cy="30" r="8"/><circle class="lit" cx="41" cy="30" r="8"/></g>${SIDES}`],
    pin: ['TAP a pin', '<path class="lit" d="M32 54C26 44 16 36 16 24a16 16 0 1 1 32 0c0 12-10 20-16 30z"/><circle cx="32" cy="24" r="6" fill="#082331"/>'],
  };

  function install() {
    const map = $('#map'), items = $('#items'), [city, districts, transit] = document.querySelectorAll('nav button');
    const on = (tab) => tab.getAttribute('aria-pressed') === 'true';
    const inCity = () => { if (!on(city)) city.click(); };
    const pinsOpen = () => !$('#pin-groups').hidden;
    // The page itself says which place, line or district is open
    const now = () => ({ place: $('#pin-single') ? $('#title').textContent : '', riding: !!$('[data-key="follow"]')?.textContent.startsWith('Pause'), district: !!$('[data-key="explore"]'), playing: $('.motor')?.dataset.on === 'true' });

    const steps = [
      { id: 'turn', text: () => (touch.matches ? 'Swipe sideways to turn the city.' : 'Drag the city to turn and tilt it.'), gesture: () => (touch.matches ? 'swipe' : 'drag') },
      { id: 'zoom', text: () => (touch.matches ? 'Pinch with two fingers to zoom in and out.' : 'Scroll to zoom. It zooms towards your pointer.'), gesture: () => (touch.matches ? 'pinch' : 'scroll') },
      { id: 'pan', text: () => (touch.matches ? 'Slide two fingers together to move across the city.' : 'Drag with the <b>right</b> button to move across the city.'), gesture: () => (touch.matches ? 'slide' : 'pan') },
      { id: 'pins', model: true, enter: inCity, at: () => (pinsOpen() ? $('#pin-high') : $('#pin-picker')),
        text: () => (pinsOpen() ? `The city has ${$('#pin-count').textContent.split('/').pop().trim()} pins. ${Tap()} <b>Highlights</b> to show only a few.` : `${Tap()} <b>POI pins</b> to choose which places appear.`) },
      { id: 'fly', model: true, enter: () => city.click()/* the whole city again, so the pins are in view */, at: () => $('#poi-place'), gesture: () => 'pin',
        text: () => `${Tap()} any pin on the map to fly there, or choose a place from this list.`, done: (was, is) => is.place && is.place !== was.place },
      { id: 'traffic', model: true, enter: inCity, at: () => ($('.motor')?.disabled ? null : $('.motor')), gesture: () => ($('.motor')?.disabled ? (touch.matches ? 'pinch' : 'scroll') : ''), done: (was, is) => is.playing && !was.playing,
        text: () => ($('.motor')?.disabled ? 'Zoom in closer to the streets and the traffic button will light up.' : now().playing ? 'Traffic is moving. Press the same button to pause it.' : `${Tap()} <b>Play traffic</b> to bring the streets to life.`) },
      { id: 'transit', at: () => (on(transit) ? $('[data-key="follow"]') ?? $('#items select') : transit), done: (was, is) => is.riding && !was.riding,
        text: () => (!on(transit) ? `These buttons show the city in different ways. ${Tap()} <b>Transit</b>.` : $('[data-key="follow"]') ? `${Tap()} <b>Follow line</b> to ride along it.` : `Choose a line here, or ${tap()} a coloured path on the map.`) },
      { id: 'districts', at: () => (on(districts) ? $('#items select') : districts), done: (was, is) => is.district && !was.district,
        text: () => (on(districts) ? `Choose a district here, or ${tap()} a coloured area. The ones marked ▶ have game footage.` : `${Tap()} <b>Districts</b> to see how the region is divided.`) },
      { id: 'home', at: () => (finished ? opener : city),
        text: () => (finished ? `That’s the tour. ${Tap()} here to see it again any time.` : `${Tap()} <b>City</b> to go back to the model. If you get lost, <b>Reset view</b> starts the view again.`) },
    ];

    const make = (tag, name) => { const e = document.createElement(tag); if (name) e.className = name; return e; };
    const button = (name, click, look) => { const b = make('button', look); b.type = 'button'; b.textContent = name; b.onclick = click; return b; };
    const card = make('div', 'tour'), text = make('p'), row = make('div'), count = make('span'), dim = make('div', 'tour-dim'), gesture = make('div', 'tour-gesture');
    gesture.setAttribute('aria-hidden', 'true'); // the card says the same in words
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', 'Tour of the controls');
    text.setAttribute('role', 'status');
    card.hidden = dim.hidden = gesture.hidden = true;
    const opener = button('Tour', () => (at >= 0 ? stop() : start()));
    opener.id = 'tour-open';
    opener.setAttribute('aria-label', 'Tour of the controls');
    opener.setAttribute('aria-pressed', 'false');
    const yes = button('Show me', () => { start(); next.focus({ preventScroll: true }); }, 'tour-next'), no = button('No thanks', () => stop());
    const end = button('End tour', () => stop()), back = button('Back', () => go(at - 1)), next = button('Next', () => (at === steps.length - 1 ? stop() : go(at + 1)), 'tour-next');
    row.append(count, no, yes, end, back, next);
    card.append(text, row);
    $('#ink').after(dim);
    const tools = make('div', 'tour-tools'), reset = $('#reset'); // keeps the two buttons together
    reset.replaceWith(tools);
    tools.append(reset, opener);
    document.body.append(gesture, card);

    let at = -1, was = now(), marked = null, finished = false, moved = false, reminder = '', queued = 0;

    // The card stands next to its control with an arrow to it, inside the part of the map the panels leave free
    function stand(mark) {
      const W = innerWidth, H = innerHeight, box = (s) => $(s).getBoundingClientRect(), keep = (v, least, most) => Math.max(least, Math.min(most, v));
      const beside = W > 780 || (W > H && H <= 520); // the panel is at the side, not along the bottom
      const panel = box('aside'), pins = box('#pinbar'), foot = box('footer'), head = box('header'), T = head.bottom + 12;
      const L = beside ? panel.right + 12 : 8, B = beside ? (foot.height ? foot.top : H) - 12 : panel.top - 10;
      let R = beside ? W - 72 : W - 68;
      if (beside && pins.width && (pinsOpen() || mark?.closest('#pinbar'))) R = pins.left - 12;
      const to = mark?.getBoundingClientRect(), x = to && to.left + to.width / 2, y = to && to.top + to.height / 2;
      card.classList.toggle('tour-offer', at < 0);
      if (at < 0) { // the offer waits in the middle of the screen, the CSS sets its size
        card.style.width = '';
        Object.assign(card.style, { left: (W - card.offsetWidth) / 2 + 'px', top: (H - card.offsetHeight) / 2 + 'px' });
        card.dataset.side = '';
        gesture.style.left = (L + R) / 2 + 'px';
        gesture.style.top = B + 'px';
        return;
      }
      card.style.width = Math.max(200, Math.min(310, R - L - 8)) + 'px';
      const w = card.offsetWidth, h = card.offsetHeight;
      let side = '', left = L, top = beside ? T : B - h;
      if (mark?.closest('header')) { side = 'up'; top = T + 6; left = keep(x - w / 2, 8, head.right - w); }
      else if (mark?.closest('aside')) {
        side = beside ? 'left' : 'down';
        if (beside) { left = L + 8; top = keep(y - 30, T, B - h); }
        else top = B - h - 8;
      } else if (mark && beside) { side = 'right'; left = Math.max(8, R - w - 8); top = keep(y - 30, T, B - h); }
      Object.assign(card.style, { left: left + 'px', top: top + 'px' });
      card.dataset.side = side;
      if (side) card.style.setProperty('--arrow', (side === 'up' || side === 'down' ? keep(x - left, 20, w - 20) : keep(y - top, 20, h - 20)) + 'px');
      gesture.style.left = (L + R) / 2 + 'px';
      gesture.style.top = (beside ? B : Math.max(T + gesture.offsetHeight, top - 14)) + 'px';
    }
    function draw(which) {
      gesture.hidden = !which;
      if (!which || gesture.dataset.which === which) return;
      gesture.dataset.which = which;
      gesture.innerHTML = `<svg viewBox="0 0 64 60">${GESTURES[which][1]}</svg><span>${GESTURES[which][0].replace('TAP', Tap())}</span>`;
    }
    const write = (words) => { if (text.dataset.words !== words) { text.dataset.words = words; text.innerHTML = words; } };
    function place() {
      const step = steps[at], away = step?.model && !on(city); // they opened another view during a step about the model
      const mark = away ? city : step?.at?.() ?? null;
      if (step) write(away ? `${Tap()} <b>City</b> to carry on with the tour.` : step.text());
      draw(away ? '' : step ? step.gesture?.() : reminder);
      if (mark !== marked) {
        marked?.classList.remove('tour-at');
        mark?.classList.add('tour-at');
        marked = mark;
        if (mark?.closest('aside')) mark.scrollIntoView({ block: 'nearest' }); // the panel scrolls on a phone
      }
      dim.hidden = at < 0 ? card.hidden : !mark || mark === opener || !mark.closest('header, #pinbar');
      stand(mark);
    }
    // After every change on the page
    function update() {
      queued = 0;
      if (at >= 0 && steps[at].done?.(was, now())) go(at + 1);
      else place();
    }
    const changed = () => { queued ||= requestAnimationFrame(update); };
    function show() {
      const asking = at < 0;
      card.hidden = false;
      count.hidden = end.hidden = back.hidden = next.hidden = asking;
      yes.hidden = no.hidden = !asking;
      opener.setAttribute('aria-pressed', String(!asking));
      if (asking) write('New here? Take a quick tour of the controls.');
      count.textContent = `${at + 1} of ${steps.length}`;
      end.hidden ||= at === steps.length - 1; // Finish does the same there
      back.disabled = at === 0;
      next.textContent = at === steps.length - 1 ? 'Finish' : 'Next';
      place();
    }
    function go(to) {
      at = to;
      finished = false;
      reminder = '';
      steps[at].enter?.();
      was = now();
      show();
    }
    function start() {
      store.set();
      city.click(); // the whole city, whatever was open
      go(0);
    }
    function stop() {
      const focused = card.contains(document.activeElement);
      store.set();
      at = -1;
      card.hidden = true;
      opener.setAttribute('aria-pressed', 'false');
      // How to turn the city, for whoever skipped that part. It goes when they move it.
      if (!moved) reminder = touch.matches ? 'swipe' : 'drag';
      place();
      if (focused) opener.focus({ preventScroll: true });
    }
    const did = (id) => { if (at >= 0 && steps[at].id === id) go(at + 1); };
    const movedIt = (id) => {
      moved = true;
      if (reminder) { reminder = ''; place(); }
      did(id);
    };

    // Turning, zooming and moving, by mouse, touch, keys or the round buttons
    const down = new Map();
    let pair = null, two = false;
    const span = () => { const [a, b] = [...down.values()]; return { gap: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    map.addEventListener('pointerdown', (e) => {
      if (!down.size) two = false;
      down.set(e.pointerId, { x: e.clientX, y: e.clientY, fromX: e.clientX, fromY: e.clientY, side: e.button === 2 || e.shiftKey });
      if (down.size === 2) { two = true; pair = span(); }
    });
    map.addEventListener('pointermove', (e) => { const p = down.get(e.pointerId); if (p) { p.x = e.clientX; p.y = e.clientY; } });
    addEventListener('pointerup', (e) => {
      const p = down.get(e.pointerId);
      if (!p) return;
      const both = down.size === 2 && pair ? span() : null;
      down.delete(e.pointerId);
      if (both) {
        const pinched = Math.abs(Math.log(both.gap / Math.max(1, pair.gap))) > 0.15, slid = Math.hypot(both.x - pair.x, both.y - pair.y) > 30;
        pair = null;
        if (pinched && steps[at]?.id !== 'pan') movedIt('zoom');
        else if (slid) movedIt('pan');
      } else if (!two && Math.hypot(p.x - p.fromX, p.y - p.fromY) > 20) movedIt(p.side ? 'pan' : 'turn');
    });
    addEventListener('pointercancel', (e) => { down.delete(e.pointerId); pair = null; });
    map.addEventListener('wheel', () => movedIt('zoom'), { passive: true });
    map.addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (/^[qe]$/i.test(e.key)) movedIt('turn');
      else if (/^([wasd]|Arrow\w+)$/i.test(e.key)) movedIt('pan');
      else if ('+=-_'.includes(e.key)) movedIt('zoom');
    });
    document.querySelectorAll('#zoom button').forEach((b, i) => b.addEventListener('click', () => movedIt(i === 2 ? 'turn' : 'zoom')));
    $('#pin-high').addEventListener('click', () => did('pins'));
    city.addEventListener('click', () => { if (steps[at]?.id === 'home') { finished = true; place(); } });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || card.hidden || $('dialog[open]') || (at < 0 && !card.contains(document.activeElement))) return;
      e.stopImmediatePropagation();
      stop();
    }, true);

    const watch = new MutationObserver(changed);
    watch.observe(items, { childList: true, subtree: true });
    watch.observe($('nav'), { attributes: true, attributeFilter: ['aria-pressed'], subtree: true });
    watch.observe($('#pin-groups'), { attributes: true, attributeFilter: ['hidden'] });
    const sizes = new ResizeObserver(changed);
    for (const s of ['header', 'aside', '#pinbar']) sizes.observe($(s));
    addEventListener('resize', changed);
    for (const m of [touch, compact]) m.addEventListener('change', changed);

    if (!store.get()) show();
  }

  // The city takes a while to load, and never does where WebGL 2 is missing
  const ready = new MutationObserver(() => {
    if (document.body.classList.contains('loading')) return;
    ready.disconnect();
    install();
  });
  ready.observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();
