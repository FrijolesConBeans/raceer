// Every car in every feel: measured against the real cars, then hills, jumps, loose ground, assists, and speed of the code.
import assert from 'node:assert/strict';
import { createCar, step, FEELS, SURFACES } from '../drive/index.js';
import { CARS } from '../drive/cars.js';

const DT = 1 / 60, DEG = 180 / Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), IDS = Object.keys(CARS);
const flat = (s = 'tarmac') => ({ surfaceAt: () => s, heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }), nearest: () => ({ i: 0 }), centerline: [{ x: 0, y: 0, z: 0, dirX: 0, dirZ: 1 }] });
const heading = c => Math.atan2(2 * (c.quat.w * c.quat.y + c.quat.x * c.quat.z), 1 - 2 * (c.quat.x ** 2 + c.quat.y ** 2));
const slip = c => { const a = Math.atan2(c.vel.x, c.vel.z) - heading(c); return Math.atan2(Math.sin(a), Math.cos(a)) * DEG; };
const speed = c => Math.hypot(c.vel.x, c.vel.z), upY = c => 1 - 2 * (c.quat.x ** 2 + c.quat.z ** 2);
const ok = c => assert(Number.isFinite(c.pos.x + c.pos.y + c.pos.z + c.vel.x + c.vel.y + c.vel.z + c.angVel.x + c.angVel.y + c.angVel.z + c.rpm + c.quat.w + c.steerAngle), 'numbers stay finite');
const go = (c, n, inp, place, each) => { for (let i = 0; i < n; i++) { step(c, { gamepad: true, ...(typeof inp === 'function' ? inp(c, i) : inp) }, place, DT); ok(c); each?.(c, i); } return c; };
function car(id, v = 0, place = flat(), z = 0) {
  const c = createCar(CARS[id], { pos: { x: 0, y: place.heightAt(0, z) + .63, z }, heading: 0 }); go(c, 90, {}, place); c.pos.x = 0; c.pos.z = z; c.vel.z = v; c._g = 1;
  for (const w of c.wheels) w.omega = v / c.spec.wheelRadius; while (v && c._g < c.spec.gears.length && v / c.spec.wheelRadius * c.spec.gears[c._g - 1] * c.spec.final * 9.55 > c.spec.redline * .8) c._g++; return c;
}
function launch(id, set, place) { const c = car(id, 0, place); let t = 0; while (speed(c) < 100 / 3.6 && t < 25) { go(c, 1, { throttle: 1, ...set }, place); t += DT; } return t; }
function stop(id, set, place) { const c = car(id, 100 / 3.6, place); let n = 0; while (speed(c) > .3 && n++ < 900) go(c, 1, { brake: 1, ...set }, place); return c.pos.z; }
function corner(id, st, set, place, v = 20, most = 1) { const c = car(id, v, place); let g = 0, k = 0, worst = 0; go(c, 300, x => ({ steer: st, throttle: clamp(.18 + (v - speed(x)) * .3, 0, most), ...set }), place, (x, i) => { worst = Math.max(worst, Math.abs(slip(x))); if (i > 180) { g += Math.abs(x.angVel.y) * speed(x) / 9.81; k++; } }); return { g: g / k, worst }; }
function pull(id, th, set, place) { const c = car(id, 16, place); go(c, 15, { throttle: th, ...set }, place); const v = c.vel.z; go(c, 12, { throttle: th, ...set }, place); return c.vel.z - v; }

const bad = [], want = (yes, what) => { if (!yes) bad.push(what); };
// On damp tarmac the rear tyres, not the engine, set the time for a strong rear-drive car.
const REAL = { gt: [5.2, 6.8], kaze: [5.2, 6.8], c5: [4.7, 5.9], m4: [3.6, 5.3], a80: [4.4, 5.9], svj: [2.6, 3.6], suzume: [4.2, 5.8], tsubame: [3.6, 5.2], charger: [4.0, 5.8], mustang: [5.2, 6.8], jeep: [3.4, 4.8] };
console.log('feel    car   0-100 s  100-0 m  lat g  half trigger  half stick');
for (const feel of Object.keys(FEELS)) for (const id of IDS) for (const p of [flat()]) {
  const set = { feel }, t = launch(id, set, p), s = stop(id, set, p), full = corner(id, 1, set, p), half = corner(id, .5, set, p).g / full.g, off = pull(id, 0, set, p), trig = (pull(id, .5, set, p) - off) / (pull(id, 1, set, p) - off), who = feel + ' ' + id;
  console.log(feel.padEnd(7), id.padEnd(5), t.toFixed(2).padStart(6), s.toFixed(1).padStart(9), full.g.toFixed(2).padStart(7), (trig * 100).toFixed(0).padStart(9) + '%', (half * 100).toFixed(0).padStart(11) + '%  ', 'slip ' + full.worst.toFixed(0));
  if (feel === 'rally') want(t > REAL[id][0] && t < REAL[id][1], who + ' 0-100 ' + t.toFixed(2));
  want(s > 24 && s < 46, who + ' 100-0'); want(full.g > .8 && full.g < 1.5, who + ' cornering'); want(full.worst < 14, who + ' full stick alone spins: ' + full.worst.toFixed(0));
  want(half > .4 && half < .65, who + ' half stick ' + half.toFixed(2)); want(trig > .4 && trig < .65, who + ' half trigger ' + trig.toFixed(2));
}

