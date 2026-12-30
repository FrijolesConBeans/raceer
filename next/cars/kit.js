// What every car shares: model files, the soft shadow under the body, and turning a car's state into moving parts.
import * as T from 'three';
import { wheelLocal } from '../drive/index.js';
import { finish, kindOf, KIND } from './finish.js';
import { PACKED } from './packed.js';

const files = {}, MODELS = new URL('../../models/', import.meta.url).href;
// What players get is models/web/, made by tools/pack-models.mjs: the same models, zipped, with smaller pictures. Its name carries a print of its contents, so a browser can
// keep it for good and still gets a changed one at once. A browser that can't unzip gets the plain file.
async function fetched(name) {
  if (PACKED[name] && globalThis.DecompressionStream) try {
    const r = await fetch(`${MODELS}web/${name}.gz?${PACKED[name]}`); if (r.ok) { const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2); return h[0] === 0x1f && h[1] === 0x8b ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; } // some servers unzip it on the way
  } catch (e) { console.warn('the plain model instead', name, e); }
  const r = await fetch(MODELS + name + '?v=2'); if (!r.ok) throw new Error(name + ' ' + r.status); return r.arrayBuffer();
}
export const model = name => files[name] ||= Promise.all([fetched(name), import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')])
  .then(([b, g, m]) => new g.GLTFLoader().setMeshoptDecoder(m.MeshoptDecoder).parseAsync(b, MODELS)).then(g => g.scene).catch(e => { delete files[name]; throw e; });

let haloMap = null;
export const halo = () => haloMap ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.2, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
export function underShadow(length) {
  // Dark under the body, and darkest where each tyre meets the road.
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'), blob = (u, v, r, sx, sy, a) => { x.save(); x.translate(u, v); x.scale(sx, sy); const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(.55, `rgba(0,0,0,${a * .72})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(-r, -r, r * 2, r * 2); x.restore(); };
  blob(64, 128, 60, .98, 2.02, .72); blob(64, 128, 46, .95, 2.35, .45); for (const u of [-1, 1]) for (const v of [-1, 1]) blob(64 + u * 42, 128 + v * 73, 20, .72, 1.35, .72);
  const m = new T.Mesh(new T.PlaneGeometry(2.5, length + .8), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, color: 0x0c1016, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.y = m.userData.ground = .03; m.renderOrder = 1; return m;
}

// Parts that differ only in colour and shine become one draw: colour, roughness and metalness travel with the corners instead of the
// material. Glass, lamps, pictures and clear-coated paint stay as they are. `same` keeps parts apart that must stay apart.
// Returns [new mesh, first part it was made from] for each. `skins` is shared by the whole car.
// aSkin = roughness, metalness, what it is made of (finish.js), radius of the wheel it belongs to or 0.
// userData.parts = [name, first corner, corners] of everything inside, so custom.js can find the paint and the rims again.
export function gather(into, skins, same = () => '') {
  const sets = new Map(), made = []; for (const o of into.children) { const m = o.material; if (!o.isMesh || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.transparent || m.map || m.roughnessMap || m.metalnessMap || m.emissive.r + m.emissive.g + m.emissive.b > 0) continue;
    const own = m.onBeforeCompile !== T.Material.prototype.onBeforeCompile ? m.onBeforeCompile : null, look = m.side + (own ? own.toString() : ''), k = [look, o.castShadow, o.receiveShadow, same(o)].join(); (sets.get(k) || sets.set(k, { own, look, side: m.side, list: [] }).get(k)).list.push(o); }
  for (const { own, look: plain, side, list } of sets.values()) {
    const coat = list[0].receiveShadow && list.some(o => kindOf(o.name) === KIND.paint), look = plain + (coat ? 'coat' : ''); // our own cars carry their paint in here: it gets a clear coat, the rest of the skin doesn't (finish.js)
    if (!skins.has(look)) { const s = coat ? new T.MeshPhysicalMaterial({ vertexColors: true, side, clearcoat: 1, clearcoatRoughness: .035 }) : new T.MeshStandardMaterial({ vertexColors: true, side }), f = (sh, r) => { own?.call(s, sh, r); sh.vertexShader = 'attribute vec4 aSkin; varying vec4 vSkin;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin=aSkin;'); sh.fragmentShader = 'varying vec4 vSkin;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughness=vSkin.x,metalness=vSkin.y;\n#include <roughnessmap_fragment>'); }; f.toString = () => 'skin' + (own ? own.toString() : ''); s.onBeforeCompile = f; skins.set(look, s); }
    const n = list.reduce((s, o) => s + o.geometry.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), skin = new Float32Array(n * 4), idx = [], parts = []; let at = 0, round = 0;
    for (const o of list) { parts.push([o.name, at, o.geometry.attributes.position.count]); o.updateMatrix(); const g = o.geometry.applyMatrix4(o.matrix), c = g.attributes.position.count, m = o.material; pos.set(g.attributes.position.array, at * 3); nor.set(g.attributes.normal.array, at * 3); const what = kindOf(o.name), P = g.attributes.position; let y = 0, z = 0, r = 0; for (let i = 0; i < c; i++) { y += P.getY(i) / c; z += P.getZ(i) / c; r = Math.max(r, Math.hypot(P.getY(i), P.getZ(i))); } if (Math.hypot(y, z) > .06 || r > .6) r = 0; else round = Math.max(round, r); // sits round a hub: part of a wheel
      for (let i = 0; i < c; i++) { m.color.toArray(col, (at + i) * 3); skin.set([m.roughness, m.metalness, what, r ? 1 : 0], (at + i) * 4); } const I = g.index?.array; for (let i = 0; i < (I ? I.length : c); i++) idx.push((I ? I[i] : i) + at); at += c; into.remove(o); g.dispose(); }
    for (let i = 3; i < skin.length; i += 4) skin[i] *= round;
    const g = new T.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aSkin', skin, 4]]) g.setAttribute(k, new T.BufferAttribute(a, s)); g.setIndex(n > 65535 ? new T.BufferAttribute(new Uint32Array(idx), 1) : new T.BufferAttribute(new Uint16Array(idx), 1));
    const mesh = new T.Mesh(g, skins.get(look)); mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow; mesh.name = 'skin'; mesh.userData.parts = parts; into.add(mesh); made.push([mesh, list[0]]);
  }
  return made;
}

// The shadow of a car doesn't need every corner of it. While the shadow is drawn a big mesh lends out a coarser list of triangles: all corners
// in the same 5 cm count as one. Same corners, no second model, and a third off what a car costs. If the shop has cut the mesh, its own list is used.
function leanShadow(o) {
  const full = o.geometry.index, p = o.geometry.attributes.position; if (!o.castShadow || !full || full.count < 9000) return; const names = new Map(), to = new Uint32Array(p.count), out = [];
  for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 20) * 4000000 + Math.round(p.getY(i) * 20) * 2000 + Math.round(p.getZ(i) * 20); if (!names.has(k)) names.set(k, i); to[i] = names.get(k); }
  for (let i = 0; i < full.count; i += 3) { const a = to[full.getX(i)], b = to[full.getX(i + 1)], c = to[full.getX(i + 2)]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  const lean = new T.BufferAttribute(p.count > 65535 ? new Uint32Array(out) : new Uint16Array(out), 1); let was = null;
  o.onBeforeShadow = (r, m, c, s, g) => { was = null; if (g.index === full) { was = g; g.index = lean; } }; o.onAfterShadow = () => { if (was) was.index = full; };
}

