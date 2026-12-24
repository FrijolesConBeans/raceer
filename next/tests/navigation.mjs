// Hand-made Navigation: an entry lands where it says, a car hits it there, and nothing stands in a lane or inside another house.
import assert from 'node:assert/strict';
import { createEastEnd } from '../places/east-end-city.js';
import { createCar } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { THINGS, STRETCHES } from './navigation-entry.js';
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }, hit = (E, x, z) => { const c = createCar(CARS.gt, { pos: { x, y: .55, z }, heading: 0 }); c.vel.x = 5; return E.contain(c) || Math.hypot(c.pos.x - x, c.pos.z - z); };
{ const E = createEastEnd(THINGS, STRETCHES), { own } = E, [pts, , , , t] = own.mine[0], bare = createEastEnd([], []); assert.equal(bare.data.buildings.length + 1, E.data.buildings.length);
  const c = own.corner(t, t.cross), P = c.L.at(c.s + c.half + 14 + 8), n = E.nearest((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2); assert(Math.abs(n.edge - 3) < .3 && /^Navigation/.test(n.r.name), 'three metres behind the kerb ' + n.edge); assert(Math.hypot((pts[0][0] + pts[1][0]) / 2 - P.x, (pts[0][1] + pts[1][1]) / 2 - P.z) < 10); assert(pts[0][0] > pts[1][0], 'on the south side your left is east');
  assert(hit(E, (pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2) > 1 && !hit(bare, pts[2][0], pts[2][1]), 'the house is solid'); assert(hit(E, ...own.objects[0].at) > .1, 'the post is solid'); assert(own.rows.length > 10); assert(E.roads.some(r => own.stretch(r) === STRETCHES[0]), 'the stretch knows its pieces of road');
  for (const side of ['north', 'south']) for (const b of own.mapped({ side }, own.corner({ side }, 'North Ennis Street').L).filter(b => b.s0 > 400).slice(0, 12)) { const s = own.corner({ side }, 'North Ennis Street'), e = (b.s0 + b.s1) / 2 - s.s - s.half, [q] = createEastEnd([{ cross: 'North Ennis Street', side, ...(e > 0 ? { east: e } : { west: -e - 2 * s.half }), height: 5, wall: '#808080' }], []).own.mine; assert(q[0].length > 2); } } // any mapped house can be taken over
{ const E = createEastEnd(), { own } = E, B = E.data.buildings.slice(-E.eastBuildings - 3, -3); // what is really in the game
  for (const [x, z] of own.solid) assert(E.nearest(x, z).edge > .35, `something solid in the road at ${x.toFixed(0)}, ${z.toFixed(0)}: ${E.nearest(x, z).edge.toFixed(1)}`);
  for (const b of own.mine) for (const o of B) if (o !== b && o[0] !== b[0]) { const m = b[0].reduce((a, p) => [a[0] + p[0] / b[0].length, a[1] + p[1] / b[0].length], [0, 0]); assert(!inside(o[0], ...m) && !o[0].some(p => inside(b[0], ...p)), `${b[4].cross} ${b[4].side} ${b[4].east ?? -b[4].west}: stands inside a mapped house at ${o[0][0]}`); }
  console.log(`navigation passed: ${own.mine.length} buildings, ${own.objects.length} objects, ${own.rows.length} in rows, ${own.solid.length} solid`); }
