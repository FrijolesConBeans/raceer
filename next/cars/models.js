// Gus's own cars, from the lighter copies next/tools/lite-models.mjs makes of models/*.glb. Each file has hundreds of small parts; here they are merged by material, so a car takes a few dozen
// draws, and the materials get names the game understands: paint, glass, and lamps that work.
import * as T from 'three';
import { gather, model, underShadow } from './kit.js';
import { lampsInside, Z_LAMPS } from './cabin-lamps.js';

const CARS = { // hubs = wheel centres FL, FR, RL, RR in the model, r = wheel radius, eye = driver's eye
  gt: { length: 4.3, r: .377, hubs: [[.818, .377, 1.153], [-.818, .377, 1.153], [.853, .377, -1.333], [-.853, .377, -1.333]], cabin: 'z', eye: [.382, 1.17, -.26] },
  gtwide: { length: 4.38, r: .325, hubs: [[.815, .325, 1.16], [-.815, .325, 1.16], [.84, .325, -1.3405], [-.84, .325, -1.3405]], cabin: 'z', eye: [.36, 1.04, -.43], hideInside: /^(Glass|Lamps)/, trim: true, cut: [[-.74, .2, -1.3], [.74, .955, .70]] }, // the 350Z of free roam (Dec 26, 2026): Gus's widebody, cut into parts by next/tools/z-widebody.py. main.js picks it there; Rally keeps gt
  c5: { length: 4.57, r: .33, hubs: [[.835, .33, 1.29], [-.835, .33, 1.29], [.895, .33, -1.378], [-.895, .33, -1.378]], cabin: 'c5', eye: [.349, .982, -.587], hideInside: /^(Glass|Lamps)/, trim: true, cut: [[-.74, .2, -1.25], [.74, .87, .62]] }, // Gus's widebody (Dec 26, 2026), made with Meshy and cut into parts by next/tools/c5-widebody.py
  m4: { length: 4.73, r: .35, hubs: [[.813, .345, 1.41], [-.813, .345, 1.41], [.822, .354, -1.402], [-.822, .354, -1.402]], cabin: 'm4', eye: [.365, 1.08, -.3], hideInside: /Solar.glass|Central.screen|Instrument.binnacle|LCD|Steering.wheel|Wheel.pad|Body.Charcoal.suede/, trim: true, move: [/Instrument.binnacle|Steering.wheel|Wheel.pad/, .73], cut: [[-.8, .2, -1.2], [.8, .99, .9]] }, // its own dash since Dec 24, 2026. cut: the body is solid below the windows, so from the seat the room for the cabin is cut out of it. move: the body came with its wheel on the right
  a80: { length: 4.57, r: .35, hubs: [[.797, .345, 1.229], [-.797, .345, 1.229], [.81, .351, -1.321], [-.81, .351, -1.321]], cabin: 'a80', eye: [.355, 1.06, -.37], hideInside: /^Interior|Lamp|Windscreen/, trim: true }, // Gus's A80 (Dec 24, 2026) with its own dash. trim: from the seat you see the inside of the body, dark, instead of nothing
  charger: { length: 5.3, r: .348, hubs: [[.846, .348, 1.46], [-.846, .348, 1.46], [.797, .391, -1.51], [-.797, .391, -1.51]], cabin: 'charger', eye: [.4, 1.12, -.42], hideInside: /^(Interior|Glass)/, trim: true }, // Gus's Chargers (Dec 25, 2026): this one has the supercharger, the next one is the regular car. charger.js picks
  charger67: { length: 5.3, r: .348, hubs: [[.8, .348, 1.46], [-.8, .348, 1.46], [.788, .354, -1.51], [-.788, .354, -1.51]], cabin: 'charger', eye: [.4, 1.12, -.42], hideInside: /^(Interior|Glass)/, trim: true },
  mustang: { length: 4.65, r: .33, hubs: [[.865, .33, 1.313], [-.865, .33, 1.313], [.89, .33, -1.277], [-.89, .33, -1.277]], cabin: 'a80', eye: [.36, 1.08, -.27], hideInside: /^(Glass|Lamps)/, trim: true }, // Gus's Mustang and Jeep (Dec 26, 2026), made with Meshy, cut into parts by next/tools/meshy-cars.py
  jeep: { length: 4.85, r: .352, hubs: [[.865, .352, 1.473], [-.865, .352, 1.473], [.87, .352, -1.457], [-.87, .352, -1.457]], cabin: 'm4', eye: [.40, 1.27, -.12], hideInside: /^(Glass|Lamps)/, trim: true },
  svj: { length: 4.88, r: .353, hubs: [[.849, .343, 1.35], [-.849, .343, 1.35], [.846, .363, -1.35], [-.846, .363, -1.35]], cabin: 'svj', eye: [.398, .97, -.26], hideInside: /SVJ.\|.Cabin/ },
};
const PAINT = /Rally paint|Candy apple|Machined graphite|black lacquer|Pearl white|Midnight blue|Racing red|^Acid orange$|Quicksilver|Obsidian lacquer/, GLASS = /glass|Smoked graphite|Mirror/i, STILL = /caliper|Brake red/i;
const TAIL = /Tail light|ruby|garnet|Cherry lens|Tail ribbon|Rosso diode|LED optic|^Reflector|rear lens/i, HEAD = /Angel eyes|LED ivory|projector optics/i, CRYSTAL = /Reverse crystal/i;

