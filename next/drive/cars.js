// The cars as plain numbers: no code, no looks. Masses include a driver. Order is front, rear where there are two values.
// mu is measured on damp tarmac, the surface everything is tuned on (see SURFACES in index.js).
const gt = {
  id: 'gt', name: '350Z', dims: [4.3, 2.1, 1.4], wheelbase: 2.486, track: 1.67, wf: .536, wheelRadius: .377, // m; wf = share of the weight on the front wheels
  mass: 1480, Ixx: 2150, Iyy: 2380, Izz: 560,        // kg, kg m2 (pitch, yaw, roll)
  k: [38500, 34100], bump: 2300, rebound: 3900, arb: [21000, 9500],
  torque: 371, rpm: [900, 2000, 3000, 4000, 4800, 5600, 6200, 6600, 7000], tq: [.62, .8, .9, .97, 1, .96, .89, .82, .55],
  redline: 6600, gears: [3.794, 2.324, 1.624, 1.271, 1, .794], reverse: 3.446, final: 4.08, // final scaled to the model's taller wheel
  Iw: 1.25, Ie: .16, eff: .9, lsd: 95, lsdMax: 520,  // wheel and engine inertia: revs take time to build, so breakaway is progressive
  front: 0,                                          // share of the drive that goes to the front wheels
  mu: [1.03, 1.075], ap: [.165, .15], kp: .115, sens: 2.8e-5, // peak grip, slip angle / ratio at the peak, load sensitivity
  lock: .66, brake: 1.2, bias: .64, cdA: .6,
};
export const CARS = { gt, kaze: { ...gt, id: 'kaze', name: 'Kaze' } };
