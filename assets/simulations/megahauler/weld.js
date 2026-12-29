import * as THREE from 'three';

// The projector's hologram of the next segment, and the build and repair unit welding it.
// pieces: the segment's blocks, from the attached end down. solidOf: a mesh's finished material.
const START = 2, EACH = 3.1; // seconds after timer 9: first the hologram alone, then one block after another
const UNIT = new THREE.Vector3(7.5, 16.6, 19.2);

export function createWelding(rig, pieces, solidOf) {
  const down = new THREE.Plane(new THREE.Vector3(0, 0, 1)), up = new THREE.Plane(new THREE.Vector3(0, 0, -1));
  const time = { value: 0 }, strength = { value: 0 };
  // The game's look: the real block, see-through and blue, brighter along its edges
  const hologram = () => {
    const m = new THREE.MeshBasicMaterial({ color: 0x4fb4ff, transparent: true, depthWrite: false, toneMapped: false });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { beat: time, strength });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 seenAt;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nseenAt = -mvPosition.xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 seenAt; uniform float beat, strength;')
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
          vec3 across = normalize(cross(dFdx(seenAt), dFdy(seenAt)));
          float rim = 1. - abs(dot(across, normalize(seenAt)));
          gl_FragColor.rgb = mix(vec3(.12, .42, .82), vec3(.62, .9, 1.), rim * rim);
          gl_FragColor.a = strength * (.2 + .42 * rim * rim) * (.94 + .06 * sin(beat * 3.));`);
    };
    return m;
  };
  const whole = hologram(), rest = hologram();
  const line = new THREE.LineBasicMaterial({ color: 0x9fdcff, transparent: true, opacity: .5, depthWrite: false, toneMapped: false });
  const half = new Map(); // finished material -> the same, cut off at the welding line
  const halfOf = (m) => {
    if (!half.has(m)) half.set(m, m.clone());
    return half.get(m);
  };
  const box = new THREE.Box3(), size = new THREE.Vector3();
  const blocks = pieces.map((piece) => {
    const real = piece.children.slice(), ghosts = [];
    box.makeEmpty();
    for (const part of real) {
      const ghost = new THREE.Mesh(part.geometry, whole);
      ghost.position.copy(part.position); ghost.quaternion.copy(part.quaternion); ghost.scale.copy(part.scale);
      ghost.renderOrder = 2;
      ghosts.push(ghost);
      part.updateMatrix();
      part.geometry.computeBoundingBox();
      box.union(part.geometry.boundingBox.clone().applyMatrix4(part.matrix));
    }
    const shell = new THREE.BoxGeometry(...box.getSize(size).toArray()), frame = new THREE.LineSegments(new THREE.EdgesGeometry(shell), line);
    shell.dispose();
    frame.position.copy(box.getCenter(new THREE.Vector3()));
    piece.add(...ghosts, frame);
    return { real, ghosts, frame, box: box.clone() };
  });

  // Sparks where the welding line crosses the block, and the repair unit's stream to it
  const points = (n, vertex, fragment) => {
    const g = new THREE.BufferGeometry(), seeds = new Float32Array(n * 3);
    for (let i = 0; i < seeds.length; i++) seeds[i] = (Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1;
    g.setAttribute('position', new THREE.BufferAttribute(seeds.map(Math.abs), 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { time, low: { value: new THREE.Vector3() }, high: { value: new THREE.Vector3() }, scale: { value: 900 } },
      vertexShader: 'uniform float time, scale; uniform vec3 low, high; varying float glow;' + vertex,
      fragmentShader: 'varying float glow;' + fragment,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false; p.visible = false; p.renderOrder = 4;
    rig.add(p);
    return p;
  };
  const sparks = points(90, `
    void main(){
      float life = fract(position.x + time * (.9 + position.y)), a = position.z * 6.283, turn = floor(position.x + time * (.9 + position.y));
      float side = fract(position.y * 7.3 + turn * .37), edge = fract(position.x * 5.1 + turn * .61);
      // Along the outline of the block, at the welding line
      vec2 at = side < .5 ? vec2(edge, step(.25, side)) : vec2(step(.75, side), edge);
      vec3 p = vec3(mix(low.xy, high.xy, at), high.z);
      p += vec3(cos(a), sin(a), 0.) * life * (.5 + 1.3 * position.y);
      p.z += 1.1 * life - 3.2 * life * life;
      glow = 1. - life;
      vec4 eye = modelViewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * eye;
      gl_PointSize = clamp(scale * (.09 + .42 * step(.94, position.z) * glow + .07 * glow) / -eye.z, 2., 34.);
    }`, `
    void main(){
      float d = length(gl_PointCoord - .5) * 2.;
      gl_FragColor = vec4(mix(vec3(1., .5, .15), vec3(.85, .95, 1.), glow * glow), glow * (1. - smoothstep(.2, 1., d)));
    }`);
  const stream = points(64, `
    void main(){
      float along = fract(position.x + time * .32);
      vec3 p = mix(low, high, along);
      p.y += 1.9 * sin(along * 3.1416); // bows out past the piston
      p += (position.yzx - .5) * .55 * sin(along * 3.1416);
      glow = smoothstep(0., .12, along) * smoothstep(1., .85, along);
      vec4 eye = modelViewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * eye;
      gl_PointSize = clamp(scale * .2 / -eye.z, 2.2, 12.);
    }`, `
    void main(){ gl_FragColor = vec4(.30, .74, 1., .95 * glow * (1. - smoothstep(.3, 1., length(gl_PointCoord - .5) * 2.))); }`);

  stream.material.blending = THREE.NormalBlending; // it has to show against the pale tower
  const own = [whole, rest, line];
  return {
    // since: seconds since timer 9; lift: where the carriage is; before: 0..1 while the hologram fades in; cut: the cross-section
    step(since, lift, before, t, cut, inspecting) {
      const shown = before > 0;
      time.value = t % 1000;
      strength.value = before;
      line.opacity = .42 * before;
      const at = (since - START) / EACH, now = at >= 0 && at < blocks.length ? Math.floor(at) : -1;
      const cuts = cut ? [cut] : null;
      whole.clippingPlanes = line.clippingPlanes = cuts;
      rest.clippingPlanes = cut ? [cut, up] : [up];
      let busy = false;
      blocks.forEach(({ real, ghosts, frame, box }, i) => {
        pieces[i].visible = shown;
        pieces[i].position.z = lift;
        if (!shown) return;
        const built = at >= i + 1, chosen = real.some((m) => m.renderOrder === 0);
        if (i === now) {
          const level = THREE.MathUtils.lerp(box.max.z, box.min.z, THREE.MathUtils.smoothstep(at - i, .06, .94)) + lift;
          down.constant = -level; up.constant = level;
          busy = chosen;
          sparks.material.uniforms.low.value.set(box.min.x, box.min.y, level);
          sparks.material.uniforms.high.value.set(box.max.x, box.max.y, level);
          stream.material.uniforms.low.value.copy(UNIT);
          stream.material.uniforms.high.value.set((box.min.x + box.max.x) / 2, box.max.y, level);
        }
        real.forEach((mesh, k) => {
          const selected = mesh.renderOrder === 0;
          ghosts[k].visible = selected && !built;
          ghosts[k].material = i === now ? rest : whole;
          mesh.visible = !selected || built || i === now;
          if (!selected) return;
          const solid = solidOf(mesh);
          if (i !== now) { mesh.material = solid; return; }
          const part = halfOf(solid);
          part.clippingPlanes = cut ? [cut, down] : [down];
          mesh.material = part;
        });
        frame.visible = chosen && !built;
      });
      sparks.visible = busy;
      stream.visible = busy && !inspecting;
    },
    dispose() { for (const m of [...own, ...half.values()]) m.dispose(); },
  };
}
