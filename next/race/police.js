// Houston solo patrols. Physics, steering and collisions are the same as for race rivals.
import { createDriver, chase } from './ai.js';
import { createCar, resetCar, step } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { hitCars, headingOf } from '../drive/contact.js';
import { createCourse } from '../core/course.js';

const RANGE = 100, LIMIT = 60 * .44704, PIN_SPEED = 10 * .44704, BACKUP = [0, 1, 2, 4, 6, 8];
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Cops get a share of a tuned car's extra power and grip, so a fast car can still be caught and a stock one is not swamped.
// 0 = a stock 350Z or slower, about 1 = a fully tuned SVJ.
const punch = spec => spec.torque / spec.mass;
const edgeOf = spec => Math.max(0, Math.min(1.5, punch(spec) / punch(CARS.gt) - 1));
const boost = (spec, torque, grip) => ({ ...spec, torque: spec.torque * torque, mu: spec.mu.map(m => m * grip), brake: spec.brake * grip });

// Out of the player's sight: too far to be drawn, well behind him, or far off with a building in the way.
export function unseen(city, player, p) {
  const d = distance(p, player.pos);
  if (d > 330) return true; // core/main.js draws patrols closer than this
  const h = headingOf(player.quat), front = (p.x - player.pos.x) * Math.sin(h) + (p.z - player.pos.z) * Math.cos(h);
  if (front < 0) return d > 60;
  return d > 120 && blocked(city, player.pos, p);
}
// The straight line between two points leaves the streets: there is a building there.
function blocked(city, a, b) {
  const n = Math.ceil(distance(a, b) / 6);
  for (let i = 1; i < n; i++) if (city.nearest(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n).edge > 4) return true;
  return false;
}

// Test the same oriented car bodies as hitCars, after it has separated them.
// A stationary bumper touching another bumper produces no impact impulse.
export function touching(a, b) {
  const x = b.pos.x - a.pos.x, z = b.pos.z - a.pos.z;
  if (x * x + z * z > 36 || Math.abs(a.pos.y - b.pos.y) > 1.3) return false;
  const ha = headingOf(a.quat), hb = headingOf(b.quat);
  const c = Math.abs(Math.cos(ha - hb)), s = Math.abs(Math.sin(ha - hb));
  function overlaps(h, [l, w], [L, W]) {
    const dx = Math.sin(h), dz = Math.cos(h);
    // One millimetre of tolerance for solver roundoff at rest.
    return Math.abs(x * dx + z * dz) <= (l + c * L + s * W) / 2 + .001 &&
           Math.abs(x * dz - z * dx) <= (w + c * W + s * L) / 2 + .001;
  }
  return overlaps(ha, a.spec.dims, b.spec.dims) && overlaps(hb, b.spec.dims, a.spec.dims);
}

export function createHeat() {
  let elapsed = 0;
  const h = { level: 0, away: 0, pinned: 0, busted: false,
    update(dt, speed, nearest, hit, touching = false) {
      if (h.busted) return;
      if (!h.level) {
        if (!hit && (speed <= LIMIT || nearest > RANGE)) return;
        h.level = 1;
        return hit ? 'Police contact' : 'Speeding';
      }
      h.away = nearest > RANGE && !hit ? h.away + dt : 0;
      h.pinned = touching && speed < PIN_SPEED ? h.pinned + dt : 0;
      if (h.pinned >= 5 - 1e-8 || h.away >= 10 - 1e-8) {
        h.busted = h.pinned > 0;
        h.level = h.away = h.pinned = elapsed = 0;
        return h.busted ? 'Busted' : 'Escaped';
      }
      elapsed += dt;
      if (hit || elapsed >= 20 - 1e-8) {
        elapsed = 0;
        if (h.level < 5) return 'Heat ' + ++h.level;
      }
    },
  };
  return h;
}

