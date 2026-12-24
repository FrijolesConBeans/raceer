// The 350Z in the new driving model: measured against the real car, plus how it behaves in the hands of a driver.
import assert from 'node:assert/strict';
import { createCar, step as stepZ } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { readFileSync } from 'node:fs';
import { createAkagiLayout as createCircuit } from '../places/akagi-layout.js';

const DT = 1 / 60, DEG = 180 / Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
const pad = { surfaceAt: () => 'tarmac', heightAt: () => 0 };
const heading = c => Math.atan2(2 * (c.quat.w * c.quat.y + c.quat.x * c.quat.z), 1 - 2 * (c.quat.x ** 2 + c.quat.y ** 2));
const slip = c => wrap(Math.atan2(c.vel.x, c.vel.z) - heading(c)) * DEG; // + = nose right of travel
const speed = c => Math.hypot(c.vel.x, c.vel.z);
function car(v = 0) {
  const c = createCar(CARS.gt, { pos: { x: 0, y: .63, z: 0 }, heading: 0 });
  for (let i = 0; i < 120; i++) stepZ(c, {}, pad, DT);
  c.vel.z = v; c.pos.z = 0; c.speedKmh = v * 3.6; for (const w of c.wheels) w.omega = v / CARS.gt.wheelRadius;
  c._g = v < 13 ? 1 : v < 23 ? 2 : v < 33 ? 3 : 4; return c;
}
const run = (c, n, inp, each) => { for (let i = 0; i < n; i++) { stepZ(c, { gamepad: true, ...(typeof inp === 'function' ? inp(c, i) : inp) }, pad, DT); assert(Number.isFinite(c.pos.x + c.pos.y + c.vel.x + c.angVel.y + c.rpm)); each?.(c, i); } return c; };

{ const c = car(); const p = { ...c.pos }; run(c, 300, {}); assert(Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < .02, 'sits still'); }
let t = 0; { const c = car(); while (c.speedKmh < 100 && t < 15) { run(c, 1, { throttle: 1 }); t += DT; } }
const stop = car(100 / 3.6); let n = 0; while (stop.speedKmh > 1 && n++ < 600) run(stop, 1, { brake: 1 });
console.log(`0-100 ${t.toFixed(2)} s, 100-0 ${stop.pos.z.toFixed(1)} m`);
assert(t > 5.2 && t < 6.8, 'real 350Z acceleration'); assert(stop.pos.z > 34 && stop.pos.z < 46, 'damp-road braking');

// The feel Gus approved: on flat damp tarmac the 350Z and Kaze drive exactly like the recorded run in approved-feel.json. Never loosen or re-record this.
const approved = JSON.parse(readFileSync(new URL('approved-feel.json', import.meta.url), 'utf8'));
for (const id of ['gt', 'kaze']) { const start = { pos: { x: 0, y: .63, z: 0 }, heading: .4 }, a = createCar(CARS[id], start); let worst = 0;
  for (let i = 0; i < 1500; i++) { const s = i / 60, inp = { gamepad: i < 900, keyboard: i >= 900, throttle: clamp(Math.sin(s * .7) + .6, 0, 1), brake: s % 9 > 7.6 ? .8 : 0, steer: Math.sin(s * 1.3) * Math.min(1, s / 6), handbrake: s % 11 > 10.6 };
    stepZ(a, inp, pad, DT); if (i % 10 === 9) { const [x, z, qy, rpm] = approved[(i - 9) / 10]; worst = Math.max(worst, Math.abs(a.pos.x - x), Math.abs(a.pos.z - z), Math.abs(a.quat.y - qy), Math.abs(a.rpm / 1000 - rpm)); } }
  console.log(id, 'matches the approved feel to', worst.toExponential(1)); assert(worst < 1e-6); }

// Stick = cornering force, trigger = push: half gives about half.
const corner = (st, v = 20) => { const c = car(v); let lat = 0, k = 0, worst = 0; run(c, 300, x => ({ steer: st, throttle: clamp(.18 + (v - speed(x)) * .3, 0, 1) }), (x, i) => { worst = Math.max(worst, Math.abs(slip(x))); if (i > 180) { lat += Math.abs(x.angVel.y) * speed(x) / 9.81; k++; } }); return { g: lat / k, worst }; };
const g = [.25, .5, .75, 1].map(s => corner(s)); console.log('stick 25/50/75/100% ->', g.map(x => x.g.toFixed(2) + ' g').join('  '), ' slip at full stick', g[3].worst.toFixed(1), 'deg');
assert(g[3].g > .85 && g[3].g < 1.08); assert(g[1].g / g[3].g > .4 && g[1].g / g[3].g < .65, 'half stick is about half the cornering'); assert(g[3].worst < 12, 'full stick alone does not spin it');
const pull = th => { const c = car(16); c._g = 2; run(c, 15, { throttle: th }); const v = c.vel.z; run(c, 12, { throttle: th }); return c.vel.z - v; };
const off = pull(0), half = (pull(.5) - off) / (pull(1) - off); console.log('half trigger =', (half * 100).toFixed(0) + '% of the pull'); assert(half > .4 && half < .62);

