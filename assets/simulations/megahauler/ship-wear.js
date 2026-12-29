import * as THREE from 'three';

// Worn paint for a ship that has spent years in space: faded plates, chipped
// seams, tiny impact pits, and soot around its thrusters. Only light and colour;
// the meshes, the rooms and the see-through views stay as they are.
const PAINTED = /Armour|PaintedMetal|Painted metal|Paneling|Metal_Dull/;
const CELLS = 72;

export function createWear({ scene, body, sun, box, rooms }) {
  const size = box.getSize(new THREE.Vector3()), uniforms = {
    toShip: { value: new THREE.Matrix4() }, soot: { value: null }, sootAt: { value: box.min.clone() }, sootSize: { value: size },
    roomMin: { value: new THREE.Vector3(...rooms[0]) }, roomMax: { value: new THREE.Vector3(...rooms[1]) }, opened: { value: 0 },
  };
  scene.onBeforeRender = (r, s, camera) => uniforms.toShip.value.copy(body.matrixWorld).invert().multiply(camera.matrixWorld);

  // Where exhaust has darkened the hull: a small 3D picture, filled in once from the thrusters' own places
  function smoke(nozzles) {
    const data = new Uint8Array(CELLS ** 3), at = new THREE.Vector3(), cell = size.clone().divideScalar(CELLS);
    for (const { spot, way, size: [rim, wide], large } of nozzles) {
      const reach = large ? 8.5 : 3.6, low = spot.clone().subScalar(reach).sub(box.min).divide(cell).floor(), high = spot.clone().addScalar(reach).sub(box.min).divide(cell).ceil();
      for (let z = Math.max(0, low.z); z < Math.min(CELLS, high.z); z++) for (let y = Math.max(0, low.y); y < Math.min(CELLS, high.y); y++) for (let x = Math.max(0, low.x); x < Math.min(CELLS, high.x); x++) {
        at.set(x + .5, y + .5, z + .5).multiply(cell).add(box.min).sub(spot);
        const along = at.dot(way), across = Math.sqrt(Math.max(0, at.lengthSq() - along * along));
        const far = Math.hypot(Math.max(0, across - wide * .6), along * (along > 0 ? .7 : 1)) / reach;
        const i = x + CELLS * (y + CELLS * z);
        data[i] = Math.max(data[i], 255 * Math.max(0, 1 - far) * (large ? 1 : .7));
      }
    }
    uniforms.soot.value?.dispose();
    const map = uniforms.soot.value = new THREE.Data3DTexture(data, CELLS, CELLS, CELLS);
    Object.assign(map, { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
  }

  function paint(ship, light, nozzles) {
    smoke(nozzles);
    const seen = new Set();
    ship.traverse((o) => {
      const m = o.material;
      if (!o.isMesh || seen.has(m)) return;
      seen.add(m);
      m.clipShadows = true;
      m.shadowSide = THREE.DoubleSide;
      if (m.transparent || !PAINTED.test(m.name)) return;
      m.customProgramCacheKey = () => 'worn1' + light;
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.fragmentShader = `uniform mat4 toShip; uniform highp sampler3D soot; uniform vec3 sootAt, sootSize, roomMin, roomMax; uniform float opened;
          float grit(vec3 p){ vec3 i = floor(p), f = p - i; f *= f * (3. - 2. * f);
            #define H(o) fract(sin(dot(i + o, vec3(12.99, 78.23, 37.72))) * 43758.5)
            return mix(mix(mix(H(vec3(0.)), H(vec3(1., 0., 0.)), f.x), mix(H(vec3(0., 1., 0.)), H(vec3(1., 1., 0.)), f.x), f.y),
              mix(mix(H(vec3(0., 0., 1.)), H(vec3(1., 0., 1.)), f.x), mix(H(vec3(0., 1., 1.)), H(vec3(1.)), f.x), f.y), f.z); }
          ` + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          vec3 spot = (toShip * vec4(-vViewPosition, 1.)).xyz;
          vec3 indoors = step(roomMin, spot) * step(spot, roomMax);
          float worn = 1. - opened * indoors.x * indoors.y * indoors.z;
          float fade = grit(spot * .075), streak = grit(spot * vec3(1.2, .12, 1.2) + 7.);
          float tone = fract(sin(dot(floor(spot / vec3(5., 7.5, 5.) + .01), vec3(27.17, 61.7, 11.3))) * 4375.85);
          float wear = .82 + .24 * fade + .17 * (tone - .5) - .26 * smoothstep(.5, .85, streak) * (.4 + .6 * fade);
          float burnt = texture(soot, (spot - sootAt) / sootSize).r;
          burnt = smoothstep(.08, .95, burnt + .3 * (streak - .5) * step(.02, burnt));
          vec3 paint = diffuseColor.rgb;
          // Pale paint greys; strong colours such as the yellow keep their hue
          float most = max(paint.r, max(paint.g, paint.b)), colourful = (most - min(paint.r, min(paint.g, paint.b))) / max(most, .001);
          paint = mix(paint, vec3(dot(paint, vec3(.3, .5, .2))), mix(.55, .1, smoothstep(.15, .6, colourful)));
          paint *= mix(wear, .5 + .5 * wear, max(smoothstep(.12, .02, most), smoothstep(.15, .6, colourful)));
          ${light ? '' : `
          float px = max(length(dFdx(spot)), length(dFdy(spot)));
          vec3 facing = abs(normalize(mat3(toShip) * vNormal));
          vec3 seam = abs(fract((spot - 1.25) / 2.5 + .5) - .5) * 2.5 + facing * 9.;
          float chip = (1. - smoothstep(.03, .1 + px, min(seam.x, min(seam.y, seam.z)))) * smoothstep(.52, .72, grit(spot * 1.9)) * smoothstep(.3, .08, px);
          paint = mix(paint, vec3(.34, .35, .36), chip * .55);
          paint *= 1. - .4 * smoothstep(.8, .9, grit(spot * 7.)) * smoothstep(.1, .03, px);`}
          paint = mix(paint, paint * .16 + vec3(.006, .005, .004), burnt * .85);
          diffuseColor.rgb = mix(diffuseColor.rgb, paint, worn);
        `);
        if (!light) shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor * (1.1 - .26 * fade) + .3 * burnt, .3, 1.);`);
      };
    });
  }

  // Worn paint is darker, so the sun outside is a little stronger
  function aim(inside) { if (!inside) sun.intensity *= 1.4; }
  return { paint, aim, open(cut) { uniforms.opened.value = +cut; } };
}
