// Reproducible fixes to data/houston-data.js (map data © OpenStreetMap contributors, ODbL 1.0).
// Usage: node tools/fix-houston-data.mjs   (idempotent: a second run changes nothing)
// Fixes MAP-NOTES #5 roads through buildings, #8 overlapping footprints, #10 false dead ends,
// #11 signals, #15 crossings without a junction node, #17 sidewalk intrusions, #18 Preston stub.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/houston-data.js');
const src = fs.readFileSync(file, 'utf8'), at = src.indexOf('export default ');
const head = src.slice(0, at), data = JSON.parse(src.slice(at + 15, src.lastIndexOf('}') + 1));
const log = (...a) => console.log(...a);
const R2 = n => Math.round(n * 100) / 100, K = p => p.join();
const [bx0, bz0, bx1, bz1] = data.box, inBox = ([x, z]) => x >= bx0 && x <= bx1 && z >= bz0 && z <= bz1;

// ---- geometry
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s / 2); };
const centroid = p => p.reduce(([x, z], q) => [x + q[0] / p.length, z + q[1] / p.length], [0, 0]);
const bbox = p => p.reduce(([a, b, c, d], [x, z]) => [Math.min(a, x), Math.min(b, z), Math.max(c, x), Math.max(d, z)], [1e9, 1e9, -1e9, -1e9]);
const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function hit(a, b, c, d) { // proper crossing point of segments ab and cd, or null
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  if (!(d1 * d2 < 0 && d3 * d4 < 0)) return null;
  const t = d1 / (d1 - d2); return [R2(a[0] + (b[0] - a[0]) * t), R2(a[1] + (b[1] - a[1]) * t)];
}
// Keep the part of polygon p where (q-o).n >= off (Sutherland-Hodgman against one half-plane).
function clipHalf(p, o, n, off) {
  const f = q => (q[0] - o[0]) * n[0] + (q[1] - o[1]) * n[1] - off, out = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fb >= 0) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return clean(out);
}
function clean(p) { // round, drop repeated and collinear points
  let q = p.map(([x, z]) => [R2(x), R2(z)]);
  for (let again = true; again && q.length > 2;) {
    again = false;
    for (let i = 0; i < q.length && q.length > 2; i++) {
      const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .05 || Math.abs(cross(a, b, c)) < .02) { q.splice(i, 1); again = true; i--; }
    }
  }
  return q;
}
// Sampled area of A that lies inside B (0.5 m grid).
function overlapArea(A, B) {
  const a = bbox(A), b = bbox(B), x0 = Math.max(a[0], b[0]), z0 = Math.max(a[1], b[1]), x1 = Math.min(a[2], b[2]), z1 = Math.min(a[3], b[3]);
  let n = 0; for (let x = x0 + .25; x < x1; x += .5) for (let z = z0 + .25; z < z1; z += .5) if (inPoly(x, z, A) && inPoly(x, z, B)) n++;
  return n * .25;
}
const road = r => { const [a, b, name, w] = r, len = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, name, w, len, dx: (b[0] - a[0]) / len, dz: (b[1] - a[1]) / len }; };

// ---- #18 Preston: a 0.6 m box-edge stub. Drop roads under 1 m; the neighbour takes over the dead-end point.
for (let i = data.roads.length - 1; i >= 0; i--) {
  const [a, b, name] = data.roads[i]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= 1) continue;
  const deg = p => data.roads.filter(r => K(r[0]) === K(p) || K(r[1]) === K(p)).length;
  const [keep, gone] = deg(a) === 1 ? [a, b] : [b, a];
  data.roads.splice(i, 1);
  for (const r of data.roads) for (const j of [0, 1]) if (K(r[j]) === K(gone)) r[j] = [...keep];
  log('#18 dropped', R2(Math.hypot(b[0] - a[0], b[1] - a[1])), 'm', name, 'stub; end now', keep);
}

// ---- #15 split crossing segments into a shared junction node
for (let found = true; found;) {
  found = false;
  outer: for (let i = 0; i < data.roads.length; i++) for (let j = i + 1; j < data.roads.length; j++) {
    const p = data.roads[i], q = data.roads[j], x = hit(p[0], p[1], q[0], q[1]);
    if (!x) continue;
    data.roads.splice(j, 1, [q[0], x, ...q.slice(2)], [x, q[1], ...q.slice(2)]);
    data.roads.splice(i, 1, [p[0], x, ...p.slice(2)], [x, p[1], ...p.slice(2)]);
    log('#15 junction', p[2], 'x', q[2], 'at', x); found = true; break outer;
  }
}

