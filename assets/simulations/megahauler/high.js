// Extra drawing for the High version only: sun shadows, contact shading in corners, sharper textures at an angle.
import * as THREE from 'three';

const quadShader = 'varying vec2 uvs; void main(){ uvs = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

// Darkens creases and places where parts touch, worked out from the depth picture
const shadeShader = `
varying vec2 uvs; uniform sampler2D depths; uniform mat4 toView, toClip; uniform vec2 size; uniform float reach;
vec3 unproject(vec2 p, float depth){ vec4 q = toView * vec4(vec3(p, depth) * 2. - 1., 1.); return q.xyz / q.w; }
vec3 at(vec2 p){ return unproject(p, texture2D(depths, p).r); }
void main(){
  float depth = texture2D(depths, uvs).r;
  if (depth >= 1.) { gl_FragColor = vec4(1.); return; }
  vec2 px = 1. / size; vec3 p = unproject(uvs, depth);
  vec3 l = p - at(uvs - vec2(px.x, 0.)), r = at(uvs + vec2(px.x, 0.)) - p, d = p - at(uvs - vec2(0., px.y)), u = at(uvs + vec2(0., px.y)) - p;
  vec3 n = cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u);
  float nn = dot(n, n);
  if (!(nn > 0.)) { gl_FragColor = vec4(1.); return; }
  n *= inversesqrt(nn);
  vec3 t = normalize(abs(n.y) < .9 ? cross(n, vec3(0., 1., 0.)) : cross(n, vec3(1., 0., 0.)));
  vec3 b = cross(n, t);
  // One turn per cell in the same square used by the depth-aware blur.
  const float side = float(AO_SIDE), samples = side * side;
  vec2 cell = mod(floor(gl_FragCoord.xy), side);
  float turn = (cell.x * side + cell.y) * 2.39996 / samples * 6.2832;
  vec2 dir = vec2(cos(turn), sin(turn));
  const mat2 spin = mat2(cos(2.39996), sin(2.39996), -sin(2.39996), cos(2.39996));
  float dark = 0.;
  for (int i = 0; i < AO_SIDE * AO_SIDE; i++) {
    float k = (float(i) + .5) / samples, z = 1. - k * .9;
    vec3 s = vec3(dir * sqrt(1. - z * z), z);
    dir = spin * dir;
    float far = reach * mix(.12, 1., fract(k * 7.13 + .37));
    vec3 q = p + n * reach * .02 + (t * s.x + b * s.y + n * s.z) * far;
    vec4 c = toClip * vec4(q, 1.);
    // Off-screen samples have no occluder. Clamping repeats the last visible edge.
    if (any(greaterThanEqual(abs(c.xyz), vec3(c.w)))) continue;
    float there = at(c.xy / c.w * .5 + .5).z;
    dark += step(q.z + reach * .015, there) * smoothstep(0., 1., reach / max(abs(p.z - there), 1e-4));
  }
  gl_FragColor = vec4(vec3(1. - dark / samples), 1.);
}`;

const finishShader = `
varying vec2 uvs; uniform sampler2D colours, shades, depths; uniform vec2 size; uniform float strength, near, far;
float away(float d){ return near * far / (far - d * (far - near)); }
void main(){
  ivec2 pixel = ivec2(uvs * size), last = ivec2(size) - 1;
  vec4 c = texelFetch(colours, pixel, 0); if (c.a <= 0.) discard;
  float depth = texelFetch(depths, pixel, 0).r;
  float here = away(depth), scale = 100. / here, sum = 0., weight = 0.;
  // Fetch each cell of the pattern once. Half-texel ties used to skip or double a cell.
  for (int x = -1; x < AO_SIDE - 1; x++) for (int y = -1; y < AO_SIDE - 1; y++) {
    ivec2 p = clamp(pixel + ivec2(x, y), ivec2(0), last);
    float w = max(0., 1. - abs(away(texelFetch(depths, p, 0).r) - here) * scale);
    sum += texelFetch(shades, p, 0).r * w; weight += w;
  }
  gl_FragColor = vec4(c.rgb / c.a * mix(1., sum / weight, strength), c.a);
  gl_FragDepth = depth;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
}`;