// Four downtown beats and two opposite sides of the Canal / Milby / Navigation loop.
function beats(city, nav) {
  const corners = [[972.5, -53], [2176, 793.1], [2415.7, 436.2]].map(p => nav.snap(...p));
  const east = corners.flatMap((p, i) => nav.way(p, corners[(i + 1) % corners.length]));
  return [
    ['avenida', 81, 175], ['lamar', -590, 290],
    ['prairie', -544, -319], ['commerce', 480, -168],
    [null, 1230, 128], [null, 2028, 303],
  ].map(([id, x, z]) => {
    const path = id ? city.route(id).centerline.filter((_, i) => i % 4 === 0) : east;
    const start = path.reduce((a, b) => distance(a, { x, z }) < distance(b, { x, z }) ? a : b);
    return { path, index: path.indexOf(start) };
  });
}

// Where each pursuer wants to be, as [seconds ahead of the player, metres to his side]: one on his tail, one cutting him
// off, two on the parallel streets, then the same again further out. They turn on him once close or once they are there.
const ROLES = [[0, 0], [5, 0], [4, 90], [4, -90], [0, 0], [9, 0], [7, 90], [7, -90]];
function goalFor(unit, player, nav) {
  const [seconds, side] = ROLES[unit.role], v = Math.hypot(player.vel.x, player.vel.z);
  if (!seconds || unit.dist < 45 || v < 8) return null;
  const dx = player.vel.x / v, dz = player.vel.z / v, far = Math.min(260, Math.max(60, v * seconds));
  const goal = nav.snap(player.pos.x + dx * far + dz * side, player.pos.z + dz * far - dx * side);
  return distance(unit.car.pos, goal) < 40 ? null : goal;
}

// Pick a point down the street, braking ahead of sharp turns, keeping to the right on patrol.
function steer(unit, city, player, nav, dt, level, edge, plans) {
  const { car, path, pursuing, dist } = unit, p = car.pos, v = Math.hypot(car.vel.x, car.vel.z);
  let cap = pursuing ? 36 + 4 * level + 10 * edge : 13;
  if (!pursuing && !path) { unit.aim = p; unit.cap = 0; return; } // a backup SVJ waiting to be out of sight
  // Straight at him when close, but not through a building.
  if (pursuing && dist < 28 && !blocked(city, p, player.pos)) {
    const theirs = Math.hypot(player.vel.x, player.vel.z), h = headingOf(car.quat), x = player.vel.x / theirs, z = player.vel.z / theirs;
    unit.aim = player.pos;
    unit.cap = Math.min(cap, theirs + .65 + Math.max(0, dist - 4) * .65);
    // From three stars, a cop that has got in front going the same way slows and moves across him.
    if (level >= 3 && theirs > 4 && (p.x - player.pos.x) * x + (p.z - player.pos.z) * z > 4 && Math.sin(h) * x + Math.cos(h) * z > .5) {
      const off = (p.x - player.pos.x) * z - (p.z - player.pos.z) * x; // metres to the side of his path
      unit.aim = { x: p.x + x * 10 - z * off * .7, z: p.z + z * 10 + x * off * .7 };
      unit.cap = Math.max(3, theirs - 5);
    }
    return;
  }
  if (pursuing || unit.returning) {
    // A shared A* street graph. Retarget several times a second, never change the player's GPS.
    // Only two units plan in one step, so eight cars joining at once don't drop a frame.
    if ((unit.wait -= dt) <= 0 && plans.left > 0) {
      plans.left--;
      unit.goal = pursuing ? goalFor(unit, player, nav) : null;
      const goal = unit.goal || (pursuing ? player.pos : path[unit.index]);
      unit.line = [nav.snap(p.x, p.z)];
      unit.line.push(...nav.way(unit.line[0], nav.snap(goal.x, goal.z)));
      unit.wait = .4 + unit.id * .025;
    }
    if (!pursuing && distance(p, path[unit.index]) < 12) unit.returning = false;
  }
  const line = pursuing || unit.returning ? unit.line : path, loop = line === path;
  if (!line) { unit.aim = player.pos; unit.cap = cap; return; } // waiting its turn to plan
  let i = loop ? unit.index : 0, best = Infinity, along = 0;
  const at = k => line[k % line.length];
  for (let j = i; j < (loop ? unit.index + 5 : line.length - 1); j++) {
    const a = at(j), b = at(j + 1), dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    const d = (p.x - a.x - t * dx) ** 2 + (p.z - a.z - t * dz) ** 2;
    if (d <= best) { best = d; along = t; i = j; }
  }
  if (loop) unit.index = i % path.length;
  const reach = 6 + .42 * v;
  let s = -along * distance(at(i), at(i + 1)), aim;
  for (let j = i; j < (loop ? i + line.length : line.length - 1) && s < 130; j++) {
    const a = at(j), b = at(j + 1), len = distance(a, b);
    if (len < .01) continue;
    const dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
    if (!aim && s + len >= reach) {
      const right = pursuing ? 0 : 1.65;
      aim = { x: a.x + dx * (reach - s) - dz * right, z: a.z + dz * (reach - s) + dx * right };
    }
    s += len;
    if (loop || j + 2 < line.length) {
      const c = at(j + 2), dot = (dx * (c.x - b.x) + dz * (c.z - b.z)) / (distance(b, c) || 1);
      if (dot < .94) cap = Math.min(cap, Math.sqrt((dot < .65 ? 7 : 13) ** 2 + 11 * Math.max(0, s - 7)));
    }
  }
  unit.aim = aim || (pursuing ? player.pos : line.at(-1));
  unit.cap = cap;
}

