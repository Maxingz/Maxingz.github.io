import { skyFill } from './surfaces.js?v=dbb472109603';
import { createRunning } from './running.js?v=2c053ff748bd';
import { viewLink } from './view-link.js?v=f5b7bf1e96c2';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { playbackBar } from './action-bar.js?v=2f03d0a258b2';

// Load only the activity belonging to the selected viewer.
export async function activityFor(id) {
  let movie;
  if (id === 'auto') {
    const [cycle, timing, ground] = await Promise.all([
      import('./mining-cycle.js?v=936ca44ecd4e'), import('./timeline.js?v=9438df831cab'), import('./earth.js?v=73e392d05825')
    ]);
    movie = { ...timing, ...cycle, startingDepth: ground.startingDepth, horizon: ground.horizon, duration: timing.period };
  } else if (id === 'major') movie = await import('./dogfight.js?v=1ae8ad119146');
  else if (id === 'punk') movie = await import('./flight.js?v=d7d8d1ae49cf');
  else return null;
  return options => createPlayer(id, movie, options);
}

// The action and the parts inspector share the decoded geometry and all GLB
// textures. Only node transforms, instance placements and materials diverge.
// Take this snapshot before the inspector distributes near and far instances.
function actionModel(ship, miner, pairs) {
  const copy = ship.clone(), materials = new Map(), hull = new Map();
  if (!miner) {
    const original = [];
    ship.traverse(o=>{ if (o.isMesh) original.push(o); });
    let index = 0;
    copy.traverse(o=>{ if (o.isMesh) pairs.push({o, source:original[index++]}); });
  }
  copy.traverse(o => {
    if (o.isMesh) {
      if (!materials.has(o.material)) materials.set(o.material, o.material.clone());
      o.material = materials.get(o.material);
      if (!miner && o.material.name === '1 Hull' && o.material.normalMap && o.geometry.hasAttribute('tangent')) {
        // Some tangents run parallel to the face normal. Derive the frame
        // from UVs for the action only, keeping the viewer's geometry intact.
        const source = o.geometry;
        if (!hull.has(source)) {
          const geometry = new THREE.BufferGeometry().setIndex(source.index);
          for (const [name, attr] of Object.entries(source.attributes))
            if (name !== 'tangent') geometry.setAttribute(name, attr);
          hull.set(source, geometry);
        }
        o.geometry = hull.get(source);
      }
    }
    if (miner || !o.name.endsWith('__far')) return;
    const pair = o.parent.children.find(c => c.name === o.name.slice(0,-5));
    if (!pair) return;
    pair.visible = /Propeller|TurretBarrels|_Barrels|LargeRailgun/.test(pair.name);
    o.visible = !pair.visible;
  });
  for (const pair of pairs) pair.solid = pair.o.userData.solid = pair.o.material;
  return copy;
}

// Only called when replacing a detail tier. The inspector disposes the GLB.
// This scene owns its procedural scenery, shadow maps and effect textures.
function release(scene, shared) {
  const assets = new Set();
  const texture = t => {
    if (t?.isTexture && !shared.has(t)) assets.add(t.renderTarget || t);
  };
  scene.traverse(o => {
    if (o.isInstancedMesh || o.isLight) assets.add(o);
    if (o.geometry && !shared.has(o.geometry) && !o.isSprite) assets.add(o.geometry);
    const m = o.material;
    if (!m || assets.has(m)) return;
    assets.add(m);
    Object.values(m).forEach(texture);
    for (const u of Object.values(m.uniforms || {})) texture(u.value);
  });
  for (const asset of assets) asset.dispose?.();
}

