import { ORES, pocketsIn, showing } from './ore.js?v=3115b9e054d9';
import { dugTo } from './excavate.js?v=8f8547e460b8';

const phases = {
  return: 'Retracting piston', home: 'Carriage home', build: 'Building extension',
  approach: 'Closing gap', contact: 'Extension seated', feed: 'Advancing drills',
  hold: 'Drilling at depth', lock: 'Locking shaft', release: 'Releasing carriage'
};
function text(el, value) {
  if (el.textContent !== value) el.textContent = value;
}
function button(parent, name, click) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = name;
  b.onclick = click;
  parent.append(b);
  return b;
}

// Preserve fine pointer scrubbing while making each arrow press a full second.
export function stepSeconds(event) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const delta = {ArrowLeft:-1, ArrowDown:-1, ArrowRight:1, ArrowUp:1}[event.key];
  if (!delta) return;
  event.preventDefault();
  const slider = event.currentTarget;
  slider.valueAsNumber += delta;
  slider.dispatchEvent(new Event('input', { bubbles:true }));
}

// The command belongs to the timer that just fired. The timer it started
// is shown separately so its delay is never mistaken for the current step.
function command(step) {
  if (step.merge !== undefined) return step.merge ? 'Enable merge block' : 'Disable merge block';
  if (step.lock === true) return 'Lock connector';
  if (step.lock === false) return 'Unlock and feed to '+step.to+' m';
  return step.to === 0 ? 'Retract piston' : 'Extend piston to '+step.to+' m';
}

// Names the ore pockets close to the drill head, seen from inside the shaft. A label gives way to the
// timer box, the buttons, the drill shaft and any label that is already placed.
const WALL = 14.35, SHAFT = 4.2;
function oreLabels(stage) {
  const box = document.createElement('div');
  box.className = 'scene-ores';
  box.setAttribute('aria-hidden', 'true');
  stage.querySelector('canvas').after(box);
  const tags = new Map(), spots = new Map();
  let point, looked;
  const place = (id, name, colour, x, y, z, camera, w, h, rail, placed, seen) => {
    point ??= camera.position.clone();
    point.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    if (point.z > -1) return;
    point.applyMatrix4(camera.projectionMatrix);
    const l = Math.round((point.x + 1) * w / 2), t = Math.round((1 - point.y) * h / 2), half = 18 + name.length * 3.6;
    // Above the spot, or beside it where something is in the way
    const r = [{ l: l - half, r: l + half, t: t - 42, b: t + 8 }, { l: l - 8, r: l + 12 + 2 * half, t: t - 16, b: t + 16 }].find((r) =>
      r.l >= rail + 6 && r.r <= w - 6 && r.t >= 72 && r.b <= h - 8 && !placed.some((o) => r.l < o.r && r.r > o.l && r.t < o.b && r.b > o.t));
    if (!r) return;
    placed.push(r);
    seen.add(id);
    if (!tags.has(id)) {
      const tag = document.createElement('span');
      tag.className = 'scene-ore';
      tag.append(document.createElement('b'));
      tag.firstChild.textContent = name;
      tag.style.setProperty('--ore', '#' + colour.toString(16).padStart(6, '0'));
      box.append(tag);
      tags.set(id, tag);
    }
    tags.get(id).classList.toggle('scene-beside', r.b > t + 10);
    tags.get(id).style.transform = 'translate(' + l + 'px,' + t + 'px)';
  };
  return (s, camera, w, h, rail, busy, show, topStroke) => {
    const seen = new Set(), placed = busy ? [busy] : [];
    // While the next segment is projected and welded. The projector rides on the carriage.
    if (show && camera.position.z > -8 && ['home', 'build'].includes(s.phase)) {
      place('unit', 'Build and repair', 0x59c7ff, 7.5, 17.5, 20, camera, w, h, rail, placed, seen);
      place('projector', 'Projector', 0x59c7ff, 10, 16.2, 2.6 + topStroke - s.piston, camera, w, h, rail, placed, seen);
    }
    const ex = camera.position.x - 12.5, ey = camera.position.y - 12.5;
    if (show && Math.hypot(ex, ey) < WALL && camera.position.z < -8) {
      // The dig changes four times a second at most; the spots stay put in between
      const now = Math.floor((s.lap * 1e3 + s.local) * 2);
      if (now !== looked) { looked = now; spots.clear(); }
      for (let layer = s.lap - 2; layer <= s.lap + 1; layer++) for (const p of pocketsIn(layer)) {
        if (p.place > 1) continue;
        const id = layer + ':' + p.place;
        if (!spots.has(id)) spots.set(id, showing(p, dugTo));
        const spot = spots.get(id);
        if (!spot) continue;
        const [x, y, z] = spot;
        const dx = x - ex, dy = y - ey, k = Math.max(0, Math.min(1, -(ex * dx + ey * dy) / (dx * dx + dy * dy)));
        if (Math.hypot(ex + k * dx, ey + k * dy) < SHAFT) continue;
        place(id, ORES[p.kind].name, ORES[p.kind].flow, 12.5 + x, 12.5 + y, z, camera, w, h, rail, placed, seen);
      }
    }
    for (const [id, tag] of tags) if (!seen.has(id)) { tag.remove(); tags.delete(id); }
  };
}

