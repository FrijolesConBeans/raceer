import assert from 'node:assert/strict';
import { TRAPS, TRAP_PAY, createTraps } from '../career/traps.js';
import { createStreetCareer } from '../career/street.js';
import { createPlace } from '../places/houston.js';
const city = createPlace(); assert.equal(new Set(TRAPS.map(t => t.id)).size, TRAPS.length);
for (const t of TRAPS) { const n = city.nearest(t.x, t.z); assert.equal(n.r.name, t.name); assert(n.dist < .5, t.name + ' stands on its street'); assert(Math.abs(n.r.dx * t.dx + n.r.dz * t.dz) > .99); assert(t.mph[0] < t.mph[1] && t.mph[1] < t.mph[2]);
  for (const s of [...city.spots, ...city.shops, ...TRAPS.filter(o => o !== t)]) assert(Math.hypot(s.x - t.x, s.z - t.z) > 38, `${t.name} too close to ${s.name}`); }
// a car crossing one either way is seen once, with its speed. Beside the road, or jumping across town, is not a pass
const t = TRAPS[0], cross = (way, side = 0) => { const w = createTraps(), got = []; for (let d = -20; d <= 20; d += .7) { const p = w.update({ pos: { x: t.x + t.dx * d * way + t.dz * side, z: t.z + t.dz * d * way - t.dx * side }, vel: { x: t.dx * 42 * way, z: t.dz * 42 * way } }); if (p) got.push(p); } return got; };
assert.equal(cross(1).length, 1); assert.equal(cross(-1)[0].trap.id, t.id); assert(Math.abs(cross(1)[0].mph - 93.95) < .1); assert.equal(cross(1, 14).length, 0);
{ const w = createTraps(); w.update({ pos: { x: t.x - t.dx * 60, z: t.z - t.dz * 60 }, vel: { x: 0, z: 0 } }); assert.equal(w.update({ pos: { x: t.x + t.dx * 60, z: t.z + t.dz * 60 }, vel: { x: 0, z: 0 } }), null); }
// pay: once for each star, never for the same again, and it is remembered
let disk = null; const store = { get: () => JSON.parse(disk), set: s => { disk = JSON.stringify(s); } }, C = createStreetCareer({ store }); assert(!C.passTrap(t.id, 200).ok); C.begin('gt'); const start = C.money;
assert.equal(C.passTrap(t.id, t.mph[0] - 5).amount, 0); assert.equal(C.passTrap(t.id, t.mph[0] + 1).amount, TRAP_PAY[0][0]); assert.equal(C.passTrap(t.id, t.mph[0] + 3).amount, 0); assert.equal(C.passTrap(t.id, t.mph[2] + 1).amount, TRAP_PAY[1][0] + TRAP_PAY[2][0]); assert.equal(C.passTrap(t.id, 400).amount, 0); assert(!C.passTrap('nope', 100).ok && !C.passTrap(t.id, NaN).ok);
assert.equal(C.money - start, TRAP_PAY.reduce((s, p) => s + p[0], 0)); assert.equal(createStreetCareer({ store }).traps()[0].stars, 3); disk = JSON.stringify({ ...JSON.parse(disk), traps: { [t.id]: 'fast', nope: 9 } }); assert.equal(createStreetCareer({ store }).traps()[0].best, 0); 
// the save code carries everything to another browser, and rubbish changes nothing
{ const other = createStreetCareer({ store: { get: () => null, set() {} } }), from = createStreetCareer({ store }), text = from.backup(); assert(other.restore('  ' + text.slice(0, 40) + '\n' + text.slice(40)).ok); assert.deepEqual(other.state, from.state); const before = other.backup(); for (const bad of ['', 'hello', 'DUSK1.', 'DUSK1.e30=', text.slice(0, -9), null]) assert(!other.restore(bad).ok); assert.equal(other.backup(), before); }
console.log('traps passed');
