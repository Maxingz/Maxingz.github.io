import * as THREE from 'three';

// Light uses the authored paint, normal maps, decals, vertex colours and glow.
// A sky/ground fill and a broad specular highlight replace the HDR room lookup.
const thin = /leaf|leaves|branch|bush|grass|plant|flower|glass/i;
function enamel(source) {
  const m = new THREE.MeshPhongMaterial();
  THREE.Material.prototype.copy.call(m, source);
  for (const channel of ['color','emissive','normalScale']) m[channel].copy(source[channel]);
  for (const slot of ['map','alphaMap','emissiveMap','emissiveIntensity','normalMap',
    'normalMapType','aoMap','aoMapIntensity','lightMap','lightMapIntensity','flatShading']) m[slot] = source[slot];
  m.shininess = 10 + 58 * (1 - source.roughness);
  m.specular.setScalar(.045 + .12 * source.metalness);
  return m;
}

export function surfaces(model, light) {
  const palette = new Map();
  model.traverse(o => {
    if (!o.isMesh) return;
    const source = o.material;
    if (!palette.has(source)) {
      const m = light && source.isMeshStandardMaterial ? enamel(source) : source;
      if (!m.transparent && !thin.test(m.name)) m.side = THREE.FrontSide;
      if (/ScreenArea$/.test(m.name)) Object.assign(m, { polygonOffset:true, polygonOffsetFactor:-1.5, polygonOffsetUnits:-8 });
      if (/decal/i.test(m.name)) Object.assign(m, { polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-4 });
      palette.set(source,m);
    }
    o.material = palette.get(source);
  });
}

export function skyFill(scene, upright = false, intensity = 1.46) {
  const fill = new THREE.HemisphereLight(0xd4e6ff,0xa6a3a5,intensity);
  if (upright) fill.position.set(0,0,1);
  scene.add(fill);
  return fill;
}

