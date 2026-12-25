import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHeat, createPolice, touching } from '../race/police.js';
import { createPlace } from '../places/houston.js';
import { createCar, step } from '../drive/index.js';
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
