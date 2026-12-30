// node next/tools/houston-lab.mjs [case ...]   How a car behaves on real Houston roads, with every input and what the tyres did with it. LOG=file.csv keeps the whole trace.
// The driver follows the racing line with a stick that moves at a thumb's pace; the trigger follows the case. Same start every time, so any two builds or settings can be compared.
import { writeFileSync } from 'node:fs';
import { createPlace } from '../places/houston.js';
import { racingLine, locate } from '../race/line.js';
import { createCar, step } from '../drive/index.js';
import { houstonCar } from '../drive/houston.js';
import { CARS } from '../drive/cars.js';
const DT = 1 / 60, DEG = 180 / Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const city = createPlace();
// where = metres along the racing line where the run starts, bend = where the corner begins and ends
export const SPOTS = { broad: { route: 'chartres', where: 1375, bend: [1431, 1501], name: 'Chartres Street, 32 m left' }, right: { route: 'sprint', where: 612, bend: [670, 746], name: 'Sprint, 27 m right' }, tight: { route: 'market', where: 1225, bend: [1289, 1334], name: 'Market, 11 m intersection' }, straight: { route: 'congress', where: 760, bend: [760, 1400], name: 'Congress Street' } };
export const OFF = { tcs: false, stability: false, abs: true }, ON = { tcs: true, stability: true, abs: true };
export const headingOf = q => Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y));
export const slip = c => { const v = Math.hypot(c.vel.x, c.vel.z); return v < 2 ? 0 : wrap(Math.atan2(c.vel.x, c.vel.z) - headingOf(c.quat)) * DEG; }; // + = nose right of travel

