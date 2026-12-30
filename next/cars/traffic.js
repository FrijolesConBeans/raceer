// How the traffic looks: one Kaze, drawn once for all of them. Bodies, wheels, lamps, glows and shadows are nine draws whether there are two
// cars or twelve. Each has its own paint, and far away a coarser copy of the same shape takes over.
import * as T from 'three';
import { halo } from './kit.js';
import { apart } from '../light/blocks.js';
import { wheelLocal } from '../drive/index.js';
import { CARS } from '../drive/cars.js';

const PAINTS = [0xd8dadb, 0x1c1f24, 0x8d9399, 0x8f1d1b, 0x1f3f77, 0xe9e6dc, 0x3c4a3c, 0xb8862f, 0x5a2f3c, 0x2d6a78].map(c => new T.Color(c));
const MID = 18, FAR = 55, SEEN = 300; // m: a slightly coarser shape from MID on, a coarse one from FAR on

// The same shape with fewer corners: all corners in one small box of space become one. `size` in metres.
export function coarse(geometry, size) {
  const g = geometry, p = g.attributes.position, c = g.attributes.color, names = new Map(), spot = [], at = [], index = g.index?.array, out = [];
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v / size)).join() + (c ? ',' + Math.round(c.getX(i) * 9) + ',' + Math.round(c.getY(i) * 9) : '');
    if (!names.has(k)) { names.set(k, at.length); at.push(i); }
    spot.push(names.get(k));
  }
  for (let i = 0; i < (index ? index.length : p.count); i += 3) {
    const [a, b, d] = [0, 1, 2].map(j => spot[index ? index[i + j] : i + j]);
    if (a !== b && b !== d && a !== d) out.push(a, b, d);
  }
  const small = new T.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) { if (name === 'normal') continue; const n = a.itemSize, v = new Float32Array(at.length * n); at.forEach((from, i) => { for (let j = 0; j < n; j++) v[i * n + j] = a.array[from * n + j]; }); small.setAttribute(name, new T.BufferAttribute(v, n)); }
  small.setIndex(out); small.computeVertexNormals();
  return small;
}

