// node next/tools/gus-lab.mjs [feel ...] [my-drive.json]   Drives the way Gus really drives (his recording of Dec 24, 2026): gas pinned, stick thrown all the way
// over and let go again, on the real downtown streets with their walls. Three looks: a corner on an empty lot, city streets, and his own hands from a recording.
import { readFileSync } from 'node:fs';
import { createCity } from '../places/houston-city.js';
import { createCar, step, resetCar } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { run, angle, speed, DT } from './drift-lab.mjs';
const FEELNAMES = /^(rally|street|arcade|drift2?)$/, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), city = createCity();
const course = (l, i) => Math.atan2(l[i].x - l[i - 1].x, l[i].z - l[i - 1].z);
// Full stick and full gas until the car travels 90 degrees to the side, then the thumb lets go and the gas stays down.
export function corner(id, kmh, feel) {
  let done = false, t1 = 0; const l = run(id, kmh, [[9, (c, t) => { if (!done && Math.abs(Math.atan2(c.vel.x, c.vel.z)) > Math.PI / 2 - .25) { done = true; t1 = t; } return { steer: done ? 0 : 1, throttle: 1 }; }]], feel), k = Math.round(t1 * 60), after = l.slice(k, k + 180);
  const calm = after.findIndex((x, i) => after.slice(i).every(y => Math.abs(y.b) < 6)), end = course(l, Math.min(l.length - 1, k + 150));
  return { wide: Math.max(...l.slice(0, k + 60).map(x => x.z)), angle: Math.max(...l.slice(0, k + 1).map(x => Math.abs(x.b))), secs: t1, slow: l[k]?.v, straight: calm < 0 ? 9 : calm / 60, past: Math.abs(end) * 57.3 - 90 };
}
// Down a real street route, at a person's pace. The walls are the city's own.
export function street(id, feel, route, { seed = 1, secs = 60, trace } = {}) {
  const R = city.route(route), L = R.centerline, c = createCar(CARS[id], R.start), o = { hits: 0, bump: 0, spins: 0, resets: 0, drift: 0, n: 0, reach: 0, stuck: 0 }, hist = []; let s = seed * 7919, st = 0, th = 0, s0 = R.nearest(c.pos.x, c.pos.z).s, spun = 0, cool = 0, still = 0, press = 0; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let t = 0; t < secs * 60; t++) {
    const n = R.nearest(c.pos.x, c.pos.z), i = n.i, v = Math.hypot(c.vel.x, c.vel.z), q = c.quat, h = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), go = v > 3 ? Math.atan2(c.vel.x, c.vel.z) : h, b = wrap(go - h), at = d => L[Math.min(L.length - 1, i + Math.round(d / 2))], a = at(7 + v * .7), f = at(14 + v * 1.5), here = L[i];
    hist.push([wrap(Math.atan2(a.x - c.pos.x, a.z - c.pos.z) - go * .55 - h * .45 - c.angVel.y * .3), Math.abs(wrap(Math.atan2(f.dirX, f.dirZ) - Math.atan2(here.dirX, here.dirZ))), v]); const [e, bend, ev] = hist[Math.max(0, hist.length - 12)]; // seen 0.2 s ago
    if (press-- <= 0) { const w = wrap(e); press = 4 + rnd() * 8; th = ev > (bend > .5 ? 15 : 22) ? 0 : 1; st = Math.abs(w) > .1 + rnd() * .08 ? -Math.sign(w) : 0; }
    c._st = (c._st || 0) + (st - (c._st || 0)) * .25; c._th = (c._th || 0) + (th - (c._th || 0)) * .25; step(c, { gamepad: true, steer: c._st, throttle: c._th, brake: 0, feel, assists: { abs: true } }, city, DT);
    const hit = city.contain(c); cool--; if (hit > 1.5 && cool <= 0) { o.hits++; o.bump += hit; cool = 45; } const B = Math.abs(b) * 57.3; o.n++; if (v > 5 && B > 12 && B < 70) o.drift++; if (v > 4 && B > 95) { if (!spun) o.spins++; spun = 90; } else if (spun) spun--; still = v < 1.5 && t > 120 ? still + 1 : 0; if (still > 60 || n.dist > 30) { o.resets++; still = 0; const p = L[Math.min(L.length - 1, i + 4)]; Object.assign(c, { ...createCar(CARS[id], { pos: { x: p.x, y: .63, z: p.z }, heading: Math.atan2(p.dirX, p.dirZ) }) }); }
    if (Math.abs(n.s - o.reach - s0) < 60) o.reach = Math.max(o.reach, n.s - s0); trace?.(t / 60, c, b * 57.3, st, th, hit);
  }
  return o;
}
// His own thumbs, second by second: the car starts each stretch where his did, then runs on its own for a few seconds.
export function hands(file, feel, secs = 4, id) {
  const d = JSON.parse(readFileSync(file)), r = d.rows, o = { hits: 0, spins: 0, far: 0, drift: 0, n: 0, k: 0 };
  for (let a = 0; a + secs * 30 < r.length; a += 45) { const p = r[a]; if (p[11] < 15 || Math.abs(p[12]) > 20) continue; o.k++;
    const c = createCar(CARS[id || d.about.car], { pos: { x: p[8], y: .58, z: p[9] }, heading: p[10] }), g = p[10] + p[12] / 57.3, v = p[11] / 3.6; c.vel.x = Math.sin(g) * v; c.vel.z = Math.cos(g) * v; c._g = Math.max(1, p[15]); const w1 = r[a + 1]; c.angVel.y = wrap(w1[10] - p[10]) * 30; c.steerAngle = p[13] / 57.3; for (const w of c.wheels) w.omega = v / c.spec.wheelRadius; let spun = false, cool = 0;
    for (let i = 0; i < secs * 60; i++) { const u = r[a + (i >> 1)]; step(c, { gamepad: true, steer: u[0], throttle: u[1], brake: u[2], handbrake: !!u[3], feel, assists: { abs: true } }, city, DT); const hit = city.contain(c); if (hit > 1.5 && cool-- <= 0) { o.hits++; cool = 45; } const B = Math.abs(angle(c)); o.n++; if (speed(c) > 15 && B > 12 && B < 70) o.drift++; if (speed(c) > 14 && B > 95) spun = true; } if (spun) o.spins++; }
  return o;
}
if (process.argv[1]?.endsWith('gus-lab.mjs')) { const args = process.argv.slice(2), file = args.find(a => a.endsWith('.json')), feels = args.filter(a => FEELNAMES.test(a)), r = (x, n = 0) => (+x).toFixed(n);
  for (const f of feels.length ? feels : ['drift', 'drift2']) { console.log('\n' + f);
    for (const id of ['m4', 'gt', 'suzume']) for (const v of [40, 60, 80]) { const c = corner(id, v, f); console.log(`  ${id.padEnd(7)} corner at ${v} km/h: ${r(c.wide)} m wide, ${r(c.angle)} deg, ${r(c.secs, 1)} s, leaves at ${r(c.slow)}; lets go: straight in ${c.straight > 8 ? 'NEVER' : r(c.straight, 1) + ' s'}, ${r(c.past)} deg too far`); }
    const s = {}; let k = 0; for (const route of city.routes.map(x => x.id)) for (const id of ['m4', 'gt', 'suzume']) for (const seed of [1, 2]) { const o = street(id, f, route, { seed }); k++; for (const x in o) s[x] = (s[x] || 0) + o[x]; }
    console.log(`  streets, per minute: ${r(s.hits / k, 1)} hits, ${r(s.spins / k, 1)} spins, ${r(s.resets / k, 1)} resets, ${r(s.drift / s.n * 100)}% sideways, ${r(s.reach / k)} m`);
    if (file) { const o = hands(file, f); console.log(`  his hands, ${o.k} stretches of 4 s: ${o.hits} hits, ${o.spins} spins, ${r(o.drift / o.n * 100)}% sideways`); } } }
