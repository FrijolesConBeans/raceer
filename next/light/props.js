// Small things beside the road: hydrants, bins, signs, cones, rocks. There can be thousands of them, and all of them together are ONE draw:
// a pool of copies (BatchedMesh) that always holds the nearest ones. Each kind has a near and a far shape and its own distance.
// Loose things fall over when the car hits them. That is only a picture: the car does not feel it, so the driving stays exactly as it was.
import * as T from 'three';

const CELL = 32, MOVE = 5, white = new T.Color(1, 1, 1), HALF = [.98, 2.3]; // HALF: half the car's width and length

// ---- building shapes: [what, numbers..., colour]. Colours get darker near the ground, which is what seats a thing on the pavement.
const paintOn = (g, color, seat) => { g = g.index ? g.toNonIndexed() : g; const c = new T.Color(color), p = g.attributes.position, a = new Float32Array(p.count * 3), lit = color === 0xffffff; for (let i = 0; i < p.count; i++) { const k = seat && !lit ? .5 + .5 * Math.min(1, Math.max(0, p.getY(i)) / .28) : 1; a.set([c.r * k, c.g * k, c.b * k], i * 3); } g.setAttribute('color', new T.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
export function shape(parts, seat = true) {
  const gs = parts.map(([kind, ...a]) => { let g; const color = a.pop();
    if (kind === 'box') { const [w, h, d, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0] = a; g = new T.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z); }
    else if (kind === 'can') { const [r0, r1, h, n, x = 0, y = 0, z = 0, rx = 0, rz = 0, open = false] = a; g = new T.CylinderGeometry(r1, r0, h, n, 1, open).rotateX(rx).rotateZ(rz).translate(x, y, z); }
    else if (kind === 'ball') { const [r, n, x = 0, y = 0, z = 0, sy = 1] = a; g = new T.SphereGeometry(r, n, Math.max(3, n >> 1)).scale(1, sy, 1).translate(x, y, z); }
    else { const [w, h, x = 0, y = 0, z = 0, ry = 0, rx = 0] = a; g = new T.PlaneGeometry(w, h).rotateX(rx).rotateY(ry).translate(x, y, z); } // 'card'
    return paintOn(g, color, seat); });
  const n = gs.reduce((s, g) => s + g.attributes.position.count, 0), out = new T.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) { const a = new Float32Array(n * 3); let o = 0; for (const g of gs) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new T.BufferAttribute(a, 3)); }
  out.setIndex([...Array(n).keys()]); gs.forEach(g => g.dispose()); return out;
}