// Off the line (Gus, Dec 24, 2026: too slow in Street, Arcade and Drift): quick and without spinning the tyres. But steering for a slide still gets one, and Drift (old) keeps its wheelspin.
for (const id of IDS) { const at = {}; for (const feel of ['street', 'arcade', 'drift']) { at[feel] = launch(id, { feel }, flat()); const c = car(id, 0, flat()); let spin = 0; go(c, 90, { throttle: 1, feel }, flat(), x => spin = Math.max(spin, x.wheels[2].slipRatio)); want(spin < .4, `${feel} ${id} spins its wheels off the line ${spin.toFixed(2)}`); want(at[feel] < REAL[id][1] * (feel === 'drift' ? 1.03 : .92), `${feel} ${id} is slow off the line ${at[feel].toFixed(2)}`); }
  want(at.arcade < at.street && at.street < at.drift, id + ' arcade is the quickest, drift the softest (Gus, the same afternoon: a lower acceleration and a little less grip there)'); const c = car(id, 3, flat()); let wide = 0; go(c, 150, { throttle: 1, steer: .8, feel: 'drift' }, flat(), x => wide = Math.max(wide, Math.abs(slip(x)))); want(wide > 25, `drift ${id} no slide from slow with gas and steering ${wide.toFixed(0)}`); }
// Gus, Dec 24, 2026: the Lambo in Street should handle like the A80. On full gas in a slow corner the tail comes round gradually and it straightens up; at 144 km/h on full stick both stay planted.
{ const gas = id => { const c = car(id, 14, flat()); let top = 0, from = null, back = null; go(c, 120, x => ({ steer: .8, throttle: clamp(.18 + (14 - speed(x)) * .3, 0, 1), feel: 'street' }), flat()); go(c, 120, { steer: .8, throttle: 1, feel: 'street' }, flat(), (x, i) => { const s = Math.abs(slip(x)); top = Math.max(top, s); if (s > 10) from ??= i * DT; }); go(c, 120, { throttle: .3, feel: 'street' }, flat(), (x, i) => { if (Math.abs(slip(x)) < 3) back ??= i * DT; }); return { top, from, back, fast: corner(id, 1, { feel: 'street' }, flat(), 40).worst }; }, a = gas('a80'), b = gas('svj');
  console.log('gas in a corner, a80 and svj:', JSON.stringify([a, b])); want(b.top > 18 && b.top < a.top + 3 && b.from > .7 && b.back < 1.6 && b.fast < a.fast + 2, 'svj in Street handles like the a80 ' + JSON.stringify(b)); }
// Hold a drift 4 s with 0.12 s reactions, then let go: no spin. Drift feel for all; the approved rally feel on its own car is in drive.mjs.
for (const feel of ['drift', 'rally', 'arcade']) for (const id of IDS) { const p = flat(), c = car(id, 17, p), seen = [], angle = feel === 'drift' ? 30 : 22; let lo = 99, hi = 0, after = 0; const set = { feel };
  go(c, 30, { steer: .9, throttle: .4, ...set }, p); go(c, 14, { steer: 1, handbrake: true, ...set }, p);
  go(c, 360, x => { const s = Math.abs(slip(x)); seen.push(s); const d = seen[Math.max(0, seen.length - 8)], dd = d - (seen[Math.max(0, seen.length - 14)] ?? d); return { steer: clamp(.12 + (angle - d) * .03 - dd * .05, -1, 1), throttle: clamp(.72 + (angle - d) * .012, 0, 1), ...set }; }, p, (x, i) => { if (i > 120) { const s = Math.abs(slip(x)); lo = Math.min(lo, s); hi = Math.max(hi, s); } });
  go(c, 150, set, p, x => after = Math.max(after, Math.abs(slip(x)))); console.log(`${feel} ${id}: drift ${lo.toFixed(0)}-${hi.toFixed(0)} deg for 4 s, let go: peak ${after.toFixed(0)}, ends ${Math.abs(slip(c)).toFixed(1)}`);
  if (feel === 'drift') want(lo > 8, feel + ' ' + id + ' drift dies'); want(hi < 62, feel + ' ' + id + ' drift spins'); want(after < 65 && Math.abs(slip(c)) < 4, feel + ' ' + id + ' does not recover'); }
