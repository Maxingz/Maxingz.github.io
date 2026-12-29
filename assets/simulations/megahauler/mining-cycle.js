import * as THREE from 'three';
import { createEarth, horizon } from './earth.js?v=73e392d05825';
import { assemble } from './rig.js?v=65a1d3f8ef8d';
import { state, home } from './timeline.js?v=9438df831cab';
import { rotorAngle } from './excavate.js?v=8f8547e460b8';

// Centre, direction and framing in the exported Z-up coordinates.
const presets = {
  rig:   [[12.5,12.5,18],    [.89,1,.06],   74,78],
  drive: [[13,10,5.2],       [1,1,.2],     45,42],
  head:  [[12.5,12.5,-26.8], [.62,1,2.12], 35,31]
};

function follow(s) {
  if (s.phase === 'hold' || (s.phase === 'feed' && s.local > 42)) return 'head';
  if (s.local >= 3 && ['home','build','approach','contact','feed'].includes(s.phase)) return 'drive';
  return 'rig';
}

// The saved drill boxes in auto-closeups.json are measured at t=0.
// Move their centres about the exported bearing as the arm sweeps past.
const drillCentres = new Map([
  ['Forward drills', [10.075,11.925]],
  ['Side drills', [2.65,10.1]]
]);
function inspectionAngle(system, room, time) {
  return system === 'cutting' && drillCentres.has(room) ? rotorAngle(time) : 0;
}
function inspectionOffset(system, room, time) {
  const delta = new THREE.Vector3();
  if (system === 'cutting') {
    delta.z = -state(time).depth;
    const centre = drillCentres.get(room);
    if (centre) {
      const x = centre[0] - 12.5, y = centre[1] - 12.5;
      const a = rotorAngle(time), c = Math.cos(a), s = Math.sin(a);
      delta.x = x*c - y*s - x;
      delta.y = x*s + y*c - y;
    }
  } else if (system === 'feed' && room) {
    const s = state(time);
    if (room === 'Projector') delta.z = 9.8 - s.piston;
    if (room === 'Piston') delta.z = (9.8 - s.piston) / 2;
    // The newest segment: it moves on to the next one while that one's hologram appears.
    if (room === 'Extension segment') delta.z = (9.8 - s.piston) * THREE.MathUtils.smoothstep(s.local, home, home + 1.2);
  }
  return delta;
}

