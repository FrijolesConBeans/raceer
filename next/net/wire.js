// What two games tell each other about their cars, and how the other car is moved here. Pure JS, no browser needed.
// Every moment is in the sender's own clock; createClock works out how that clock differs from ours.
const SURFACES = ['tarmac', 'wet', 'packed', 'dirt', 'sand', 'verge', 'gravel'], FLOATS = 29, BYTES = 9 + FLOATS * 4;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), yaw = (a, q) => { const s = Math.sin(a / 2), c = Math.cos(a / 2); return { x: c * q.x + s * q.z, y: c * q.y + s * q.w, z: c * q.z - s * q.x, w: c * q.w - s * q.y }; }; // turn q by a round the up axis

export function packState(t, car, { number = 0, throttle = 0, brake = 0, still = false, racing = false, progress = 0 } = {}) {
  const v = new DataView(new ArrayBuffer(BYTES)), w = car.wheels, k = still ? 0 : 1, s = SURFACES.indexOf(w[2].surface); v.setUint8(0, 1); v.setFloat64(1, t);
  [car.pos.x, car.pos.y, car.pos.z, car.quat.x, car.quat.y, car.quat.z, car.quat.w, car.vel.x * k, car.vel.y * k, car.vel.z * k, car.angVel.y * k, car.steerAngle, w[0].steer, w[0].omega * k, w[2].omega * k, w[0].slipAngle * k, w[2].slipAngle * k, w[2].slipRatio * k, car.rpm, car.gear, throttle, brake, progress, (car.airborne ? 1 : 0) + (racing ? 2 : 0) + (still ? 4 : 0) + Math.max(0, s) * 8, ...w.map(x => x.y), number % 60000].forEach((x, i) => v.setFloat32(9 + i * 4, x)); return v.buffer;
}
export function readState(buffer) { // null for anything that isn't a sane car
  if (buffer.byteLength !== BYTES) return null; const v = new DataView(buffer); if (v.getUint8(0) !== 1) return null; const f = Array.from({ length: FLOATS }, (_, i) => v.getFloat32(9 + i * 4)), t = v.getFloat64(1); if (![t, ...f].every(Number.isFinite) || Math.hypot(...f.slice(0, 3)) > 2e4 || Math.hypot(...f.slice(7, 10)) > 200 || Math.abs(Math.hypot(...f.slice(3, 7)) - 1) > .05) return null;
  const xyz = i => ({ x: f[i], y: f[i + 1], z: f[i + 2] }), flags = f[23]; return { t, pos: xyz(0), quat: { ...xyz(3), w: f[6] }, vel: xyz(7), turn: clamp(f[10], -12, 12), steerAngle: f[11], steer: f[12], front: f[13], rear: f[14], slip: [f[15], f[16], f[17]], rpm: f[18], gear: Math.round(f[19]), throttle: clamp(f[20], 0, 1), brake: clamp(f[21], 0, 1), progress: f[22], airborne: !!(flags & 1), racing: !!(flags & 2), still: !!(flags & 4), surface: SURFACES[flags >> 3] || 'tarmac', y: f.slice(24, 28), number: f[28] };
}

// Ping and pong. The quickest of the last answers is the one that tells the time best.
export function createClock(now, send) {
  let tries = [], held = null; const msg = (kind, a, b = 0) => { const v = new DataView(new ArrayBuffer(17)); v.setUint8(0, kind); v.setFloat64(1, a); v.setFloat64(9, b); return v.buffer; };
  return {
    ping() { send(msg(2, now())); },
    take(buffer) { // true if this was a ping or a pong
      if (buffer.byteLength !== 17) return false; const v = new DataView(buffer), kind = v.getUint8(0), a = v.getFloat64(1), b = v.getFloat64(9); if (kind === 2) send(msg(3, a, now()));
      else if (kind === 3) { const t = now(), trip = t - a; if (trip >= 0 && trip < 5000 && Number.isFinite(b)) { tries.push({ trip, ahead: b - (a + trip / 2) }); tries = tries.slice(-12); const best = tries.reduce((x, y) => y.trip < x.trip ? y : x).ahead; held = held === null || tries.length < 8 ? best : held + clamp(best - held, -2, 2); } } return true;
    },
    clear() { tries = []; held = null; }, get known() { return tries.length > 0; }, get trip() { return tries.length ? Math.min(...tries.map(x => x.trip)) : null; },
    get ahead() { return held ?? 0; }, // their clock minus ours, ms. Once it has settled it only creeps, so a better guess never makes the car jump
    toMine(t) { return t - this.ahead; }, toTheirs(t) { return t + this.ahead; },
  };
}