// Flick and let go at 100 km/h, and a full-throttle slide, every car, feel and device.
for (const feel of Object.keys(FEELS)) for (const id of IDS) for (const dev of ['gamepad', 'keyboard']) { const p = flat(), set = { feel, gamepad: dev === 'gamepad', keyboard: dev === 'keyboard' }; let a = car(id, 28, p), peak = 0; const see = x => peak = Math.max(peak, Math.abs(slip(x)));
  go(a, 18, { steer: 1, ...set }, p); go(a, 18, { steer: -1, ...set }, p); go(a, 180, { throttle: .2, ...set }, p, see); want(peak < 45 && Math.abs(slip(a)) < 2, `${feel} ${id} ${dev} flick ${peak.toFixed(0)}`);
  a = car(id, 17, p); peak = 0; go(a, 60, { steer: .75, throttle: .35, ...set }, p); go(a, 45, { steer: .75, throttle: 1, ...set }, p, see); go(a, 150, { ...set }, p, see); want(peak < 80 && Math.abs(slip(a)) < 4, `${feel} ${id} ${dev} power slide ${peak.toFixed(0)}`); }

// Assists: traction and stability control shrink a power slide, ABS off locks the wheels and stops longer.
for (const id of IDS) { const p = flat(), slide = assists => { const c = car(id, 14, p); let k = 0; go(c, 40, { steer: .8, throttle: .4, feel: 'drift', assists }, p); go(c, 90, { steer: .8, throttle: 1, feel: 'drift', assists }, p, x => k = Math.max(k, Math.abs(slip(x)))); return k; };
  const none = slide({ tcs: false, stability: false, abs: true }), tcs = slide({ tcs: true, abs: true }), esc = slide({ stability: true, abs: true }), abs = stop(id, { assists: { abs: true } }, p), locked = stop(id, { assists: { abs: false } }, p);
  console.log(`${id}: power slide ${none.toFixed(0)} deg, traction ${tcs.toFixed(0)}, stability ${esc.toFixed(0)}; 100-0 ABS ${abs.toFixed(1)} m, off ${locked.toFixed(1)} m`);
  want(tcs <= none + .5 && tcs < 30, id + ' traction control'); want(esc <= none + .5, id + ' stability'); want(locked > abs, id + ' ABS'); }

// Loose ground: slower, longer stops, still steerable, half stick still about half.
for (const s of Object.keys(SURFACES)) { const p = flat(s), r = IDS.map(id => { const full = corner(id, 1, {}, p, 14, .45), half = corner(id, .5, {}, p, 14, .45); want(full.worst < 25, s + ' ' + id + ' spins on full stick ' + full.worst.toFixed(0)); want(half.g / full.g > .35 && half.g / full.g < .7, s + ' ' + id + ' half stick ' + (half.g / full.g).toFixed(2)); return full.g.toFixed(2); }); console.log(s.padEnd(7), 'corner g', r.join(' '), ' 100-0', stop('gt', {}, p).toFixed(0), 'm'); }

