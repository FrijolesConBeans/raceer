// Computer drivers on the same physics as the player. A driver only turns "where to and how fast" into pedals and steering,
// so its target can be a racing line today and a car to chase later.
import { createCar, step, resetCar, SURFACES } from '../drive/index.js';
import { hitCars } from '../drive/contact.js';
import { CARS } from '../drive/cars.js';
import { createTiming } from './timing.js';
import { racingLine, speedPlan, cornerGrip, locate } from './line.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rot = (x, z, h) => [x * Math.cos(h) - z * Math.sin(h), x * Math.sin(h) + z * Math.cos(h)];
const headingOf = q => Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y)), wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a)), random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
// nerve = share of the grip used in corners, slip = seconds between mistakes, gap = metres kept behind another car
export const LEVELS = { easy: { nerve: .56, slip: 22, gap: 8, top: .86 }, medium: { nerve: .72, slip: 45, gap: 6, top: .94 }, hard: { nerve: .88, slip: 110, gap: 5, top: 1 } };
const NAMES = ['Rosa', 'Theo', 'Kaito', 'Marisol', 'Dmitri', 'Nadia', 'Luca', 'Imani'];

// ---- targets: aim(car, speed, lane) says how much to turn (1/m, + = left) and how fast to go (m/s)
export function followLine(L, plan) { // lane = metres left of the racing line
  let at = null; const T = { line: L, plan, get at() { return at; },
    locate(car) { return at = locate(L, car.pos, at); },
    aim(car, V, lane) {
      const travel = V > 3 ? Math.atan2(car.vel.x, car.vel.z) : headingOf(car.quat), i = at.i, ahead = L.w(i + Math.round((1 + V * .16) / 2)), reach = 5 + V * .32, off = at.lat - lane, turn = wrapAngle(Math.atan2(L.dx[i], L.dz[i]) + L.k[i] * (at.s - L.s[i]) - travel), k = L.k[ahead];
      const go = L.w(i + Math.round((1 + V * .1) / 2)), wide = clamp(1 - L.k[go] * lane, .5, 1.5); return { k: k / clamp(1 - k * lane, .5, 1.5) - clamp(off, -5, 5) / (reach * reach) + 1.6 * turn / reach, speed: plan[go] * Math.sqrt(wide) };
    } }; return T;
}
export const chase = (where, speed = () => 60) => ({ aim(car, V) { // drive at a moving point: where() returns { x, z }. Not used in the game yet
  const p = where(), [side, front] = rot(p.x - car.pos.x, p.z - car.pos.z, headingOf(car.quat)), d2 = side * side + front * front, k = front > 0 ? 2 * side / Math.max(d2, 9) : Math.sign(side || 1) * .2; return { k, speed: Math.min(speed(), Math.sqrt(6 / Math.max(Math.abs(k), 1e-3)) + 2) };
} });

