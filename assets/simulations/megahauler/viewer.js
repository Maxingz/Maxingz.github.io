import { distancePass, attachDistance, collect as collectDistance } from './distance.js?v=cc3e972b3b06';
import { createRunning, createFans } from './running.js?v=2c053ff748bd';
import { createWear } from './ship-wear.js?v=569e609e4494';
import { surfaces, skyFill } from './surfaces.js?v=dbb472109603';
const root = document.querySelector('#ship-viewer');
const $ = (s) => root.querySelector(s);
const canvas = $('.ship-canvas'), poster = $('.ship-poster'), loadButton = $('.ship-load');
const progress = $('.ship-progress'), resetButton = $('.ship-reset');
const frameBox = $('.ship-frame'), rail = $('.ship-rail'), tools = $('.ship-tools'), card = $('.ship-card'), crumbs = $('.ship-crumbs'), chips = $('.ship-parts'), facts = $('.ship-facts');
const caption = $('.ship-caption'), slider = $('.ship-cut input'), flipButton = $('.ship-flip');
const labels = $('.ship-labels'), leaders = $('.ship-leaders');
const status = $('.ship-status'), help = $('.ship-help');
const params = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

/* Detail: 'high' or 'light' models. Auto starts from cautious hints, then measures the real speed. */
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { value ? localStorage.setItem(key, value) : localStorage.removeItem(key); } catch { /* private mode: forget it */ } },
};
const MODES = ['auto', 'high', 'light'];
const forced = { full: 'high', high: 'high', light: 'light', auto: 'auto' }[params.get('detail')];
let mode = forced ?? (MODES.includes(store.get('ship-detail')) ? store.get('ship-detail') : 'auto');
// Graphics built into the processor, or a chip whose name is hidden, cannot keep High smooth. Apple's own chips can.
function weakChip(name) {
  if (/nvidia|geforce|quadro|\brtx\b|\bgtx\b/i.test(name)) return false;
  if (/apple/i.test(name)) return false;
  if (/intel/i.test(name)) return !/arc.*\b[ab]\d{2,3}/i.test(name); // Arc A770 or B580 is a card; plain Arc Graphics and Arc 140V are built in
  if (/radeon|\bamd\b|\bati\b/i.test(name)) return /radeon(\(tm\))? graphics|vega ?(3|6|7|8|9|10|11)\b|\b\d{3}m\b|\br\d graphics|custom gpu|renoir|raven|cezanne|picasso/i.test(name);
  return true;
}
// Why this device should start light, or null. Memory, cores and connection are only used when the browser reports them.
function slowHint(renderer) {
  const link = navigator.connection, gl = renderer.getContext();
  if (matchMedia('(pointer: coarse)').matches || innerWidth < 700) return 'phone or tablet';
  if (link?.saveData) return 'data saver';
  if (['slow-2g', '2g', '3g'].includes(link?.effectiveType)) return 'slow connection';
  if (navigator.deviceMemory <= 4) return 'little memory';
  if (navigator.hardwareConcurrency <= 4) return 'few processor cores';
  if (renderer.capabilities.maxTextureSize < 8192) return 'small texture limit';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'no graphics card';
  if (weakChip(name)) return 'integrated or unknown graphics';
  return null;
}
let tier = 'high', dead = false;
const fileFor = (what, t = tier) => root.dataset[t === 'light' ? what + 'Light' : what];
const HELP = 'Drag to rotate. Click the model, then scroll to zoom. On a phone, swipe sideways or pinch.';

// What is special about one ship: its systems, room names and a few positions. Each ship has its own file in ships/.
let SYSTEMS, NODE_NAMES, RENAMED = {}, ADDED = [], ROOM_TEXT = {}, ENGINE_TANKS = [], HEALTH = [], HEALTH_FROM = [], VENTS = [], CAPTION = '', INSIDE = null, FINS = null, SCREENS = null, MINING = null, MEND = false, WORN = null, FILL = 0.74;

function fail(message) {
  // Give the page back first, in case the viewer was filling the window
  if (document.fullscreenElement) document.exitFullscreen();
  root.classList.remove('ship-fill');
  document.documentElement.classList.remove('ship-noscroll');
  tell('fill', false);
  for (const el of [canvas, rail, tools, card, facts, $('.ship-decks'), ...root.querySelectorAll('.ship-pop, .ship-hints'), progress, labels, leaders]) el.toggleAttribute('hidden', true);
  poster.hidden = loadButton.hidden = false;
  loadButton.disabled = false;
  loadButton.textContent = 'Try again';
  help.textContent = CAPTION;
  status.textContent = message;
}

function showProgress(loaded, total) {
  const bar = progress.querySelector('progress'), text = progress.querySelector('span');
  const mb = (n) => (n / 1e6).toFixed(1);
  if (total) { bar.value = (100 * loaded) / total; text.textContent = `${mb(loaded)} of ${mb(total)} MB`; }
  else { bar.removeAttribute('value'); text.textContent = 'Loading'; }
}

function tell(what, value) {
  if (parent !== window) parent.postMessage({ megahauler: what, value }, location.origin);
}

// Gives up when nothing has arrived for 30 seconds. alive() restarts the count, and alive(true) ends it, once everything
// is here and only needs unpacking. It counts ticks, not time, so a slow computer that is busy drawing does not give up.
const PATIENCE = 30;
function unlessStuck(work) {
  return new Promise((done, stop) => {
    let idle = 0;
    const timer = setInterval(() => { if (++idle > PATIENCE) { clearInterval(timer); stop(Error('The download stopped')); } }, 1000);
    const alive = (all) => { idle = 0; if (all === true) clearInterval(timer); };
    work(alive).then(done, stop).finally(() => clearInterval(timer));
  });
}
const getJson = (url) => unlessStuck(() => fetch(url).then((r) => { if (!r.ok) throw Error(url + ' ' + r.status); return r.json(); }));

async function start() {
  if (dead) { location.reload(); return; } // the old drawing surface cannot be reused
  loadButton.disabled = true;
  loadButton.hidden = true;
  status.textContent = '';
  progress.hidden = false;
  showProgress(0, 0);
  const began = performance.now();
  let renderer;
  try {
    const THREE = await unlessStuck(() => import('three'));
    const [{ OrbitControls }, { GLTFLoader }, { MeshoptDecoder }, { RoomEnvironment }, { createSpace }, { createHigh, OVERLAY, mendShape }] = await unlessStuck(() => Promise.all([
      import('three/addons/controls/OrbitControls.js'),
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js'),
      import('three/addons/environments/RoomEnvironment.js'),
      root.dataset.activity ? {} : import('./space.js?v=e533e3d50013'),
      import('./high.js?v=6ca38ed6f4e4'),
    ]));
    ({ SYSTEMS, NODE_NAMES, RENAMED = {}, ADDED = [], ROOM_TEXT = {}, ENGINE_TANKS = [], HEALTH = [], HEALTH_FROM = [], VENTS = [], CAPTION = '', INSIDE = null, FINS = null, SCREENS = null, MINING = null, MEND = false, WORN = null, FILL = 0.74 } = await unlessStuck(() => import(new URL(root.dataset.ship, document.baseURI).href)));
    const createMining = MINING && (await unlessStuck(() => import('./mining.js?v=205113582576'))).createMining;
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    // A picture for the ship's screens. Without the file, or if it is slow, the screens stay as they are.
    const picture = SCREENS && new Promise((done) => {
      const image = new Image();
      image.onload = () => done(image);
      image.onerror = () => done(null);
      setTimeout(done, 5000, null);
      image.src = new URL(SCREENS.image, new URL(root.dataset.ship, document.baseURI)).href;
    });
    const lightScreens = async (model, light) => {
      const image = await picture;
      if (!image) return model;
      const parent = new THREE.Group();
      parent.name = 'other';
      const boards = new Map();
      const makeBoard = (w, h) => {
        const page = document.createElement('canvas'), c = page.getContext('2d');
        page.height = light ? 384 : 1024;
        page.width = Math.round((page.height * w) / h);
        c.fillStyle = SCREENS.dark;
        c.fillRect(0, 0, page.width, page.height);
        const s = Math.min(page.width / image.width, page.height / image.height); // whole picture, never stretched
        c.drawImage(image, (page.width - image.width * s) / 2, (page.height - image.height * s) / 2, image.width * s, image.height * s);
        const map = new THREE.CanvasTexture(page);
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = light ? 2 : 8;
        return map;
      };
      for (const { at, size: [w, h] } of SCREENS.places) {
        if (!boards.has(w / h)) boards.set(w / h, makeBoard(w, h));
        const map = boards.get(w / h);
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ name: 'Picture', map, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -12 }));
        screen.material.color.setScalar(SCREENS.glow);
        screen.position.set(...at);
        parent.add(screen);
      }
      model.add(parent);
      return model;
    };
    const load = async (url, level = tier) => {
      // A server that zips files gives the zipped size as the total but counts unzipped bytes, so the website adds the real size: model.glb#bytes
      const distance = level === 'high' && root.dataset.distance && url === fileFor('model', level)
        ? getJson(root.dataset.distance).catch(() => null) : null;
      const real = +url.split('#')[1];
      const { scene: model } = await unlessStuck((alive) => loader.loadAsync(url, (e) => {
        const size = real || e.total, total = e.total || size;
        alive(size > 0 && e.loaded >= size);
        showProgress(size && total * Math.min(1, e.loaded / size), total);
      }));
      // Major's export groups its drive under Other. Both detail meshes
      // need the same parent before the flight and inspection copies split.
      if (NODE_NAMES.has('jump')) {
        const jump = new THREE.Group();
        jump.name = 'jump';
        for (const suffix of ['', '__far']) {
          const drive = model.getObjectByName('other_LargeJumpDrive' + suffix);
          if (!drive) continue;
          drive.traverse(o => { o.name = o.name.replace(/^other_/, 'jump_'); });
          jump.add(drive);
        }
        model.add(jump);
      }
      // Prepare both live and inspection materials before cloning the placements.
      if (distance) attachDistance(model, await distance);
      surfaces(model, level === 'light');
      return SCREENS ? lightScreens(model, level === 'light') : model;
    };
    const hint = slowHint(renderer);
    tier = mode === 'light' || (mode === 'auto' && (hint || store.get('ship-measured') === 'light')) ? 'light' : 'high';
    const descriptions = Promise.all([root.dataset.parts, root.dataset.figures].map((url) => (url ? getJson(url).catch(() => null) : null)));
    const [[parts, figures], ship, activity] = await Promise.all([
      descriptions,
      load(params.get('model') || fileFor('model')),
      root.dataset.activity && unlessStuck(async () => {
        const { activityFor } = await import('./action.js?v=272f2e4a1e3c');
        return activityFor(root.dataset.activity);
      }).catch(error => { console.warn('Action unavailable', error); return null; })
    ]);
    const SUN = new THREE.Vector3(1, 2, 1.5).normalize();
    run({ THREE, OrbitControls, RoomEnvironment, renderer, ship, load, createSpace, SUN, createHigh, createMining, activity, OVERLAY, mendShape, began, hint, parts, figures });
  } catch (error) {
    console.error(error);
    renderer?.dispose();
    fail('The 3D view could not load, so here is a picture instead.');
  }
}

