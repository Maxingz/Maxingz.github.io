import * as THREE from 'three';

// Ore pockets in the AutoMiner's rock. Every 7.5 m of new shaft holds three: one across the
// shaft wall, one in the path of the drills and one further out. The rock shader, the chips,
// the moving ore and the labels all read this one list, so they always agree.
export const ORES = [
  { name: 'Iron', chip: 0x9a5a3c, flow: 0xd9653c },
  { name: 'Copper', chip: 0xdb7f45, flow: 0xff9a55 },
  { name: 'Gold', chip: 0xf6c437, flow: 0xffd84a },
  { name: 'Platinum', chip: 0xd5dde6, flow: 0xe4eefa },
];
const TOP = 31.34, STEP = 7.5, ABOVE = 3, ROWS = 67, LOOP = 16, FLAT = 1.4;
let seed = 4177;
const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
// Mostly iron, some copper. Gold and platinum are rarer and only turn up deeper down.
const pick = (deep) => {
  const share = [5, 3, deep < 1 ? 0 : Math.min(1.8, .5 + deep * .1), deep < 2 ? 0 : Math.min(1.1, .25 + deep * .06)];
  let at = random() * share.reduce((a, b) => a + b);
  return share.findIndex((s) => (at -= s) < 0);
};
// The first cycles are chosen, so that a visitor meets each ore early on. [across the wall, in the path]
const FIRST = [[0, 1], [2, 0], [1, 3], [0, 2]];
const pockets = [], cells = new Float32Array(3 * ROWS * 4);
// The opening camera looks down from this side; pockets right behind the drill shaft would never be seen
const CAMERA = 1.02;
let side = 1;
for (let row = 0; row < ROWS; row++) for (let i = 0; i < 3; i++) {
  const deep = row - ABOVE, kind = FIRST[deep]?.[i] ?? pick(deep);
  if (i === 0) side = -side;
  const turn = CAMERA + (i === 0 ? side * (1.2 + random() * 1.1) : i === 1 ? -side * (.5 + random() * 1.2) : random() * 6.28);
  const out = [12.6 + random() * 1.7, 4 + random() * 4.5, 19 + random() * 6][i];
  const size = [3.6, 4.1, 3.5][i] + random() * .8 - (kind > 1 && i !== 1 ? .35 : 0), down = .3 + random() * .4;
  const x = out * Math.cos(turn), y = out * Math.sin(turn);
  cells.set([x, y, down, kind * 10 + size], (row * 3 + i) * 4);
  pockets.push({ x, y, down, kind, size });
}
const rowOf = (layer) => layer + ABOVE < ROWS ? layer + ABOVE : LOOP + (layer + ABOVE - LOOP) % (ROWS - LOOP);
const table = new THREE.DataTexture(cells, 3, ROWS, THREE.RGBAFormat, THREE.FloatType);
table.needsUpdate = true;
export const oreTable = table;

// The pockets of one 7.5 m layer; layer 0 is the first one dug. z is measured in the saved grid.
export function pocketsIn(layer) {
  if (layer < -ABOVE) return [];
  const row = rowOf(layer) * 3;
  return [0, 1, 2].map((i) => ({ ...pockets[row + i], place: i, z: -TOP - STEP * (layer + pockets[row + i].down) }));
}
// Which ore a bit at this point is cutting, or null. x and y are measured from the middle of the shaft.
export function oreAt(x, y, z, bit = 2) {
  const at = Math.floor((-z - TOP) / STEP - .5);
  let best = null, least = 1;
  for (const p of [...pocketsIn(at), ...pocketsIn(at + 1)]) {
    const d = (Math.hypot(x - p.x, y - p.y, (z - p.z) * FLAT) - bit) / p.size;
    if (d < least) { least = d; best = p; }
  }
  return best;
}

