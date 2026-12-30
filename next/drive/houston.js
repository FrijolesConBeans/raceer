// Houston's own cars: the same chassis as in cars.js, driven by the spec's own numbers instead of a feel (see HOUSTON in index.js).
// Each car keeps a character of its own from the factory. Parts, swaps and body pieces are added on top by career/build.js.
import { CARS } from './cars.js';

// tail  = grip lost past the peak, front and rear: more lets go harder.   diff = see step() in index.js.   shift = seconds without drive in a gear change.
// chassis = this car's own springs (front, rear), bars and dampers against cars.js.   relax = metres a tire rolls before it holds: tall soft ones take longer.   hands, quick = how fast the front wheels move (rad/s) and how closely they follow the stick (24 = 1/24 s behind).
// aero  = downforce over the front and rear axle, N for every (m/s)2.
const OPEN = { pre: 12, power: .05, coast: .04 }, VISCOUS = { pre: 35, power: .16, coast: .10 }, CLUTCH = { pre: 60, power: .32, coast: .20 };
const base = { tail: [.15, .18], diff: VISCOUS, shift: .2 };
export const CHARACTER = {
  gt: {},
  // The 350Z's chassis with an open differential, softer springs and an older gearbox.
  kaze: { diff: OPEN, shift: .22, chassis: { k: [.86, .86], arb: [.8, .7], damp: .92 }, relax: .37, hands: 6.8, quick: 18 },
  // Light over the nose, big torque and wide tires: quick, and honest until the gas is pinned.
  c5: { diff: CLUTCH, shift: .21, tail: [.15, .19], chassis: { k: [.95, .9], arb: [.95, 1], damp: .95 }, relax: .3, quick: 21 },
  // Stiff, sharp and tightly damped; the short second gear and all that torque ask for a careful right foot.
  m4: { diff: CLUTCH, shift: .09, tail: [.16, .20], chassis: { k: [1.2, 1.2], arb: [1.2, 1.2], damp: 1.12 }, relax: .24, hands: 8.4, quick: 30 },
  // Mid engine, all-wheel drive. Its Street numbers (cars.js, own) are not used here: 30% of the drive really goes to the front.
  svj: { diff: CLUTCH, shift: .07, tail: [.16, .20], aero: [.16, .26], chassis: { k: [1.35, 1.35], arb: [1.3, 1.3], damp: 1.2 }, relax: .2, hands: 9.5, quick: 36 },
  // A heavy long-legged coupe: calm on turn-in, steady once it leans on its outside tires.
  a80: { diff: CLUTCH, shift: .2, chassis: { k: [.92, .9], arb: [.95, .85], damp: .97 }, relax: .36, hands: 6.6, quick: 16 },
  suzume: { diff: VISCOUS, shift: .17, tail: [.14, .14], chassis: { k: [1.05, 1.1], arb: [.85, 1.35], damp: 1.05 }, relax: .24, hands: 9, quick: 32 }, // light and darty, a stiff rear bar to help it round
  tsubame: { diff: CLUTCH, shift: .12, tail: [.15, .22], aero: [.04, .12], chassis: { k: [1.1, 1.15], arb: [1.1, 1], damp: 1.1 }, relax: .22, hands: 9, quick: 32 },
  // Soft, heavy and old: rolls, takes its time, and lets go early but slowly.
  charger: { diff: OPEN, shift: .3, tail: [.12, .12], chassis: { k: [.62, .62], arb: [.55, .5], damp: .72 }, relax: .55, hands: 4.6, quick: 9 },
  mustang: { diff: VISCOUS, shift: .23, tail: [.14, .13], chassis: { k: [.84, .8], arb: [.8, .7], damp: .85 }, relax: .42, hands: 5.8, quick: 13 },
  // More than two tons on tall tires: it leans, takes a moment, then grips.
  jeep: { diff: VISCOUS, shift: .16, tail: [.13, .13], chassis: { k: [.6, .6], arb: [.42, .42], damp: .7 }, relax: .52, hands: 5, quick: 10 },
};
const made = new Map();
export function houstonCar(id) { // the factory car. Always the same object: build on a copy
  if (!made.has(id)) {
    const { own, ...car } = CARS[id], { chassis = {}, ...mine } = CHARACTER[id], { k = [1, 1], arb = [1, 1], damp = 1 } = chassis;
    // pre: the springs start from a different length, so every car stands exactly as high as its model does (.10 = how far they are pressed in at rest)
    made.set(id, Object.freeze({ ...base, ...car, ...mine, k: car.k.map((x, i) => x * k[i]), arb: car.arb.map((x, i) => x * arb[i]), pre: car.k.map((x, i) => x * (1 - k[i]) * .10), bump: car.bump * damp, rebound: car.rebound * damp, houston: true, stock: id }));
  }
  return made.get(id);
}