let timerRect = null;
function timerBox(stage, request) {
  const overlay = document.createElement('div');
  overlay.className = 'scene-timer';
  overlay.innerHTML = `
    <svg aria-hidden="true"><path/><circle r="4"/></svg>
    <div class="timer-box">
      <div role="status"><strong></strong><span></span></div>
      <small></small><i aria-hidden="true">↑</i>
    </div>`;
  stage.querySelector('canvas').after(overlay);
  const box = overlay.querySelector('.timer-box'), leader = overlay.querySelector('svg');
  const line = leader.querySelector('path'), dot = leader.querySelector('circle');
  const title = box.querySelector('strong'), action = box.querySelector('span');
  const next = box.querySelector('small'), arrow = box.querySelector('i');
  let bw = 196, bh = 80, point, id, lastX, lastY, lastBX, lastBY;
  new ResizeObserver(() => {
    if (!box.offsetWidth) return;
    bw = box.offsetWidth;
    bh = box.offsetHeight;
    request();
  }).observe(box);
  return (s, camera, bank, w, h, rail, inspection) => {
    const visible = !inspection || (inspection.system === 'control' &&
      (!inspection.room || inspection.room === 'Timer bank'));
    overlay.toggleAttribute('hidden',!visible);
    if (!visible) return;
    if (id !== s.last.timer) {
      id = s.last.timer;
      text(title, 'Timer '+id);
      text(action, command(s.last));
    }
    text(next, 'Next · Timer '+s.active.timer+' in '+Math.ceil(s.timeLeft)+' s');
    // The GLB stores each timer as several primitives. All share the block
    // pivot, so the label follows its real position through a detail swap.
    const part = bank.get(id)[0];
    point ??= part.position.clone();
    part.getWorldPosition(point).applyMatrix4(camera.matrixWorldInverse);
    const behind = point.z >= -camera.near;
    const angle = Math.atan2(point.x,point.y);
    point.applyMatrix4(camera.projectionMatrix);
    const x = Math.round((point.x+1)*w/2), y = Math.round((1-point.y)*h/2);
    const pad = w < 560 ? 8 : 14, left = rail+pad, right = w-pad-bw;
    const top = w<350 ? 66 : 69, bottom = Math.max(top,h-bh-pad);
    const bankView = inspection?.room === 'Timer bank';
    const out = behind || x<left || x>w-pad || y<pad || y>h-pad ||
      (y<top && (w<=960 || x>w-435));
    let bx, by;
    if (out) {
      // The camera can be down the shaft looking away from the timer bank.
      // Point back to it without drawing a false pin on the drill.
      bx = right;
      by = bankView && w<560 ? top+40 : top;
      arrow.style.transform = 'rotate('+angle.toFixed(3)+'rad)';
    } else {
      const gap = bankView ? 80 : 58;
      const fitsRight = x+gap <= right, fitsLeft = x-gap-bw >= left;
      if (fitsLeft || fitsRight) {
        bx = fitsRight && (!fitsLeft || x>=(left+w)/2) ? x+gap : x-gap-bw;
        by = y-Math.round(bh/2);
      } else {
        // Leave the middle of a narrow viewport free for the tower.
        bx = x > (w+rail)/2 ? left : right;
        const above = bankView ? top+40 : top;
        by = y >= above+bh+12 ? above : y+24;
      }
      by = Math.max(top, Math.min(bottom, by));
      // In the timer close-up, keep the readout above the lower info cards.
      if (inspection) for (const p of inspection.panels) {
        if (p.t>top+bh && p.l<bx+bw && p.r>bx) by = Math.min(by,p.t-bh);
      }
      if (x!==lastX || y!==lastY || bx!==lastBX || by!==lastBY) {
        const endX = Math.max(bx+6,Math.min(bx+bw-6,x));
        const endY = Math.max(by+6,Math.min(by+bh-6,y));
        line.setAttribute('d','M'+x+' '+y+' L'+endX+' '+endY);
        dot.setAttribute('cx',x);
        dot.setAttribute('cy',y);
        lastX=x; lastY=y;
      }
    }
    overlay.classList.toggle('timer-away',out);
    if (bx!==lastBX || by!==lastBY) {
      box.style.transform = 'translate('+bx+'px,'+by+'px)';
      lastBX=bx; lastBY=by;
    }
    timerRect = { l:bx-6, r:bx+bw+6, t:by-6, b:by+bh+6 };
    if (inspection) return timerRect;
  };
}

