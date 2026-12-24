// The one driving model, for every car. Pure JS, no three.js. Frame: metres, +X left, +Y up, +Z forward, ground at y = 0.
// The idea: both sticks ask for force, not for angles. Trigger = share of the push the car has, stick = share of the
// cornering force the front tyres have. Slides come from the tyres; the wheel then self-steers into them like a real
// castored front end, and the player adds the rest.
// feel and assists are optional: without them every car drives in the feel Gus approved ('rally', ABS on, no other help).
const G = 9.81, PI = Math.PI, SUB = 8, UP = { x: 0, y: 1, z: 0 }, REST = .10, L0 = .35, HP_Y = .08, BUMP = .26, BRAKE_DEFAULT = 35; // rest compression, droop length, hardpoint height, bump stop (m)
const T = {
  tail: .15, relax: .32,                             // grip lost past the peak, relaxation length (m)
  castor: .72, castorKeys: .86, free: .95, hands: 5.2, // share of the slide the wheel follows by itself, rad/s
  push: 1.22,                                        // full trigger asks for 22% more than the driven tyres hold: enough to slide it, not to light it up
  help: { from: .12, damp: 1.5, calm: 2.2, far: .62, back: 7 }, // light help: calms how fast a slide swings, more with the stick let go so it can't fishtail; pulls back only past ~36 deg
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function rot(q, x, y, z, s = 1) { // rotate by q (s = -1: by its inverse)
  const qx = q.x * s, qy = q.y * s, qz = q.z * s, tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  return [x + q.w * tx + (qy * tz - qz * ty), y + q.w * ty + (qz * tx - qx * tz), z + q.w * tz + (qx * ty - qy * tx)];
}
const quatY = h => ({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) });
const hardpoint = (C, i) => ({ x: i % 2 ? -C.track / 2 : C.track / 2, y: HP_Y, z: i < 2 ? C.wheelbase * (1 - C.wf) : -C.wheelbase * C.wf });
export const wheelLocal = (C, i) => { const h = hardpoint(C, i); return { x: h.x, y: h.y - (L0 - REST), z: h.z }; }; // wheel centre at rest

export function createCar(spec, start) {
  return { spec, _hp: [0, 1, 2, 3].map(i => hardpoint(spec, i)), pos: { x: start.pos.x, y: start.pos.y - .08, z: start.pos.z }, quat: quatY(start.heading),
    vel: { x: 0, y: 0, z: 0 }, angVel: { x: 0, y: 0, z: 0 },
    wheels: [0, 1, 2, 3].map(i => ({ compression: REST, spin: 0, omega: 0, steer: 0, slipAngle: 0, slipRatio: 0, grounded: true, surface: 'tarmac', load: 0, y: wheelLocal(spec, i).y, _a: 0 })),
    rpm: 1100, gear: 1, speedKmh: 0, steerAngle: 0, sliding: 0, airborne: false, _g: 1, _rev: false, _shiftT: 0, _flipT: 0 };
}
// Back on the road, at the nearest point of the route, standing still.
export function resetCar(car, place) {
  const c = place.recovery ? place.recovery(car) : place.centerline[place.nearest(car.pos.x, car.pos.z).i];
  car.pos = { x: c.x, y: (c.y || 0) + .55, z: c.z }; car.quat = quatY(Math.atan2(c.dirX, c.dirZ)); car.vel = { x: 0, y: 0, z: 0 }; car.angVel = { x: 0, y: 0, z: 0 };
  Object.assign(car, { _brakePressure: 0, _reverseWait: 0, _kick: 0, _gas: 0, _hurt: 0, _ask: 0, _line: 0, _last: null, _short: 0, _course: 0, _rearSide: 0, steerAngle: 0, _g: 1, _rev: false, _flipT: 0, _shiftT: 0, _hold: 0, gear: 1 });
  for (const w of car.wheels) Object.assign(w, { omega: 0, steer: 0, load: 0, _a: 0 });
}