export function createDriver(car, target, { level = 'medium', feel = 'street', seed = 1 } = {}) {
  const S = LEVELS[level], rnd = random(seed * 7919 + 13), D = { lane: 0, target, lost: false, passing: 0, mistakes: 0 }, tight = Math.tan(car.spec.lock * .86) / car.spec.wheelbase; let want = 0, think = 0, wait = S.slip * (.4 + rnd()), slip = null, stuck = 0, back = 0, hold = 0, mark = { s: 0, t: 0 }, base = { gamepad: true, feel, assists: { tcs: true, stability: true, abs: true } };
  // others: [{ gap (m ahead, + = in front), lat, V }], measured on the same line
  D.drive = (place, dt, others = [], pace = 1) => {
    const V = Math.hypot(car.vel.x, car.vel.z), L = target.line, at = target.locate?.(car); let cap = Infinity;
    if (L) {
      // Look at the road from here to a couple of seconds ahead, and pick a lane. 0 = the racing line.
      let left = 9, right = 9; for (let j = -1; j < 5 + V * .8; j += 2) { const n = L.w(at.i + j); left = Math.min(left, L.left[n]); right = Math.min(right, L.right[n]); }
      think -= dt; const reach = o => 9 + V * .9 + Math.max(0, V - o.V) ** 2 / 12; let ahead = null, beside = null; for (const o of others) { if (o.gap > 0 && o.gap < reach(o) && o.gap < (ahead?.gap ?? 1e9) && Math.abs(o.lat - at.lat) < 2.3 + (o.gap > 12 ? .8 : 0)) ahead = o; if (Math.abs(o.gap) < 5.6 && Math.abs(o.gap) < (Math.abs(beside?.gap ?? 1e9))) beside = o; }
      if (think <= 0) { think = .35; want = 0; D.passing = 0; for (const o of others) if (o.gap > -7 && o.gap < reach(o) && Math.abs(o.lat - want) < 2.5 && (o.gap < 6 || o.V < V + 1.5)) { // someone is on my line: which side has room?
        const L1 = o.lat + 2.75, R1 = o.lat - 2.75, okL = L1 <= left + .2, okR = R1 >= -right - .2; if (okL || okR) { want = !okR || (okL && Math.abs(L1 - at.lat) < Math.abs(R1 - at.lat)) ? L1 : R1; D.passing = o.gap; } else want = clamp(o.lat, -right, left); } }
      want = clamp(want, -right, left); if (beside && !beside.away) { const side = Math.sign(at.lat - beside.lat || 1), keep = beside.lat + side * 2.5; if (side * (want - keep) < 0) want = keep; if (side * want > (side > 0 ? left : right) + .3 && beside.gap > -.5) cap = Math.min(cap, beside.V - 1.5); want = clamp(want, -right - .2, left + .2); } // side by side: hold a car's width, and the one behind gives way
      if (ahead && !ahead.away && Math.abs(ahead.lat - at.lat) < 2.2) cap = Math.min(cap, ahead.gap > S.gap ? Math.sqrt(ahead.V ** 2 + 10 * (ahead.gap - S.gap)) : Math.max(0, ahead.V + (ahead.gap - S.gap) * .8)); // slow enough to stop behind it
      D.lane += clamp(want - D.lane, -dt * (1.2 + V * .12), dt * (1.2 + V * .12));
      if ((wait -= dt) < 0 && !slip) { wait = S.slip * (.6 + .8 * rnd()); slip = { t: 1.6 + rnd(), late: 1.08 + rnd() * .1, wide: (rnd() - .5) * 2.4 }; D.mistakes++; } if (slip && (slip.t -= dt) < 0) slip = null; // brakes late, runs a little wide
    }
    const grip = cornerGrip(car.spec, feel), wide = at ? D.lane - at.lat : 0; let { k, speed } = target.aim(car, V, D.lane + (slip?.wide || 0));
    speed = Math.min(speed * pace * (slip?.late || 1), 75 * S.top, cap, wide * k > 0 && Math.abs(wide) > 1.3 ? Math.sqrt(grip * (SURFACES[car.wheels[0].surface]?.mu || 1) / Math.max(Math.abs(k), 1e-4)) : 99, Math.abs(wide) > 7 ? 15 : 99); // running wide or off the road: lift until it can turn again
    // Wedged: back out, steering the other way. If that hasn't got it anywhere in 9 seconds, ask to be put back on the road.
    stuck = V < 1.2 && speed > 2 ? stuck + dt : V > 4 ? 0 : stuck; if (stuck > 1.1 && back <= 0) { back = 1.7; stuck = 0; } if (at && (Math.abs(at.s - mark.s) > 15 || cap < 3 && !stuck && mark.t < 6)) mark = { s: at.s, t: 0 }; else if ((mark.t += dt) > 9) D.lost = true;
    if (back > 0) { back -= dt; return { ...base, throttle: 0, brake: back > .25 ? .8 : 0, steer: clamp(k * 14, -1, 1) }; } if (hold > 0) { hold -= dt; return { ...base, throttle: 0, brake: 0, handbrake: true, steer: 0 }; }
    const stick = -Math.sign(k) * clamp(Math.max(Math.abs(k) * V * V / grip, Math.abs(k) / tight), 0, 1), err = speed - V, slide = Math.abs(car.wheels[2].slipAngle);
    return { ...base, steer: stick, throttle: clamp(.12 + err * .45, 0, 1) * clamp(1.5 - Math.abs(stick) * .5 - slide * 1.5, .25, 1), brake: clamp(-(err + .7) * .28, 0, 1) };
  };
  D.recovered = () => { D.lost = false; want = D.lane = 0; stuck = back = hold = 0; mark.t = 0; }; D.yield = () => { if (back <= 0 && hold <= 0) { back = 1.3; hold = 1.8; } }; D.go = () => { stuck = back = 0; }; Object.defineProperty(D, 'away', { get: () => back > 0 || hold > 0 }); return D; // yield: back off and let the other one out
}

// The grid: two columns, 8 m a row. On a loop it stands behind the line, on a stage it starts at the beginning of the road.
export function gridSlot(place, loop, k, count) {
  const P = place.centerline, L = P.at(-1).s, s = loop ? -8 - 4 * k : 8 + 4 * (count - 1 - k), p = P[Math.round((s + L) % L / L * (P.length - 1))], side = (k % 2 ? -1 : 1) * Math.min(2.3, (p.halfWidth || place.halfWidth) / 2), x = p.x + p.dirZ * side, z = p.z - p.dirX * side;
  return { s, pos: { x, y: place.heightAt(x, z) + .63, z }, heading: Math.atan2(p.dirX, p.dirZ) };
}

