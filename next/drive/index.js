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
const hardpoint = (C, i) => ({ x: i % 2 ? -C.track / 2 : C.track / 2, y: HP_Y + (C.drop || 0), // drop: how much lower the body sits on its wheels (m)
  z: i < 2 ? C.wheelbase * (1 - C.wf) : -C.wheelbase * C.wf });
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
  Object.assign(car, { _brakePressure: 0, _reverseWait: 0, steerAngle: 0, _g: 1, _rev: false, _flipT: 0, _shiftT: 0, _hold: 0, _hurt: 0, _last: null, _swing: 0, _calm: 0, _boost: 0, gear: 1 });
  for (const w of car.wheels) Object.assign(w, { omega: 0, steer: 0, load: 0, _a: 0 });
}

// launch = extra grip of the driven tyres when pulling away straight, shove = extra pull from the engine there (Gus, Dec 24, 2026: too slow off the line in Street, Arcade and Drift). Rally and Drift (old) have none: they stay as approved.
// Feels change the settings above, never the model. grip = tyres, front and rear; slick = rear grip given up while sliding under power, so a slide keeps going; front = share of an all-wheel-drive car's front drive kept; esc = slide angle (rad) where stability control steps in.
export const FEELS = {
  rally: {},
  street: { grip: [1.06, 1.08], push: 1.08, launch: .4, shove: .25, help: { from: .08, damp: 2.6, calm: 2, far: .45, back: 9 }, esc: .1 },
  arcade: { grip: [1.3, 1.36], push: 1.14, launch: .55, shove: .4, power: 1.2, slick: .3, hands: 6.5, help: { from: .1, damp: 2.4, calm: 2.2, far: .6, back: 9 }, esc: .16 },
  // The drift Gus chose on Dec 24, 2026 ("this is it great!"). lock, catch, land and settle came from his own drive: steering all the way against a big slide
  // he sat on the steering stop for 1.3 to 2.4 s and lost half his speed. Now, only while he steers hard against it, the wheel turns further (lock, rad) and
  // follows the slide fully (catch), and the last part is calmer so it doesn't swing past (land). A wall no longer leaves it spinning (settle, s).
  // The same day, after another recording: a bit more rear grip (.97 -> 1.03) and smaller slides (far .75 -> .65), and a slower swing from side to side below 75 km/h (flow.slow). Later that day: a little less grip again (1.03 -> 1) and a softer launch.
  drift: { grip: [1.08, 1], push: 1.42, launch: .12, shove: 0, slick: .1, front: .2, castor: .8, castorKeys: .9, hands: 7, help: { from: .1, damp: 1.8, calm: 2.2, far: .65, back: 9 }, esc: .6, lock: .96, catch: 1, land: 3, flow: { rate: 1.6, slow: .5, arm: .2, keep: .9, from: 1, full: .3, past: .1, out: .5, quick: 6 }, settle: .6 },
  // The drift from before Dec 24, 2026, back in the menu because Gus asked for it. Leave every number alone.
  driftold: { grip: [1.08, .97], push: 1.42, slick: .1, front: .2, castor: .8, castorKeys: .9, hands: 7, help: { from: .1, damp: 1.8, calm: 2.2, far: .75, back: 9 }, esc: .6 },
};
for (const k in FEELS) FEELS[k] = { grip: [1, 1], power: 1, slick: 0, front: 1, esc: .2, lock: 0, catch: 1, land: 0, flow: { rate: 0, slow: 1 }, settle: 0, launch: 0, shove: 0, ...T, ...FEELS[k] };
// Houston on your own and the Houston career (Dec 29, 2026): cars built by drive/houston.js, and only those. The spec carries the flag, never the feel's name.
// The engine gives what it gives, and the tyre alone decides what reaches the road: no push cap, no launch help, no hand on the car's nose in a slide. The wheel follows
// a slide only as much as a real castored one, and steering into it yourself gives the rest: follow = by itself, free = with the stick let go, and up to all of it with the stick.
export const HOUSTON = { ...FEELS.rally, grip: [1.1, 1.15], castor: .3, castorKeys: .5, free: .62, hands: 7.5, help: { from: .1, damp: 0, calm: 0, far: 9, back: 0 }, esc: .1 };
export const feelOf = (spec, feel) => spec.houston ? HOUSTON : FEELS[feel] || FEELS.rally;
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