// kmh = speed at the start. drive({ t, s, v, line, beta, inBend, car }) gives { throttle, brake, steer } ; without steer the thumb follows the line.
export function run(spec, spot, { kmh = 50, secs = 9, assists = OFF, feel = 'street', drive, reaction = .2, device = { gamepad: true } }) {
  const P = city.route(SPOTS[spot].route), L = racingLine(P, !!P.routes[0].laps), S = SPOTS[spot], i0 = L.s.findIndex(s => s >= S.where), h0 = Math.atan2(L.dx[i0], L.dz[i0]);
  const car = createCar(spec, { pos: { x: L.x[i0], y: P.heightAt(L.x[i0], L.z[i0]) + .63, z: L.z[i0] }, heading: h0 }); for (let i = 0; i < 90; i++) step(car, { handbrake: true, feel }, P, DT);
  const V0 = kmh / 3.6; car.vel.x = Math.sin(h0) * V0; car.vel.z = Math.cos(h0) * V0; car._g = 1; for (const w of car.wheels) w.omega = V0 / spec.wheelRadius; while (car._g < spec.gears.length && V0 / spec.wheelRadius * spec.gears[car._g - 1] * spec.final * 9.55 > spec.redline * .72) car._g++;
  let at = null, thumb = 0; const log = [], seen = [];
  for (let t = 0; t < secs; t += DT) {
    at = locate(L, car.pos, at); const v = Math.hypot(car.vel.x, car.vel.z), ahead = L.w(at.i + Math.round((2 + v * .18) / 2)), go = Math.atan2(car.vel.x, car.vel.z), off = at.lat, reach = 6 + v * .34;
    const k = L.k[ahead] - clamp(off, -5, 5) / (reach * reach) + 1.5 * wrap(Math.atan2(L.dx[at.i], L.dz[at.i]) - go) / reach, line = -Math.sign(k) * clamp(Math.abs(k) * v * v / (spec.mu[0] * 1.1 * .97 * 9.81), 0, 1);
    seen.push(slip(car)); const beta = seen[Math.max(0, seen.length - 1 - Math.round(reaction * 60))]; // what the player reacts to is already a moment old
    const u = drive({ t, s: at.s, v, line, beta, lat: off, inBend: at.s >= S.bend[0] && at.s <= S.bend[1], after: at.s > S.bend[1], car, log }); thumb += clamp((u.steer ?? line) - thumb, -9 * DT, 9 * DT);
    const inp = { ...device, feel, assists, throttle: u.throttle || 0, brake: u.brake || 0, steer: thumb, handbrake: !!u.handbrake }; step(car, inp, P, DT); const W = car.wheels, hit = P.contain(car) || 0;
    log.push({ t, s: at.s, lat: off, v: v * 3.6, stick: thumb, gas: inp.throttle, gear: car.gear, rpm: car.rpm, slipL: W[2].slipRatio, slipR: W[3].slipRatio, wL: W[2].omega, wR: W[3].omega, front: W[0].slipAngle * DEG, rear: W[2].slipAngle * DEG, beta: slip(car), yaw: car.angVel.y, wheel: car.steerAngle * DEG, hit, assist: assists.tcs || assists.stability ? 1 : 0, inBend: at.s >= S.bend[0] && at.s <= S.bend[1] });
  }
  return log;
}
export const most = (l, f) => l.reduce((m, x) => Math.max(m, Math.abs(f(x))), 0);
// How often the thumb changes direction by more than a tenth: sawing at the stick.
export const sawing = l => { let n = 0, dir = 0, turn = l[0]?.stick || 0; for (const x of l) { const d = x.stick - turn; if (Math.abs(d) > .1 && Math.sign(d) !== dir) { n++; dir = Math.sign(d); turn = x.stick; } else if (dir && Math.sign(d) === dir) turn = x.stick; } return n; };
export const facts = l => { const wall = l.findIndex(x => x.hit > .3); if (wall > 0) l = l.slice(0, wall); const i = l.findIndex(x => x.inBend), b = l.slice(i), on = b.slice(20, 80), g = x => Math.abs(x.yaw) * x.v / 3.6 / 9.81, tail = b.slice(-60); return { mph: +(b[0].v * .6214).toFixed(0), g: +(on.reduce((a, x) => a + g(x), 0) / on.length).toFixed(2), slide: +most(b, x => x.beta).toFixed(0), spin: +most(b, x => Math.max(x.slipL, x.slipR)).toFixed(2), saw: sawing(b), spun: most(b, x => x.beta) > 90, end: +most(tail, x => x.beta).toFixed(0), ...(wall > 0 && { wall: +l.at(-1).t.toFixed(1) }) }; };

