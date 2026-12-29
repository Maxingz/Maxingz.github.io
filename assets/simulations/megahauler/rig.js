import * as THREE from 'three';
import { rotorAngle } from './excavate.js?v=8f8547e460b8';
import { steps, pitch } from './timeline.js?v=9438df831cab';

import { createWelding } from './weld.js?v=24b0b33c2255';
import { home } from './timeline.js?v=9438df831cab';

const [on, approach, feed] = steps;
const extent = feed.to;
const clamp = THREE.MathUtils.clamp;
const makeGroup = (parent, name) => {
  const g = new THREE.Group();
  g.name = name;
  parent.add(g);
  return g;
};

export function assemble(model) {
  model.updateMatrixWorld(true);
  const rig = new THREE.Group();
  const frame = makeGroup(rig, 'frame');
  const section = new THREE.Plane(), front = new THREE.Plane();
  const hullMaterials = [], cut = [section];
  const frontShell = makeGroup(frame, 'cutaway shell');
  const carriage = makeGroup(rig, 'carriage');
  const shaft = makeGroup(rig, 'retained shaft');
  const rotor = makeGroup(shaft, 'rotor');
  rotor.position.copy(model.getObjectByName('cutter').position);
  const tubes = [1,2,3].map(i => makeGroup(rig,'tube ' + i));
  const tips = [], segment = new Map(), bank = new Map();
  // The GLB is regrouped by motion. Keep the original system for each
  // primitive so the same animated pieces can be inspected at any time.
  const parts = new Map();
  function register(mesh, system) {
    if (mesh.isMesh) parts.set(mesh, {system, solid:mesh.material});
  }
  const muted = new THREE.MeshBasicMaterial({
    color:0x7fb6e6, transparent:true, opacity:.045, depthWrite:false,
    side:THREE.DoubleSide, forceSinglePass:true
  });
  const link = new THREE.MeshBasicMaterial({
    color:0xffb066, transparent:true, opacity:.26, depthWrite:false
  });
  const planes = [];
  let previous, previousPlane, dirty = false;
  function inspect(selection) {
    const shown = selection?.shown;
    const plane = selection && selection.axis !== 'off' ? selection.plane : null;
    muted.opacity = selection?.room ? .014 : .045;
    if (!dirty && shown === previous && plane === previousPlane) return;
    dirty = false;
    previous = shown;
    previousPlane = plane;
    planes[0] = plane;
    link.clippingPlanes = muted.clippingPlanes = plane ? planes : null;
    for (const [mesh, part] of parts) {
      const selected = !shown?.nodes || shown.nodes.includes(part.system);
      part.solid.clippingPlanes = plane ? planes : null;
      mesh.renderOrder = selected ? 0 : 1;
      mesh.material = selected ? part.solid : shown.links?.includes(part.system) ? link : muted;
    }
  }
  function dispose() {
    for (const [mesh, part] of parts) mesh.material = part.solid;
    for (const m of [muted, link]) m.dispose();
    welding.dispose();
  }
  const materials = new Map();
  function tint(part, key) {
    const uid = key + part.material.uuid;
    if (!materials.has(uid)) {
      const mat = part.material.clone();
      materials.set(uid, mat);
      if (key.startsWith('timer')) mat.emissive.setHex(0xff8c26);
    }
    part.material = materials.get(uid);
  }
  // Material primitives in the GLB share instance transforms. Split only the
  // animated systems and reuse the original geometries and textures.
  for (const group of model.children.slice()) {
    if (!['controls','spine','fabrication','docking','piston','cutter','motor','merges'].includes(group.name)) {
      group.traverse(o=>{ if(o.name.includes('__far')) o.visible=false; });
      if (group.name === 'hull') {
        const ghost = group.clone();
        for (const layer of [group,ghost]) layer.traverse(o=>{
          if (!o.isMesh) return;
          o.material = o.material.clone();
          if (layer===group) hullMaterials.push(o.material);
          else o.material.clippingPlanes = [front];
          if (layer===ghost) {
            o.material.transparent = true;
            o.material.depthWrite = false;
            o.material.opacity = .14;
            o.material.side = THREE.FrontSide;
          }
        });
        frontShell.add(ghost);
      }
      group.traverse(mesh => register(mesh,group.name));
      (group.name==='cargo' ? rig : frame).add(group);
      continue;
    }
    for (const asset of group.children) {
      if (asset.name.includes('__far')) continue;
      const name = asset.name.slice(group.name.length+1);
      asset.traverse(mesh => {
        if (!mesh.isInstancedMesh) return;
        const matrix = new THREE.Matrix4();
        for (let i=0; i<mesh.count; i++) {
          mesh.getMatrixAt(i,matrix);
          matrix.premultiply(mesh.matrixWorld);
          const part = new THREE.Mesh(mesh.geometry,mesh.material);
          matrix.decompose(part.position,part.quaternion,part.scale);
          const {y,z} = part.position;
          let parent = frame;
          if (group.name === 'cutter') {
            parent = rotor;
            part.position.sub(rotor.position);
            if (name === 'DrillHead') tips.push({part,base:part.quaternion.clone()});
          } else if (group.name === 'motor') {
            parent = shaft;
          } else if (name.startsWith('PistonSubpart')) {
            parent = tubes[Number(name.at(-1))-1];
          } else if (name === 'LargePistonBase') {
            parent = rig;
          } else if (name === 'LargeProjector' || name === 'LargePistonTop' ||
                     (name === 'LargeShipMergeBlock' && z > 1)) {
            parent = carriage;
            if (name === 'LargeShipMergeBlock') tint(part,'merge');
          } else if (name === 'Connector' && y < 9) {
            parent = rig;
            tint(part,'socket');
          } else if (name === 'TimerBlockLarge') {
            const n = 9 + Math.round((z-27.5)/2.5);
            tint(part,'timer'+n);
            if (!bank.has(n)) bank.set(n,[]);
            bank.get(n).push(part);
          } else if (name === 'LargeShipMergeBlock' || name === 'Connector' ||
                     (name === 'LargeBlockConveyor' && y > 9)) {
            parent = shaft;
            // The first complete pitch contains seven blocks. The eighth
            // grid cell in the projector is occupied by the cutoff itself.
            if (z > -6) {
              const key = name + i;
              if (!segment.has(key)) segment.set(key,makeGroup(rig,key));
              const projected = part.clone();
              register(projected,group.name);
              segment.get(key).add(projected);
            }
          }
          if(name==='ConveyorTubeDuct' || (name==='LargeBlockConveyor' && y<9)) parent=rig;
          register(part,group.name);
          parent.add(part);
        }
      });
    }
  }
  if (segment.size !== 7 || !tips.length || bank.size !== 6 || tubes.some(g=>!g.children.length))
    throw Error('Unexpected AutoMiner layout. Check the group names and instance transforms.');
  const pieces = [...segment.values()].sort((a,b) => b.children[0].position.z-a.children[0].position.z);
  const welding = createWelding(rig, pieces, mesh => parts.get(mesh).solid);
  // Keep the finished lengths in a single instanced draw per primitive.
  // Copy j at +j pitches inside the descending shaft reaches zero at handoff.
  let capacity = 0, repeats = [];
  function retain(count) {
    if (count > capacity) {
      capacity = Math.max(8,capacity * 2,count);
      for (const mesh of repeats) { parts.delete(mesh); shaft.remove(mesh); mesh.dispose(); }
      repeats = [];
      dirty = true;
      const matrix = new THREE.Matrix4();
      for (const piece of pieces) for (const part of piece.children) {
        if (!parts.has(part)) continue; // the hologram
        part.updateMatrix();
        const {system, solid} = parts.get(part);
        const copies = new THREE.InstancedMesh(part.geometry,solid,capacity);
        register(copies,system);
        for (let i=0;i<capacity;i++) {
          matrix.copy(part.matrix);
          matrix.elements[14] += pitch*(i+1);
          copies.setMatrixAt(i,matrix);
        }
        copies.computeBoundingSphere();
        shaft.add(copies);
        repeats.push(copies);
      }
    }
    for (const mesh of repeats) { mesh.count = count; mesh.visible = count > 0; }
  }
  const axis = new THREE.Vector3(0,0,1), spin = new THREE.Quaternion();
  function pose(t, s, view, camera, inspection = null, reveal = view === 'rig' ? 0 : 1) {
    retain(s.lap);
    inspect(inspection);
    rig.visible = !inspection?.inside;
    // The ground has its own cut. Keep the complete outer shell in Whole rig.
    // Peel back only the near wall on the way to the drive. Its far
    // supports keep the carriage visually attached to the rig.
    frontShell.visible = !inspection && reveal > 0;
    if (!inspection) for (const material of hullMaterials) material.clippingPlanes = frontShell.visible ? cut : null;
    if (frontShell.visible) {
      const n=section.normal.set(12.5-camera.position.x,12.5-camera.position.y,0).normalize();
      section.constant = THREE.MathUtils.lerp(28,2.8,reveal) - 12.5*(n.x+n.y);
      front.copy(section).negate();
    }
    carriage.position.z = extent - s.piston;
    // Preserve the exported overlaps of all three stages at full extension.
    tubes.forEach((tube,i) => tube.position.z = extent - Math.max(s.piston,(2-i)*10/3));
    shaft.position.z = -s.depth;
    rotor.rotation.z = rotorAngle(t);
    spin.setFromAxisAngle(axis, -t * 1.75);
    for (const {part,base} of tips) part.quaternion.copy(base).multiply(spin);
    // The last timer issued the current command. The next one is counting down.
    for (const [n,list] of bank) for (const part of list)
      parts.get(part).solid.emissiveIntensity = n === s.last.timer ? .85 : 0;
    for (const [key,m] of materials) {
      if (key.startsWith('merge')) m.emissive.setHex(s.merge ? 0x11714d : 0x391402);
      if (key.startsWith('socket')) m.emissive.setHex(s.locked ? 0x11714d : 0x391402);
    }
    // The hologram appears once the retracted carriage leaves its place free
    welding.step(s.local-on.at, carriage.position.z, clamp((s.local-home)/1.2,0,1), t, planes[0] ?? null, !!inspection);
  }
  return {rig,pose,dispose,bank};
}