// A car can have numbers of its own for one feel: spec.own[feel]. grip multiplies mu, so parts bought in the career still count.
const owns = new WeakMap();
export function specIn(spec, feel) {
  const own = !spec.houston && spec.own?.[feel]; if (!own) return spec; let all = owns.get(spec); if (!all) owns.set(spec, all = {});
  return all[feel] ??= { ...spec, ...own, mu: spec.mu.map((m, i) => m * (own.grip?.[i] ?? 1)) };
}
export function step(car, inp, place, dt) {
  const C = specIn(car.spec, inp.feel), H = !!C.houston, T = feelOf(C, inp.feel), help = inp.assists || {}, revs = C.redline / 6600, AWD = C.front * T.front;
  const W = car.wheels, hp = car._hp, R = car.spec.wheelRadius, m = C.mass, a = hp[0].z, b = -hp[2].z, wb = a + b;
  const thr = clamp(inp.throttle || 0, 0, 1), pedal = clamp(inp.brake || 0, 0, 1), st = clamp(inp.steer || 0, -1, 1), hb = !!inp.handbrake;
  const f0 = rot(car.quat, 0, 0, 1), l0 = rot(car.quat, 1, 0, 0), v = car.vel;
  const vx = v.x * f0[0] + v.y * f0[1] + v.z * f0[2], vy = v.x * l0[0] + v.y * l0[1] + v.z * l0[2], speed = Math.hypot(v.x, v.z);
  const beta = Math.atan2(vy, Math.max(3, vx)); // + = nose right of travel

  if (T.settle) { const was = car._last; if (was && Math.hypot(v.x - was[0], v.z - was[1]) > 1.2) { car._hurt = T.settle; car.angVel.y *= .35; } car._hurt = Math.max(0, (car._hurt || 0) - dt); } // a wall stopped it between two steps

  // Brake pressure (Brake sensitivity setting), and reverse after a short wait at standstill.
  const sens = clamp(inp.brakeSensitivity ?? BRAKE_DEFAULT, 0, 100) / 100, last = car._brakePressure || 0;
  car._brakePressure = car._rev ? 0 : last + clamp(pedal ** (1.8 - .8 * sens) - last, -14 * dt, dt / (inp.keyboard ? .34 : .13) * (C.pedal?.rate || 1));
  car._reverseWait = pedal < .1 || car._rev ? 0 : speed > .4 ? .4 : Math.max(0, (car._reverseWait || 0) - dt);
  if (!car._rev && pedal > .1 && thr < .1 && vx < 1 && !car._reverseWait) car._rev = true;
  else if (car._rev && thr > .1 && vx > -1) { car._rev = false; car._g = 1; }
  const rev = car._rev, dir = rev ? -1 : 1, gas = rev ? pedal : thr, foot = rev ? thr : C.pedal ? car._brakePressure ** C.pedal.power : car._brakePressure;

  // Steering. Stick = cornering force: work out the wheel angle a settled car would need for it, then let the castor
  // follow whatever the front axle is really doing beyond that (this is the countersteer).
  const vs = Math.max(vx, .5), S0 = on(W[0]), S1 = on(W[1]), hold0 = (S0.mu + S1.mu) / 2, soft0 = (S0.soft + S1.soft) / 2, ay = C.mu[0] * T.grip[0] * hold0 * .97 * G,
     tight = Math.tan(C.lock * .86) / wb;
  const bend = -Math.sign(st) * Math.min(Math.abs(st) * ay / (vs * vs), Math.abs(st) * tight), share = Math.min(.97, Math.abs(bend) * vs * vs / ay), side = Math.sign(bend);
  const settled = Math.atan(wb * bend) - side * C.ap[1] * soft0 * slipFor(share * .93), travel = Math.atan2(vy + a * car.angVel.y, vs);
  const calm = (1 - Math.min(1, Math.abs(st) * 1.6)) ** 2; // 1 = hands off the stick: the wheel runs fully into the slide
  const live = rev ? 0 : clamp((vx - 3) / 6, 0, 1), follow = H && C.caster ? C.caster[0] : inp.keyboard ? T.castorKeys : T.castor, free = H && C.caster ? C.caster[1] : T.free, against = T.lock ? clamp(-st * Math.sign(beta) * 1.5 - .3, 0, 1) * clamp((Math.abs(beta) - .3) / .25, 0, 1) * live : 0, // steering hard against a big slide
    into = H ? clamp(-st * Math.sign(travel - settled) * clamp(Math.abs(travel - settled) / .06, 0, 1), 0, 1) : 0, // Houston: the stick turned into the slide brings the wheel round with it, in proportion
    castor = (follow + (free - follow) * calm + ((H ? 1 : T.catch) - follow) * (H ? into : against)) * live, lockNow = C.lock + (H ? (C.angle || 0) * into : (T.lock - C.lock) * against); // angle: further than the wheels normally turn, only against a slide (drift suspension)
  const want = rev ? -st * C.lock * .86 : clamp(settled + side * C.ap[0] * soft0 * slipFor(share) + castor * (travel - settled), -lockNow, lockNow);
  const hands = C.hands || T.hands, relax = C.relax || T.relax; // Houston: quick or slow steering, stiff or tall tyres
  car.steerAngle += clamp((want - car.steerAngle) * Math.min(1, dt * (C.quick || 24)), -hands * dt, hands * dt);
  W[0].steer = W[1].steer = car.steerAngle;

  // Gearbox: shifts up near the redline, kicks down on throttle or braking, and holds the gear while sideways.
  const wr = AWD * (W[0].omega + W[1].omega) / 2 + (1 - AWD) * (W[2].omega + W[3].omega) / 2, rpmIn = g => Math.abs(wr) * g * C.final * 30 / PI, sideways = Math.abs(beta) > .16 && speed > 6;
  car._shiftT = Math.max(0, car._shiftT - dt); car._hold = Math.max(0, (car._hold || 0) - dt);
  if (rev) car._g = 1;
  else if (!car._shiftT) {
    const now = rpmIn(C.gears[car._g - 1]), lower = car._g > 1 ? Math.max(rpmIn(C.gears[car._g - 2]), H ? speed / R * C.gears[car._g - 2] * C.final * 30 / PI : 0) : 1e9; // Houston: locked wheels, on the brakes or the handbrake, are no reason to change down
    const rolling = !H || Math.abs(vx) / R * C.gears[car._g - 1] * C.final * 30 / PI > C.redline * .62; // spinning wheels are no reason to change up
    if (now > C.redline - (sideways ? 40 : 130) && car._g < C.gears.length && rolling && !(sideways && now < C.redline + 250)) { car._g++; car._shiftT = C.shift ?? .13; car._hold = .5; }
    else if (!car._hold && car._g > 1 && lower < (foot > .2 ? 5300 : thr > .75 ? 5000 : 2900) * revs) { car._g--; car._shiftT = C.shift ? C.shift * .75 : .1; car._hold = .25; }
  }
  const ratio = (rev ? C.reverse : C.gears[car._g - 1]) * C.final, geared = Math.abs(wr) * ratio * 30 / PI;
  const rpm = Math.max(900, geared, car._g === 1 && gas > .02 ? 1100 + 3300 * revs * gas : 0); // clutch slips in first
  // Pulling away straight: the trigger asks for what the tyres hold instead of spinning them, and they hold more. Gone as soon as he steers for it, slides or pulls the handbrake, and faded out by 90 km/h.
  const bite = !T.launch || rev || hb ? 0 : clamp((25 - speed) / 10, 0, 1) * clamp((.5 - Math.abs(st)) / .25, 0, 1) * clamp((.13 - Math.abs(beta)) / .07, 0, 1), dig = 1 + T.launch * bite;
  // Trigger = push: 100% is what the engine has, or a little more than the rear tyres hold if that is less.
  // A turbo needs revs and an open throttle to spin up, and time. gain = extra torque at full boost.
  if (C.turbo) { const t = C.turbo, aim = gas * clamp((rpm - t.from) / (t.full - t.from), 0, 1), was = car._boost || 0; car._boost = was + (aim - was) * Math.min(1, dt / (aim > was ? t.lag : .12)); }
  const full = (C.turbo ? 1 + C.turbo.gain * car._boost : 1) * torqueAt(C, car._g === 1 ? Math.max(geared, 4400 * revs) : rpm) * ratio * C.eff * T.power * (1 + T.shove * bite), rearHold = C.mu[1] * T.grip[1] * on(W[2]).mu * (W[2].load + W[3].load || m * G * .5) * R;
  const hold = dig * (help.tcs ? .96 : T.push * C.push * (1 - bite) + bite) * (AWD ? Math.min(rearHold / (1 - AWD), C.mu[0] * T.grip[0] * hold0 * (W[0].load + W[1].load || m * G * .5) * R / AWD) : rearHold);
  let drive = car._shiftT || hb || geared > C.redline + 300 ? 0 : gas * (H ? full : Math.min(full, hold));
  if (!car._shiftT && !hb) drive -= (1 - gas) * (22 + .009 * geared) * ratio * clamp(geared / 700, 0, 1) * (wr * dir < 0 ? -1 : 1); // engine braking always works against the wheels, also when a car in gear is rolling backwards
  // Houston: traction control is the only thing that keeps the engine from asking for more than the tyres have, and it leaves them what the corner needs.
  if (H && help.tcs && drive > 0) { const side = clamp(Math.abs(car.angVel.y) * speed / (C.mu[1] * T.grip[1] * on(W[2]).mu * G), 0, .95); const front = AWD ? C.mu[0] * T.grip[0] * hold0 * (W[0].load + W[1].load || m * G * .5) * R : 0; drive = Math.min(drive, .98 * (rearHold + front) * Math.sqrt(1 - side * side)); } // all driven tyres together: the centre moves the torque to the end that has grip
  // Traction control eases off as the driven wheels spin up or the car steps out; stability control backs off with the slide.
  if (help.tcs && drive > 0) drive *= clamp((H ? 1.85 : 1.5) - Math.max(...W.map((w, i) => i > 1 || AWD ? w.slipRatio * dir : 0)) / (C.kp * soft0), .1, 1) * clamp(1.6 - Math.abs(beta) / (T.esc * 1.6), .3, 1);
  const swerve = help.stability && !rev && !hb && vx > 5 ? clamp((Math.abs(beta) - T.esc) / .1, 0, 1) : 0; if (drive > 0) drive *= 1 - .7 * swerve;
  car.rpm += clamp(rpm - car.rpm, -14000 * dt, 22000 * dt); car.gear = rev ? -1 : car._g;
  const Ie = hb || car._shiftT ? 0 : C.Ie * ratio * ratio / 2, Ir = C.Iw + Ie * (1 - AWD), If = C.Iw + Ie * AWD;
  // Houston drives all wheels through one gear train: each has its own inertia, they share the engine's, and the differentials pass torque from the faster to the slower one.
  // diff = { pre: Nm always there, power, coast: share of the axle's torque it can move across, on and off the gas }.
  const reach = [AWD / 2, AWD / 2, (1 - AWD) / 2, (1 - AWD) / 2], J = hb || car._shiftT ? 0 : C.Ie * ratio * ratio, net = [0, 0, 0, 0], stiff = [0, 0, 0, 0], brakes = [0, 0, 0, 0], D = C.diff;
  const across = axle => D.pre + (drive > 0 ? D.power : D.coast) * Math.abs(drive) * axle / 2, most2 = H ? [across(AWD), across(1 - AWD)] : null;

  const parked = gas < .04 && foot < .04 ? .25 * (1 - clamp(Math.abs(vx) / 2, 0, 1)) : 0, stop = Math.max(foot, parked) * C.brake * m * G * R / 2;
  const stopAt = BUMP - (C.drop || 0); // a lowered car meets its bump stops sooner
  const slick = 1 - T.slick * thr * clamp((Math.abs(beta) - .1) / .12, 0, 1), h = dt / SUB; let slide = 0, ground = 0;
  // The ground under each wheel, as a flat plate that is exact for the whole step: height and slope at the wheel.
  // Steering out of a slide, the nose is held to a steady swing: easing in as the slide gets small, carrying on through the middle, and easing out in the slide to the
  // other side. So a catch doesn't swing past, and left to right is one movement instead of a stop and a jump.
  if (T.land) { const hard = clamp(Math.abs(st) * 2, 0, 1), left = -Math.sign(st) * beta, ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }; // left = slide still to go (rad), below 0 on the other side
    car._swing = Math.max(left > 0 ? hard * ease(T.flow.arm, T.flow.arm + .2, left) : 0, (car._swing || 0) - dt / T.flow.keep);
    car._calm = (car._calm || 0) + (car._swing * hard * (left > 0 ? 1 - ease(T.flow.full, T.flow.from, left) : 1 - ease(T.flow.past, T.flow.out, -left)) - (car._calm || 0)) * Math.min(1, dt * T.flow.quick); }
  const land = T.land ? car._calm : 0, swing = T.flow.rate * (T.flow.slow + (1 - T.flow.slow) * clamp((speed - 9) / 12, 0, 1)); // land: 0 to 1, how much the swing is held to `swing` (rad/s at full stick; less below 75 km/h)
  const plate = (x, z) => { const n = place.normalAt?.(x, z, car.pos.y) || UP; return { x, y: place.heightAt?.(x, z, car.pos.y) || 0, z, n }; }; // the car's height says which level it is on, where one road runs under another
  const under = W.map((w, i) => { const r = rot(car.quat, hp[i].x, hp[i].y - L0, hp[i].z), x = car.pos.x + r[0], z = car.pos.z + r[2]; w.surface = place.surfaceAt(x, z); return plate(x, z); }), mid = plate(car.pos.x, car.pos.z), N = mid.n;
  for (let n = 0; n < SUB; n++) {
    const q = car.quat, up = rot(q, 0, 1, 0), wv = car.angVel, comp = [], arm = [];
    for (let i = 0; i < 4; i++) { const r = rot(q, hp[i].x, hp[i].y, hp[i].z), g = under[i], n = g.n, face = up[0] * n.x + up[1] * n.y + up[2] * n.z, d = face < .3 ? 9 : ((car.pos.x + r[0] - g.x) * n.x + (car.pos.y + r[1] - g.y) * n.y + (car.pos.z + r[2] - g.z) * n.z) / face; arm.push([r[0] - up[0] * d, r[1] - up[1] * d, r[2] - up[2] * d]); comp.push(L0 + R - d); }
    const drag = .6 * C.cdA * speed; let fx = -drag * v.x, fy = -m * G, fz = -drag * v.z, tx = 0, ty = 0, tz = 0;
    if (C.aero && vx > 0) for (const [z, k] of [[a, C.aero[0]], [-b, C.aero[1]]]) { const F = k * vx * vx, r = rot(q, 0, 0, z); fx -= up[0] * F; fy -= up[1] * F; fz -= up[2] * F; tx += r[2] * up[1] * F - r[1] * up[2] * F; ty += r[0] * up[2] * F - r[2] * up[0] * F; tz += r[1] * up[0] * F - r[0] * up[1] * F; } // downforce over each axle: N for every (m/s)2
    const lock = (a, b, max = C.lsdMax) => clamp((H ? 150 : C.lsd) * (a - b), -max, max), lsd = lock(W[2].omega, W[3].omega, most2?.[1]), lsdF = AWD ? lock(W[0].omega, W[1].omega, most2?.[0]) : 0, centre = AWD && !hb ? lock(W[0].omega + W[1].omega, W[2].omega + W[3].omega) / 2 * T.front : 0; slide = 0; ground = 0;
    for (let i = 0; i < 4; i++) {
      const w = W[i], c = comp[i], back = i > 1 ? 1 : 0, [cx, cy, cz] = arm[i], I = back ? Ir : If, n = under[i].n;
      const S = on(w);
      const torque = back ? dir * drive * (1 - AWD) / 2 + (i === 2 ? -lsd : lsd) + centre : AWD ? dir * drive * AWD / 2 + (i ? lsdF : -lsdF) - centre : 0, clamped = stop * (back ? 1 - C.bias : C.bias);
      if (c <= 0) { Object.assign(w, { grounded: false, compression: 0, load: 0, slipAngle: 0, slipRatio: 0, y: hp[i].y - L0 }); if (H) { net[i] = torque; stiff[i] = brakes[i] = 0; continue; } w.omega = (w.omega + h * torque / I) * .999; w.spin = (w.spin + w.omega * h) % (2 * PI); continue; }
      const px = v.x + wv.y * cz - wv.z * cy, py = v.y + wv.z * cx - wv.x * cz, pz = v.z + wv.x * cy - wv.y * cx, pn = px * n.x + py * n.y + pz * n.z;
      const load = Math.max(0, C.k[back] * c + (C.pre ? C.pre[back] : 0) - (pn < 0 ? C.bump : C.rebound) * pn + (c > stopAt ? 1.4e5 * (c - stopAt) : 0) + C.arb[back] * (c - Math.max(0, comp[i ^ 1])));
      let [ux, uy, uz] = rot(q, Math.sin(back ? 0 : w.steer), 0, Math.cos(back ? 0 : w.steer)); const into = ux * n.x + uy * n.y + uz * n.z; ux -= into * n.x; uy -= into * n.y; uz -= into * n.z; // rolling direction, laid onto the ground
      const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul; const lx = n.y * uz - n.z * uy, ly = n.z * ux - n.x * uz, lz = n.x * uy - n.y * ux; // and sideways
      const along = px * ux + py * uy + pz * uz, across = px * lx + py * ly + pz * lz, V = Math.max(Math.abs(along), 2.5);
      // The tread needs about a third of a metre of rolling to build side force: this is what makes turn-in feel like rubber.
      w._a += (across / V - w._a) * Math.min(1, h * Math.max(V, 4) / relax);
      const kap = (w.omega * R - along) / V, kp = C.kp * S.soft, ap = C.ap[back] * S.soft, sx = kap / kp, sy = w._a / ap, s = Math.hypot(sx, sy) || 1e-9;
      const most = C.mu[back] * T.grip[back] * (back ? slick * dig : AWD ? dig : 1) * S.mu * (C.loose && S.mu < .8 ? C.loose : 1) * load * clamp(1 - C.sens * (load - 3600), .78, 1.08), g = grip(s, (C.tail ? C.tail[back] : T.tail) * S.tail), F = most * g;
      let Fx = F * sx / s, Fy = -F * sy / s;
      if (H) { // solved for all four together, below
        net[i] = torque - Fx * R; stiff[i] = h * R * R * most * Math.max(slope(s) * (sx / s) ** 2, g / s * .5) / (kp * V);
        const lockUp = hb && back ? 3600 : 0, abs = help.abs !== false && Math.abs(along) > 2 ? clamp(1.55 + kap * Math.sign(along) / kp, 0, 1) : 1; brakes[i] = clamped * abs + lockUp;
      } else {
      // Wheel speed is solved with the tyre's reaction inside (stiff at low speed), then the brake holds or slows it.
      const react = 1 + h * R * R * most * Math.max(slope(s) * (sx / s) ** 2, g / s * .5) / (kp * V * I);
      w.omega += h / I * (torque - Fx * R) / react;
      const lockUp = hb && back ? 3600 : 0, abs = help.abs !== false && Math.abs(along) > 2 ? clamp(1.55 + kap * Math.sign(along) / kp, 0, 1) : 1, squeeze = (clamped * abs + lockUp) * h / (I * react);
      w.omega = Math.abs(w.omega) < squeeze ? 0 : w.omega - Math.sign(w.omega) * squeeze;
      w.omega = clamp(w.omega, -260, 260); w.spin = (w.spin + w.omega * h) % (2 * PI);
      }
      Fx -= S.rr * load * clamp(along / 1.5, -1, 1);
      w.grounded = true; w.compression = c; w.load = load; w.y = hp[i].y - (L0 - c); w.slipAngle = Math.atan(w._a); w.slipRatio = kap; slide += Math.min(s, 4); ground++;
      const X = ux * Fx + lx * Fy + n.x * load, Y = uy * Fx + ly * Fy + n.y * load, Zf = uz * Fx + lz * Fy + n.z * load;
      fx += X; fy += Y; fz += Zf; tx += cy * Zf - cz * Y; ty += cz * X - cx * Zf; tz += cx * Y - cy * X;
    }
    if (H) { // inertia = each wheel's own (with the tyre's reaction inside) + the engine's, shared through the gears
      const own = W.map((_, i) => C.Iw + stiff[i]); let gg = 0, gn = 0; for (let i = 0; i < 4; i++) { gg += reach[i] ** 2 / own[i]; gn += reach[i] * net[i] / own[i]; } const pull = J * gn / (1 + J * gg);
      for (let i = 0; i < 4; i++) { const w = W[i], squeeze = brakes[i] * h / (own[i] + J * reach[i]); w.omega += h * (net[i] - reach[i] * pull) / own[i]; w.omega = Math.abs(w.omega) < squeeze ? 0 : w.omega - Math.sign(w.omega) * squeeze; w.omega = clamp(w.omega, -260, 260); w.spin = (w.spin + w.omega * h) % (2 * PI); }
    }
    v.x += fx / m * h; v.y += fy / m * h; v.z += fz / m * h;
    const t = rot(q, tx, ty, tz, -1), o = rot(q, wv.x, wv.y, wv.z, -1), E = T.help;
    if (ground && vx > 4 && !hb) { // light help, only once it is sliding
      const over = clamp((Math.abs(beta) - E.from * (1 - calm)) / .15, 0, 1) * (1 + E.calm * calm), course = (fx * v.z - fz * v.x) / m / Math.max(9, speed * speed);
      t[1] += C.Iyy * (Math.max(over, land) * E.damp * (1 + T.land * land) * (course - st * land * swing - o[1]) + E.back * (beta - clamp(beta, -E.far, E.far)) + swerve * 6 * (course - o[1] + (beta - Math.sign(beta) * T.esc) * 1.5));
    }
    if (T.settle && car._hurt && ground) t[1] -= C.Iyy * 5 * o[1];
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
  if (T.settle) car._last = [v.x, v.z];
  car.airborne = !ground; car.speedKmh = Math.hypot(v.x, v.y, v.z) * 3.6; car.sliding = ground ? clamp((slide / ground - 1) / 1.5, 0, 1) : 0;
  car._flipT = rot(car.quat, 0, 1, 0).reduce((s, x, i) => s + x * [N.x, N.y, N.z][i], 0) < .3 ? car._flipT + dt : 0; if (car._flipT > 2) resetCar(car, place);
}