// kinds: { name: { near, far, at (m, near shape inside it), hide (m), loose (kg, 0 = fixed), r (m, how wide it stands) } }
export function createProps(K, kinds, material, { most = { low: 130, medium: 300, high: 520 }, ground = () => 0 } = {}) {
  const names = Object.keys(kinds), shapes = names.flatMap(k => [kinds[k].near, kinds[k].far || kinds[k].near]), unique = [...new Set(shapes)];
  const pool = new T.BatchedMesh(most.high, unique.reduce((s, g) => s + g.attributes.position.count, 0), unique.reduce((s, g) => s + g.index.count, 0), material), id = new Map(unique.map(g => [g, pool.addGeometry(g)]));
  pool.frustumCulled = false; pool.sortObjects = false; pool.name = 'props'; pool.receiveShadow = false; for (let i = 0; i < most.high; i++) { pool.addInstance(id.get(unique[0])); pool.setVisibleAt(i, false); pool.setColorAt(i, white); }
  K.scene.add(pool);
  const cells = new Map(), key = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL), all = [], dummy = new T.Object3D(), last = new T.Vector3(1e9, 0, 0), was = new T.Vector3(), v = new T.Vector3(), q = new T.Quaternion(), turn = new T.Quaternion(), reachMost = Math.max(...names.map(k => kinds[k].hide));
  let level = 'medium', by = 1, close = [], flying = new Set(), fallen = new Set(), shown = 0, knocks = [];
  function put(kind, x, y, z, yaw = 0, size = 1, color = 0xffffff, lean = 0) {
    const s = Array.isArray(size) ? size : [size, size, size], o = { kind: kinds[kind], x, y, z, s, color, m: null, slot: -1 }; if (!o.kind) throw new Error('no such thing: ' + kind);
    o.yaw = yaw; o.lean = lean; const c = key(x, z); (cells.get(c) || cells.set(c, []).get(c)).push(o); all.push(o); last.x = 1e9; return o;
  }
  const matrix = o => { if (o.m) return o.m; dummy.position.set(o.x, o.y, o.z); dummy.rotation.set(0, o.yaw, o.lean, 'YXZ'); dummy.scale.set(...o.s); dummy.updateMatrix(); return dummy.matrix; };
  const tone = new T.Color();
  function refresh(p) {
    last.copy(p); for (const o of fallen) if (!flying.has(o) && Math.hypot(o.x - p.x, o.z - p.z) > 150) { o.m = null; fallen.delete(o); } // set up again once nobody can see it
    const cap = most[level], R = reachMost * by, list = []; close = [];
    for (let i = Math.floor((p.x - R) / CELL); i <= Math.floor((p.x + R) / CELL); i++) for (let j = Math.floor((p.z - R) / CELL); j <= Math.floor((p.z + R) / CELL); j++) for (const o of cells.get(i * 4096 + j) || []) { o.slot = -1; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < o.kind.hide * by) list.push([d / o.kind.hide, d, o]); if (d < 12 && o.kind.loose && !o.m) close.push(o); }
    if (list.length > cap) { list.sort((a, b) => a[0] - b[0]); list.length = cap; }
    list.forEach(([, d, o], i) => { o.slot = i; pool.setGeometryIdAt(i, id.get(d > o.kind.at * by && o.kind.far ? o.kind.far : o.kind.near)); pool.setMatrixAt(i, matrix(o)); pool.setColorAt(i, tone.set(o.color)); pool.setVisibleAt(i, true); });
    for (let i = list.length; i < shown; i++) pool.setVisibleAt(i, false); shown = list.length;
  }
  function knock(p, quat, vel, dt) {
    const speed = vel.length(); if (speed < 1.2) return; q.copy(quat).invert();
    for (const o of close) { if (o.m) continue; v.set(o.x - p.x, 0, o.z - p.z).applyQuaternion(q); const r = (o.kind.r || .25) * o.s[0]; if (Math.abs(v.x) > HALF[0] + r || Math.abs(v.z) > HALF[1] + r + speed * dt || Math.abs(o.y - p.y) > 2.2) continue;
      const push = Math.min(1, 14 / (o.kind.loose + 10)), m = matrix(o).clone(), side = Math.sign(v.x || 1) * (.6 + Math.abs(v.x)); o.m = m; const f = o.fly = { pos: new T.Vector3(o.x, o.y, o.z), quat: new T.Quaternion().setFromAxisAngle(K.up, o.yaw), vel: vel.clone().multiplyScalar(.45 + .75 * push), spin: new T.Vector3(vel.z, (Math.random() - .5) * 4, -vel.x).multiplyScalar(.28 + .4 * push), t: 0 };
      f.vel.x += side * quat.w * speed * .10; f.vel.y = 1.2 + speed * (.05 + .12 * push); flying.add(o); fallen.add(o); knocks.push({ speed, heavy: o.kind.loose }); }
  }
  function fly(dt) {
    for (const o of flying) { const f = o.fly; f.t += dt; f.vel.y -= 9.81 * dt; f.pos.addScaledVector(f.vel, dt); const floor = ground(f.pos.x, f.pos.z) + (o.kind.r || .25) * .6 * Math.min(1, f.t * 4); if (f.pos.y < floor) { f.pos.y = floor; f.vel.y = Math.abs(f.vel.y) * .28; f.vel.x *= .72; f.vel.z *= .72; f.spin.multiplyScalar(.62); if (f.vel.length() < .5) f.t += 9; }
      const w = f.spin.length(); if (w > .01) f.quat.premultiply(turn.setFromAxisAngle(v.copy(f.spin).multiplyScalar(1 / w), w * dt)); o.m.compose(f.pos, f.quat, dummy.scale.set(...o.s)); if (o.slot >= 0) pool.setMatrixAt(o.slot, o.m); if (f.t > 9) flying.delete(o); }
  }
  const vel = new T.Vector3(); let first = true;
  return { put, all, pool, get knocks() { const k = knocks; knocks = []; return k; }, get shown() { return shown; },
    setQuality(q) { level = q.level; by = { low: .7, medium: 1, high: 1.25 }[level] || 1; last.x = 1e9; },
    update(dt, p, quat) { if (last.distanceToSquared(p) > MOVE * MOVE) refresh(p); if (dt > 0) { if (quat && !first) { vel.subVectors(p, was).divideScalar(dt); if (vel.lengthSq() < 1e4) knock(p, quat, vel, dt); } was.copy(p); first = false; if (flying.size) fly(dt); } },
    dispose() { pool.dispose(); unique.forEach(g => g.dispose()); } };
}
