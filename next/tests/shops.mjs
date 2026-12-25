// The career's buildings on the map: no route runs into them, every car can pull in and drive out again. And the first screen stays light.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPlace } from '../places/houston.js';
import { built } from '../places/shops-layout.js';
import { DRIFTS, STREET_RACES } from '../../data/houston-races.js';
import { createCar, step } from '../drive/index.js';
import { headingOf } from '../drive/contact.js';
import { CARS } from '../drive/cars.js';

const city = createPlace({ career: () => true });
for (const id of [...Object.keys(STREET_RACES), ...Object.keys(DRIFTS)])
  for (const p of city.route(id, DRIFTS[id]).centerline)
    for (const b of built) {
      const [u, v] = b.local(p.x, p.z);
      assert(Math.abs(u) > b.w / 2 + p.halfWidth || v < -b.front + 1 - p.halfWidth || v > b.d + p.halfWidth, `${id} runs into ${b.name}`);
    }

for (const shop of city.shops)
  for (const id in CARS)
    for (const side of [-1, 1]) {
      const { r, sx, sz } = city.nearest(shop.x, shop.z), dx = -r.dx * side, dz = -r.dz * side;
      const car = createCar(CARS[id], { pos: { x: sx - dx * 30, y: .63, z: sz - dz * 30 }, heading: Math.atan2(dx, dz) });
      const driveTo = (x, z, top, near) => {
        for (let i = 0; i < 60 * 25; i++) {
          const X = x - car.pos.x, Z = z - car.pos.z, away = Math.hypot(X, Z), h = headingOf(car.quat), turn = Math.atan2(X, Z) - h;
          if (away < near) return true;
          const v = car.vel.x * Math.sin(h) + car.vel.z * Math.cos(h), want = Math.min(top, away + 1);
          step(car, { steer: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(turn), Math.cos(turn)) * 2.2)), throttle: v < want ? .5 : 0, brake: v > want + 1 ? .5 : 0, handbrake: false, feel: 'street' }, city, 1 / 60);
          assert(!(city.contain(car) > 2), `${id} hits something at ${shop.name}`);
        }
        return false;
      };
      assert(driveTo(shop.x, shop.z, 6, 3), `${id} can't get into ${shop.name}`);
      assert(driveTo(sx + dx * 35, sz + dz * 35, 7, 6), `${id} can't get out of ${shop.name}`);
    }

// What the page loads before its first screen: the looks (and three.js with them) wait until a car wears them.
const seen = new Set();
(function follow(url) {
  if (seen.has(url.href)) return;
  seen.add(url.href);
  for (const [, from] of readFileSync(url, 'utf8').matchAll(/^import [^;]*?from '([^']+)'/gm)) { assert.notEqual(from, 'three', url.href + ' loads three.js too early'); follow(new URL(from, url)); }
})(new URL('../core/main.js', import.meta.url));
assert(seen.size > 15);
console.log('shops passed');
