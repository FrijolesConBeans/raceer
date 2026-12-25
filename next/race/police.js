// Houston solo patrols. Physics, steering and collisions are the same as for race rivals.
import { createDriver, chase } from './ai.js';
import { createCar, resetCar, step } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { hitCars, headingOf } from '../drive/contact.js';
import { createCourse } from '../core/course.js';

const RANGE = 100, LIMIT = 60 * .44704, PIN_SPEED = 10 * .44704, BACKUP = [0, 1, 2, 4, 6, 8];
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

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

// Pick a point down the street, braking ahead of sharp turns, keeping to the right on patrol.
function steer(unit, player, nav, dt, level) {
  const { car, path, pursuing, dist } = unit, p = car.pos, v = Math.hypot(car.vel.x, car.vel.z);
  let cap = pursuing ? 36 + 4 * level : 13;
  if (pursuing && dist < 28) {
    unit.aim = player.pos;
    unit.cap = Math.min(cap, Math.hypot(player.vel.x, player.vel.z) + .65 + Math.max(0, dist - 4) * .65);
    return;
  }
  if (pursuing || unit.returning) {
    // A shared A* street graph. Retarget several times a second, never change the player's GPS.
    if ((unit.wait -= dt) <= 0) {
      const goal = pursuing ? player.pos : path[unit.index];
      unit.line = [nav.snap(p.x, p.z)];
      unit.line.push(...nav.way(unit.line[0], nav.snap(goal.x, goal.z)));
      unit.wait = .4 + unit.id * .025;
    }
    if (!pursuing && distance(p, path[unit.index]) < 12) unit.returning = false;
  }
  const line = pursuing || unit.returning ? unit.line : path, loop = line === path;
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
  const u = { id, car, pursuing: false, returning: false, contact: false, wait: 0, dist: distance(pos, player.pos), anchor: pos };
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

// Five stars calls in two SVJs. Find clear, wide street segments behind and across from the player.
function backup(city, player, units) {
  const h = headingOf(player.quat), x = Math.sin(h), z = Math.cos(h);
  const choices = [];
  for (const r of city.streets) {
    if (r.w < 10.65 || r.len < 24) continue;
    for (let t = 12; t <= r.len - 12; t += 24) {
      const p = { x: r.a[0] + t * r.dx, z: r.a[1] + t * r.dz };
      if (distance(p, player.pos) < 75 || units.some(u => distance(u.car.pos, p) < 15)) continue;
      if (city.railCrossings.some(c => distance(p, c) < 18)) continue;
      choices.push({ p, r });
    }
  }
  for (const [back, side] of [[105, 0], [65, 110]]) {
    const target = { x: player.pos.x - back * x + side * z, z: player.pos.z - back * z - side * x };
    let best = Infinity, spawn;
    for (const c of choices) {
      const d = distance(target, c.p);
      if (d < best && units.every(u => distance(u.car.pos, c.p) > 15)) { best = d; spawn = c; }
    }
    if (!spawn) break;
    const { p, r } = spawn, sign = (player.pos.x - p.x) * r.dx + (player.pos.z - p.z) * r.dz < 0 ? -1 : 1;
    p.y = city.roadHeight(r, p.x, p.z) + .55;
    units.push(driver(units.length, CARS.svj, p, Math.atan2(sign * r.dx, sign * r.dz), player));
  }
}

export function createPolice(city, player) {
  const nav = createCourse(city.streets), heat = createHeat();
  const units = beats(city, nav).map(({ path, index }, id) => {
    if (distance(path[index], player.pos) < 40) index = (index + Math.floor(path.length / 3)) % path.length;
    const a = path[index], b = path[(index + 1) % path.length], heading = Math.atan2(b.x - a.x, b.z - a.z);
    const pos = { x: a.x, y: city.heightAt(a.x, a.z) + .55, z: a.z };
    return Object.assign(driver(id, CARS.kaze, pos, heading, player), { path, index });
  });
  const police = { units, heat, range: RANGE, nearest: Infinity, message: '', time: 0,
    step(dt) {
      police.message = '';
      if (heat.busted) return 0;
      police.time += dt;
      let hurt = 0, hit = false;
      const speed = Math.hypot(player.vel.x, player.vel.z);
      for (const u of units) {
        const { car, driver } = u;
        steer(u, player, nav, dt, heat.level);
        // Leave space for another patrol or a civilian stopped in this lane.
        const yaw = headingOf(car.quat), dx = Math.sin(yaw), dz = Math.cos(yaw);
        function avoid(other) {
          const x = other.pos.x - car.pos.x, z = other.pos.z - car.pos.z, ahead = x * dx + z * dz;
          if (ahead > 0 && ahead < 35 && Math.abs(x * dz - z * dx) < 2.25)
            u.cap = Math.min(u.cap, Math.sqrt(10 * Math.max(0, ahead - 6)));
        }
        if (!u.pursuing) {
          if (speed < 2 && u.dist < 27) {
            const x = player.pos.x - car.pos.x, z = player.pos.z - car.pos.z;
            const side = x * dz - z * dx;
            if (x * dx + z * dz > 0 && Math.abs(side) < 3) {
              const shift = side - Math.sign(side || 1) * 3.3;
              u.aim = { x: car.pos.x + dx * 9 + dz * shift, z: car.pos.z + dz * 9 - dx * shift };
              u.cap = Math.min(u.cap, 7);
            }
          } else avoid(player);
        }
        for (const other of units) if (u !== other) avoid(other.car);
        u.input = u.cap < .5 && car.speedKmh < 5 ? { handbrake: true } : driver.drive(city, dt);
        step(car, u.input, city, dt);
        city.contain(car);
        if (distance(car.pos, u.anchor) > 12) { u.anchor = { ...car.pos }; driver.recovered(); }
        if (driver.lost && u.dist > 15) {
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
      if (heat.level === 5 && units.length === 6) backup(city, player, units);
      if (!heat.level) units.length = 6;
      const order = [...units].sort((a, b) => a.dist - b.dist - 35 * (a.pursuing - b.pursuing));
      order.forEach((u, i) => {
        const active = i < BACKUP[heat.level];
        if (u.pursuing === active) return;
        u.pursuing = active; u.wait = 0;
        u.returning = !active;
        if (!active) {
          const d = p => distance(p, u.car.pos);
          u.index = u.path.reduce((best, p, k) => d(p) < d(u.path[best]) ? k : best, 0);
        }
      });
      return hurt;
    },
  };
  return police;
}
