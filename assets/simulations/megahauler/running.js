import * as THREE from 'three';

// Flames at the nozzles of a ship's hydrogen thrusters, for the views that show its thrusters.
// Every nozzle opens along its block's own -z. [distance to the rim, rim radius, flame length], in metres.
const NOZZLES = {
  LargeBlockLargeHydrogenThrust: [3.85, 2.9, 17],
  LargeBlockLargeHydrogenThrustIndustrial: [4.95, 2.74, 17],
  LargeBlockSmallHydrogenThrust: [1.15, .98, 6],
  LargeBlockSmallHydrogenThrustIndustrial: [1.2, .9, 6],
};
const FAN = 'LargeFlatAtmosphericThrusterLarge_Propeller';
// Only thrusters that the flight really uses burn. A picked group burns too, to show what it does.
const FLYING = .85, PICKED = .72;

// Which thrusters each labelled group holds: [large, direction of the flame]
const GROUPS = {
  'Large thrusters': (t) => t.large, 'Small thrusters': (t) => !t.large,
  'Lift thrusters': (t) => t.way.y < -.9, 'Reverse thrusters': (t) => !t.large,
};
const inGroup = (label, count, list) => {
  if (label === 'Main thrusters') return count === list.filter((t) => t.large).length ? (t) => t.large : (t) => t.large && t.way.z > .9;
  return GROUPS[label] ?? (() => false);
};

const blockOf = (o) => {
  for (let p = o; p; p = p.parent) if (p.name?.startsWith('thrusters_')) return p.name.slice(10).replace(/_\d+$/, '');
  return '';
};

