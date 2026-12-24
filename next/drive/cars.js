// The cars as plain numbers: no code, no looks. Masses include a driver. Order is front, rear where there are two values.
// mu is measured on damp tarmac, the surface everything is tuned on (see SURFACES in index.js).
const gt = {
  id: 'gt', name: '350Z', dims: [4.3, 2.1, 1.4], wheelbase: 2.486, track: 1.67, wf: .536, wheelRadius: .377, // m; wf = share of the weight on the front wheels
  mass: 1480, Ixx: 2150, Iyy: 2380, Izz: 560,        // kg, kg m2 (pitch, yaw, roll)
  k: [38500, 34100], bump: 2300, rebound: 3900, arb: [21000, 9500],
  torque: 371, rpm: [900, 2000, 3000, 4000, 4800, 5600, 6200, 6600, 7000], tq: [.62, .8, .9, .97, 1, .96, .89, .82, .55],
  redline: 6600, gears: [3.794, 2.324, 1.624, 1.271, 1, .794], reverse: 3.446, final: 4.08, // final scaled to the model's taller wheel
  Iw: 1.25, Ie: .16, eff: .9, lsd: 95, lsdMax: 520,  // wheel and engine inertia: revs take time to build, so breakaway is progressive
  push: 1,                                           // share of the feel's extra push: less for strong engines, which never run out of it
  front: 0,                                          // share of the drive that goes to the front wheels
  mu: [1.03, 1.075], ap: [.165, .15], kp: .115, sens: 2.8e-5, // peak grip, slip angle / ratio at the peak, load sensitivity
  lock: .66, brake: 1.2, bias: .64, cdA: .6,
};
// The others start from the published figures of the real cars. Springs and inertia follow from weight and size.
const base = { bump: 2300, rebound: 3900, Iw: 1.25, eff: .9, lsd: 95, lsdMax: 520, front: 0, kp: .115, sens: 2.8e-5, lock: .66 };
const c5 = { ...base, id: 'c5', name: 'Corvette C5', dims: [4.57, 1.87, 1.21], wheelbase: 2.6555, track: 1.568, wf: .51, wheelRadius: .34,
  mass: 1540, Ixx: 2510, Iyy: 2760, Izz: 540, k: [38500, 37000], arb: [21500, 9500],
  torque: 475, rpm: [900, 2000, 3000, 4000, 4400, 5000, 5600, 6200, 6600], tq: [.76, .88, .93, .98, 1, .97, .91, .78, .5], // LS1, 345 hp
  redline: 6200, gears: [2.66, 1.78, 1.3, 1, .74, .5], reverse: 2.9, final: 3.42, Ie: .2,
  push: .9, mu: [1.04, 1.1], ap: [.16, .145], brake: 1.22, bias: .62, cdA: .58 };
const m4 = { ...base, id: 'm4', name: 'M4 GTS', dims: [4.73, 1.87, 1.38], wheelbase: 2.812, track: 1.635, wf: .52, wheelRadius: .35,
  mass: 1590, Ixx: 2790, Iyy: 3080, Izz: 580, k: [40600, 37400], bump: 2500, rebound: 4200, arb: [24000, 11500],
  torque: 600, rpm: [900, 2000, 3000, 4000, 5500, 6250, 7000, 7600, 8000], tq: [.55, .8, .95, 1, 1, .95, .83, .68, .4], // S55, 500 hp
  redline: 7600, gears: [4.806, 2.593, 1.701, 1.277, 1, .844], reverse: 4.172, final: 3.462, Ie: .1,
  push: .88, mu: [1.12, 1.18], ap: [.15, .14], brake: 1.32, bias: .63, cdA: .7 };
const svj = { ...base, id: 'svj', name: 'SVJ Roadster', dims: [4.88, 2.1, 1.14], wheelbase: 2.7, track: 1.695, wf: .43, wheelRadius: .353,
  mass: 1780, Ixx: 3330, Iyy: 3690, Izz: 670, k: [37500, 49800], bump: 2800, rebound: 4700, arb: [27000, 13000],
  torque: 720, rpm: [900, 2000, 3000, 4000, 5500, 6750, 7500, 8500, 9000], tq: [.55, .68, .78, .86, .95, 1, .97, .89, .6], // V12, 770 hp
  redline: 8500, gears: [3.909, 2.438, 1.81, 1.458, 1.185, .967], reverse: 2.929, final: 2.867, Ie: .2, front: .3,
  push: 1, mu: [1.14, 1.27], ap: [.15, .135], brake: 1.36, bias: .52, cdA: .8 };
export const CARS = { gt, kaze: { ...gt, id: 'kaze', name: 'Kaze' }, c5, m4, svj };
