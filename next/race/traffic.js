// Civilian traffic for solo Houston free roam. Every car is a Kaze that follows its lane by plain arithmetic: no engine, tyres or springs, so
// a dozen cost less than one race rival. Only a car that has been hit moves as a loose body, until it has come to rest.
// Hitting one is between you and them: nothing here knows about heat. No three.js: cars/traffic.js draws them.
import { CARS } from '../drive/cars.js';
import { createCar } from '../drive/index.js';
import { headingOf, hitCars } from '../drive/contact.js';
import { unseen } from './police.js';

export const CAPS = { off: 0, low: 4, medium: 8, high: 12 };
const NEAR = 130, FAR = 235, GONE = 285, LENGTH = 4.5, RIDE = .55;
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), stopIn = (d, a) => Math.sqrt(2 * a * Math.max(0, d));

// ---- the lanes: every street once for each way you may drive it, without the ones that lead nowhere
export function lanes(city) {
  const key = p => p[0] + ',' + p[1];
  let list = [];
  for (const r of city.streets) {
    if (r.w < 6.8) continue;
    const way = (from, to, dx, dz) => ({ r, from: key(from), to: key(to), a: from, b: to, dx, dz, len: r.len });
    const there = way(r.a, r.b, r.dx, r.dz);
    list.push(there);
    if (!r.one) { const back = way(r.b, r.a, -r.dx, -r.dz); there.back = back; back.back = there; list.push(back); }
  }
  const from = new Map(), onto = (e, n) => n !== e.back && e.dx * n.dx + e.dz * n.dz > -.8; // no turning round on the spot
  for (let size = -1; size !== list.length;) { // a street whose every way on is gone goes too, and so on
    size = list.length;
    from.clear();
    for (const e of list) (from.get(e.from) || from.set(e.from, []).get(e.from)).push(e);
    list = list.filter(e => from.get(e.to)?.some(n => onto(e, n)));
  }
  const left = new Set(list);
  for (const e of list) e.next = from.get(e.to).filter(n => onto(e, n) && left.has(n));
  // Corners a few metres apart (a divided street) are one junction, so nobody stops twice in the middle of it.
  const junction = new Map(), groups = [];
  for (const c of city.crossings) {
    if (new Set(c.list.map(r => r.name)).size < 2) continue;
    const at = { x: c.p[0], z: c.p[1] };
    let g = groups.find(q => far(q, at) < 17);
    if (!g) groups.push(g = { ...at, r: 0, car: null, since: 0 });
    g.r = Math.max(g.r, far(g, at) + Math.max(...c.list.map(r => r.w)) / 2);
    junction.set(key(c.p), g);
  }
  return { list, junction };
}
const graphs = new WeakMap(); // the streets never change: work them out once per city

