// Joins all the little parts of a thing that share a material into one, so the screen draws a gun in three steps instead of thirty.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export function flatten(o: THREE.Object3D) {
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>(), out = new THREE.Group(), base = new THREE.Matrix4(); o.updateMatrixWorld(true); base.copy(o.matrixWorld).invert();
  let shadow = false;
  const walk = (n: THREE.Object3D) => {
    if (!n.visible) return; const m = n as THREE.Mesh;
    if (m.isMesh) {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(base, m.matrixWorld)); const mat = m.material as THREE.Material, l = by.get(mat) ?? []; l.push(g); by.set(mat, l); shadow ||= m.castShadow;
    }
    n.children.forEach(walk);
  };
  walk(o);
  for (const [mat, list] of by) { const m = new THREE.Mesh(mergeGeometries(list)!, mat); m.castShadow = m.receiveShadow = shadow; out.add(m); }
  return out;
}