// Call before the near and far versions of the blocks are dealt out: that reorders the placements.
export function createRunning(ship, { layer = 0, flying = false, lifts = [], flames = null } = {}) {
  const list = [], seen = new Set(), m = new THREE.Matrix4(), inv = new THREE.Matrix4();
  ship.updateWorldMatrix(true, true);
  inv.copy(ship.matrixWorld).invert();
  ship.traverse((o) => {
    const block = o.isInstancedMesh ? blockOf(o) : '', nozzle = NOZZLES[block];
    if (!nozzle || seen.has(block)) return;
    seen.add(block);
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m);
      m.premultiply(o.matrixWorld).premultiply(inv);
      const way = new THREE.Vector3(0, 0, -1).transformDirection(m);
      list.push({ way, spot: new THREE.Vector3().setFromMatrixPosition(m).addScaledVector(way, nozzle[0]), size: nozzle, large: nozzle[1] > 2 });
    }
  });

  // The rear engines push a flying ship on; the lifts help it climb
  for (const t of list) {
    t.drives = flying && t.way.z > .9;
    // A ship with its own flight plan lists its flames: [x, y, ..., direction along z]
    t.plan = flames && Math.abs(t.way.z) > .9 && flames.some((f) => f[5] * t.way.z > 0 && Math.hypot(t.spot.x - f[0], t.spot.y - f[1]) < 1) ? (t.way.z > 0 ? 0 : 1) : -1;
    t.lifts = lifts.some(([x, y, z]) => t.way.y < -.9 && Math.hypot(t.spot.x - x, t.spot.y - y, t.spot.z - z) < 1);
  }
  const n = list.length, power = new Float32Array(n), goal = new Float32Array(n);
  const u = { time: { value: 0 }, plane: { value: new THREE.Vector4(0, 0, 0, 1) } };
  const group = new THREE.Group(), powers = new THREE.InstancedBufferAttribute(power, 1).setUsage(THREE.DynamicDrawUsage);
  group.visible = false;
  const lists = {
    spot: new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((t) => t.spot.toArray())), 3),
    way: new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((t) => t.way.toArray())), 3),
    size: new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((t) => t.size.slice(1))), 2), power: powers,
  };
  const frame = `attribute vec3 spot, way; attribute vec2 size; attribute float power; uniform float time;
    varying vec2 at; varying float edge, burn; varying vec3 here;
    mat3 facing(){ vec3 s = normalize(cross(abs(way.y) > .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), way)); return mat3(s, cross(way, s), way); }`;
  const cutaway = 'uniform vec4 plane; varying vec3 here; varying vec2 at; varying float edge, burn; uniform float time;';
  const add = (base, vertexShader, fragmentShader, order) => {
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.attributes.position);
    g.setAttribute('uv', base.attributes.uv);
    for (const [name, list] of Object.entries(lists)) g.setAttribute(name, list);
    g.instanceCount = n;
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: frame + vertexShader, fragmentShader: cutaway + fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, forceSinglePass: true }));
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    mesh.layers.set(layer);
    group.add(mesh);
  };
  // The same look as the Punk Carrier's main engines: a pale core, dimmer shock cells and an orange tail
  add(new THREE.CylinderGeometry(.1, 1, 1, 24, 20, true).rotateX(Math.PI / 2).translate(0, 0, .5), `
    void main(){
      float d = position.z, id = dot(spot, vec3(1.7, 2.3, .9));
      float beat = 1. + .045 * sin(time * 31. + id) + .03 * sin(time * 47. + id * 2.);
      float wide = size.x * (.8 + .2 * power) * (1. + .04 * sin(time * 13. + d * 26. + id) + .09 * sin(d * 24. - .8));
      vec3 p = vec3(position.xy * wide, d * size.y * (.12 + .88 * power) * beat);
      mat3 turn = facing();
      here = spot + turn * p;
      vec4 eye = modelViewMatrix * vec4(here, 1.);
      edge = abs(dot(normalize(normalMatrix * (turn * vec3(position.xy, 0.))), normalize(-eye.xyz)));
      at = vec2(atan(position.y, position.x), d); burn = power;
      gl_Position = power < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * eye;
    }`, `
    void main(){
      if (dot(plane.xyz, here) + plane.w < 0.) discard;
      float d = at.y, pulse = pow(.5 + .5 * sin(24. * d + 1.2), 3.);
      float streak = .81 + .19 * cos(16. * at.x + 2. * sin(24. * d - 5. * time));
      float heat = clamp(.88 - 1.16 * d + .33 * pulse, 0., 1.);
      vec3 color = mix(vec3(1., .28, .055), vec3(1., .96, .73), heat);
      float a = (1. - smoothstep(.04, 1., d)) * streak * (.58 + .32 * pulse) * (.26 + .74 * smoothstep(.01, .85, edge));
      gl_FragColor = vec4(color, a * min(1., .25 + burn) * smoothstep(0., .2, burn));
    }`, 3);
  // The glow inside the nozzle
  add(new THREE.CircleGeometry(1, 28), `
    void main(){
      here = spot + facing() * vec3(position.xy * size.x * .9, -.05 * size.x);
      at = position.xy; burn = power; edge = 0.;
      gl_Position = power < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(here, 1.);
    }`, `
    void main(){
      if (dot(plane.xyz, here) + plane.w < 0.) discard;
      gl_FragColor = vec4(mix(vec3(1., .93, .68), vec3(1., .5, .14), dot(at, at)), smoothstep(0., .2, burn) * (1. - .55 * dot(at, at)) * min(1., .45 + burn));
    }`, 2);

  let picked, member = () => false, busy = false;
  return {
    group, list, power, inGroup: (label, count) => list.filter(inGroup(label, count, list)).length,
    get busy() { return busy; },
    // on: the ship's thrusters are on show; part: the labelled group on its own; cut: the open side of a cross-section
    step(dt, { on, part = null, climb = 0, push = null, time, cut = null, jump = false }) {
      const key = on ? part?.label ?? 'all' : '';
      if (key !== picked) { picked = key; member = part ? inGroup(part.label, part.count, list) : () => false; }
      list.forEach((t, i) => { goal[i] = !on ? 0 : push ? Math.max(member(t) ? PICKED : 0, t.plan < 0 ? 0 : FLYING * push[t.plan]) : t.drives ? FLYING : Math.max(member(t) ? PICKED : 0, t.lifts && climb > .1 ? .3 + .5 * climb : 0); });
      busy = false;
      let lit = false;
      for (let i = 0; i < n; i++) {
        const d = goal[i] - power[i];
        if (d) { power[i] = jump ? goal[i] : power[i] + THREE.MathUtils.clamp(d, -dt * 1.4, dt * 1.4); powers.needsUpdate = true; busy ||= power[i] !== goal[i]; }
        lit ||= power[i] > 0;
      }
      group.visible = lit;
      u.time.value = time % 1000;
      if (cut) u.plane.value.set(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant); else u.plane.value.set(0, 0, 0, 1);
    },
    dispose() { group.removeFromParent(); for (const o of group.children) { o.geometry.dispose(); o.material.dispose(); } },
  };
}

// Turns the lift fans of the close-up copy exactly like those of the flying ship.
export const fanAngle = (phase) => phase * 28 + .75 * Math.sin(phase * 2);
export function createFans(ship, pairs, share) {
  const fans = [], base = new THREE.Matrix4(), spin = new THREE.Matrix4();
  // High deals the placements out over a near and a far version; Light has a single one
  for (const p of pairs ?? []) if (p.name.includes(FAN)) fans.push({ list: p.all, n: p.n, done: () => share(p) });
  if (!fans.length) ship.traverse((o) => {
    if (o.isInstancedMesh && blockOf(o) === FAN) fans.push({ list: o.instanceMatrix.array, n: o.count, done: () => { o.instanceMatrix.needsUpdate = true; } });
  });
  for (const fan of fans) fan.poses = fan.list.slice();
  return fans.length ? (phase) => {
    for (const { list, n, poses, done } of fans) {
      for (let i = 0; i < n; i++) {
        base.fromArray(poses, i * 16);
        spin.makeRotationZ((base.elements[12] > 0 ? 1 : -1) * fanAngle(phase) + .37 * i);
        base.multiply(spin).toArray(list, i * 16);
      }
      done();
    }
  } : null;
}