function driver(id, spec, pos, heading, player) {
  const car = createCar(spec, { pos: { ...pos }, heading });
  const u = { id, car, role: 0, goal: null, line: null, sent: -Infinity, pursuing: false, returning: false, contact: false, wait: 0, dist: distance(pos, player.pos), anchor: pos };
  const target = chase(() => u.aim, () => u.cap);
  // While turning back, commit to one direction even if the GPS snaps to a cross street.
  let turn = 0;
  u.driver = createDriver(car, {
    aim(car, v) {
      const desired = target.aim(car, v);
      const x = u.aim.x - car.pos.x, z = u.aim.z - car.pos.z, h = headingOf(car.quat);
      const front = x * Math.sin(h) + z * Math.cos(h);
      if (!turn && u.pursuing && front < -.6 * Math.hypot(x, z)) {
        // Use the mouth of a nearby side street for a U-turn.
        const road = u.line?.[0]?.r;
        if (road) {
          const ahead = ([a, b]) => (a - car.pos.x) * Math.sin(h) + (b - car.pos.z) * Math.cos(h);
          const room = Math.max(ahead(road.a), ahead(road.b));
          if (room > 4 && room < 20) return { k: 0, speed: Math.min(u.cap, 6) };
        }
        turn = Math.sign(desired.k);
      }
      if (front > 0 || !u.pursuing) turn = 0;
      return turn ? { k: turn * .29, speed: Math.min(u.cap, 5) } : desired;
    },
  }, { level: 'hard', seed: id + 1 });
  return u;
}

// Places a cop can be called in from: points along the wide streets, away from the rails.
function spots(city) {
  const list = [];
  for (const r of city.streets) {
    if (r.w < 10.65 || r.len < 24) continue;
    for (let t = 12; t <= r.len - 12; t += 24) {
      const p = { x: r.a[0] + t * r.dx, z: r.a[1] + t * r.dz };
      if (!city.railCrossings.some(c => distance(p, c) < 18)) list.push({ x: p.x, z: p.z, r });
    }
  }
  return list;
}

