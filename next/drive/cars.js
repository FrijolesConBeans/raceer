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
  push: 1, mu: [1.14, 1.27], ap: [.15, .135], brake: 1.36, bias: .52, cdA: .8,
  // Gus, Dec 24, 2026: in Street it should handle like the A80, a bit like Forza. It ran wide on the gas and the tail never moved. Now the rear does nearly all the driving, the nose has more grip and the slide builds instead of snapping. grip multiplies mu, front and rear.
  own: { street: { front: .06, grip: [1.03, .97], push: .88, Iyy: 3400, ap: [.158, .145] } } };
const a80 = { ...base, id: 'a80', name: 'A80', dims: [4.57, 1.87, 1.28], wheelbase: 2.55, track: 1.607, wf: .53, wheelRadius: .35,
  mass: 1570, Ixx: 2560, Iyy: 2820, Izz: 570, k: [40800, 36200], arb: [22500, 10000],
  torque: 441, rpm: [900, 2000, 3000, 4000, 5000, 5600, 6200, 6800, 7300], tq: [.5, .78, .93, 1, .97, .93, .87, .78, .5], // 2JZ-GTE straight six, two turbos, 325 hp
  redline: 6900, gears: [3.827, 2.36, 1.685, 1.312, 1, .793], reverse: 3.28, final: 3.53, Ie: .15, // final scaled to the model's taller wheel
  push: .93, mu: [1.07, 1.14], ap: [.158, .145], brake: 1.28, bias: .62, cdA: .62 };
// Two more of our own. The Suzume: a light turbo hatch that drives all four wheels. The Tsubame: engine behind the driver, rear drive, keen to turn.
const suzume = { ...base, id: 'suzume', name: 'Suzume', dims: [3.88, 1.80, 1.46], wheelbase: 2.5, track: 1.60, wf: .58, wheelRadius: .325,
  mass: 1310, Ixx: 1820, Iyy: 1990, Izz: 500, k: [38800, 28800], arb: [15500, 12500],
  torque: 370, rpm: [900, 2000, 3000, 4000, 4600, 5500, 6200, 6800, 7200], tq: [.42, .66, .97, 1, 1, .93, .84, .72, .5], // 1.6 turbo, 270 hp
  redline: 6900, gears: [3.54, 2.24, 1.58, 1.20, .97, .80], reverse: 3.3, final: 4.06, Ie: .12, front: .45,
  push: 1, mu: [1.06, 1.08], ap: [.165, .16], brake: 1.24, bias: .62, cdA: .70 };
const tsubame = { ...base, id: 'tsubame', name: 'Tsubame', dims: [4.30, 1.94, 1.15], wheelbase: 2.6, track: 1.67, wf: .42, wheelRadius: .345,
  mass: 1370, Ixx: 1990, Iyy: 2170, Izz: 470, k: [29000, 39000], arb: [19000, 9000],
  torque: 420, rpm: [900, 2000, 3000, 4000, 5200, 6500, 7400, 8000, 8500], tq: [.55, .70, .82, .92, 1, .99, .92, .82, .55], // 3.6 flat six, 440 hp
  redline: 8000, gears: [3.75, 2.38, 1.72, 1.34, 1.08, .88], reverse: 3.4, final: 3.89, Ie: .12,
  push: .92, mu: [1.10, 1.19], ap: [.155, .14], brake: 1.32, bias: .55, cdA: .62 };
// Gus's Charger (Dec 25, 2026): a big V8 in front, a lot of weight, soft springs, long gears and not much tire for all that torque.
const charger = { ...base, id: 'charger', name: 'Charger', dims: [5.3, 1.9, 1.39], wheelbase: 2.97, track: 1.6, wf: .55, wheelRadius: .35,
  mass: 1760, Ixx: 3600, Iyy: 3900, Izz: 640, k: [45600, 37300], bump: 2500, rebound: 4200, arb: [21000, 8500],
  torque: 640, rpm: [900, 2000, 3000, 3800, 4600, 5200, 5800, 6200, 6600], tq: [.8, .93, .99, 1, .96, .89, .78, .66, .45],
  redline: 6200, gears: [2.78, 1.93, 1.36, 1, .8], reverse: 2.9, final: 3.48, Ie: .24,
  push: .88, mu: [1.04, 1.11], ap: [.168, .152], brake: 1.18, bias: .63, cdA: .78 };
// Gus's Mustang and Jeep (Dec 26, 2026). The Mustang: a V8 in front and rear tires that let go early and gently. The Jeep: very heavy, with the Charger's kind of
// torque from idle up, and all four wheels to put it down.
const mustang = { ...base, id: 'mustang', name: 'Mustang', dims: [4.65, 1.95, 1.33], wheelbase: 2.59, track: 1.63, wf: .56, wheelRadius: .33,
  mass: 1590, Ixx: 2650, Iyy: 2900, Izz: 570, k: [42500, 34000], arb: [21500, 9000],
  torque: 455, rpm: [900, 2000, 3000, 4000, 4500, 5200, 5800, 6300, 6700], tq: [.72, .86, .95, 1, .99, .95, .88, .76, .48], // V8, 340 hp
  redline: 6300, gears: [2.95, 1.95, 1.34, 1, .8, .63], reverse: 2.95, final: 3.55, Ie: .19,
  push: .92, mu: [1.05, 1.10], ap: [.165, .152], brake: 1.2, bias: .63, cdA: .64 };
const jeep = { ...base, id: 'jeep', name: 'Jeep', dims: [4.85, 1.98, 1.61], wheelbase: 2.93, track: 1.68, wf: .55, wheelRadius: .352,
  mass: 2250, Ixx: 4700, Iyy: 5000, Izz: 930, k: [60500, 50500], bump: 3300, rebound: 5500, arb: [33000, 17000],
  torque: 850, rpm: [900, 1800, 2600, 3600, 4600, 5200, 5800, 6200, 6600], tq: [.82, .95, 1, 1, .95, .88, .78, .66, .45], // supercharged V8, 600 hp. sens: wide tires that carry the weight
  redline: 6200, gears: [3.9, 2.55, 1.75, 1.28, 1, .78], reverse: 3.3, final: 2.95, Iw: 1.6, Ie: .26, lsd: 120, lsdMax: 800, front: .42,
  push: .95, mu: [1.08, 1.11], sens: 2.1e-5, ap: [.16, .152], brake: 1.32, bias: .62, cdA: .95 };
export const CARS = { gt, kaze: { ...gt, id: 'kaze', name: 'Kaze' }, c5, m4, svj, a80, suzume, tsubame, charger, mustang, jeep };
