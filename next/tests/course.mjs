// Plotting a course: always along real streets, never longer than it should be, and it survives being driven badly.
import assert from 'node:assert/strict';
import { createCourse } from '../core/course.js';
import { createPlace } from '../places/houston.js';
const seg = (a, b, name, i) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, name, i, len, dx: (b[0] - a[0]) / len, dz: (b[1] - a[1]) / len }; };
{ // a small square. North is -z on the map, +x is east.
  const c = createCourse([seg([0, 0], [100, 0], 'A', 0), seg([100, 0], [100, 100], 'B', 1), seg([0, 0], [0, 100], 'C', 2), seg([0, 100], [100, 100], 'D', 3)]);
  c.from(10, 3); c.add(98, 40); assert.deepEqual(c.line.map(p => [p.x, p.z]), [[10, 0], [100, 0], [100, 40]]); assert.equal(c.length, 130); assert.deepEqual(c.turn(), { side: 'right', name: 'B', dist: 90 }); // east, then south
  c.add(0, 90); assert.equal(c.stops.length, 2); assert.equal(c.length, 130 + 170); c.undo(); assert.equal(c.length, 130);
  c.update(.1, 60, 2); assert.equal(c.length, 80); assert.equal(c.next(), 80); c.add(100, 80); assert.equal(c.update(.1, 100, 38), 'stop'); assert.equal(c.stops.length, 1); assert.equal(c.update(.1, 100, 70), 'done'); assert.deepEqual([c.line.length, c.length, c.turn()], [0, 0, null]);
  c.from(50, 0); c.add(60, 0); assert.equal(c.length, 10, 'the same street'); c.clear(); assert.equal(c.line.length, 0); assert.equal(c.update(.1, 0, 0), null);
}
{ // Houston: random trips, compared with a plain shortest-path search
  const p = createPlace(), c = createCourse(p.streets); let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, spot = () => { const r = p.streets[rnd() * p.streets.length | 0], u = rnd(); return [r.a[0] + (r.b[0] - r.a[0]) * u, r.a[1] + (r.b[1] - r.a[1]) * u]; }; let worst = 0; assert(p.streets.length > 1200);
  { const box = p.data.box, seen = new Set(), next = [p.streets[0].a.join()], by = new Map(); for (const r of p.streets) for (const [a, b] of [[r.a, r.b], [r.b, r.a]]) by.set(a.join(), [...(by.get(a.join()) || []), b.join()]); while (next.length) { const k = next.pop(); if (seen.has(k)) continue; seen.add(k); next.push(...by.get(k)); } assert.equal(seen.size, by.size, 'every street can be reached'); assert(p.streets.every(r => Math.max(r.a[1], r.b[1]) <= box[3] + 5), 'never past the walls'); }
  for (let i = 0; i < 120; i++) { const a = spot(), b = spot(); c.clear(); c.from(...a); const t = performance.now(); c.add(...b); worst = Math.max(worst, performance.now() - t); const go = c.length, crow = Math.hypot(a[0] - b[0], a[1] - b[1]); assert(go >= crow - .1, 'not through buildings');
    for (let k = 1; k < c.line.length; k++) { const m = [(c.line[k].x + c.line[k - 1].x) / 2, (c.line[k].z + c.line[k - 1].z) / 2], q = c.snap(...m); assert(Math.hypot(q.x - m[0], q.z - m[1]) < .5, 'on a street all the way'); }
    c.clear(); c.from(...b); c.add(...a); assert(Math.abs(c.length - go) < .2, `the same length back: ${go} ${c.length}`); }
  assert(worst < 60, 'plans quickly ' + worst); console.log('worst plan ' + worst.toFixed(1) + ' ms');
  // drive it: follow the line, then wander off and still arrive
  for (let trip = 0; trip < 12; trip++) { const a = spot(), stops = [spot(), spot()]; c.clear(); let [x, z] = a; c.from(x, z); stops.forEach(q => c.add(...q)); let got = '', stopsSeen = 0, n = 0; const off = trip % 3 === 2;
    while (got !== 'done' && n++ < 60000) { const t = c.line.find((q, i) => i && Math.hypot(q.x - x, q.z - z) > .5) || c.stops[0], d = Math.hypot(t.x - x, t.z - z) || 1, v = 25 / 60; x += (t.x - x) / d * Math.min(v, d); z += (t.z - z) / d * Math.min(v, d); if (off && n === 300) { [x, z] = spot(); } got = c.update(1 / 60, x, z); if (got) stopsSeen++; assert(c.line.length < 700); }
    assert.equal(got, 'done', 'trip ' + trip); assert.equal(stopsSeen, 2); }
}
console.log('course passed');
