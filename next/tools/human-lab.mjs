// node next/tools/human-lab.mjs [feel ...]   A person, not a machine, tries to slide round the real roads: looks ahead, reacts 0.15 s late, moves the thumb
// at a human speed with some shake, yanks the handbrake into corners and countersteers by instinct. Reports how it went.
import { createCar, step, resetCar } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { PLACES } from './medals.mjs';
const DT = 1 / 60, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// counter = how much of the slide the thumb steers against by itself; keys = keyboard
export function drive(place, id, feel, { counter = .9, seed = 1, secs = 75, keys = false, pace = 1, trace } = {}) {
  let s = seed * 7919; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, L = place.centerline, W = place.halfWidth || 5, c = createCar(CARS[id], place.start), hist = []; let st = 0, th = 0, hb = 0, wob = 0, i0 = 0;
  const o = { off: 0, spins: 0, resets: 0, slide: 0, clean: 0, slides: 0, jerk: 0, dist: 0, n: 0, reach: 0 }; let was = false, spun = 0, stuck = 0, good = 0, inSlide = 0, turnT = 9;
  for (let t = 0; t < secs * 60; t++) {
    const near = place.nearest(c.pos.x, c.pos.z, c.s), i = near.i ?? 0, p = L[i], v = Math.hypot(c.vel.x, c.vel.z), h = wrap(2 * Math.atan2(c.quat.y, c.quat.w)), go = Math.atan2(c.vel.x, c.vel.z), b = v > 3 ? wrap(go - h) : 0;
    const at = d => L[Math.min(L.length - 1, i + Math.round(d / 2)) % L.length], seen = at(8 + v * .75), far = at(12 + v * 1.7); const want = wrap(Math.atan2(seen.x - c.pos.x, seen.z - c.pos.z) - (v > 4 ? go : h)), bend = Math.abs(wrap(Math.atan2(far.dirX, far.dirZ) - Math.atan2(p.dirX, p.dirZ)));
    hist.push({ want, b, bend, v }); const e = hist[Math.max(0, hist.length - 10)]; // what the eyes saw 0.15 s ago
    wob += (-wob * 3 + (rnd() - .5) * 9) * DT; const target = clamp(-e.want * 2.6 - e.b * counter + wob * .25, -1, 1), limit = pace * Math.max(11, 26 - e.bend * 13);
    turnT += DT; if (e.bend > .45 && e.v > 13 && turnT > 3.5 && Math.abs(e.b) < .15 && Math.sign(-e.want) === Math.sign(target)) { hb = .4; turnT = 0; } hb -= DT;
    const gas = hb > 0 ? 0 : e.v > limit + 2 ? 0 : clamp(.45 + (limit - e.v) * .12 + Math.abs(e.b) * .5, 0, 1), foot = e.v > limit + 5 ? .6 : 0;
    st += clamp((keys ? Math.abs(target) > .28 ? Math.sign(target) : 0 : target) - st, -.12, .12); th += clamp(gas - th, -.15, .15);
    step(c, { gamepad: !keys, keyboard: keys, steer: st, throttle: th, brake: foot, handbrake: hb > 0, feel, assists: { abs: true } }, place, DT); place.contain(c); c.s = near.s;
    const B = Math.abs(b) * 57.3, dist = Math.hypot(c.pos.x - p.x, c.pos.z - p.z), out = dist > W + 1; o.n++; if (out) o.off++; if (v > 4 && B > 10) { o.slide++; if (!out && B < 65) o.clean++; } if (B > 10 && v > 4 && !was) o.slides++; was = B > (was ? 6 : 10); if (B > 95 && v > 5) { if (!spun) o.spins++; spun = 60; } else if (spun) spun--; o.jerk += Math.abs(c.angVel.y); o.reach = Math.max(o.reach, near.s || 0); stuck = v < 2 && t > 200 ? stuck + 1 : 0; if (stuck > 90 || dist > 28) { resetCar(c, place); o.resets++; stuck = 0; }
    trace?.(t / 60, b * 57.3, st, th, hb > 0, v * 3.6, dist, out);
  }
  return o;
}
if (process.argv[1]?.endsWith('human-lab.mjs')) { const feels = process.argv.slice(2).length ? process.argv.slice(2) : ['drift', 'drift2', 'rally'], roads = PLACES.filter(p => ['akagi', 'desert', 'momiji', 'houston'].includes(p.id) || /dallas|circuit/.test(p.routes[0].id));
  for (const [who, opt] of [['pad, countersteers', { counter: .9 }], ['pad, countersteers hard', { counter: 1.8 }], ['pad, no countersteer', { counter: 0 }], ['keyboard', { counter: .9, keys: true }]]) for (const f of feels) { const sum = {}; let k = 0; for (const p of roads.slice(0, 5)) for (const id of ['gt', 'm4', 'suzume']) { const r = drive(p, id, f, { ...opt, seed: ++k }); for (const x in r) sum[x] = (sum[x] || 0) + r[x]; }
    console.log(who.padEnd(24), f.padEnd(8), `off road ${(sum.off / sum.n * 100).toFixed(0)}%`.padEnd(14), `resets ${sum.resets}`.padEnd(12), `spins ${sum.spins}`.padEnd(11), `sliding ${(sum.slide / sum.n * 100).toFixed(0)}%, clean ${(sum.clean / Math.max(1, sum.slide) * 100).toFixed(0)}%`.padEnd(27), `twitch ${(sum.jerk / sum.n).toFixed(2)}`, ` metres ${Math.round(sum.reach / k)}`); } }
