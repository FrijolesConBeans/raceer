// node next/tools/vr-lab.mjs   A person in a headset drives the real roads: sees 0.2 s late, two hands that need time to turn a wheel and shake, a trigger pressed in steps, and
// real-life habits: steers into a slide by turning the wheel as far as in a real car. Compares the VR driving settings. Spins = over 95 degrees sideways.
import { createCar, step, resetCar } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { houstonCar } from '../drive/houston.js';
import { PLACES } from './medals.mjs';
import { steer, gas, END } from '../core/vr-steer.js';
const DT = 1 / 60, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function drive(place, spec, feel, kind, assists, { seed = 1, secs = 80, pace = 1, bold = 1 } = {}) {
  let s = seed * 7919; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, L = place.centerline, W = place.halfWidth || 5, c = createCar(spec, place.start), hist = []; let hand = 0, st = 0, finger = 0, wob = 0, spun = 0, stuck = 0, slid = false;
  const o = { spins: 0, slides: 0, off: 0, km: 0, n: 0, wide: 0, top: 0 };
  for (let t = 0; t < secs * 60; t++) {
    const i = place.nearest(c.pos.x, c.pos.z, c.s).i ?? 0, p = L[i], v = Math.hypot(c.vel.x, c.vel.z), h = wrap(2 * Math.atan2(c.quat.y, c.quat.w)), go = Math.atan2(c.vel.x, c.vel.z), b = v > 3 ? wrap(go - h) : 0, at = d => L[Math.min(L.length - 1, i + Math.round(d / 2)) % L.length], seen = at(9 + v * .85), far = at(12 + v * 1.8);
    hist.push({ want: wrap(Math.atan2(seen.x - c.pos.x, seen.z - c.pos.z) - (v > 4 ? go : h)), b, v, bend: Math.abs(wrap(Math.atan2(far.dirX, far.dirZ) - Math.atan2(p.dirX, p.dirZ))) }); const e = hist[Math.max(0, hist.length - 13)];
    wob += (-wob * 3 + (rnd() - .5) * 9) * DT; const target = clamp((-e.want * 5.5 - e.b * 4.5) + wob * .12, -END[kind], END[kind]); // the wheel, not a stick: radians of turn
    hand += clamp((target - hand) * .3, -7.5 * DT, 7.5 * DT); st = steer(hand + (rnd() - .5) * .03, v * 3.6, kind, st, DT);
    const limit = pace * Math.max(9, 25 - e.bend * 14), press = e.v > limit + 1 ? 0 : clamp(.35 + (limit - e.v) * .16 * bold, 0, 1); if (t % 9 === 0) finger = Math.round(press * 4) / 4;
    step(c, { gamepad: true, steer: st, throttle: gas(finger, kind), brake: e.v > limit + 4 ? .7 : 0, handbrake: false, feel, assists }, place, DT); place.contain(c); c.s = place.nearest(c.pos.x, c.pos.z, c.s).s;
    const B = Math.abs(b) * 57.3; o.n++; o.km += v * DT / 1000; if (Math.hypot(c.pos.x - p.x, c.pos.z - p.z) > W + 1) o.off++; if (v > 4 && B > 12 && !slid) o.slides++; slid = B > (slid ? 6 : 12); if (B > 95 && v > 4) { if (!spun) o.spins++; spun = 60; } else if (spun) spun--;
    stuck = v < 1.5 && t > 120 ? stuck + 1 : 0; if (stuck > 90) { resetCar(c, place); stuck = 0; hand = 0; }
  }
  return o;
}
if (process.argv[1]?.endsWith('vr-lab.mjs')) {
  const OFF = { tcs: false, stability: false, abs: true }, ON = { tcs: true, stability: true, abs: true }, want = ['akagi', 'momiji', 'desert', 'houston'], roads = [...want.map(id => PLACES.find(p => p.id === id && p.id !== 'houston')).filter(Boolean), PLACES.find(p => p.id === 'houston')];
  for (const [name, kind, help] of [['before: quick wheel, no help', 'quick', OFF], ['only the help', 'quick', ON], ['only the wheel', 'real', OFF], ['realistic: both', 'real', ON]]) for (const road of roads) {
    const sum = {}; let k = 0; for (const car of ['gt', 'kaze', 'mustang', 'm4']) for (const seed of [1, 2]) { const city = road.id === 'houston', r = drive(road, city ? houstonCar(car) : CARS[car], city ? 'houston' : 'rally', kind, help, { seed }); for (const x in r) sum[x] = (sum[x] || 0) + r[x]; k++; }
    console.log(name.padEnd(30), road.id.padEnd(9), 'spins per 10 min', (sum.spins / (k * 80 / 600)).toFixed(1).padStart(5), ' slides per km', (sum.slides / sum.km).toFixed(2).padStart(5), ' off road', (sum.off / sum.n * 100).toFixed(1).padStart(5) + '%', ' km/h', (sum.km / (k * 80 / 3600)).toFixed(0));
  }
}
