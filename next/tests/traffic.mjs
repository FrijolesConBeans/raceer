// Civilian traffic: keeps to its lanes, waits, gets out of the way, takes a hit, never brings the police, and is cheap.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPlace } from '../places/houston.js';
import { createTraffic, lanes, CAPS } from '../race/traffic.js';
import { createPolice, unseen } from '../race/police.js';
import { createCar, step } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { headingOf } from '../drive/contact.js';
import { createSecret } from '../core/secret.js';

const dt = 1 / 60, city = createPlace(), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function parked(x, z, side = 1) { // beside the street, or on it with side 0
  const n = city.nearest(x, z), off = side * (n.r.w / 2 + 3);
  return createCar(CARS.gt, { pos: { x: n.sx + n.r.dz * off, y: .63, z: n.sz - n.r.dx * off }, heading: Math.atan2(n.r.dx, n.r.dz) });
}
const AREAS = [[-24, 105], [1230, 128], [2028, 303], [-500, -300]];

test('every lane leads somewhere, and one-way streets are driven one way', () => {
  const { list } = lanes(city);
  assert(list.length > 800);
  for (const e of list) {
    assert(e.next.length, e.r.name);
    if (e.r.one) assert(e.a === e.r.a && e.dx === e.r.dx);
  }
});

test('three minutes in four places: on the road, on the right side, moving, never into each other', () => {
  for (const [i, at] of AREAS.entries()) {
    city.time = 0;
    const player = parked(...at), t = createTraffic(city, player, { cap: CAPS.high, seed: 11 + i }).fill();
    let all = 0, off = 0, wrong = 0, loose = 0, run = 0, stops = 0;
    const still = new Map();
    for (let k = 0; k < 180 * 60; k++) {
      city.time += dt; t.step(dt);
      if (k % 30) continue;
      for (const u of t.cars) {
        all++; run += u.v; if (u.loose) loose++;
        const { x, z } = u.car.pos, n = city.nearest(x, z), way = Math.sin(u.h) * n.r.dx + Math.cos(u.h) * n.r.dz;
        if (n.edge > -.5) off++;
        const gate = [...city.crossings].some(c => Math.hypot(c.p[0] - x, c.p[1] - z) < 22);
        if (!gate && Math.abs(way) > .9) { if (n.r.one ? way < 0 : ((x - n.sx) * -n.r.dz + (z - n.sz) * n.r.dx) * way < 0) wrong++; }
        const s = u.v < .3 ? (still.get(u) || 0) + 1 : 0; still.set(u, s); if (s === 1) stops++;
        assert(s < 160 || city.railCrossings.some(c => far(c, u.car.pos) < 80), `${at}: nobody stands for ever`);
      }
    }
    assert(t.cars.length === 12 && off / all < .01 && wrong / all < .01 && loose / all < .01 && run / all > 5 && stops > 20, JSON.stringify({ at, cars: t.cars.length, off: off / all, wrong: wrong / all, loose: loose / all, speed: run / all, stops }));
  }
});

test('nobody appears or disappears in front of you', () => {
  const player = parked(-24, 105), t = createTraffic(city, player, { cap: 12, seed: 5 }).fill(), was = new Map();
  let moved = 0;
  for (let k = 0; k < 150 * 60; k++) {
    if (k % 1200 === 1199) Object.assign(player.pos, (({ x, z }) => ({ x, z }))(parked(...[[-200, 120], [100, -200], [-400, 0]][(k / 1200 | 0) % 3]).pos)), was.clear();
    t.step(dt);
    for (const u of t.cars) {
      const p = was.get(u);
      if (p && far(p, u.car.pos) > 5) { moved++; assert(unseen(city, player, p) || far(p, player.pos) > 280, 'left in view'); assert(unseen(city, player, u.car.pos), 'came in view'); }
      was.set(u, { ...u.car.pos });
    }
  }
  assert(moved > 5, 'left-behind cars are used again: ' + moved);
});

