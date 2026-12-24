// Rally car physics: rigid body + 4 ray-cast wheels + friction-ellipse tyres + auto gearbox.
// Car local frame: +X LEFT, +Y up, +Z forward. Pure JS (no three.js), deterministic. See plan.md.
import { stepStreet } from './street-physics.js';
const G = 9.81, PI = Math.PI, DEG = PI / 180;

// ---- arcade assists / tunables ----
export const TUNE = {
  lockLow: 32 * DEG, lockHigh: 9 * DEG, lockSpeed: 44.4, // wheel lock: 32 deg at 0 -> 9 deg at 160 km/h (linear)
  steerRate: 2.6,        // rad/s max wheel angle change
  yawDamp: 0.4,          // 1/s extra yaw damping while grounded (kills ice-skating spins)
  stab: 3,               // rad/s^2 per rad body slip: weathervane torque toward velocity (off on handbrake) = catchable slides
  csGain: 0.5, csDead: 0.12, csMax: 0.22, // auto countersteer: gain on body slip beyond a deadband (rad), cap (rad)
  rollK: 90, rollFree: 0.12, // anti-flip: restoring roll accel (1/s^2) beyond ~7 deg body roll
  downforce: 0.35,       // N per (m/s)^2, pushes car down
  loadSens: 0.00004,     // tyre mu loss per N of load above 2800 (makes load transfer matter)
  absLo: 0.12, absHi: 0.30, // foot-brake ABS: full torque below |slip ratio| absLo, fading to 15% at absHi
  tcs: 0.08,             // traction control: drive torque fades once driven-wheel slip ratio exceeds this (floor 25%)
  hold: 0.35,            // idle brake fraction when stopped with no input (car stays put on slopes)
  handbrake: 3000,       // N*m rear wheel lock torque
  shiftCut: 0.15,        // s of torque cut per upshift
  lsdK: 80, lsdMax: 400, // axle limited-slip: N*m per rad/s of wheel speed difference, cap
  airDamp: 1.5,          // 1/s angular damping when no wheel touches
};
// per surface: mu, slip-angle peak (rad), slip-ratio peak, curve shape C (plateau = sin(C*pi/2)), rolling resistance
const SURF = {
  tarmac: { mu: 1.0, ap: 0.13, kp: 0.10, C: 1.4, rr: 0.012 },
  gravel: { mu: 0.70, ap: 0.19, kp: 0.14, C: 1.3, rr: 0.03 },
  verge: { mu: 0.6, ap: 0.18, kp: 0.14, C: 1.3, rr: 0.045 },
  packed: { mu: .62, ap: .23, kp: .17, C: 1.28, rr: .046, sand: .72 },
  sand: { mu: .49, ap: .27, kp: .21, C: 1.24, rr: .115, sand: 1 },
};
for (const s of Object.values(SURF)) s.B = Math.tan(PI / (2 * s.C));
const RPM = [1000, 2000, 3000, 4000, 5000, 6000, 7000, 7600], TQ = [0.45, 0.68, 0.85, 0.97, 1, 0.96, 0.85, 0.7];