// The three uses of the right trigger that matter most to Gus, in the same bend. The stick is held, not steered from moment to moment: `hold` is how far.
const cruise = (x, most = .5) => clamp(.2 + (x.car._want - x.v) * .15, 0, most), over = x => -SIGN * x.beta; // over = degrees of oversteer
export const CASES = {
  // One steady trigger and one held stick all through the bend.
  steady: { secs: 7, hold: .6, drive(x) { const M = x.car._mem ??= {}; if (x.inBend) M.t ??= x.t; const on = M.t !== undefined && x.t - M.t > .55; return { throttle: cruise(x), steer: on ? -SIGN * this.hold : M.t !== undefined ? -SIGN * .12 : undefined }; } },
  // In too fast with the stick at the stop, then off the gas: it should run wide first and tuck in after.
  fast: { secs: 6, hold: 1, drive(x) { const M = x.car._mem ??= {}; if (x.inBend) M.t ??= x.t; const since = M.t === undefined ? 0 : x.t - M.t; return { throttle: since > 1 ? 0 : .45, steer: M.t === undefined ? undefined : -SIGN }; } },
  // Rolls the gas in, feels the rear go, balances it on the trigger and the stick, then lets it come straight and unwinds.
  roll: { secs: 10, hold: .72, drive(x) {
    const M = x.car._mem ??= { gas: 0, seen: [] }, o = over(x); M.seen.push(o); const rate = (o - (M.seen.at(-7) ?? o)) / .1; if (x.inBend) M.t ??= x.t; const since = M.t === undefined ? 0 : x.t - M.t; if (since > .4 && o > 7) M.out ??= x.t; const done = M.out && x.t - M.out > 1.8;
    const ask = M.t === undefined ? cruise(x) : !M.out ? Math.min(1, .25 + since * .5) : done ? .15 : clamp(.42 - (o - 14) * .03 - rate * .004, 0, .8); M.gas += clamp(ask - M.gas, -7 * DT, 3 * DT);
    return { throttle: M.gas, steer: M.t === undefined ? undefined : !M.out ? -SIGN * this.hold : SIGN * clamp((o - (done ? 0 : 9)) * .035 + rate * .009 - (done ? 0 : .12), -.6, 1) }; } },
  // Pins it where the rear tyres are already busy, and does nothing about what follows.
  pin: { secs: 8, hold: .85, drive(x) { const M = x.car._mem ??= {}; if (x.inBend) M.t ??= x.t; const since = M.t === undefined ? 0 : x.t - M.t; return { throttle: since > .7 ? 1 : cruise(x), steer: M.t === undefined ? undefined : -SIGN * this.hold }; } },
};
let SIGN = 1; // + = a left bend
export function trigger(spec, name, { spot = 'broad', kmh = { steady: 52, fast: 82, roll: 56, pin: 60 }[name], assists = OFF, feel, low = 2, ...more } = {}) {
  SIGN = spot === 'right' ? -1 : 1; const C = CASES[name]; let first = true;
  return run(spec, spot, { kmh, secs: C.secs, assists, feel, ...more, drive: x => { if (first) { x.car._want = kmh / 3.6; first = false; } if (name !== 'steady' && name !== 'fast' && x.t < 1.2) x.car._g = low; return C.drive(x); } });
}
export const torquey = id => { const s = houstonCar(id); return { ...s, torque: s.torque * 1.7 }; }; // the high-torque test build

if (process.argv[1]?.endsWith('houston-lab.mjs')) {
  const sets = [['now, Street', CARS.gt], ['now, Street +70% torque', { ...CARS.gt, torque: CARS.gt.torque * 1.7 }], ['Houston', houstonCar('gt')], ['Houston +70% torque', torquey('gt')]]; let csv = '';
  for (const spot of ['broad', 'right']) for (const name of Object.keys(CASES)) { console.log(`\n${SPOTS[spot].name}: ${name}`); for (const [label, spec] of sets) for (const [a, assists] of [['off', OFF], ['on', ON]]) { const l = trigger(spec, name, { spot, assists }); console.log(' ', label.padEnd(26), 'assists ' + a.padEnd(4), JSON.stringify(facts(l))); if (process.env.LOG) for (const x of l) csv += [spot, name, label, a, ...Object.values(x).map(v => typeof v === 'number' ? +v.toFixed(3) : v)].join(',') + '\n'; } }
  // Straight line: brake pressure against the trigger, and how the C5 answers a light touch.
  console.log('\nbraking from 60 mph, g at 10 / 20 / 35 / 50 / 100% trigger'); for (const id of ['gt', 'c5', 'm4', 'charger']) for (const [label, spec] of [['now', CARS[id]], ['Houston', houstonCar(id)]]) console.log(' ', id.padEnd(8), label.padEnd(8), [.1, .2, .35, .5, 1].map(b => { const l = run(spec, 'straight', { kmh: 97, secs: 1.6, drive: x => ({ brake: x.t > .3 ? b : 0 }) }); return ((l.at(-40).v - l.at(-10).v) / 3.6 / .5 / 9.81).toFixed(2); }).join('  '));
  if (process.env.LOG) writeFileSync(process.env.LOG, 'spot,case,car,assists,t,s,lat,kmh,stick,gas,gear,rpm,slipL,slipR,wL,wR,front,rear,beta,yaw,wheel,hit,assist,inBend\n' + csv);
}