// Hills. A constant slope, a rolling road, a side slope, and a jump.
const shape = (h, s = 'tarmac') => { const e = .05; return { ...flat(s), heightAt: h, normalAt: (x, z) => { const a = -(h(x + e, z) - h(x - e, z)) / (2 * e), b = -(h(x, z + e) - h(x, z - e)) / (2 * e), l = Math.hypot(a, 1, b); return { x: a / l, y: 1 / l, z: b / l }; } }; };
for (const id of IDS) {
  const up = shape((x, z) => z * .12), park = car(id, 0, up), z0 = park.pos.z; go(park, 300, {}, up); want(Math.abs(park.pos.z - z0) < .3, id + ' rolls away on a hill ' + (park.pos.z - z0).toFixed(2));
  const climb = car(id, 5, up); go(climb, 240, { throttle: 1 }, up); want(speed(climb) > 15, id + ' climbs'); want(Math.abs(climb.pos.y - climb.pos.z * .12 - .55) < .15, id + ' sits on the slope');
  const down = shape((x, z) => -z * .12), free = car(id, 20, down), level = car(id, 20); free._g = level._g = 3; go(free, 120, { throttle: .3 }, down); go(level, 120, { throttle: .3 }, flat()); want(speed(free) > speed(level) + 1.2, id + ' gravity pulls downhill ' + (speed(free) - speed(level)).toFixed(2));
  const side = shape((x) => x * .15), s = car(id, 20, side); go(s, 180, { throttle: .3 }, side); want(Math.abs(slip(s)) < 5 && upY(s) > .9, id + ' crosses a side slope');
  const roll = shape((x, z) => 1.6 * Math.sin(z / 14) + .5 * Math.sin(x / 9 + z / 6)), r = car(id, 22, roll); let low = 9, tip = 1; go(r, 900, x => ({ throttle: x.speedKmh < 90 ? .6 : .1, steer: Math.sin(x.pos.z / 40) * .3, feel: 'rally' }), roll, x => { low = Math.min(low, x.pos.y - roll.heightAt(x.pos.x, x.pos.z)); tip = Math.min(tip, upY(x)); }); want(low > .15 && tip > .7, `${id} rolling road ${low.toFixed(2)} ${tip.toFixed(2)}`);
  const ramp = shape((x, z) => z < 40 ? 0 : z < 58 ? (z - 40) ** 2 * .0055 : 0, 'dirt'), j = car(id, 28, ramp); let air = 0, high = 0, flip = 1; go(j, 300, { throttle: .3 }, ramp, x => { if (x.airborne) air += DT; high = Math.max(high, x.pos.y); flip = Math.min(flip, upY(x)); }); console.log(`${id}: jump ${air.toFixed(2)} s in the air, ${high.toFixed(1)} m high, lands at up ${flip.toFixed(2)}, then ${j.speedKmh.toFixed(0)} km/h, slip ${slip(j).toFixed(1)}`);
  want(air > .3 && flip > .6 && !j.airborne && Math.abs(slip(j)) < 6 && speed(j) > 15, id + ' jump');
}

// Hands-on-everything noise: random inputs on random ground never break it.
{ let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, kinds = Object.keys(SURFACES), wild = { ...shape((x, z) => 2 * Math.sin(x / 11) * Math.cos(z / 13)), surfaceAt: (x, z) => kinds[Math.abs(Math.floor(x / 9) + Math.floor(z / 7)) % kinds.length] };
  for (const feel of Object.keys(FEELS)) for (const id of IDS) { const c = car(id, 20, wild); let inp = {}, out = 0; go(c, 3600, (x, i) => { if (i % 20 === 0) inp = { throttle: rnd() > .3 ? rnd() : 0, brake: rnd() > .75 ? rnd() : 0, steer: rnd() * 2 - 1, handbrake: rnd() > .9, keyboard: rnd() > .5, feel, assists: { tcs: rnd() > .5, stability: rnd() > .5, abs: rnd() > .5 } }; return inp; }, wild, x => { if (upY(x) < 0) out++; want(Math.abs(x.pos.y - wild.heightAt(x.pos.x, x.pos.z)) < 12, feel + id + ' left the world'); }); want(out < 180, `${feel} ${id} upside down for ${out} steps`); } }

// Knocked backwards with the engine in gear, a car slows down. (It used to speed up by itself.)
for (const id of IDS) { const p = flat(), c = car(id, 0, p); c.vel.z = -8; for (const w of c.wheels) w.omega = -8 / c.spec.wheelRadius; let most = 0; go(c, 600, {}, p, x => most = Math.max(most, speed(x))); want(most < 8.2 && speed(c) < 5, `${id} rolls backwards ${speed(c).toFixed(1)} m/s after 10 s`); }

{ const p = flat(), c = car('svj', 20, p); const t = performance.now(); for (let i = 0; i < 30000; i++) step(c, { steer: Math.sin(i / 50), throttle: .6 }, p, DT); console.log(`cost ${((performance.now() - t) / 30000 * 1000).toFixed(0)} microseconds a step`); }
if (bad.length) { console.log('\nFAILED\n' + [...new Set(bad)].join('\n')); process.exitCode = 1; } else console.log('all cars passed');