// The C5's paint has a picture of its panel gaps: what is left between the smooth corners and the real surface, as square roots, in the car's own space.
function creases(m, map) {
  m.normalMap = map; m.normalMapType = T.ObjectSpaceNormalMap; map.anisotropy = 4;
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '{ vec3 e=(texture2D(normalMap,vNormalMapUv).xyz*255.-128.)/127.; normal=normalize(normal+faceDirection*(normalMatrix*(2.*e*abs(e)))); }').replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n#ifdef USE_CLEARCOAT\nclearcoatNormal=normal;\n#endif'); };
}

// The A80's dash has its name in front of the passenger and a badge on the wheel. In another car those go.
function noName(group) {
  const v = new T.Vector3(); group.updateMatrixWorld(true);
  group.traverse(o => {
    if (!o.isMesh || !/Satin aluminium|Button legends/.test(o.material.name)) return; if (/^Wheel/.test(o.name) || /^Wheel/.test(o.parent.name)) { o.visible = false; return; } const g = o.geometry.clone(), I = g.index.array, keep = [];
    for (let i = 0; i < I.length; i += 3) if (v.fromBufferAttribute(g.attributes.position, I[i]).applyMatrix4(o.matrixWorld).x > -.3) keep.push(I[i], I[i + 1], I[i + 2]);
    g.setIndex(keep); o.geometry = g;
  });
}

// Copy a mesh's triangles into plain numbers in the space of `into`. The files are quantized, so read through the accessors.
function bake(mesh, into, keepUv) {
  const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal, t = keepUv && g.attributes.uv, m = new T.Matrix4().multiplyMatrices(into, mesh.matrixWorld), nm = new T.Matrix3().getNormalMatrix(m), v = new T.Vector3();
  const pos = new Float32Array(p.count * 3), nor = new Float32Array(p.count * 3), uv = t ? new Float32Array(p.count * 2) : null, idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: p.count }, (_, i) => i);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(pos, i * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm); v.multiplyScalar(1 / (v.length() || 1)).toArray(nor, i * 3); if (uv) { uv[i * 2] = t.getX(i); uv[i * 2 + 1] = t.getY(i); } }
  if (m.determinant() < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; // mirrored parts
  return { pos, nor, uv, idx };
}
function merge(list) {
  const g = new T.BufferGeometry(); for (const [name, key, size] of [['position', 'pos', 3], ['normal', 'nor', 3], ['uv', 'uv', 2]]) { if (list.some(x => !x[key])) continue; const a = new Float32Array(list.reduce((s, x) => s + x[key].length, 0)); let o = 0; for (const x of list) { a.set(x[key], o); o += x[key].length; } g.setAttribute(name, new T.BufferAttribute(a, size)); }
  const idx = new Uint32Array(list.reduce((s, x) => s + x.idx.length, 0)); let o = 0, base = 0; for (const x of list) { for (let i = 0; i < x.idx.length; i++) idx[o + i] = x.idx[i] + base; o += x.idx.length; base += x.pos.length / 3; } g.setIndex(new T.BufferAttribute(idx, 1)); return g;
}

