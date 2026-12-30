// Houston's own cars: the same chassis as in cars.js, driven by the spec's own numbers instead of a feel (see HOUSTON in index.js).
// Each car keeps a character of its own from the factory. Parts, swaps and body pieces are added on top by career/build.js.
import { CARS } from './cars.js';

// tail  = grip lost past the peak, front and rear: more lets go harder.   diff = see step() in index.js.   shift = seconds without drive in a gear change.
// aero  = downforce over the front and rear axle, N for every (m/s)2.
const OPEN = { pre: 12, power: .05, coast: .04 }, VISCOUS = { pre: 35, power: .16, coast: .10 }, CLUTCH = { pre: 60, power: .32, coast: .20 };
const base = { tail: [.15, .18], diff: VISCOUS, shift: .2 };
export const CHARACTER = {
  gt: {},
  kaze: { diff: OPEN, shift: .22 },
  // Light over the nose, big torque and wide tires: quick, and honest until the gas is pinned.
  c5: { diff: CLUTCH, shift: .21, tail: [.15, .19] },
  m4: { diff: CLUTCH, shift: .09, tail: [.16, .20] },
  // Mid engine, all-wheel drive. Its Street numbers (cars.js, own) are not used here: 30% of the drive really goes to the front.
  svj: { diff: CLUTCH, shift: .07, tail: [.16, .20], aero: [.16, .26] },
  a80: { diff: CLUTCH, shift: .2 },
  suzume: { diff: VISCOUS, shift: .17, tail: [.14, .14] },
  tsubame: { diff: CLUTCH, shift: .12, tail: [.15, .22], aero: [.04, .12] },
  // Soft, heavy and old: rolls, takes its time, and lets go early but slowly.
  charger: { diff: OPEN, shift: .3, tail: [.12, .12] },
  mustang: { diff: VISCOUS, shift: .23, tail: [.14, .13] },
  jeep: { diff: VISCOUS, shift: .16, tail: [.13, .13] },
};
const made = new Map();
export function houstonCar(id) { // the factory car. Always the same object: build on a copy
  if (!made.has(id)) { const { own, ...car } = CARS[id]; made.set(id, Object.freeze({ ...base, ...car, ...CHARACTER[id], houston: true, stock: id })); }
  return made.get(id);
}
