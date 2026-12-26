// Starry backdrop with planets. Drawn behind the ship and always infinitely far away.
import * as THREE from 'three';

const noise = `
float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = .5, v = 0.; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }`;
const vertexShader = 'varying vec3 vP; varying vec3 vN; varying vec3 vW; void main(){ vP = position; vN = normalize(mat3(modelMatrix) * normal); vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }';

function planet({ at, size, low, high, air, bands = 0, sun }) {
  const uniforms = { low: { value: new THREE.Color(low) }, high: { value: new THREE.Color(high) }, air: { value: new THREE.Color(air) }, sun: { value: sun }, bands: { value: bands }, r: { value: size } };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 64, 48), new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: `
    varying vec3 vP; varying vec3 vN; varying vec3 vW; uniform vec3 low, high, air, sun; uniform float bands, r; ${noise}
    void main(){
      vec3 p = vP / r; float n = fbm(p * 3.);
      float t = bands > 0. ? .5 + .5 * sin(p.y * bands + n * 5.) : smoothstep(.36, .62, n);
      vec3 c = mix(low, high, t) * (.75 + .5 * fbm(p * 11.));
      float light = smoothstep(-.12, .9, dot(vN, sun));
      float rim = pow(1. - max(dot(vN, normalize(-vW)), 0.), 3.);
      gl_FragColor = vec4(c * light * .55 + air * rim * (light + .06), 1.);
      #include <colorspace_fragment>
    }` }));
  mesh.position.set(...at);
  mesh.rotation.z = 0.35;
  return mesh;
}

// Direction of the sun, which also lights the ship. A ship with FINS moves it, so it is read again for every picture.
export const SUN = new THREE.Vector3(1, 2, 1.5).normalize();

function sunSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'), fill = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, colour] of [[0, '#ffffff'], [0.13, '#fffbe8'], [0.17, 'rgb(255 220 150 / 60%)'], [0.4, 'rgb(255 180 90 / 16%)'], [1, 'rgb(255 160 70 / 0%)']]) fill.addColorStop(at, colour);
  g.fillStyle = fill;
  g.fillRect(0, 0, 256, 256);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sprite.scale.setScalar(60);
  return sprite;
}

export function createSpace() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#04060c');
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [count, size, dim] of [[2600, 1.3, 0.55], [420, 2.2, 0.9], [60, 3.4, 1]]) {
    const position = [], color = [], c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const z = random() * 2 - 1, a = random() * Math.PI * 2, s = Math.sqrt(1 - z * z);
      position.push(90 * s * Math.cos(a), 90 * z, 90 * s * Math.sin(a));
      c.setHSL(random() < 0.3 ? 0.08 : 0.6, 0.5 * random(), 0.75).multiplyScalar(dim * (0.35 + 0.65 * random()));
      color.push(c.r, c.g, c.b);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    scene.add(new THREE.Points(geometry, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true })));
  }
  const sun = SUN, glow = sunSprite();
  const bodies = new THREE.Group(); // hidden inside the hub, where only dim stars show
  scene.add(bodies);
  bodies.add(
    glow,
    planet({ at: [-52, -30, -23], size: 15, low: '#12395e', high: '#8a7b52', air: '#6fb4ff', sun }),
    planet({ at: [-19, -7, -57], size: 3.6, low: '#7a3d22', high: '#d08a55', air: '#ffb27a', bands: 9, sun }),
    planet({ at: [-40, -5, -45], size: 1.2, low: '#55565c', high: '#a9a9ad', air: '#30323a', sun }),
    planet({ at: [50, -8, 40], size: 11, low: '#8b5a3a', high: '#e2b98a', air: '#ffd2a0', bands: 14, sun }),
  );
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
  return {
    render(renderer, main, quiet) {
      bodies.visible = !quiet;
      glow.position.copy(SUN).multiplyScalar(85);
      camera.fov = main.fov; camera.aspect = main.aspect; camera.updateProjectionMatrix();
      camera.quaternion.copy(main.quaternion);
      renderer.render(scene, camera);
    },
  };
}
