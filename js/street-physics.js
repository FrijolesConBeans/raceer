// Houston street physics. 'realistic' (default): Forza Horizon-like sim, real weight and grip, forgiving at the limit,
// with TCS / stability / ABS assists. 'arcade': Need for Speed Heat/Unbound, big grip, brake-tap or handbrake drift.
// Same rigid body + 4 ray-cast wheels as physics.js (reused helpers); new tyres, steering, assists and drift. Rally never runs this.
import { SURF, TUNE, BRAKE_DEFAULT, rot, curve, collide, clamp, resetCar, L0, BUMP } from './physics.js';
const G = 9.81, PI = Math.PI, DEG = PI / 180;

// ---- tunables ----
export const STREET = {
  // per car: peak tarmac mu (lateral), longitudinal/lateral peak ratio under power (launch), driven axles (the 350Z is rear drive here), AWD front torque share
  car: { gt: { mu: 1.01, lx: 1.06, drive: 'rwd', split: 0 }, c5: { mu: 1.02, lx: 1.15, drive: 'rwd', split: 0 },
    m4: { mu: 1.1, lx: 1.3, drive: 'rwd', split: 0 }, svj: { mu: 1.1, lx: 1.05, drive: 'awd', split: .3 } },
  realistic: { lx: 1, grip: 1, power: 1, C: 1.3, lock: 33 * DEG, lockV: 22, scrub: 1.35, steerRate: 2.6, slipDamp: .5, engBrake: 1, stab: 1 },
  arcade: { lx: .82, grip: 1.47, power: 1.1, C: 1.15, lock: 36 * DEG, lockV: 26, scrub: 1, steerRate: 3.6, slipDamp: 1.5, engBrake: .5, stab: 2 },
  front: 1.12, frontAp: 1.3,    // front tyre peak grip over rear, at a larger slip angle (softer): mild understeer at the limit, stable at speed
  brake: 1.25,                  // brake torque scale over the rally spec (street tyres + modern brakes)
  lock: .22,                    // grip lost by a locked or wildly spinning tyre
  brakeGrip: 1.08,              // longitudinal over lateral peak when braking (per car 'lx' when driving)
  tcs: 1.05, abs: .92,          // TCS and ABS: drive / brake torque cap as a share of the tyre's remaining grip
  stm: { on: 5 * DEG, k: 9, d: 3, cut: .12 }, // stability: slip deadband, restoring (1/s^2), slip-rate damping (1/s), throttle cut ramp (rad)
  drift: { speed: 60 / 3.6, angle: 23 * DEG, steer: 10 * DEG, thr: 4 * DEG, min: 12 * DEG, max: 38 * DEG, rate: 3.2,
    lat: 5.5, latSteer: 4.5, push: 2.2, scrub: 1.1, exit: .3, fade: .45 },
};
for (const s of [STREET.realistic, STREET.arcade]) s.B = Math.tan(PI / (2 * s.C));
const ON = { tcs: true, stability: true, abs: true };

