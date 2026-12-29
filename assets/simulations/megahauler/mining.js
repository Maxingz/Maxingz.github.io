// A mining ship at work, shown behind the whole ship: it flies to an asteroid, digs in a little, backs out and starts again.
// The ship never moves in the scene. The rock moves instead, so the camera, labels and controls work as on any other ship.
import * as THREE from 'three';

/* ---------- the flight ----------
   Speeds come from the thrust, so the ship never moves against its own flames. Seconds: */
const PUSH = [2, 9], BRAKE = [16, 22], DIG = [24, 36], STOP = [36, 38], BACK = [38.5, 45.5], HALT = [52, 58], LOOP = 60;
const TURN = 15; // the rock turns its other side to the ship while it is far away, from the start and before the end
const START = 150, DEPTH = 7.5, STEP = 0.05; // metres to the rock, metres dug, seconds between worked-out positions
const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const burn = ([a, b], t) => smooth(a, a + 1.4, t) * (1 - smooth(b - 1.4, b, t));
const flight = (() => {
  const n = Math.round(LOOP / STEP) + 1, run = (f) => { const out = new Float64Array(n); for (let i = 1; i < n; i++) out[i] = out[i - 1] + ((f((i - 1) * STEP) + f(i * STEP)) / 2) * STEP; return out; };
  const at = (list, t) => { const x = Math.min(n - 1, Math.max(0, t / STEP)), i = Math.min(n - 2, Math.floor(x)); return list[i] + (list[i + 1] - list[i]) * (x - i); };
  // Share of its speed each burn has given so far, and the distance that makes
  const speeds = [PUSH, BRAKE, BACK, HALT].map((b) => { const s = run((t) => burn(b, t)), all = s[n - 1]; return s.map((x) => x / all); });
  const ways = speeds.map((s) => run((t) => at(s, t)));
  const slow = DEPTH / (DIG[1] - DIG[0] + (STOP[1] - STOP[0]) / 2), stopped = run((t) => smooth(...STOP, t));
  const there = DIG[0], fast = (START - slow * at(ways[1], there)) / (at(ways[0], there) - at(ways[1], there));
  const before = (i) => fast * ways[0][i] - (fast - slow) * ways[1][i] - slow * stopped[i], back = before(n - 1) / (ways[2][n - 1] - ways[3][n - 1]);
  const gone = ways[0].map((_, i) => before(i) - back * (ways[2][i] - ways[3][i]));
  // Drill heads: up to speed just before the rock, slowing after it. A whole number of turns per flight, so the loop has no jump
  const turns = run((t) => smooth(DIG[0] - 4, DIG[0] - 1, t) * (1 - smooth(STOP[0], STOP[1] + 1.5, t))), full = Math.PI * 2, scale = (Math.round((turns[n - 1] * 4) / full) * full) / turns[n - 1];
  return { gone: (t) => at(gone, t), turned: (t) => at(turns, t) * scale }; // metres flown towards the rock, and how far the drills have turned
})();
const forwards = (t) => Math.max(burn(PUSH, t), burn(HALT, t), 0.28 * smooth(DIG[0] - 0.8, DIG[0] + 0.6, t) * (1 - smooth(STOP[0] - 0.4, STOP[0] + 0.8, t)));
const backwards = (t) => Math.max(burn(BRAKE, t), burn(BACK, t));

/* ---------- the rock ---------- */
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y, z) => {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), e = (t) => t * t * (3 - 2 * t), u = e(x - i), v = e(y - j), w = e(z - k), mix = (a, b, t) => a + (b - a) * t;
  const row = (b, c) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
};
const layers = (x, y, z, n) => { let v = 0, a = 0.5; for (let i = 0; i < n; i++) { v += a * (noise(x, y, z) - 0.5); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.3; a *= 0.5; } return v; };
const PITS = [[0.8, 0.3, -0.5, 0.42], [-0.75, 0.5, -0.4, 0.5], [0.2, -0.6, -0.8, 0.45], [-0.3, 0.75, 0.55, 0.3], [0.85, -0.45, 0.3, 0.33], [-0.8, -0.5, 0.35, 0.28]].map(([x, y, z, r]) => [new THREE.Vector3(x, y, z).normalize(), r]);
const surface = (d, out) => { // from a direction to a point on the rock; +z faces the ship
  let r = 1 + 0.42 * layers(d.x * 1.7 + 9, d.y * 1.7, d.z * 1.7, 3) * (1 - 0.6 * Math.max(0, d.z) ** 2) + 0.07 * layers(d.x * 7, d.y * 7 + 5, d.z * 7, 3);
  for (const [at, wide] of PITS) { const k = at.distanceTo(d) / wide; if (k < 1.35) r += k < 1 ? 0.055 * (k * k - 0.8) : 0.011 * (1 - (k - 1) / 0.35); }
  return out.set(d.x * 60, d.y * 52, d.z * 44).multiplyScalar(r);
};
const GLSL_NOISE = `
float rockHash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rockNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(rockHash(i), rockHash(i + vec3(1,0,0)), f.x), mix(rockHash(i + vec3(0,1,0)), rockHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(rockHash(i + vec3(0,0,1)), rockHash(i + vec3(1,0,1)), f.x), mix(rockHash(i + vec3(0,1,1)), rockHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float rockGrain(vec3 p){ return .48 * rockNoise(p * .135) + .33 * rockNoise(p * .39 + 4.) + .19 * rockNoise(p * 1.31 + 9.); }`;

