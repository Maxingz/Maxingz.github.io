import * as THREE from 'three';

// The parts, room bounds and cut planes are in blueprint coordinates.
// Move the eye between that frame and the live ship, never the landscape.
export function viewLink(miner) {
  const inverse = new THREE.Matrix4(), rotation = new THREE.Quaternion();
  const unitZ = new THREE.Vector3(0,0,1), focus = new THREE.Vector3(), from = new THREE.Vector3();
  const start = new THREE.Quaternion(), roll = new THREE.Quaternion();
  const origin = new THREE.Vector3(), offset = new THREE.Vector3();
  const pose = new THREE.PerspectiveCamera();
  let model, distance, startFov, returning = false, twist = 0;
  function bind(object) { model = miner ? null : object; }
  function axes() {
    if (model) {
      model.updateWorldMatrix(true, false);
      inverse.copy(model.matrixWorld).invert();
      model.getWorldQuaternion(rotation);
    }
  }
  function capture(camera) {
    axes();
    pose.copy(camera, false);
    pose.position.applyMatrix4(inverse);
    pose.quaternion.premultiply(rotation.invert());
  }
  function inspect(camera, controls, center) {
    returning = false;
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion);
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    controls.minDistance = .1;
    controls.maxDistance = 100000;
    camera.getWorldDirection(controls.target);
    const r = Math.max(1, offset.subVectors(miner ? inspectionTarget : center, camera.position).dot(controls.target));
    controls.target.multiplyScalar(r).add(camera.position);
    controls.update();
    // Remove any camera bank gradually, while labels stay in screen space.
    roll.copy(camera.quaternion).invert().multiply(pose.quaternion);
    twist = 2 * Math.atan2(roll.z, roll.w);
    twist = Math.atan2(Math.sin(twist),Math.cos(twist));
  }
  function level(camera, t) {
    if (t < 1) camera.rotateZ(twist * (1-t));
  }
  function resume(camera, target) {
    returning = true;
    startFov = camera.fov;
    origin.copy(target);
    start.copy(camera.quaternion);
    distance = camera.position.distanceTo(target);
  }
  // Follow the inspection camera in world coordinates. Its projection must
  // match the DOM labels and the high-detail deck pass exactly.
  function place(camera, inspection, progress, heightAt) {
    axes();
    if (inspection) {
      const eye = inspection.camera;
      camera.copy(eye, false);
      camera.position.applyMatrix4(model.matrixWorld);
      camera.quaternion.premultiply(rotation);
      camera.near = .2;
      camera.far = 15000;
      camera.updateProjectionMatrix();
    } else if (returning && progress < 1) {
      // Interpolate the focus and distance separately to orbit around the
      // hull instead of passing straight through it on a long camera turn.
      if (model) {
        from.copy(origin).applyMatrix4(model.matrixWorld);
        model.parent.getWorldPosition(focus);
      } else {
        from.copy(origin);
        focus.copy(inspectionTarget);
        camera.fov = THREE.MathUtils.lerp(startFov,camera.fov,progress);
        camera.updateProjectionMatrix();
      }
      camera.getWorldDirection(offset);
      const r = Math.max(1, focus.sub(camera.position).dot(offset));
      focus.copy(camera.position).addScaledVector(offset,r).lerp(from,1-progress);
      roll.copy(start).premultiply(rotation);
      camera.quaternion.slerp(roll,1-progress);
      camera.position.copy(unitZ).applyQuaternion(camera.quaternion)
        .multiplyScalar(THREE.MathUtils.lerp(distance,r,progress)).add(focus);
    } else returning = false;
    if (heightAt && (inspection || returning)) {
      const p = camera.position;
      const ground = heightAt(p.x,p.z);
      const floor = Math.max(5, ground + 29 * THREE.MathUtils.smoothstep(ground,0,2.6));
      if (p.y < floor) {
        p.y = floor;
        if (inspection) {
          inspection.camera.position.copy(p).applyMatrix4(inverse);
          inspection.camera.lookAt(inspection.target);
          inspection.camera.updateMatrixWorld();
          camera.quaternion.copy(inspection.camera.quaternion).premultiply(rotation);
        } else camera.lookAt(focus);
      }
    }
    camera.updateMatrixWorld();
  }
  const inspectionTarget = new THREE.Vector3();
  return { bind, capture, inspect, level, resume, place, inspectionTarget, cancel() { returning = false; } };
}