export function stepStreet(car, inp, track, dt) {
  const sp = car.spec, P = car._p, m = sp.mass, R = sp.wheelRadius, W = car.wheels, T = TUNE;
  const arcade = inp.style === 'arcade', S = arcade ? STREET.arcade : STREET.realistic, C = STREET.car[sp.id] || STREET.car.gt, D = STREET.drift;
  const as = arcade ? ON : { ...ON, ...inp.assists };
  const thr = clamp(inp.throttle || 0, 0, 1), pedal = clamp(inp.brake || 0, 0, 1), st = clamp(inp.steer || 0, -1, 1), hb = !!inp.handbrake;
  let q = car.quat;
  const fwd = rot(q, 0, 0, 1), left = rot(q, 1, 0, 0);
  const vlong = car.vel.x * fwd[0] + car.vel.y * fwd[1] + car.vel.z * fwd[2], vlatB = car.vel.x * left[0] + car.vel.y * left[1] + car.vel.z * left[2];
  const speed = Math.hypot(car.vel.x, car.vel.y, car.vel.z), beta = Math.atan2(vlatB, Math.max(3, vlong)); // + = nose right of travel

  // brake pressure (brake sensitivity) and reverse, as on Houston streets before
  if (pedal <= .1 || car._rev) car._reverseWait = 0;
  else if (speed > .4) car._reverseWait = .45;
  else car._reverseWait = Math.max(0, (car._reverseWait || 0) - dt);
  const sens = clamp(inp.brakeSensitivity ?? BRAKE_DEFAULT, 0, 100) / 100, rise = inp.keyboard ? .48 - .36 * sens : .24 - .19 * sens;
  const last = car._brakePressure || 0;
  car._brakePressure = car._rev ? 0 : last + clamp(pedal ** (1.8 - .8 * sens) - last, -dt * 14, dt / rise);
  let brk = car._rev ? pedal : car._brakePressure;
  if (!car._rev && pedal > .1 && thr < .1 && vlong < 1 && !car._reverseWait) { car._rev = true; brk = pedal; }
  else if (car._rev && thr > .1 && brk < .1 && vlong > -1) { car._rev = false; car._g = 1; }
  const rev = car._rev, gs = rev ? -1 : 1, drive = rev ? brk : thr, foot = rev ? thr : brk;

  // arcade drift: brake tap or handbrake while steering above 60 km/h starts it; throttle + steer hold it; lift or straighten ends it
  if (arcade) {
    if (!car._dOn && vlong > D.speed && Math.abs(st) > .3 && (pedal > .3 || hb) && !rev) { car._dOn = true; car._dSide = Math.sign(st); car._dExit = 0; }
    if (car._dOn) {
      car._dExit = thr < .15 || Math.abs(st) < .1 ? (car._dExit || 0) + dt : 0;
      if (car._dExit > D.exit || vlong < 8) car._dOn = false;
    }
    car._drift = clamp((car._drift || 0) + (car._dOn ? dt / .15 : -dt / D.fade), 0, 1);
  } else { car._dOn = false; car._drift = 0; }
  const dw = car._drift, into = st * (car._dSide || 0);

  // steering: speed-sensitive lock; front tyres held near their peak slip angle (no plowing), extra lock for countersteer
  const a = sp.wheelbase * (1 - sp.wf);
  let lock = Math.max(4 * DEG, S.lock / (1 + speed / S.lockV));
  if (st * beta < 0 && vlong > 3) lock = Math.min(S.lock, lock + Math.abs(beta)); // stick toward the slide: opposite lock
  let target = -st * lock * (hb ? 1.2 : 1);
  if (vlong > 5 && !hb && !rev) {
    const tf = Math.atan2(vlatB + a * car.angVel.y, vlong), cap = SURF[W[0].surface].ap * STREET.frontAp * S.scrub;
    const limited = clamp(target, tf - cap, tf + cap), blend = clamp((vlong - 5) / 7, 0, 1);
    // arcade: full limit (auto countersteer). realistic: only trims overdriven lock, the player catches slides
    if (arcade || (target * limited >= 0 && Math.abs(limited) < Math.abs(target))) target += (limited - target) * blend * (1 - dw);
  }
  car.steerAngle += clamp(target - car.steerAngle, -S.steerRate * dt, S.steerRate * dt);
  W[0].steer = W[1].steer = car.steerAngle;

  // drivetrain: auto gearbox, engine curve, clutch slip in 1st, engine braking
  const drv = C.drive === 'awd' ? [0, 1, 2, 3] : [2, 3], split = C.drive === 'awd' ? C.split : 0;
  const wd = drv.reduce((s, i) => s + W[i].omega, 0) / drv.length;
  let rs = wd * gs * (rev ? sp.reverse : sp.gears[car._g - 1]) * sp.final * 30 / PI;
  car._shiftT = Math.max(0, car._shiftT - dt);
  if (!rev) {
    if (rs > sp.redline - 600 && car._g < 6 && car._shiftT === 0) { car._g++; car._shiftT = T.shiftCut; }
    else if (rs < 2600 && car._g > 1) car._g--;
  } else car._g = 1;
  const ratio = (rev ? sp.reverse : sp.gears[car._g - 1]) * sp.final;
  rs = wd * gs * ratio * 30 / PI;
  const rpm = Math.max(1100, rs, car._g === 1 && drive > .02 ? 1100 + 2500 * drive : 0);
  // stability: cut throttle while the body slip grows past the deadband
  const cut = as.stability && vlong > 4 && !dw ? 1 - clamp((Math.abs(beta) - STREET.stm.on) / STREET.stm.cut, 0, .7) : 1;
  // Trigger = acceleration: with TCS on, full trigger asks for what the tyres (or the engine, if weaker) can use, so half gives about half.
  let demand = drive, pull = curve(rpm) * sp.torque * S.power;
  if (as.tcs && !rev && drive > 0) {
    pull = curve(car._g === 1 ? Math.max(rs, 3600) : rpm) * sp.torque * S.power;
    let room = Infinity;
    for (const [part, i, j] of [[split, 0, 1], [1 - split, 2, 3]]) {
      const load = W[i].load + W[j].load; if (!part || !load) continue;
      const mu = SURF[W[i].surface].mu * C.mu * S.grip * (i ? 1 : STREET.front) * clamp(1 - T.loadSens * (load / 2 - 2800), .8, 1.1);
      room = Math.min(room, mu * load * C.lx * S.lx * R / part);
    }
    demand *= Math.min(1, 1.03 * room / (ratio * .9 * pull));
  }
  let te = car._shiftT > 0 || rs > sp.redline ? 0 : demand * cut * pull;
  if (car._shiftT === 0) te -= S.engBrake * (1 - drive) * (25 + .012 * Math.max(rs, 0)) * clamp(rs / 300, -1, 1);
  const tw = gs * ratio * .9 * te, share = [split, 1 - split];
  car.rpm = rpm; car.gear = rev ? -1 : car._g;

  const hold = thr < .05 && brk < .05 && !rev ? T.hold * (1 - clamp(Math.abs(vlong) / 3, 0, 1)) : 0;
  const tb = [0, 1, 2, 3].map(i => Math.max(foot, hold) * (i < 2 ? sp.brakeF : sp.brakeR) * STREET.brake);

  const N = [], surf = [];
  for (let i = 0; i < 4; i++) {
    const r = rot(q, P.hp[i].x, P.hp[i].y, P.hp[i].z), x = car.pos.x + r[0], z = car.pos.z + r[2], e = .7, h0 = track.heightAt(x, z);
    const nx = -(track.heightAt(x + e, z) - h0) / e, nz = -(track.heightAt(x, z + e) - h0) / e, l = Math.hypot(nx, 1, nz);
    N.push([nx / l, 1 / l, nz / l]); const s = track.surfaceAt(x, z); surf.push(SURF[s] ? s : 'sand');
  }

  const h = dt / 2, Iw = P.Iw, drag = .5 * 1.2 * sp.cdA;
  let sl = 0, nGround = 0;
  for (let sub = 0; sub < 2; sub++) {
    q = car.quat;
    const up = rot(q, 0, 1, 0), rr = [], dd = [], comp = [];
    let push = 0;
    for (let i = 0; i < 4; i++) {
      const r = rot(q, P.hp[i].x, P.hp[i].y, P.hp[i].z), gh = track.heightAt(car.pos.x + r[0], car.pos.z + r[2]);
      const d = up[1] < .2 ? 9 : (car.pos.y + r[1] - gh) / Math.max(up[1], .25);
      rr.push(r); dd.push(d); comp.push(L0 + R - d); push = Math.max(push, .12 - d);
    }
    let fx = 0, fy = -m * G, fz = 0, tx = 0, ty = 0, tz = 0, gx = 0, gz = 0; // gx/gz: tyre forces in the ground plane
    const v2 = car.vel.x ** 2 + car.vel.y ** 2 + car.vel.z ** 2, vm = Math.sqrt(v2);
    fx -= drag * vm * car.vel.x + T.downforce * v2 * up[0]; fy -= drag * vm * car.vel.y + T.downforce * v2 * up[1]; fz -= drag * vm * car.vel.z + T.downforce * v2 * up[2];
    const td = [0, 0, 0, 0];
    for (const [ax, a, b] of [[0, 0, 1], [1, 2, 3]]) {
      const t = tw * share[ax], x = clamp(T.lsdK * (W[a].omega - W[b].omega), -T.lsdMax, T.lsdMax);
      td[a] = comp[a] > 0 ? t / 2 - x : 0; td[b] = comp[b] > 0 ? t / 2 + x : 0;
    }
    const wv = car.angVel;
    sl = 0; nGround = 0;
    for (let i = 0; i < 4; i++) {
      const w = W[i], c = comp[i], n = N[i], front = i < 2;
      w.surface = surf[i];
      if (c <= 0) {
        w.grounded = false; w.compression = 0; w.load = 0; w.slipAngle = w.slipRatio = 0; w.y = P.hp[i].y - L0;
        w.omega = Math.sign(w.omega) * Math.max(0, Math.abs(w.omega) * (1 - .4 * h) - h * tb[i] / Iw); w.spin = (w.spin + w.omega * h) % (2 * PI);
        continue;
      }
      const r = rr[i], cx = r[0] - up[0] * dd[i], cy = r[1] - up[1] * dd[i], cz = r[2] - up[2] * dd[i];
      const pvx = car.vel.x + wv.y * cz - wv.z * cy, pvy = car.vel.y + wv.z * cx - wv.x * cz, pvz = car.vel.z + wv.x * cy - wv.y * cx;
      const rate = -(pvx * n[0] + pvy * n[1] + pvz * n[2]);
      let Fn = P.k[i] * c + (rate > 0 ? P.cb[i] : P.cr[i]) * rate + (c > BUMP ? 150000 * (c - BUMP) : 0) + P.arb[i] * (c - Math.max(comp[i ^ 1], 0));
      Fn = Math.max(Fn, 0);
      w.grounded = true; w.compression = c; w.load = Fn; w.y = P.hp[i].y - (L0 - c); nGround++;
      const sa = front ? w.steer : 0, wf0 = rot(q, Math.sin(sa), 0, Math.cos(sa)), dn = wf0[0] * n[0] + wf0[1] * n[1] + wf0[2] * n[2];
      let wx = wf0[0] - n[0] * dn, wy = wf0[1] - n[1] * dn, wz = wf0[2] - n[2] * dn; const wl = Math.hypot(wx, wy, wz); wx /= wl; wy /= wl; wz /= wl;
      const lx = n[1] * wz - n[2] * wy, ly = n[2] * wx - n[0] * wz, lz = n[0] * wy - n[1] * wx;
      const vl = pvx * wx + pvy * wy + pvz * wz, vt = pvx * lx + pvy * ly + pvz * lz;
      // combined slip (friction ellipse) on a simplified magic formula: F = mu*Fz*sin(C*atan(B*s)), s = |(kappa/kp, alpha/ap)|
      const Sf = SURF[surf[i]], Dv = Math.max(Math.abs(vl), 2.5), kap = (w.omega * R - vl) / Dv, alp = Math.atan2(vt, Math.max(Math.abs(vl), 1));
      const mu = Sf.mu * C.mu * S.grip * (front ? STREET.front : 1) * clamp(1 - T.loadSens * (Fn - 2800), .8, 1.1);
      const sx = kap / Sf.kp, sy = alp / (Sf.ap * (front ? STREET.frontAp : 1)), sg = Math.hypot(sx, sy) || 1e-9, bs = S.B * sg;
      const Fm = mu * Fn, F = Fm * Math.sin(S.C * Math.atan(bs)) * (1 - STREET.lock * clamp((Math.abs(kap) - .25) / .5, 0, 1)), lr = (kap * vl > 0 ? C.lx : STREET.brakeGrip) * S.lx; // lr: longitudinal over lateral peak (drive / brake)
      let Fx = F * sx / sg * lr, Fy = -F * sy / sg;
      const cap = .5 * (m / 4) / h, cv = Math.max(Math.abs(vl), Math.abs(w.omega * R - vl)); // never reverse the contact velocity in one substep
      Fy = clamp(Fy, -cap * Math.abs(vt), cap * Math.abs(vt));
      // wheel + body solved together (implicit in slip speed): stiff tyres at low speed neither lag nor oscillate.
      // kx = dFx/dkappa on the combined-slip curve. Brakes and handbrake oppose the wheel's turning.
      const ux = sx / sg, dF = Fm * S.C * S.B * Math.max(0, Math.cos(S.C * Math.atan(bs))) / (1 + bs * bs);
      // tangent slope while the slip grows, secant (F/s) while it shrinks, so a light wheel never overshoots through zero slip
      const kt = lr * Math.max(0, dF * ux * ux + F / sg * (1 - ux * ux)) / Sf.kp, ks = Math.max(kt, lr * F / sg / Sf.kp), cc = R * R / Iw + 4 / m;
      // TCS / ABS: drive or brake torque capped at what the tyre can still transmit (grip left after cornering), easing off past the peak
      const grip = Math.sqrt(Math.max(0, Fm * Fm - Fy * Fy)) * lr * R, over = (k, f) => grip * Math.max(0, f - 1.2 * Math.max(0, sg - k));
      if (as.tcs && td[i] * gs > 0) td[i] = gs * Math.min(Math.abs(td[i]), over(dw ? 2.5 : 1, STREET.tcs));
      const Tb = (hb && !front ? T.handbrake : 0) + (as.abs && Math.abs(vl) > 2 ? Math.min(tb[i], over(1, STREET.abs)) : tb[i]), dir = Math.sign(w.omega || vl), Tn = td[i] - Tb * dir;
      let kx = ks, ds = h * (R * Tn / Iw - Fx * cc) / (1 + h * kx * cc / Dv);
      if (ds * kap > 0) { kx = kt; ds = h * (R * Tn / Iw - Fx * cc) / (1 + h * kx * cc / Dv); }
      Fx = clamp(Fx + kx * ds / Dv, -Fm * lr, Fm * lr);
      let om = w.omega + h / Iw * (Tn - Fx * R);
      if (Tb > 0 && om * dir < 0 && Math.abs(td[i]) < Tb) { Fx = clamp(F * sx / sg * lr - kx * w.omega * R / Dv, -Fm * lr, Fm * lr); om = 0; } // brake holds the wheel
      w.omega = clamp(om, -300, 300); w.spin = (w.spin + w.omega * h) % (2 * PI);
      Fx = clamp(Fx, -cap * cv, cap * cv) - Sf.rr * Fn * clamp(vl / 1.5, -1, 1);
      w.slipAngle = alp; w.slipRatio = kap; sl += Math.min(sg, 3);
      const Fxw = n[0] * Fn + wx * Fx + lx * Fy, Fyw = n[1] * Fn + wy * Fx + ly * Fy, Fzw = n[2] * Fn + wz * Fx + lz * Fy;
      fx += Fxw; fy += Fyw; fz += Fzw; gx += wx * Fx + lx * Fy; gz += wz * Fx + lz * Fy;
      tx += cy * Fzw - cz * Fyw; ty += cz * Fxw - cx * Fzw; tz += cx * Fyw - cy * Fxw;
    }
    const v = car.vel, vh = Math.max(3, Math.hypot(v.x, v.z)), ux = v.x / vh, uz = v.z / vh; // travel direction; its left is (uz, -ux)
    // arcade drift: the drift sets the path (lateral accel from steer) and keeps speed; tyres still slide for smoke and marks
    let aLeft = (gx * uz - gz * ux) / m;
    if (dw && car._dOn && nGround) {
      const aDes = -car._dSide * Math.max(0, D.lat + D.latSteer * into), along = D.push * thr - D.scrub - 8 * foot - (hb ? 4 : 0);
      const dAl = m * along - (gx * ux + gz * uz), dLe = m * aDes - m * aLeft;
      fx += dw * (dAl * ux + dLe * uz); fz += dw * (dAl * uz - dLe * ux); aLeft += dw * (aDes - aLeft);
    }
    v.x += fx / m * h; v.y += fy / m * h; v.z += fz / m * h;
    const tl = rot(q, tx, ty, tz, -1), wl = rot(q, wv.x, wv.y, wv.z, -1), u = rot(q, 0, 1, 0, -1);
    if (nGround > 0) {
      const course = vh > 3.5 ? aLeft / vh : wl[1], grip = nGround / 4, Iyy = P.Iyy;
      if (vlong > 3 && !hb) {
        tl[1] += Iyy * grip * S.slipDamp * (course - wl[1]) * (1 - dw); // forgiving: damp slip rate, not turning
        if (as.stability) {
          const M = STREET.stm, on = clamp((Math.abs(beta) - .03) / .05, 0, 1);
          tl[1] += Iyy * grip * (1 - dw) * S.stab * (M.k * (beta - clamp(beta, -M.on, M.on)) + M.d * on * (course - wl[1]));
        }
      }
      if (dw) { // hold the drift angle: yaw rate = path rate - rate * (angle error)
        const want = car._dOn ? car._dSide * clamp(D.angle + D.steer * into + D.thr * thr, D.min, D.max) : 0;
        tl[1] += dw * (Iyy * grip * 10 * (course - D.rate * (want - beta) - wl[1]) - tl[1]);
      }
      tl[2] -= T.rollK * P.Izz * (u[0] - clamp(u[0], -T.rollFree, T.rollFree));
    } else { wl[0] *= 1 - T.airDamp * h; wl[1] *= 1 - T.airDamp * h; wl[2] *= 1 - T.airDamp * h; }
    wl[0] += (tl[0] + (P.Iyy - P.Izz) * wl[1] * wl[2]) / P.Ixx * h;
    wl[1] += (tl[1] + (P.Izz - P.Ixx) * wl[2] * wl[0]) / P.Iyy * h;
    wl[2] += (tl[2] + (P.Ixx - P.Iyy) * wl[0] * wl[1]) / P.Izz * h;
    const aw = rot(q, wl[0], wl[1], wl[2]);
    car.angVel = { x: aw[0], y: aw[1], z: aw[2] };
    if (up[1] < .5) { const f = track.heightAt(car.pos.x, car.pos.z) + .35 - car.pos.y; if (f > 0) { car.pos.y += f; if (v.y < 0) v.y *= -.1; v.x *= 1 - 3 * h; v.z *= 1 - 3 * h; } }
    car.pos.x += v.x * h + up[0] * push; car.pos.y += v.y * h + up[1] * push; car.pos.z += v.z * h + up[2] * push;
    const k = .5 * h, nq = { x: q.x + k * (aw[0] * q.w + aw[1] * q.z - aw[2] * q.y), y: q.y + k * (aw[1] * q.w + aw[2] * q.x - aw[0] * q.z),
      z: q.z + k * (aw[2] * q.w + aw[0] * q.y - aw[1] * q.x), w: q.w - k * (aw[0] * q.x + aw[1] * q.y + aw[2] * q.z) };
    const nl = Math.hypot(nq.x, nq.y, nq.z, nq.w); car.quat = { x: nq.x / nl, y: nq.y / nl, z: nq.z / nl, w: nq.w / nl };
  }
  car.airborne = nGround === 0; car.speedKmh = Math.hypot(car.vel.x, car.vel.y, car.vel.z) * 3.6;
  car.sliding = nGround ? clamp((sl / nGround - 1) / 1.5, 0, 1) : 0;
  collide(car, track.obstacles);
  const upY = rot(car.quat, 0, 1, 0)[1];
  car._flipT = upY < .3 && car.speedKmh < 10 ? car._flipT + dt : 0;
  if (car._flipT > 2.5 && track.nearest) resetCar(car, track);
}
