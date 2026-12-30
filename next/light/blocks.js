// A city that never moves, drawn as few times as possible. All walls of one material are one draw, but only the blocks that can be seen are in it: each block is a
// stretch of the same buffers, picked every frame, nearest first, so what stands in front is painted first and hides the rest before it costs anything.
import * as T from 'three';

const frustum = new T.Frustum(), M = new T.Matrix4(), order = (a, b) => a.d - b.d;
// cells: [{ P, C, V, I, reach key... }] positions, colours, uvs and triangles of each block. boxes: see hidden.js
export function createBlocks(scene, material, cells, renderOrder = 0) {
  const points = cells.reduce((s, c) => s + c.P.length / 3, 0), corners = cells.reduce((s, c) => s + c.I.length, 0), mesh = new T.BatchedMesh(cells.length, points, corners, material);
  let to = 0; for (const c of cells) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(c.P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c.C, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(c.V, 2)); g.setIndex(c.I); g.computeBoundingSphere();
    mesh.addInstance(mesh.addGeometry(g)); Object.assign(c, { x: g.boundingSphere.center.x, y: g.boundingSphere.center.y, z: g.boundingSphere.center.z, r: g.boundingSphere.radius, from: to, n: c.I.length, near: true, d: 0 }); to += c.n; c.P = c.C = c.V = c.I = null;
  }
  const size = mesh.geometry.index.array.BYTES_PER_ELEMENT, starts = mesh._multiDrawStarts, counts = mesh._multiDrawCounts, now = [];
  const all = () => { cells.forEach((c, i) => { starts[i] = c.from * size; counts[i] = c.n; }); mesh._multiDrawCount = cells.length; };
  mesh._indirectTexture.needsUpdate = true; // which block is which: all of them stand where they are, so nothing to look up, but the graphics card wants the table
  all(); mesh.onBeforeRender = mesh.onBeforeShadow = () => {}; mesh.frustumCulled = false; mesh.perObjectFrustumCulled = mesh.sortObjects = false; mesh.renderOrder = renderOrder; mesh.matrixAutoUpdate = false; scene.add(mesh);
  return { mesh, cells, all, // all: everything, for pictures taken from somewhere else
    pick(eye, hidden) { // after lookThrough() below
      now.length = 0; for (const c of cells) { if (!c.near || !inView(c.x, c.y, c.z, c.r) || hidden.gone(c)) continue; c.d = Math.hypot(c.x - eye.x, c.z - eye.z) - c.r; now.push(c); }
      now.sort(order); for (let i = 0; i < now.length; i++) { starts[i] = now[i].from * size; counts[i] = now[i].n; } mesh._multiDrawCount = now.length; mesh.visible = now.length > 0; } };
}
export function inView(x, y, z, r) { for (const { normal: n, constant } of frustum.planes) if (n.x * x + n.y * y + n.z * z + constant < -r) return false; return true; }
export function lookThrough(camera) { camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
