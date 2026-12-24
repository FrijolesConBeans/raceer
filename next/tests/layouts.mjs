// The rally roads: smooth to drive on, no shortcuts, solid scenery, and all five cars get to the finish.
import assert from 'node:assert/strict';
import { createMomijiLayout } from '../places/momiji-layout.js';
import { createDesertLayout } from '../places/desert-layout.js';
import { createCar, step, SURFACES } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { drive, DT } from './bot.mjs';

for (const [name, place] of [['momiji', createMomijiLayout()], ['desert', createDesertLayout()]]) {
  const P = place.centerline; let bump = 0;
  for (const p of P) { assert(Math.abs(place.heightAt(p.x, p.z) - p.y) < .06, name + ' road height'); assert(SURFACES[place.surfaceAt(p.x, p.z)], name + ' surface'); for (const l of [-3, 0, 3]) bump = Math.max(bump, 1 - place.normalAt(p.x + p.dirZ * l, p.z - p.dirX * l).y); }
  assert(bump < .02, name + ' road is smooth ' + bump);
  // Jumping across to a later part of the road never counts.
  for (let i = 0; i < P.length; i += 7) for (let j = i + 40; j < P.length; j += 31) assert.equal(place.advance(P[i].s, place.nearest(P[j].x, P[j].z)), P[i].s, name + ' shortcut');
  let tried = 0, stops = 0;
  // Every tree, rock and rail stops a car that drives into it.
  const at = (x, z, h) => { const c = createCar(CARS.gt, { pos: { x, y: place.heightAt(x, z) + .63, z }, heading: h }); c.vel.x = 15 * Math.sin(h); c.vel.z = 15 * Math.cos(h); return c; };
  for (const o of place.obstacles.filter((o, i) => i % 40 === 0)) { tried++; const n = place.nearest(o.x, o.z), h = Math.atan2(o.x - n.sx, o.z - n.sz), c = at(o.x - 5 * Math.sin(h), o.z - 5 * Math.cos(h), h); let hit = 0; for (let i = 0; i < 60; i++) { step(c, { throttle: .2 }, place, DT); hit = Math.max(hit, place.contain(c)); } stops += hit > 3; assert((c.pos.x - o.x) * Math.sin(h) + (c.pos.z - o.z) * Math.cos(h) < -1, `${name}: a car drove through the obstacle at ${o.x.toFixed(0)}, ${o.z.toFixed(0)}`); }
  assert(stops > tried * .7, `${name}: only ${stops} of ${tried} obstacles were hit, steep banks stop the rest`);
  for (const r of place.rails.filter((r, i, a) => i % 12 === 6 && a[i + 5]?.i === r.i + 5 && a[i - 5]?.i === r.i - 5)) { const p = P[r.i], h = Math.atan2(p.dirZ * r.side, -p.dirX * r.side), c = at(p.x, p.z, h); let far = 0, hit = 0; for (let i = 0; i < 90; i++) { step(c, {}, place, DT); hit = Math.max(hit, place.contain(c)); far = Math.max(far, place.nearest(c.pos.x, c.pos.z).dist); } assert(hit > 3 && far < 8, `${name} rail at ${r.i}: hit ${hit.toFixed(1)}, got ${far.toFixed(1)} m out`); }
  for (const id in CARS) { const r = drive(place, CARS[id]); assert(!r.stuck, `${name} ${id} stuck at ${r.stuck?.toFixed(0)} m`); assert(r.off < 3 && r.worst < 4, `${name} ${id} off the road ${r.off.toFixed(1)} s, hit ${r.worst.toFixed(1)}`); console.log(name, id.padEnd(5), r.t.toFixed(1), 's, splits', r.splits.map(t => t.toFixed(1)).join(' '), 'off', r.off.toFixed(1)); }
}