function createPlayer(id, movie, { root, renderer, environment, light, ship, liveDetail, request, playing, play, reduced, returnHome }) {
  const miner = id === 'auto', canvas = renderer.domElement;
  const camera = new THREE.PerspectiveCamera(41, 1, .2, 15000);
  if (miner) camera.up.set(0,0,1);
  // A flight orbit is expressed relative to the ship. A mining orbit is
  // expressed in the fixed coordinate system of the ground and building.
  const eye = miner ? camera : camera.clone();
  const controls = new OrbitControls(eye, canvas);
  controls.enabled = false;
  controls.enablePan = false;
  controls.minDistance = id === 'punk' ? 87 : 65;
  controls.maxDistance = 1200;
  controls.rotateSpeed = .84;
  const inv = new THREE.Quaternion();
  const link = viewLink(miner), display = camera.clone(), savedEye = camera.clone();
  let inspection, model, pairs, progress = 1, away = 0, fromAway = 0, changedAt;
  let running, ranAt = 0;
  let scene, animation, shared, active = false, last, time = 0, syncing = false;
  // Elapsed daylight survives seeks, Quick mining, quality changes and flight loops.
  let solarTime = 0;
  let manual = false, reference, mode = 'follow', shot = 'rig';
  const chase = movie.fighterCamera?.({ camera, controls, request, reduced, reset, takeControl });
  const ui = playbackBar(root, movie, {
    seek, view, chase, reset, time: () => time, request
  });
  function sync() { syncing = true; controls.update(); syncing = false; }
  function orbit(ship, frame = ship.quaternion) {
    const reference = inspection ? false : flightOrbit(ship, frame);
    if (id === 'major') frameCamera(camera);
    return reference;
  }
  function frameCamera(eye, heightAt) {
    if (miner) {
      link.inspectionTarget.copy(controls.target);
      savedEye.copy(eye, false);
    }
    link.place(eye, inspection, progress, heightAt);
  }
  function flightOrbit(ship, frame) {
    if (!manual) {
      eye.position.subVectors(camera.position, ship.position).applyQuaternion(inv.copy(frame).invert());
      sync();
      return false;
    }
    camera.position.copy(eye.position).applyQuaternion(frame).add(ship.position);
    camera.up.set(0,1,0).applyQuaternion(frame);
    camera.lookAt(ship.position);
    return reference;
  }
  function takeControl() {
    if (chase?.pending) return;
    link.cancel();
    if (miner) { mode = shot; animation.grab(); }
    else if (!manual) { reference = eye.position.length(); manual = true; }
    request();
  }
  controls.addEventListener('start', takeControl);
  controls.addEventListener('change', () => { if (active && !syncing) request(); });

  // Keep the inspector's high-detail shadow pass isolated from the moving
  // carrier shadow and lake reflection, which both update every frame.
  function withRenderer(work) {
    const autoClear = renderer.autoClear, shadow = renderer.shadowMap;
    const { enabled, autoUpdate, needsUpdate, type } = shadow;
    try {
      renderer.autoClear = true;
      shadow.enabled = !miner || !!animation?.shadows;
      if(miner)shadow.type=THREE.PCFShadowMap;
      shadow.autoUpdate = true;
      work();
    } finally {
      renderer.autoClear = autoClear;
      Object.assign(shadow, { enabled, autoUpdate, needsUpdate, type });
    }
  }
  let lastSelection;
  function replace(source, low, env) {
    const snapshot = miner && animation?.save();
    const next = new THREE.Scene();
    next.environment = env;
    next.environmentIntensity = .55;
    const resources = new Set([env]);
    source.traverse(o => {
      if (!o.isMesh) return;
      resources.add(o.geometry);
      for (const t of Object.values(o.material)) if (t?.isTexture) resources.add(t);
    });
    const nextPairs = [], copy = actionModel(source, miner, nextPairs);
    const options = { light: low, scene: next, model:copy, camera, controls, renderer, orbit, frameCamera, chase };
    let built;
    withRenderer(() => { built = miner ? movie.createCycle({ ...options, request, reduced }) : movie.create(options); });
    if (low && id !== 'punk') skyFill(next, miner, miner ? 2.25 : 1.15);
    lastSelection = null;
    if (snapshot) built.restore(snapshot);
    if (scene) {
      animation.dispose?.();
      for (const {o,solid} of pairs) o.material = solid;
      release(scene, shared);
    }
    model = copy;
    running = miner ? null : createRunning(copy, { flying: true, lifts: movie.lifts });
    if (running) copy.add(running.group);
    pairs = nextPairs;
    link.bind(copy);
    scene = next;
    shared = resources;
    animation = built;
    last = undefined;
  }
  function activate(on, inspector, orbitControls, center, initial) {
    if (!on && chase) {
      if (chase.index >= 0) manual = false;
      chase.leave(true);
    }
    if (!initial) {
      fromAway = away;
      changedAt = performance.now();
      if (on) link.resume(inspector, orbitControls.target);
      else link.inspect(inspector, orbitControls, center);
    }
    if (on && !miner) {
      camera.near = .2;
      camera.far = 15000;
      camera.fov = 41;
      inset = undefined;
    }
    ui.tip.hidden = true;
    active = controls.enabled = on;
    root.classList.toggle('ship-showing', on);
    canvas.style.touchAction = on ? 'none' : 'pan-y';
    ui.hidden = false;
  }
  function reset() {
    chase?.leave();
    manual = false;
    if (miner) animation.reset();
    request();
  }
  function view(which) { mode = which; if (!active) returnHome(); reset(); }
  function seek(t) {
    time = Math.max(0, t);
    last = undefined;
    request();
  }
  function toggle() { play(!playing()); last = undefined; request(); }
  function key(e) {
    if (e.code === 'Space') { e.preventDefault(); toggle(); return; }
    if (e.key === '0') { reset(); return; }
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].includes(e.key)) return;
    e.preventDefault();
    takeControl();
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') controls.rotateLeft(e.key === 'ArrowLeft' ? .12 : -.12);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') controls.rotateUp(e.key === 'ArrowUp' ? .12 : -.12);
    else eye.position.sub(controls.target).multiplyScalar(e.key === '-' ? 1/.9 : .9).add(controls.target);
    controls.update();
  }
  let width, height, inset;
  // One clock for the entire viewer. Selecting a system changes the camera
  // and the nearby traffic, without pausing or restarting the flight path.
  function advance(now) {
    if (last !== undefined && playing()) {
      const dt = Math.max(0, now - last) / 1000;
      solarTime += dt;
      time = miner ? movie.advance(time, dt, ui.speed()) : (time + dt) % movie.duration;
    }
    last = playing() ? now : undefined;
    progress = !changedAt || reduced.matches ? 1 : THREE.MathUtils.smoothstep(now-changedAt,0,1200);
    away = THREE.MathUtils.lerp(fromAway, active ? 0 : 1, progress);
    if (progress === 1) { changedAt = 0; away = active ? 0 : 1; }
    return playing() || progress < 1;
  }

  function frame(eye, w, h, rail) {
    const top = Math.min(rail ? 48 : 58, h * .2);
    eye.setViewOffset(w-rail,h-top,-rail,-top,w,h);
  }

  // Reuse the inspector's system assignments on the moving meshes. The
  // inspector handles deck interiors, cuts and high-detail part closeups.
  function draw(rail, inspect = null) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    inspection = inspect;
    if (w !== width || h !== height || rail !== inset) {
      width = w; height = h; inset = rail;
      frame(camera,w,h,rail);
    }
    const showModel = !inspect || (!inspect.inside && (miner || (!inspect.room && inspect.axis === 'off')));
    withRenderer(() => {
      let eye = camera;
      if (miner) {
        if (inspect) {
          // Keep the moving part outline on the same depth projection. Only
          // the deck pass needs its own, tighter near and far planes.
          eye = inspect.inside ? display.copy(inspect.camera, false) : inspect.camera;
          eye.near = .2;
          eye.far = movie.horizon + eye.position.length();
          eye.updateProjectionMatrix();
          inspect.camera = eye;
        }
        syncing = true;
        shot = animation.update(time, mode, w-rail, inspect, solarTime, away);
        syncing = false;
      } else {
        model.visible = showModel;
        if (showModel && lastSelection !== inspect?.shown) for (const {o,source,solid} of pairs) {
          const selected = !inspect || source.material === source.userData.solid;
          o.material = selected ? solid : source.material;
          o.renderOrder = selected ? 0 : 1;
          o.castShadow = o.receiveShadow = selected && !solid.transparent;
        }
        if (showModel) lastSelection = inspect?.shown;
        // The flight's own flames fade as the visitor leaves the whole ship; these take over where the thrusters are on show
        const now = performance.now();
        running.step(Math.min(.1, (now - ranAt) / 1000), { on: !!inspect?.shown?.nodes?.includes('thrusters'), climb: movie.climb?.(time), time, jump: reduced.matches });
        ranAt = now;
        animation(time, away, showModel ? inspect?.shown : null, solarTime);
      }
      const restore = !miner && showModel && liveDetail(model, eye);
      renderer.render(scene, eye);
      if (restore) restore();
      // Use the camera that rendered the live timer, before restoring the orbit.
      ui.update(time, mode, shot, eye, animation.bank, w, h, rail, inspect);
      if (!inspect) {
        link.capture(eye);
        if (miner) camera.copy(savedEye, false);
      }
    });
    return showModel;
  }
  replace(ship, light, environment);
  // Build the scene's drawing programs while the loading picture still shows.
  // Otherwise the first drawn frame builds them all, and the page freezes.
  function warm() {
    let done;
    withRenderer(() => { done = renderer.compileAsync(scene, camera); });
    return done;
  }
  return {
    warm,
    activate, advance, draw, reset, replace, key, frame, toggle,
    level(eye) { link.level(eye, progress); },
    offset(system,part) { return animation.inspectionOffset(system,part,time); },
    angle(system,part) { return animation.inspectionAngle(system,part,time); },
    get time() { return time; },
    get climb() { return movie.climb?.(time) ?? 0; },
    get lifts() { return movie.lifts; },
    get away() { return away; },
    get active() { return active; },
    get marker() { return ui.marker; },
    get hints() { return !ui.tip.hidden; },
    toggleHints() { ui.tip.hidden = !ui.tip.hidden; },
    zoom(on) { controls.enableZoom = on; },
    suspend() { last = undefined; }
  };
}

