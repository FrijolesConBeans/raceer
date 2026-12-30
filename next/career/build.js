// One car, built: the factory chassis from drive/houston.js, then each fitted thing on top, always from stock and always in the same order. No thing knows about
// another, so any mix works and taking one off takes away exactly what it gave. CAREER.md has the table of what every option changes.
//   build(id, { parts: { engine: 0..3, ... }, kinds: { tires, springs, diff }, look, engine: a swap, drive: a conversion }) -> a spec for createCar()
import { houstonCar } from '../drive/houston.js';
import { lookOption } from '../cars/custom-options.js';
import { NITROUS } from './street-catalog.js';
import { applyEngine, applyDrive, partProblem } from './swaps.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), times = (list, k) => list.map((x, i) => x * (Array.isArray(k) ? k[i] : k));
const G = 9.81, REST = .10; // how far the springs are pressed in at rest (drive/index.js)

// ---- what each KIND of piece is like. Two numbers are front and rear.
// grip: of the compound. peak: slip it needs to get there. tail: how sharply it lets go after. loose: on grass, dirt and gravel.
export const TIRES = {
  stock: {},
  street: { grip: [1.025, 1.03] },
  rally: { grip: [.97, .975], peak: [1.12, 1.15], tail: [.65, .65], loose: 1.22 },
  drift: { grip: [1.02, .95], peak: [1, 1.12], tail: [1, .5] },
  grip: { grip: [1.065, 1.1], peak: [.93, .92], tail: [1.25, 1.3], loose: .9, drag: .012 },
};
// angle: how much further the front wheels turn against a slide (rad). caster: how much of a slide the wheels follow by themselves, holding the stick and letting go.
// springs and bars: how it rolls, turns in and rides. A stiff rear bar loosens the tail, a stiff front one calms it.
export const SPRINGS = {
  stock: {},
  street: { k: [1.12, 1.12], arb: [1.25, 1.2], damp: 1.12 },
  rally: { k: [.86, .86], arb: [.7, .75], damp: 1.08 },
  drift: { k: [1.2, 1.12], arb: [.95, 1.7], damp: 1.12, angle: .26, caster: [.62, .92] },
  grip: { k: [1.38, 1.38], arb: [1.75, 1.6], damp: 1.3 },
};
// see step() in drive/index.js: pre Nm always there, then the share of the axle's torque it can move across on the gas and off it
export const DIFFS = {
  stock: null, // the car's own
  street: { pre: 45, power: .24, coast: .14 },
  rally: { pre: 110, power: .5, coast: 1 },
  drift: { pre: 420, power: 1, coast: 1 },
  grip: { pre: 20, power: .42, coast: 0 },
};
// ---- what each STEP of a part does. Index 0 is stock.
export const TURBO = [null, { gain: .08, from: .26, full: .44, lag: .30, low: .015 }, { gain: .15, from: .33, full: .55, lag: .55, low: .035 }, { gain: .23, from: .42, full: .68, lag: .90, low: .06 }]; // from, full: share of the redline
export const BLOWER = [0, .07, .12, .17]; // most of it from low revs, there at once; at the top it eats its own power, and it weighs something
export const CAM = { low: .035, high: .035, revs: .014 };
export const GEARBOX = { shift: [1, .8, .6, .38], final: [1, 1.045, 1.09, 1.14], eff: .012, close: .005 };
export const RUBBER = [[1, 1], [1.022, 1.03], [1.04, 1.054], [1.054, 1.074]]; // wider tires, the rear ones most, and less gained each time
export const BRAKES = { force: .08, quick: .16, light: .035, rear: .008 }; // light: keeps a light press as gentle as before
export const DAMPERS = { damp: .2, arb: .07, k: .025 };
export const LIGHT = .03;
// ---- body pieces that do something: downforce front and rear (N for every (m/s)2) and drag (m2). The rest of the looks are only looks.
export const AERO = {
  spoiler: { lip: [0, .07, .004], duck: [0, .12, .008], street: [0, .32, .03], gt: [0, .72, .075] },
  splitter: { street: [.09, 0, .004], race: [.36, 0, .022] },
  canards: { street: [.05, 0, .006], race: [.11, 0, .014] },
  diffuser: { street: [0, .06, -.004], race: [0, .18, -.006] },
};
export const FUNCTIONAL = ['ride', ...Object.keys(AERO)]; // look slots that also change the driving