export const CARS = {
  wedge: { id: 'wedge', name: 'Wedge', mass: 980, drive: 'rwd', split: 0, wheelbase: 2.4, track: 1.52, wf: 0.45, dims: [4.1, 1.75, 1.2],
    wheelRadius: 0.32, torque: 270, redline: 7600, gears: [3.4, 2.25, 1.65, 1.28, 1.02, 0.84], final: 5.5, reverse: 3.2,
    brakeF: 1500, brakeR: 850, grip: 1.15, gripF: 1.0, gripR: 0.95, arbF: 15000, arbR: 9000, cdA: 0.62 },
  boxy: { id: 'boxy', name: 'Boxy', mass: 1230, drive: 'awd', split: 0.4, wheelbase: 2.55, track: 1.5, wf: 0.57, dims: [4.4, 1.77, 1.4],
    wheelRadius: 0.32, torque: 310, redline: 7600, gears: [3.5, 2.3, 1.7, 1.3, 1.05, 0.86], final: 5.4, reverse: 3.2,
    brakeF: 1700, brakeR: 1000, grip: 1.15, gripF: 1.0, gripR: 0.94, arbF: 18000, arbR: 12000, cdA: 0.78 },
  // Short rally gearing and a rear-biased, naturally aspirated V8 tune.
  c5: { id: 'c5', name: 'Corvette C5', mass: 1460, drive: 'rwd', split: 0, wheelbase: 2.6555, track: 1.568, wf: .51, dims: [4.57,1.87,1.21],
    wheelRadius: .34, torque: 495, redline: 6500, gears: [2.97,2.07,1.55,1.17,.94,.77], final: 4.48, reverse: 3.28,
    brakeF: 1950, brakeR: 1190, grip: 1.18, gripF: 1, gripR: .99, arbF: 20700, arbR: 13600, cdA: .58 },
  // BMW M4 GTS: 1510 kg, 600 Nm, RWD, 2.812 m wheelbase, first six DCT ratios.
  m4: { id: 'm4', name: 'M4 GTS', mass: 1510, drive: 'rwd', split: 0, wheelbase: 2.812, track: 1.635, wf: .52, dims: [4.73, 1.87, 1.38],
    wheelRadius: .35, torque: 600, redline: 7600, gears: [4.81, 2.59, 1.7, 1.28, 1, .84], final: 3.46, reverse: 4.24,
    brakeF: 2200, brakeR: 1350, grip: 1.24, gripF: 1, gripR: 1, arbF: 23000, arbR: 15000, cdA: .62 },
  // Lamborghini Aventador SVJ Roadster: 1575 kg, 720 Nm V12, rear-biased AWD, 2.70 m wheelbase, first six ISR ratios.
  svj: { id: 'svj', name: 'SVJ Roadster', mass: 1575, drive: 'awd', split: .15, wheelbase: 2.7, track: 1.695, wf: .43, dims: [4.88, 2.1, 1.14],
    wheelRadius: .353, torque: 720, redline: 8500, gears: [3.91, 2.44, 1.81, 1.46, 1.19, .97], final: 2.87, reverse: 2.92,
    brakeF: 2600, brakeR: 1500, grip: 1.28, gripF: 1.10, gripR: 1.06, arbF: 26000, arbR: 18000, cdA: .7 },
  gt: { id: 'gt', name: 'Dusk GT', mass: 1300, drive: 'awd', split: 0.45, wheelbase: 2.486, track: 1.67, wf: 0.536, dims: [4.3, 2.1, 1.4],
    wheelRadius: 0.377, torque: 340, redline: 7600, gears: [3.4, 2.3, 1.7, 1.3, 1.05, 0.86], final: 6.3, reverse: 3.2,
    brakeF: 1800, brakeR: 1050, grip: 1.15, gripF: 1.0, gripR: 0.95, arbF: 18000, arbR: 11000, cdA: 0.7 },
};
const REST = 0.10, L0 = 0.35, HP_Y = 0.08, BUMP = 0.26; // rest compression, droop length, hardpoint height, bump-stop start (m)

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function rot(q, x, y, z, s = 1) { // rotate by q (s=-1: by inverse)
  const qx = q.x * s, qy = q.y * s, qz = q.z * s, tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  return [x + q.w * tx + (qy * tz - qz * ty), y + q.w * ty + (qz * tx - qx * tz), z + q.w * tz + (qx * ty - qy * tx)];
}
const curve = (rpm) => { let i = 0; while (i < RPM.length - 2 && rpm > RPM[i + 1]) i++; return TQ[i] + (TQ[i + 1] - TQ[i]) * clamp((rpm - RPM[i]) / (RPM[i + 1] - RPM[i]), 0, 1); };
export const steerLock = (v) => TUNE.lockLow - (TUNE.lockLow - TUNE.lockHigh) * Math.min(v / TUNE.lockSpeed, 1);

function hardpoint(spec, i) {
  const a = spec.wheelbase * (1 - spec.wf), b = spec.wheelbase * spec.wf;
  return { x: i % 2 === 0 ? spec.track / 2 : -spec.track / 2, y: HP_Y, z: i < 2 ? a : -b };
}
export function wheelLocal(spec, i) { const h = hardpoint(spec, i); return { x: h.x, y: h.y - (L0 - REST), z: h.z }; } // wheel centre at rest

function derive(spec) {
  const [L, W, H] = spec.dims, m = spec.mass, front = (i) => i < 2;
  const k = (i) => m * G * (front(i) ? spec.wf : 1 - spec.wf) / 2 / REST, mc = (i) => m * (front(i) ? spec.wf : 1 - spec.wf) / 2;
  return { hp: [0, 1, 2, 3].map((i) => hardpoint(spec, i)), k: [0, 1, 2, 3].map(k),
    cb: [0, 1, 2, 3].map((i) => 0.35 * 2 * Math.sqrt(k(i) * mc(i))), cr: [0, 1, 2, 3].map((i) => 0.6 * 2 * Math.sqrt(k(i) * mc(i))),
    arb: [spec.arbF, spec.arbF, spec.arbR, spec.arbR], Ixx: m * (L * L + H * H) / 12, Iyy: m * (L * L + W * W) / 12, Izz: m * (W * W + H * H) / 12, Iw: 1.2 };
}
const quatY = (h) => ({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) });