// ---- #10 false dead ends in the middle of the map
const degree = () => { const m = new Map(); for (const [a, b] of data.roads) for (const p of [a, b]) m.set(K(p), (m.get(K(p)) || 0) + 1); return m; };
const isEnd = p => degree().get(K(p)) === 1;
const addRoad = (r, why) => { if (data.roads.some(q => K(q[0]) === K(r[0]) && K(q[1]) === K(r[1]))) return; data.roads.push(r); log('#10', why); };
// Ruiz St ends 103 m due north of the Chartres / Commerce corner: Chartres continues to it.
if (isEnd([692.72, -145.89])) addRoad([[634.58, -60.44], [692.72, -145.89], 'Chartres Street', 7.4, 2, false], 'Chartres St joined to Ruiz St');
// Capitol and Rusk end at the Shell Energy Stadium west plaza: Hutcheson St links them along the stadium.
if (isEnd([456.94, 561.33]) && isEnd([392.88, 640.27])) addRoad([[456.94, 561.33], [392.88, 640.27], 'Hutcheson Street', 7.4, 2, false], 'Hutcheson St between Capitol and Rusk');
// Top St runs on north to the box edge; the Baker St stub east of it ends at the bayou, so it goes.
if (isEnd([239.59, -723.56])) {
  const a = [209.48, -625.89], b = [239.59, -723.56], t = (bz0 - a[1]) / (b[1] - a[1]);
  addRoad([b, [R2(a[0] + (b[0] - a[0]) * t), bz0], 'Top Street', 7.4, 2, false], 'Top St extended to the box edge');
}
if (isEnd([326.86, -591.27])) {
  for (const k of ['326.86,-591.27', '261.39,-610.16']) { const i = data.roads.findIndex(r => r[2] === 'Baker Street' && K(r[1]) === k); if (i >= 0) data.roads.splice(i, 1); }
  log('#10 Baker St stub east of Top St removed');
}

// ---- #11 signals: snap to the junction they control, drop strays and those outside the box, light through-street crossings
{
  const nodes = new Map(); for (const r of data.roads) for (const p of [r[0], r[1]]) { const k = K(p); if (!nodes.has(k)) nodes.set(k, { p, list: [] }); nodes.get(k).list.push(r); }
  const J = [...nodes.values()].filter(n => n.list.length >= 3 && inBox(n.p));
  const lit = new Map(), before = data.signals.length;
  let snapped = 0, stray = 0, outside = 0;
  for (const s of data.signals) {
    if (!inBox(s)) { outside++; continue; }
    let best = null, d = 25; for (const j of J) { const e = Math.hypot(j.p[0] - s[0], j.p[1] - s[1]); if (e < d) { d = e; best = j; } }
    if (!best) { stray++; continue; }
    if (d > .01) snapped++; lit.set(K(best.p), best.p);
  }
  // Downtown crossings are signalised: light every crossing where two named streets pass straight through,
  // and T junctions where both streets are 10 m+ wide.
  let added = 0;
  for (const j of J) {
    if (lit.has(K(j.p))) continue;
    const by = new Map(); for (const r of j.list) { const e = by.get(r[2]) || { n: 0, w: 99 }; e.n++; e.w = Math.min(e.w, r[3]); by.set(r[2], e); }
    const s = [...by.values()], through = s.filter(e => e.n >= 2);
    if (through.length >= 2 || through.length === 1 && s.length >= 2 && s.every(e => e.w >= 10)) { lit.set(K(j.p), j.p); added++; }
  }
  // night.js dresses one node of a dual-carriageway crossing (the first within 14 m): light the whole cluster.
  for (const j of J) if (!lit.has(K(j.p)) && [...lit.values()].some(p => Math.hypot(p[0] - j.p[0], p[1] - j.p[1]) < 14)) { lit.set(K(j.p), j.p); added++; }
  data.signals = [...lit.values()].map(p => [...p]);
  log('#11 signals', before, '->', data.signals.length, { snapped, stray, outside, added });
}

