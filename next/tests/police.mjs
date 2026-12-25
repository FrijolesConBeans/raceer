import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHeat, createPolice, touching } from '../race/police.js';
import { createPlace } from '../places/houston.js';
import { createCar, step } from '../drive/index.js';
import { tuned } from '../career/street.js';
import { CARS } from '../drive/cars.js';
import { headingOf } from '../drive/contact.js';

const dt = 1 / 60;
test('speeding is strictly over 60 mph within 100 m, contact also starts a chase', () => {
  const heat = createHeat();
  heat.update(dt, 26.8224, 12, false);
  heat.update(dt, 40, 100.01, false);
  assert.equal(heat.level, 0);
  assert.equal(heat.update(dt, 26.823, 100, false), 'Speeding');
  for (let i = 0; i < 1199; i++) heat.update(dt, 22, 35, false);
  assert.equal(heat.level, 1);
  heat.update(dt, 22, 35, false);
  assert.equal(heat.level, 2);
  heat.update(dt, 12, 4, true);
  assert.equal(heat.level, 3);
  for (let i = 0; i < 599; i++) heat.update(dt, 35, 101, false);
  assert.equal(heat.level, 3);
  heat.update(dt, 35, 100, false);
  assert.equal(heat.away, 0);
  for (let i = 0; i < 600; i++) heat.update(dt, 35, 101, false);
  assert.equal(heat.level, 0);
  assert.equal(heat.update(dt, 2, 4, true), 'Police contact');
  // Close proximity by itself never counts.
  for (let i = 0; i < 360; i++) heat.update(dt, 0, 5, false, false);
  assert.equal(heat.pinned, 0);
  function almost() {
    for (let i = 0; i < 299; i++) heat.update(dt, 4.47, 4, false, true);
    assert(!heat.busted && heat.pinned > 4.98);
  }
  almost();
  heat.update(dt, 4.4704, 4, false, true); // exactly 10 mph
  assert.equal(heat.pinned, 0);
  almost();
  heat.update(dt, 0, 4.4, false, false); // one frame of separation
  assert.equal(heat.pinned, 0);
  almost();
  heat.update(dt, 0, 4, false, true);
  assert(heat.busted);
  assert.equal(heat.level, 0);
});

test('contact is measured on oriented bodies including side contacts', () => {
  const car = (x, z, heading) => createCar(CARS.gt, { pos: { x, y: .55, z }, heading });
  const a = car(0, 0, 0);
  assert(touching(a, car(0, 4.3, 0)));
  assert(!touching(a, car(0, 4.31, 0)));
  assert(touching(a, car(3.2, 0, Math.PI / 2)));
  assert(!touching(a, car(3.22, 0, Math.PI / 2)));
  assert(!touching(a, car(2.12, 0, 0)));
});

const city = createPlace();
function setup() {
  const player = createCar(CARS.gt, city.start);
  return { player, cops: createPolice(city, player) };
}

test('six patrols move on Houston streets, and a patrol follows a speeder to a stop', () => {
  const { player, cops } = setup(), h = city.start.heading;
  const positions = cops.units.map(u => ({ ...u.car.pos })), travel = positions.map(() => 0);
  assert.equal(positions.length, 6);
  assert(positions.some(p => p.x > 1900));
  for (let i = 0; i < 1200 && !cops.heat.busted; i++) {
    const v = i < 150 ? 29 : 0;
    if (i <= 150) {
      player.vel.x = Math.sin(h) * v; player.vel.z = Math.cos(h) * v;
      player.pos.x += player.vel.x * dt; player.pos.z += player.vel.z * dt;
    } else {
      step(player, { handbrake: true }, city, dt);
      city.contain(player);
    }
    cops.step(dt);
    cops.units.forEach(({ car }, j) => {
      const a = positions[j], p = car.pos;
      travel[j] += Math.hypot(p.x - a.x, p.z - a.z);
      Object.assign(a, p);
    });
    if (i === 120) assert.equal(cops.heat.level, 1);
    if (i === 300) cops.units.forEach(({ car }, j) => {
      const p = car.pos;
      assert(travel[j] > 20);
      assert(city.nearest(p.x, p.z).edge < 0);
    });
  }
  assert(cops.heat.busted);
});