// Feels change the settings above, never the model. grip = tyres, front and rear; slick = rear grip given up while sliding under power, so a slide keeps going; front = share of an all-wheel-drive car's front drive kept; esc = slide angle (rad) where stability control steps in.
export const FEELS = {
  rally: {},
  street: { grip: [1.06, 1.08], push: 1.08, help: { from: .08, damp: 2.6, calm: 2, far: .45, back: 9 }, esc: .1 },
  arcade: { grip: [1.3, 1.36], push: 1.14, power: 1.2, slick: .3, hands: 6.5, help: { from: .1, damp: 2.4, calm: 2.2, far: .6, back: 9 }, esc: .16 },
  // drift2, on trial. Rebuilt from Gus's recording of Dec 24, 2026: he keeps the trigger down, throws the stick all the way over and lets go again.
  // So: stick held over = slide, as far as the stick (reach, rad); let go, or steer against it = straight again with the gas still down, never
  // thrown to the other side. A quick tap (under wait s) only changes lanes. The front wheels do the work, as a good driver's hands would:
  // step() finds the front tyre force that swings the car to the angle, and the steering angle that makes that force.
  // line = extra pull to the inside (m/s2) and scrub = speed shed above ~40 km/h, so a slide fits a 12 m street instead of running wide;
  // smoke = how far the rear wheels may spin; spin / easy = share of the rear grip the trigger uses in a wanted slide / while it straightens;
  // kick = extra push from stabbing the trigger; boost, loose, bite = engine, rear grip given up, front grip gained while sideways.
  // After a wall the car stops turning and takes a breath (_hurt). Measure with tools/gus-lab.mjs.
  drift2: { grip: [1.07, 1.04], tail: .06, power: 1.15, push: 1.3, front: .15, castor: .8, castorKeys: .9, hands: 16, help: { from: .05, damp: 1, calm: 1.6, far: 1.05, back: 10 }, esc: .6,
    slide: { reach: .8, most: .92, quick: 3.6, stiff: 10, spin: .9, kick: .55, lock: .98, boost: .5, loose: .1, bite: .3, line: 9, scrub: 5, easy: .6, smoke: 1, wait: .25 } },
  // The drifting Gus knows. He tried drift2 on Dec 24, 2026 and did not like it.
  drift: { grip: [1.08, .97], push: 1.42, slick: .1, front: .2, castor: .8, castorKeys: .9, hands: 7, help: { from: .1, damp: 1.8, calm: 2.2, far: .75, back: 9 }, esc: .6 },
};
for (const k in FEELS) FEELS[k] = { grip: [1, 1], power: 1, slick: 0, front: 1, esc: .2, slide: null, ...T, ...FEELS[k] };
// mu = grip against damp tarmac, rr = rolling drag, soft = how much more slip the tyre needs, tail = how sharply it lets go past the peak.
export const SURFACES = {
  tarmac: { mu: 1, rr: .013, soft: 1, tail: 1 }, dry: { mu: 1.08, rr: .013, soft: 1, tail: 1 }, wet: { mu: .82, rr: .016, soft: 1.05, tail: 1.2 },
  packed: { mu: .74, rr: .025, soft: 1.5, tail: .6 }, dirt: { mu: .7, rr: .03, soft: 1.6, tail: .5 }, sand: { mu: .52, rr: .11, soft: 2, tail: .2 },
  verge: { mu: .66, rr: .04, soft: 1.3, tail: 1 }, gravel: { mu: .56, rr: .1, soft: 1.7, tail: 1 }, // gravel = a run-off trap; a gravel road is dirt
};
const on = w => SURFACES[w.surface] || SURFACES.gravel;
const torqueAt = (C, r) => { let i = 0; while (i < C.rpm.length - 2 && r > C.rpm[i + 1]) i++; return C.torque * (C.tq[i] + (C.tq[i + 1] - C.tq[i]) * clamp((r - C.rpm[i]) / (C.rpm[i + 1] - C.rpm[i]), 0, 1)); };
// Tyre force share at slip s (1 = peak): brush model up to the peak, then a gentle fall, so it lets go gradually.
const grip = (s, tail) => s < 1 ? 1 - (1 - s) ** 3 : 1 - tail * (1 - Math.exp((1 - s) * .5));
const slope = s => s < 1 ? 3 * (1 - s) ** 2 : 0;
const slipFor = share => 1 - Math.cbrt(1 - share); // inverse of the brush model