export function playbackBar(root, movie, { seek, view, chase, reset, time, request }) {
  const miner = !!movie.createCycle, stage = root.querySelector('.ship-stage');
  const bar = document.createElement('div');
  bar.hidden = true;
  const tip = document.createElement('p');
  tip.hidden = true;
  tip.className = 'scene-tip';
  tip.textContent = miner
    ? 'Drag to orbit. Follow moves between the rig, drive and head. The marker shows which timer issued the current command. Change cycles or speed in Settings.'
    : 'Drag to orbit. Reset returns to the automatic camera. Choose a system to inspect it in flight.';
  if (chase) tip.textContent = 'Select a fighter to follow it. Drag to orbit, then scroll or pinch to zoom. Back to ship or Reset returns to Major.';
  tip.textContent += ' Press Space on the model or use Movement in Settings to pause or resume.';
  stage.append(tip);
  bar.tip = tip;
  if (!miner) {
    bar.className = 'scene-overlay';
    stage.append(bar);
    const back = chase && button(bar, 'Back to ship', reset);
    if (back) back.className = 'scene-return';
    bar.update = () => {
      if (!back) return;
      back.toggleAttribute('hidden',chase.index < 0);
      if (!back.hidden) text(back, 'Fighter '+(chase.index+1)+' · Back to ship');
    };
    return bar;
  }

  bar.className = 'ship-playback';
  bar.innerHTML = `
    <div class="scene-angles" role="group" aria-label="Mining camera"></div>
    <div class="scene-depth"><strong></strong><span></span></div>`;
  stage.after(bar);
  new ResizeObserver(() => root.style.setProperty('--playback-height',bar.offsetHeight+'px')).observe(bar);
  const views = ['follow','rig','drive','head'].map((id,i) => {
    const b = button(bar.querySelector('.scene-angles'), ['Follow','Rig','Drive','Head'][i], () => view(id));
    b.dataset.shot = id;
    return b;
  });
  const depth = bar.querySelector('.scene-depth strong'), detail = bar.querySelector('.scene-depth span');
  const settings = document.createElement('div');
  settings.className = 'scene-mining-settings';
  settings.innerHTML = `
    <span class="ship-pop-title">Mining cycle</span>
    <div class="scene-lap"></div>
    <select class="scene-speed" aria-label="Mining playback speed">
      <option value="auto">Quick</option><option value="1">1×</option>
      <option value="6">6×</option><option value="12">12×</option>
    </select>`;
  root.querySelector('.ship-settings').append(settings);
  const lap = settings.querySelector('.scene-lap'), speed = settings.querySelector('select');
  const back = button(lap, '‹', () => seek(time()-movie.period));
  back.setAttribute('aria-label','Previous cycle');
  const current = document.createElement('span');
  lap.append(current);
  button(lap, '›', () => seek(time()+movie.period)).setAttribute('aria-label','Next cycle');
  const skip = button(settings, 'Skip hold', () => seek(Math.floor(time()/movie.period)*movie.period+movie.steps[3].at));
  skip.className = 'scene-skip';
  speed.onchange = request;
  bar.speed = () => speed.value;
  const pin = timerBox(stage, request), nameOres = oreLabels(stage);
  bar.update = (t,mode,shot,camera,bank,w,h,rail,inspection) => {
    const s = movie.state(t);
    bar.marker = pin(s,camera,bank,w,h,rail,inspection);
    nameOres(s,camera,w,h,rail,timerRect,!inspection,movie.steps[2].to);
    back.toggleAttribute('disabled',s.lap === 0);
    text(current, 'Cycle '+(s.lap+1));
    text(depth, phases[s.phase]+' · '+(movie.startingDepth+s.depth).toFixed(1)+' m deep');
    text(detail, s.segments+' segment'+(s.segments===1?'':'s')+' added · '+(s.locked?'Ore to cargo':'Collecting ore'));
    detail.title = 'Piston '+s.piston.toFixed(2)+' m · Merge '+(s.merge?'on':'off')+' · Connector '+(s.locked?'locked':'free');
    skip.toggleAttribute('hidden',s.phase !== 'hold');
    for (const b of views) {
      const pressed = String(!inspection && b.dataset.shot===mode);
      if (b.getAttribute('aria-pressed')!==pressed) b.setAttribute('aria-pressed',pressed);
      b.classList.toggle('scene-following',!inspection && mode==='follow' && b.dataset.shot===shot);
    }
  };
  return bar;
}