// The hidden spot nearest to [ahead, side] metres from the player, at least 110 m away so it cannot undo an escape on arrival.
function findSpot(city, list, player, units, [ahead, side]) {
  const h = headingOf(player.quat), x = Math.sin(h), z = Math.cos(h);
  const target = { x: player.pos.x + ahead * x + side * z, z: player.pos.z + ahead * z - side * x };
  // Only spots near the target are sorted: sorting the whole city cost up to 11 ms in one step.
  return list.filter(s => distance(s, target) < 90 && distance(s, player.pos) > 110)
    .sort((a, b) => distance(a, target) - distance(b, target))
    .find(s => units.every(u => distance(u.car.pos, s) > 15) && unseen(city, player, s));
}
// Stand a car on a spot, facing the player.
function facing(city, player, { x, z, r }) {
  const sign = (player.pos.x - x) * r.dx + (player.pos.z - z) * r.dz < 0 ? -1 : 1;
  return { pos: { x, y: city.roadHeight(r, x, z) + .55, z }, heading: Math.atan2(sign * r.dx, sign * r.dz) };
}

// Five stars calls in two SVJs, behind and across from the player.
function backup(city, list, player, units, spec) {
  for (const from of [[-130, 0], [-70, 130]]) {
    const spot = findSpot(city, list, player, units, from);
    if (!spot) break;
    const { pos, heading } = facing(city, player, spot);
    units.push(driver(units.length, spec, pos, heading, player));
  }
}

// Where a far responder of each role is called in: [metres ahead of the player, metres to his side].
const ENTRY = [[-150, 0], [200, 0], [120, 130], [120, -130], [-150, 80], [240, 0], [200, 130], [200, -130]];

