// node next/tools/trap-lab.mjs   What each speed trap can show: a car comes round the corner at the far end of the straight at 30 mph (RUNIN metres
// short of it, if the street is shorter), goes flat out down the real street, nitrous and all, and is read at the trap. Both ways.
import { createCar, step } from '../drive/index.js';
import { createNitrous } from '../race/nitrous.js';
import { createTraps, TRAPS } from '../career/traps.js';
import { createPlace } from '../places/houston.js';
import { tuned, STARTERS } from '../career/street.js';
import { PART_LIST } from '../career/street-catalog.js';

const DT = 1 / 60, MPH = 2.23694, city = createPlace(), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// The real street behind the trap: walk back along the roads of the same name, staying on their middles, until it ends or turns (up to 700 m).
function street(t, way) {
  const roads = city.roads.filter(r => r.name === t.name), path = [[t.x, t.z]];
  let x = t.x, z = t.z, dx = -t.dx * way, dz = -t.dz * way;
  for (let d = 0; d < 700; d += 4) {
    const px = x + dx * 4, pz = z + dz * 4;
    let best = null;
    for (const r of roads) {
      const u = clamp((px - r.a[0]) * r.dx + (pz - r.a[1]) * r.dz, 0, r.len), X = r.a[0] + r.dx * u, Z = r.a[1] + r.dz * u, far = Math.hypot(px - X, pz - Z), along = r.dx * dx + r.dz * dz;
      if (far < 4 && Math.abs(along) > .9 && (!best || far - Math.abs(along) < best.cost)) best = { X, Z, cost: far - Math.abs(along), dx: r.dx * Math.sign(along), dz: r.dz * Math.sign(along) };
    }
    if (!best || Math.hypot(best.X - x, best.Z - z) < 2) break;
    ({ X: x, Z: z, dx, dz } = best); path.push([x, z]);
  }
  return path.reverse(); // from the far end to the trap
}
function pass(t, way, spec, feel) {
  const path = street(t, way), [a, b] = path, h = Math.atan2(b[0] - a[0], b[1] - a[1]), car = createCar(spec, { pos: { x: a[0], y: .63, z: a[1] }, heading: h }), watch = createTraps([t]), nitrous = createNitrous(car);
  for (let i = 0; i < 40; i++) step(car, { handbrake: true, feel }, city, DT);
  car.vel.x = Math.sin(h) * 13.4; car.vel.z = Math.cos(h) * 13.4; car._g = 2; for (const w of car.wheels) w.omega = 13.4 / spec.wheelRadius;
  let at = 0, hits = 0;
  for (let i = 0; i < 60 * 60; i++) {
    const { x, z } = car.pos, v = Math.hypot(car.vel.x, car.vel.z), near = k => Math.hypot(path[k][0] - x, path[k][1] - z);
    while (at < path.length - 1 && near(at + 1) < near(at)) at++;
    const aim = path[at + Math.round((8 + v * .5) / 4)] || [t.x + t.dx * way * 60, t.z + t.dz * way * 60], yaw = 2 * Math.atan2(car.quat.y, car.quat.w), turn = wrap(Math.atan2(aim[0] - x, aim[1] - z) - yaw);
    nitrous?.update(DT, true, 1); step(car, { gamepad: true, feel, steer: clamp(-turn * 2.5, -.6, .6), throttle: 1, assists: { tcs: true, abs: true, stability: true } }, city, DT); if (city.contain(car) > 1) hits++;
    const p = watch.update(car); if (p) return { mph: Math.round(p.mph), m: (path.length - 1) * 4, hits };
  }
  return { mph: 0, m: (path.length - 1) * 4, hits };
}
const all = tier => Object.fromEntries(Object.keys(PART_LIST).map(k => [k, tier])), feel = process.env.FEEL || 'street';
const cars = { starter: tuned(STARTERS[0]), svj: tuned('svj'), 'svj full': tuned('svj', all(3)), 'tsubame full': tuned('tsubame', all(3)), 'm4 full': tuned('m4', all(3)) };
for (const t of TRAPS) {
  const row = Object.entries(cars).map(([name, spec]) => { const r = [1, -1].map(way => pass(t, way, spec, feel)); return { name, text: r.map(q => q.mph + (q.hits ? '!' : '')).join(','), m: r.map(q => q.m).join('/') }; });
  console.log(t.id.padEnd(11), 'mph', t.mph.join('/'), 'run-up', row[0].m, row.map(r => `${r.name} ${r.text}`).join(' | '));
}