// ---- buildings
const roads = data.roads.map(road).filter(r => r.w < 20);
const B = data.buildings;
// #5 a street centreline running through a footprint: cut the footprint along the street's kerb + sidewalk line.
for (const r of roads) {
  const n = [-r.dz, r.dx], hw = r.w / 2 + 2.7;
  for (let i = B.length - 1; i >= 0; i--) {
    const [pts, ...rest] = B[i], bb = bbox(pts); let inside = 0;
    if (Math.max(r.a[0], r.b[0]) < bb[0] || Math.min(r.a[0], r.b[0]) > bb[2] || Math.max(r.a[1], r.b[1]) < bb[1] || Math.min(r.a[1], r.b[1]) > bb[3]) continue;
    for (let s = 1; s < r.len; s += 2) if (inPoly(r.a[0] + r.dx * s, r.a[1] + r.dz * s, pts)) inside += 2;
    if (inside < 4) continue;
    const parts = [clipHalf(pts, r.a, n, hw), clipHalf(pts, r.a, [-n[0], -n[1]], hw)].filter(p => p.length > 2 && area(p) > 30);
    B.splice(i, 1, ...parts.map(p => [p, ...rest]));
    log('#5', rest[2] || '#' + i, 'cut along', r.name, inside, 'm:', R2(area(pts)), 'm2 ->', parts.map(p => R2(area(p))).join(' + '));
  }
}
// #17 footprints poking 1+ m into a sidewalk: trim them back to the sidewalk line when the trim is small.
for (let i = 0; i < B.length; i++) {
  const pts = B[i][0], A = area(pts), c = centroid(pts);
  for (const r of roads) {
    const n = [-r.dz, r.dx], side = Math.sign((c[0] - r.a[0]) * n[0] + (c[1] - r.a[1]) * n[1]) || 1, hw = r.w / 2 + 2.7;
    const along = q => (q[0] - r.a[0]) * r.dx + (q[1] - r.a[1]) * r.dz, off = q => side * ((q[0] - r.a[0]) * n[0] + (q[1] - r.a[1]) * n[1]);
    // only where the intruding corner lies alongside this segment, and only up to 2 m deep
    const deep = B[i][0].filter(q => off(q) < hw - 1 && off(q) > hw - 2.05 && along(q) > -1 && along(q) < r.len + 1);
    if (!deep.length || B[i][0].some(q => off(q) <= hw - 2.05 && off(q) > -hw && along(q) > -1 && along(q) < r.len + 1)) continue;
    const cut = clipHalf(B[i][0], r.a, [n[0] * side, n[1] * side], hw);
    if (cut.length < 3 || area(cut) < A * .85) continue;
    log('#17', B[i][3] || '#' + i, 'trimmed off', r.name, R2(A - area(cut)), 'm2'); B[i][0] = cut;
  }
}
// #8 overlapping footprints. A footprint mostly inside another that is at least as tall is hidden: drop it.
// Same-height footprints that overlap or share a wall have coplanar roofs and parapets: lower the smaller one 0.6 m.
const segD = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz); };
const touch = (A, C) => A.some(p => C.some((q, k) => segD(p, q, C[(k + 1) % C.length]) < .3)) || C.some(p => A.some((q, k) => segD(p, q, A[(k + 1) % A.length]) < .3));
for (let pass = 0, changed = true; changed && pass < 6; pass++) {
  changed = false;
  for (let i = B.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) {
    if (i === j || !B[i] || !B[j]) continue;
    const a = bbox(B[i][0]), b = bbox(B[j][0]); if (a[2] < b[0] - .3 || b[2] < a[0] - .3 || a[3] < b[1] - .3 || b[3] < a[1] - .3) continue;
    const Ai = area(B[i][0]), Aj = area(B[j][0]); if (Ai > Aj || Ai === Aj && i < j) continue; // i is the smaller
    const o = overlapArea(B[i][0], B[j][0]);
    if (o > Ai * .7 && B[i][1] <= B[j][1] + .5) { log('#8 dropped', B[i][3] || '#' + i, B[i][1] + 'm', 'inside', B[j][3] || '#' + j, B[j][1] + 'm', R2(o / Ai * 100) + '%'); B.splice(i, 1); changed = true; break; }
    if (Math.abs(B[i][1] - B[j][1]) < .5 && (o > 0 || touch(B[i][0], B[j][0]))) { log('#8 lowered', B[i][3] || '#' + i, B[i][1], '->', R2(B[j][1] - .6), 'beside', B[j][3] || '#' + j); B[i][1] = R2(B[j][1] - .6); changed = true; }
  }
}

fs.writeFileSync(file, head + 'export default ' + JSON.stringify(data) + ';\n');
log('roads', data.roads.length, 'buildings', B.length, 'signals', data.signals.length);
