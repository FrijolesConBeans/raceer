// The drift Gus chose: the one he always liked, plus a way out of a big slide. `before` is how it was without that; everywhere else they must be the same.
import assert from 'node:assert/strict';
import { run, entry, at, flat, angle, speed, DT } from '../tools/drift-lab.mjs';
import { street } from '../tools/gus-lab.mjs';
import { flick } from '../tools/switch-lab.mjs';
import { step, FEELS } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
const OLD_END = [-49.0315986396727, 19.32804082229442, 44.376812508356814]; // from the code of that day (commit 744d3db)
FEELS.before = { ...FEELS.drift, lock: 0, land: 0, settle: 0 };
const big = [...entry, [2, { steer: .5, throttle: .8 }]], both = (id, kmh, plan) => ['before', 'drift'].map(f => run(id, kmh, plan, f)), back = l => { const i = l.slice(big.reduce((s, x) => s + x[0], 0) * 60).findIndex(x => x.b < 12); return i < 0 ? 9 : i / 60; };
for (const id in CARS) {
  const same = both(id, 75, [...big, [2, { throttle: .7 }]]); assert.equal(Math.max(...same[0].map((x, i) => Math.abs(x.b - same[1][i].b) + Math.abs(x.x - same[1][i].x))), 0, id + ': starting and holding a slide is as before exactly');
  const [old, now] = both(id, 75, [...big, [3, c => ({ steer: Math.max(-1, -Math.max(0, angle(c)) / 22), throttle: .5 })]]), a = back(old), b = back(now); assert(b < 1.6 && b < a, `${id}: a big slide is caught sooner: ${a} -> ${b} s`);
  const past = Math.min(...now.slice(-180).map(x => x.b)); assert(past > -15, `${id}: and doesn't swing past: ${past}`); console.log(id.padEnd(8), `caught in ${b.toFixed(2)} s (before ${a > 8 ? 'never' : a.toFixed(2)}), swings ${Math.max(0, -past).toFixed(0)} deg past`);
}
{ // The old drift is exactly what it was: a fixed drive ends in the same place as on the day it was put away.
  const l = run('m4', 80, [...entry, [2, { steer: .6, throttle: .8 }], [2, { steer: -1, throttle: .6 }], [1, {}]], 'driftold').at(-1), was = OLD_END; assert(Math.hypot(l.x - was[0], l.z - was[1]) < 1e-6 && Math.abs(l.b - was[2]) < 1e-6, 'the old drift changed ' + [l.x, l.z, l.b]); }
{ // Slower side to side when driving slowly, and slides that settle below 50 degrees
  for (const id in CARS) { const slow = flick(id, 'drift', { kmh: 60, a: .8, b: -1, gas: .6, hold: .8 }).yaw, fast = flick(id, 'drift', { kmh: 120, a: .8, b: -1, gas: .6, hold: .8 }).yaw; assert(slow < fast * .92, `${id} swings ${slow} deg/s when slow, ${fast} when fast`); const l = run(id, 80, [...entry, [4, { steer: .6, throttle: .75 }]], 'drift').slice(-60), hold = l.reduce((s, x) => s + x.b, 0) / 60; assert(hold > 25 && hold < 50, `${id} settles at ${hold.toFixed(0)}`); } }
{ // From a slide to one side into a slide to the other: one movement. The nose may not slow down in the middle and then jump, as it did until Dec 24, 2026.
  let sum = 0, n = 0, slow = 0; for (const id in CARS) for (const o of [{ a: .8, b: -1, gas: .9 }, { a: 1, b: -1, gas: .6, hold: .7 }, { a: .5, b: -.7, lift: .25 }]) { const { log, spun, cross } = flick(id, 'drift', o), i = log.findIndex(x => x.yaw > 10), way = log.slice(i, log.findIndex(x => x.b < -25)).map(x => x.yaw); let top = 0, dip = 0; for (const [k, y] of way.entries()) { top = Math.max(top, y); dip = Math.max(dip, Math.min(top, Math.max(...way.slice(k))) - y); } assert(!spun && cross > 0 && cross < 2, `${id} gets to the other side: ${cross}`); assert(dip < 20, `${id} ${JSON.stringify(o)}: the swing drops ${dip.toFixed(0)} deg/s half way`); sum += dip; n++; slow = Math.max(slow, cross); }
  console.log(`side to side: the swing drops ${(sum / n).toFixed(1)} deg/s half way on average, slowest through the middle ${slow} s`); assert(sum / n < 6, 'one smooth swing ' + sum / n); }
{ const spins = f => ['sprint', 'market', 'circuit', 'dallas', 'eado'].reduce((n, r) => n + ['m4', 'gt', 'suzume'].reduce((k, id) => k + [1, 2, 3, 4].reduce((m, seed) => m + street(id, f, r, { seed }).spins, 0), 0), 0), old = spins('before'), now = spins('drift'); console.log(`an hour between real walls, spins: before ${old}, new ${now}`); assert(now < old * .85, 'fewer spins than the before'); }
{ // a clumsy thumb: nothing ever blows up
  let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, ids = Object.keys(CARS);
  for (let k = 0; k < 140; k++) { const p = flat(['tarmac', 'wet', 'dirt', 'dry', 'packed'][k % 5]), c = at(ids[k % 7], 30 + rnd() * 130, p); let u = {}, left = 0; for (let i = 0; i < 600; i++) { if (left-- <= 0) { left = 8 + rnd() * 70; u = { steer: rnd() * 2 - 1, throttle: rnd(), brake: rnd() > .92 ? rnd() : 0, handbrake: rnd() > .9 }; } step(c, { gamepad: true, ...u, feel: 'drift' }, p, DT); assert(Number.isFinite(c.pos.x + c.pos.y + c.angVel.y) && speed(c) < 400); } } }
console.log('drift passed');