// A cockpit comes as hundreds of nodes. Everything that never moves becomes one mesh per material. moving: nodes that turn, they and what hangs on them stay.
export function weld(root, moving) {
  root.updateMatrixWorld(true); const into = root.matrixWorld.clone().invert(), sets = new Map(), v = new T.Vector3(), M = new T.Matrix4(), N = new T.Matrix3();
  const spot = new T.Box3(), mid = new T.Vector3(); // front, low down and behind the seat stay apart, so what the driver can't see isn't drawn
  const walk = o => { if (moving.has(o)) return; if (o.isMesh && !o.material.map && !Array.isArray(o.material) && (o.geometry.index || o.geometry.attributes.position).count < 2400) { spot.setFromObject(o).getCenter(mid).applyMatrix4(into); const k = o.material.uuid + (mid.z < -.05 ? 'b' : mid.y < .74 ? 'l' + Math.round(mid.x) : mid.x < -.18 ? 'r' : 'f'); (sets.get(k) || sets.set(k, []).get(k)).push(o); } for (const c of o.children) walk(c); }; walk(root);
  for (const list of sets.values()) { if (list.length < 2) continue; const m = list[0].material; const n = list.reduce((s, o) => s + o.geometry.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), idx = []; let at = 0;
    for (const o of list) { const g = o.geometry, P = g.attributes.position, Q = g.attributes.normal; M.multiplyMatrices(into, o.matrixWorld); N.getNormalMatrix(M); const back = M.determinant() < 0; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(pos, (at + i) * 3); v.fromBufferAttribute(Q, i).applyMatrix3(N); v.multiplyScalar(1 / (v.length() || 1)).toArray(nor, (at + i) * 3); }
      const c = g.index ? g.index.count : P.count, I = i => (g.index ? g.index.getX(i) : i) + at; for (let i = 0; i < c; i += 3) idx.push(I(i), I(i + (back ? 2 : 1)), I(i + (back ? 1 : 2))); at += P.count; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setIndex(idx); for (const o of list) { if (o.children.length) o.geometry = new T.BufferGeometry(); else o.removeFromParent(); } const mesh = new T.Mesh(g, m); mesh.name = m.name; root.add(mesh); }
}