export function createCar(spec, start) {
  return { spec, _p: derive(spec), pos: { x: start.pos.x, y: start.pos.y - 0.08, z: start.pos.z }, quat: quatY(start.heading),
    vel: { x: 0, y: 0, z: 0 }, angVel: { x: 0, y: 0, z: 0 },
    wheels: [0, 1, 2, 3].map(() => ({ compression: REST, spin: 0, omega: 0, steer: 0, slipAngle: 0, slipRatio: 0, grounded: true, surface: 'tarmac', load: 0, y: wheelLocal(spec, 0).y })),
    rpm: 1100, gear: 1, speedKmh: 0, steerAngle: 0, sliding: 0, airborne: false, _g: 1, _rev: false, _shiftT: 0, _flipT: 0 };
}

export function resetCar(car, track) {
  const c = track.recovery ? track.recovery(car) : track.centerline[track.nearest(car.pos.x, car.pos.z).i];
  car.pos = { x: c.x, y: c.y + 0.55, z: c.z }; car.quat = quatY(Math.atan2(c.dirX, c.dirZ));
  car.vel = { x: 0, y: 0, z: 0 }; car.angVel = { x: 0, y: 0, z: 0 };
  car._brakePressure = car._reverseWait = 0; car._steerIntent = 0; car._rotation = 0; car.steerAngle = 0; car._g = 1; car._rev = false; car._flipT = 0; car.gear = 1;
  for (const w of car.wheels) { w.omega = 0; w.steer = 0; w.load = 0; }
}

export const BRAKE_DEFAULT = 35, C5_BRAKE_DEFAULT = BRAKE_DEFAULT;

