import * as THREE from 'three';

// Keep one set of pointer handlers and orbit controls across detail swaps.
// Store the pilot index, since rebuilding a scene replaces all its meshes.
export function fighterCamera({ camera, controls, request, reduced, reset, takeControl }) {
  const canvas = controls.domElement, eye = controls.object;
  const homeMin = controls.minDistance, homeMax = controls.maxDistance;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const p = new THREE.Vector3(), dir = new THREE.Vector3(), inv = new THREE.Quaternion();
  const frame = new THREE.Quaternion(), start = camera.clone(), last = camera.clone();
  const mainHull = new THREE.Box3(new THREE.Vector3(-31,-25,-57), new THREE.Vector3(31,25,54));
  const local = new THREE.Ray(), hit = new THREE.Vector3();
  let hero, model, pilots, pose, selected = -1, press, transition, range = 150;

  function bind(ship, hull, fighters, fighterPose) {
    hero = ship;
    model = hull;
    pilots = fighters;
    pose = fighterPose;
    press = null;
  }

  // The canvas can have a view offset for the system rail and top tools.
  // Use the live projection and the airframe only, excluding the wake and flares.
  function pick(e) {
    if (!pilots || !controls.enabled) return -1;
    const rect = canvas.getBoundingClientRect();
    ndc.set(2*(e.clientX-rect.left)/rect.width-1, 1-2*(e.clientY-rect.top)/rect.height);
    ray.setFromCamera(ndc,camera);
    ray.far = Infinity;
    let best = -1, nearest = Infinity;
    const pad = e.pointerType === 'touch' ? 16 : 7;
    for (const [i,craft] of pilots.entries()) {
      if (!craft.visible || craft.userData.wreckAge >= 0 || craft.scale.x < .98) continue;
      p.copy(craft.position).project(camera);
      if (p.z < -1 || p.z > 1) continue;
      const pixels = Math.hypot((ndc.x-p.x)*rect.width, (ndc.y-p.y)*rect.height)/2;
      const d = camera.position.distanceTo(craft.position);
      if (pixels > pad && ray.ray.distanceSqToPoint(craft.position) > 18*18) continue;
      const mesh = ray.intersectObject(craft.children[0],true).find(hit =>
        !craft.userData.lost?.[hit.object.geometry.attributes._block.getX(hit.face.a)]);
      // A few pixels of leeway on distant fighters, especially for touch.
      const depth = mesh?.distance ?? (pixels <= pad ? d : Infinity);
      if (depth < nearest) { best = i; nearest = depth; }
    }
    if (best < 0 || best === selected) return -1;
    // Do not select a target on the far side of the main ship. Only do the
    // detailed hull test for an actual press in its projected bounds.
    ray.far = nearest;
    local.copy(ray.ray).applyMatrix4(new THREE.Matrix4().copy(hero.matrixWorld).invert());
    if (local.intersectBox(mainHull,hit) && hit.distanceTo(local.origin) < nearest) {
      const solids = [];
      model.traverseVisible(o => { if (o.isMesh && !o.material.transparent) solids.push(o); });
      if (ray.intersectObjects(solids,false).length) return -1;
    }
    return best;
  }

  function blend() {
    start.copy(last,false);
    transition = reduced.matches ? null : { at: performance.now(), range };
    request();
  }
  function follow(index) {
    if (!pilots[index].visible || pilots[index].userData.wreckAge >= 0 || !controls.enabled) return;
    blend();
    selected = index;
    controls.minDistance = 19;
    controls.maxDistance = 240;
    eye.position.set(18,16,44).multiplyScalar(Math.max(1,1.14/camera.aspect));
    controls.update();
  }
  function leave(immediate = false) {
    press = null;
    if (immediate) transition = null;
    if (selected < 0) return;
    if (!immediate) blend();
    selected = -1;
    controls.minDistance = homeMin;
    controls.maxDistance = homeMax;
  }
  function drag() {
    if (!press) return;
    press = null;
    takeControl();
  }
  // Test the frame the user actually pressed. The fighter can have moved
  // a full ship length before pointerup, even on a short tap.
  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) { drag(); return; }
    const index = pick(e);
    if (index >= 0) press = { index, id:e.pointerId, x:e.clientX, y:e.clientY };
  }, true);
  function moved(e) {
    return e.pointerId !== press.id || Math.hypot(e.clientX-press.x,e.clientY-press.y) > 6;
  }
  canvas.addEventListener('pointermove', e => { if (press && moved(e)) drag(); });
  canvas.addEventListener('pointercancel', () => { press = null; });
  canvas.addEventListener('pointerup', e => {
    if (!press) return;
    const index = press.index, tap = !moved(e);
    press = null;
    if (tap) follow(index);
  });

  // A path knot can change the nose angle sharply. Average nearby attitudes
  // in the same quaternion hemisphere. This gives the same bank on a seek.
  function heading(t,craft) {
    const centre = craft.quaternion;
    frame.set(0,0,0,0);
    for (let j=-5; j<=5; j++) {
      const at = THREE.MathUtils.clamp(t+j*.08,.026,selected===0 ? 19.974 : 21);
      const q = pose(selected,at).q;
      const w = (6-Math.abs(j))*(q.dot(centre)<0?-1:1);
      frame.x+=q.x*w; frame.y+=q.y*w; frame.z+=q.z*w; frame.w+=q.w*w;
    }
    return frame.normalize();
  }

  function update(time,away,normalView) {
    if (selected >= 0 && (!pilots[selected].visible || pilots[selected].userData.wreckAge >= 1.85 || away > 0)) reset();
    const f = !transition || reduced.matches ? 1 : THREE.MathUtils.smoothstep(performance.now()-transition.at,0,790);
    if (f===1) transition = null;
    else request(); // Paused playback still needs a complete handoff.
    if (selected < 0) {
      normalView();
      range = camera.position.distanceTo(hero.position);
      if (transition) {
        const r = transition.range;
        start.getWorldDirection(p).multiplyScalar(r).add(start.position);
        camera.getWorldDirection(dir).multiplyScalar(range).add(camera.position);
        camera.quaternion.slerp(start.quaternion,1-f);
        range = THREE.MathUtils.lerp(r,range,f);
        camera.position.set(0,0,range).applyQuaternion(camera.quaternion).add(p.lerp(dir,f));
      }
    } else {
      const craft = pilots[selected];
      // Coast alongside the scattered hull before handing the view back to Major.
      const age = craft.userData.wreckAge ?? -1;
      heading(age>=0 ? time-age : time>27 ? 0 : time,craft);
      camera.quaternion.copy(frame).multiply(eye.quaternion);
      range = eye.position.length() + 72 * THREE.MathUtils.smoothstep(age,0,1.85);
      if (transition) {
        // Orbit the moving target from the original sightline. Ease out
        // its initial screen offset first so the pilot never leaves frame.
        if (!transition.arc) {
          const up = p.set(0,1,0).applyQuaternion(start.quaternion);
          const aimed = new THREE.Quaternion().setFromRotationMatrix(
            new THREE.Matrix4().lookAt(start.position,craft.position,up));
          transition.arc = camera.quaternion.clone().invert().multiply(aimed);
          transition.offset = aimed.invert().multiply(start.quaternion);
          transition.range = start.position.distanceTo(craft.position);
        }
        camera.quaternion.multiply(inv.identity().slerp(transition.arc,1-f));
        range = transition.range*Math.pow(range/transition.range,f);
      }
      dir.set(0,0,1).applyQuaternion(camera.quaternion);
      // Shorten the boom only while the user's orbit would hide the fighter
      // behind Major. Their requested distance returns after the close pass.
      inv.copy(hero.quaternion).invert();
      local.origin.subVectors(craft.position,hero.position).applyQuaternion(inv);
      local.direction.copy(dir).applyQuaternion(inv);
      if (local.intersectBox(mainHull,hit)) {
        range = Math.min(range,Math.max(17,hit.distanceTo(local.origin)-3));
      }
      camera.position.copy(craft.position).addScaledVector(dir,range);
      if (transition) camera.quaternion.multiply(inv.identity().slerp(transition.offset,1-THREE.MathUtils.smoothstep(f,0,.4)));
      camera.up.set(0,1,0).applyQuaternion(frame);
    }
    // The viewer chooses nearby blocks before the renderer updates matrices.
    if (selected >= 0 || transition) camera.updateMatrixWorld();
    last.copy(camera,false);
  }
  return {
    bind, update, leave,
    get index() { return selected; },
    get distance() { return eye.position.length(); },
    get pending() { return !!press; }
  };
}
