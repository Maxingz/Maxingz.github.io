import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// The optional second index list shares every attribute with the close-up.
// Only use it while the largest projected error in the batch is subpixel.
// Never modify the model used by cuts, picking, deck copies or system labels.
const indices = new WeakMap(), batches = new WeakMap();
const local = new THREE.Matrix4(), view = new THREE.Matrix4();
const extent = new THREE.Vector3();

// High keeps its original GLB. Save the index width before seam repairs
// duplicate any corners or widen the close-up indices.
export function attachDistance(model, data) {
  if (!data) return;
  model.traverse(node => {
    const parts = data[node.name];
    if (!parts || !Object.hasOwn(data, node.name)) return;
    for (const [i, d] of Object.entries(parts)) {
      const m = node.isMesh ? node : node.children[i];
      if (!m?.isInstancedMesh || d.count >= m.geometry.index.count) continue;
      const g = m.geometry;
      g.userData.distant = { ...d, width:g.index.array.BYTES_PER_ELEMENT };
    }
  });
}

function secondary(g) {
  if (indices.has(g)) return indices.get(g);
  const { data, count, width } = g.userData.distant;
  const Type = width ? (width === 2 ? Uint16Array : Uint32Array) : g.index.array.constructor;
  const index = new Type(count);
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  MeshoptDecoder.decodeGltfBuffer(new Uint8Array(index.buffer), count, index.BYTES_PER_ELEMENT, bytes, 'TRIANGLES');
  const coarse = new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(index, 1));
  for (const [name, a] of Object.entries(g.attributes)) coarse.setAttribute(name, a);
  coarse.boundingBox = g.boundingBox;
  coarse.boundingSphere = g.boundingSphere;
  indices.set(g, coarse);
  g.addEventListener('dispose', () => coarse.dispose());
  return coarse;
}

// On High, record every original position before the existing near/far
// selection starts moving instances between batches.
export function collect(model) {
  const list = [];
  model.traverse(m => {
    const g = m.geometry;
    if (!m.isInstancedMesh || !g.userData.distant || !m.count) return;
    if (!g.boundingBox) g.computeBoundingBox();
    if (!g.boundingSphere) g.computeBoundingSphere();
    g.boundingBox.getSize(extent);
    const error = Math.max(extent.x, extent.y, extent.z) * Math.max(.017, g.userData.distant.error);
    const spots = [];
    for (let i=0; i<m.count; i++) {
      m.getMatrixAt(i, local);
      const scale = local.getMaxScaleOnAxis();
      spots.push({ center:g.boundingSphere.center.clone().applyMatrix4(local),
        radius:g.boundingSphere.radius * scale, error:error * scale });
    }
    list.push({ m, g, coarse:secondary(g), spots, far:false });
  });
  batches.set(model, list);
  return list;
}

export function distancePass(model, camera, height) {
  const list = batches.get(model) || collect(model);
  if (!list.length) return null;
  const pixels = height * camera.projectionMatrix.elements[5] * .5;
  for (const b of list) {
    const { m, spots } = b;
    m.updateWorldMatrix(true, false);
    view.multiplyMatrices(camera.matrixWorldInverse, m.matrixWorld);
    const e = view.elements, scale = view.getMaxScaleOnAxis();
    const limit = pixels / (b.far ? .8 : .66);
    b.far = true;
    for (const {center:p, radius, error} of spots) {
      const depth = -(e[2]*p.x + e[6]*p.y + e[10]*p.z + e[14]);
      if (depth <= scale * (radius + limit * error)) { b.far = false; break; }
    }
    if (b.far) m.geometry = b.coarse;
  }
  return () => { for (const b of list) b.m.geometry = b.g; };
}