// The files a car is made of, to start fetching them while the place is still being built.
export function fetchAhead(id, { lite = false, body = id, dash } = {}) { const C = CARS[body], cabin = { z: 'cabin.glb', c5: 'c5-interior.glb', svj: 'svj-dash.glb' }[C.cabin] || `${dash ? 'charger-' + dash : C.cabin}-cabin.glb`; for (const f of [`${lite ? 'lite' : 'drive'}/${body}.glb`, ...(lite ? [] : [cabin])]) model(f).catch(() => {}); }
export async function build(id, { lite = false, police = false, body: shape = id, dash } = {}) { // body: another model of the same car. dash: which of its cockpits
  const C = CARS[shape], source = await model(`${lite ? 'lite' : 'drive'}/${shape}.glb`), group = new T.Group(), body = new T.Group(), size = new T.Box3(), v = new T.Vector3(), I = new T.Matrix4(); group.add(body, underShadow(C.length)); source.updateMatrixWorld(true);
  const mats = new Map(), sides = new Map(), lamps = { tail: [], head: [], reverse: [] }, hidden = [], hood = { value: false };
  function material(src, role) {
    const key = src.name + role; if (mats.has(key)) return mats.get(key); const name = src.name.replace(/\.\d+$/, ''), paint = PAINT.test(name) && !lite;
    const o = { name, color: police && PAINT.test(name) ? 0x10213a : src.color, map: src.map, roughness: src.roughness, metalness: src.metalness, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, emissive: src.emissive.clone(), transparent: src.transparent, opacity: src.opacity, side: src.side, envMapIntensity: 1 };
    if (paint) Object.assign(o, { clearcoat: 1, clearcoatRoughness: .03, metalness: Math.min(o.metalness, .55), roughness: Math.max(o.roughness, .3) });
    if (GLASS.test(name)) Object.assign(o, { roughness: Math.min(o.roughness, .08), envMapIntensity: 1.25 });
    const m = new (paint ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)(o);
    if (role === ':tail') { m.emissive.setRGB(1, .035, .02); lamps.tail.push(m); } else if (role === ':head') { m.emissive.setRGB(.95, .97, 1); lamps.head.push(m); } else if (role === ':reverse') { m.emissive.setRGB(1, .96, .88); lamps.reverse.push(m); }
    if (src.normalMap && paint) creases(m, src.normalMap);
    if (role === ':hood') m.onBeforeCompile = sh => { sh.uniforms.inside = hood; sh.vertexShader = 'varying float zBody;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nzBody=position.z;'); sh.fragmentShader = 'varying float zBody; uniform bool inside;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(inside && zBody<.82) discard;'); };
    sides.set(m, m.side); mats.set(key, m); return m;
  }
  const trim = m => { const before = m.onBeforeCompile, own = before !== T.Material.prototype.onBeforeCompile, f = (sh, r) => { if (own) before.call(m, sh, r); sh.uniforms.seated = hood; if (C.cut) { const at = v => `vec3(${v.map(x => x.toFixed(3))})`; sh.vertexShader = 'varying vec3 vSeat;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeat=position;'); sh.fragmentShader = 'varying vec3 vSeat;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif(seated && all(greaterThan(vSeat,${at(C.cut[0])})) && all(lessThan(vSeat,${at(C.cut[1])}))) discard;`); } sh.fragmentShader = 'uniform bool seated;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif(seated && !gl_FrontFacing) diffuseColor.rgb=vec3(.030,.031,.036);').replace('#include <lights_physical_fragment>', 'if(seated && !gl_FrontFacing){ roughnessFactor=.85; metalnessFactor=0.; }\n#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nif(seated && !gl_FrontFacing) material.clearcoat=0.;\n#endif'); }; f.toString = () => 'trim' + (own ? before.toString() : ''); m.onBeforeCompile = f; };
  const role = (name, z) => TAIL.test(name) ? ':tail' : HEAD.test(name) ? ':head' : CRYSTAL.test(name) ? (z > 0 ? ':head' : ':reverse') : '';

  // Wheels first: every "10 spoke" node belongs to the nearest hub. Calipers steer but don't spin.
  const wheelOf = new Map(), wheels = [], hubs = []; source.traverse(o => { if (/10[ _]spoke/i.test(o.name) && !wheelOf.has(o.parent)) { o.getWorldPosition(v); wheelOf.set(o, C.hubs.reduce((b, h, i) => Math.hypot(h[0] - v.x, h[2] - v.z) < Math.hypot(C.hubs[b][0] - v.x, C.hubs[b][2] - v.z) ? i : b, 0)); } });
  const bins = new Map(), put = (key, make, data) => { (bins.get(key) || bins.set(key, { make, list: [] }).get(key)).list.push(data); }, seat = C.hubs.map(h => new T.Matrix4().makeTranslation(-h[0], -h[1], -h[2]));
  for (let i = 0; i < 4; i++) { const w = new T.Group(), h = new T.Group(); w.rotation.order = 'YXZ'; w.position.set(...C.hubs[i]); h.position.copy(w.position); wheels.push(w); hubs.push(h); group.add(w, h); }
  source.traverse(o => {
    if (!o.isMesh) return; let at = -1; for (let p = o; p; p = p.parent) if (wheelOf.has(p)) at = wheelOf.get(p);
    size.setFromObject(o); size.getSize(v); const big = Math.max(v.x, v.y, v.z) >= .3, z = (size.min.z + size.max.z) / 2, inner = C.hideInside?.test(o.name) || C.hideInside?.test(o.parent?.name || ''), isHood = C.hood && (C.hood.test(o.name) || C.hood.test(o.parent?.name || ''));
    if (at >= 0) { const still = STILL.test(o.material.name) || /caliper/i.test(o.name); if (lite && !big && still) return; put([at, still, o.material.name].join(), () => [material(o.material, ''), still ? hubs[at] : wheels[at], big, false], bake(o, seat[at], !!(o.material.map || o.material.normalMap))); return; }
    if (lite && !big && !role(o.material.name, z)) return; const r = role(o.material.name, z) || (isHood ? ':hood' : '');
    put(['body', o.material.name, r, inner, big].join(), () => [material(o.material, r), body, big, inner], bake(o, C.move?.[0].test(o.name) ? new T.Matrix4().makeTranslation(C.move[1], 0, 0) : I, !!(o.material.map || o.material.normalMap)));
  });
  for (const { make, list } of bins.values()) { const [m, into, big, inner] = make(), mesh = new T.Mesh(merge(list), m); mesh.castShadow = big && !lite; mesh.receiveShadow = !lite; mesh.name = m.name; if (inner) hidden.push(mesh); into.add(mesh); }
  { const skins = new Map(); for (const into of [body, ...wheels, ...hubs]) for (const [mesh, from] of gather(into, skins, o => hidden.includes(o))) { sides.set(mesh.material, mesh.material.side); if (hidden.includes(from)) hidden.push(mesh); } }

  if (C.trim && !lite) { for (const m of sides.keys()) if (!m.transparent) trim(m); if (C.cabin === 'z') lampsInside(group, Z_LAMPS, { when: 'seated', only: m => sides.has(m) && !m.transparent, move: C.eye.map((x, i) => x - CARS.gt.eye[i]) }); } // the 350Z's cockpit lamps reach the pillars and the roof too

  // Where the lamps are, for their glow: the left and right middle of everything that shines at each end.
  const ends = { tail: [], head: [] }; body.traverse(o => { if (o.isMesh) for (const k of ['tail', 'head']) if (lamps[k].includes(o.material)) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) if (k === 'head' === p.getZ(i) > 0) ends[k].push([Math.abs(p.getX(i)), p.getY(i), p.getZ(i)]); } });
  const spot = list => { if (!list.length) return null; const m = [0, 1, 2].map(k => list.reduce((s, p) => s + p[k], 0) / list.length), end = list.reduce((s, p) => Math.abs(p[2]) > Math.abs(s) ? p[2] : s, 0); return new T.Vector3(m[0], m[1], end); };
  const steeringWheel = new T.Group(); let cabin = null, inside = false;
  const show = () => { if (cabin) cabin.group.visible = inside; hood.value = inside; for (const h of hidden) h.visible = !(inside && cabin); for (const [m, side] of sides) { const want = !inside ? side : C.trim && !m.transparent ? T.DoubleSide : T.FrontSide; if (m.side !== want) { m.side = want; m.needsUpdate = true; } } };
  return { id: shape, group, wheels, hubs, steeringWheel, sides, eye: new T.Vector3(...C.eye), lamps: { ...lamps, tailAt: spot(ends.tail) || new T.Vector3(.62, .75, -C.length / 2 + .1), headAt: spot(ends.head) || new T.Vector3(.62, .62, C.length / 2 - .25) },
    cabin: async () => {
      if (C.cabin === 'z') { const [s, c] = await Promise.all([model('cabin.glb'), import('./cabin-350z.js')]); cabin = c.buildCabin(s, null); cabin.group.position.set(...C.eye.map((x, i) => x - CARS.gt.eye[i])); }
      else if (C.cabin === 'c5') { const [s, c] = await Promise.all([model('c5-interior.glb'), import('./cabin-c5.js')]); const b = c.buildC5Cabin(s, null); cabin = { group: b.group, update: (dt, car, info) => { b.steeringWheel.rotation.z = info.wheel; b.update(dt, car, info); } }; }
      else if (C.cabin === 'svj') { const [s, c] = await Promise.all([model('svj-dash.glb'), import('./cabin-svj.js')]); cabin = c.buildSvjCabin(s); }
      else { const from = dash ? `charger-${dash}` : C.cabin, [s, c] = await Promise.all([model(from + '-cabin.glb'), import('./cabin-own.js')]); cabin = c.buildOwnCabin(s, dash || C.cabin, shape !== 'charger67'); if (!dash && C.cabin !== id) { const e = CARS[C.cabin].eye; cabin.group.position.set(C.eye[0] - e[0], C.eye[1] - e[1], C.eye[2] - e[2]); if (C.cabin === 'a80') noName(cabin.group); } } // a dash borrowed from another car sits the same way in front of the driver
      group.add(cabin.group); show(); return cabin.group;
    },
    setInside(on) { inside = on; show(); }, gauges(dt, car, info) { if (inside) cabin?.update(dt, car, { ...info, wheel: steeringWheel.rotation.z }); } };
}