// A race. cars: rival car ids. player: { car, run } (run from createTiming), or nothing for a race between computers.
// Every physics step: move the player's car, then race.step(dt, green). It returns how hard the player was hit by a rival.
export function createRace(place, { route = place.routes[0], cars, level = 'medium', feel = place.feel || 'street', seed = 1, player = null, laps = route.laps } = {}) {
  const loop = !!route.laps, L = racingLine(place, loop), S = LEVELS[level], count = cars.length + !!player, race = { line: L, time: 0, grid: k => gridSlot(place, loop, k, count) }, playerAt = { memo: null }, jams = new Map();
  race.rivals = cars.map((id, k) => {
    const spec = typeof id === 'string' ? CARS[id] : id, slot = race.grid(k), car = createCar(spec, slot), own = 1 + ((k * 37 + seed * 11) % 10 - 5) * .006, target = followLine(L, speedPlan(L, spec, feel, S.nerve * own)); // nobody is exactly as good as the next
    return { name: NAMES[(k + seed) % NAMES.length], id: spec.id, car, slot, run: createTiming(place, { route: { ...route, laps }, car: spec.id }), driver: createDriver(car, target, { level, feel, seed: seed * 31 + k }), input: null };
  });
  const gapTo = (a, b) => { let d = b - a; if (loop) d -= Math.round(d / L.length) * L.length; return d; }, order = r => r.run.finished ? 1e9 - r.finish : r.run.progress;
  race.step = (dt, green = true) => {
    if (green) race.time += dt; const all = race.rivals.filter(r => loop || !r.finish).map(r => ({ r, car: r.car, at: r.driver.target.at || r.driver.target.locate(r.car) })); if (player) { playerAt.memo = locate(L, player.car.pos, playerAt.memo); all.push({ car: player.car, at: playerAt.memo }); }
    for (const o of all) o.V = Math.hypot(o.car.vel.x, o.car.vel.z); let hurt = 0;
    for (const me of all) { const r = me.r; if (!r) continue;
      const others = []; for (const o of all) if (o !== me) { const gap = gapTo(me.at.s, o.at.s); if (Math.abs(gap) < 70 && Math.hypot(o.car.pos.x - r.car.pos.x, o.car.pos.z - r.car.pos.z) < Math.abs(gap) + 12) others.push({ gap, lat: o.at.lat, V: o.V, away: o.r?.driver.away }); }
      const chasing = player ? clamp(1 + (player.run.progress - r.run.progress) / 9000, .965, 1.035) : 1, pace = r.run.finished ? .55 : chasing; // a light elastic band, so a race stays a race
      // On a stage a finished car is out of the race and off the road: hide it once finish is set.
      r.input = green ? r.driver.drive(place, dt, others, pace) : { handbrake: true, feel };
      step(r.car, r.input, place, dt); place.contain(r.car); if (green) { const was = r.run.finished; r.run.update(dt, r.car); if (r.run.finished && !was) r.finish = race.time; }
      if (r.driver.lost || !Number.isFinite(r.car.pos.x + r.car.vel.x + r.car.angVel.y)) { const spot = place.recovery ? place.recovery(r.car) : r.car.pos; if (!all.some(o => o !== me && Math.hypot(o.car.pos.x - spot.x, o.car.pos.z - spot.z) < 7)) { resetCar(r.car, place); r.driver.recovered(); } } }
    for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) {
      const A = all[a], B = all[b], hit = hitCars(A.car, B.car); if (hit && !B.r) hurt = Math.max(hurt, hit); if (!B.r || !green) continue;
      const k = a * 99 + b, jam = A.V < 2 && B.V < 2 && Math.hypot(A.car.pos.x - B.car.pos.x, A.car.pos.z - B.car.pos.z) < 5.5 ? (jams.get(k) || 0) + dt : 0; if (jam > 1.2) { const [back, front] = A.r.run.progress < B.r.run.progress ? [A, B] : [B, A]; back.r.driver.yield(); front.r.driver.go(); jams.set(k, -2); } else jams.set(k, jam); // two rivals locked together: the one behind backs off
    } return hurt;
  };
  race.standings = () => [...race.rivals.map(r => ({ name: r.name, id: r.id, order: order(r), time: r.finish })), ...(player ? [{ name: 'You', me: true, id: player.car.spec.id, order: player.run.finished ? 1e9 - player.run.total : player.run.progress, time: player.run.finished ? player.run.total : undefined }] : [])].sort((a, b) => b.order - a.order).map(({ order, ...r }, i) => ({ place: i + 1, ...r }));
  return race;
}
