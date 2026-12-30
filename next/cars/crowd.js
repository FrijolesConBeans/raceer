// Many cars at once: rivals, police, a friend. What they share, and what they can do without when they are far away.
import * as T from 'three';
import { halo } from './kit.js';
import { coarse } from './traffic.js';

// Another car just like this one, from the same shapes. Its materials are its own: every car brakes and gets dirty by itself. From a look that has not been mounted yet.
export function twin(look) {
  const to = new Map(), own = new Map(), copy = o => { const c = o.clone(false); to.set(o, c); for (const k of o.children) c.add(copy(k)); return c; }, group = copy(look.group);
  const mine = m => { if (!own.has(m)) { const c = m.clone(); if (m.onBeforeCompile !== T.Material.prototype.onBeforeCompile) c.onBeforeCompile = m.onBeforeCompile; own.set(m, c); } return own.get(m); }, lamps = { ...look.lamps };
  for (const k of ['tail', 'head', 'reverse']) lamps[k] = (look.lamps[k] || []).map(mine); group.traverse(o => { if (o.material) o.material = mine(o.material); });
  return { ...look, group, wheels: look.wheels.map(w => to.get(w)), hubs: look.hubs?.map(h => to.get(h)), steeringWheel: to.get(look.steeringWheel) || new T.Group(), lamps };
}

// Far away body, wheels and brakes are one simpler shape that does not spin. Past FAR metres nobody can tell.
const MID = 18, FAR = 45, BACK = 38;
export function simpleFar(view) {
  const list = []; view.holder.updateMatrixWorld(true); const into = view.group.matrixWorld.clone().invert(), M = new T.Matrix4(), N = new T.Matrix3(), v = new T.Vector3();
  view.group.traverse(o => { if (o.isMesh && o.name === 'skin' && !o.material.transparent) list.push(o); }); if (list.length < 3) return;
  const n = list.reduce((s, o) => s + o.geometry.attributes.position.count, 0), out = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), color: new Float32Array(n * 3), aSkin: new Float32Array(n * 4) }, idx = []; let at = 0;
  for (const o of list) { const g = o.geometry, P = g.attributes.position, Q = g.attributes.normal; M.multiplyMatrices(into, o.matrixWorld); N.getNormalMatrix(M); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(out.position, (at + i) * 3); v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize().toArray(out.normal, (at + i) * 3); } out.color.set(g.attributes.color.array.subarray(0, P.count * 3), at * 3); out.aSkin.set(g.attributes.aSkin.array.subarray(0, P.count * 4), at * 4); for (const i of g.index.array) idx.push(i + at); at += P.count; }
  const g = new T.BufferGeometry(); for (const [k, a] of Object.entries(out)) g.setAttribute(k, new T.BufferAttribute(a, k === 'aSkin' ? 4 : 3)); g.setIndex(idx); const shape = coarse(g, .09); g.dispose();
  return shape && { shape, list };
}
export function lod(view, made = simpleFar(view)) { // made: the far shape of a car just like it, to share
  if (!made) return view; const list = []; view.group.traverse(o => { if (o.isMesh && o.name === 'skin' && !o.material.transparent) list.push(o); }); const mesh = new T.Mesh(made.shape, (list.find(o => o.material.side === T.DoubleSide) || list[0]).material); mesh.visible = false; mesh.name = 'far'; view.group.add(mesh); view.farShape = made; let far = false, mid = false; const finer = list.filter(o => o.geometry.index?.count > 18000).map(o => [o, o.geometry, (made.mid ??= new Map()).get(o.geometry) || made.mid.set(o.geometry, coarse(o.geometry, .035)).get(o.geometry)]); // our own cars have twice the corners of the others
  view.detail = eye => { const p = view.holder.position, d = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z), want = far ? d > BACK : d > FAR, less = mid ? d > MID - 3 : d > MID; if (less !== mid) { mid = less; for (const [o, near, small] of finer) o.geometry = mid ? small : near; } if (want === far) return; far = want; mesh.visible = far; for (const o of list) o.visible = !far; };
  return view;
}

// The soft glow round every lamp of every car: one draw for all of them. The sprites stay where they are and keep their colour and strength; only the painting is done here.
export function createGlows(scene, most = 96) {
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(T.DynamicDrawUsage), tint = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute('at', at); g.setAttribute('tint', tint);
  const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { map: { value: halo() } }, vertexShader: 'attribute vec4 at,tint; varying vec2 u; varying vec4 c; void main(){ u=position.xy+.5; c=tint; vec4 p=viewMatrix*vec4(at.xyz,1.); p.xy+=position.xy*at.w; gl_Position=projectionMatrix*p; }',
    fragmentShader: 'uniform sampler2D map; varying vec2 u; varying vec4 c; void main(){ gl_FragColor=c*texture2D(map,u);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })), v = new T.Vector3(); m.frustumCulled = false; m.name = 'glows'; scene.add(m); let n = 0;
  return { mesh: m, begin() { n = 0; },
    add(view) { const list = view.glowList ??= (() => { const l = []; view.holder.traverse(o => { if (o.isSprite && o.material.map === halo()) { o.layers.mask = 0; l.push(o); } }); return l; })(); view.holder.updateMatrixWorld();
      for (const s of list) { if (!s.visible || n >= most || s.material.opacity < .004) continue; const e = s.matrixWorld.elements, c = s.material.color; at.setXYZW(n, e[12], e[13], e[14], s.scale.x); tint.setXYZW(n, c.r, c.g, c.b, s.material.opacity); n++; } },
    end() { g.instanceCount = n; m.visible = n > 0; at.needsUpdate = tint.needsUpdate = true; } };
}
