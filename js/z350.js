// Nissan 350Z on damp tarmac (Akagi After Rain only). Rear drive, 287 hp V6, viscous LSD, no scripted drift.
// The idea: both sticks ask for force, not for angles. Trigger = share of the push the car has, stick = share of the
// cornering force the front tyres have. Slides come from the tyres; the wheel then self-steers into them like a real
// castored front end, and the player adds the rest. Same car object and frame as physics.js: +X left, +Y up, +Z forward.
// shortcut: assumes flat ground (the circuit is flat); sample heights and normals here if it is ever used on hills.
import { rot, clamp, resetCar, BRAKE_DEFAULT, L0, BUMP } from './physics.js';

const G = 9.81, PI = Math.PI, SUB = 8;
export const Z = {
  mass: 1480, Ixx: 2150, Iyy: 2380, Izz: 560,       // kg, kg m2 (pitch, yaw, roll) with driver
  k: [38500, 34100], bump: 2300, rebound: 3900, arb: [21000, 9500],
  torque: 371, rpm: [900, 2000, 3000, 4000, 4800, 5600, 6200, 6600, 7000], tq: [.62, .8, .9, .97, 1, .96, .89, .82, .55],
  redline: 6600, gears: [3.794, 2.324, 1.624, 1.271, 1, .794], reverse: 3.446, final: 4.08, // final scaled to the model's taller wheel
  Iw: 1.25, Ie: .16, eff: .9, lsd: 95, lsdMax: 520,  // wheel and engine inertia: revs take time to build, so breakaway is progressive
  mu: [1.03, 1.075], ap: [.165, .15], kp: .115, tail: .15, sens: 2.8e-5, relax: .32, // peak grip, slip angle / ratio at the peak, grip lost past it, load sensitivity, relaxation length (m)
  lock: .66, castor: .72, castorKeys: .86, free: .95, hands: 5.2, // rad, share of the slide the wheel follows by itself, rad/s
  push: 1.22,                                        // full trigger asks for 22% more than the rear tyres hold: enough to slide it, not to light it up
  brake: 1.2, bias: .64, cdA: .6,
  help: { from: .12, damp: 1.5, calm: 2.2, far: .62, back: 7 }, // light help: calms how fast a slide swings, more with the stick let go so it can't fishtail; pulls back only past ~36 deg
};
const ROAD = { tarmac: { mu: 1, rr: .013, soft: 1 }, verge: { mu: .66, rr: .04, soft: 1.3 }, gravel: { mu: .56, rr: .1, soft: 1.7 } };
const torqueAt = r => { let i = 0; while (i < Z.rpm.length - 2 && r > Z.rpm[i + 1]) i++; return Z.torque * (Z.tq[i] + (Z.tq[i + 1] - Z.tq[i]) * clamp((r - Z.rpm[i]) / (Z.rpm[i + 1] - Z.rpm[i]), 0, 1)); };
// Tyre force share at slip s (1 = peak): brush model up to the peak, then a gentle fall, so it lets go gradually.
const grip = s => s < 1 ? 1 - (1 - s) ** 3 : 1 - Z.tail * (1 - Math.exp((1 - s) * .5));
const slope = s => s < 1 ? 3 * (1 - s) ** 2 : 0;
const slipFor = share => 1 - Math.cbrt(1 - share); // inverse of the brush model