export const oreShader = /* glsl */`
  uniform highp sampler2D ores;
  // x: solid ore, y: thin veins around it, z: which ore
  vec3 oreField(vec3 p, float wide, vec4 rough, vec4 fine){
    vec3 found = vec3(0.);
    float first = floor((-p.z - ${TOP}) / ${STEP} - .5);
    float ragged = 1.9 * (rough.r - .5) + 1.1 * (wide - .5) + .55 * (fine.r - .5);
    for (int i = 0; i < 6; i++) {
      float layer = first + float(i / 3);
      if (layer < -${ABOVE}.) continue;
      float row = layer + ${ABOVE}.;
      if (row >= ${ROWS}.) row = ${LOOP}. + mod(row - ${LOOP}., ${ROWS - LOOP}.);
      vec4 cell = texelFetch(ores, ivec2(i % 3, int(row)), 0);
      float kind = floor(cell.w * .1), size = cell.w - 10. * kind;
      vec3 away = p - vec3(cell.xy, -${TOP} - ${STEP} * (layer + cell.z));
      float d = length(away * vec3(1., 1., ${FLAT})) / size + ragged;
      float solid = 1. - smoothstep(.66, .9, d);
      float vein = (1. - smoothstep(.02, .15, rough.b)) * (1. - smoothstep(.95, 1.45, d));
      if (solid + vein > found.x + found.y) found = vec3(solid, vein, kind);
    }
    return found;
  }
  vec3 oreColour(float kind, vec3 rock, vec4 rough, vec4 fine, float speckle){
    float grains = smoothstep(.41, .6, .45 * rough.g + .35 * fine.r + .2 * speckle);
    if (kind < .5) return mix(mix(vec3(.23, .125, .085), vec3(.60, .345, .225), grains), vec3(.52, .47, .45), smoothstep(.6, .72, fine.a) * grains * .6);
    if (kind < 1.5) {
      vec3 bare = mix(vec3(.50, .27, .12), vec3(1., .63, .33), grains);
      return mix(bare, mix(vec3(.12, .31, .25), vec3(.33, .58, .46), fine.g), smoothstep(.56, .66, .6 * rough.a + .4 * rough.r));
    }
    if (kind < 2.5) return mix(rock * vec3(.86, .74, .56), vec3(1., .74, .2), smoothstep(.3, .72, grains));
    return mix(vec3(.37, .40, .45), vec3(.86, .91, .97), grains);
  }`;

// The same rock pattern the shader draws, for finding where a pocket really shows
let field;
export const usePattern = (pixels) => { field = pixels; };
const SIZE = 512;
function red(u, v) {
  const x = (u - Math.floor(u)) * SIZE - .5, y = (v - Math.floor(v)) * SIZE - .5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const at = (k, l) => field[((k & 511) + (l & 511) * SIZE) * 4] / 255;
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}
function solid(p, x, y, z, wall) {
  const qx = x + .67 * y, wide = red(qx * .014, (z + .04 * x) * .014);
  const vx = x + .15, vy = y + wide * .54, vz = z + 3.3 * (wide - .5) + Math.sin(qx * .085 - (z + 6.25) * .067) * 1.26;
  let rough;
  if (wall) {
    const wx = (x / WALL) ** 4, wy = (y / WALL) ** 4;
    rough = (red(vx * .053, vz * .053) * wy + red(vy * .053, vz * .053) * wx) / (wx + wy);
  } else rough = red(vx * .053, vy * .053);
  const fine = red((vx + .8 * vy) * .24, (vz + .47 * vy) * .24);
  return Math.hypot(x - p.x, y - p.y, (z - p.z) * FLAT) / p.size + 1.9 * (rough - .5) + 1.1 * (wide - .5) + .55 * (fine - .5) < .78;
}
const WALL = 14.35;
// The middle of the part of a pocket that is uncovered on the shaft wall or floor, or null
export function showing(p, dugTo) {
  if (!field) return null;
  const found = [], wall = p.place === 0, turn = Math.atan2(p.y, p.x);
  const look = (x, y, z, side) => { if (solid(p, x, y, z, side)) found.push([x, y, z]); };
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    if (wall) {
      const a = turn + i * .085, c = Math.cos(a), s = Math.sin(a), z = p.z + j * .9, r = WALL - 2.6 + j * .75;
      if (z > dugTo(WALL * .97 * c, WALL * .97 * s) + .3) look(WALL * c, WALL * s, z, true);
      look(r * c, r * s, dugTo(r * c, r * s), false); // the ledge that the side drills leave
    } else {
      const x = p.x + i * 1.1, y = p.y + j * 1.1;
      if (Math.hypot(x, y) < WALL - .5) look(x, y, dugTo(x, y), false);
    }
  }
  if (found.length < 5) return null;
  const mid = [0, 1, 2].map((k) => found.reduce((s, f) => s + f[k], 0) / found.length);
  // A real spot of ore, not the empty middle of a ring
  return found.reduce((a, b) => (Math.hypot(...b.map((n, k) => n - mid[k])) < Math.hypot(...a.map((n, k) => n - mid[k])) ? b : a));
}