export function createPolice(city, player) {
  const nav = createCourse(city.streets), heat = createHeat(), list = spots(city), edge = edgeOf(player.spec);
  const patrol = boost(CARS.kaze, 1 + .35 * edge, 1 + .07 * edge), svj = boost(CARS.svj, 1, 1 + .07 * edge);
  let called = 0;
  const units = beats(city, nav).map(({ path, index }, id) => {
    if (distance(path[index], player.pos) < 40) index = (index + Math.floor(path.length / 3)) % path.length;
    const a = path[index], b = path[(index + 1) % path.length], heading = Math.atan2(b.x - a.x, b.z - a.z);
    const pos = { x: a.x, y: city.heightAt(a.x, a.z) + .55, z: a.z };
    return Object.assign(driver(id, patrol, pos, heading, player), { path, index });
  });
  const police = { units, heat, others: () => [], range: RANGE, nearest: Infinity, message: '', time: 0,
    step(dt) {
      police.message = '';
      if (heat.busted) return 0;
      police.time += dt;
      let hurt = 0, hit = false;
      const speed = Math.hypot(player.vel.x, player.vel.z);
      const plans = { left: 2 };
      for (const u of units) {
        const { car, driver } = u;
        steer(u, city, player, nav, dt, heat.level, edge, plans);
        // Leave space for another patrol or a civilian stopped in this lane.
        const yaw = headingOf(car.quat), dx = Math.sin(yaw), dz = Math.cos(yaw);
        function avoid(other) {
          const x = other.pos.x - car.pos.x, z = other.pos.z - car.pos.z, ahead = x * dx + z * dz;
          if (ahead > 0 && ahead < 35 && Math.abs(x * dz - z * dx) < 2.25)
            u.cap = Math.min(u.cap, Math.sqrt(10 * Math.max(0, ahead - 6)));
        }
        // Pull out round something stopped just ahead.
        function goRound(other) {
          const x = other.pos.x - car.pos.x, z = other.pos.z - car.pos.z, side = x * dz - z * dx;
          if (x * dx + z * dz <= 0 || Math.abs(side) >= 3) return false;
          const shift = side - Math.sign(side || 1) * 3.3;
          u.aim = { x: car.pos.x + dx * 9 + dz * shift, z: car.pos.z + dz * 9 - dx * shift };
          u.cap = Math.min(u.cap, 7);
          return true;
        }
        if (!u.pursuing) {
          if (speed < 2 && u.dist < 27) goRound(player);
          else avoid(player);
        }
        // A cop stopped or coming the other way is driven round: two waiting for each other would wait for ever.
        for (const other of units) {
          if (u === other) continue;
          const v = other.car.vel, still = Math.hypot(v.x, v.z) < 3 || v.x * dx + v.z * dz < 0;
          if (!(still && distance(car.pos, other.car.pos) < 14 && goRound(other.car))) avoid(other.car);
        }
        for (const c of police.others()) { // everybody else on the road
          if (distance(car.pos, c.car.pos) > 36) continue;
          const v = c.car.vel, still = Math.hypot(v.x, v.z) < 3 || v.x * dx + v.z * dz < 0 || u.pursuing;
          if (!(still && distance(car.pos, c.car.pos) < 14 && goRound(c.car))) avoid(c.car);
        }
        u.input = u.cap < .5 && car.speedKmh < 5 ? { handbrake: true } : driver.drive(city, dt);
        step(car, u.input, city, dt);
        city.contain(car);
        if (distance(car.pos, u.anchor) > 12) { u.anchor = { ...car.pos }; driver.recovered(); }
        if (driver.lost && unseen(city, player, car.pos)) { // never a jump the player can see
          resetCar(car, city);
          driver.recovered();
          u.wait = 0;
        }
        for (let j = 0; j < u.id; j++) hitCars(car, units[j].car);
        const impact = hitCars(car, player);
        u.dist = Math.hypot(car.pos.x - player.pos.x, car.pos.z - player.pos.z, car.pos.y - player.pos.y);
        if (impact > 0 && !u.contact) {
          if (speed > .1 || heat.level) hit = true;
          u.contact = true;
        }
        if (u.dist > 6) u.contact = false; // one impact, not one level per physics step
        hurt = Math.max(hurt, impact);
      }
      police.nearest = Math.min(...units.map(u => u.dist));
      const contact = units.some(u => touching(u.car, player));
      police.message = heat.update(dt, speed, police.nearest, hit, contact);
      // Keep the same responders unless another patrol is substantially closer.
      if (heat.level === 5 && units.length === 6) backup(city, list, player, units, svj);
      // Once the chase is over the SVJs leave, as soon as nobody is looking.
      if (!heat.level) while (units.length > 6 && unseen(city, player, units.at(-1).car.pos)) units.pop();
      const order = [...units].sort((a, b) => (heat.level < 5 && !a.path) - (heat.level < 5 && !b.path) || a.dist - b.dist - 35 * (a.pursuing - b.pursuing));
      order.forEach((u, i) => {
        const active = i < BACKUP[heat.level] && (!!u.path || heat.level === 5); // no path = an SVJ
        if (u.pursuing === active) return;
        u.pursuing = active; u.wait = 0; u.goal = null;
        u.returning = !active && !!u.path;
        if (active) {
          const taken = units.filter(c => c !== u && c.pursuing).map(c => c.role);
          u.role = ROLES.findIndex((_, r) => !taken.includes(r));
        } else if (u.path) {
          const d = p => distance(p, u.car.pos);
          u.index = u.path.reduce((best, p, k) => d(p) < d(u.path[best]) ? k : best, 0);
        }
      });
      // The patrols are spread over town, so call in responders that are too far off to matter, one every few seconds and
      // only where nobody can see them leave or arrive. Never after the player has broken away from all of them.
      if (heat.level && !heat.away && police.time - called > 2) {
        const u = units.find(u => u.pursuing && u.dist > 260 && police.time - u.sent > 8 && unseen(city, player, u.car.pos));
        if (u) u.sent = called = police.time; // spot or no spot: don't search again at once, and let the next unit try
        const spot = u && (findSpot(city, list, player, units, ENTRY[u.role]) || findSpot(city, list, player, units, ENTRY[0]));
        if (spot) {
          const { pos, heading } = facing(city, player, spot);
          resetCar(u.car, { recovery: () => ({ x: pos.x, y: pos.y - .55, z: pos.z, dirX: Math.sin(heading), dirZ: Math.cos(heading) }) });
          u.driver.recovered();
          u.anchor = pos; u.line = null; u.wait = 0;
          u.dist = distance(pos, player.pos);
        }
      }
      return hurt;
    },
  };
  return police;
}