test('car contact, escalating backup, two SVJs only at five stars, cleanup on escape', () => {
  const { player, cops } = setup(), u = cops.units[0], h = headingOf(u.car.quat);
  Object.assign(player.pos, u.car.pos);
  player.quat = { ...u.car.quat };
  player.pos.x -= 4 * Math.sin(h); player.pos.z -= 4 * Math.cos(h);
  player.vel.x = 6 * Math.sin(h); player.vel.z = 6 * Math.cos(h);
  assert(cops.step(dt) > 0);
  assert.equal(cops.message, 'Police contact');
  for (let i = 0; i < 4; i++) cops.step(dt);
  assert.equal(cops.heat.level, 1);
  for (const [i, count] of [1, 2, 4, 6, 8].entries()) {
    if (i) cops.heat.update(dt, 15, 4, true);
    cops.step(dt);
    assert.equal(cops.units.filter(c => c.pursuing).length, count);
    const svjs = cops.units.filter(c => c.car.spec.id === 'svj');
    assert.equal(svjs.length, i === 4 ? 2 : 0);
    for (const c of svjs) assert(c.dist >= 75 && city.nearest(c.car.pos.x, c.car.pos.z).edge < 0);
  }
  for (let i = 0; i < 60; i++) cops.step(dt);
  assert.equal(cops.heat.level, 5);
  Object.assign(player.pos, { x: 2490, z: 950 });
  for (let i = 0; i < 600; i++) cops.step(dt);
  assert.equal(cops.heat.level, 0);
  assert.equal(cops.units.length, 6);
  assert(cops.units.every(u => !u.pursuing));
  cops.step(dt);
});

// ---- what the lab found (next/tools/police-lab.mjs)

// A straight piece of Lamar to stage things on: the player at a point on it, heading along it.
const road = city.streets.filter(r => /Lamar/.test(r.name) && r.len > 40).sort((a, b) => b.len - a.len)[0];
const along = t => ({ x: road.a[0] + road.dx * t, y: .63, z: road.a[1] + road.dz * t });
const east = Math.atan2(road.dx, road.dz);
function stage(spec = CARS.gt, speed = 0) {
  city.time = 0;
  const player = createCar(spec, { pos: along(10), heading: east });
  player.vel.x = road.dx * speed; player.vel.z = road.dz * speed;
  return { player, cops: createPolice(city, player) };
}
function put(car, p, heading, speed = 0) {
  Object.assign(car.pos, p, { y: .55 });
  car.quat = { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) };
  Object.assign(car.vel, { x: Math.sin(heading) * speed, y: 0, z: Math.cos(heading) * speed });
}
const inView = (player, p) => {
  const h = headingOf(player.quat), x = p.x - player.pos.x, z = p.z - player.pos.z;
  return Math.hypot(x, z) < 120 && x * Math.sin(h) + z * Math.cos(h) > 0;
};

test('cops get a stronger engine and tyres for a fast car, and none for a stock one', () => {
  const slow = stage(CARS.kaze).cops.units[0].car.spec;
  assert.equal(slow.torque, CARS.kaze.torque);
  const all = { engine: 3, turbo: 3, gearbox: 3, tyres: 3, brakes: 3, suspension: 3, weight: 3 };
  const fast = stage(tuned('svj', all)).cops.units[0].car.spec;
  assert(fast.torque > slow.torque * 1.25 && fast.torque < slow.torque * 1.6);
  assert(fast.mu[0] > slow.mu[0] && fast.mu[0] < slow.mu[0] * 1.15);
  assert.equal(fast.id, 'kaze');
});

// The player keeps driving back and forth past one patrol, so the chase stays live.
function hold(cops, player, seconds, each) {
  const u = cops.units[0];
  for (let i = 0; i < seconds * 60; i++) {
    put(player, along(10), east, 15);
    put(u.car, along(80), east);
    const was = cops.units.map(c => ({ ...c.car.pos }));
    cops.step(dt);
    each?.(was);
  }
}

test('far responders are called in where nobody can see them arrive', () => {
  const { player, cops } = stage();
  cops.heat.level = 4;
  hold(cops, player, 8, was => cops.units.forEach((u, i) => {
    if (was[i] && Math.hypot(u.car.pos.x - was[i].x, u.car.pos.z - was[i].z) > 4) {
      assert(!inView(player, was[i]) && !inView(player, u.car.pos));
      assert(u.dist > 110, 'landed ' + u.dist.toFixed(0) + ' m away');
    }
  }));
  const near = cops.units.filter(u => u.pursuing && u.dist < 320).length;
  assert(near >= 4, near + ' of 6 responders are near');
});