export function step(car, inp, place, dt) {
  const C = car.spec, T = FEELS[inp.feel] || FEELS.rally, help = inp.assists || {}, revs = C.redline / 6600, AWD = C.front * T.front;
  const W = car.wheels, hp = car._hp, R = car.spec.wheelRadius, m = C.mass, a = hp[0].z, b = -hp[2].z, wb = a + b;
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
  const vs = Math.max(vx, .5), S0 = on(W[0]), S1 = on(W[1]), hold0 = (S0.mu + S1.mu) / 2, soft0 = (S0.soft + S1.soft) / 2, ay = C.mu[0] * T.grip[0] * hold0 * .97 * G,
     tight = Math.tan(C.lock * .86) / wb;
  const bend = -Math.sign(st) * Math.min(Math.abs(st) * ay / (vs * vs), Math.abs(st) * tight), share = Math.min(.97, Math.abs(bend) * vs * vs / ay), side = Math.sign(bend);
  const settled = Math.atan(wb * bend) - side * C.ap[1] * soft0 * slipFor(share * .93), travel = Math.atan2(vy + a * car.angVel.y, vs);
  const calm = (1 - Math.min(1, Math.abs(st) * 1.6)) ** 2; // 1 = hands off the stick
  const live = rev ? 0 : clamp((vx - 3) / 6, 0, 1), follow = inp.keyboard ? T.castorKeys : T.castor, castor = (follow + (T.free - follow) * calm) * live; // hands off: the wheel runs fully into the slide
  const want = rev ? -st * C.lock * .86 : clamp(settled + side * C.ap[0] * soft0 * slipFor(share) + castor * (travel - settled), -C.lock, C.lock);
  // Drift: D says how much of the steering belongs to the slide, 0 to 1.
  const D = T.slide, side0 = Math.atan2(vy, Math.max(.5, vx)), sliding = D && !rev ? clamp((Math.abs(side0) - .07) / .13, 0, 1) * clamp((speed - 1.2) / 2, 0, 1) : 0, lockNow = D ? C.lock + (D.lock - C.lock) * sliding : C.lock; let aim = want;
  let flick = 0, into = 0; car._short = 0;
  if (D) { // a wall stops the car between two steps: for a moment after that it only settles
    const was = car._last; if (was && Math.hypot(v.x - was[0], v.z - was[1]) > 1.2) { car._hurt = .7; car.angVel.y *= .3; } car._hurt = Math.max(0, (car._hurt || 0) - dt);
    into = sliding ? clamp(st * Math.sign(side0) * 2, 0, 1) : 0; car._line = into > (car._line || 0) ? into : Math.max(0, (car._line || 0) - dt * 2.5); // how much the driver wants this slide: 0 with the stick let go or against it
  }
  if (sliding) {
    flick = clamp(-st * Math.sign(side0) * 2.2 - .3, 0, 1); // the stick is steering against the slide
    const slow = clamp(1 - speed / 9, 0, 1), goal = st * side0 > 0 ? clamp(Math.sign(st) * Math.abs(st) ** .75 * D.reach * (1 + slow * .4), -D.most - slow * .4, D.most + slow * .4) : 0; // + = nose right, like the stick. Let go or steer against it: straight again, never thrown to the other side
    const turn = (car._course || 0) - clamp(D.quick * (1 + .5 * flick + .3 * (1 - into)) * (goal - side0), -4.2, 4.2), alpha = clamp(D.stiff * (turn - car.angVel.y), -22, 22), load = Math.max(500, W[0].load + W[1].load), able = C.mu[0] * T.grip[0] * (1 + D.bite * sliding) * hold0 * load;
    const force = (C.Iyy * alpha + b * (car._rearSide || 0)) / (a * Math.max(.5, Math.cos(car.steerAngle))), part = clamp(force / able, -.985, .985);
    car._short = thr > .1 && side0 * (goal - side0) > 0 ? clamp(Math.abs(force) / able - .8, 0, 1) : 0; // the front has nothing left and the driver wants more angle: let the rear go a little
    aim = want + (clamp(travel + Math.sign(part) * Math.atan(C.ap[0] * soft0 * slipFor(Math.abs(part))), -lockNow, lockNow) - want) * sliding;
  }
  car.steerAngle += clamp((aim - car.steerAngle) * Math.min(1, dt * (24 + 20 * sliding)), -T.hands * dt, T.hands * dt);
  W[0].steer = W[1].steer = car.steerAngle;

  // Gearbox: shifts up near the redline, kicks down on throttle or braking, and holds the gear while sideways.
  const wr = AWD * (W[0].omega + W[1].omega) / 2 + (1 - AWD) * (W[2].omega + W[3].omega) / 2, rpmIn = g => Math.abs(wr) * g * C.final * 30 / PI, sideways = Math.abs(beta) > .16 && speed > 6;
  car._shiftT = Math.max(0, car._shiftT - dt); car._hold = Math.max(0, (car._hold || 0) - dt);
  if (rev) car._g = 1;
  else if (!car._shiftT) {
    const now = rpmIn(C.gears[car._g - 1]), lower = car._g > 1 ? rpmIn(C.gears[car._g - 2]) : 1e9;
    if (sliding > .5 && thr > .3 && car._g > 1 && !car._hold && lower < 6100 * revs) { car._g--; car._shiftT = .05; car._hold = .4; } // sideways it wants the gear with the power
    else if (now > C.redline - (sideways ? 40 : 130) && car._g < C.gears.length && !(sideways && now < C.redline + 250)) { car._g++; car._shiftT = .13; car._hold = .5; }
    else if (!car._hold && car._g > 1 && lower < (foot > .2 ? 5300 : thr > .75 ? 5000 : 2900) * revs) { car._g--; car._shiftT = .1; car._hold = .25; }
  }
  const ratio = (rev ? C.reverse : C.gears[car._g - 1]) * C.final, geared = Math.abs(wr) * ratio * 30 / PI;
  const rpm = Math.max(900, geared, car._g === 1 && gas > .02 ? 1100 + 3300 * revs * gas : 0); // clutch slips in first
  if (D) { car._kick = thr > .7 && (car._gas || 0) < .35 && Math.abs(st) > .3 && speed > 6 && speed < 45 ? .35 : Math.max(0, (car._kick || 0) - dt); car._gas = (car._gas || 0) + (thr - (car._gas || 0)) * Math.min(1, dt * 9); } // a stab at the trigger lets the flywheel kick the tail out
  // Trigger = push: 100% is what the engine has, or a little more than the rear tyres hold if that is less.
  const full = torqueAt(C, car._g === 1 ? Math.max(geared, 4400 * revs) : rpm) * ratio * C.eff * T.power * (D ? 1 + D.boost * Math.max(into, car._kick > 0 ? 2 : 0) : 1), rearHold = C.mu[1] * T.grip[1] * on(W[2]).mu * (W[2].load + W[3].load || m * G * .5) * R;
  if (D) car._ask = Math.abs(st) > .55 || into > .4 ? Math.min(1, (car._ask || 0) + dt / D.wait) : Math.max(0, (car._ask || 0) - dt * 5); // a tap on the stick is a lane change, holding it over starts a slide
  const lazy = D ? (1 - car._ask ** 2) * clamp(speed / 6 - .5, 0, 1) : 0, free = D ? T.push * C.push + (.94 - T.push * C.push) * lazy : 0; // stick let go: no more push than the tyres hold, so full gas pulls it straight
  const pushNow = D ? car._hurt ? .7 : (free + (D.easy + (D.spin - D.easy) * into - free) * sliding) * (1 + D.kick * (car._kick > 0 ? 1 : 0)) : T.push * C.push;
  const hold = (help.tcs ? .96 : pushNow) * (AWD ? Math.min(rearHold / (1 - AWD), C.mu[0] * T.grip[0] * hold0 * (W[0].load + W[1].load || m * G * .5) * R / AWD) : rearHold);
  let drive = car._shiftT || hb || geared > C.redline + 300 ? 0 : (D ? gas ** (1 - .4 * sliding) : gas) * Math.min(full, hold); // sideways, the first half of the trigger already keeps the wheels turning
  if (sliding && drive > 0) drive *= 1 - sliding * (1 - clamp(1.6 - (W[2].slipRatio + W[3].slipRatio) / 2 / (D.smoke * (1 + 2 * clamp(1.5 - speed / 9, 0, 1))), .25, 1)); // wheels that only spin give no line: enough for smoke, no more
  if (!car._shiftT && !hb) drive -= (1 - gas) * (22 + .009 * geared) * ratio * clamp(geared / 700, 0, 1) * (wr * dir < 0 ? -1 : 1); // engine braking always works against the wheels, also when a car in gear is rolling backwards
  // Traction control eases off as the driven wheels spin up or the car steps out; stability control backs off with the slide.
  if (help.tcs && drive > 0) drive *= clamp(1.5 - Math.max(...W.map((w, i) => i > 1 || AWD ? w.slipRatio * dir : 0)) / (C.kp * soft0), .1, 1) * clamp(1.6 - Math.abs(beta) / (T.esc * 1.6), .3, 1);
  const swerve = help.stability && !rev && !hb && vx > 5 ? clamp((Math.abs(beta) - T.esc) / .1, 0, 1) : 0; if (drive > 0) drive *= 1 - .7 * swerve;
  car.rpm += clamp(rpm - car.rpm, -14000 * dt, 22000 * dt); car.gear = rev ? -1 : car._g;
  const Ie = hb || car._shiftT ? 0 : C.Ie * ratio * ratio / 2, Ir = C.Iw + Ie * (1 - AWD), If = C.Iw + Ie * AWD;

  const parked = gas < .04 && foot < .04 ? .25 * (1 - clamp(Math.abs(vx) / 2, 0, 1)) : 0, stop = Math.max(foot, parked) * C.brake * m * G * R / 2;
  const slick = D ? 1 - (D.loose + .4 * car._short) * Math.max(into, .5 * (car._kick > 0)) : 1 - T.slick * thr * clamp((Math.abs(beta) - .1) / .12, 0, 1), bite = D ? 1 + D.bite * sliding : 1, h = dt / SUB; let slide = 0, ground = 0, rearSide = 0, course0 = 0;
  // The ground under each wheel, as a flat plate that is exact for the whole step: height and slope at the wheel.
  const plate = (x, z) => { const n = place.normalAt?.(x, z, car.pos.y) || UP; return { x, y: place.heightAt?.(x, z, car.pos.y) || 0, z, n }; }; // the car's height says which level it is on, where one road runs under another
  const under = W.map((w, i) => { const r = rot(car.quat, hp[i].x, hp[i].y - L0, hp[i].z), x = car.pos.x + r[0], z = car.pos.z + r[2]; w.surface = place.surfaceAt(x, z); return plate(x, z); }), mid = plate(car.pos.x, car.pos.z), N = mid.n;
  for (let n = 0; n < SUB; n++) {
    const q = car.quat, up = rot(q, 0, 1, 0), wv = car.angVel, comp = [], arm = [];
    for (let i = 0; i < 4; i++) { const r = rot(q, hp[i].x, hp[i].y, hp[i].z), g = under[i], n = g.n, face = up[0] * n.x + up[1] * n.y + up[2] * n.z, d = face < .3 ? 9 : ((car.pos.x + r[0] - g.x) * n.x + (car.pos.y + r[1] - g.y) * n.y + (car.pos.z + r[2] - g.z) * n.z) / face; arm.push([r[0] - up[0] * d, r[1] - up[1] * d, r[2] - up[2] * d]); comp.push(L0 + R - d); }
    const drag = .6 * C.cdA * speed; let fx = -drag * v.x, fy = -m * G, fz = -drag * v.z, tx = 0, ty = 0, tz = 0;
    const lock = (a, b) => clamp(C.lsd * (a - b), -C.lsdMax, C.lsdMax), lsd = lock(W[2].omega, W[3].omega), lsdF = AWD ? lock(W[0].omega, W[1].omega) : 0, centre = AWD && !hb ? lock(W[0].omega + W[1].omega, W[2].omega + W[3].omega) / 2 * T.front : 0; slide = 0; ground = 0;
    for (let i = 0; i < 4; i++) {
      const w = W[i], c = comp[i], back = i > 1 ? 1 : 0, [cx, cy, cz] = arm[i], I = back ? Ir : If, n = under[i].n;
      const S = on(w);
      const torque = back ? dir * drive * (1 - AWD) / 2 + (i === 2 ? -lsd : lsd) + centre : AWD ? dir * drive * AWD / 2 + (i ? lsdF : -lsdF) - centre : 0, clamped = stop * (back ? 1 - C.bias : C.bias);
      if (c <= 0) { Object.assign(w, { grounded: false, compression: 0, load: 0, slipAngle: 0, slipRatio: 0, y: hp[i].y - L0 }); w.omega = (w.omega + h * torque / I) * .999; w.spin = (w.spin + w.omega * h) % (2 * PI); continue; }
      const px = v.x + wv.y * cz - wv.z * cy, py = v.y + wv.z * cx - wv.x * cz, pz = v.z + wv.x * cy - wv.y * cx, pn = px * n.x + py * n.y + pz * n.z;
      const load = Math.max(0, C.k[back] * c - (pn < 0 ? C.bump : C.rebound) * pn + (c > BUMP ? 1.4e5 * (c - BUMP) : 0) + C.arb[back] * (c - Math.max(0, comp[i ^ 1])));
      let [ux, uy, uz] = rot(q, Math.sin(back ? 0 : w.steer), 0, Math.cos(back ? 0 : w.steer)); const into = ux * n.x + uy * n.y + uz * n.z; ux -= into * n.x; uy -= into * n.y; uz -= into * n.z; // rolling direction, laid onto the ground
      const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul; const lx = n.y * uz - n.z * uy, ly = n.z * ux - n.x * uz, lz = n.x * uy - n.y * ux; // and sideways
      const along = px * ux + py * uy + pz * uz, across = px * lx + py * ly + pz * lz, V = Math.max(Math.abs(along), 2.5);
      // The tread needs about a third of a metre of rolling to build side force: this is what makes turn-in feel like rubber.
      w._a += (across / V - w._a) * Math.min(1, h * Math.max(V, 4) / T.relax);
      const kap = (w.omega * R - along) / V, kp = C.kp * S.soft, ap = C.ap[back] * S.soft, sx = kap / kp, sy = w._a / ap, s = Math.hypot(sx, sy) || 1e-9;
      const most = C.mu[back] * T.grip[back] * (back ? slick : bite) * S.mu * load * clamp(1 - C.sens * (load - 3600), .78, 1.08), g = grip(s, T.tail * S.tail), F = most * g;
      let Fx = F * sx / s, Fy = -F * sy / s;
      // Wheel speed is solved with the tyre's reaction inside (stiff at low speed), then the brake holds or slows it.
      const react = 1 + h * R * R * most * Math.max(slope(s) * (sx / s) ** 2, g / s * .5) / (kp * V * I);
      w.omega += h / I * (torque - Fx * R) / react;
      const lockUp = hb && back ? 3600 : 0, abs = help.abs !== false && Math.abs(along) > 2 ? clamp(1.55 + kap * Math.sign(along) / kp, 0, 1) : 1, squeeze = (clamped * abs + lockUp) * h / (I * react);
      w.omega = Math.abs(w.omega) < squeeze ? 0 : w.omega - Math.sign(w.omega) * squeeze;
      w.omega = clamp(w.omega, -260, 260); w.spin = (w.spin + w.omega * h) % (2 * PI);
      Fx -= S.rr * load * clamp(along / 1.5, -1, 1);
      w.grounded = true; w.compression = c; w.load = load; w.y = hp[i].y - (L0 - c); w.slipAngle = Math.atan(w._a); w.slipRatio = kap; slide += Math.min(s, 4); ground++;
      const X = ux * Fx + lx * Fy + n.x * load, Y = uy * Fx + ly * Fy + n.y * load, Zf = uz * Fx + lz * Fy + n.z * load;
      if (back) rearSide += Fy;
      fx += X; fy += Y; fz += Zf; tx += cy * Zf - cz * Y; ty += cz * X - cx * Zf; tz += cx * Y - cy * X;
    }
    if (D && car._line && ground) { // the line: a drift that fits a street. Extra pull to the inside, and it sheds speed when it is too fast for the corner
      const S = Math.max(1, Math.hypot(v.x, v.z)), pull = m * D.line * hold0 * car._line * Math.min(1, Math.abs(side0) * 4) * clamp(speed / 7 - .8, 0, 1) * -Math.sign(side0) / S, shed = m * D.scrub * into * clamp((speed - 11) / 9, 0, 1) / S;
      fx += pull * v.z - shed * v.x; fz += -pull * v.x - shed * v.z;
    }
    course0 += (fx * v.z - fz * v.x) / m / Math.max(9, speed * speed);
    v.x += fx / m * h; v.y += fy / m * h; v.z += fz / m * h;
    const t = rot(q, tx, ty, tz, -1), o = rot(q, wv.x, wv.y, wv.z, -1), H = T.help;
    if (ground && vx > 4 && !hb) { // light help, only once it is sliding
      const over = clamp((Math.abs(beta) - H.from * (1 - calm)) / .15, 0, 1) * (1 + H.calm * calm), course = (fx * v.z - fz * v.x) / m / Math.max(9, speed * speed);
      t[1] += C.Iyy * (over * H.damp * (1 - flick) * (course - o[1]) + H.back * (beta - clamp(beta, -H.far, H.far)) + swerve * 6 * (course - o[1] + (beta - Math.sign(beta) * T.esc) * 1.5));
    }
    if (D && ground && !rev && !hb) { // past any angle worth having, or just off a wall: stop turning, then point where it is going
      const far = Math.atan2(vy, vx), lost = clamp((Math.abs(far) - 1.15) / .3, 0, 1), calmer = Math.max(lost, car._hurt > 0 ? 1 : 0); t[1] += C.Iyy * calmer * (-7 * o[1] + (Math.abs(far) < 2.6 && speed > 3 ? 9 * clamp(far, -1, 1) : 0));
    }
    if (!ground) { t[0] -= C.Ixx * 1.6 * o[0]; t[1] -= C.Iyy * .5 * o[1]; t[2] -= C.Izz * 1.6 * o[2]; } // in the air it settles instead of tumbling
    if (up[0] * N.x + up[1] * N.y + up[2] * N.z < .97) { const lean = rot(q, N.x, N.y, N.z, -1); t[2] -= 60 * C.Izz * (lean[0] - clamp(lean[0], -.16, .16)); } // never rolls over
    o[0] += (t[0] + (C.Iyy - C.Izz) * o[1] * o[2]) / C.Ixx * h; o[1] += (t[1] + (C.Izz - C.Ixx) * o[2] * o[0]) / C.Iyy * h; o[2] += (t[2] + (C.Ixx - C.Iyy) * o[0] * o[1]) / C.Izz * h;
    const [ox, oy, oz] = rot(q, ...o); car.angVel = { x: ox, y: oy, z: oz };
    car.pos.x += v.x * h; car.pos.y += v.y * h; car.pos.z += v.z * h;
    const low = .25 + mid.y - ((car.pos.x - mid.x) * N.x + (car.pos.z - mid.z) * N.z) / N.y; // the floor pan touches down
    if (car.pos.y < low) { car.pos.y = low; const vn = v.x * N.x + v.y * N.y + v.z * N.z; if (vn < 0) { v.x -= vn * N.x; v.y -= vn * N.y; v.z -= vn * N.z; } }
    const k = h / 2, x = q.x + k * (ox * q.w + oy * q.z - oz * q.y), y = q.y + k * (oy * q.w + oz * q.x - ox * q.z), z = q.z + k * (oz * q.w + ox * q.y - oy * q.x), wq = q.w - k * (ox * q.x + oy * q.y + oz * q.z), l = Math.hypot(x, y, z, wq);
    car.quat = { x: x / l, y: y / l, z: z / l, w: wq / l };
  }
  if (D) { car._last = [v.x, v.z]; car._rearSide = rearSide / SUB; car._course = (car._course || 0) + (course0 / SUB - (car._course || 0)) * .5; }
  car.airborne = !ground; car.speedKmh = Math.hypot(v.x, v.y, v.z) * 3.6; car.sliding = ground ? clamp((slide / ground - 1) / 1.5, 0, 1) : 0;
  car._flipT = rot(car.quat, 0, 1, 0).reduce((s, x, i) => s + x * [N.x, N.y, N.z][i], 0) < .3 ? car._flipT + dt : 0; if (car._flipT > 2) resetCar(car, place);
}