test('it brakes for a car in its lane, goes round it, and moves over for a siren', () => {
  const player = parked(-24, 105), t = createTraffic(city, player, { cap: 1, seed: 3 }).fill(), u = t.cars[0];
  for (let k = 0; k < 3000 && !(u.v > 9 && far(u.line[0], u.line[1]) > 60 && far(u.car.pos, u.line[1]) > 50); k++) t.step(dt);
  const ahead = d => ({ x: u.car.pos.x + Math.sin(u.h) * d, z: u.car.pos.z + Math.cos(u.h) * d });
  Object.assign(player.pos, ahead(34)); player.quat = { ...u.car.quat };
  let hit = 0, slowest = 99, start = { ...player.pos }, passed = false;
  for (let k = 0; k < 30 * 60; k++) { hit = Math.max(hit, t.step(dt)); slowest = Math.min(slowest, u.v); if (u.id && ((u.car.pos.x - player.pos.x) * Math.sin(u.h) + (u.car.pos.z - player.pos.z) * Math.cos(u.h)) > 6) passed = true; }
  assert(!hit && slowest < .5 && passed && far(start, player.pos) < .01, JSON.stringify({ hit, slowest, passed }));
  // a police car coming up behind in a chase
  Object.assign(player.pos, parked(-500, -300).pos);
  const cop = { pursuing: true, car: createCar(CARS.kaze, { pos: { x: 0, y: .63, z: 0 }, heading: 0 }) }, T = createTraffic(city, parked(-24, 105), { cap: 1, seed: 3, police: () => [cop] });
  cop.car.pos.x = 1e4; T.fill(); const c = T.cars[0]; for (let k = 0; k < 3000 && !(c.v > 9 && c.edge.r.w > 10 && far(c.car.pos, c.line[1]) > 50); k++) T.step(dt);
  cop.car.pos = { ...c.car.pos, x: c.car.pos.x - Math.sin(c.h) * 30 + Math.cos(c.h) * 3, z: c.car.pos.z - Math.cos(c.h) * 30 - Math.sin(c.h) * 3 }; cop.car.vel = { x: Math.sin(c.h) * 25, y: 0, z: Math.cos(c.h) * 25 };
  const before = c.v; for (let k = 0; k < 60; k++) T.step(dt, true);
  assert(c.v < before - 2 && c.shift >= 0, 'it lets the police by');
});

test('a crash moves both cars, brings no police, and the other one drives on or is taken away', () => {
  const player = parked(-24, 105), police = createPolice(city, player), t = createTraffic(city, player, { cap: 6, seed: 9, police: () => police.units }).fill();
  police.others = () => t.cars;
  for (const u of police.units) { u.car.pos.x += 0; }
  let hits = 0;
  for (let round = 0; round < 6; round++) {
    const u = t.cars[round % t.cars.length], h = u.h;
    if (police.units.some(p => far(p.car.pos, u.car.pos) < 40)) continue;
    player.pos = { x: u.car.pos.x - Math.sin(h) * 7, y: .63, z: u.car.pos.z - Math.cos(h) * 7 }; player.quat = { ...u.car.quat }; player.vel = { x: Math.sin(h) * 22, y: 0, z: Math.cos(h) * 22 }; player.angVel = { x: 0, y: 0, z: 0 };
    let hurt = 0; const at = { ...u.car.pos };
    for (let k = 0; k < 90; k++) { step(player, { handbrake: false, feel: 'street' }, city, dt); police.step(dt); hurt = Math.max(hurt, t.step(dt, false)); }
    if (hurt > 1) { hits++; assert(far(at, u.car.pos) > 3 && Math.hypot(player.vel.x, player.vel.z) < 21); }
    assert.equal(police.heat.level, 0, 'no heat for hitting a civilian');
    assert([u.car.pos.x, u.car.pos.z, player.pos.x, u.h].every(Number.isFinite));
    for (let k = 0; k < 600; k++) t.step(dt);
  }
  assert(hits >= 3, 'real hits: ' + hits);
  Object.assign(player.pos, parked(1230, 128).pos); player.vel = { x: 0, y: 0, z: 0 };
  for (let k = 0; k < 60 * 60; k++) t.step(dt);
  assert(t.cars.every(u => !u.loose || u.dist < 280), 'wrecks do not stay for ever');
});

test('density: the setting, the slow computer, and what it costs', () => {
  assert.deepEqual(CAPS, { off: 0, low: 4, medium: 8, high: 12 });
  const t = createTraffic(city, parked(-24, 105), { cap: 12, seed: 2 }).fill();
  t.cap = 4; for (let k = 0; k < 60 * 60; k++) t.step(dt); assert(t.cars.length === 4);
  t.cap = 12; for (let k = 0; k < 60 * 30; k++) t.step(dt); assert(t.cars.length === 12);
  for (let k = 0; k < 60; k++) t.frame(k % 20 ? 16.7 : 90); assert(t.cap === 12, 'a hitch is not a slow computer');
  for (let k = 0; k < 400; k++) t.frame(33); assert(t.cap < 12 && t.cap >= 4, 'fewer after a while: ' + t.cap);
  for (let k = 0; k < 60 * 200; k++) t.frame(16.7); assert(t.cap === 12, 'and back again');
  const from = performance.now(); for (let k = 0; k < 6000; k++) t.step(dt); const ms = (performance.now() - from) / 6000;
  assert(ms < .25, `twelve cars take ${ms.toFixed(3)} ms a step`);
});

test('the secret code: in that order, within four seconds', () => {
  let n = 0, now = 0; const s = createSecret(() => n++, () => now), type = (...k) => k.forEach(x => { now += 200; s.press(x); });
  type('up', 'up', 'down', 'down', 'right', 'left'); assert.equal(n, 0);
  type('up', 'up', 'up', 'down', 'down', 'left'); assert.equal(n, 1);
  type('up', 'up', 'down', 'down'); now += 5000; type('left'); assert.equal(n, 1);
});
