// Grass (or stones) under your nose: a carpet of tufts that travels with the car. The world is cut into squares; the ones near the car are
// planted, one or two a frame, always the same way for the same square, and the ones left behind are planted again in front. One draw.
import * as T from 'three';

// where(x, z, dice) -> null, or [y, height, colour, width]. It is asked `per` times for every square of `cell` metres, out to `reach`.
export function createTurf(K, geometry, material, where, { cell = 8, per = 20, reach = 40, low = 0 } = {}) {
  let side = 0, mesh = null, slots = [], todo = [], live = null, cx = 1e9, cz = 1e9, own = null, off = false; const dummy = new T.Object3D(), tone = new T.Color(), none = new T.Matrix4().makeScale(0, 0, 0), view = { value: new T.Vector2(reach * .62, reach * .94) };
  const m = material.clone(), before = material.onBeforeCompile, key = material.customProgramCacheKey?.() || ''; m.onBeforeCompile = (sh, r) => { before.call(m, sh, r); sh.uniforms.uTurf = view; sh.vertexShader = 'uniform vec2 uTurf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\ntransformed*=1.-smoothstep(uTurf.x,uTurf.y,distance(instanceMatrix[3].xz,cameraPosition.xz));\n#endif'); }; m.customProgramCacheKey = () => key + '-turf'; // it grows out of the ground instead of popping up
  function build(R) {
    drop(); if (!R) return; side = Math.ceil(R * 2 / cell) + 1; const n = side * side * per; mesh = new T.InstancedMesh(geometry, m, n); mesh.frustumCulled = false; mesh.name = 'turf'; mesh.renderOrder = 1; mesh.receiveShadow = false; mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, none); slots = Array.from({ length: side * side }, () => ''); live = new Uint16Array(side * side); mesh.visible = false; view.value.set(R * .60, R * .95); cx = 1e9; K.scene.add(mesh);
  }
  function drop() { if (mesh) { mesh.removeFromParent(); mesh.dispose(); } mesh = null; todo = []; }
  const wrap = (a, n) => ((a % n) + n) % n;
  function plant([i, j]) {
    const slot = wrap(j, side) * side + wrap(i, side), name = i + ',' + j; if (slots[slot] === name) return; slots[slot] = name; let s = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0 || 1; const dice = () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    live[slot] = 0; for (let k = 0; k < per; k++) { const at = slot * per + k, x = (i + dice()) * cell, z = (j + dice()) * cell, g = where(x, z, dice); if (!g) { mesh.setMatrixAt(at, none); continue; } dummy.position.set(x, g[0], z); dummy.rotation.set(0, dice() * 6.283, 0); dummy.scale.set(g[3] ?? g[1] * 1.6, g[1], g[3] ?? g[1] * 1.6); dummy.updateMatrix(); mesh.setMatrixAt(at, dummy.matrix); mesh.setColorAt(at, tone.set(g[2])); live[slot]++; }
    mesh.instanceMatrix.addUpdateRange(slot * per * 16, per * 16); mesh.instanceColor.addUpdateRange(slot * per * 3, per * 3); mesh.visible = live.some(n => n); mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  }
  build(reach);
  return { get mesh() { return mesh; },
    setQuality(q) { const R = q.level === 'low' ? low : q.level === 'high' ? reach * 1.35 : reach; if (R !== own) { own = R; build(R); } },
    update(dt, p) {
      if (!mesh) return; const i = Math.floor(p.x / cell), j = Math.floor(p.z / cell);
      if (i !== cx || j !== cz) { const jump = Math.abs(i - cx) + Math.abs(j - cz) > 4; cx = i; cz = j; const h = side >> 1; todo = []; for (let a = -h; a <= side - 1 - h; a++) for (let b = -h; b <= side - 1 - h; b++) if (slots[wrap(j + b, side) * side + wrap(i + a, side)] !== `${i + a},${j + b}`) todo.push([i + a, j + b, a * a + b * b]); todo.sort((a, b) => a[2] - b[2]); if (jump) { for (const t of todo) plant(t); todo = []; } }
      for (let n = 0; n < 3 && todo.length; n++) plant(todo.shift());
    },
    dispose() { drop(); m.dispose(); } };
}