// The other player's car. News is always a little old, so it is carried on along its course to where it must be by now, and small corrections are blended in
// instead of jumping. car: anything shaped like createCar's result.
export function createPuppet(car) {
  let s = null, at = 0, gap = 20, first = null, top = 0, got = 0, share = 0; const off = { x: 0, y: 0, z: 0, a: 0 }, heading = q => Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y));
  const where = (s, at, now) => { const late = (now - at) / 1000, age = late < .35 ? Math.max(-.06, late) : .35 + .25 * (1 - Math.exp((.35 - late) * 4)), a = s.turn * age, c = Math.cos(a / 2), d = Math.sin(a / 2); return { x: s.pos.x + (s.vel.x * c + s.vel.z * d) * age, y: s.pos.y + (s.airborne ? s.vel.y * age - 4.9 * age * age : clamp(s.vel.y, -4, 4) * age), z: s.pos.z + (s.vel.z * c - s.vel.x * d) * age, a, h: heading(s.quat) + a, age }; };
  const turnBy = a => Math.atan2(Math.sin(a), Math.cos(a));
  // What share of the numbers never came, over the last hundred or so. The same news may come twice, over two lanes.
  const seen = new Set(); function count(n) { if (seen.has(n)) return; seen.add(n); if (first === null || Math.abs(n - top) > 500) { first = top = n; got = 1; return; } top = Math.max(top, n); if (n >= first) got++; if (top - first >= 120) { share = Math.max(0, 1 - got / (top - first + 1)); first = top + 1; got = 0; seen.clear(); } }
  return { car, get lost() { return share; }, get state() { return s; }, silent: now => s ? now - at : Infinity, // ms since the last news was true
    take(next, when, now) { // when: the moment it was true, in our clock
      count(next.number); if (s && next.t <= s.t) return; if (s) { gap += (Math.min(400, when - at) - gap) * .08; const was = where(s, at, now), is = where(next, when, now); off.x += was.x - is.x; off.y += was.y - is.y; off.z += was.z - is.z; off.a = turnBy(off.a + was.h - is.h); if (Math.hypot(off.x, off.y, off.z) > 12) off.x = off.y = off.z = off.a = 0; } s = next; at = when;
    },
    move(dt, now) {
      if (!s) return; const k = Math.exp(-dt * (gap > 45 ? 5 : 9)), p = where(s, at, now), gone = now - at > 1500; for (const n in off) off[n] *= k;
      Object.assign(car.pos, { x: p.x + off.x, y: p.y + off.y, z: p.z + off.z }); Object.assign(car.quat, yaw(p.a + off.a, s.quat)); Object.assign(car.vel, gone ? { x: 0, y: 0, z: 0 } : s.vel); Object.assign(car.angVel, { x: 0, y: gone ? 0 : s.turn, z: 0 });
      Object.assign(car, { steerAngle: s.steerAngle, rpm: s.rpm, gear: s.gear, airborne: s.airborne, speedKmh: gone ? 0 : (s.vel.x * Math.sin(p.h) + s.vel.z * Math.cos(p.h)) * 3.6 });
      car.wheels.forEach((w, i) => { const rear = i > 1; Object.assign(w, { steer: rear ? 0 : s.steer, omega: gone ? 0 : rear ? s.rear : s.front, slipAngle: gone ? 0 : s.slip[rear ? 1 : 0], slipRatio: rear && !gone ? s.slip[2] : 0, grounded: !s.airborne, surface: s.surface, y: s.y[i] }); w.spin += w.omega * dt; });
    } };
}
