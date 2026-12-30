// What every car shares: model files, the soft shadow under the body, and turning a car's state into moving parts.
import * as T from 'three';
import { wheelLocal } from '../drive/index.js';

const files = {};
export const model = name => files[name] ||= Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')])
  // ?v=2: until Dec 26, 2026 browsers kept models for a day, and showed the old C5 after it was replaced. Now they ask first (vercel.json).
  .then(([g, m]) => new g.GLTFLoader().setMeshoptDecoder(m.MeshoptDecoder).loadAsync(new URL('../../models/' + name, import.meta.url).href + '?v=2')).then(g => g.scene).catch(e => { delete files[name]; throw e; });

let haloMap = null;
export const halo = () => haloMap ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.2, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
export function underShadow(length) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(32, 64, 4, 32, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(.55, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 128);
  const m = new T.Mesh(new T.PlaneGeometry(2.5, length + .8), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, color: 0x0c1016, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.y = m.userData.ground = .03; m.renderOrder = 1; return m;
}

// Parts that differ only in colour and shine become one draw: colour, roughness and metalness travel with the corners instead of the
// material. Glass, lamps, pictures and clear-coated paint stay as they are. `same` keeps parts apart that must stay apart.
// Returns [new mesh, first part it was made from] for each. `skins` is shared by the whole car.
// userData.parts = [name, first corner, corners] of everything inside, so custom.js can find the paint and the rims again.
export function gather(into, skins, same = () => '') {
  const sets = new Map(), made = []; for (const o of into.children) { const m = o.material; if (!o.isMesh || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.transparent || m.map || m.roughnessMap || m.metalnessMap || m.emissive.r + m.emissive.g + m.emissive.b > 0) continue;
    const own = m.onBeforeCompile !== T.Material.prototype.onBeforeCompile ? m.onBeforeCompile : null, look = m.side + (own ? own.toString() : ''), k = [look, o.castShadow, o.receiveShadow, same(o)].join(); (sets.get(k) || sets.set(k, { own, look, side: m.side, list: [] }).get(k)).list.push(o); }
  for (const { own, look, side, list } of sets.values()) {
    if (!skins.has(look)) { const s = new T.MeshStandardMaterial({ vertexColors: true, side }), f = (sh, r) => { own?.call(s, sh, r); sh.vertexShader = 'attribute vec2 aSkin; varying vec2 vSkin;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin=aSkin;'); sh.fragmentShader = 'varying vec2 vSkin;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughness=vSkin.x,metalness=vSkin.y;\n#include <roughnessmap_fragment>'); }; f.toString = () => 'skin' + (own ? own.toString() : ''); s.onBeforeCompile = f; skins.set(look, s); }
    const n = list.reduce((s, o) => s + o.geometry.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), skin = new Float32Array(n * 2), idx = [], parts = []; let at = 0;
    for (const o of list) { parts.push([o.name, at, o.geometry.attributes.position.count]); o.updateMatrix(); const g = o.geometry.applyMatrix4(o.matrix), c = g.attributes.position.count, m = o.material; pos.set(g.attributes.position.array, at * 3); nor.set(g.attributes.normal.array, at * 3); for (let i = 0; i < c; i++) { m.color.toArray(col, (at + i) * 3); skin[(at + i) * 2] = m.roughness; skin[(at + i) * 2 + 1] = m.metalness; } const I = g.index?.array; for (let i = 0; i < (I ? I.length : c); i++) idx.push((I ? I[i] : i) + at); at += c; into.remove(o); g.dispose(); }
    const g = new T.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aSkin', skin, 2]]) g.setAttribute(k, new T.BufferAttribute(a, s)); g.setIndex(n > 65535 ? new T.BufferAttribute(new Uint32Array(idx), 1) : new T.BufferAttribute(new Uint16Array(idx), 1));
    const mesh = new T.Mesh(g, skins.get(look)); mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow; mesh.name = 'skin'; mesh.userData.parts = parts; into.add(mesh); made.push([mesh, list[0]]);
  }
  return made;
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
  const L = look.lamps, glow = (p, x, color, size) => { const s = new T.Sprite(new T.SpriteMaterial({ map: halo(), color, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); s.position.set(p.x * x, p.y, p.z + Math.sign(p.z) * .05); s.scale.setScalar(size); s.userData.stock = color; look.group.add(s); return s; };
  const tails = [1, -1].map(x => glow(L.tailAt, x, 0xff2010, .9)), heads = [1, -1].map(x => glow(L.headAt, x, 0xfff0d8, .8)); let brake = 0; L.glows = { tail: tails, head: heads };
  function lights(car, { brakes = 0, night = false }) {
    brake += ((brakes > .04 ? 1 : 0) - brake) * .45; for (const m of L.tail) m.emissiveIntensity = (night ? 1.1 : .55) + brake * 2.6; for (const m of L.reverse) m.emissiveIntensity = car.gear < 0 ? 2.4 : 0; for (const m of L.head) m.emissiveIntensity = night ? 3 : 1.3;
    for (const s of tails) { s.material.opacity = brake * .85 + (night ? .3 : .06); } for (const s of heads) s.material.opacity = night ? .8 : .25;
  }
  // Houston's cars are lower in the physics already (spec.drop), so the picture must not lower them again. An engine swap also moves the middle of the car a little.
  let shown = null, lift = 0; const baseZ = look.group.position.z, eyeZ = eye.z;
  const follow = spec => { const z = wheelLocal(spec, 0).z - rest[0].z; lift = spec.houston ? spec.drop || 0 : 0; shown = spec; look.group.position.z = baseZ + z; eye.z = eyeZ + z; };
  return { ...look, holder, eye, settle,
    pose(pos, quat, car, dt, info = {}) {
      holder.position.copy(pos); holder.quaternion.copy(quat); if (shown !== car.spec) follow(car.spec); look.group.position.y = base - drop + lift; eye.y = eyeY - drop + lift;
      car.wheels.forEach((w, i) => { const v = look.wheels[i]; v.rotation.x = w.spin; if (i < 2) v.rotation.y = w.steer; const travel = w.y - rest[0].y - lift; v.position.y = at[i].y + drop + (drop > 0 ? Math.min(travel, .05 - drop * .7) : travel); /* a low car's wheels stay out of its fenders */ const h = look.hubs?.[i]; if (h) { h.rotation.y = v.rotation.y; h.position.y = v.position.y; } });
      look.steeringWheel.rotation.z = -car.steerAngle * 4; look.gauges(dt, car, info); lights(car, info);
    } };
}