export function stepCar(car, inp, track, dt) {
  // Houston: style 'realistic' (default) / 'arcade' run street-physics.js; 'drift' (or the old handling 'drift') is the Houston drift below, unchanged.
  if (inp.mode === 'houston') { if ((inp.style || (inp.handling === 'drift' ? 'drift' : '')) !== 'drift') return stepStreet(car, inp, track, dt); if (inp.handling !== 'drift') inp = { ...inp, handling: 'drift' }; }
  const sp = car.spec, P = car._p, m = sp.mass, R = sp.wheelRadius, W = car.wheels, T = TUNE;
  const thr = clamp(inp.throttle || 0, 0, 1), pedal = clamp(inp.brake || 0, 0, 1), st = clamp(inp.steer || 0, -1, 1), hb = !!inp.handbrake;
  let q = car.quat;
  const fwd = rot(q, 0, 0, 1), left = rot(q, 1, 0, 0);
  const vlong = car.vel.x * fwd[0] + car.vel.y * fwd[1] + car.vel.z * fwd[2], vlatB = car.vel.x * left[0] + car.vel.y * left[1] + car.vel.z * left[2];
  const speed = Math.hypot(car.vel.x, car.vel.y, car.vel.z);

  // Rally (the default mode) is the approved rally handling; every Houston-street change is gated on `street`.
  const street = inp.mode === 'houston';
  // Every car on a controller: rear-drive sim. Tyres and weight transfer make the slide, only light countersteer help.
  const sim = !!inp.gamepad;
  // Houston controller handling. 'grip' (default): traction control, more yaw damping and countersteer help. 'drift': loose rear-drive.
  const drift = street && sim && inp.handling === 'drift', race = street && sim && !drift;
  const c5 = sp.id === 'c5', svj = street && !drift && sp.id === 'svj'; // SVJ steering tweaks: Houston only, not in drift
  let brk = pedal;
  if (c5 || street) {
    // Brake through the stop before a sustained press selects reverse.
    // Pressing the brake from rest still backs up immediately.
    if (pedal <= .1 || car._rev) car._reverseWait = 0;
    else if (speed > .4) car._reverseWait = .45;
    else car._reverseWait = Math.max(0, (car._reverseWait || 0)-dt);

    const sensitivity = clamp(inp.brakeSensitivity ?? BRAKE_DEFAULT,0,100)/100;
    const targetPressure = pedal ** (1.8-.8*sensitivity);
    const rise = inp.keyboard ? .48-.36*sensitivity : .24-.19*sensitivity;
    const last = car._brakePressure || 0;
    car._brakePressure = car._rev ? 0 : last + clamp(targetPressure-last,-dt*14,dt/rise);
    if (!car._rev) brk = car._brakePressure;
  }

  // Smooth throttle application and tire breakaway. The rear can step out
  // only when cornering forwards. Lifting restores the full lateral reserve.
  const beta = Math.atan2(vlatB, Math.max(3,vlong));
  const fade = clamp((vlong-5)/7,0,1) * clamp((51-speed)/23,.12,1);
  const power = hb || car._rev ? 0 : thr * (1-brk) * fade;
  const demand = power * Math.min(1,Math.abs(st)*2.8);
  car._rotation = (car._rotation || 0) + (demand-(car._rotation || 0))*(1-Math.exp(-dt*7));
  // Average both rear contact patches so crossing a shoulder in a drift
  // changes the balance progressively. The dunes resist forward roll.
  const sand = ((SURF[W[2].surface].sand || 0)+(SURF[W[3].surface].sand || 0))*.5;
  const loose = W[2].surface !== 'tarmac';
  const limit = (sp.drive==='awd'? .215 : .26)*(loose ? .88+.64*sand : 1);
  const release = sim ? 0 : clamp((Math.abs(beta)-limit*(.34+.48*car._rotation))/.112,0,1);
  const load = sim ? 0 : car._rotation * (1-release) * (loose ? .54+.36*sand : 1);

  // steering (rotation about +Y, + = left): speed-sensitive lock, countersteer help, rate limit
  const lock = steerLock(speed) * (svj ? 1 + .18 * (1-clamp(speed/32,0,1)) : 1) * (hb ? 1.3 : 1); // handbrake: extra lock to initiate the turn
  // Open the line at road speeds on the rally cars, but not the SVJ.
  // Preserve low-speed lock, handbrake turns and slide-catching opposite lock.
  const widening = svj || hb || car._rev ? 0 : clamp((vlong-7)/9,0,1)
    * clamp(1 + st*beta*12,0,1);
  const cornerScale = sim ? 1 : 1 - .05*widening*Math.min(1,Math.abs(st)*4);
  // 350Z pad: opposite lock grows with the slide (up to full rack lock) so a stick can catch it without overcorrecting.
  const lockUse = sim && -st*vlatB > 0 ? Math.min((svj ? Math.max(T.lockLow, lock) : T.lockLow), lock + Math.abs(beta)) : lock;
  let target = -st * lockUse * (1-.045*widening);
  if (vlong > 3 && !hb) { const b = Math.atan2(vlatB, vlong); const cs = race ? 1.2 : sim ? .6 : 1; target += clamp(T.csGain * cs * (b - clamp(b, -T.csDead, T.csDead)), -T.csMax * cs, T.csMax * cs); }
  // SVJ: progressively limit front tyre scrub at road speeds on either input device.
  // Full low-speed rack travel remains available for tight corners and U-turns.
  if (svj && !hb && vlong > 5) {
    const tf = Math.atan2(vlatB + sp.wheelbase * (1 - sp.wf) * car.angVel.y, vlong), cap = SURF[W[0].surface].ap * 1.15;
    const limited = clamp(target, tf - cap, tf + cap);
    const blend = clamp((vlong - 5) / 7, 0, 1);
    target += (limited - target) * blend;
  }
  // Positive sideslip means the nose points right of the direction of travel.
  // Keep the stick more responsive than a binary key during transitions.
  const digital = (sp.id === 'gt' || sand>0) && inp.keyboard && !hb && !car._rev;
  const analog = inp.gamepad && !hb && !car._rev;
  const response = analog ? 13 : 5;
  const intent = car._steerIntent = (digital || analog)
    ? st + ((car._steerIntent || 0)-st)*Math.exp(-dt*response) : 0;
  const angle = Math.abs(beta), side = Math.sign(beta);
  const onset = analog ? clamp((angle-.018)/.085,0,1) : clamp((angle-.035)/.085,0,1);
  const support = (digital || analog) ? clamp((vlong-5)/6,0,1)*(1-brk) : 0;
  const blend = sim ? 0 : onset * support * clamp((.85-angle)/.25,0,1);
  // Taper yaw as the stick centres to avoid a second fishtail on loose surfaces.
  const centred = analog ? clamp(1-Math.abs(intent)*10,0,1)*clamp(1-angle/.15,0,1) : 0;
  const yawBlend = sim ? 0 : Math.max(blend,centred*support);
  const into = intent*side;
  if (blend) {
    // Keep front tyres at a useful slip angle while allowing opposite lock.
    const wheel = beta - side*(analog ? Math.min(angle*.4,.14) + .17*into : .135 + .095*into);
    target += (wheel-target)*blend;
  }
  target = clamp(target, -lockUse - T.csMax, lockUse + T.csMax);
  const steerRate = T.steerRate * (svj ? 1.2 : 1);
  car.steerAngle += clamp(target - car.steerAngle, -steerRate * dt, steerRate * dt);
  W[0].steer = W[1].steer = car.steerAngle;

  // reverse logic: brake while (nearly) stopped -> reverse; throttle there -> forward again
  if (!car._rev && pedal > 0.1 && thr < 0.1 && vlong < 1 && !car._reverseWait) {
    car._rev = true; brk = pedal;
  }
  else if (car._rev && thr > 0.1 && brk < 0.1 && vlong > -1) { car._rev = false; car._g = 1; }
  const rev = car._rev, gs = rev ? -1 : 1, drive = rev ? brk : thr, foot = rev ? thr : brk;

  // drivetrain
  const awd = sp.drive === 'awd' && !(sim && (sp.id === 'gt' || drift)); // controller: the 350Z, and any car set to drift, turns rear-drive
  const drv = awd ? [0, 1, 2, 3] : [2, 3];
  const wd = drv.reduce((s, i) => s + W[i].omega, 0) / drv.length;
  let rs = wd * gs * (rev ? sp.reverse : sp.gears[car._g - 1]) * sp.final * 30 / PI; // engine rpm implied by wheel speed
  car._shiftT = Math.max(0, car._shiftT - dt);
  if (!rev) {
    if (rs > sp.redline - 600 && car._g < 6 && car._shiftT === 0) { car._g++; car._shiftT = T.shiftCut; }
    else if (rs < 2600 && car._g > 1) car._g--;
  } else car._g = 1;
  const ratio = (rev ? sp.reverse : sp.gears[car._g - 1]) * sp.final;
  rs = wd * gs * ratio * 30 / PI;
  const rpm = Math.max(1100, rs, car._g === 1 && drive > 0.02 ? 1100 + 2500 * drive : 0); // clutch slip in 1st
  // Controller on pavement: the trigger asks for acceleration, not raw torque. 100% = the most the tyres (or the engine)
  // can use, 0% = coast, linear between once drag and rolling resistance are covered, so 50% trigger is ~50% acceleration.
  let want = drive; const mapped = street && inp.gamepad && !rev && drive > 0 && drv.every(i => W[i].surface === 'tarmac');
  if (mapped) {
    const force = r => curve(r) * sp.torque * ratio * .9 / sp.wheelRadius, eng = force(rpm), res = .6 * sp.cdA * speed * speed + .012 * sp.mass * 9.81;
    const full = force(Math.max(1100, rs, car._g === 1 ? 3600 : 0)); // what 100% trigger gets (1st-gear clutch slip runs higher revs)
    const ax = (a, b, g) => (W[a].load + W[b].load) * sp.grip * g * 1.3; // weight moves rearward under power: estimate high
    const grip = awd ? Math.min(ax(0, 1, sp.gripF) / Math.max(sp.split, .05), ax(2, 3, sp.gripR) / (1 - sp.split)) : ax(2, 3, sp.gripR);
    const use = Math.max(Math.min(full, grip), res); // AWD: the axle that runs out of grip first sets the limit
    want = clamp((res + drive * (use - res)) / eng, 0, 1);
  }
  let te = car._shiftT > 0 || rs > sp.redline ? 0 : want * curve(rpm) * sp.torque;
  if (car._shiftT === 0 && !mapped) te -= (1 - want) * (15 + 0.009 * Math.max(rs, 0)) * clamp(rs / 300, -1, 1); // engine braking: off throttle only when mapped
  const tw = gs * ratio * 0.9 * te; // total wheel torque
  const share = awd ? [sp.split-.15*load, 1-sp.split+.15*load] : [0, 1];
  car.rpm = rpm; car.gear = rev ? -1 : car._g;

  // brakes (per wheel N*m), ABS on foot brake
  const hold = thr < 0.05 && brk < 0.05 && !rev ? T.hold * (1 - clamp(Math.abs(vlong) / 3, 0, 1)) : 0;
  const progressive = (c5 || street) && foot > 0 && !rev;
  const tb = [0, 1, 2, 3].map((i) => {
    const f = i < 2;
    const abs = !progressive && foot > .01
      ? clamp((T.absHi - Math.abs(W[i].slipRatio)) / (T.absHi - T.absLo), .15, 1) : 1;
    const b = Math.max(foot, hold) * (f ? sp.brakeF : sp.brakeR) * abs;
    return b + (hb && !f ? T.handbrake : 0);
  });

  // ground sampling cached per step: surface + normal (forward differences)
  const N = [], surf = [];
  for (let i = 0; i < 4; i++) {
    const r = rot(q, P.hp[i].x, P.hp[i].y, P.hp[i].z), x = car.pos.x + r[0], z = car.pos.z + r[2], e = 0.7, h0 = track.heightAt(x, z);
    const nx = -(track.heightAt(x + e, z) - h0) / e, nz = -(track.heightAt(x, z + e) - h0) / e, l = Math.hypot(nx, 1, nz);
    N.push([nx / l, 1 / l, nz / l]); surf.push(SURF[track.surfaceAt(x, z)] ? track.surfaceAt(x, z) : 'sand');
  }

  const h = dt / 2, Iw = P.Iw, drag = 0.5 * 1.2 * sp.cdA;
  let sl = 0, nGround = 0;
  for (let sub = 0; sub < 2; sub++) {
    q = car.quat;
    const up = rot(q, 0, 1, 0);
    const rr = [], dd = [], comp = [];
    let push = 0;
    for (let i = 0; i < 4; i++) {
      const r = rot(q, P.hp[i].x, P.hp[i].y, P.hp[i].z), gh = track.heightAt(car.pos.x + r[0], car.pos.z + r[2]);
      const d = up[1] < 0.2 ? 9 : (car.pos.y + r[1] - gh) / Math.max(up[1], 0.25); // upside down: no wheel contact
      rr.push(r); dd.push(d); comp.push(L0 + R - d);
      push = Math.max(push, 0.12 - d); // hardpoint reached the ground: lift body
    }
    let fx = 0, fy = -m * G, fz = 0, tx = 0, ty = 0, tz = 0;
    const v2 = car.vel.x ** 2 + car.vel.y ** 2 + car.vel.z ** 2, vm = Math.sqrt(v2);
    fx -= drag * vm * car.vel.x + T.downforce * v2 * up[0]; fy -= drag * vm * car.vel.y + T.downforce * v2 * up[1]; fz -= drag * vm * car.vel.z + T.downforce * v2 * up[2];
    // driven wheel torques with axle LSD
    const td = [0, 0, 0, 0];
    for (const [ax, a, b] of [[0, 0, 1], [1, 2, 3]]) {
      const t = tw * share[ax], gA = comp[a] > 0, gB = comp[b] > 0;
      const x = clamp(T.lsdK * (W[a].omega - W[b].omega), -T.lsdMax, T.lsdMax);
      // Traction control. Controller rally setup: loose surfaces spin freely, pavement allows ~18% slip then cuts
      // (pavement must not feel like dirt). On tarmac it may cut deeper, so big torque cannot light up the tyres.
      // Pavement holds slip near the tyre's grip peak (~10%); once the car is sideways the limit relaxes for throttle drifts.
      const f = (i) => { if (!(t > 0)) return 1; if (!street) return sim ? 1 : clamp(1 - (W[i].slipRatio - T.tcs) / 0.2, 0.25, 1);
        const paved = W[i].surface === 'tarmac'; if (sim && !race && !paved) return 1;
        if (!paved) return clamp(1 - (W[i].slipRatio - T.tcs) / 0.2, 0.25, 1);
        const lim = (sim && !race ? .11 : T.tcs) + (sim && !race ? 1.6 * Math.abs(W[i].slipAngle) : 0);
        return clamp(1 - (W[i].slipRatio - lim) / 0.05, 0.05, 1); };
      td[a] = gA ? (t / 2 - x) * f(a) : 0; td[b] = gB ? (t / 2 + x) * f(b) : 0;
    }
    const wv = car.angVel;
    sl = 0; nGround = 0;
    for (let i = 0; i < 4; i++) {
      const w = W[i], c = comp[i], n = N[i], front = i < 2;
      w.surface = surf[i];
      if (c <= 0) { // airborne wheel
        w.grounded = false; w.compression = 0; w.load = 0; w.slipAngle = w.slipRatio = 0; w.y = P.hp[i].y - L0;
        w.omega = Math.sign(w.omega) * Math.max(0, Math.abs(w.omega) * (1 - 0.4 * h) - h * tb[i] / Iw); w.spin = (w.spin + w.omega * h) % (2 * PI);
        continue;
      }
      const r = rr[i], cx = r[0] - up[0] * dd[i], cy = r[1] - up[1] * dd[i], cz = r[2] - up[2] * dd[i];
      const pvx = car.vel.x + wv.y * cz - wv.z * cy, pvy = car.vel.y + wv.z * cx - wv.x * cz, pvz = car.vel.z + wv.x * cy - wv.y * cx;
      const rate = -(pvx * n[0] + pvy * n[1] + pvz * n[2]);
      let Fn = P.k[i] * c + (rate > 0 ? P.cb[i] : P.cr[i]) * rate + (c > BUMP ? 150000 * (c - BUMP) : 0) + P.arb[i] * (c - Math.max(comp[i ^ 1], 0));
      Fn = Math.max(Fn, 0);
      w.grounded = true; w.compression = c; w.load = Fn; w.y = P.hp[i].y - (L0 - c); nGround++;
      // tyre frame
      const sa = front ? w.steer : 0, wf0 = rot(q, Math.sin(sa), 0, Math.cos(sa)), dn = wf0[0] * n[0] + wf0[1] * n[1] + wf0[2] * n[2];
      let wx = wf0[0] - n[0] * dn, wy = wf0[1] - n[1] * dn, wz = wf0[2] - n[2] * dn; const wl = Math.hypot(wx, wy, wz); wx /= wl; wy /= wl; wz /= wl;
      const lx = n[1] * wz - n[2] * wy, ly = n[2] * wx - n[0] * wz, lz = n[0] * wy - n[1] * wx; // lateral (left) = n x f
      const vl = pvx * wx + pvy * wy + pvz * wz, vt = pvx * lx + pvy * ly + pvz * lz;
      const S = SURF[surf[i]], Dv = Math.max(Math.abs(vl), 2.5), kap = (w.omega * R - vl) / Dv, alp = Math.atan2(vt, Math.max(Math.abs(vl), 1));
      const mu = S.mu * sp.grip * (front ? sp.gripF : sp.gripR) * clamp(1 - T.loadSens * (Fn - 2800), 0.8, 1.1);
      const sx = kap / S.kp, sy = alp / S.ap, sg = Math.hypot(sx, sy) || 1e-9;
      const Fm = mu * Fn, F = Fm * Math.sin(S.C * Math.atan(S.B * sg));
      let Fx = F * sx / sg, Fy = -F * sy / sg;
      // At high slip the tyre already reaches peak force, so steering
      // angle alone cannot widen the line. Balance both axles together.
      Fy *= cornerScale;
      if (!front) Fy *= 1 - load*((sp.drive==='awd' ? .13 : .055) + .1*(S.sand || 0));
      const cap = 0.5 * (m / 4) / h; // never reverse the relative velocity in one substep (stability at low speed)
      Fx = clamp(Fx, -cap * Math.max(Math.abs(vl), Math.abs(w.omega * R - vl)), cap * Math.max(Math.abs(vl), Math.abs(w.omega * R - vl)));
      Fy = clamp(Fy, -cap * Math.abs(vt), cap * Math.abs(vt));
      Fx -= S.rr * Fn * clamp(vl / 1.5, -1, 1);
      // wheel spin: implicit in tyre feedback, then brake torque clamps toward zero
      const slope = Fm * S.C * S.B / S.kp;
      const damping = 1 + h * R * R * slope / (Iw * Dv);
      w.omega += h / Iw * (td[i] - Fx * R) / damping;
      let torque = tb[i];
      if (progressive) {
        // Apply the same implicit tyre response to service brake torque.
        // Re-evaluate ABS for each contact using braking slip only.
        const parking = hb && !front ? T.handbrake : 0;
        const slip = Math.max(0,-kap*Math.sign(vl));
        const abs = Math.abs(vl)<2 ? 1 : clamp((S.kp*1.6-slip)/(S.kp*.65),0,1);
        torque = parking + (torque-parking)*abs/damping;
      }
      w.omega = clamp(Math.sign(w.omega)*Math.max(0,Math.abs(w.omega)-h*torque/Iw),-300,300);
      w.spin = (w.spin + w.omega * h) % (2 * PI);
      w.slipAngle = alp; w.slipRatio = kap; sl += Math.min(sg, 3);
      const Fxw = n[0] * Fn + wx * Fx + lx * Fy, Fyw = n[1] * Fn + wy * Fx + ly * Fy, Fzw = n[2] * Fn + wz * Fx + lz * Fy;
      fx += Fxw; fy += Fyw; fz += Fzw;
      tx += cy * Fzw - cz * Fyw; ty += cz * Fxw - cx * Fzw; tz += cx * Fyw - cy * Fxw;
    }
    // integrate (semi-implicit): angular in local frame with Euler gyroscopic term
    const v = car.vel; v.x += fx / m * h; v.y += fy / m * h; v.z += fz / m * h;
    const tl = rot(q, tx, ty, tz, -1), wl = rot(q, wv.x, wv.y, wv.z, -1), u = rot(q, 0, 1, 0, -1);
    if (nGround > 0) {
      tl[1] -= T.yawDamp * (hb ? 0.3 : race && !svj ? 2.6 : 1) * P.Iyy * wl[1]; // the SVJ keeps traction control but rotates freely
      if (!hb && vlong > 3) tl[1] += T.stab * P.Iyy * clamp(Math.atan2(vlatB, vlong), -0.5, 0.5) * speed / (speed + 8);
      if (!hb && vlong>4) {
        // Bounded yaw assist complements the combined tire forces. Countersteer
        // and yaw damping take over before a power slide turns into a spin.
        const turn = clamp(car.steerAngle / lock * 2.8,-1,1);
        const grip = nGround/4;
        const assist = (sp.drive==='awd'?1.48:1.18) * turn * load;
        const catchSlide = release*(beta*3.2-wl[1]*1.12);
        tl[1] += P.Iyy * grip * (assist+catchSlide);
        if (yawBlend) {
          // Course rate follows lateral acceleration. Yaw relative to this
          // rate changes sideslip, even when the wheels point the other way.
          const courseRate = (v.z*fx-v.x*fz)/(m*Math.max(25,v.x*v.x+v.z*v.z));
          const maxSlip = analog ? (sp.drive === 'awd' ? .36 : .42) : .345;
          const desired = maxSlip*power*(loose ? .8+.55*sand : 1);
          const counter = Math.max(0,-into), feed = Math.max(0,into);
          let slipRate;
          if (analog) {
            // Partial opposite lock trims the angle. Deep stick travel can
            // reverse it. Lifting the trigger lets the tyres regain grip.
            const gripReturn = 1.45 - .44*sand + 1.12*(1-thr);
            slipRate = clamp(3.7*(desired-angle)*feed - gripReturn*angle*(1-feed)
              - counter*(.23 + 1.18*counter**3), -.50-.75*counter, .55);
          } else {
            const unwind = Math.min(.39,1.35*angle)*counter + 2.6*counter**8;
            const restore = ((!st && !inp.bothDirections) ? 3.1 - 1.25*thr : 1.25)*(1-.25*sand);
            slipRate = clamp(3.8*(desired-angle)*feed
              - restore*angle*(1-Math.abs(into)) - unwind,-1.25,.50);
          }
          const yaw = courseRate*(1-centred) - side*slipRate;
          const correction = clamp(10*(yaw-wl[1])-tl[1]/P.Iyy,-4,4);
          tl[1] += P.Iyy * grip * yawBlend * correction;
        }
      }
      tl[2] -= T.rollK * P.Izz * (u[0] - clamp(u[0], -T.rollFree, T.rollFree));
    } else { wl[0] *= 1 - T.airDamp * h; wl[1] *= 1 - T.airDamp * h; wl[2] *= 1 - T.airDamp * h; }
    wl[0] += (tl[0] + (P.Iyy - P.Izz) * wl[1] * wl[2]) / P.Ixx * h;
    wl[1] += (tl[1] + (P.Izz - P.Ixx) * wl[2] * wl[0]) / P.Iyy * h;
    wl[2] += (tl[2] + (P.Ixx - P.Iyy) * wl[0] * wl[1]) / P.Izz * h;
    const aw = rot(q, wl[0], wl[1], wl[2]);
    car.angVel = { x: aw[0], y: aw[1], z: aw[2] };
    if (up[1] < 0.5) { const f = track.heightAt(car.pos.x, car.pos.z) + 0.35 - car.pos.y; if (f > 0) { car.pos.y += f; if (v.y < 0) v.y *= -0.1; v.x *= 1 - 3 * h; v.z *= 1 - 3 * h; } } // roof/side rests on ground
    car.pos.x += v.x * h + up[0] * push; car.pos.y += v.y * h + up[1] * push; car.pos.z += v.z * h + up[2] * push;
    const k = 0.5 * h; let nq = { x: q.x + k * (aw[0] * q.w + aw[1] * q.z - aw[2] * q.y), y: q.y + k * (aw[1] * q.w + aw[2] * q.x - aw[0] * q.z),
      z: q.z + k * (aw[2] * q.w + aw[0] * q.y - aw[1] * q.x), w: q.w - k * (aw[0] * q.x + aw[1] * q.y + aw[2] * q.z) };
    const nl = Math.hypot(nq.x, nq.y, nq.z, nq.w); car.quat = { x: nq.x / nl, y: nq.y / nl, z: nq.z / nl, w: nq.w / nl };
  }
  car.airborne = nGround === 0; car.speedKmh = Math.hypot(car.vel.x, car.vel.y, car.vel.z) * 3.6;
  car.sliding = nGround ? clamp((sl / nGround - 1) / 1.5, 0, 1) : 0;
  collide(car, track.obstacles);
  // stuck on roof: auto-right after 2.5 s
  const upY = rot(car.quat, 0, 1, 0)[1];
  car._flipT = upY < 0.3 && car.speedKmh < 10 ? car._flipT + dt : 0;
  if (car._flipT > 2.5 && track.nearest) resetCar(car, track);
}

// rocks: vertical cylinders; car = two circles r 0.95 along the length
function collide(car, obs) {
  if (!obs) return;
  const f = rot(car.quat, 0, 0, 1), hl = Math.hypot(f[0], f[2]) || 1, ux = f[0] / hl, uz = f[2] / hl, p = car.pos, v = car.vel;
  for (const off of [1.05, -1.05]) for (const o of obs) {
    const dx = p.x + ux * off - o.x, dz = p.z + uz * off - o.z, rr = o.r + 0.95;
    if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
    const d2 = dx * dx + dz * dz; if (d2 >= rr * rr) continue;
    const d = Math.sqrt(d2) || 1e-6, nx = dx / d, nz = dz / d, vn = v.x * nx + v.z * nz;
    p.x += nx * (rr - d); p.z += nz * (rr - d);
    if (vn < 0) {
      const j = -1.25 * vn; v.x += j * nx; v.z += j * nz; v.x *= 0.9; v.z *= 0.9;
      car.angVel.y += 0.5 * j * ((uz * off) * nx - (ux * off) * nz) * car.spec.mass / car._p.Iyy;
    }
  }
}

export { SURF, rot, curve, collide, clamp, L0, BUMP }; // shared with street-physics.js