/* conf: face (the drills' square: middle x and y, half its side, and how far forward the tips reach), heads (names of the turning parts)
   and flames (list of [x, y, z, radius, length, direction along z]) */
export function createMining({ body, conf, sun, overlay }) {
  const group = new THREE.Group(), [faceX, faceY, half, tip] = conf.face, box = half + 0.7;
  body.add(group);
  const u = { floor: { value: 1e4 }, fade: { value: 1 }, time: { value: 0 }, thrust: { value: new THREE.Vector2() }, turn: { value: 0 }, show: { value: 1 }, sun: { value: sun }, scale: { value: 1 } };

  /* Drill heads turn about their own middle line. Their paint is copied, because other blocks use the same one. */
  const turning = new WeakMap(); // weak, so a model that is swapped out can be freed
  const turn = (mesh) => {
    let name = '';
    for (let p = mesh; p && name.length < 400; p = p.parent) name += p.name + ' ';
    if (!conf.heads.test(name)) return mesh.material;
    if (!turning.has(mesh.material)) {
      const m = mesh.material.clone();
      m.onBeforeCompile = (shader) => {
        shader.uniforms.drillTurn = u.turn;
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float drillTurn;\nvec3 drilled(vec3 p){ float c = cos(drillTurn), s = sin(drillTurn); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }')
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = drilled(objectNormal);\n#ifdef USE_TANGENT\nobjectTangent = drilled(objectTangent);\n#endif')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = drilled(transformed);');
      };
      turning.set(mesh.material, m);
    }
    return turning.get(mesh.material);
  };

  const rock = new THREE.Group(), d = new THREE.Vector3(), p = new THREE.Vector3();
  const paint = (hole) => {
    const m = new THREE.MeshStandardMaterial({ color: hole ? '#6f6259' : '#8b8177', roughness: 1, metalness: 0, flatShading: hole, side: hole ? THREE.DoubleSide : THREE.FrontSide });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { rockFloor: u.floor, rockFade: u.fade, drillRadius:{value:box} });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 rockAt; uniform float rockFloor; ${hole ? 'attribute vec3 hole;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${hole ? 'transformed.z = mix(min(hole.y - .3, rockFloor - hole.z), hole.y, hole.x);' : ''}\nrockAt = transformed;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 rockAt; uniform float rockFloor, rockFade, drillRadius; ${GLSL_NOISE}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          ${hole ? '' : `if (rockAt.z > rockFloor && max(abs(rockAt.x), abs(rockAt.y)) < ${box.toFixed(2)}) discard;`}
          if (rockFade < 1. && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) >= rockFade) discard;`)
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat grain = rockGrain(rockAt); float seam=abs(rockNoise(rockAt*vec3(.046,.136,.059)+grain*.86)-.47); float bed=1.-(1.-smoothstep(.002,.061,seam))*smoothstep(.32,.62,grain); diffuseColor.rgb *= mix(vec3(.285,.224,.187),vec3(.54,.61,.706),bed)*(.15+1.47*grain); grain+=.042*bed;'+`
          // The pressure zone follows the same cut depth as the drills.
          float rimDistance=max(abs(rockAt.x),abs(rockAt.y))-drillRadius;
          float contact=(1.-smoothstep(-1.,6.,rimDistance+3.*(grain-.5)))*
            (1.-smoothstep(2.,10.,abs(rockAt.z-rockFloor)));
          float chip=abs(rockNoise(rockAt*.77+grain*1.7)-.5);
          float split=1.-smoothstep(.015,.104,chip);
          diffuseColor.rgb*=1.-contact*(.44+.34*split);
          grain+=contact*(.13*chip-.09*split);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
            normal = normalize(abs(det) * normal - sign(det) * (dFdx(grain) * r1 + dFdy(grain) * r2) * .66); }`);
    };
    m.customProgramCacheKey = () => 'rock' + hole;
    return m;
  };
  const shape = new THREE.SphereGeometry(1, 150, 100), points = shape.attributes.position;
  for (let i = 0; i < points.count; i++) { surface(d.fromBufferAttribute(points, i).normalize(), p); points.setXYZ(i, p.x, p.y, p.z); }
  shape.computeVertexNormals();
  { // the seam of the ball is two rows of the same points: give both the same shading
    const n = shape.attributes.normal, row = 151;
    for (let j = 0; j <= 100; j++) { const a = j * row, b = a + 150; d.fromBufferAttribute(n, a).add(p.fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, d.x, d.y, d.z); n.setXYZ(b, d.x, d.y, d.z); }
  }
  // Height of the rock's front at a place in the drills' square: aim, see where that lands, correct the aim
  const height = (x, y) => { let a = x, b = y; for (let i = 0; i < 8; i++) { surface(d.set(a / 60, b / 52, Math.sqrt(Math.max(0.05, 1 - (a / 60) ** 2 - (b / 52) ** 2))).normalize(), p); a += (x - p.x) * 0.9; b += (y - p.y) * 0.9; } return p.z; };
  const place = [], hole = [], order = [], rough = (x, y) => 0.15 + 1.1 * Math.max(0, layers(x * 0.45, y * 0.45, 3, 3) + 0.22);
  const sheet = (across, down, point) => {
    const first = place.length / 3;
    for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) { const [x, y, up, h, r] = point(i / across, j / down); place.push(x, y, 0); hole.push(up, h, r); }
    for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) { const a = first + j * (across + 1) + i, b = a + across + 1; order.push(a, a + 1, b, b, a + 1, b + 1); }
  };
  let front = -Infinity;
  sheet(44, 44, (s, t) => { const x = (s * 2 - 1) * box, y = (t * 2 - 1) * box, h = height(x, y); front = Math.max(front, h); return [x, y, 0, h, rough(x, y)]; });
  for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sheet(44, 5, (s, up) => {
    const along = (s * 2 - 1) * box, x = ax * box + (ax ? 0 : along), y = ay * box + (ay ? 0 : along), bulge = up * (1 - up) * 2.4 * noise(x * 0.4, y * 0.4, up * 3);
    return [x + ax * bulge, y + ay * bulge, up, height(x, y), rough(x, y)];
  });
  const pit = new THREE.BufferGeometry();
  pit.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  pit.setAttribute('hole', new THREE.Float32BufferAttribute(hole, 3));
  pit.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(place.length).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  pit.setIndex(order);
  const ball = new THREE.Mesh(shape, paint(false)), pitMesh = new THREE.Mesh(pit, paint(true));
  ball.frustumCulled = pitMesh.frustumCulled = false;
  rock.add(ball, pitMesh);
  group.add(rock);

  /* ---------- flames, chips and dust: drawn by the graphics card from a few numbers each ---------- */
  const extras = [];
  const add = (geometry, vertex, fragment, options) => {
    const mesh = new (options.points ? THREE.Points : THREE.Mesh)(geometry, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, ...options.look, vertexShader: vertex, fragmentShader: fragment }));
    mesh.frustumCulled = false;
    mesh.layers.set(options.look?.transparent === false ? 0 : overlay);
    group.add(mesh);
    extras.push(mesh);
    return mesh;
  };
  const instanced = (base, lists) => { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k of ['position', 'normal']) if (base.attributes[k]) g.setAttribute(k, base.attributes[k]); for (const [k, [a, size]] of Object.entries(lists)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), size)); return g; };
  const cone = (round, along) => new THREE.CylinderGeometry(1, 1, 1, round, along, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const flameLists = { spot: [conf.flames.flatMap((f) => f.slice(0, 3)), 3], size: [conf.flames.flatMap((f) => f.slice(3)), 3] };
  const flameShapes = [instanced(cone(20, 10), flameLists), instanced(cone(9, 5), flameLists)];
  const flames = add(flameShapes[0], `
    attribute vec3 spot, size; uniform vec2 thrust; uniform float time, show; varying float along, power, facing;
    void main(){
      power = (size.z > 0. ? thrust.x : thrust.y) * show; along = position.z;
      float id = dot(spot, vec3(1.7, 2.3, .9)), beat = 1. + .06 * sin(time * 31. + id) + .05 * sin(time * 47. + id * 2.);
      float wide = size.x * mix(1., .1, pow(along, 1.35)) * (.75 + .25 * power) * (1. + .12 * sin(along * 3.14159));
      vec3 p = spot + vec3(position.xy * wide, along * size.y * size.z * (.25 + .75 * power) * beat);
      vec4 view = modelViewMatrix * vec4(p, 1.);
      facing = abs(dot(normalize(normalMatrix * vec3(position.xy, 0.)), normalize(view.xyz)));
      gl_Position = power < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * view;
    }`, `
    varying float along, power, facing;
    void main(){
      float body = pow(facing, 1.3) * pow(1. - along, 1.4) + .35 * pow(1. - along, 6.);
      vec3 c = mix(vec3(1., .42, .08), vec3(1., .75, .2), pow(1. - along, 1.5)); // the game's hydrogen flame
      c = mix(c, vec3(1., .97, .85), pow(1. - along, 5.) * .8);
      gl_FragColor = vec4(c * body * min(1., power * 1.6), 1.);
    }`, { look: { blending: THREE.AdditiveBlending, side: THREE.DoubleSide } });

  // Rock thrown out around the edge of the drills. Each piece starts again every few seconds and shows only if it started while digging.
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rim = () => { const along = (random() * 2 - 1) * half, side = random() < 0.5 ? 1 : -1; return random() < 0.5 ? [side * half, along] : [along, side * half]; };
  const digging = `uniform float time; float started(float born){ return smoothstep(${DIG[0].toFixed(1)}, ${(DIG[0] + 1).toFixed(1)}, born) * (1. - smoothstep(${(DIG[1] - 0.8).toFixed(1)}, ${DIG[1].toFixed(1)}, born)); }`;
  const face = `const vec3 middle = vec3(${faceX.toFixed(2)}, ${faceY.toFixed(2)}, ${tip.toFixed(2)});`;
  const CHIPS = 170, DUST = 240, chipLists = { spot: [[], 2], fly: [[], 3], born: [[], 3] };
  for (let i = 0; i < CHIPS; i++) {
    const [x, y] = rim(), out = 2 + 5 * random();
    chipLists.spot[0].push(x, y);
    chipLists.fly[0].push((Math.abs(x) >= half ? Math.sign(x) * out : (random() - 0.5) * 3), (Math.abs(y) >= half ? Math.sign(y) * out : (random() - 0.5) * 3), 1 + 4 * random());
    chipLists.born[0].push(random(), 3 + 2.5 * random(), 0.25 + 0.85 * random() ** 3);
  }
  const chips = add(instanced(new THREE.IcosahedronGeometry(1, 0), chipLists), `
    attribute vec2 spot; attribute vec3 fly, born; uniform float show, fade; varying vec3 lit; ${digging} ${face}
    void main(){
      float age = mod(time + born.x * born.y, born.y), on = started(time - age) * (1. - smoothstep(.75, 1., age / born.y)) * show, a = age * 3. + born.x * 9.;
      mat3 r = mat3(cos(a), sin(a), 0., -sin(a), cos(a), 0., 0., 0., 1.) * mat3(1., 0., 0., 0., cos(a * .7), sin(a * .7), 0., -sin(a * .7), cos(a * .7));
      vec3 size = vec3(1., .7 + .5 * born.x, .8) * born.z * on;
      lit = r * normal;
      gl_Position = on < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(middle + vec3(spot, 0.) + fly * age + r * (position * size), 1.);
    }`, `
    uniform vec3 sun; varying vec3 lit;
    void main(){ gl_FragColor = vec4(vec3(.42, .37, .32) * (.12 + 1.1 * max(0., dot(normalize(lit), sun))), 1.);
      #include <colorspace_fragment>
    }`, { look: { transparent: true, depthWrite: true } });
  const dust = new THREE.BufferGeometry(), spots = [], fly = [], born = [];
  for (let i = 0; i < DUST; i++) {
    const [x, y] = rim(), out = 1.5 + 3.5 * random();
    spots.push(x, y, 0);
    fly.push((Math.abs(x) >= half ? Math.sign(x) * out : random() - 0.5), (Math.abs(y) >= half ? Math.sign(y) * out : random() - 0.5), 0.4 + 2 * random());
    born.push(random(), 3.5 + 2.5 * random(), 3.5 + 4 * random());
  }
  for (const [k, a] of [['position', spots], ['fly', fly], ['born', born]]) dust.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
  add(dust, `
    attribute vec3 fly, born; uniform float show, scale; varying float thick; ${digging} ${face}
    void main(){
      float age = mod(time + born.x * born.y, born.y), k = age / born.y;
      thick = started(time - age) * smoothstep(0., .12, k) * (1. - k) * (1. - k) * show;
      vec4 view = modelViewMatrix * vec4(middle + position + fly * age, 1.);
      gl_PointSize = thick < .004 ? 0. : min(220., born.z * (1. + 1.6 * k) * scale / -view.z);
      gl_Position = thick < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * view;
    }`, `
    varying float thick;
    void main(){ float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; gl_FragColor = vec4(.8, .72, .62, thick * .75 * (1. - r) * (1. - r)); }`, { points: true });

  const eye = new THREE.Vector3(), middle = new THREE.Vector3(faceX, faceY, tip), look = new THREE.Vector3();
  const state = { show: 0, clear: true, cut: 1e4, clock: 0, busy: false };
  const REACH = 72; // no part of the rock is further than this from its middle
  return {
    group, turn, state, uniforms: u, LOOP,
    push: (clock) => [forwards(clock % LOOP), backwards(clock % LOOP)], // how hard the engines burn at that moment
    lite(on) { // fewer, simpler pieces
      flames.geometry = flameShapes[on ? 1 : 0];
      chips.geometry.instanceCount = on ? 90 : CHIPS;
      dust.setDrawRange(0, on ? 140 : DUST);
    },
    // clock: seconds of flight so far; power: 1 while moving, 0 when movement is off; shown: only in the whole-ship view
    step(dt, { clock, power, shown, camera, height: pixels, jump }) {
      const t = clock % LOOP, gap = START - flight.gone(t);
      if (clock < state.clock) state.cut = 1e4;
      state.clock = clock;
      state.show = jump ? +shown : THREE.MathUtils.clamp(state.show + (shown ? dt : -dt) / 0.8, 0, 1);
      state.busy = state.show !== +shown;
      group.visible = state.show > 0;
      if (!group.visible) return;
      const away = t < TURN ? 1 - (1 - t / TURN) ** 2 : t > LOOP - TURN ? ((t - LOOP + TURN) / TURN) ** 2 : 0;
      rock.rotation.y = Math.PI * (t < TURN ? 1 + away : away);
      rock.position.set(faceX, faceY, tip - front - gap);
      body.worldToLocal(eye.copy(camera.position));
      // The hole: as deep as the drills have been. It is filled again when it faces away from the camera
      if (t >= DIG[0] - 1 && t <= BACK[0]) { state.cut = Math.min(state.cut, front + gap); state.clear = false; } // where the tips are, seen from the rock
      else if (!state.clear && (t > LOOP - TURN || t < TURN)) {
        look.copy(eye).sub(rock.position).normalize();
        if (Math.sin(rock.rotation.y) * look.x + Math.cos(rock.rotation.y) * look.z < (Math.min(t, LOOP - t) < 0.4 ? 0 : -0.45)) state.clear = true; // from high above it is only edge-on, when furthest away
        if (state.clear) state.cut = 1e4;
      }
      u.floor.value = state.cut;
      pitMesh.position.z = state.cut < front ? 0 : -3; // always drawn, but inside the rock until it is needed, so its shader is ready before the digging starts
      // Out of the way when the rock is between the camera and the ship, or the camera is about to enter it
      look.copy(eye).sub(middle).normalize();
      const open = (1 - smooth(0.15, 0.5, -look.z)) * smooth(REACH, REACH + 25, eye.distanceTo(rock.position));
      u.fade.value = state.show * open;
      rock.visible = u.fade.value > 0.01;
      u.show.value = state.show;
      u.time.value = t;
      u.thrust.value.set(forwards(t), backwards(t)).multiplyScalar(power);
      u.turn.value = flight.turned(t);
      u.scale.value = pixels / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    },
    // Nearest and furthest the rock can be from a point, or null when it is not there
    reach(from) { if (!group.visible || !rock.visible) return null; const far = from.distanceTo(rock.position); return [Math.max(0, far - REACH), far + REACH]; },
  };
}