export function stepZ(car, inp, track, dt) {
  const W = car.wheels, hp = car._p.hp, R = car.spec.wheelRadius, m = Z.mass, a = hp[0].z, b = -hp[2].z, wb = a + b;
  const thr = clamp(inp.throttle || 0, 0, 1), pedal = clamp(inp.brake || 0, 0, 1), st = clamp(inp.steer || 0, -1, 1), hb = !!inp.handbrake;
  const f0 = rot(car.quat, 0, 0, 1), l0 = rot(car.quat, 1, 0, 0), v = car.vel;
  const vx = v.x * f0[0] + v.y * f0[1] + v.z * f0[2], vy = v.x * l0[0] + v.y * l0[1] + v.z * l0[2], speed = Math.hypot(v.x, v.z);
  const beta = Math.atan2(vy, Math.max(3, vx)); // + = nose right of travel

  // Brake pressure (Brake sensitivity setting), and reverse after a short wait at standstill.
  const sens = clamp(inp.brakeSensitivity ?? BRAKE_DEFAULT, 0, 100) / 100, last = car._brakePressure || 0;
  car._brakePressure = car._rev ? 0 : last + clamp(pedal ** (1.8 - .8 * sens) - last, -14 * dt, dt / (inp.keyboard ? .34 : .13));
  car._reverseWait = pedal < .1 || car._rev ? 0 : speed > .4 ? .4 : Math.max(0, (car._reverseWait || 0) - dt);
  if (!car._rev && pedal > .1 && thr < .1 && vx < 1 && !car._reverseWait) car._rev = true;
  else if (car._rev && thr > .1 && vx > -1) { car._rev = false; car._g = 1; }
  const rev = car._rev, dir = rev ? -1 : 1, gas = rev ? pedal : thr, foot = rev ? thr : car._brakePressure;

  // Steering. Stick = cornering force: work out the wheel angle a settled car would need for it, then let the castor
  // follow whatever the front axle is really doing beyond that (this is the countersteer).
  const vs = Math.max(vx, .5), ay = Z.mu[0] * .97 * G, tight = Math.tan(Z.lock * .86) / wb;
  const bend = -Math.sign(st) * Math.min(Math.abs(st) * ay / (vs * vs), Math.abs(st) * tight), share = Math.min(.97, Math.abs(bend) * vs * vs / ay), side = Math.sign(bend);
  const settled = Math.atan(wb * bend) - side * Z.ap[1] * slipFor(share * .93), travel = Math.atan2(vy + a * car.angVel.y, vs);
  const calm = (1 - Math.min(1, Math.abs(st) * 1.6)) ** 2; // 1 = hands off the stick
  const live = rev ? 0 : clamp((vx - 3) / 6, 0, 1), follow = inp.keyboard ? Z.castorKeys : Z.castor, castor = (follow + (Z.free - follow) * calm) * live; // hands off: the wheel runs fully into the slide
  const want = rev ? -st * Z.lock * .86 : clamp(settled + side * Z.ap[0] * slipFor(share) + castor * (travel - settled), -Z.lock, Z.lock);
  car.steerAngle += clamp((want - car.steerAngle) * Math.min(1, dt * 24), -Z.hands * dt, Z.hands * dt);
  W[0].steer = W[1].steer = car.steerAngle;

  // Gearbox: shifts up near the redline, kicks down on throttle or braking, and holds the gear while sideways.
  const wr = (W[2].omega + W[3].omega) / 2, rpmIn = g => Math.abs(wr) * g * Z.final * 30 / PI, sideways = Math.abs(beta) > .16 && speed > 6;
  car._shiftT = Math.max(0, car._shiftT - dt); car._hold = Math.max(0, (car._hold || 0) - dt);
  if (rev) car._g = 1;
  else if (!car._shiftT) {
    const now = rpmIn(Z.gears[car._g - 1]), lower = car._g > 1 ? rpmIn(Z.gears[car._g - 2]) : 1e9;
    if (now > Z.redline - (sideways ? 40 : 130) && car._g < 6 && !(sideways && now < Z.redline + 250)) { car._g++; car._shiftT = .13; car._hold = .5; }
    else if (!car._hold && car._g > 1 && lower < (foot > .2 ? 5300 : thr > .75 ? 5000 : 2900)) { car._g--; car._shiftT = .1; car._hold = .25; }
  }
  const ratio = (rev ? Z.reverse : Z.gears[car._g - 1]) * Z.final, geared = Math.abs(wr) * ratio * 30 / PI;
  const rpm = Math.max(900, geared, car._g === 1 && gas > .02 ? 1100 + 3300 * gas : 0); // clutch slips in first
  // Trigger = push: 100% is what the engine has, or a little more than the rear tyres hold if that is less.
  const full = torqueAt(car._g === 1 ? Math.max(geared, 4400) : rpm) * ratio * Z.eff, hold = Z.push * Z.mu[1] * ROAD[ROAD[W[2].surface] ? W[2].surface : 'gravel'].mu * (W[2].load + W[3].load || m * G * .5) * R;
  let drive = car._shiftT || hb || geared > Z.redline + 300 ? 0 : gas * Math.min(full, hold);
  if (!car._shiftT && !hb) drive -= (1 - gas) * (22 + .009 * geared) * ratio * clamp(geared / 700, 0, 1);
  car.rpm += clamp(rpm - car.rpm, -14000 * dt, 22000 * dt); car.gear = rev ? -1 : car._g;
  const Ir = Z.Iw + (hb || car._shiftT ? 0 : Z.Ie * ratio * ratio / 2);

  const parked = gas < .04 && foot < .04 ? .25 * (1 - clamp(Math.abs(vx) / 2, 0, 1)) : 0, stop = Math.max(foot, parked) * Z.brake * m * G * R / 2;
  const h = dt / SUB; let slide = 0, ground = 0;
  for (const w of W) w._a ??= 0;
  for (let n = 0; n < SUB; n++) {
    const q = car.quat, up = rot(q, 0, 1, 0), wv = car.angVel, comp = [], arm = [];
    for (let i = 0; i < 4; i++) { const r = rot(q, hp[i].x, hp[i].y, hp[i].z), d = up[1] < .3 ? 9 : (car.pos.y + r[1]) / up[1]; arm.push([r[0] - up[0] * d, r[1] - up[1] * d, r[2] - up[2] * d]); comp.push(L0 + R - d); }
    const drag = .6 * Z.cdA * speed; let fx = -drag * v.x, fy = -m * G, fz = -drag * v.z, tx = 0, ty = 0, tz = 0;
    const lsd = clamp(Z.lsd * (W[2].omega - W[3].omega), -Z.lsdMax, Z.lsdMax); slide = 0; ground = 0;
    for (let i = 0; i < 4; i++) {
      const w = W[i], c = comp[i], back = i > 1 ? 1 : 0, [cx, cy, cz] = arm[i], I = back ? Ir : Z.Iw;
      const surf = track.surfaceAt(car.pos.x + cx, car.pos.z + cz), S = ROAD[surf] || ROAD.gravel; w.surface = surf;
      const torque = back ? dir * drive / 2 + (i === 2 ? -lsd : lsd) : 0, clamped = stop * (back ? 1 - Z.bias : Z.bias);
      if (c <= 0) { Object.assign(w, { grounded: false, compression: 0, load: 0, slipAngle: 0, slipRatio: 0, y: hp[i].y - L0 }); w.omega = (w.omega + h * torque / I) * .999; w.spin = (w.spin + w.omega * h) % (2 * PI); continue; }
      const px = v.x + wv.y * cz - wv.z * cy, py = v.y + wv.z * cx - wv.x * cz, pz = v.z + wv.x * cy - wv.y * cx;
      const load = Math.max(0, Z.k[back] * c - (py < 0 ? Z.bump : Z.rebound) * py + (c > BUMP ? 1.4e5 * (c - BUMP) : 0) + Z.arb[back] * (c - Math.max(0, comp[i ^ 1])));
      let [ux, , uz] = rot(q, Math.sin(back ? 0 : w.steer), 0, Math.cos(back ? 0 : w.steer)); const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
      const along = px * ux + pz * uz, across = px * uz - pz * ux, V = Math.max(Math.abs(along), 2.5);
      // The tread needs about a third of a metre of rolling to build side force: this is what makes turn-in feel like rubber.
      w._a += (across / V - w._a) * Math.min(1, h * Math.max(V, 4) / Z.relax);
      const kap = (w.omega * R - along) / V, kp = Z.kp * S.soft, ap = Z.ap[back] * S.soft, sx = kap / kp, sy = w._a / ap, s = Math.hypot(sx, sy) || 1e-9;
      const most = Z.mu[back] * S.mu * load * clamp(1 - Z.sens * (load - 3600), .78, 1.08), F = most * grip(s);
      let Fx = F * sx / s, Fy = -F * sy / s;
      // Wheel speed is solved with the tyre's reaction inside (stiff at low speed), then the brake holds or slows it.
      const react = 1 + h * R * R * most * Math.max(slope(s) * (sx / s) ** 2, grip(s) / s * .5) / (kp * V * I);
      w.omega += h / I * (torque - Fx * R) / react;
      const lockUp = hb && back ? 3600 : 0, abs = Math.abs(along) > 2 ? clamp(1.55 + kap * Math.sign(along) / kp, 0, 1) : 1, squeeze = (clamped * abs + lockUp) * h / (I * react);
      w.omega = Math.abs(w.omega) < squeeze ? 0 : w.omega - Math.sign(w.omega) * squeeze;
      w.omega = clamp(w.omega, -260, 260); w.spin = (w.spin + w.omega * h) % (2 * PI);
      Fx -= S.rr * load * clamp(along / 1.5, -1, 1);
      w.grounded = true; w.compression = c; w.load = load; w.y = hp[i].y - (L0 - c); w.slipAngle = Math.atan(w._a); w.slipRatio = kap; slide += Math.min(s, 4); ground++;
      const X = ux * Fx + uz * Fy, Zf = uz * Fx - ux * Fy;
      fx += X; fy += load; fz += Zf; tx += cy * Zf - cz * load; ty += cz * X - cx * Zf; tz += cx * load - cy * X;
    }
    v.x += fx / m * h; v.y += fy / m * h; v.z += fz / m * h;
    const t = rot(q, tx, ty, tz, -1), o = rot(q, wv.x, wv.y, wv.z, -1), H = Z.help;
    if (ground && vx > 4 && !hb) { // light help, only once it is sliding
      const over = clamp((Math.abs(beta) - H.from * (1 - calm)) / .15, 0, 1) * (1 + H.calm * calm), course = (fx * v.z - fz * v.x) / m / Math.max(9, speed * speed);
      t[1] += Z.Iyy * (over * H.damp * (course - o[1]) + H.back * (beta - clamp(beta, -H.far, H.far)));
    }
    if (up[1] < .97) { const lean = rot(q, 0, 1, 0, -1); t[2] -= 60 * Z.Izz * (lean[0] - clamp(lean[0], -.16, .16)); } // never rolls over
    o[0] += (t[0] + (Z.Iyy - Z.Izz) * o[1] * o[2]) / Z.Ixx * h; o[1] += (t[1] + (Z.Izz - Z.Ixx) * o[2] * o[0]) / Z.Iyy * h; o[2] += (t[2] + (Z.Ixx - Z.Iyy) * o[0] * o[1]) / Z.Izz * h;
    const [ox, oy, oz] = rot(q, ...o); car.angVel = { x: ox, y: oy, z: oz };
    car.pos.x += v.x * h; car.pos.y = Math.max(.25, car.pos.y + v.y * h); car.pos.z += v.z * h;
    const k = h / 2, x = q.x + k * (ox * q.w + oy * q.z - oz * q.y), y = q.y + k * (oy * q.w + oz * q.x - ox * q.z), z = q.z + k * (oz * q.w + ox * q.y - oy * q.x), wq = q.w - k * (ox * q.x + oy * q.y + oz * q.z), l = Math.hypot(x, y, z, wq);
    car.quat = { x: x / l, y: y / l, z: z / l, w: wq / l };
  }
  car.airborne = !ground; car.speedKmh = Math.hypot(v.x, v.y, v.z) * 3.6; car.sliding = ground ? clamp((slide / ground - 1) / 1.5, 0, 1) : 0;
  car._flipT = rot(car.quat, 0, 1, 0)[1] < .3 ? car._flipT + dt : 0; if (car._flipT > 2) resetCar(car, track);
}