// look: a lite Kaze from cars/ours.js. most: how many cars there can ever be.
export function createTrafficView(look, scene, most) {
  const group = new T.Group(), spec = CARS.kaze, body = look.group.children[0], shadow = look.group.children[1], drawn = [], own = [];
  const rest = [0, 1, 2, 3].map(i => wheelLocal(spec, i)), hubs = look.wheels.map(w => w.position.clone());
  const lift = rest[0].y - hubs[0].y, shift = (rest[0].z + rest[2].z - hubs[0].z - hubs[2].z) / 2;
  const many = (geometry, material, n = most) => { const m = new T.InstancedMesh(geometry, material, n); m.frustumCulled = false; m.count = 0; m.castShadow = m.receiveShadow = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); group.add(m); own.push(geometry); return m; };
  body.updateMatrixWorld(true);
  const lamps = [], bodies = [[], [], []], wheels = [[], []]; // wheels have no middle shape: they are small already
  for (const o of [...body.children]) {
    if (!o.isMesh) continue;
    const kind = /\| (white|amber|red)$/.exec(o.name)?.[1], g = o.geometry;
    if (kind) { const m = many(g, new T.MeshBasicMaterial({ color: 0xffffff })); m.setColorAt(0, PAINTS[0]); lamps.push([kind, m]); continue; }
    // White under the paint, so that each car's colour can be laid over it
    for (const [name, from, count] of o.userData.parts || []) if (/\| paint$/.test(name)) for (let i = from; i < from + count; i++) g.attributes.color.setXYZ(i, 1, 1, 1);
    [g, coarse(g, .035), coarse(g, .11)].forEach((shape, k) => { const m = many(shape, o.material); m.setColorAt(0, PAINTS[0]); bodies[k].push(m); });
  }
  for (const o of look.wheels[0].children) if (o.isMesh) { const plain = apart(o.material); [o.geometry, coarse(o.geometry, .07)].forEach((shape, k) => wheels[k].push([many(shape, plain, most * 2), many(shape, plain, most * 2)])); } // left and right are mirror images
  look.wheels[1].children.filter(o => o.isMesh).forEach((o, i) => { for (const [k, shape] of [o.geometry, coarse(o.geometry, .07)].entries()) { own.push(wheels[k][i][1].geometry); wheels[k][i][1].geometry = shape; own.push(shape); } });
  const under = many(shadow.geometry, shadow.material); under.renderOrder = 1;
  shadow.updateMatrix(); const flat = shadow.matrix.clone();
  // The glow round each lamp: two in front, two behind
  const spots = new T.BufferGeometry(), at = new Float32Array(most * 12), tint = new Float32Array(most * 12);
  for (const [n, a] of [['position', at], ['color', tint]]) spots.setAttribute(n, new T.BufferAttribute(a, 3).setUsage(T.DynamicDrawUsage));
  const glow = new T.Points(spots, new T.PointsMaterial({ map: halo(), size: 1.35, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); glow.frustumCulled = false; group.add(glow);
  scene.add(group);
  const M = new T.Matrix4(), W = new T.Matrix4(), P = new T.Matrix4(), v = new T.Vector3(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1), turn = new T.Euler(0, 0, 0, 'YXZ'), color = new T.Color();
  const LIT = { white: [2.6, 2.7, 2.9], amber: [1.6, .7, .12], red: [1.5, .12, .07] }, all = [...bodies.flat(), ...lamps.map(l => l[1]), ...wheels.flat(2), under];

  return {
    group,
    // cars: race/traffic.js cars. ahead: seconds since their last step, so they move as smoothly as you do.
    // seen(x, y, z): false for a car that is out of view or behind a building, so it isn't drawn at all.
    draw(cars, eye, ahead = 0, night = true, seen = () => true) {
      const n = [0, 0, 0], turns = [0, 0]; let count = 0;
      for (const u of cars) {
        const c = u.car, d = Math.hypot(c.pos.x - eye.x, c.pos.z - eye.z);
        if (d > SEEN || !seen(c.pos.x, c.pos.y, c.pos.z)) continue;
        const k = d > FAR ? 2 : d > MID ? 1 : 0;
        M.compose(v.set(c.pos.x + c.vel.x * ahead, c.pos.y, c.pos.z + c.vel.z * ahead), q.set(c.quat.x, c.quat.y, c.quat.z, c.quat.w), one);
        P.copy(M).multiply(W.makeTranslation(0, lift, shift));
        const paint = PAINTS[u.paint % PAINTS.length];
        for (const m of bodies[k]) { m.setMatrixAt(n[k], P); m.setColorAt(n[k], paint); }
        n[k]++;
        for (const [kind, m] of lamps) { m.setMatrixAt(count, P); const s = kind === 'red' ? (night ? .8 : .4) + u.brake * 1.9 : night ? 1 : .55; m.setColorAt(count, color.fromArray(LIT[kind]).multiplyScalar(s)); }
        under.setMatrixAt(count, W.multiplyMatrices(P, flat));
        for (let i = 0; i < 4; i++) {
          const w = c.wheels[i], h = hubs[i], side = i % 2; turn.set(w.spin, i < 2 ? w.steer : 0, 0);
          W.makeRotationFromEuler(turn).setPosition(h.x, h.y, h.z); W.premultiply(P);
          for (const pair of wheels[k >> 1]) pair[side].setMatrixAt(turns[k >> 1] + (i >> 1), W);
        }
        turns[k >> 1] += 2;
        for (let i = 0; i < 4; i++) { // the same places as the glows in kit.js, a little stronger: one point stands for a whole lamp
          const back = i > 1, p = back ? look.lamps.tailAt : look.lamps.headAt, x = i % 2 ? -1 : 1, s = back ? u.brake * .85 + (night ? .3 : .06) : night ? 1.1 : .25, j = (count * 4 + i) * 3;
          v.set(p.x * x, p.y, p.z + Math.sign(p.z) * .05).applyMatrix4(P).toArray(at, j);
          tint[j] = s; tint[j + 1] = s * (back ? .1 : .9); tint[j + 2] = s * (back ? .04 : .75);
        }
        count++;
      }
      bodies.forEach((list, k) => list.forEach(m => { m.count = n[k]; })); wheels.forEach((list, k) => list.flat().forEach(m => { m.count = turns[k]; }));
      for (const [, m] of lamps) m.count = count; under.count = count; spots.setDrawRange(0, count * 4);
      for (const m of all) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      glow.visible = count > 0; spots.attributes.position.needsUpdate = spots.attributes.color.needsUpdate = true;
    },
    hide() { this.draw([], { x: 0, z: 0 }); },
  };
}