// Put a look { group, wheels, steeringWheel, eye, gauges, setInside } on a car spec. The look's origin is the ground under
// the wheels, the physics' origin is the middle of the body.
export function mount(look, spec) {
  const holder = new T.Group(), rest = [0, 1, 2, 3].map(i => wheelLocal(spec, i)), at = look.wheels.map(w => w.position.clone());
  look.group.position.set(0, rest[0].y - at[0].y, (rest[0].z + rest[2].z - at[0].z - at[2].z) / 2); holder.add(look.group);
  // userData.drop: how much lower than from the factory the body sits (cars/custom-details.js). The wheels, the shadow and the underglow stay on the road.
  const base = look.group.position.y, eye = look.eye.clone().add(look.group.position), eyeY = eye.y; let drop = 0;
  const settle = () => { drop = look.group.userData.drop || 0; look.group.position.y = base - drop; eye.y = eyeY - drop; for (const o of look.group.children) if ('ground' in o.userData) o.position.y = o.userData.ground + drop; at.forEach((p, i) => { look.wheels[i].position.y = p.y + drop; if (look.hubs?.[i]) look.hubs[i].position.y = p.y + drop; }); };
  // Lamps: the lenses light up, and a soft glow sits in front of each so they read from a distance.
  let lite = true; look.group.traverse(o => { if (o.isMesh && o.receiveShadow) lite = false; }); if (!lite) { finish(look.group, look); look.group.traverse(o => { if (o.isMesh) leanShadow(o); }); } // rivals and traffic stay plain: nobody sees them that close
  const L = look.lamps, glow = (p, x, color, size) => { const s = new T.Sprite(new T.SpriteMaterial({ map: halo(), color, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); s.position.set(p.x * x, p.y, p.z + Math.sign(p.z) * .05); s.scale.setScalar(size); s.userData.stock = color; look.group.add(s); return s; };
  const tails = [1, -1].map(x => glow(L.tailAt, x, 0xff2010, .9)), heads = [1, -1].map(x => glow(L.headAt, x, 0xfff0d8, .8)); let brake = 0; L.glows = { tail: tails, head: heads };
  function lights(car, { brakes = 0, night = false }) {
    brake += ((brakes > .04 ? 1 : 0) - brake) * .45; for (const m of L.tail) m.emissiveIntensity = (night ? 1.1 : .55) + brake * 2.6; for (const m of L.reverse) m.emissiveIntensity = car.gear < 0 ? 2.4 : 0; for (const m of L.head) m.emissiveIntensity = night ? 3 : 1.3;
    for (const s of tails) { s.material.opacity = brake * .85 + (night ? .3 : .06); } for (const s of heads) s.material.opacity = night ? .8 : .25;
  }
  // Houston's cars are lower in the physics already (spec.drop), so the picture must not lower them again. An engine swap also moves the middle of the car a little.
  let shown = null, lift = 0; const baseZ = look.group.position.z, eyeZ = eye.z;
  const follow = spec => { const z = wheelLocal(spec, 0).z - rest[0].z; lift = spec.houston ? spec.drop || 0 : 0; shown = spec; look.group.position.z = baseZ + z; eye.z = eyeZ + z; };
  return { ...look, holder, eye, settle, cabin: () => look.cabin().then(c => { finish(c); return c; }),
    setInside(on) { look.setInside(on); for (const w of [...look.wheels, ...(look.hubs || [])]) w.visible = !on; }, // nobody sees the wheels from the seat
    pose(pos, quat, car, dt, info = {}) {
      holder.position.copy(pos); holder.quaternion.copy(quat); if (shown !== car.spec) follow(car.spec); look.group.position.y = base - drop + lift; eye.y = eyeY - drop + lift;
      car.wheels.forEach((w, i) => { const v = look.wheels[i]; v.rotation.x = w.spin; if (i < 2) v.rotation.y = w.steer; const travel = w.y - rest[0].y - lift; v.position.y = at[i].y + drop + (drop > 0 ? Math.min(travel, .05 - drop * .7) : travel); /* a low car's wheels stay out of its fenders */ const h = look.hubs?.[i]; if (h) { h.rotation.y = v.rotation.y; h.position.y = v.position.y; } });
      look.steeringWheel.rotation.z = info.wheel ?? -car.steerAngle * 4; /* wheel: where VR hands have turned it */ look.gauges(dt, car, info); lights(car, info);
    } };
}
