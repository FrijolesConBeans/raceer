// drift2, the drift feel on trial: the stick sets the angle, the trigger sets the line, it changes sides, comes back straight and is very hard to spin.
import assert from 'node:assert/strict';
import { run, entry, at, flat, angle, speed, DT } from '../tools/drift-lab.mjs';
import { step } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
const mean = (l, k) => l.reduce((a, x) => a + x[k], 0) / l.length, end = (id, u, kmh = 75, secs = 5, o) => run(id, kmh, [...entry, [secs, u]], 'drift2', o).slice(-60);
for (const id in CARS) {
  const a = [.3, .6, 1].map(s => mean(end(id, { steer: s, throttle: .75 }), 'b')), left = mean(run(id, 75, [[.55, { steer: -.9, handbrake: true }], [5, { steer: -.6, throttle: .75 }]], 'drift2').slice(-60), 'b');
  assert(a[0] > 18 && a[0] < 34 && a[1] > a[0] + 6 && a[2] > a[1] + 8 && a[2] < 62, `${id}: more stick, more angle: ${a.map(Math.round)}`); assert(Math.abs(left + a[1]) < 3, id + ' is the same both ways');
  const b = run(id, 75, [...entry, [6, { steer: .5, throttle: .75 }]], 'drift2').slice(-180).map(x => x.b); assert(Math.max(...b) - Math.min(...b) < 4, id + ' is steady');
  const sw = run(id, 85, [...entry, [2, { steer: .5, throttle: .75 }], [2.5, { steer: -1, throttle: .75 }]], 'drift2').slice(-150), hit = sw.findIndex(x => x.b < -35) / 60; assert(hit > .4 && hit < 1.5 && Math.min(...sw.map(x => x.b)) > -68, `${id} changes sides in ${hit} s`);
  const off = run(id, 85, [...entry, [1.5, { steer: .7, throttle: .8 }], [2.5, {}]], 'drift2').slice(-150); assert(off.slice(100).every(x => Math.abs(x.b) < 5) && Math.min(...off.map(x => x.b)) > -8, id + ' comes back straight');
  assert(run(id, 50, [[3, { steer: 1, throttle: 1 }]], 'drift2').some(x => x.b > 20), id + ' breaks loose on the trigger'); assert(mean(end(id, { steer: .6, throttle: .9 }, 85), 'v') > 50, id + ' keeps its speed');
  console.log(id.padEnd(8), `stick .3/.6/1: ${a.map(x => x.toFixed(0)).join('/')} deg, changes sides in ${hit.toFixed(2)} s`);
}
{ const r = g => { const l = end('gt', { steer: .6, throttle: g }); return mean(l, 'v') / 3.6 / Math.abs(mean(l, 'yaw') / 57.3); }, a = [.3, .55, .8].map(r); assert(a[0] < a[1] * .75 && a[1] < a[2] * .75, 'more trigger, wider line: ' + a.map(Math.round)); }
for (const surface of ['wet', 'dirt', 'dry', 'packed']) { const b = mean(end('gt', { steer: .6, throttle: .75 }, 75, 5, { surface }), 'b'); assert(b > 22 && b < 55, surface + ' ' + b); }
{ // a clumsy thumb: random sticks and triggers for 10 s at a time
  let s = 5, spins = 0; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, ids = Object.keys(CARS), N = 280;
  for (let k = 0; k < N; k++) { const p = flat(['tarmac', 'wet', 'dirt', 'dry', 'packed'][k % 5]), c = at(ids[k % 7], 30 + rnd() * 130, p); let st = 0, th = 0, u = { steer: 0, throttle: 0 }, left = 0, spun = false;
    for (let i = 0; i < 600; i++) { if (left-- <= 0) { left = 8 + rnd() * 70; u = { steer: rnd() * 2 - 1, throttle: rnd() > .25 ? rnd() * .6 + .4 : 0, brake: rnd() > .92 ? rnd() : 0, handbrake: rnd() > .9 }; } st += Math.max(-.14, Math.min(.14, u.steer - st)); th += Math.max(-.2, Math.min(.2, u.throttle - th)); step(c, { gamepad: true, ...u, steer: st, throttle: th, feel: 'drift2' }, p, DT); assert(Number.isFinite(c.pos.x + c.pos.y + c.angVel.y)); if (speed(c) > 25 && Math.abs(angle(c)) > 95) spun = true; } if (spun) spins++; }
  console.log(`random driving: ${spins} spins in ${N} runs`); assert(spins <= N * .03); }
{ // the gearbox does not hunt in a steady drift
  const p = flat(), c = at('gt', 75, p); let n = 0, g = 0; for (let i = 0; i < 480; i++) { step(c, i < 33 ? { steer: .9, handbrake: true, gamepad: true, feel: 'drift2' } : { steer: .6, throttle: .8, gamepad: true, feel: 'drift2' }, p, DT); if (i > 180 && c.gear !== g) n++; g = c.gear; } console.log('gear changes in 5 s of drift:', n); assert(n <= 3); }
console.log('drift passed');