// The integrated viewer and the standalone replay use the same camera.
export function createMiningCamera({camera, controls, request, reduced}) {
  camera.near = .2;
  controls.rotateSpeed = .84;
  controls.enablePan = false;
  controls.minDistance = 10;

  let shot = null, distance = 0, pending = null, glide = null, recenter = false;
  let lastZ = 0, lastFov, reveal = 0;
  function reset() { recenter = true; pending = glide = null; }
  function grab() { glide = null; }
  function save() {
    if (!shot) return pending;
    const offset = camera.position.clone().sub(controls.target).divideScalar(distance);
    return { shot, offset: offset.toArray(), aim: controls.target.toArray(), lastZ, reveal, fov: camera.fov };
  }
  function restore(snapshot) { shot = null; pending = snapshot; }

  // Interpolate azimuth over the short arc. The eye stays outside the
  // machinery, even when the operator chooses a shot from the opposite side.
  const startDir = new THREE.Spherical(), endDir = new THREE.Spherical();
  const aim = new THREE.Vector3(), arm = new THREE.Vector3();
  function bearing(s, v) { return s.setFromCartesianCoords(v.x,v.z,v.y); }
  function frame(s, view, width) {
    const [target, dir, span, height] = presets[view];
    const aspect = camera.view?.enabled ? width / camera.view.height : camera.aspect;
    const mobile = width < 660, whole = view === 'rig', head = view === 'head';
    // Only the head descends. The frame stays planted at the same scale
    // when an extension is added, however deep the excavation gets.
    const z = target[2] + (mobile && whole ? .045 * height : 0) - (head ? s.depth : 0);
    const fit = Math.max(span / aspect, height * (mobile ? (whole ? 1.20 : 1.21) : 1));
    const fov = head ? THREE.MathUtils.radToDeg(2 * Math.atan(fit / 47)) : 32;
    const radius = head ? 23.5 : fit / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
    const change = shot !== view || recenter;
    if (!change && !glide && z === lastZ && distance === radius && lastFov === fov) return;
    const now = performance.now();
    aim.set(target[0],target[1],z);
    if (change && shot && !reduced.matches) {
      bearing(startDir,arm.subVectors(camera.position,controls.target));
      bearing(endDir,arm.fromArray(dir));
      const turn = endDir.theta - startDir.theta;
      glide = { start:now, focus:controls.target.clone(), fov:camera.fov, reveal,
        passage: head !== (shot === 'head'),
        turn:Math.atan2(Math.sin(turn),Math.cos(turn)), duration:head || shot === 'head' ? 2000 : 1300 };
    }
    if (glide) {
      const tick = reduced.matches ? 1 : (now-glide.start)/glide.duration;
      const inward = head ? tick : 1-tick;
      const through = THREE.MathUtils.smootherstep(inward,0,.74);
      const k = glide.passage ? (head ? through : 1-through) : THREE.MathUtils.smootherstep(tick,0,1);
      reveal = THREE.MathUtils.lerp(glide.reveal,whole ? 0 : 1,k);
      camera.fov = THREE.MathUtils.lerp(glide.fov,fov,k);
      controls.target.lerpVectors(glide.focus,aim,k);
      // First line up over the mouth of the shaft. The vertical leg then
      // carries the camera to the actual depth, even several cycles later.
      if (glide.passage) {
        const top = head ? glide.focus.z : z, bottom = head ? z : glide.focus.z;
        controls.target.z = THREE.MathUtils.lerp(top,-11,through) +
          (bottom+11)*THREE.MathUtils.smootherstep(inward,.51,1);
      }
      const r = startDir.radius * (radius/startDir.radius)**k;
      arm.setFromSphericalCoords(r,THREE.MathUtils.lerp(startDir.phi,endDir.phi,k),startDir.theta + glide.turn*k);
      camera.position.set(arm.x,arm.z,arm.y).add(controls.target);
      if (tick >= 1) glide = null;
      else request();
    } else if (pending?.shot === view) {
      controls.target.fromArray(pending.aim);
      controls.target.z += z - pending.lastZ;
      camera.fov = pending.fov;
      reveal = pending.reveal;
      camera.position.fromArray(pending.offset).multiplyScalar(radius).add(controls.target);
    } else if (change) {
      reveal = whole ? 0 : 1;
      controls.target.copy(aim);
      camera.fov = fov;
      camera.position.fromArray(dir).setLength(radius).add(aim);
    } else {
      camera.position.sub(controls.target).multiplyScalar(radius/distance);
      controls.target.z += z - lastZ;
      camera.position.add(controls.target);
      if (lastFov !== fov) camera.fov = fov;
    }
    // In the pit, looking steeply down must not put the camera inside the drill shaft
    controls.minPolarAngle = head && !glide ? Math.asin(Math.min(.95, 5.5/camera.position.distanceTo(controls.target))) : 0;
    controls.maxDistance = head && !glide ? 125 : Math.max(520, radius * 2);
    camera.far = horizon + controls.maxDistance;
    camera.updateProjectionMatrix();
    distance = radius;
    lastZ = z;
    lastFov = fov;
    shot = view;
    recenter = false;
    pending = null;
    controls.update();
  }

  return {
    reset, grab, save, restore,
    get current() { return shot ?? pending?.shot ?? 'rig'; },
    get reveal() { return reveal; },
    get passage() { return !!glide?.passage; },
    frame(s, mode, width) {
      frame(s, mode === 'follow' ? follow(s) : mode, width);
      return shot;
    }
  };
}

export function createCycle({ scene, camera, controls, model, frameCamera, renderer, request, reduced, light = false }) {
  const { rig, pose, dispose, bank } = assemble(model);
  const sun = new THREE.DirectionalLight(0xffd4a0, 2.65);
  {
    // A tight map around the fixed superstructure keeps the moving sun
    // shadow sharp without attempting to cover the entire shaft.
    sun.castShadow=true;
    sun.target.position.set(12.5,12.5,16);
    scene.add(sun.target);
    sun.shadow.mapSize.setScalar(light?768:1024);
    Object.assign(sun.shadow.camera,{left:-34,right:34,bottom:-34,top:34,near:3,far:154});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias=.059;
    sun.shadow.bias=-.00023;
    rig.traverse(o=>{
      if(o.isMesh && !o.material.transparent) o.receiveShadow=o.castShadow=true;
    });
  }
  const earth = createEarth(scene, light, renderer, sun, rig);
  scene.environmentIntensity = .57;
  scene.add(rig, sun);
  const shots = createMiningCamera({ camera, controls, request, reduced });

  function update(time, mode, width, inspection = null, solarTime = 0, away = 0) {
    const s = state(time);
    let eye = inspection?.camera, shot = shots.current;
    if (!inspection) {
      shot = shots.frame(s, mode, width);
      eye = frameCamera?.(camera) ?? camera;
    }
    const view = inspection ? (inspection.system === 'cutting' ? 'head' : 'rig') : shot;
    pose(time, s, view, eye, inspection, shots.reveal);
    earth(eye, view, time, s, inspection, solarTime, inspection?.target.z ?? controls.target.z, shots, away);
    sun.position.multiplyScalar(78).add(sun.target.position);
    return shot;
  }
  const { reset, grab, save, restore } = shots;
  return { update, reset, grab, save, restore, bank, shadows:true, inspectionOffset, inspectionAngle, dispose };
}