// A power slide: trigger down mid-corner. Lift and centre the stick: the car gathers itself up without a spin.
{ const c = car(17); let peak = 0; run(c, 70, { steer: .75, throttle: .35 }); run(c, 55, { steer: .75, throttle: 1 }, x => peak = Math.max(peak, Math.abs(slip(x))));
  run(c, 120, { steer: 0, throttle: .1 }, x => peak = Math.max(peak, Math.abs(slip(x)))); console.log('power slide peak', peak.toFixed(0), 'deg, after letting go', Math.abs(slip(c)).toFixed(1), 'deg'); assert(peak > 14 && peak < 75); assert(Math.abs(slip(c)) < 4); }
// Holding a drift with the trigger and small stick corrections, like a player on a pad (0.12 s reaction).
{ const c = car(17), seen = []; let sum = 0, k = 0, lo = 99, hi = 0; run(c, 30, { steer: .9, throttle: .4 }); run(c, 14, { steer: 1, handbrake: true });
  run(c, 360, x => { const s = Math.abs(slip(x)), rate = Math.abs(x.angVel.y); seen.push(s); const d = seen[Math.max(0, seen.length - 8)], dd = d - (seen[Math.max(0, seen.length - 14)] ?? d); return { steer: clamp(.12 + (26 - d) * .03 - dd * .05, -1, 1), throttle: clamp(.72 + (26 - d) * .012, 0, 1) }; },
    (x, i) => { if (i > 120) { const s = Math.abs(slip(x)); sum += s; k++; lo = Math.min(lo, s); hi = Math.max(hi, s); } });
  console.log(`held drift ${(sum / k).toFixed(0)} deg (${lo.toFixed(0)}-${hi.toFixed(0)}) for 4 s at ${(speed(c) * 3.6).toFixed(0)} km/h`); assert(lo > 8 && hi < 50, 'a drift can be held'); }
// Flick at 100 km/h and let go: no fishtail into a spin. Reverse and handbrake work.
{ const c = car(28); let peak = 0; run(c, 18, { steer: 1 }); run(c, 18, { steer: -1 }); run(c, 180, { throttle: .2 }, x => peak = Math.max(peak, Math.abs(slip(x)))); console.log('flick peak', peak.toFixed(1), 'deg, settles to', Math.abs(slip(c)).toFixed(2)); assert(peak < 25 && Math.abs(slip(c)) < 1); }
{ const c = car(); run(c, 180, { brake: 1 }); assert(c.gear === -1 && c.vel.z < -2, 'reverses'); }

// A simple driver laps the circuit cleanly, on pad and keyboard-style input.
const course = createCircuit(), pts = course.centerline, N = pts.length - 1, bendAt = i => { const p = pts[(i + N - 6) % N], q = pts[(i + 6) % N]; return Math.abs(wrap(Math.atan2(q.dirX, q.dirZ) - Math.atan2(p.dirX, p.dirZ))) / 24; };
const plan = pts.slice(0, N).map((_, i) => Math.min(52, Math.sqrt(.8 * 9.81 / Math.max(bendAt(i), 1e-4)))); for (let k = 0; k < 2; k++) for (let i = N - 1; i >= 0; i--) plan[i] = Math.min(plan[i], Math.sqrt(plan[(i + 1) % N] ** 2 + 2 * 6 * 2));
{ const c = createCar(CARS.gt, course.start); let at = 0, sec = 0, wide = 0;
  while (at < course.finishS && sec < 200) {
    const near = course.nearest(c.pos.x, c.pos.z), v = speed(c), look = 6 + v * .45, q = pts[(near.i + Math.round(look / 2)) % N], d = wrap(Math.atan2(q.x - c.pos.x, q.z - c.pos.z) - heading(c)), k = 2 * Math.sin(d) / look, e = plan[(near.i + 3) % N] - v;
    stepZ(c, { gamepad: true, steer: clamp(-k * Math.max(v * v, 60) / 9.5, -1, 1), throttle: clamp(e * .5, 0, 1), brake: clamp(-e * .25, 0, 1) }, course, DT); course.contain(c);
    wide = Math.max(wide, near.dist); at = course.advance(at, near); sec += DT;
  }
  console.log('bot lap', sec.toFixed(1), 's, widest', wide.toFixed(1), 'm from the centre'); assert(sec < 130 && wide < 7.5, 'laps cleanly'); }
console.log('350Z passed');