export function createTraffic(city, player, { cap = 8, seed = 1, police = () => [] } = {}) {
  if (!graphs.has(city)) {
    const g = lanes(city);
    g.spots = g.list.flatMap(e => { const out = []; for (let s = 14; s < e.len - 14; s += 22) out.push({ e, s, x: e.a[0] + e.dx * s, z: e.a[1] + e.dz * s }); return out; })
      .filter(p => !city.railCrossings.some(c => far(c, p) < 26));
    graphs.set(city, g);
  }
  const { junction, spots } = graphs.get(city), cars = [], spec = CARS.kaze;
  for (const g of junction.values()) g.car = null;
  let ticks = 0, wait = 0, names = 0, limit = cap, ease = 0, slow = 0, smooth = 0;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  // Where a car with this habit drives on a street: metres right of its middle. Lanes on a one-way street, the right half on the others.
  function offset(e, pick) {
    const n = Math.max(1, e.r.one ? e.r.lanes : Math.floor(e.r.lanes / 2)), wide = (e.r.one ? e.r.w : e.r.w / 2) / n, k = Math.min(n - 1, Math.floor(pick * n));
    return (e.r.one ? -e.r.w / 2 : 0) + wide * (k + .5);
  }
  function choose(e) { // mostly straight on
    let sum = 0;
    const odds = e.next.map(n => { const dot = e.dx * n.dx + e.dz * n.dz, w = dot > .8 ? 3 : 1; sum += w; return w; });
    let k = random() * sum;
    return e.next[odds.findIndex(w => (k -= w) <= 0)] || e.next[0];
  }
  // Two points for every street: where the car comes into it and where it leaves it, short of the corners.
  function lay(u, e, s = 0) {
    const off = offset(e, u.pick), turn = u.edge ? u.edge.dx * e.dx + u.edge.dz * e.dz : 1, g = junction.get(e.to), at = d => ({ x: e.a[0] + e.dx * d - e.dz * off, z: e.a[1] + e.dz * d + e.dx * off });
    const last = u.line.at(-1), cut = Math.min(e.len * .45, turn < .8 && u.edge ? u.edge.r.w / 2 + 1 : 0), end = Math.max(cut + .5, e.len - (g ? Math.min(e.len * .45, g.r + 1.5) : 0));
    if (last && !g && far(last, at(e.len)) < 6) { u.edge = e; return; } // a scrap of a bend: the next piece takes care of it
    u.line.push({ ...at(Math.max(s, cut)), e }, { ...at(Math.max(end, s + 1)), e, gate: g && far(g, at(end)) > 4 ? g : null });
    u.edge = e;
  }
  function plan(u) { // always 90 m of road ahead
    let ahead = 0;
    for (let i = 2; i < u.line.length; i++) ahead += far(u.line[i - 1], u.line[i]); // past the piece it is on
    for (let i = 0; ahead < 90 && i < 12; i++) { const a = u.line.at(-1); lay(u, choose(u.edge)); ahead += far(a, u.line.at(-1)); }
  }
  function place(u, { e, s }) {
    const car = u.car, h = Math.atan2(e.dx, e.dz);
    leave(u);
    Object.assign(u, { edge: null, line: [], pick: random(), v: 7, h, k: 0, loose: false, rest: 0, stuck: 0, waited: 0, gate: null, passed: null, shift: 0, around: 0, brake: 0, paint: Math.floor(random() * 1e6), id: ++names });
    lay(u, e, s); plan(u);
    car.pos.x = u.line[0].x; car.pos.z = u.line[0].z; car.vel = { x: e.dx * 7, y: 0, z: e.dz * 7 }; car.angVel = { x: 0, y: 0, z: 0 };
    stand(u);
  }
  function stand(u) { // on the road, along its slope
    const { pos, quat } = u.car, x = Math.sin(u.h), z = Math.cos(u.h), at = (X, Z) => city.heightAt(X, Z, pos.y);
    const y = at(pos.x, pos.z), tilt = pos.x > 1700 ? Math.atan2(at(pos.x - x * 1.2, pos.z - z * 1.2) - at(pos.x + x * 1.2, pos.z + z * 1.2), 2.4) / 2 : 0; // the only dip is on Navigation
    pos.y = y + RIDE;
    const c = Math.cos(u.h / 2), s = Math.sin(u.h / 2), C = Math.cos(tilt), S = Math.sin(tilt);
    quat.x = c * S; quat.y = s * C; quat.z = -s * S; quat.w = c * C;
  }
  const leave = u => { if (u.gate?.car === u) u.gate.car = null; u.gate = null; };

  // A free spot out of sight. first: the street is only just being set up, so nobody can see it happen.
  function spawn(u, first) {
    const h = headingOf(player.quat), x = Math.sin(h), z = Math.cos(h), ahead = random() < .7;
    const good = spots.filter(p => { const d = far(p, player.pos); return d > (first ? 35 : NEAR) && d < FAR && (!ahead || (p.x - player.pos.x) * x + (p.z - player.pos.z) * z > 0); });
    for (let i = 0; i < 5 && good.length; i++) {
      const p = good[Math.floor(random() * good.length)];
      if (cars.some(c => c !== u && far(c.car.pos, p) < 22) || police().some(c => far(c.car.pos, p) < 22) || !(first || unseen(city, player, p))) continue;
      place(u, p);
      return true;
    }
    return false;
  }
  const make = () => ({ car: createCar(spec, { pos: { x: 0, y: RIDE, z: 0 }, heading: 0 }) });

  // How fast this car may go, and how far it moves over, with everything around it.
  function look(u, chasing) {
    const { pos } = u.car, x = Math.sin(u.h), z = Math.cos(u.h), v = u.v;
    let cap = u.edge.r.w > 10 ? 13 : 10.5, shift = 0, blocked = false;
    const room = u.line[1].e.r.w / 2 - 1.15 - offset(u.line[1].e, u.pick); // to the right-hand edge of the street
    const meet = (body, person, siren) => { // person: you. Others wait in line, but you may have parked
      const dx = body.pos.x - pos.x, dz = body.pos.z - pos.z;
      if (Math.abs(dx) > 75 || Math.abs(dz) > 75 || Math.abs(body.pos.y - pos.y) > 3) return;
      const f = dx * x + dz * z, l = dx * -z + dz * x, vf = body.vel.x * x + body.vel.z * z, size = (body.spec.dims[0] + LENGTH) / 2;
      if (f > 0 && Math.abs(l) < 1.9 + Math.min(.6, f * .01)) {
        const gap = f - size;
        if (vf < -3) { if (gap < 22 + -vf * 1.6) { shift = Math.min(room, 1.6); cap = Math.min(cap, 4); } } // coming at us: brake and move over
        else { cap = Math.min(cap, Math.sqrt(Math.max(0, vf) ** 2 * .9 + 7 * Math.max(0, gap - (vf < .5 && person ? 6 : 2.2)))); if (gap < 8 && vf < .6 && person) blocked = true; }
      } else if (f > 0 && f < 20 && person) { // about to cut across our nose
        const vl = -body.vel.x * z + body.vel.z * x, t = -l / (vl || 1e-6);
        if (t > 0 && t < 1.6 && Math.abs(f + (vf - v) * t) < 5.5) cap = Math.min(cap, 3);
      }
      const closing = vf - v;
      if ((siren || person && closing > 9) && f < 4 && f > -70 && Math.abs(l) < 6 && closing > 1) { shift = Math.max(shift, Math.min(room, siren ? 1.6 : 1.1)); if (siren) cap = Math.min(cap, 4); }
    };
    meet(player, true, false);
    for (const c of cars) if (c !== u) meet(c.car, c.loose);
    for (const c of police()) meet(c.car, false, chasing && c.pursuing);
    for (const c of city.railCrossings) {
      const dx = c.x - pos.x, dz = c.z - pos.z, f = dx * x + dz * z, line = f - c.span / 2 - 6;
      if (f < 60 && line > -2 && Math.abs(dx * z - dz * x) < 9 && c.down(city.time)) cap = Math.min(cap, stopIn(line - 1, 3));
    }
    return { cap, shift, blocked };
  }

  function drive(u, dt, chasing) {
    const { car } = u, { pos } = car, near = u.dist < 160;
    let { cap, shift, blocked } = look(u, chasing);
    // Follow the line: drop what is behind, keep enough ahead
    for (;;) {
      const [a, b] = u.line;
      if (b.gate && b.gate !== u.gate && b.gate !== u.passed) break; // not past a stop line before its turn
      const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
      if (((pos.x - a.x) * dx + (pos.z - a.z) * dz) / L2 < 1 && far(pos, b) > 1.2 || u.line.length < 3) break;
      u.line.shift();
    }
    plan(u);
    // Along the line: the corner that is coming, and where to stop for it
    let s = 0, aim = null, p = pos;
    const reach = 5 + .55 * u.v;
    for (let i = 1; i < u.line.length && s < 75; i++) {
      const q = u.line[i], d = far(p, q);
      if (!aim && s + d >= reach) { const t = (reach - s) / d; const o = u.line[i - 1], L = far(o, q) || 1; aim = { x: p.x + (q.x - p.x) * t - (q.z - o.z) / L * u.shift, z: p.z + (q.z - p.z) * t + (q.x - o.x) / L * u.shift }; } // moved over from the line, not from where it points
      s += d; p = q;
      const n = u.line[i + 1];
      if (n) { const back = u.line[i - 1], A = far(back, q) || 1, B = far(q, n) || 1, dot = ((q.x - back.x) * (n.x - q.x) + (q.z - back.z) * (n.z - q.z)) / A / B; if (dot < .95) cap = Math.min(cap, Math.sqrt((dot < .75 ? 5 : 8.5) ** 2 + 5 * Math.max(0, s - 2))); }
      const g = q.gate;
      if (g && g !== u.gate && g !== u.passed) { // stop at the line, wait your turn, then it is yours until you are across
        cap = Math.min(cap, stopIn(s - .8, 2.6));
        if (s < 3.2 && u.v < .7) {
          u.waited += dt;
          const soon = far(player.pos, g), rush = soon < 50 && soon > g.r && ((g.x - player.pos.x) * player.vel.x + (g.z - player.pos.z) * player.vel.z) / soon > Math.max(6, soon / 3);
          if (u.waited > .7 && (!g.car || !cars.includes(g.car)) && (!rush || u.waited > 7)) { leave(u); g.car = u; u.gate = g; u.since = 0; u.waited = 0; }
        }
        break;
      }
    }
    if (u.gate) { u.since += dt; if (u.since > 1.5 && far(pos, u.gate) > u.gate.r + 3 || u.since > 12) { u.passed = u.gate; leave(u); } }
    if (u.passed && far(pos, u.passed) > u.passed.r + 25) u.passed = null;
    // Somebody parked in the way: wait a little, then go round on the left
    u.stuck = blocked && u.v < 1 ? u.stuck + dt : 0;
    if (u.stuck > 4) u.around = 7;
    if (u.around > 0) { u.around -= dt; shift = -3.4; cap = u.shift > -2.4 ? .9 : 3; } // out first, then past
    u.shift += Math.max(-2 * dt, Math.min(2 * dt, shift - u.shift));
    // Speed, then steer towards the point ahead
    const hard = cap < u.v - 5 ? 8 : 4.2, was = u.v;
    u.v = cap > u.v ? Math.min(cap, u.v + 2.3 * dt) : Math.max(cap, u.v - hard * dt);
    u.brake = was - u.v > .8 * dt || u.v < .3 ? 1 : 0;
    aim ??= p;
    const x = Math.sin(u.h), z = Math.cos(u.h), ax = aim.x - pos.x, az = aim.z - pos.z, d2 = Math.max(9, ax * ax + az * az), k = Math.max(-.2, Math.min(.2, 2 * (ax * z - az * x) / d2 * (ax * x + az * z < 0 ? 3 : 1)));
    u.k += (k - u.k) * Math.min(1, 7 * dt);
    u.h += u.v * u.k * dt;
    pos.x += Math.sin(u.h) * u.v * dt; pos.z += Math.cos(u.h) * u.v * dt;
    car.vel.x = Math.sin(u.h) * u.v; car.vel.z = Math.cos(u.h) * u.v; car.angVel.y = u.v * u.k;
    if (near) for (const [i, w] of car.wheels.entries()) { w.spin += u.v * dt / spec.wheelRadius; if (i < 2) w.steer = Math.atan(u.k * spec.wheelbase); }
    stand(u);
  }

  // Hit: slide and turn like a real weight, scrub off the speed, and drive on once it is over.
  function slide(u, dt) {
    const { car } = u, { pos, vel, angVel } = car, x = Math.sin(u.h), z = Math.cos(u.h);
    let f = vel.x * x + vel.z * z, l = vel.x * z - vel.z * x;
    const slowed = (v, a) => Math.sign(v) * Math.max(0, Math.abs(v) - a * dt);
    f = slowed(f, 4.5); l = slowed(l, 7.5); angVel.y = slowed(angVel.y, 3.2);
    vel.x = x * f + z * l; vel.z = z * f - x * l; vel.y = 0;
    pos.x += vel.x * dt; pos.z += vel.z * dt; u.h += angVel.y * dt; u.v = Math.abs(f); u.brake = 1;
    stand(u); city.contain(car);
    if (Math.hypot(vel.x, vel.z) > .4 || Math.abs(angVel.y) > .1) { u.rest = 0; return; }
    if ((u.rest += dt) < 1.6) return;
    const at = city.nearest(pos.x, pos.z), edge = at.edge < 0 && [u.line[0].e, u.line[1].e].find(e => e.r === at.r && e.dx * Math.sin(u.h) + e.dz * Math.cos(u.h) > .2);
    if (!edge) return; // off the road or the wrong way round: it stays there with its lights on until you have left
    const s = Math.max(0, Math.min(edge.len - 2, (pos.x - edge.a[0]) * edge.dx + (pos.z - edge.a[1]) * edge.dz));
    leave(u); Object.assign(u, { loose: false, rest: 0, v: 0, k: 0, line: [], edge: null, passed: null, shift: 0, stuck: 0, around: 0 });
    lay(u, edge, s + 1); plan(u);
  }
  function knocked(u) { u.h = headingOf(u.car.quat); u.loose = true; u.rest = 0; leave(u); }

  const T = {
    cars,
    get cap() { return limit; },
    set cap(n) { cap = n; limit = Math.min(limit < cap && !ease ? cap : limit, cap); if (!ease) limit = cap; },
    // Fill the streets at once, while nobody is looking yet.
    fill() { while (cars.length < limit) { const u = make(); if (!spawn(u, true)) break; cars.push(u); } return T; },
    // Returns how hard the player was hit.
    step(dt, chasing = false) {
      ticks++;
      let hurt = 0;
      for (const [i, u] of cars.entries()) {
        const { car } = u;
        u.dist = far(car.pos, player.pos);
        if (u.loose) slide(u, dt);
        else if (u.dist < 160) drive(u, dt, chasing);
        else if ((ticks + i) % 4 === 0) drive(u, dt * 4, chasing); // far off a quarter of the thinking is plenty
        if (u.dist < 9) { const hit = hitCars(car, player); if (hit > 0) { hurt = Math.max(hurt, hit); knocked(u); } }
        if (u.dist < 330) for (const c of police()) if (far(c.car.pos, car.pos) < 7 && hitCars(car, c.car) > 0) knocked(u);
        if (u.loose || u.dist < 40) for (let j = 0; j < i; j++) if (far(cars[j].car.pos, car.pos) < 6 && hitCars(car, cars[j].car) > .3) { knocked(u); knocked(cars[j]); }
        if (!Number.isFinite(car.pos.x + car.pos.z + u.h)) u.lost = true;
      }
      // One change at a time, a few times a second: bring one in, move one that was left behind, or let one go.
      if ((wait -= dt) <= 0) {
        wait = .3;
        const gone = cars.find(u => u.lost || u.dist > GONE || u.dist > 70 && (u.loose && u.rest > 4 || u.v < .2 && (u.idle = (u.idle || 0) + 1) > 100) && unseen(city, player, u.car.pos));
        if (cars.length > limit) { const out = gone || cars.find(u => unseen(city, player, u.car.pos)); if (out) { leave(out); cars.splice(cars.indexOf(out), 1); } }
        else if (gone) { gone.idle = 0; if (spawn(gone)) gone.lost = false; else if (gone.lost) { leave(gone); cars.splice(cars.indexOf(gone), 1); } }
        else if (cars.length < limit) { const u = make(); if (spawn(u)) { u.dist = far(u.car.pos, player.pos); cars.push(u); } }
      }
      return hurt;
    },
    // Fewer cars when the computer can't keep up for a while, and slowly back when it can.
    frame(ms) {
      slow = ms > 24 ? slow + ms : Math.max(0, slow - ms * 2); smooth = ms < 18.5 ? smooth + ms : 0;
      if (slow > 4000) { limit = Math.min(limit, Math.max(ms > 36 ? 0 : 2, limit - 2)); ease = 1; slow = smooth = 0; } // a phone saving its battery shows 30 a second: it keeps two
      if (smooth > 25000 && limit < cap) { limit++; smooth = 0; if (limit === cap) ease = 0; }
    },
  };
  return T;
}