// Strong sun and little fill outside, as in space. Rooms keep more fill so nothing goes black.
const look = { sun: 3.2, fill: 0.28, sunInside: 1.9, fillInside: 0.3 };

// Simplifying the ship's shapes left some triangles with lighting directions far off their real surface, which
// shows as dark wedges on pipes. Those triangles get their own corners, lit from the surfaces around them.
export function mendShape(geometry) {
  const { position, normal } = geometry.attributes, index = geometry.index;
  if (!position || !normal || !index || geometry.userData.mended) return 0;
  geometry.userData.mended = true;
  const count = index.count / 3, n = position.count, ix = index.array, P = new Float32Array(n * 3), N = new Float32Array(n * 3), face = new Float32Array(count * 3), bad = [];
  for (let i = 0; i < n; i++) {
    P[i * 3] = position.getX(i); P[i * 3 + 1] = position.getY(i); P[i * 3 + 2] = position.getZ(i);
    const x = normal.getX(i), y = normal.getY(i), z = normal.getZ(i), l = Math.hypot(x, y, z) || 1;
    N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l;
  }
  for (let t = 0; t < count; t++) {
    const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, c = ix[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, l = Math.hypot(x, y, z);
    if (!l) continue;
    face[t * 3] = x; face[t * 3 + 1] = y; face[t * 3 + 2] = z; // its length is twice the area, so large surfaces count for more
    const limit = 0.8 * l;
    if (N[a] * x + N[a + 1] * y + N[a + 2] * z < limit || N[b] * x + N[b + 1] * y + N[b + 2] * z < limit || N[c] * x + N[c + 1] * y + N[c + 2] * z < limit) bad.push(t);
  }
  if (!bad.length) return 0;
  // Triangles around each corner of a bad one, by place, since corners can be stored more than once
  let most = 0;
  for (const p of P) most = Math.max(most, Math.abs(p));
  const step = 32767 / (most || 1), whole = (p) => Math.round(p * step) + 32768;
  const place = (v) => (whole(P[v * 3]) * 65536 + whole(P[v * 3 + 1])) * 65536 + whole(P[v * 3 + 2]), around = new Map();
  for (const t of bad) for (let k = 0; k < 3; k++) around.set(place(ix[t * 3 + k]), []);
  const near = new Array(n);
  for (let v = 0; v < n; v++) near[v] = around.get(place(v));
  for (let t = 0; t < count; t++) for (let k = 0; k < 3; k++) near[ix[t * 3 + k]]?.push(t);
  const total = n + bad.length * 3, from = new Uint32Array(bad.length * 3), fresh = new Float32Array(bad.length * 9), order = new Uint32Array(ix);
  bad.forEach((t, i) => {
    const x = face[t * 3], y = face[t * 3 + 1], z = face[t * 3 + 2], l = Math.hypot(x, y, z);
    for (let k = 0; k < 3; k++) {
      const v = ix[t * 3 + k], at = i * 3 + k;
      let nx = 0, ny = 0, nz = 0;
      for (const o of new Set(near[v])) {
        const fx = face[o * 3], fy = face[o * 3 + 1], fz = face[o * 3 + 2], m = Math.hypot(fx, fy, fz);
        if (m && (fx * x + fy * y + fz * z) / (m * l) > 0.75) { nx += fx; ny += fy; nz += fz; }
      }
      const m = Math.hypot(nx, ny, nz) || 1;
      from[at] = v;
      fresh.set([nx / m, ny / m, nz / m], at * 3);
      order[t * 3 + k] = n + at;
    }
  });
  const get = ['getX', 'getY', 'getZ', 'getW'];
  for (const [name, old] of Object.entries(geometry.attributes)) {
    if (old.isInstancedBufferAttribute) continue;
    const size = old.itemSize, data = new Float32Array(total * size);
    for (let i = 0; i < total; i++) for (let k = 0; k < size; k++) data[i * size + k] = name === 'normal' && i >= n ? fresh[(i - n) * 3 + k] : old[get[k]](i < n ? i : from[i - n]);
    geometry.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  geometry.setIndex(new THREE.BufferAttribute(order, 1));
  return bad.length;
}

export const OVERLAY = 1; // drawing layer for see-through parts

export function createHigh({ renderer, scene, camera, sun, direction, body, compact = false, dense = false }) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene(), eye = new THREE.Camera(), size = new THREE.Vector2();
  quad.frustumCulled = false;
  flat.add(quad);
  const pass = (fragmentShader, uniforms, more) => new THREE.ShaderMaterial({ vertexShader: quadShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...more });
  const depths = { value: null }, both = { value: size };
  const shade = pass(shadeShader, { depths, size: both, reach: { value: 1 }, toView: { value: camera.projectionMatrixInverse }, toClip: { value: camera.projectionMatrix } }, { toneMapped: false });
  const finish = pass(finishShader, { depths, size: both, colours: { value: null }, shades: { value: null }, strength: { value: 1 }, near: { value: 1 }, far: { value: 2 } }, { transparent: true, premultipliedAlpha: true, depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true });
  let main = null, shades = null, on = false;
  const plain = { sun: sun.intensity, fill: scene.environmentIntensity }; // the light without shadows

  /* Sun shadows. They are drawn again only when the view changes or the ship has turned a little.
     In between they turn with the ship, so they never slide over it. */
  const box = new THREE.Box3(), middle = new THREE.Vector3(), turnNow = new THREE.Quaternion();
  // One set for the ship and one for the hub, so moving between them does not redraw both every time
  const slots = [0, 1].map(() => ({ map: null, dirty: true, at: 0, bias: 0, was: new THREE.Matrix4(), baked: new THREE.Matrix4(), turnWas: new THREE.Quaternion(), sunWas: new THREE.Vector3() }));
  const stale = () => { for (const s of slots) s.dirty = true; };
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  // Keep the HDR and depth buffers at the same resolution. On limited
  // hardware use a smaller sun map and fewer taps, retaining both effects.
  let map;
  function configure() {
    map = Math.min(compact ? 2048 : 4096, renderer.capabilities.maxTextureSize);
    sun.shadow.mapSize.set(map, map);
    for (const material of [shade, finish]) {
      material.defines.AO_SIDE = compact ? 3 : 4;
      material.needsUpdate = true;
    }
    stale();
  }
  configure();
  scene.add(sun.target);
  const aimSun = (local) => {
    box.copy(local).applyMatrix4(body.matrixWorld).getCenter(middle);
    const r = local.getSize(new THREE.Vector3()).length() / 2, c = sun.shadow.camera;
    sun.target.position.copy(middle);
    sun.position.copy(direction).multiplyScalar(r * 2).add(middle);
    Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: r * 0.9, far: r * 3.1 });
    c.updateProjectionMatrix();
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    sun.shadow.normalBias = (2 * r / map) * 1.6;
    sun.shadow.bias = -0.00015;
  };

  const colourTarget = (w, h) => new THREE.WebGLRenderTarget(w, h, {
    samples: compact && dense && w * h > 1e6 ? 2 : 4, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType)
  });
  // Match High's colour format for compilation and shadow-only passes. Three resolves the
  // entire multisampled target after each render, even when the camera sees no geometry.
  const probe = colourTarget(1, 1);
  const release = () => { main?.depthTexture.dispose(); main?.dispose(); shades?.dispose(); main = shades = null; };
  const ready = () => {
    renderer.getDrawingBufferSize(size);
    if (main && main.width === size.x && main.height === size.y) return;
    release();
    main = colourTarget(size.x, size.y);
    // Only one occlusion value is needed per pixel. Retain full resolution at thin edges.
    shades = new THREE.WebGLRenderTarget(size.x, size.y, { format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  };
  // Has the graphics card get a model ready bit by bit, so the page does not freeze when the model first appears.
  // cut: the clipping planes it will be shown with. three.js counts planes from the last thing it drew, so draw a speck first.
  const blind = new THREE.OrthographicCamera(-1e-3, 1e-3, 1e-3, -1e-3, 1, 1.001);
  blind.position.setScalar(1e6);
  const speck = new THREE.Mesh(new THREE.PlaneGeometry(1e-6, 1e-6), new THREE.MeshBasicMaterial()), aside = new THREE.Scene().add(speck);
  speck.frustumCulled = false;
  // inner: gives the material drawn behind a cut, where the model will be shown cut open.
  const warm = async (object, cut, inner) => {
    const textures = new Set(), pause = () => new Promise((done) => setTimeout(done));
    object.traverse((o) => { if (o.isMesh) for (const t of Object.values(o.material)) if (t?.isTexture) textures.add(t); });
    let since = performance.now();
    for (const t of textures) {
      renderer.initTexture(t);
      if (performance.now() - since > 10) { await pause(); since = performance.now(); }
    }
    const sets = new Map(), add = (o, material) => { // stand-ins, so the model itself stays as it is
      const planes = material.clippingPlanes ?? cut;
      if (!sets.has(planes)) sets.set(planes, []);
      sets.get(planes).push(Object.create(o, { material: { value: material } }));
    };
    object.traverse((o) => {
      if (!o.isMesh) return;
      add(o, o.material);
      if (inner && o.material.side === THREE.FrontSide) add(o, inner(o.material));
    });
    for (const [planes, list] of sets) {
      speck.material.clippingPlanes = planes;
      renderer.setRenderTarget(on ? probe : null);
      renderer.render(aside, eye);
      const done = renderer.compileAsync({ traverse: (f) => list.forEach(f), traverseVisible() {} }, camera, scene);
      renderer.setRenderTarget(null);
      await done;
    }
  };
  // Gets the first cross-section ready while the ship is already on screen: a few drawing programs at a time, so turning stays smooth.
  // Without this, all of them are built at the moment of the cut and the page freezes. next: resolves when to go on, to false to stop.
  // three.js draws shadows before it has counted the lights, so their programs are built for "casts a shadow, no lights"
  const shadowPass = new THREE.Scene().add(Object.assign(new THREE.Light(), { castShadow: true }));
  const depthLooks = new Map(); // material -> its look in the shadow picture; kept, because three.js drops a program that nothing uses
  const depthOf = (m) => {
    if (!depthLooks.has(m)) {
      const look = Object.assign(new THREE.MeshDepthMaterial(), { side: THREE.DoubleSide, clipShadows: true, map: m.map, alphaMap: m.alphaMap, alphaTest: m.alphaTest });
      depthLooks.set(m, look);
      m.addEventListener('dispose', () => { look.dispose(); depthLooks.delete(m); });
    }
    return depthLooks.get(m);
  };
  const warmCut = async (object, cut, inner, next) => {
    const work = [];
    object.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.userData.solid;
      work.push([o, m]);
      if (m.side === THREE.FrontSide) work.push([o, inner(m)]);
      if (on && !m.transparent) work.push([o, depthOf(m)]);
    });
    // Up to four are built at once, on other threads. Finishing one makes the page wait for the graphics card, so they are finished in groups.
    const building = [], built = [];
    const finish = () => {
      const check = renderer.debug.checkShaderErrors, from = performance.now();
      renderer.debug.checkShaderErrors = false; // reading the error logs would make it wait twice
      while (built.length && performance.now() - from < 20) built.pop().getUniforms();
      renderer.debug.checkShaderErrors = check;
    };
    const settle = async (most, group) => { // until at most this many are still being built, and fewer than a group wait to be finished
      for (;;) {
        for (let i = building.length; i--;) if (building[i].isReady()) built.push(...building.splice(i, 1));
        if (built.length >= group) finish();
        if (building.length <= most && built.length < group) return true;
        if (!(await next())) return false;
      }
    };
    let since = performance.now();
    for (const [o, m] of work) {
      const was = m.clippingPlanes, count = renderer.info.programs.length;
      renderer.setRenderTarget(on ? probe : null);
      m.clippingPlanes = cut;
      const one = Object.create(o, { material: { value: m } });
      renderer.compile({ traverse: (f) => f(one), traverseVisible() {} }, camera, m.isMeshDepthMaterial ? shadowPass : scene);
      m.clippingPlanes = was;
      renderer.setRenderTarget(null);
      if (renderer.info.programs.length > count) building.push(renderer.properties.get(m).currentProgram);
      if (!(await settle(3, 6))) return false;
      if (performance.now() - since > 4) { if (!(await next())) return false; since = performance.now(); }
    }
    if (!(await settle(0, 1))) return false;
    return true;
  };
  return {
    warm,
    warmCut,
    get on() { return on; },
    trim() {
      if (compact) return;
      compact = true;
      configure();
    },
    look,
    set(next) {
      if (on === next) return;
      on = next;
      renderer.shadowMap.enabled = sun.castShadow = on;
      stale();
      if (!on) { sun.intensity = plain.sun; scene.environmentIntensity = plain.fill; }
      if (!on) { release(); for (const s of slots) { s.map?.dispose(); s.map = null; } sun.shadow.map = null; }
    },
    changed(inside) { if (inside === undefined) stale(); else slots[inside ? 1 : 0].dirty = true; },
    // Textures stay sharp on surfaces seen at an angle
    prepare(m) {
      const quality = Math.min(compact ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
      for (const t of Object.values(m)) if (t?.isTexture && t.anisotropy < quality) { t.anisotropy = quality; t.needsUpdate = true; }
      m.shadowSide = THREE.DoubleSide;
      m.clipShadows = true;
    },
    // Draws the shadows by themselves, when they have moved: this camera sees nothing, so only the shadow picture is drawn.
    // wait: the least time between two of them, in ms, while the ship only turns or a cut only slides. Returns true if one is still owed.
    shadows(bounds, inside, wait, sliding) {
      ready();
      body.getWorldQuaternion(turnNow);
      const s = slots[inside ? 1 : 0], moved = s.dirty || turnNow.angleTo(s.turnWas) > 0.006 || direction.angleTo(s.sunWas) > 0.002; // solar fins move with the sun, so their shadows must keep up
      const bake = moved && !(s.map && (sliding || !s.dirty) && performance.now() - s.at < wait);
      sun.shadow.map = s.map;
      sun.intensity = inside ? look.sunInside : look.sun;
      scene.environmentIntensity = inside ? look.fillInside : look.fill;
      if (bake) aimSun(bounds);
      else sun.shadow.normalBias = s.bias;
      if (!bake) sun.shadow.matrix.copy(s.baked).multiply(s.was).multiply(body.matrixWorld.clone().invert());
      if (!bake) return moved;
      s.at = performance.now();
      renderer.setRenderTarget(probe);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, blind);
      renderer.setRenderTarget(null);
      s.map = sun.shadow.map; s.bias = sun.shadow.normalBias; s.baked.copy(sun.shadow.matrix); s.was.copy(body.matrixWorld); s.turnWas.copy(turnNow); s.sunWas.copy(direction); s.dirty = false;
    },
    paint(inner, reach) {
      const alpha = renderer.getClearAlpha();
      camera.layers.set(0);
      renderer.setRenderTarget(main);
      renderer.setClearAlpha(0);
      renderer.clear();
      inner();
      renderer.render(scene, camera);
      depths.value = main.depthTexture;
      shade.uniforms.reach.value = reach;
      quad.material = shade;
      renderer.setRenderTarget(shades);
      renderer.render(flat, eye);
      Object.assign(finish.uniforms.near, { value: camera.near });
      finish.uniforms.far.value = camera.far;
      finish.uniforms.colours.value = main.texture;
      finish.uniforms.shades.value = shades.texture;
      quad.material = finish;
      renderer.setRenderTarget(null);
      renderer.setClearAlpha(alpha);
      renderer.render(flat, eye);
      // See-through parts and outlines go on top of the finished picture, in the same colours as without the extra drawing
      camera.layers.set(OVERLAY);
      renderer.render(scene, camera);
      camera.layers.enable(0);
    },
  };
}