const steps = {
  engine: (c, t) => { c.torque *= 1 + .05 * t; },
  blower(c, t) { c.tq = c.tq.map((q, i) => q * (1 + BLOWER[t] * clamp(1.6 - 1.05 * (c.rpm[i] / c.redline - .3) / .7, .5, 1.6))); c.mass += 14 + 5 * t; c.blown = true; },
  turbo(c, t) { const T = TURBO[t]; c.turbo = { gain: T.gain, from: T.from * c.redline, full: T.full * c.redline, lag: T.lag }; c.tq = c.tq.map((q, i) => q * (1 - T.low * clamp(1 - (c.rpm[i] / c.redline - .3) / .25, 0, 1))); },
  cam(c, t) { c.tq = c.tq.map((q, i) => { const r = c.rpm[i] / c.redline; return q * (1 - CAM.low * t * clamp(1 - (r - .3) / .3, 0, 1) + CAM.high * t * clamp((r - .6) / .25, 0, 1)); }); c.rpm = c.rpm.map(r => r > .6 * c.redline ? r * (1 + CAM.revs * t) : r); c.redline *= 1 + CAM.revs * t; c.cam = t; },
  gearbox(c, t) { const n = c.gears.length - 1; c.gears = c.gears.map((g, i) => g * (1 + GEARBOX.close * t * (1 - i / n))); c.final *= GEARBOX.final[t]; c.shift *= GEARBOX.shift[t]; c.eff *= 1 + GEARBOX.eff * t; },
  tyres(c, t) { c.mu = times(c.mu, RUBBER[t]); },
  brakes(c, t) { c.brake *= 1 + BRAKES.force * t; c.pedal = { power: 1 + BRAKES.light * t, rate: 1 + BRAKES.quick * t }; c.bias -= BRAKES.rear * t; },
  suspension(c, t) { spring(c, [1 + DAMPERS.k * t, 1 + DAMPERS.k * t]); c.arb = times(c.arb, 1 + DAMPERS.arb * t); c.bump *= 1 + DAMPERS.damp * t; c.rebound *= 1 + DAMPERS.damp * t; },
  weight(c, t) { heavier(c, -LIGHT * t * c.mass, null); },
  nitrous(c, t) { c.nitrous = { ...NITROUS[t] }; },
};
export const PART_KEYS = Object.keys(steps);

// Stiffer springs set so that the car still sits where it did: pre is what they carry less (or more) of at rest.
function spring(c, by) { by.forEach((s, i) => { c.pre[i] -= c.k[i] * (s - 1) * REST; c.k[i] *= s; }); }
// dm kg more (or less) at `at` metres in front of the middle of the car, or spread over all of it. The springs follow each axle's load, so the ride height stays.
export function heavier(c, dm, at) {
  const was = c.mass, wf = c.wf, now = was + dm;
  if (at === null) for (const k of ['Ixx', 'Iyy', 'Izz']) c[k] *= now / was;
  else { const shift = dm * at / now; c.wf = clamp((c.wheelbase * wf * was + dm * (at + c.wheelbase * wf)) / now / c.wheelbase, .3, .7); const I = dm * at * at - now * shift * shift; c.Iyy += I; c.Ixx += I; c.Izz *= 1 + dm / was * .3; }
  const load = [now * c.wf / (was * wf), now * (1 - c.wf) / (was * (1 - wf))]; c.k = times(c.k, load); c.pre = times(c.pre, load); c.arb = times(c.arb, load); c.bump *= now / was; c.rebound *= now / was; c.mass = now;
}

export function build(id, { parts = {}, kinds = {}, look = {}, engine, drive } = {}) {
  const from = houstonCar(id), c = { ...from, tq: [...from.tq], rpm: [...from.rpm], gears: [...from.gears], mu: [...from.mu], ap: [...from.ap], tail: [...from.tail], k: [...from.k], arb: [...from.arb], aero: [...(from.aero || [0, 0])], diff: { ...from.diff }, pre: [...from.pre] };
  applyEngine(c, id, engine); applyDrive(c, id, drive);
  for (const key of PART_KEYS) { const t = parts[key] || 0; if (t && !(key === 'blower' && parts.turbo) && !partProblem(id, engine, key)) steps[key](c, t); }
  const tire = TIRES[kinds.tires] || {}, springs = SPRINGS[kinds.springs] || {}, diff = DIFFS[kinds.diff];
  if (tire.grip) c.mu = times(c.mu, tire.grip); if (tire.peak) { c.ap = times(c.ap, tire.peak); c.kp *= tire.peak[1]; } if (tire.tail) c.tail = times(c.tail, tire.tail); if (tire.loose) c.loose = tire.loose; if (tire.drag) c.cdA += tire.drag;
  if (springs.k) { spring(c, springs.k); c.arb = times(c.arb, springs.arb); c.bump *= springs.damp; c.rebound *= springs.damp; if (springs.angle) { c.angle = springs.angle; c.caster = springs.caster; } }
  if (diff) c.diff = { ...diff };
  for (const slot in AERO) { const a = AERO[slot][look[slot]]; if (a) { c.aero[0] += a[0]; c.aero[1] += a[1]; c.cdA += a[2]; } }
  c.drop = lookOption('ride', look.ride)?.drop || 0; // the body really sits there: the weight is lower and there is less room before the bump stops
  return c;
}

// The engine with its boost up, as a plain curve: for power, top speed and class.
export function atBoost(spec) {
  const T = spec.turbo; if (!T) return spec; const { turbo, ...rest } = spec;
  return { ...rest, tq: spec.tq.map((q, i) => q * (1 + T.gain * clamp((spec.rpm[i] - T.from) / (T.full - T.from), 0, 1))) };
}