function run({ THREE, OrbitControls, RoomEnvironment, renderer, ship, load, createSpace, SUN, createHigh, createMining, activity, OVERLAY, mendShape, began, hint, parts, figures }) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.localClippingEnabled = true;
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  scene.environmentIntensity = .44;
  const fill = skyFill(scene, NODE_NAMES.has('cutter'));
  let lighting;
  function illuminate(level) {
    fill.visible = level === 'light';
    if (!fill.visible && !lighting) {
      const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
      try { lighting = pmrem.fromScene(room, .04); }
      finally { pmrem.dispose(); room.dispose(); }
    }
    scene.environment = fill.visible ? null : lighting.texture;
  }
  illuminate(tier);
  // Snapshot the original placements before the inspection LOD pass splits
  // instances. Both modes share this renderer and a single animation loop.
  let player;
  if (activity) {
    try {
      player = activity({
        root, renderer, ship, reduced, liveDetail: (model, eye) => liveDetail(model, eye), light: tier === 'light', environment: scene.environment,
        returnHome: () => switchActivity(true),
        request: () => request(), playing: () => spin.on,
        play: on => { spin.on = on; speed.reset(); showMovement(); }
      });
    } catch (error) { console.warn('Action unavailable', error); }
  }
  const space = player ? null : createSpace(MINING ? 'minax' : FINS ? 'msb' : 'mega', SUN, tier === 'light');
  const sun = new THREE.DirectionalLight(0xfff4e7, 2.35);
  sun.position.copy(SUN);
  // body holds the ship in its own coordinates; pivot turns it about its middle
  const pivot = new THREE.Group(), body = new THREE.Group();
  pivot.add(body);
  body.add(ship);
  scene.add(sun, pivot);
  scene.updateMatrixWorld(true);
  const mining = MINING && createMining({ body, conf: MINING, sun: SUN, overlay: OVERLAY });

  /* ---------- parts of the ship ---------- */
  const groups = new Map(); // system node name -> meshes
  // Pulls the cargo container and the four tanks that touch the hydrogen engines out of "storage"
  const split = () => {
    if (!ENGINE_TANKS.length) return;
    const toShip = ship.matrixWorld.clone().invert(), at = new THREE.Matrix4(), c = new THREE.Vector3(), rest = [], cargo = [], fuel = [];
    for (const m of groups.get('storage') ?? []) {
      if (!m.isInstancedMesh) { cargo.push(m); continue; }
      m.geometry.computeBoundingBox();
      const near = [], far = [];
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, at);
        m.geometry.boundingBox.getCenter(c).applyMatrix4(at).applyMatrix4(m.matrixWorld).applyMatrix4(toShip);
        const close = ENGINE_TANKS.some(([x, y, z]) => Math.max(Math.abs(c.x - x), Math.abs(c.y - y), Math.abs(c.z - z)) < 3.7);
        (close ? near : far).push(at.clone());
      }
      const some = new THREE.InstancedMesh(m.geometry, m.material, near.length);
      near.forEach((x, i) => some.setMatrixAt(i, x));
      far.forEach((x, i) => m.setMatrixAt(i, x));
      m.count = far.length;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingBox();
      m.computeBoundingSphere();
      m.matrix.decompose(some.position, some.quaternion, some.scale);
      some.userData = { ...m.userData };
      m.parent.add(some);
      some.updateMatrixWorld(true);
      rest.push(m);
      fuel.push(some);
    }
    groups.set('storage', rest);
    groups.set('cargo', cargo);
    groups.set('engine_tanks', fuel);
  };
  const pickHealth = () => {
    if (!HEALTH.length) return;
    const toShip = ship.matrixWorld.clone().invert(), m4 = new THREE.Matrix4(), at = new THREE.Matrix4(), c = new THREE.Vector3(), found = [], slack = 0.06;
    const within = (p) => HEALTH.findIndex((b) => p.x > b[0] - slack && p.y > b[1] - slack && p.z > b[2] - slack && p.x < b[3] + slack && p.y < b[4] + slack && p.z < b[5] + slack);
    for (const name of HEALTH_FROM) for (const o of groups.get(name) ?? []) {
      m4.multiplyMatrices(toShip, o.matrixWorld);
      const g = o.geometry;
      let copy = null;
      if (o.isInstancedMesh) {
        if (!g.boundingBox) g.computeBoundingBox();
        const keep = [];
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, at);
          if (within(g.boundingBox.getCenter(c).applyMatrix4(at).applyMatrix4(m4)) >= 0) keep.push(at.clone());
        }
        if (keep.length) { copy = new THREE.InstancedMesh(g, o.material, keep.length); keep.forEach((x, i) => copy.setMatrixAt(i, x)); }
      } else if (g.index) {
        const p = g.attributes.position, box = new Int8Array(p.count), keep = [], ix = g.index.array;
        for (let i = 0; i < p.count; i++) box[i] = within(c.fromBufferAttribute(p, i).applyMatrix4(m4));
        for (let i = 0; i < ix.length; i += 3) if (box[ix[i]] >= 0 && box[ix[i + 1]] >= 0 && box[ix[i + 2]] >= 0) keep.push(ix[i], ix[i + 1], ix[i + 2]);
        if (keep.length) {
          const part = new THREE.BufferGeometry();
          for (const [n, a] of Object.entries(g.attributes)) part.setAttribute(n, a);
          part.setIndex(keep);
          copy = new THREE.Mesh(part, o.material);
        }
      }
      if (!copy) continue;
      o.matrix.decompose(copy.position, copy.quaternion, copy.scale);
      copy.userData = { ...o.userData };
      copy.visible = false;
      o.parent.add(copy);
      copy.updateMatrixWorld(true);
      found.push(copy);
    }
    groups.set('health', found);
  };
  const sort = () => {
    ship.updateMatrixWorld(true);
    ship.traverse((o) => {
      if (!o.isMesh) return;
      let name = 'other';
      for (let p = o; p && p !== ship; p = p.parent) if (NODE_NAMES.has(p.name)) name = p.name;
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(o);
    });
    split();
    pickHealth();
  };
  sort();
  const boundsOf = (objects) => objects.reduce((b, o) => b.expandByObject(o), new THREE.Box3());
  const shipBox = boundsOf([ship]);
  // Each system's own blocks, without its conveyors, for framing
  const systemBox = new Map(SYSTEMS.filter((s) => s.nodes && s.id !== 'hub').map((s) => [s.id, boundsOf(s.nodes.filter((n) => !n.startsWith('conveyors')).flatMap((n) => groups.get(n) ?? []))]));
  let hubBox = INSIDE ? new THREE.Box3(new THREE.Vector3(...INSIDE.min), new THREE.Vector3(...INSIDE.max)) : groups.has('hub') ? boundsOf(groups.get('hub')) : null;
  const localPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0); // in ship coordinates
  const plane = localPlane.clone(); // the same cut, following the ship as it turns
  const noCut = [], cut = [plane];
  const hubLocal = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), hubPlane = hubLocal.clone(), hubCutting = [hubPlane]; // the hub has its own cut
  // On a level with "walls", the shell around it is cut lower than what stands inside
  const wallLocal = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4), wallPlane = wallLocal.clone(), wallCutting = [hubPlane, wallPlane];
  const lowLocal = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4), lowPlane = lowLocal.clone(), lowCutting = [hubPlane, lowPlane]; // rooms whose own ceiling hangs lower than the level's
  // Only the interior copy gets these planes. Free cuts use the normal plane.
  const roofPlane = hubPlane.clone();
  const roofCut = [hubPlane, roofPlane], roofWallCut = [hubPlane, wallPlane, roofPlane];
  const cuttingOf = ({ userData: part }) => {
    if (part.roof) return part.wall ? roofWallCut : roofCut;
    if (part.low && !(part.inset && hubCut.seam != null)) return lowCutting;
    return part.wall ? wallCutting : hubCutting;
  };
  const ghost = new THREE.MeshBasicMaterial({ color: '#7fb6e6', transparent: true, opacity: 0.045, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const faint = new THREE.MeshBasicMaterial({ color: '#bff0dc', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  // Blocks of other systems that this system runs through
  const link = new THREE.MeshBasicMaterial({ color: '#ffb066', transparent: true, opacity: 0.26, depthWrite: false, side: THREE.FrontSide });
  const materials = new Set([ghost, faint, link]);
  const cutTint = { value: new THREE.Color(0.16, 0.055, 0.015) };
  const backs = new Map(); // material -> its inner-face version
  const innerOf = (m) => {
    if (!backs.has(m)) {
      const back = m.clone();
      Object.assign(back, { side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 8, clippingPlanes: m.userData.hub ? cuttingOf(m) : cut });
      back.onBeforeCompile = (shader) => {
        shader.uniforms.cutTint = cutTint;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 cutTint;')
          .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, cutTint, .85);');
      };
      backs.set(m, back);
    }
    return backs.get(m);
  };
  const prepare = (object, level = tier) => (pairUp(object), object.traverse((o) => {
    if (!o.isMesh) return;
    if (MEND && level === 'high' && object === ship && !/__far/.test(o.name)) mendShape(o.geometry); // the game's own shapes and the crew quarters need no mending
    if (mining && object === ship) o.material = mining.turn(o);
    const m = o.userData.solid = o.material;
    if (materials.has(m)) return;
    materials.add(m);
    m.userData.hub = object !== ship;
    if (level === 'high') extra.prepare(m);
  }));
  const drawInner = () => {
    const solid = [], hidden = [];
    const sortOut = (o) => {
      if (!o.visible) return;
      if (o.isMesh || o.isLine) {
        if (o.isMesh && o.material === o.userData.solid && o.material.side === THREE.FrontSide) solid.push(o);
        else hidden.push(o);
      }
      for (const c of o.children) sortOut(c);
    };
    sortOut(body);
    for (const o of solid) o.material = innerOf(o.userData.solid);
    for (const o of hidden) o.visible = false;
    renderer.render(scene, camera);
    for (const o of solid) o.material = o.userData.solid;
    for (const o of hidden) o.visible = true;
  };
  /* Leaves out, for one picture, every copy that is outside the view or completely cut away. Nothing visible changes.
     Copies just outside are kept as well, so the list is sent again only now and then while the view turns.
     Shadows are drawn before this, because blocks outside the view still cast them. */
  const lists = new WeakMap(), view = new THREE.Frustum(), viewMatrix = new THREE.Matrix4(), ballAt = new THREE.Vector3(), one = new THREE.Matrix4();
  const listOf = (m) => { // where each copy is and how far it reaches, worked out again only when the copies change
    const from = m.instanceMatrix;
    let l = lists.get(m);
    if (l && l.from === from && l.version === from.version && l.count === m.count) return l;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    const { center, radius } = m.geometry.boundingSphere, n = m.count, balls = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      one.fromArray(from.array, i * 16);
      ballAt.copy(center).applyMatrix4(one);
      balls.set([ballAt.x, ballAt.y, ballAt.z, radius * one.getMaxScaleOnAxis()], i * 4);
    }
    const own = l && l.own.count >= n ? l.own : new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16).setUsage(THREE.DynamicDrawUsage);
    l = { from, version: from.version, count: n, balls, own, shown: new Uint8Array(n), near: new Uint8Array(n), kept: -1 };
    lists.set(m, l);
    return l;
  };
  let owed = false, slidAt = -1e4; // a shadow picture put off for a moment; when a cut was last moved
  let thinning = true; // only switched off to compare pictures
  const corners = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(
    (i & 1 ? shipBox.max : shipBox.min).x, (i & 2 ? shipBox.max : shipBox.min).y,
    (i & 4 ? shipBox.max : shipBox.min).z));
  const thinOut = () => {
    const undo = [], spare = Math.max(2.5, camera.position.distanceTo(controls.target) * 0.08);
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // If the complete hull fits, no individual instance can leave the frustum.
    if (!hub?.visible && !shipCut && corners.every(p =>
      view.containsPoint(ballAt.copy(p).applyMatrix4(body.matrixWorld)))) return () => {};
    body.traverseVisible((m) => {
      if (!m.isInstancedMesh || !m.count) return;
      const l = listOf(m), e = m.matrixWorld.elements, grow = m.matrixWorld.getMaxScaleOnAxis(), planes = [...view.planes, ...(m.material.clippingPlanes ?? [])];
      let kept = 0, near = 0, missing = l.kept < 0;
      for (let i = 0; i < l.count; i++) {
        const x = l.balls[i * 4], y = l.balls[i * 4 + 1], z = l.balls[i * 4 + 2], reach = -l.balls[i * 4 + 3] * grow - 0.01;
        const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
        let least = Infinity;
        for (const { normal: q, constant } of planes) { least = Math.min(least, q.x * X + q.y * Y + q.z * Z + constant - reach); if (least < -spare) break; }
        l.near[i] = least >= -spare ? 1 : 0;
        near += l.near[i];
        if (least >= 0) { kept++; if (!l.shown[i]) missing = true; }
      }
      if (kept === l.count) return;
      undo.push([m, l]);
      if (!kept) { m.visible = false; return; }
      if (missing || l.kept > near * 1.3 + 2) {
        kept = near;
        l.shown.set(l.near);
        for (let i = 0, k = 0; i < l.count; i++) if (l.shown[i]) l.own.array.set(l.from.array.subarray(i * 16, i * 16 + 16), k++ * 16);
        l.own.clearUpdateRanges();
        l.own.addUpdateRange(0, kept * 16);
        l.own.needsUpdate = true;
        l.kept = kept;
      }
      m.instanceMatrix = l.own;
      m.count = l.kept;
    });
    return () => { for (const [m, l] of undo) { m.visible = true; m.instanceMatrix = l.from; m.count = l.count; } };
  };
  const paint = (inside = state.inside) => {
    const inner = () => { if (inside ? hubCut.axis !== 'off' : shipCut) drawInner(); };
    const slow = pace > 22 && !(fins && !inside && fins.at === lastDraw); // the solar fins shade themselves if their shadows lag
    const restore = !inside && !shipCut && (tier === 'light' || root.dataset.distance)
      ? distancePass(ship, camera, canvas.height) : null;
    owed = extra.on && !!extra.shadows(inside ? hubBox : shipBox, inside, slow ? Math.min(250, Math.max(120, pace * 3)) : 0, performance.now() - slidAt < 400);
    if(space)space.lightHull(scene,sun,fill,inside?0:smooth(spin.reflection));
    wear?.aim(inside);
    const putBack = thinning ? thinOut() : () => {};
    if (extra.on) extra.paint(inner, inside ? 1.6 : 4);
    else { inner(); renderer.render(scene, camera); }
    putBack();
    restore?.();
  };
  // Fit the depth range closely around what is shown: a wide range makes nearby surfaces flicker
  const eye = new THREE.Vector3();
  const fitDepth = (inside) => {
    const box = inside ? hubBox : shipBox;
    body.worldToLocal(eye.copy(camera.position));
    const reach = camera.position.distanceTo(controls.target), size = box.getSize(v).length();
    const rock = !inside && mining?.reach(eye);
    camera.near = Math.max(Math.min(box.distanceToPoint(eye), rock ? rock[0] : Infinity) * 0.9, reach * 0.015, 0.2);
    camera.far = Math.max(box.getCenter(v).distanceTo(eye) + size * 0.55, rock ? rock[1] : 0);
    camera.updateProjectionMatrix();
  };
  /* Near and far versions. A model can hold a lighter version of a block as "<name>__far", with the same copies in the same
     order. Each copy is drawn in full only while it is large on screen, the largest first, up to a limit; the rest use the far one. */
  const FULL = 2.5e6, BIG = 70; // triangles, and pixels
  const lods = new Map(); // model -> its pairs
  const frustum = new THREE.Frustum(), lodView = new THREE.Matrix4(), lodAt = new THREE.Vector3(), lodBall = new THREE.Sphere();
  const livePairs = new WeakMap();
  const pairUp = (object, live = false) => {
    // The loader adds _1, _2 and so on to the parts of one block
    const pairs = [], byName = new Map();
    object.traverse((o) => {
      if (!o.isInstancedMesh) return;
      let system = o; // the same block can stand in several systems, such as the two solar fins
      while (system && !NODE_NAMES.has(system.name)) system = system.parent;
      if (!system) return;
      const name = system.name + ':' + o.name.replace(/_\d+$/, '').replace(system.name + '_', '');
      byName.set(name, [...(byName.get(name) ?? []), o]);
    });
    byName.forEach((far, name) => {
      const full = name.endsWith('__far') && byName.get(name.slice(0, -5));
      if (!full || (live && /defences:|Propeller|Turret|_Barrels|LargeRailgun/.test(name))) return;
      if (live) for (const m of full) {
        // A multi-material block has a group above its separate meshes.
        for (let p = m.parent; p && !NODE_NAMES.has(p.name); p = p.parent) p.visible = true;
        m.visible = false;
      }
      const all = far[0].instanceMatrix.array.slice(), n = far[0].count, box = new THREE.Box3();
      for (const m of [...far, ...full]) { m.count = n; m.computeBoundingSphere(); // around every place, or blocks vanish when switched
        m.geometry.computeBoundingBox(); }
      for (const m of full) box.union(m.geometry.boundingBox);
      // The parts of one block share a single list of places
      const lists = [full, far].map((l) => { const a = new THREE.InstancedBufferAttribute(all.slice(), 16); a.setUsage(THREE.DynamicDrawUsage); for (const m of l) m.instanceMatrix = a; return a; });
      for (const m of full) m.count = 0;
      const middle = box.getCenter(new THREE.Vector3()), spots = [];
      for (let i = 0; i < n; i++) spots.push(middle.clone().applyMatrix4(lodView.fromArray(all, i * 16)));
      pairs.push({ name, far, full, all, n, lists, spots, size: box.getSize(new THREE.Vector3()).length(), cost: full.reduce((s, m) => s + m.geometry.index.count / 3, 0), chosen: new Set() });
    });
    if (live) { livePairs.set(object, pairs); return; }
    lods.set(object, pairs);
    levelShown = null;
  };
  const share = (p) => { // hand every copy to one of the two versions
    let a = 0, b = 0;
    for (let i = 0; i < p.n; i++) {
      const near = p.chosen.has(i), to = p.lists[near ? 0 : 1].array, k = near ? a++ : b++;
      for (let j = 0; j < 16; j++) to[k * 16 + j] = p.all[i * 16 + j];
    }
    for (const m of p.full) { m.count = a; m.visible = a !== 0; }
    for (const m of p.far) { m.count = b; m.visible = b !== 0; }
    for (const l of p.lists) l.needsUpdate = true;
  };
  /* Inside, the choice depends on the level only, never on the camera, so nothing changes while looking around:
     first the blocks on that level, then the nearest ones around it. */
  let levelShown = null;
  const chooseLevel = (pairs) => {
    const deck = INSIDE && deckNow(), old = deck && slide.from && slide.deck !== deck ? slide.deck : null;
    // Full detail goes first to the level the cut is passing through: the lower one once the upper one's floor is nearly gone
    const first = old && (slide.now.h > Math.max(old.floor, deck.floor) + 0.6) === (old.floor > deck.floor), key = (deck ? deck.label : 'all') + (old ? ' from ' + old.label + first : '');
    if (levelShown === key) return;
    levelShown = key;
    const box = hubBox.clone(), leaving = old && hubBox.clone(), wish = [];
    if (deck) { box.min.y = deck.floor - 2.5; box.max.y = deck.inner ?? deck.top; }
    if (old) { leaving.min.y = old.floor - 2.5; leaving.max.y = old.inner ?? old.top; }
    for (const p of pairs) for (let i = 0; i < p.n; i++) {
      lodAt.copy(p.spots[i]).applyMatrix4(p.full[0].matrixWorld);
      body.worldToLocal(lodAt);
      if (deck && lodAt.y - p.size / 2 > Math.max(box.max.y, old ? leaving.max.y : -Infinity)) continue; // cut away
      wish.push([Math.min(box.distanceToPoint(lodAt) + (first ? 0.001 : 0), old ? leaving.distanceToPoint(lodAt) + (first ? 0 : 0.001) : Infinity), Math.hypot(lodAt.x, lodAt.z), p, i]);
    }
    wish.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const next = new Map(pairs.map((p) => [p, new Set()]));
    let left = FULL;
    for (const [, , p, i] of wish) if (p.cost <= left) { left -= p.cost; next.get(p).add(i); }
    for (const [p, set] of next) { p.chosen = set; share(p); }
  };
  /* Something placed inside that reaches above a level's ceiling would be sliced by the cut. Draw those again, whole. */
  let wholeFor = null, wholes = []; // one set for a level: its top, how far it reaches, its pieces and a cut of its own
  const dropWholes = () => {
    for (const set of wholes) for (const m of set.pieces) { m.removeFromParent(); backs.get(m.material)?.dispose(); backs.delete(m.material); m.material.dispose(); m.dispose(); }
    wholes = [];
  };
  const showWhole = () => {
    const deck = deckNow(), top = deck && (deck.inner ?? deck.top);
    if (slide.from) { // both levels keep theirs, and each grows out of the moving cut or sinks into it
      if (deck && wholeFor !== levelShown) { // full detail moved to another level: copy the blocks again as they are now
        const decks = new Set([...wholes.map((s) => s.deck), deck]);
        dropWholes();
        for (const d of decks) wholes.push(wholeOf(d, d.inner ?? d.top));
        wholeFor = levelShown;
      }
      for (const s of wholes) {
        const h = slide.now.h, rest = s.top - 0.15, near = smooth(THREE.MathUtils.clamp(1 - Math.abs(h - rest) / 2.4, 0, 1));
        s.local.constant = h > rest && s.reach < Math.max(slide.from.h, slide.goal.h) ? s.reach : Math.max(h, THREE.MathUtils.lerp(h, h + s.reach - rest, near));
        s.plane.copy(s.local).applyMatrix4(body.matrixWorld);
      }
      return;
    }
    const at = deck && Math.abs(cutHeight() - top) < 0.4 ? deck : null, key = hub.uuid + (at ? at.label : null) + (hubCut.seam != null);
    if (wholeFor === key) return;
    wholeFor = key;
    dropWholes();
    if (at) wholes.push(wholeOf(at, top));
    extra.changed(true);
  };
  const wholeOf = (deck, top) => {
    // A cut of its own, out of the way at rest: with none, its drawing programs would differ from the room's
    const pieces = [], local = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4), plane = local.clone().applyMatrix4(body.matrixWorld), cut = [plane];
    let reach = top;
    const blocks = new Map(), box = new THREE.Box3(), toBody = body.matrixWorld.clone().invert(), place = new THREE.Matrix4(), one = new THREE.Matrix4();
    hub.traverseVisible((m) => { // the parts of one block are judged together
      if (!m.isInstancedMesh || !m.count || m.material.userData.wall || m.name.endsWith('_whole')) return;
      if (!INSIDE && !m.material.userData.equipment) return;
      const id = m.parent.uuid + m.name.replace(/_\d+$/, '');
      blocks.set(id, [...(blocks.get(id) ?? []), m]);
    });
    for (const parts of blocks.values()) {
      const all = new THREE.Box3(), first = parts[0], tall = [];
      for (const m of parts) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); all.union(m.geometry.boundingBox); }
      place.multiplyMatrices(toBody, first.matrixWorld);
      for (let i = 0; i < first.count; i++) {
        first.getMatrixAt(i, one);
        box.copy(all).applyMatrix4(one.premultiply(place));
        // Restore only equipment rooted below this seam. Raising the shared
        // plane even a millimetre exposes the bottom of the next gyro.
        const restore = first.material.userData.equipment && hubCut.seam != null && box.max.y > top - .35;
        if (box.min.y < top - 0.6 && (restore || (INSIDE && box.max.y > top + 0.6))) { tall.push(i); reach = Math.max(reach, box.max.y + 0.05); }
      }
      if (tall.length) for (const m of parts) {
        const skin = m.material.clone();
        Object.assign(skin, { onBeforeCompile: m.material.onBeforeCompile, customProgramCacheKey: m.material.customProgramCacheKey, clippingPlanes: cut });
        const whole = new THREE.InstancedMesh(m.geometry, skin, tall.length);
        tall.forEach((i, k) => { m.getMatrixAt(i, one); whole.setMatrixAt(k, one); });
        Object.assign(whole, { castShadow: m.castShadow, receiveShadow: m.receiveShadow, name: m.name + '_whole' });
        skin.userData.hub = false; // both faces follow this block’s own sliding plane
        whole.userData.solid = skin;
        whole.position.copy(m.position); whole.quaternion.copy(m.quaternion); whole.scale.copy(m.scale);
        pieces.push(whole);
        m.parent.add(whole);
      }
    }
    hub.updateMatrixWorld(true);
    return { deck, top, reach, pieces, local, plane };
  };
  const chooseNear = (object, off = false, eye = camera, live = false) => {
    const pairs = (live ? livePairs : lods).get(object);
    if (!pairs?.length) return;
    if (object === hub) { chooseLevel(pairs); return; }
    const height = Math.min(canvas.height, canvas.clientHeight);
    const wish = [], big = live ? 105 : BIG, scale = height / (2 * Math.tan(THREE.MathUtils.degToRad(eye.fov / 2)));
    frustum.setFromProjectionMatrix(lodView.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
    if (!off) for (const p of pairs) {
      const m = p.full[0];
      if (m.material !== m.userData.solid) continue; // see-through systems never need the full version
      for (let i = 0; i < p.n; i++) {
        lodAt.copy(p.spots[i]).applyMatrix4(m.matrixWorld);
        const px = (p.size * scale) / Math.max(1, lodAt.distanceTo(eye.position) - p.size / 2);
        if (px < (p.chosen.has(i) ? big * 0.85 : big) || !frustum.intersectsSphere(lodBall.set(lodAt, p.size / 2))) continue;
        if (m.material.clippingPlanes?.some((c) => c.distanceToPoint(lodAt) < -p.size / 2)) continue; // cut away
        wish.push([px * (p.chosen.has(i) ? 1.1 : 1), p, i]);
      }
    }
    wish.sort((a, b) => b[0] - a[0]);
    const next = new Map(pairs.map((p) => [p, new Set()]));
    let left = live ? 850000 : FULL;
    for (const [, p, i] of wish) if (p.cost <= left) { left -= p.cost; next.get(p).add(i); }
    for (const [p, set] of next) if (set.size !== p.chosen.size || [...set].some((i) => !p.chosen.has(i))) { p.chosen = set; share(p); }
  };

  // In flight, use the same per-instance selection as the inspector. Props
  // and gun parts own their matrices and must stay out of this pass.
  const liveDetail = (model, eye) => {
    if (tier === 'light') return distancePass(model, eye, canvas.height);
    if (!livePairs.has(model)) pairUp(model, true);
    model.updateWorldMatrix(true, true);
    chooseNear(model, false, eye, true);
  };

  /* ---------- camera ---------- */
  const center = shipBox.getCenter(new THREE.Vector3());
  pivot.position.copy(center);
  body.position.copy(center).negate();
  scene.updateMatrixWorld(true);
  const radius = shipBox.getSize(new THREE.Vector3()).length() / 2;
  const camera = new THREE.PerspectiveCamera(35, 1, radius / 200, radius * 20);
  camera.layers.enable(OVERLAY);
  const compact = !!hint && hint !== 'slow connection' && hint !== 'data saver';
  const extra = createHigh({ renderer, scene, camera, sun, direction: SUN, body, compact, dense: !!root.dataset.distance });
  // Thrusters run in the views that show them. The placements are read before the near and far versions are dealt out.
  let running = createRunning(ship, { layer: OVERLAY, flying: !!player || !!MINING, lifts: player?.lifts, flames: MINING?.flames }), turnFans = null;
  body.add(running.group);
  const wear = WORN && createWear({ scene, body, sun, box: shipBox, rooms: WORN });
  wear?.paint(ship, tier === 'light', running.list);
  prepare(ship);
  turnFans = createFans(ship, lods.get(ship), share);
  if (tier === 'high' && root.dataset.distance) collectDistance(ship);
  const rig = NODE_NAMES.has('cutter');
  if (rig) camera.up.set(0,0,1);
  const toY = new THREE.Quaternion().setFromUnitVectors(camera.up, new THREE.Vector3(0,1,0));
  const fromY = toY.clone().invert();
  const controls = new OrbitControls(camera, canvas);
  canvas.style.touchAction = 'pan-y'; // OrbitControls blocks touch scrolling by default
  controls.enablePan = false;
  controls.enableZoom = false; // enabled while the model has focus, so the page can scroll past
  controls.enableDamping = !reduced.matches;
  reduced.addEventListener('change', () => { controls.enableDamping = !reduced.matches; });

  /* Movement: the ship keeps turning by itself, whatever the camera does. Its solar panels swing to face the sun,
     drift off a little and line up again, while it slowly spins about its own axis. Only the setting stops it. */
  const upright = new THREE.Quaternion(), facingSun = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), SUN);
  const roll = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  const saved = store.get('ship-movement');
  const spin = { reflection:1, on: saved ? saved === 'on' : !reduced.matches, clock: 0, speed: 0, level: 0, last: 0 };
  const smooth = (t) => t * t * (3 - 2 * t);
  const turned = (clock, out) => {
    const TURN = 12, HOLD = 3, DRIFT = 14, away = 0.45;
    let k;
    if (clock < TURN) k = smooth(clock / TURN);
    else {
      const t = (clock - TURN) % (HOLD + DRIFT + TURN);
      if (t < HOLD) k = 1;
      else if (t < HOLD + DRIFT) k = 1 - (1 - away) * smooth((t - HOLD) / DRIFT);
      else k = away + (1 - away) * smooth((t - HOLD - DRIFT) / TURN);
    }
    roll.setFromAxisAngle(UP, clock * 0.07); // one spin in about 90 seconds
    return out.slerpQuaternions(upright, facingSun, k).multiply(roll);
  };
  /* Some ships stay still and only their solar fins turn (FINS in the ship's file). The sun moves slowly along an oval
     in the sky and each fin turns about its own rotor, along x, to the angle that catches the most of it. */
  const sunHome = SUN.clone();
  const fins = FINS && { angle: FINS.built, lit: 1, clock: spin.on ? 0 : 99, model: null, nodes: [], shadow: 9 };
  const turnFins = (level, now) => {
    // Every step means new shadows for the whole station, so a slow computer takes fewer, still less than a pixel each
    if (pace > 22 && level === fins.level && now - fins.at < pace * 3 && fins.model === ship) return;
    fins.at = now;
    fins.level = level;
    const a = FINS.start + (spin.clock * Math.PI * 2) / FINS.seconds;
    SUN.set(FINS.wide * Math.cos(a), 1, FINS.long * Math.sin(a)).normalize().lerp(sunHome, level).normalize(); // rooms keep their usual light
    if (!extra.on) sun.position.copy(SUN).add(sun.target.position);
    const best = Math.atan2(SUN.z, SUN.y); // where the panels' faces should point, from straight up towards +z
    fins.angle = FINS.built + (best - FINS.built) * smooth(Math.min(1, (fins.clock + spin.clock) / 4));
    fins.lit = Math.abs(Math.cos(fins.angle) * SUN.y + Math.sin(fins.angle) * SUN.z);
    if (fins.model !== ship) { fins.model = ship; fins.nodes = FINS.nodes.map((n) => ship.getObjectByName(n)).filter(Boolean); }
    for (const n of fins.nodes) n.rotation.x = fins.angle - FINS.built;
    if (partMark.userData.fin) partMark.rotation.x = fins.angle;
    if (Math.abs(fins.angle - fins.shadow) > 0.002) { fins.shadow = fins.angle; extra.changed(false); }
  };
  let engineTime = 0; // how long the thrusters have been running
  let pace = 16, beatAt = 0; // how long one picture keeps this computer busy, in ms
  const turnShip = (now) => {
    const dt = Math.min(0.1, (now - spin.last) / 1000 || 0);
    spin.last = now;
    const still = (rig && (state.axis !== 'off' || !['all','cutting'].includes(state.system))) || state.inside || (!!state.room && !fins && !factsFor?.ringPeakMW) || (!!mining && (state.system !== 'all' || state.axis !== 'off'));
    const reflection=state.system==='all' && !shipCut && !state.inside ? 1 : 0;
    spin.reflection=reduced.matches?reflection:spin.reflection+THREE.MathUtils.clamp(reflection-spin.reflection,-dt/.8,dt/.8);
    const want = spin.on && !still ? 1 : 0;
    spin.speed += THREE.MathUtils.clamp(want - spin.speed, -dt * 2.5, dt * 1.2);
    spin.clock += dt * spin.speed;
    // Inside the hub, or close to a part, the ship eases upright and stays still, then eases back on the way out
    const level = still ? 1 : 0;
    spin.level = reduced.matches ? level : spin.level + THREE.MathUtils.clamp(level - spin.level, -dt / 1.1, dt / 1.1);
    // Also on a sliced whole ship, which this copy stands in for while the flight goes on
    const firing = !rig && !state.inside && (seen.nodes ? seen.nodes.includes('thrusters') : !!player);
    running.step(dt, { on: firing, part: partNow, climb: player?.climb ?? 0, push: mining?.push(spin.clock), time: engineTime += spin.on ? dt : 0, cut: shipCut ? localPlane : null, jump: reduced.matches });
    if (player && !state.inside) turnFans?.((player ? player.time : engineTime) * Math.PI * 2 / 34); // the flight takes 34 seconds
    if (player) {
      // Course motion lives in the world. Keep the positions used for labels
      // and deck cuts in blueprint coordinates, with no second model spin.
      spin.speed = 0;
    } else if (mining) mining.step(dt, { clock: spin.clock, power: spin.speed, shown: !still, camera, height: renderer.domElement.height, jump: reduced.matches });
    else if (rig) {
      // The head rotates about the exported bearing. Return to the saved pose for a labelled close-up.
      const head = ship.getObjectByName('cutter');
      const angle = -spin.clock * Math.PI / 15;
      const next = angle - Math.atan2(Math.sin(angle), Math.cos(angle)) * smooth(spin.level);
      if (Math.abs(head.rotation.z - next) > .0001) { head.rotation.z = next; extra.changed(false); }
    }
    else if (fins) turnFins(smooth(spin.level), now);
    else turned(spin.clock, pivot.quaternion).slerp(upright, smooth(spin.level));
    pivot.updateMatrixWorld(true);
    plane.copy(localPlane).applyMatrix4(body.matrixWorld);
    hubPlane.copy(hubLocal).applyMatrix4(body.matrixWorld); wallPlane.copy(wallLocal).applyMatrix4(body.matrixWorld); lowPlane.copy(lowLocal).applyMatrix4(body.matrixWorld);
    return running.busy || (firing && spin.on) || !player && (spin.reflection!==reflection || want > 0 || spin.speed > 0 || spin.level !== level || !!mining?.state.busy);
  };

  /* ---------- moving between the ship and the hub ----------
     Both models sit in the same place. move.at runs from 0 (ship) to 1 (hub with its roof open): the camera goes in,
     one picture dissolves into the other while the roof is still closed, then the cut slides down to the deck.
     Leaving runs the same thing backwards, from wherever it is, so any button can interrupt it. */
  const move = { at: 0, last: 0, still: 0, stillWas: 0, shadedAt: 0, opened: 1 };
  const between = (from, to) => smooth(THREE.MathUtils.clamp((move.at - from) / (to - from), 0, 1));
  const aimed = () => (state.inside && hub ? 1 : 0);
  const moving = () => move.at !== aimed() || move.still > 0 || !!slide.from;
  /* From one level to another the cut slides, in the same time as the camera. Heights are in ship metres:
     h is the cut, w where the walls stop, l where rooms with a low ceiling are cut. now is what is shown. */
  const slide = { from: null, goal: null, now: null, deck: null, at: 0, began: 0 };
  // Select named blocks, never a whole material shared with a wall or another system.
  const interiorSkins = object => {
    const variants = new Map();
    object.traverse(o => {
      if (!o.isMesh) return;
      const name = o.parent.name + ' ' + o.name;
      // Preserve full cases on freestanding equipment that just crosses a
      // preset. wholeOf checks each instance against the actual deck seam.
      const equipment = /LargeBlockGyro|LargeHydrogenEngine|LargeRefinery|LargeBlockLargeGenerator|LargeBlockLargeContainer/.test(name)
        || /LargeBlockBatteryBlock|LargeHydrogenTank|LargeAssemblerIndustrial|OxygenGenerator|LargeNanobotBuildAndRepairSystem/.test(name)
        || /LargePiston(Base|Top)|PistonSubpart|LargeShipMergeBlock/.test(name)
        || /LargeBlock(Lockers|WeaponRack|LabCabinet|HalfBed|CryoChamber)|VendingMachine|FoodDispenser/.test(name);
      // Trim the overhead shells, but retain the inset units' front frames.
      // The soffit and low-room planes both cut through those frames.
      const inset = /LargeBlockInset(Kitchen|PlantCouch|Bookshelf|Aquarium|EntertainmentCorner|Bed)|InsetRefillStation/.test(name);
      const roof = /Corridor|PassageSciFi|LargeBlockInsetLight|LargeNeonTubes|LargeBlockLight_1corner|Shower|BathroomOpen/.test(name);
      if (!equipment && !roof && !(inset && o.material.userData.low)) return;
      const lowInset = inset && /InsetBed|InsetRefillStation/.test(name);
      const key = o.material.uuid + (equipment ? 'machine' : roof ? 'roof' : lowInset ? 'lowInset' : 'inset');
      if (!variants.has(key)) {
        const skin = o.material.clone();
        Object.assign(skin.userData, { equipment, roof });
        if (inset) {
          // Beds and refill stations still use the low plane for manual cuts.
          skin.userData.low = lowInset;
          skin.userData.inset = true;
        }
        variants.set(key, skin);
      }
      o.material = variants.get(key);
    });
  };
  const cutGoal = () => {
    const pad = (hubBox.max.y - hubBox.min.y) * 0.002;
    const h = THREE.MathUtils.lerp(hubBox.min.y - pad, hubBox.max.y + pad, hubCut.at / 100);
    const seam = hubCut.seam;
    return { h, roof: seam == null ? h : seam - .58, w: hubCut.walls || 1e4, l: hubCut.low || 1e4 };
  };
  const stepSlide = (now) => {
    if (hubCut.axis !== 'y' || hubCut.flip) { slide.from = slide.now = null; return; }
    const goal = slide.goal = cutGoal();
    if (slide.from && hubCut.at !== slide.at) slide.from = null; // the cut was moved by hand
    if (slide.from) {
      const { from } = slide, t = Math.min(1, (now - (slide.began ||= now)) / 2000), e = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2; // the camera's own pace
      const up = goal.h > from.h, low = up ? from : goal, high = up ? goal : from, s = up ? e : 1 - e, lerp = THREE.MathUtils.lerp, h = lerp(low.h, high.h, s);
      // The lower level's walls grow up to the cut first, so nothing of the upper level is shown without its floor
      if (t < 1) { slide.now = { h, roof: lerp(low.roof, high.roof, s), w: lerp(Math.min(low.w, low.h), Math.min(h, high.w), smooth(Math.min(1, s / 0.3))), l: lerp(Math.min(low.l, low.h), Math.min(high.l, high.h), s) }; }
      else slide.from = null;
      if (!slide.from || now - move.shadedAt > 120) { extra.changed(true); move.shadedAt = now; }
    }
    if (!slide.from) slide.now = goal;
  };
  const setPlane = (local, box, { axis, flip }, at) => {
    const pad = (box.max[axis] - box.min[axis]) * 0.002, p = THREE.MathUtils.lerp(box.min[axis] - pad, box.max[axis] + pad, at / 100);
    local.normal.set(0, 0, 0)[axis] = flip ? 1 : -1;
    local.constant = flip ? -p : p;
  };
  // Puts one of the two models in place for drawing
  const stage = (inside) => {
    for (const meshes of groups.values()) for (const m of meshes) m.visible = !inside && m.userData.show && (!m.isInstancedMesh || m.count > 0);
    if (hub) hub.visible = inside;
    running.group.visible &&= !inside;
    if (mining) mining.group.visible = !inside && mining.state.show > 0;
    vents.visible = !inside && seen.id === 'air' && !state.room;
    partMark.visible = !inside && !!partNow;
    mark.visible = inside && !!roomNow && !slide.from;
    // Orange-brown cuts on the ship, dark walls like a floor plan in the hub
    if (inside) cutTint.value.setRGB(0.035, 0.05, 0.075); else cutTint.value.setRGB(0.16, 0.055, 0.015);
  };
  const drawOne = (inside) => {
    stage(inside);
    renderer.clear();
    fitDepth(inside);
    if (player) {
      const live = player.draw(railWidth, {
        camera, target: controls.target, inside, system: state.system, room: state.room,
        shown: seen, axis: state.axis, plane, panels
      });
      if (live) {
        if (partMark.visible) renderer.render(partMark,camera);
        return;
      }
    } else space.render(renderer, camera, inside, spin.clock);
    renderer.clearDepth();
    paint(inside);
  };
  const shotSize = new THREE.Vector2(), shotScene = new THREE.Scene(), shotCamera = new THREE.Camera();
  let shot = null;
  const shotLook = new THREE.ShaderMaterial({
    uniforms: { picture: { value: null }, amount: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform sampler2D picture; uniform float amount; varying vec2 at; void main() { gl_FragColor = vec4(texture2D(picture, at).rgb, amount); }',
  });
  const shotQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shotLook);
  shotQuad.frustumCulled = false;
  shotScene.add(shotQuad);
  const keepShot = () => { // copies what is on the canvas
    renderer.getDrawingBufferSize(shotSize);
    if (shot && (shot.image.width !== shotSize.x || shot.image.height !== shotSize.y)) { shot.dispose(); shot = null; }
    shot ??= new THREE.FramebufferTexture(shotSize.x, shotSize.y);
    renderer.copyFramebufferToTexture(shot);
    shotLook.uniforms.picture.value = shot;
  };
  const layShot = (amount) => { shotLook.uniforms.amount.value = amount; renderer.render(shotScene, shotCamera); };
  // With reduced motion the view jumps, so fade out of the last picture instead
  const freeze = () => {
    if (!reduced.matches || warming) return;
    drawOne(move.at >= 0.45);
    keepShot();
    move.still = 1;
  };
  const drawView = (now) => {
    const dt = Math.min(0.1, (now - move.last) / 1000 || 0), to = aimed();
    move.last = now;
    if (!hub) move.at = 0;
    else if (reduced.matches) move.at = to;
    else move.at += THREE.MathUtils.clamp(to - move.at, -dt / 1.4, dt / 2);
    const mix = between(0.28, 0.6), opened = between(0.55, 1);
    if (hub && hubCut.axis !== 'off') {
      setPlane(hubLocal, hubBox, hubCut, hubCut.axis === 'y' && !hubCut.flip ? THREE.MathUtils.lerp(100, hubCut.at, opened) : hubCut.at);
      const { h, w, l } = slide.now ?? { w: hubCut.walls || 1e4, l: hubCut.low || 1e4 };
      if (slide.from) hubLocal.constant = THREE.MathUtils.lerp(hubLocal.constant, h, opened);
      wallLocal.constant = w < 1e4 ? THREE.MathUtils.lerp(hubBox.max.y, w, opened) : 1e4;
      lowLocal.constant = l < 1e4 ? THREE.MathUtils.lerp(hubBox.max.y, l, opened) : 1e4;
      hubPlane.copy(hubLocal).applyMatrix4(body.matrixWorld);
      wallPlane.copy(wallLocal).applyMatrix4(body.matrixWorld); lowPlane.copy(lowLocal).applyMatrix4(body.matrixWorld);
      roofPlane.copy(hubPlane);
      if (slide.now) {
        roofPlane.constant += opened * (slide.now.roof - slide.now.h);
      }
      // Sunlight follows the opening roof, a few times a second while it slides
      if (opened !== move.opened && (now - move.shadedAt > 120 || opened === 1 || opened === 0)) { extra.changed(true); move.shadedAt = now; move.opened = opened; }
    }
    if (mix > 0 && mix < 1) {
      drawOne(false);
      keepShot();
      drawOne(true);
      layShot(1 - mix);
    } else drawOne(mix === 1);
    const faded = move.still > 0;
    if (faded) { layShot(smooth(move.still)); move.still = Math.max(0, move.still - Math.max(dt, 0.016) / 0.3); }
    const busy = moving();
    if (!busy && shot) { shot.dispose(); shot = null; }
    // Labels and part lists wait until the view has arrived
    root.classList.toggle('ship-moving', to ? move.at < 0.85 || !!slide.from : move.at > 0.15);
    return busy || faded; // the last trace of the fade needs one clean picture after it
  };

  let visible = true, frame = 0, flight = null, dragging = false, lastDraw = 0;
  const period = 1000 / 30;
  let drawnAt = 0, nextDraw = 0; // only consecutive, requested frames count
  const draw = (now) => {
    frame = 0;
    if (beatAt && now - beatAt < 300) pace += (now - beatAt - pace) * 0.2;
    beatAt = 0;
    if (!visible || warming) { drawnAt = 0; return; }
    const busy = flight || dragging || controls.busy || moving();
    // Advance a deadline instead of rounding every interval up to a refresh.
    // At 75 Hz this alternates two and three refreshes per frame.
    if (!busy && drawnAt && now + .5 < nextDraw) { request(); return; }
    nextDraw = busy || !drawnAt ? now + period : Math.max(now, nextDraw + period);
    lastDraw = now;
    if (drawnAt && !moving() && !hubLoading) watchSpeed(now - drawnAt, now, busy);
    drawnAt = 0;
    const underway = player?.advance(now);
    if (player?.active) {
      player.draw(railWidth);
      if (underway) { drawnAt = now; request(); }
      return;
    }
    const turning = turnShip(now) || underway;
    follow();
    if (flight) flight(now);
    controls.busy = controls.update() && controls.enableDamping;
    player?.level(camera);
    saySun(now);
    camera.updateMatrixWorld();
    if (move.at < 1 && (!player || (!rig && (state.room || state.axis !== 'off')))) chooseNear(ship);
    if (hub) stepSlide(now);
    if (hub && move.at > 0) { chooseNear(hub); showWhole(); }
    const crossing = drawView(now);
    beatAt = now;
    const gliding = placeLabels();
    if (crossing || flight || turning || controls.busy || owed) { drawnAt = now; request(); }
    else if (gliding) glideLabels();
  };
  // Paused models have a complete frame. Settle DOM labels without redrawing it.
  let labelFrame = 0;
  const glideLabels = () => {
    if (labelFrame || frame || !visible || warming || player?.active) return;
    labelFrame = requestAnimationFrame(() => {
      labelFrame = 0;
      if (!frame && visible && !warming && !player?.active && placeLabels()) glideLabels();
    });
  };
  let warming = true; // the first picture waits until the ship is ready
  const request = () => { if (!frame && visible) frame = requestAnimationFrame(draw); };
  controls.addEventListener('change', request);
  let touched = false; // whether the camera was moved by hand since the last flight
  controls.addEventListener('start', () => { flight = null; dragging = touched = true; });
  controls.addEventListener('end', () => { dragging = false; });
  // Drop leftover spin so keys and reset land exactly where asked
  const settle = () => { const d = controls.enableDamping; controls.enableDamping = false; controls.update(); controls.enableDamping = d; };

  const HOME = new THREE.Vector3(...(MINING?.view ?? (rig ? [1.4, .85, -1.1] : player ? [1.32, .73, -1.12] : [1, .55, 1.3]))).normalize();
  // The camera looks at a point on the ship and goes along with it as the ship turns
  const anchor = new THREE.Vector3(), anchorNow = new THREE.Vector3(), anchorWas = new THREE.Vector3();
  const anchorOffset = (p, part) => {
    if (player && rig && !state.inside) p.add(player.offset(state.system, part));
    return p;
  };
  const follow = () => {
    if (player && rig && partNow && !state.inside) {
      anchorOffset(boxOf(partNow).getCenter(partMark.position), state.room);
      partMark.rotation.z = player.angle(state.system, state.room);
    }
    anchorOffset(anchorNow.copy(anchor), state.room).applyMatrix4(body.matrixWorld);
    if (!flight) {
      anchorWas.subVectors(anchorNow, anchorWas);
      controls.target.add(anchorWas);
      camera.position.add(anchorWas);
    }
    anchorWas.copy(anchorNow);
  };
  // target and size are in ship coordinates; the direction is where the camera ends up, as seen from the target
  const fly = (target, direction, size, fill = 0.62, jump = false) => {
    settle();
    anchor.copy(target);
    anchorOffset(anchorNow.copy(anchor), state.room).applyMatrix4(body.matrixWorld);
    anchorWas.copy(anchorNow);
    const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
    const half = Math.min(halfV, Math.atan(Math.tan(halfV) * camera.aspect * (player ? 1 : clearWidth())));
    const distance = (size / Math.sin(half)) * fill;
    controls.minDistance = size * 0.35;
    controls.maxDistance = Math.max(size * 6, distance * 1.5);
    const from = camera.position.clone().sub(controls.target), to = direction.clone().multiplyScalar(distance);
    const a = new THREE.Spherical().setFromVector3(from.applyQuaternion(toY)), b = new THREE.Spherical().setFromVector3(to.applyQuaternion(toY));
    if (Math.abs(b.theta - a.theta) > Math.PI) a.theta += Math.sign(b.theta - a.theta) * Math.PI * 2;
    const startTarget = controls.target.clone(), endTarget = anchorNow;
    const place = (t) => {
      controls.target.lerpVectors(startTarget, endTarget, t);
      const s = new THREE.Spherical(a.radius * (b.radius / a.radius) ** t, THREE.MathUtils.lerp(a.phi, b.phi, t), THREE.MathUtils.lerp(a.theta, b.theta, t));
      camera.position.setFromSpherical(s).applyQuaternion(fromY).add(controls.target);
      camera.lookAt(controls.target);
    };
    if (jump || reduced.matches) { flight = null; place(1); controls.update(); request(); return; }
    // Distance limits must not clamp the camera mid-flight
    const limits = [controls.minDistance, controls.maxDistance];
    controls.minDistance = 0; controls.maxDistance = Infinity;
    let began = 0;
    const lasts = moving() ? 2000 : 1100;
    touched = false;
    const done = () => { [controls.minDistance, controls.maxDistance] = limits; };
    flight = (now) => {
      began ||= now;
      const t = Math.min(1, (now - began) / lasts);
      const e = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      place(e);
      if (t === 1) { flight = null; done(); }
    };
    controls.addEventListener('start', () => done, { once: true });
    request();
  };
  const orbit = (theta, phi, zoom = 1) => {
    flight = null;
    settle();
    const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target).applyQuaternion(toY));
    s.theta += theta;
    s.phi += phi;
    s.radius = THREE.MathUtils.clamp(s.radius * zoom, controls.minDistance, controls.maxDistance);
    s.makeSafe();
    camera.position.setFromSpherical(s).applyQuaternion(fromY).add(controls.target);
    controls.update();
    request();
  };

  /* ---------- state: system, cross-section, inside the hub ---------- */
  const state = { system: 'all', axis: 'off', at: 50, flip: false, inside: false, room: null };
  // What each of the two pictures shows. The ship keeps its last look while the camera is on its way into the hub.
  const hubCut = { axis: 'off', at: 100, flip: false };
  let seen = SYSTEMS[0], shipCut = false, roomNow = null, partNow = null;
  let hubTier = null, hub = null, hubLoading = null, hubQuiet = false, rooms = [], decks = [];
  const systemButtons = new Map(), axisButtons = new Map();

  function apply() {
    const shown = SYSTEMS.find((s) => s.id === state.system);
    if (state.system !== 'hub' || !(state.inside || hubLoading)) seen = shown;
    // Pipes that would hide the part in a close-up step back to an outline
    const aside = partsNow().find((p) => p.label === state.room)?.aside;
    for (const [name, meshes] of groups) {
      const back = aside?.includes(name);
      const solid = !back && (!seen.nodes || seen.nodes.includes(name) || (name === 'health' && HEALTH.length > 0));
      for (const mesh of meshes) {
        mesh.userData.show = name !== 'health' || !HEALTH.length || seen.id === 'air';
        mesh.material = solid ? mesh.userData.solid : !back && seen.faint?.includes(name) ? faint : !back && seen.links?.includes(name) ? link : ghost;
        mesh.renderOrder = solid ? 0 : 1;
        mesh.layers.set(solid ? 0 : OVERLAY);
        mesh.castShadow = mesh.receiveShadow = solid && !mesh.userData.solid.transparent;
      }
    }
    if (hub) {
      hub.traverse((o) => {
        if (o.name === 'hub_machinery') o.visible = false;
        if (o.isMesh) o.castShadow = o.receiveShadow = !o.userData.solid.transparent;
      });
    }
    for (const o of [vents, mark, partMark]) o.traverse((p) => p.layers.set(OVERLAY));
    extra.set(tier === 'high');
    mining?.lite(tier === 'light');
    extra.changed();
    const on = state.axis !== 'off';
    const selected = state.inside && deckNow();
    const seam = selected && (selected.inner ?? selected.top);
    const preset = selected && Math.abs(cutHeight() - (seam - .15)) < .00001;
    if (state.inside) Object.assign(hubCut, { seam: preset ? seam : null, axis: state.axis, at: state.at, flip: state.flip, walls: INSIDE && wallHeight(), low: INSIDE?.shell?.low?.level === deckNow()?.label && INSIDE?.shell?.low?.cut });
    else {
      shipCut = on;
      wear?.open(on);
      if (on) setPlane(localPlane, shipBox, state, state.at);
    }
    for (const m of materials) {
      m.clippingPlanes = m.userData.hub ? (hubCut.axis !== 'off' ? cuttingOf(m) : noCut) : shipCut ? cut : noCut;
      // The cut can switch between a preset and a free slice after warmup.
      if (m.userData.inset && backs.has(m)) backs.get(m).clippingPlanes = m.clippingPlanes;
    }
    for (const [id, b] of systemButtons) b.setAttribute('aria-pressed', id === state.system);
    for (const [id, b] of axisButtons) b.setAttribute('aria-pressed', id === state.axis);
    slider.disabled = flipButton.disabled = !on;
    slider.value = state.at;
    flipButton.setAttribute('aria-pressed', state.flip);
    const room = roomNow = state.inside && rooms.find((r) => r.name === state.room);
    if (!state.inside) ghost.opacity = state.room ? 0.014 : 0.045;
    if (room) {
      const box = boxOf(room.look ?? room);
      box.getCenter(mark.position);
      box.getSize(mark.scale);
    }
    const part = partNow = partsNow().find((p) => p.label === state.room);
    if (part) {
      const box = boxOf(part.fin ?? part).expandByScalar(0.3); // a fin's own outline lies flat and turns with it
      box.getCenter(partMark.position);
      box.getSize(partMark.scale);
      partMark.userData.fin = !!(fins && part.fin);
      partMark.rotation.x = partMark.userData.fin ? fins.angle : 0;
    }
    caption.textContent = part ? part.caption : room ? ROOM_TEXT[room.name] ?? room.name : shown.text;
    showFacts(part);
    showCrumbs(shown);
    for (const chip of chips.children) chip.setAttribute('aria-pressed', chip.dataset.part === state.room);
    $('.ship-cut-open').classList.toggle('ship-on', on && !state.inside);
    $('.ship-decks').hidden = !state.inside;
    const deck = state.inside && deckNow();
    for (const d of decks) d.button.setAttribute('aria-pressed', d === deck);
    for (const t of tags) t.button.classList.toggle('ship-dim', !!deck && t.top !== undefined && t.top !== deck.top);
    measurePanels();
    aim();
    stage(state.inside);
    request();
  }

  // Worked-out figures for the picked part: the results, then how they were reached
  let factsFor = null, sunLine = null, sunSaid = 0;
  // The ring is fixed to the hull. Its two-sided panels share the ship's
  // up axis, independent of camera orbit and the selected detail level.
  const panelNormal = new THREE.Vector3();
  const saySun = (now) => {
    if (!sunLine || (fins && now - sunSaid < 400)) return;
    sunSaid = now;
    const lit = fins ? fins.lit : Math.min(1, Math.abs(panelNormal.copy(UP).applyQuaternion(pivot.quaternion).dot(SUN)));
    const mw = lit * (fins ? FINS.peak : factsFor.ringPeakMW);
    const text = `Right now: ${Math.round(lit * 100)}% of full sunlight, ${mw.toFixed(fins ? 1 : 2)} MW.`;
    if (sunLine.textContent !== text) sunLine.textContent = text;
  };
  function showFacts(part) {
    const f = part && figures?.[part.id];
    if (factsFor === (f ?? null)) return;
    factsFor = f ?? null;
    facts.replaceChildren();
    sunLine = null;
    facts.hidden = !f;
    facts.scrollTop = 0;
    if (!f) return;
    const add = (parent, tag, text) => { const el = document.createElement(tag); if (text) el.textContent = text; parent.append(el); return el; };
    const results = add(facts, 'ul');
    for (const line of f.short) add(results, 'li', line);
    if ((fins && part.fin) || f.ringPeakMW) { sunLine = add(results, 'li'); saySun(Infinity); sunSaid = 0; }
    if (!f.how.length) return;
    const how = add(facts, 'details');
    add(how, 'summary', 'How this is calculated');
    const body = add(how, 'div');
    const steps = add(body, 'dl');
    for (const [name, text] of f.how) { add(steps, 'dt', name); add(steps, 'dd', text); }
    for (const set of f.sets ?? []) {
      add(body, 'h4', set.title);
      const list = add(body, 'ul');
      for (const line of set.items) add(list, 'li', line);
    }
    how.addEventListener('toggle', () => { measurePanels(); request(); });
  }

  // Where you are: Whole ship › Main hub › Lower deck › Barracks. Earlier steps are buttons.
  function showCrumbs(shown) {
    const deck = state.inside && deckNow();
    const steps = [[SYSTEMS[0].label, () => leaveHub()]];
    if (shown.id !== 'all') steps.push([shown.label, () => { state.room = null; apply(); if (state.inside) hubView(); else systemView(); }]);
    if (deck) steps.push([deck.label, () => { state.room = null; apply(); hubView(); }]);
    if (state.room) steps.push([state.room]);
    crumbs.replaceChildren();
    steps.forEach(([text, go], i) => {
      if (i) crumbs.append(' › ');
      if (i < steps.length - 1) button(crumbs, text, go);
      else {
        const here = document.createElement('b');
        here.textContent = text;
        crumbs.append(here);
      }
    });
  }

  // Cut just below a deck's ceiling, so its rooms are open from above
  const showDeck = (top) => {
    const deck = deckNow(), shown = state.inside && move.at > 0.55 && !reduced.matches && slide.now;
    openDeck(top);
    if (!shown || (!slide.from && Math.abs(cutHeight() - shown.h) < 0.5)) return;
    Object.assign(slide, { from: shown, deck: slide.from && deckNow() === deck ? slide.deck : deck, at: state.at, began: 0 });
  };
  const openDeck = (top) => Object.assign(state, { axis: 'y', flip: false, at: (100 * ((decks.find((d) => d.top === top)?.inner ?? top) - 0.15 - hubBox.min.y)) / (hubBox.max.y - hubBox.min.y) });
  const cutHeight = () => hubBox.min.y + (state.at / 100) * (hubBox.max.y - hubBox.min.y);
  const deckNow = () => (state.axis === 'y' && !state.flip ? decks.find((d) => cutHeight() > d.top - 2.4 && cutHeight() < (d.inner ?? d.top) + 0.5) : null);
  // Walls stop one block above the floor, just under the joint so the cut is clean; what stands inside is shown up to the ceiling
  const wallHeight = () => { const deck = deckNow(); return deck && (deck.walls ?? (rooms.find((r) => r.name === state.room)?.min[1] ?? deck.floor) + 2.35); };
  // Frame one system from its best side
  const systemView = () => {
    const box = systemBox.get(state.system);
    if (!box || box.isEmpty()) { home(); return; }
    const dir = new THREE.Vector3(...(parts?.views?.[state.system]?.dir ?? HOME.toArray())).normalize();
    if (!state.inside) dir.applyQuaternion(pivot.quaternion);
    fly(box.getCenter(new THREE.Vector3()), dir, box.getSize(new THREE.Vector3()).length() / 2, 0.74);
  };
  const home = (jump) => {
    const narrow = camera.aspect < 1.25;
    const fit = narrow && player ? Math.max(.98, FILL) : narrow && fins ? Math.max(.91, FILL) : FILL;
    fly(center, HOME, radius, fit, jump);
  };
  const hubView = () => {
    let box = hubBox;
    const deck = INSIDE && hub && deckNow();
    if (deck?.look) { const { min, max, dir } = deck.look; box = boxOf({ min, max }); fly(box.getCenter(new THREE.Vector3()), new THREE.Vector3(...dir).normalize(), box.getSize(new THREE.Vector3()).length() / 2, 0.8); return; }
    if (deck) { box = new THREE.Box3(); for (const r of rooms) if (r.max[1] === deck.top) box.union(boxOf(r)); }
    fly(box.getCenter(new THREE.Vector3()), new THREE.Vector3(0.45, 1.5, 0.75).normalize(), box.getSize(new THREE.Vector3()).length() / 2, 0.8);
  };

  // Look at a room from the middle of the hub outwards, so the outer wall never blocks it
  const fromCentre = (point) => {
    const d = hubBox.getCenter(new THREE.Vector3()).sub(point).setY(0);
    if (d.lengthSq() < 1) d.set(0.45, 0, 0.75);
    return d.normalize().setY(1.5).normalize();
  };

  // Some models hold their own rooms. Their inside view is a second copy of the same model that shares its shapes and pictures.
  const loadInside = async (want) => {
    if (!INSIDE) return load(fileFor('hub', want), want);
    const kept = new Map();
    chooseNear(ship, true); // copy it whole
    ship.traverse((o) => { kept.set(o, o.userData); o.userData = {}; }); // copying would write these out as text
    const copy = ship.clone(true);
    if (rig) copy.getObjectByName('cutter').rotation.z = 0;
    for (const [o, data] of kept) o.userData = data;
    const from = [], to = [], skins = new Map(), merged = [];
    ship.traverse((o) => from.push(o));
    copy.traverse((o) => to.push(o));
    to.forEach((o, i) => {
      o.visible = !INSIDE.without.includes(o.name);
      if (!o.isMesh) return;
      const skin = kept.get(from[i]).solid;
      let system = from[i];
      while (system && !NODE_NAMES.has(system.name)) system = system.parent;
      let name = '';
      for (let p = from[i]; p && p !== system; p = p.parent) name += p.name + ' ';
      const wall = !!INSIDE.shell && (INSIDE.shell.nodes.includes(system?.name) ? !INSIDE.shell.keep.test(name) : INSIDE.shell.also.test(name)), low = !wall && !!INSIDE.shell?.low?.blocks.test(name), key = skin.uuid + wall + low;
      if (!skins.has(key)) { const m = skin.clone(); Object.assign(m.userData, { wall, low }); skins.set(key, m); }
      o.material = skins.get(key);
      if (!o.isInstancedMesh && /_fixed/.test(name)) merged.push([o, skin, wall]);
      o.layers.set(0);
      o.renderOrder = 0;
    });
    // Light joins single blocks into one mesh: take out the few that belong with the other kind (walls or contents)
    copy.updateMatrixWorld(true);
    const at = new THREE.Vector3(), p = new THREE.Vector3();
    // a block taller than its level becomes a piece of its own, so showWhole can find it
    const pick = (o, boxes) => {
      const { index, attributes } = o.geometry, stay = [], go = [];
      for (let i = 0; i < (index?.count ?? 0); i += 3) {
        const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
        at.set(0, 0, 0);
        for (const k of t) at.add(p.fromBufferAttribute(attributes.position, k));
        at.divideScalar(3).applyMatrix4(o.matrixWorld);
        (boxes.some((b) => b.containsPoint(at)) ? go : stay).push(...t);
      }
      return [stay, go];
    };
    const boxesOf = (list) => (list ?? []).map(([min, max]) => boxOf({ min, max }).expandByScalar(-0.02));
    for (const [o, , wall] of merged) for (const box of wall ? [] : boxesOf(INSIDE.shell.tall)) {
      const [stay, go] = pick(o, [box]);
      if (!go.length) continue;
      const own = o.geometry.clone();
      own.setIndex(go);
      const tall = new THREE.InstancedMesh(own.toNonIndexed(), o.material, 1);
      tall.setMatrixAt(0, new THREE.Matrix4());
      tall.name = 'tall_' + o.name;
      tall.position.copy(o.position); tall.quaternion.copy(o.quaternion); tall.scale.copy(o.scale);
      o.geometry = o.geometry.clone();
      o.geometry.setIndex(stay);
      o.parent.add(tall);
    }
    for (const [o, skin, wall] of merged) {
      const [stay, go] = pick(o, boxesOf(wall ? INSIDE.shell.inside : INSIDE.shell.outside));
      if (!go.length) continue;
      const other = o.clone(), key = skin.uuid + !wall + false;
      if (!skins.has(key)) { const m = skin.clone(); m.userData.wall = !wall; skins.set(key, m); }
      other.material = skins.get(key);
      for (const [mesh, list] of [[o, stay], [other, go]]) { mesh.geometry = mesh.geometry.clone(); mesh.geometry.setIndex(list); }
      o.parent.add(other);
    }
    return copy;
  };
  async function loadHub() {
    const want = tier;
    progress.hidden = hubQuiet;
    showProgress(0, 0);
    try {
      const [object, list] = await Promise.all([loadInside(want), INSIDE ? INSIDE.rooms : getJson(root.dataset.rooms)]);
      interiorSkins(object);
      prepare(object, want);
      object.visible = false; // until the view changes to it
      object.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = !o.userData.solid.transparent; o.material.clippingPlanes = cuttingOf(o.material); } });
      await extra.warm(object, hubCutting, innerOf).catch(console.error);
      body.add(object);
      hub = object;
      hubTier = want;
      const q = pivot.quaternion.clone();
      pivot.quaternion.identity(); // measure in ship coordinates
      pivot.updateMatrixWorld(true);
      if (!INSIDE) hubBox = boundsOf([hub]);
      pivot.quaternion.copy(q);
      pivot.updateMatrixWorld(true);
      rooms = [...list.map((r) => ({ ...r, name: RENAMED[r.name] ?? r.name })), ...ADDED];
      const tops = [...new Set(rooms.map((r) => r.max[1]))].sort((a, b) => a - b);
      decks = INSIDE ? INSIDE.decks.map((d) => ({ ...d })) : tops.map((top, i) => ({ top, label: tops.length === 2 ? ['Lower deck', 'Upper deck'][i] : 'Deck ' + (i + 1) }));
      $('.ship-decks').replaceChildren();
      for (const d of decks) d.button = button($('.ship-decks'), d.label, () => { state.room = null; showDeck(d.top); apply(); hubView(); });
    } catch (error) {
      console.error(error);
      if (state.system === 'hub') status.textContent = 'The room view could not load.';
    }
    if (!swapping) progress.hidden = true;
  }
  const fetchHub = (quiet) => {
    hubQuiet = quiet;
    if (hubLoading && !quiet) progress.hidden = false;
    return (hubLoading ??= loadHub().finally(() => { hubLoading = null; }));
  };
  // On a computer with a fast connection, get the hub ready while the ship is being looked at
  const readyHub = () => {
    const line = navigator.connection;
    if (tier === 'light' || hint || (mode === 'auto' && !speed.proven) || speed.switched || hub || hubLoading || swapping || document.hidden || !visible || speed.step || !line || line.saveData || line.effectiveType !== '4g' || line.downlink < 5) return;
    if (!(navigator.deviceMemory >= 8) || matchMedia('(pointer: coarse)').matches) return;
    fetchHub(true);
  };
  // A moment after the ship appears, get the first cross-section ready. Waits while the view is being moved.
  let cutRun = 0, cutReady = false;
  const readyCut = () => {
    cutReady = false;
    const run = ++cutRun, model = ship, nap = (ms) => new Promise((done) => setTimeout(done, ms));
    const next = async () => {
      do await nap(30); while ((dragging || flight || document.hidden || !visible) && run === cutRun);
      return run === cutRun && ship === model && !swapping && !shipCut;
    };
    return next().then((go) => go && extra.warmCut(model, cut, innerOf, next)).then((all) => { cutReady = !!all; }).catch(console.error);
  };
  async function enterHub() {
    if (!hubBox) return;
    state.system = 'hub';
    state.room = null;
    const waited = !hub;
    if (waited) {
      // Go in over the ship straight away, and hold there until the hub is ready
      freeze();
      const loading = fetchHub(false);
      makeLabels();
      apply();
      hubView();
      await loading;
    }
    // Another view may have been chosen while this one was loading
    if (!hub || state.system !== 'hub') { apply(); return; }
    status.textContent = '';
    const stay = waited && touched;
    if (!state.inside) freeze();
    if (waited && !flight) move.at = Math.max(move.at, 0.27);
    state.inside = true;
    showDeck(decks[0].top);
    makeLabels();
    apply();
    if (!stay) hubView();
    if (hubTier !== tier) setTier(tier);
  }
  function leaveHub(system = 'all') {
    if (player && system === 'all') { switchActivity(true); return; }
    const was = state.inside;
    if (was) freeze();
    Object.assign(state, { inside: false, system, room: null });
    if (was) Object.assign(state, { axis: 'off', at: 50, flip: false });
    makeLabels();
    apply();
    if (system === 'all') home();
    else systemView();
  }

  // Air vents, from the blueprint, shown in the life support view
  const vents = new THREE.Group();
  for (const at of VENTS) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 12), new THREE.MeshBasicMaterial({ color: '#7dffd0', transparent: true, depthTest: false }));
    dot.position.set(...at);
    dot.renderOrder = 5;
    vents.add(dot);
  }
  body.add(vents);

  // Marks the picked room
  const mark = new THREE.Group();
  mark.visible = false;
  mark.add(
    new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, z]) => new THREE.Vector3(x, -0.45, z))), new THREE.LineBasicMaterial({ color: '#ffa765', depthTest: false, transparent: true })),
  );
  body.add(mark);
  // Marks the picked part
  const partMark = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#ffa765', transparent: true, opacity: 0.35 }));
  partMark.visible = false;
  body.add(partMark);

  /* ---------- labels ---------- */
  let tags = [];
  const boxOf = ({ min, max }) => new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));
  const partsNow = () => (state.inside ? [] : parts?.views?.[state.system]?.parts ?? []);
  const pickRoom = (room) => {
    if (state.room === room.name) { state.room = null; apply(); hubView(); return; }
    const box = boxOf(room.look ?? room), middle = box.getCenter(new THREE.Vector3());
    state.room = room.name;
    showDeck(room.max[1]);
    apply();
    fly(middle, room.dir ? new THREE.Vector3(...room.dir).normalize() : fromCentre(middle), box.getSize(new THREE.Vector3()).length() / 2, room.look?.fill ?? 1.3);
  };
  const pickPart = (part) => {
    if (state.room === part.label) { state.room = null; apply(); systemView(); return; }
    const box = boxOf(part);
    state.room = part.label;
    apply();
    fly(box.getCenter(new THREE.Vector3()), new THREE.Vector3(...part.dir).normalize(), box.getSize(new THREE.Vector3()).length() / 2, 0.95);
  };
  function makeLabels() {
    labels.replaceChildren();
    leaders.replaceChildren();
    const list = state.inside
      ? rooms.map((r) => ({ name: r.name, box: boxOf(r.look ?? r), top: r.max[1], pick: () => pickRoom(r) }))
      : partsNow().length ? partsNow().map((p) => ({ name: p.label, box: boxOf(p), pick: () => pickPart(p) }))
        : hubBox && state.system === 'all' ? [{ name: INSIDE?.open ?? 'Main hub: look inside', box: hubBox, pick: enterHub }] : [];
    tags = list.map(({ name, box, top, pick }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = name;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('r', 3);
      leaders.append(line, dot);
      labels.append(button);
      button.addEventListener('click', pick);
      return { name, button, line, dot, top, point: box.getCenter(new THREE.Vector3()) };
    });
    chips.replaceChildren();
    for (const p of partsNow()) {
      const chip = button(chips, p.label, () => pickPart(p));
      const count = document.createElement('span');
      count.textContent = p.count;
      chip.append(count);
      chip.dataset.part = p.label;
    }
    chips.hidden = !partsNow().length;
  }
  const v = new THREE.Vector3();
  /* Each label hangs off its spot on a short slanted line, up or down and to the left or right. It keeps that place while the
     camera turns, moving along with its spot, and takes another only when something is in its way. */
  const SLOTS = [];
  for (const long of [28, 44, 72, 104, 136]) for (const angle of [28, 42, 60, 78]) for (const right of [1, -1]) for (const down of [-1, 1]) {
    const a = THREE.MathUtils.degToRad(angle);
    SLOTS.push({ long, right, down, x: right * long * Math.cos(a), y: down * long * Math.sin(a) });
  }
  const INSET = 12, HARD = 400; // where the line meets the label, from its near end; and what counts as in the way
  const boxAt = (t, slot) => {
    const l = t.x + slot.x - (slot.right > 0 ? INSET : t.bw - INSET), top = t.y + slot.y - (slot.down > 0 ? 0 : t.bh);
    return { l, r: l + t.bw, t: top, b: top + t.bh };
  };
  const over = (a, b, gap) => a.l < b.r + gap && a.r > b.l - gap && a.t < b.b + gap && a.b > b.t - gap;
  const turn = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  const crosses = (a, b, c, d) => turn(...a, ...b, ...c) * turn(...a, ...b, ...d) < 0 && turn(...c, ...d, ...a) * turn(...c, ...d, ...b) < 0;
  const touches = (a, b, box) => crosses(a, b, [box.l, box.t], [box.r, box.b]) || crosses(a, b, [box.l, box.b], [box.r, box.t]);
  function slotCost(t, slot, others, picked, w, h, left) {
    const box = boxAt(t, slot), from = [t.x, t.y], to = [t.x + slot.x, t.y + slot.y];
    let hard = 0, soft = Math.abs(slot.long - 44) * 0.5 + (Math.abs(slot.x) < Math.abs(slot.y) * 0.3 ? 20 : 0);
    hard += 6 * (Math.max(0, left + 4 - box.l) + Math.max(0, box.r - w + 4) + Math.max(0, 4 - box.t) + Math.max(0, box.b - h + 4));
    if (box.l < left + 2 || box.r > w - 2 || box.t < 2 || box.b > h - 2) hard += HARD;
    for (const p of panels) if (over(box, p, 0)) hard += HARD * 2;
    if (picked && over(box, picked.box, 4)) hard += HARD * 2;
    for (const o of others) {
      if (o === t) continue;
      if (o.x > box.l - 5 && o.x < box.r + 5 && o.y > box.t - 5 && o.y < box.b + 5) hard += HARD / 2; // covers another spot
      else if (o.x > box.l - 34 && o.x < box.r + 34 && o.y > box.t - 34 && o.y < box.b + 34) soft += 35;
      if (!o.slot) continue;
      const theirs = boxAt(o, o.slot), end = [o.x + o.slot.x, o.y + o.slot.y];
      if (over(box, theirs, 3)) hard += HARD * 2;
      else if (over(box, theirs, 44)) soft += over(box, theirs, 16) ? 90 : 45; // room to turn before they meet
      if (crosses(from, to, [o.x, o.y], end)) hard += HARD;
      if (touches(from, to, theirs) || touches([o.x, o.y], end, box)) hard += HARD;
    }
    // Rather outwards from the middle of the picture
    if ((t.x - (left + w) / 2) * slot.right < 0) soft += 40;
    if ((t.y - h / 2) * slot.down < 0) soft += 25;
    return hard + soft + (hard ? HARD : 0);
  }
  let calm = 0;
  const fadeIn = (t) => {
    t.ox = undefined;
    t.button.classList.remove('ship-in');
    void t.button.offsetWidth;
    t.button.classList.add('ship-in');
  };
  function hangLabels(shown, w, h, left) {
    const picked = shown.find((t) => t.name === state.room), rest = shown.filter((t) => t !== picked);
    if (picked) { // the chosen one stands at the top, in the first free place
      picked.slot = undefined;
      const l = THREE.MathUtils.clamp((left + w - picked.bw) / 2, left + 6, w - picked.bw - 6);
      let top = 8;
      for (const p of [...panels].sort((a, b) => a.t - b.t)) if (p.l < l + picked.bw && p.r > l && p.t < top + picked.bh && p.b > top) top = p.b;
      picked.tx = l;
      picked.ty = top;
      picked.box = { l, r: l + picked.bw, t: top, b: top + picked.bh };
    }
    const cost = (t, slot) => slotCost(t, slot, rest, picked, w, h, left);
    const best = (t) => SLOTS.reduce((b, slot) => { const n = cost(t, slot); return n < b[0] ? [n, slot] : b; }, [Infinity, null]);
    // Once the camera has stopped, any labels still lying on something are all laid out afresh, once
    calm = rest.every((t) => t.slot && Math.hypot(t.x - t.wasX, t.y - t.wasY) < 0.3) ? calm + 1 : 0;
    for (const t of rest) { t.wasX = t.x; t.wasY = t.y; }
    if (calm === 25 && rest.some((t) => cost(t, t.slot) > HARD * 2)) for (const t of rest) { t.slot = undefined; fadeIn(t); }
    const fresh = rest.filter((t) => !t.slot);
    for (const t of fresh) { t.slot = best(t)[1]; t.held = 0; }
    for (let round = 0; fresh.length && round < 6; round++) for (const t of fresh) { const o = t.slot; t.slot = best(t)[1] ?? o; }
    // One at a time, and only for something clearly better
    let worst = null;
    for (const t of rest) {
      t.held++;
      if (t.held < 15) continue;
      const now = cost(t, t.slot);
      if (t.held < 90 && now < HARD * 3) continue; // only lying on something is urgent
      if (now <= HARD || now <= (worst?.now ?? 0)) continue;
      // Rather a longer or steeper line in the same direction than a jump to another side
      const near = SLOTS.filter((o) => o.right === t.slot.right && o.down === t.slot.down).reduce((b, o) => { const n = cost(t, o); return n < b[0] ? [n, o] : b; }, [Infinity, null]);
      const [n, slot] = near[0] < HARD ? near : best(t);
      if (n < now - HARD * 0.75) worst = { t, slot, now };
    }
    if (worst) {
      const { t, slot } = worst;
      if (slot.right !== t.slot.right || slot.down !== t.slot.down) fadeIn(t); // instead of sweeping across its line
      t.slot = slot;
      t.held = 0;
    }
  }
  // Panels lying over the picture; labels move up or down, or sideways, to stay clear of them
  let panels = [], railWidth = 0;
  function measurePanels() {
    showHints();
    const at = canvas.getBoundingClientRect();
    panels = [rail, tools, card, facts, $('.ship-decks'), ...root.querySelectorAll('.ship-pop, .ship-hints button')].filter((el) => !el.hidden && el.offsetWidth)
      .map((el) => el.getBoundingClientRect()).filter((b) => b.bottom > at.top + 2 && b.top < at.bottom - 2)
      .map((b) => ({ l: b.left - at.left - 6, r: b.right - at.left + 6, t: b.top - at.top - 6, b: b.bottom - at.top + 6 }));
    const side = rail.getBoundingClientRect();
    railWidth = side.height > side.width && side.width ? side.right - at.left : 0;
  }
  const clearWidth = () => (railWidth ? (canvas.clientWidth - railWidth) / canvas.clientWidth : 1);
  // Returns true while labels are still gliding into place
  function placeLabels() {
    const w = canvas.clientWidth, h = canvas.clientHeight, inside = state.inside || partsNow().length > 0;
    const deck = state.inside && deckNow();
    let gliding = false;
    for (const t of tags) {
      anchorOffset(v.copy(t.point),t.name).applyMatrix4(body.matrixWorld);
      const cutAway = state.axis !== 'off' && !state.inside && plane.distanceToPoint(v) < 0;
      v.project(camera);
      t.x = ((v.x + 1) * w) / 2;
      t.y = ((1 - v.y) * h) / 2;
      const was = t.on;
      t.on = !cutAway && v.z < 1 && t.x > railWidth && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && (!deck || t.top === deck.top);
      t.button.style.visibility = t.on ? '' : 'hidden';
      t.line.style.display = t.dot.style.display = t.on && t.name !== state.room ? '' : 'none';
      t.button.setAttribute('aria-pressed', inside && t.name === state.room);
      t.button.style.opacity = inside && state.room && t.name !== state.room ? 0.55 : '';
      if (!t.on) { t.slot = t.ox = undefined; continue; }
      if (!was) t.slot = t.ox = undefined;
    }
    for (const t of tags) if (t.on) {
      t.bw = t.button.offsetWidth;
      t.bh = t.button.offsetHeight;
    }
    // The AutoMiner's live timer moves with the scene, unlike the fixed panels.
    const marker = player?.marker;
    if (marker) panels.push(marker);
    hangLabels(tags.filter((t) => t.on), w, h, railWidth);
    if (marker) panels.pop();
    const set = (el, o) => { for (const k in o) el.setAttribute(k, o[k].toFixed(1)); };
    for (const t of tags) {
      if (!t.on) continue;
      if (!t.slot) { // the chosen one
        t.ox = undefined;
        t.lx = t.tx;
        t.ly = t.ty;
      } else {
        if (t.ox === undefined || reduced.matches) { t.ox = t.slot.x; t.oy = t.slot.y; }
        const dx = t.slot.x - t.ox, dy = t.slot.y - t.oy, far = Math.hypot(dx, dy), go = Math.min(0.2, 9 / (far || 1)); // a short glide
        t.ox += dx * go;
        t.oy += dy * go;
        if (far > 0.5) gliding = true;
        const box = boxAt(t, { ...t.slot, x: t.ox, y: t.oy });
        t.lx = box.l;
        t.ly = box.t;
        set(t.line, { x1: t.x, y1: t.y, x2: t.x + t.ox, y2: t.y + t.oy });
        set(t.dot, { cx: t.x, cy: t.y });
      }
      t.button.style.transform = `translate(${t.lx.toFixed(1)}px, ${t.ly.toFixed(1)}px)`;
    }
    return gliding || tags.some((t) => t.on && t.slot && t.held < 90);
  }

  /* ---------- hints ---------- */
  /* Small cards that explain the controls. Each shows by itself once per browser, the first time it applies, and goes when
     clicked. The ? button brings them all back, or hides them. Wide: beside what they explain. Narrow: one at a time. */
  const wide = matchMedia('(min-width: 961px)'), touch = matchMedia('(pointer: coarse)');
  const HINTS = [
    { id: 'levels', when: () => state.inside && decks.length > 1, text: () => `Switch levels ${wide.matches ? 'here' : 'below'}, then ${tap()} a label to go to a room.`, at: () => { const b = spot($('.ship-decks')); return { left: b.left, top: b.bottom + 8 }; } },
    { id: 'back', when: () => state.system !== 'all', text: () => (wide.matches ? 'These' : 'The') + ' links ' + (wide.matches ? '' : 'under the picture ') + 'take you back a step. Reset returns this view to its start.', at: () => ({ left: spot(card).right + 8, bottom: 12 }) },
    { id: 'turn', when: () => facts.hidden, text: () => (touch.matches ? 'Swipe sideways to turn the model.' : 'Drag the model to turn it.'), at: () => ({ right: 12, bottom: 12 }) },
    { id: 'zoom', when: () => facts.hidden, text: () => (touch.matches ? 'Pinch to zoom in or out.' : 'Click the model once, then scroll to zoom.'), at: () => ({ right: 12, bottom: 12 }) },
    { id: 'systems', when: () => !state.inside, text: () => `Pick a system ${wide.matches ? 'here' : 'in the row above'} to see it on its own, then ${tap()} a label to fly to that part.`, at: () => ({ left: spot(rail).right + 8, top: 12 }) },
    { id: 'rooms', when: () => !state.inside && !!hubBox, text: () => rig ? 'Levels shows three sections through the frame. Select a label for a closer look.' : `${SYSTEMS.find((s) => s.id === 'hub').label} takes you inside, where you can go from room to room.`, at: () => { const b = spot(systemButtons.get('hub')); return { left: spot(rail).right + 8, top: b.top - 8 }; } },
    { id: 'tools', when: () => true, text: () => `${wide.matches ? 'Cross-section' : 'Cut'} slices the model open. Settings has movement and detail: choose Light if it runs slowly.`, at: () => ({ right: 12, top: spot(tools).bottom + 8 }) },
  ];
  const tap = () => (touch.matches ? 'tap' : 'click');
  const spot = (el) => {
    const a = el.getBoundingClientRect(), b = canvas.parentElement.getBoundingClientRect();
    return { left: a.left - b.left, right: a.right - b.left, top: a.top - b.top, bottom: a.bottom - b.top };
  };
  const seenHints = new Set((store.get('ship-hints') ?? '').split(','));
  // The local fleet opens straight into the model. Keep its tips under ?.
  const openHints = new Set(player || (parent === window && 'autostart' in root.dataset) ? [] : HINTS.map((h) => h.id).filter((id) => !seenHints.has(id)));
  const hintBox = document.createElement('div'), hintButton = document.createElement('button');
  hintBox.className = 'ship-hints';
  hintBox.setAttribute('role', 'group');
  hintBox.setAttribute('aria-label', 'Hints');
  canvas.parentElement.append(hintBox);
  hintButton.type = 'button';
  hintButton.className = 'ship-hint-open';
  hintButton.textContent = '?';
  hintButton.title = 'Show or hide the hints';
  hintButton.setAttribute('aria-label', 'Hints');
  $('.ship-settings-open').after(hintButton);
  const saveHints = () => store.set('ship-hints', [...seenHints].filter(Boolean).join(','));
  function showHints() {
    if (player?.active) {
      hintBox.hidden = true;
      hintButton.setAttribute('aria-pressed', player.hints);
      return;
    }
    if (warming) { hintBox.hidden = true; return; } // not over the loading picture
    hintBox.hidden = false;
    let shown = HINTS.filter((h) => openHints.has(h.id) && h.when());
    hintButton.setAttribute('aria-pressed', shown.length > 0);
    if (!wide.matches) shown = shown.slice(0, 1);
    for (const h of HINTS) {
      if (!shown.includes(h)) { h.card?.remove(); h.card = null; continue; }
      if (!h.card) {
        h.card = button(hintBox, '', () => {
          const next = h.card.nextElementSibling ?? h.card.previousElementSibling;
          openHints.delete(h.id);
          measurePanels();
          request();
          (next?.isConnected ? next : hintBox.firstElementChild ?? hintButton).focus({ preventScroll: true });
        });
        h.card.title = 'Click to remove this hint';
      }
      const text = h.text();
      if (h.card.textContent !== text) h.card.textContent = text;
      if (!seenHints.has(h.id)) { seenHints.add(h.id); saveHints(); }
    }
    // Two cards for the same corner stand on top of each other
    let lift = 0;
    for (const h of [...HINTS].reverse()) {
      if (!h.card) continue;
      const at = wide.matches ? h.at() : {};
      if (at.right !== undefined && at.bottom !== undefined) { at.bottom += lift; lift += h.card.offsetHeight + 8; }
      for (const side of ['left', 'right', 'top', 'bottom']) h.card.style[side] = at[side] === undefined ? '' : at[side] + 'px';
    }
  }
  hintButton.onclick = () => {
    if (player?.active) { player.toggleHints(); showHints(); return; }
    if (hintButton.getAttribute('aria-pressed') === 'true') {
      openHints.clear();
      for (const h of HINTS) seenHints.add(h.id); // switched off: the ones still to come stay away as well
      saveHints();
    } else for (const h of HINTS) openHints.add(h.id);
    measurePanels();
    request();
  };

  /* ---------- controls ---------- */
  const button = (parent, text, click) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.addEventListener('click', click);
    parent.append(b);
    return b;
  };
  function switchActivity(on, initial = false) {
    if (!player || player.active === on) return;
    // Preserve the current bank when reversing an unfinished camera move.
    if (!on) settle();
    player.activate(on, camera, controls, center, initial);
    anchor.copy(controls.target);
    anchorWas.copy(controls.target);
    controls.enabled = !on;
    dragging = false;
    flight = null;
    spin.last = drawnAt = 0;
    speed.reset();
    if (on) {
      Object.assign(state, { system:'all', inside:false, room:null, axis:'off', at:50, flip:false });
      move.at = move.still = 0;
      slide.from = null;
      shot?.dispose();
      shot = null;
      root.classList.remove('ship-moving');
      makeLabels();
    }
    if (initial) home(true);
    apply();
  }
  rail.replaceChildren();
  $('.ship-axes').replaceChildren();
  for (const s of SYSTEMS) {
    const b = button(rail, s.label, () => {
      if (player && s.id === 'all') {
        openPop(null);
        if (player.active) player.reset();
        else switchActivity(true);
        rail.scrollLeft = 0;
        return;
      }
      switchActivity(false);
      if (s.id === 'hub') enterHub();
      else leaveHub(s.id);
      if (rail.scrollWidth > rail.clientWidth) b.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
    });
    if (s.id === 'hub') b.className = 'ship-rail-hub';
    b.disabled = !!s.nodes && !s.nodes.some((n) => !n.startsWith('conveyors') && groups.has(n));
    systemButtons.set(s.id, b);
  }
  // AutoMiner stands on Z. Its three preset sections still use the exported Y slices.
  const axes = [
    { id: 'off', label: 'Off' },
    { id: 'x', label: 'Length' },
    { id: rig ? 'y' : 'z', label: 'Width' },
    { id: rig ? 'z' : 'y', label: 'Height' },
  ];
  for (const a of axes) axisButtons.set(a.id, button($('.ship-axes'), a.label, () => {
    if (a.id !== 'off') switchActivity(false);
    state.axis = a.id;
    if (player && state.system === 'all' && a.id === 'off') switchActivity(true);
    apply();
  }));
  slider.oninput = () => { slidAt = performance.now(); state.at = +slider.value; apply(); };
  flipButton.onclick = () => { state.flip = !state.flip; apply(); };
  // One step back: room or part, then view, then the whole ship
  const stepBack = () => {
    if (state.room) { state.room = null; apply(); if (state.inside) hubView(); else systemView(); }
    else if (state.system !== 'all') leaveHub();
    else return false;
    return true;
  };
  // Cross-section and Settings open under the tools, one at a time
  const pops = [[$('.ship-cut-open'), $('.ship-cut')], [$('.ship-settings-open'), $('.ship-settings')]];
  const openPop = (which) => {
    for (const [b, pop] of pops) {
      pop.hidden = pop !== which || !pop.hidden;
      b.setAttribute('aria-expanded', !pop.hidden);
    }
    measurePanels();
    request();
  };
  for (const [b, pop] of pops) b.onclick = () => {
    openPop(pop);
  };
  resetButton.onclick = () => {
    if (player?.active) { player.reset(); return; }
    if (player && state.system === 'all') { switchActivity(true); return; }
    if (state.inside) { state.room = null; showDeck(decks[0].top); apply(); hubView(); }
    else if (state.system !== 'all') { Object.assign(state, { room: null, axis: 'off', at: 50, flip: false }); apply(); systemView(); }
    else { Object.assign(state, { system: 'all', axis: 'off', at: 50, flip: false }); apply(); home(); }
  };

  /* ---------- detail ---------- */
  const discard = (object, shared = false) => { // shared: the other copy still uses the shapes and pictures
    lods.delete(object);
    object.removeFromParent();
    object.traverse((o) => {
      if (!o.isMesh) return;
      if (!shared) o.geometry.dispose();
      const m = o.userData.solid;
      if (!m) return;
      materials.delete(m);
      if (!shared) for (const value of Object.values(m)) if (value?.isTexture) value.dispose();
      m.dispose();
      backs.get(m)?.dispose();
      backs.delete(m);
      o.dispose?.();
    });
  };
  // Swap models in place. The camera, system, cut and room all stay as they are.
  let wanted = tier, swapping = false;
  async function setTier(next, message = '') {
    wanted = next;
    if (swapping) return;
    swapping = true;
    while (tier !== wanted || (hub && hubTier !== tier)) {
      const to = wanted;
      progress.hidden = false;
      showProgress(0, 0);
      status.textContent = message;
      try {
        if (tier !== to) {
          const next = await load(fileFor('model', to), to);
          if (wanted !== to) { prepare(next); discard(next); continue; }
          const old = ship;
          illuminate(to);
          space?.detail(to === 'light');
          player?.replace(next, to === 'light', scene.environment);
          ship = next;
          running.dispose();
          running = createRunning(ship, { layer: OVERLAY, flying: !!player || !!MINING, lifts: player?.lifts, flames: MINING?.flames });
          body.add(running.group);
          wear?.paint(ship, to === 'light', running.list);
          prepare(ship, to);
          turnFans = createFans(ship, lods.get(ship), share);
          body.add(ship);
          discard(old);
          groups.clear();
          sort();
          if (to === 'high' && root.dataset.distance) collectDistance(ship);
          tier = to;
        }
        if (hub && hubTier !== tier) {
          if (state.inside) {
            const next = await loadInside(to), old = hub;
            prepare(next, to);
            body.add(next);
            hub = next;
            discard(old, !!INSIDE);
            hubTier = to;
          } else { discard(hub, !!INSIDE); hub = null; hubTier = null; }
        }
      } catch (error) {
        console.error(error);
        wanted = tier;
        if (hub) hubTier = tier; // keep showing what is already there
        message = 'The other version could not load, so this one stays.';
        break;
      }
      apply();
    }
    swapping = false;
    resize();
    progress.hidden = true;
    status.textContent = message.startsWith('The other') ? message : '';
    speed.reset();
    showDetail();
    apply();
    setTimeout(() => readyCut().finally(readyHub), 800); // one after the other, so they do not slow the picture together
  }

  // When Auto steps down it starts light on later visits too, so nobody
  // downloads both models twice. Pressing Auto again gives High a new try.
  const speed = {
    highPixels: Infinity, gaps: [], from: 0, time: 0, slow: 0, fps: 0, proven: false,
    step: 0, switched: false, sharp: 1, median: 0,
    reset() {
      this.gaps.length = this.fps = this.time = this.slow = drawnAt = nextDraw = 0;
      this.from = performance.now() + 900;
    }
  };
  speed.reset();
  function watchSpeed(gap, now, busy) {
    if (swapping || document.hidden || now < speed.from || gap <= 0) return;
    const autoHigh = mode === 'auto' && tier === 'high';
    speed.gaps.push(gap);
    speed.time += gap;
    if (speed.time < (autoHigh ? 2000 : 1500) || speed.gaps.length < 3) return;
    const gaps = speed.gaps, count = gaps.length;
    const elapsed = speed.time;
    speed.fps = count * 1000 / elapsed;
    speed.time = 0;
    gaps.sort((a, b) => a - b);
    speed.median = gaps[count >> 1] / (busy ? 36 : 44);
    // Forgive a single hitch and half a frame at the sample boundary.
    // Repeated long frames still matter even when faster ones lift the mean.
    const steady = elapsed - Math.max(0, gaps[count - 1] - period);
    // Normal display cadence can span almost two periods (e.g. 40 Hz).
    const missed = gaps.filter(ms => ms > 2 * period).length;
    const slow = steady > (count + .5) * period || missed > Math.max(1, count * .15);
    gaps.length = 0;
    if (autoHigh) {
      if (!slow) {
        speed.slow = 0;
        if (!speed.proven) { speed.proven = true; readyHub(); }
        return;
      }
      if (speed.switched) return;
      if (++speed.slow >= 2) {
        speed.switched = true;
        store.set('ship-measured', 'light');
        setTier('light', 'Switching to a lighter model to keep things smooth.');
        return;
      }
    } else if (speed.median < 1) return;
    // First give High a chance to recover with cheaper effects and fewer
    // pixels. Manual High always keeps its model, shadows and contact shading.
    speed.from = now + 700;
    if (tier === 'high') {
      const pixels = canvas.width * canvas.height;
      const load = autoHigh ? elapsed / (count * period) : speed.median;
      const target = Math.max(850000, pixels * Math.max(.60, .84 / load));
      extra.trim();
      if (target < pixels * .95 && target < speed.highPixels * .95) {
        speed.highPixels = target;
        resize();
      }
    } else if (speed.step < 2) {
      speed.step = 2;
      speed.sharp = Math.max(.65, Math.min(.87, .94 / Math.sqrt(speed.median)));
      resize();
    }
  }
  document.addEventListener('visibilitychange', () => { player?.suspend(); drawnAt = 0; speed.reset(); });

  const detailButtons = new Map();
  const showDetail = () => {
    for (const [id, b] of detailButtons) b.setAttribute('aria-pressed', id === mode);
    detailButtons.get('auto').title = 'Now showing: ' + tier;
  };
  for (const id of MODES) detailButtons.set(id, button($('.ship-detail-modes'), id[0].toUpperCase() + id.slice(1), () => {
    mode = id;
    store.set('ship-detail', id === 'auto' ? null : id);
    if (id === 'auto') store.set('ship-measured', null);
    speed.step = 0;
    speed.switched = speed.proven = false;
    speed.highPixels = Infinity;
    speed.sharp = 1;
    speed.reset();
    resize();
    apply();
    showDetail();
    setTier(id === 'light' || (id === 'auto' && hint) ? 'light' : 'high');
  }));

  const moveButtons = new Map();
  const showMovement = () => { for (const [on, b] of moveButtons) b.setAttribute('aria-pressed', on === spin.on); };
  for (const on of [true, false]) moveButtons.set(on, button($('.ship-move-modes'), on ? 'On' : 'Off', () => {
    spin.on = on;
    speed.reset();
    player?.suspend();
    store.set('ship-movement', on ? 'on' : 'off');
    showMovement();
    request();
  }));
  showMovement();
  reduced.addEventListener('change', () => {
    speed.reset();
    if (reduced.matches || !store.get('ship-movement')) { spin.on = !reduced.matches; player?.suspend(); showMovement(); }
    request();
  });

  /* Full screen: the browser's own where it exists, otherwise (iPhone) fill the window */
  const fullButton = $('.ship-full');
  const native = () => (document.fullscreenElement ?? document.webkitFullscreenElement) === root;
  const isFull = () => native() || root.classList.contains('ship-fill');
  let scrollBack = 0, leftFullAt = 0;
  const zoomByScroll = (on) => { controls.enableZoom = on || isFull(); player?.zoom(controls.enableZoom); };
  const fullChanged = () => {
    const on = isFull();
    if (!on) {
      leftFullAt = performance.now();
      requestAnimationFrame(() => { scrollTo({ top: scrollBack, behavior: 'instant' }); fullButton.focus({ preventScroll: true }); });
    }
    document.documentElement.classList.toggle('ship-noscroll', root.classList.contains('ship-fill'));
    tell('fill', root.classList.contains('ship-fill'));
    fullButton.textContent = on ? 'Exit full screen' : 'Full screen';
    zoomByScroll(false);
    resize();
  };
  const toggleFull = async () => {
    if (native()) { (document.exitFullscreen ?? document.webkitExitFullscreen).call(document); return; }
    if (isFull()) { root.classList.remove('ship-fill'); fullChanged(); return; }
    scrollBack = scrollY;
    try { await (root.requestFullscreen ?? root.webkitRequestFullscreen).call(root); }
    catch { root.classList.add('ship-fill'); fullChanged(); }
  };
  fullButton.onclick = toggleFull;
  document.addEventListener('fullscreenchange', fullChanged);
  document.addEventListener('webkitfullscreenchange', fullChanged);

  /* ---------- page wiring ---------- */
  // Centre the picture in the space beside the rail
  function aim() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (player) player.frame(camera,w,h,railWidth);
    else if (railWidth) camera.setViewOffset(w, h, -railWidth / 2, 0, w, h);
    else camera.clearViewOffset();
  }
  let viewWidth, viewHeight;
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement;
    if (!w || !h) return;
    if (w !== viewWidth || h !== viewHeight) {
      viewWidth = w; viewHeight = h;
      speed.reset();
    }
    const light = tier === 'light';
    // The largest two models can submit several million triangles even
    // in an overview. Leave headroom for the shadow pass on shared GPUs.
    const highCap = compact && root.dataset.distance ? 1.65e6 : 3.7e6;
    const budget = light ? 1.15e6 : Math.min(highCap, speed.highPixels);
    const maxRatio = light ? (w < 700 ? 1.5 : 1.15) : 2;
    renderer.setPixelRatio(speed.sharp * Math.min(devicePixelRatio, maxRatio, Math.max(.5, Math.sqrt(budget / (w * h)))));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    measurePanels();
    aim();
    camera.updateProjectionMatrix();
    request();
  };
  for (const el of [canvas, rail, tools, card, labels, leaders]) el.toggleAttribute('hidden', false);
  resize();
  showDetail();
  makeLabels();
  controls.target.copy(center);
  camera.position.copy(center).add(HOME);
  if (player) { switchActivity(true,true); zoomByScroll(false); }
  else { home(true); apply(); }
  Promise.all([extra.warm(ship, noCut), player?.warm()]).catch(console.error).finally(async () => {
    warming = false; request();
    await new Promise((go) => { requestAnimationFrame(() => requestAnimationFrame(go)); setTimeout(go, 1000); }); // the first picture is drawn behind the poster
    const gl = renderer.getContext(), drawn = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), since = performance.now();
    gl.flush();
    while (drawn && gl.clientWaitSync(drawn, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - since < 10000) await new Promise((go) => setTimeout(go, 30));
    gl.deleteSync(drawn);
    speed.reset(); poster.hidden = progress.hidden = true; measurePanels(); request(); setTimeout(() => readyCut().finally(readyHub), 800); });
  new ResizeObserver(resize).observe(canvas.parentElement);
  // Keep the chosen view in sight when a phone is turned or resized
  const views = $('.ship-rail');
  new ResizeObserver(() => {
    const b = views.querySelector('[aria-pressed="true"]');
    if (b && views.scrollWidth > views.clientWidth) views.scrollLeft += b.getBoundingClientRect().left + b.offsetWidth / 2 - views.getBoundingClientRect().left - views.clientWidth / 2;
  }).observe(views);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; speed.reset(); player?.suspend(); request(); }).observe(canvas);

  let down = null;
  canvas.addEventListener('pointerdown', (e) => {
    zoomByScroll(true);
    down = [e.clientX, e.clientY];
    if (e.pointerType !== 'touch') canvas.focus({ preventScroll: true });
  });
  const ray = new THREE.Raycaster();
  ray.layers.enable(OVERLAY);
  canvas.addEventListener('pointerup', (e) => {
    if (player?.active || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || state.inside || !hubBox) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    if (!ray.ray.clone().applyMatrix4(body.matrixWorld.clone().invert()).intersectsBox(hubBox)) return;
    const solid = [...groups.values()].flat().filter((m) => m.material !== ghost && m.material !== faint && m.material !== link);
    const hit = ray.intersectObjects(solid, false).find((x) => state.axis === 'off' || plane.distanceToPoint(x.point) >= 0);
    if (hit && groups.get('hub')?.includes(hit.object)) enterHub();
  });
  canvas.addEventListener('focus', () => zoomByScroll(true));
  canvas.addEventListener('blur', () => zoomByScroll(false));
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !e.buttons) zoomByScroll(false); });
  // Escape leaves full screen first, then the hub on a second press
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || native() || performance.now() - leftFullAt < 400) return;
    if (isFull() && !pops.some(([, pop]) => !pop.hidden)) toggleFull();
    else if (root.contains(document.activeElement)) {
      const open = pops.find(([, pop]) => !pop.hidden);
      if (open) { openPop(open[1]); open[0].focus(); }
      else stepBack();
    }
  });
  canvas.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (player?.active) { player.key(e); return; }
    if (player && e.code === 'Space') { e.preventDefault(); player.toggle(); return; }
    const step = 0.12;
    const action = {
      ArrowLeft: () => orbit(-step, 0), ArrowRight: () => orbit(step, 0),
      ArrowUp: () => orbit(0, -step), ArrowDown: () => orbit(0, step),
      '+': () => orbit(0, 0, 0.9), '=': () => orbit(0, 0, 0.9), '-': () => orbit(0, 0, 1 / 0.9), 0: () => resetButton.click(),
    }[e.key];
    if (action) { e.preventDefault(); action(); }
  });
  canvas.addEventListener('webglcontextlost', () => {
    if (mode === 'auto' && tier === 'high') store.set('ship-measured', 'light');
    dead = true;
    fail('The 3D view stopped, so here is a picture instead.');
  });

  help.textContent = (root.dataset.activity === 'major' ? 'Select a fighter to follow it. ' : '') + HELP;
  // Figures for local testing only
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.shipStats = {
    parts: { paint, extra, THREE, renderer, scene, camera, groups, materials, get ship() { return ship; }, get hub() { return hub; } },
    seconds: +((performance.now() - began) / 1000).toFixed(2),
    size: shipBox.getSize(new THREE.Vector3()).toArray().map((n) => +n.toFixed(1)),
    detail: () => ({ mode, tier, hubTier, hint, fps: +speed.fps.toFixed(1), slow: speed.slow, step: speed.step, switched: speed.switched, load: +speed.median.toFixed(2), ratio: +renderer.getPixelRatio().toFixed(2), memory: { ...renderer.info.memory } }),
    camera: () => camera.position.toArray().map((n) => +n.toFixed(1)),
    place: () => { camera.updateMatrixWorld(); return placeLabels(); }, tags: () => tags.map((t) => ({ name: t.name, on: t.on, side: t.slot && t.slot.right * 2 + t.slot.down, ox: t.ox, oy: t.oy, bw: t.bw, bh: t.bh, x: t.x, y: t.y, lx: t.lx, ly: t.ly })),
    pairs: () => [...lods.values()].map((l) => l.map((p) => p.name.replace('__far', '') + ' ' + p.n + ' x ' + p.cost)),
    lods: () => [...lods].map(([o, l]) => [o === ship ? 'station' : 'rooms', l.reduce((s, p) => s + p.chosen.size, 0), l.reduce((s, p) => s + p.chosen.size * p.cost, 0)]),
    spin, fins, activity: () => !!player?.active, course: () => [player?.time,player?.away], sunNow: () => SUN.toArray(), quat: () => pivot.quaternion.toArray(), pose: () => pivot.quaternion.toArray().map((n) => +n.toFixed(3)), groups: [...groups].map(([n, m]) => [n, m.length]), state, orbit, mining, reset: () => resetButton.click(),
    pace: (ms) => (ms ? (pace = ms) : pace), owed: () => owed, thin: (on) => { thinning = on; }, programs: () => renderer.info.programs.length, warming: () => warming, cutReady: () => cutReady, info: () => ({ frames: renderer.info.render.frame, triangles: renderer.info.render.triangles, calls: renderer.info.render.calls }),
    hubBox: () => hubBox && [hubBox.min.toArray(), hubBox.max.toArray()], flying: () => !!flight, move, slide, moving, drawOne, seen: () => seen.id, health: () => groups.get('health').map((m) => [m.parent.name, m.name, m.count ?? m.geometry.index.count / 3]),
  };
}

loadButton.addEventListener('click', start);

/* On the website this page sits in a frame. The page around it needs the height, and room to fill the window. */
if (parent !== window) {
  tell('ready');
  new ResizeObserver(() => { if (!root.matches('.ship-fill, :fullscreen')) tell('size', Math.ceil(root.getBoundingClientRect().height)); }).observe(root);
}
if ('autostart' in root.dataset) start();
