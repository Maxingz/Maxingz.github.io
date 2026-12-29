/* The hangar: the ships at one scale, as small turning pictures on an endless loop. The chosen one is in the
   middle, shows its write-up below and opens its 3D viewer in place. Without this script every write-up shows and the row stays hidden.
   Ships come from the list in the page. No 3D model downloads until "Explore in 3D" is pressed. */
(() => {
  const hangar = document.querySelector('.hangar');
  if (!hangar) return;
  const [stage, row, bar, info, openButton, status] = ['stage', 'ships', 'bar', 'info', 'open', 'status'].map(name => hangar.querySelector(`.hangar-${name}`));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const COLUMNS = 6, STEPS = 36; // pictures across a sheet, and pictures in all
  const ships = [...row.children].map(item => {
    const [width, height] = item.dataset.cell.split('x').map(Number);
    const picture = document.createElement('div');
    picture.className = 'hangar-picture';
    picture.style.backgroundSize = `${COLUMNS * 100}% ${STEPS / COLUMNS * 100}%`;
    item.prepend(picture);
    const text = name => item.querySelector(`.hangar-${name}`).textContent;
    const story = document.getElementById(item.dataset.story);
    item.id = `${story.id}-tab`;
    item.setAttribute('role', 'tab');
    item.setAttribute('aria-controls', story.id);
    story.setAttribute('role', 'tabpanel');
    story.setAttribute('aria-labelledby', item.id);
    story.tabIndex = 0;
    return { item, story, picture, metres: Number(item.dataset.metres), shape: height / width, turn: 2, name: text('name'), fact: text('fact'), note: text('note') };
  });
  row.setAttribute('role', 'tablist');
  row.setAttribute('aria-label', 'Ships side by side at the same scale');
  let chosen = 0, spinning = 0, settling = 0;

  function show(ship) {
    const step = ((Math.round(ship.turn) % STEPS) + STEPS) % STEPS;
    ship.picture.style.backgroundPosition = `${step % COLUMNS / (COLUMNS - 1) * 100}% ${Math.floor(step / COLUMNS) / (STEPS / COLUMNS - 1) * 100}%`;
  }

  // The row runs from one browser edge to the other: the chosen ship in the middle, the others halfway between it and the edges.
  const side = (index, middle) => (index - middle + ships.length + 1) % ships.length - 1; // -1 left, 0 middle, 1 right, 2 and up out of sight
  let place = 0, goal = 0, gliding = 0, width = 0, scale = 0; // place: which ship is in the middle, in between while the row moves

  function layout() {
    width = document.documentElement.clientWidth; // without the scrollbar
    if (stage.hidden || !hangar.clientWidth) return;
    stage.style.width = `${width}px`;
    stage.style.marginLeft = `${-hangar.getBoundingClientRect().left}px`;
    // One size whichever ship is chosen: the widest one has to fit beside each of the others
    const least = width > 600 ? 24 : 6, widest = Math.max(...ships.flatMap(ship => ships.filter(other => other !== ship).map(other => ship.metres / 2 + other.metres)));
    scale = Math.min(2.4, (width / 2 - least * 2) / widest);
    for (const { picture, metres, shape } of ships) {
      picture.style.width = `${metres * scale}px`;
      picture.style.height = `${metres * scale * shape}px`;
    }
    row.style.height = `${Math.max(...ships.map(ship => ship.metres * scale * ship.shape)) + 96}px`;
    arrange();
  }

  function arrange() {
    const from = Math.floor(place), part = place - from, middle = (from % ships.length + ships.length) % ships.length;
    ships.forEach((ship, index) => {
      const after = (middle + 1) % ships.length, out = Math.max(ship.item.offsetWidth, ship.metres * scale) / 2;
      const spot = chosenShip => side(index, chosenShip) > 1 ? width + out : width / 2 + side(index, chosenShip) * (width / 2 + ships[chosenShip].metres * scale / 2) / 2;
      const start = spot(middle), end = spot(after);
      let x = start + (end - start) * part, seen = 1;
      if (side(index, middle) > 1) seen = side(index, after) > 1 ? 0 : part; // waiting beyond the right edge
      else if (side(index, middle) === -1) { // around the back: out at the left edge, in again at the right
        x = part < 0.5 ? start + (-out - start) * part * 2 : width + out + (end - width - out) * (part * 2 - 1);
        seen = part > 0.5 && side(index, after) > 1 ? 0 : Math.abs(part * 2 - 1);
      }
      ship.item.style.transform = `translateX(${x}px) translateX(-50%)`;
      ship.item.style.opacity = seen;
    });
  }

  function glide(now) {
    cancelAnimationFrame(gliding);
    if (now || still.matches) { place = goal; arrange(); return; }
    const from = place, began = performance.now();
    const next = time => {
      const part = Math.min(1, Math.max(0, time - began) / 900);
      place = from + (goal - from) * (1 - (1 - part) ** 3);
      arrange();
      if (part < 1) gliding = requestAnimationFrame(next);
    };
    gliding = requestAnimationFrame(next);
  }

  function spin(ship, steps) {
    cancelAnimationFrame(spinning);
    if (still.matches) return;
    const from = ship.turn, began = performance.now();
    const next = now => {
      const part = Math.min(1, (now - began) / 1400);
      ship.turn = from + steps * (1 - (1 - part) ** 3);
      show(ship);
      if (part < 1) spinning = requestAnimationFrame(next);
    };
    spinning = requestAnimationFrame(next);
  }

  const tell = () => {
    ships.forEach((ship, index) => { ship.story.hidden = index !== chosen; ship.story.inert = false; });
    hangar.closest('.project-entry').dispatchEvent(new Event('toggle')); // the page fades text in line by line and has to find the new lines
  };

  const linked = () => ships.findIndex(ship => `#${ship.story.id}` === location.hash);

  function choose(index, now = still.matches) {
    const to = (index + ships.length) % ships.length, steps = side(to, chosen); // the short way around
    chosen = to;
    goal += steps;
    // Forget a link to another ship, so that following it again still works
    if (linked() >= 0 && linked() !== chosen) history.replaceState(null, '', location.pathname + location.search);
    const ship = ships[chosen];
    ships.forEach(other => {
      other.item.classList.toggle('is-chosen', other === ship);
      other.item.setAttribute('aria-selected', String(other === ship));
      other.item.tabIndex = other === ship ? 0 : -1;
    });
    const name = document.createElement('strong'), fact = document.createElement('span');
    name.textContent = ship.name;
    fact.textContent = ship.fact;
    info.replaceChildren(name, fact);
    openButton.setAttribute('aria-label', `Explore in 3D: ${ship.name}`);
    status.textContent = ship.note;
    layout();
    glide(now);
    spin(ship, (steps || 1) * 12);
    // The write-up changes once the ship has finished turning towards the visitor
    clearTimeout(settling);
    if (now) tell();
    else {
      ships.forEach(other => { other.story.inert = true; });
      settling = setTimeout(tell, 700);
    }
  }

  const [previous, next] = hangar.querySelectorAll('.hangar-step');
  previous.addEventListener('click', () => choose(chosen - 1));
  next.addEventListener('click', () => choose(chosen + 1));
  row.addEventListener('keydown', event => {
    const to = { ArrowLeft: chosen - 1, ArrowRight: chosen + 1, Home: 0, End: ships.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    choose(to);
    ships[chosen].item.focus({ preventScroll: true });
  });

  // Dragging turns the ships; a drag past a quarter of the stage, or a swipe, moves on to the next one
  let drag = null, dropped = -1000;
  stage.addEventListener('pointerdown', event => {
    if (event.button || !event.isPrimary) return;
    cancelAnimationFrame(spinning);
    drag = { x: event.clientX, at: performance.now(), turns: ships.map(ship => ship.turn) };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', event => {
    if (!drag || !event.isPrimary || still.matches) return;
    const across = event.clientX - drag.x;
    ships.forEach((ship, index) => { ship.turn = drag.turns[index] - across / 14; show(ship); });
  });
  const drop = event => {
    if (!drag || !event.isPrimary) return;
    const across = event.clientX - drag.x, quick = performance.now() - drag.at < 350;
    drag = null;
    dropped = performance.now();
    if (event.type === 'pointercancel') return;
    if (Math.abs(across) < 6) {
      const index = ships.findIndex(ship => { const at = ship.item.getBoundingClientRect(); return event.clientX >= at.left && event.clientX < at.right; });
      if (index >= 0 && index !== chosen) choose(index);
    } else if (Math.abs(across) > stage.clientWidth / 4 || (quick && Math.abs(across) > 30)) choose(chosen + (across < 0 ? 1 : -1));
  };
  stage.addEventListener('pointerup', drop);
  stage.addEventListener('pointercancel', drop);
  // Assistive tools can click without a pointer
  row.addEventListener('click', event => {
    const index = ships.findIndex(ship => ship.item.contains(event.target));
    if (performance.now() - dropped > 300 && index >= 0 && index !== chosen) choose(index);
  });

  /* ---------- the 3D viewer ---------- */
  let holder = null, frame = null, timer = 0, ready = false, placed = false;

  function fill(on) {
    frame?.classList.toggle('is-filling', on);
    document.documentElement.classList.toggle('hangar-filling', on);
  }

  function swap(open) {
    stage.hidden = bar.hidden = open;
    openButton.textContent = open ? 'Close 3D view' : 'Explore in 3D';
    openButton.setAttribute('aria-label', open ? 'Close 3D view' : `Explore in 3D: ${ships[chosen].name}`);
    openButton.setAttribute('aria-expanded', String(open));
  }

  function close(message) {
    clearTimeout(timer);
    fill(false);
    const hadFocus = document.activeElement === frame;
    holder?.remove();
    holder = frame = null;
    swap(false);
    status.textContent = message || ships[chosen].note;
    layout();
    if (hadFocus) openButton.focus({ preventScroll: true });
  }

  function open() {
    ready = placed = false;
    holder = document.createElement('div');
    holder.className = 'hangar-holder';
    holder.style.height = `${stage.offsetHeight}px`;
    frame = document.createElement('iframe');
    frame.title = `${ships[chosen].name} 3D viewer`;
    frame.allow = 'fullscreen';
    frame.src = ships[chosen].item.dataset.viewer;
    const failed = () => close('The 3D view could not load, so here is the picture instead.');
    timer = setTimeout(failed, 30000);
    // The viewer says it is ready before its page finishes loading, so silence after that means it is missing.
    frame.addEventListener('load', () => { if (!ready) { clearTimeout(timer); timer = setTimeout(failed, 1500); } });
    holder.append(frame);
    stage.before(holder);
    swap(true);
    status.textContent = '';
  }

  window.addEventListener('message', event => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== location.origin) return;
    const { megahauler: what, value } = event.data || {};
    if (what === 'ready') {
      ready = true;
      clearTimeout(timer);
      fill(false);
      // The frame sits before this button, so move keyboard users into it
      if (document.activeElement === openButton) frame.focus({ preventScroll: true });
    }
    if (what === 'size' && value > 0) {
      holder.style.height = `${value}px`;
      if (!placed) {
        placed = true;
        if (!holder.closest('[inert]')) holder.scrollIntoView({ block: 'start', behavior: still.matches ? 'instant' : 'smooth' });
      }
    }
    // Phones without their own full screen fill the window instead
    if (what === 'fill') fill(value);
  });
  openButton.addEventListener('click', () => { if (frame) close(); else open(); });

  // A link to a ship's write-up chooses that ship
  function follow() {
    const index = linked();
    if (index < 0) return false;
    if (frame) close();
    choose(index, true);
    const section = hangar.closest('.project-entry'), folded = section.querySelector('.project-toggle[aria-expanded="false"]');
    const arrive = () => hangar.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (folded) {
      folded.click();
      section.addEventListener('toggle', arrive, { once: true }); // when it has finished opening
    }
    arrive();
    return true;
  }

  hangar.hidden = false;
  hangar.parentElement.classList.add('has-hangar');
  ships.forEach(show);
  if (follow()) {
    // Line up again once the page above has its height, unless the visitor has already done something
    const again = new AbortController();
    window.addEventListener('load', () => { again.abort(); hangar.scrollIntoView({ block: 'start', behavior: 'instant' }); }, { signal: again.signal });
    for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'click']) window.addEventListener(type, () => again.abort(), { signal: again.signal, capture: true, passive: true });
  }
  else choose(0, true);
  window.addEventListener('hashchange', follow);
  new ResizeObserver(layout).observe(document.documentElement);
  new ResizeObserver(layout).observe(hangar);
  // The pictures wait until the hangar is almost on screen
  const load = () => ships.forEach(ship => { ship.picture.style.backgroundImage = `url("${ship.item.dataset.sheet}")`; });
  if (!('IntersectionObserver' in window)) { load(); return; }
  const near = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    near.disconnect();
    load();
    spin(ships[chosen], 12);
  }, { rootMargin: '400px' });
  near.observe(hangar);
})();
