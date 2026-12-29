import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Only Major's activity imports this module. One ship file for all three
// pilots and both detail tiers, independent of the donor ships at runtime.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const { scene: template } = await loader.loadAsync('./interceptor.glb?v=1d50b9349698#862904');

// The canopy is only sixteen triangles. Tint it by reflection angle so
// it also picks up a horizon on Light, where the environment map is off.
template.traverse(o => {
  if (o.material?.name !== 'CockpitIndustrialGlassOutside') return;
  o.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 eye = normalize(vViewPosition);
      vec3 sky = inverseTransformDirection(reflect(-eye, normal), viewMatrix);
      float rim = pow(1. - max(dot(normal, eye), 0.), 3.);
      float band = smoothstep(-.48, .22, sky.y) * (1. - smoothstep(.22, .65, sky.y));
      outgoingLight += vec3(.16, .31, .40) * (.27 * band + rim * .72);
      #include <opaque_fragment>
    `);
  };
});

function exhaust() {
  // Local +Z is aft. Keep these on the two nozzles used by the wake paths.
  const cones = [-7, 7].map(x => new THREE.CylinderGeometry(.04, 1.41, 5.8, 20, 1, true)
    .rotateX(Math.PI / 2).translate(x, 0, 14.27));
  const geometry = mergeGeometries(cones);
  for (const cone of cones) cone.dispose();
  const jet = new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    vertexShader: `varying float t;
      void main() {
        t = uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `varying float t;
      void main(){
        vec3 heat = mix(vec3(1., .84, .52), vec3(1., .22, .04), smoothstep(.0,.41,t));
        float glow = (1.-t)*(1.-t)*(.84+.16*cos(25.*t));
        gl_FragColor = vec4(heat, glow);
      }`
  });
  return new THREE.Mesh(geometry, jet);
}

export function createInterceptors(scene, glow) {
  const flame = exhaust();
  return [0xc15b39, 0xd4a13e, 0x558ea3].map((paint, i) => {
    const craft = template.clone();
    craft.name = 'Small-grid interceptor ' + (i + 1);
    craft.traverse(o => {
      if (o.material?.name !== 'Squadron') return;
      o.material = o.material.clone();
      o.material.color.setHex(paint);
    });
    craft.add(flame.clone());
    for (const x of [-7, 7]) glow(craft, 0xff913d, 10).position.set(x, 0, 11.6);
    scene.add(craft);
    return craft;
  });
}