test('once every cop is shaken off, no new one is dropped on the player', () => {
  const { player, cops } = stage();
  cops.heat.level = 4;
  put(player, { x: 2490, y: .63, z: 950 }, east);
  for (let i = 0; i < 300; i++) {
    const was = cops.units.map(c => ({ ...c.car.pos }));
    cops.step(dt);
    cops.units.forEach((u, j) => assert(Math.hypot(u.car.pos.x - was[j].x, u.car.pos.z - was[j].z) < 4));
  }
});

test('a wedged cop in view is left to drive out, not teleported', () => {
  const { player, cops } = stage(), u = cops.units[0];
  cops.heat.level = 1;
  put(u.car, along(60), east + Math.PI / 2); // sideways in the road: a reset would swing him to face along it
  Object.defineProperty(u.driver, 'lost', { get: () => true, set() {} });
  cops.step(dt);
  assert(Math.abs(headingOf(u.car.quat) - east - Math.PI / 2) < .2);
});

test('extra units head for points ahead of the player instead of queueing behind', () => {
  const { player, cops } = stage();
  cops.heat.level = 3;
  hold(cops, player, 2);
  const front = p => (p.x - player.pos.x) * road.dx + (p.z - player.pos.z) * road.dz;
  const ahead = cops.units.filter(u => u.pursuing && u.goal && front(u.goal) > 30);
  assert(ahead.length >= 2, ahead.length + ' units aim ahead');
});

test('at three stars a cop that gets in front slows down to box the player in', () => {
  const { player, cops } = stage(), u = cops.units[0];
  cops.heat.level = 3;
  put(player, along(10), east, 25);
  for (let i = 0; i < 2; i++) { // the first step puts him on the chase
    put(player, along(10), east, 25);
    put(u.car, along(22), east, 25);
    cops.step(dt);
  }
  assert(u.cap < 23, 'cap ' + u.cap);
});

test('a chase start does not plan every route in the same step', () => {
  const { player, cops } = stage();
  cops.heat.level = 5;
  for (let i = 0; i < 30; i++) {
    const lines = cops.units.map(u => u.line);
    put(player, along(10), east, 15);
    cops.step(dt);
    const planned = cops.units.filter((u, j) => u.line !== lines[j]).length;
    assert(planned <= 2, planned + ' routes planned at once');
  }
});

test('SVJ backup never appears where the player is looking', () => {
  for (let k = 0; k < 40; k++) {
    const r = city.streets[(k * 131) % city.streets.length];
    const player = createCar(CARS.gt, { pos: { x: r.a[0], y: .63, z: r.a[1] }, heading: k });
    const cops = createPolice(city, player);
    cops.heat.level = 5;
    cops.step(dt);
    for (const u of cops.units.slice(6)) assert(!inView(player, u.car.pos) && u.dist > 100, 'pose ' + k + ', ' + u.dist.toFixed(0) + ' m');
  }
});

test('two cops nose to nose get round each other instead of waiting for ever', () => {
  const { player, cops } = stage(), [a, b] = cops.units;
  cops.heat.level = 2;
  put(player, along(10), east, 0);
  put(a.car, along(60), east + Math.PI); // coming back towards the player
  put(b.car, along(52), east);           // going away from him, in the same lane
  for (let i = 0; i < 900; i++) {
    put(player, along(10), east, 0);
    cops.step(dt);
  }
  assert(a.dist < 30 && b.dist < 30, a.dist.toFixed(0) + ' and ' + b.dist.toFixed(0) + ' m away');
});

test('an SVJ still in sight after an escape never joins a smaller chase', () => {
  const { player, cops } = stage();
  cops.heat.level = 5;
  hold(cops, player, .1);
  const svj = cops.units[6];
  cops.heat.level = 0;
  put(player, along(10), east);
  put(svj.car, along(80), east);
  cops.step(dt); // he is looking at it, so it stays
  cops.heat.level = 4;
  cops.step(dt);
  assert(cops.units.slice(6).every(u => !u.pursuing));
});
