// Node-only data checks for the Houston map. Usage: node tools/inspect/check.mjs  -> out/data-checks.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const out = path.join(here, 'out'); fs.mkdirSync(out, { recursive: true });
const data = (await import(pathToFileURL(path.join(root, 'js/houston-data.js')))).default;
const { createHouston } = await import(pathToFileURL(path.join(root, 'js/houston.js')));
const track = createHouston();
const R = n => Math.round(n * 10) / 10;
const res = {}; const add = (k, v) => (res[k] ||= []).push(v);

// geometry helpers
const bbox = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of p) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return [a, b, c, d]; };
const centroid = p => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const segDist = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; let t = l2 ? ((px - a[0]) * dx + (pz - a[1]) * dz) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz); };
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const segX = (a, b, c, d) => { const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d); return d1 * d2 < 0 && d3 * d4 < 0; };
// min distance polygon boundary/interior to segment (0 if intersect)
function polySegDist(poly, a, b) {
  if (inPoly(a[0], a[1], poly) || inPoly(b[0], b[1], poly)) return 0;
  let m = 1e9;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    if (segX(p, q, a, b)) return 0;
    m = Math.min(m, segDist(p[0], p[1], a, b), segDist(a[0], a[1], p, q), segDist(b[0], b[1], p, q));
  }
  return m;
}
function polyOverlap(A, B) { // strict-crossing overlap test + containment; returns bool
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++)
    if (segX(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) return true;
  const ca = centroid(A), cb = centroid(B);
  return inPoly(ca[0], ca[1], B) || inPoly(cb[0], cb[1], A);
}
const bname = (b, i) => `#${i}${b[3] ? ' ' + b[3] : ''} (${b[2]})`;
const [bx0, bz0, bx1, bz1] = data.box;
const inBox = (x, z) => x >= bx0 && x <= bx1 && z >= bz0 && z <= bz1;

// ---- roads
const roads = track.roads;
roads.forEach(r => {
  if (!r.name) add('roads_no_name', { i: r.i, at: r.a.map(R), w: r.w });
  if (r.len < 1) add('roads_zero_len', { i: r.i, name: r.name, at: r.a.map(R), len: R(r.len) });
  else if (r.len < 4) add('roads_very_short', { i: r.i, name: r.name, at: r.a.map(R), len: R(r.len) });
  if (!inBox(...r.a) || !inBox(...r.b)) add('roads_outside_box', { i: r.i, name: r.name, a: r.a.map(R), b: r.b.map(R) });
  if (!(r.w > 0) || r.w > 30) add('roads_odd_width', { i: r.i, name: r.name, w: r.w, at: r.a.map(R) });
  if (r.lanes * 2.5 > r.w + 4 || r.lanes * 6 < r.w) add('roads_lane_width_mismatch', { i: r.i, name: r.name, w: r.w, lanes: r.lanes, at: r.a.map(R) });
});
// duplicate / overlapping collinear roads
const seen = new Map();
roads.forEach(r => { const k = [r.a.join(), r.b.join()].sort().join('|'); if (seen.has(k)) add('roads_duplicate', { i: r.i, dup: seen.get(k), name: r.name, at: r.a.map(R) }); else seen.set(k, r.i); });
// crossing roads that are not connected at a shared node (T/X without junction)
for (let i = 0; i < roads.length; i++) for (let j = i + 1; j < roads.length; j++) {
  const p = roads[i], q = roads[j];
  if (p.name === q.name && (p.a.join() === q.a.join() || p.a.join() === q.b.join() || p.b.join() === q.a.join() || p.b.join() === q.b.join())) continue;
  if (Math.max(p.a[0], p.b[0]) < Math.min(q.a[0], q.b[0]) || Math.max(q.a[0], q.b[0]) < Math.min(p.a[0], p.b[0]) || Math.max(p.a[1], p.b[1]) < Math.min(q.a[1], q.b[1]) || Math.max(q.a[1], q.b[1]) < Math.min(p.a[1], p.b[1])) continue;
  if (segX(p.a, p.b, q.a, q.b)) add('roads_cross_no_junction', { a: p.i, b: q.i, names: [p.name, q.name], at: R((p.a[0] + q.a[0]) / 2) + ',' + R((p.a[1] + q.a[1]) / 2) });
}
// T-junction where an endpoint lies on the side of another road (no shared node)
for (const q of roads) for (const e of [q.a, q.b]) for (const p of roads) {
  if (p === q || p.a.join() === e.join() || p.b.join() === e.join()) continue;
  const d = segDist(e[0], e[1], p.a, p.b);
  if (d < 1.5 && d > 0.001) add('roads_endpoint_on_road_no_node', { road: q.i, name: q.name, on: p.name, at: e.map(R), d: R(d) });
}
// connectivity
const adj = new Map(); const K = p => p.join();
roads.forEach(r => { for (const [u, v] of [[K(r.a), K(r.b)], [K(r.b), K(r.a)]]) { if (!adj.has(u)) adj.set(u, []); adj.get(u).push(v); } });
const comp = new Map(); const comps = [];
for (const k of adj.keys()) if (!comp.has(k)) { const st = [k], list = []; comp.set(k, comps.length); while (st.length) { const u = st.pop(); list.push(u); for (const v of adj.get(u)) if (!comp.has(v)) { comp.set(v, comps.length); st.push(v); } } comps.push(list); }
comps.sort((a, b) => b.length - a.length);
const startNear = track.nearest(track.start.pos.x, track.start.pos.z).r;
const startComp = comp.get(K(startNear.a));
res.components_total = comps.length; res.component_sizes = comps.map(c => c.length);
comps.forEach((c, ci) => { if (comp.get(c[0]) === startComp) return; const xs = c.map(k => k.split(',').map(Number)); const cs = centroid(xs); add('roads_disconnected_from_start', { nodes: c.length, near: cs.map(R) }); });
// dead ends with barrier: track.ends are all degree-1 nodes and night.js builds a barrier for each
res.dead_end_count = track.ends.length;
track.ends.forEach(e => { const nearJ = roads.some(r => r !== e.r && segDist(e.p[0], e.p[1], r.a, r.b) < 3); if (nearJ) add('dead_end_touching_other_road', { at: e.p.map(R), name: e.r.name }); if (!inBox(...e.p)) return; const edge = Math.min(e.p[0] - bx0, bx1 - e.p[0], e.p[1] - bz0, bz1 - e.p[1]); if (edge > 8) add('dead_end_inside_map_interior', { at: e.p.map(R), name: e.r.name, w: e.r.w, len: R(e.r.len) }); });
// short stub dead ends (road < 30m ending at deadend)
track.ends.forEach(e => { if (e.r.len < 20) add('dead_end_tiny_stub', { at: e.p.map(R), name: e.r.name, len: R(e.r.len) }); });
// containment: is a corridor wide enough that a barrier at an end sits within contain() bounds? check boundary gaps
// map boundary: roads that touch map edge but have a barrier (ends) there are fine; roads leaving box w/o barrier = outside box
res.crossings = track.crossings.length;

// ---- buildings
const B = data.buildings;
const bb = B.map(b => bbox(b[0]));
B.forEach((b, i) => {
  const [pts, h, kind, name] = b;
  if (!Array.isArray(pts) || pts.length < 3) return add('bld_degenerate', { i, name, pts: pts?.length });
  if (h == null || !Number.isFinite(h) || h <= 0) add('bld_height_missing_or_zero', { i, name, h });
  else if (h < 3) add('bld_height_tiny', { i, name, h, at: centroid(pts).map(R) });
  else if (h > 200) add('bld_height_extreme', { i, name, h, at: centroid(pts).map(R) });
  const A = Math.abs(area(pts));
  if (A < 15) add('bld_tiny_footprint', { i, name, area: R(A), at: centroid(pts).map(R) });
  if (A > 25000) add('bld_huge_footprint', { i, name, area: R(A), at: centroid(pts).map(R) });
  if (pts.some(([x, z]) => !inBox(x, z))) add('bld_outside_box', { i, name, at: centroid(pts).map(R) });
  if (!name && h > 60) add('bld_tall_unnamed', { i, h, at: centroid(pts).map(R) });
  // self-intersection
  for (let s = 0; s < pts.length; s++) for (let t = s + 2; t < pts.length; t++) { if (s === 0 && t === pts.length - 1) continue; if (segX(pts[s], pts[(s + 1) % pts.length], pts[t], pts[(t + 1) % pts.length])) { add('bld_self_intersect', { i, name, at: centroid(pts).map(R) }); s = 1e9; break; } }
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) add('bld_closed_ring_duplicate_point', { i, name }); // night.js then makes zero-length wall
});
// duplicates / overlaps
const sig = B.map(b => bbox(b[0]).map(R).join());
const dupSeen = new Map();
B.forEach((b, i) => { const k = sig[i] + '|' + b[0].length; if (dupSeen.has(k)) add('bld_duplicate', { i, dup: dupSeen.get(k), name: b[3], at: centroid(b[0]).map(R) }); else dupSeen.set(k, i); });
for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
  const a = bb[i], c = bb[j]; if (a[2] < c[0] || c[2] < a[0] || a[3] < c[1] || c[3] < a[1]) continue;
  if (sig[i] === sig[j]) continue;
  if (polyOverlap(B[i][0], B[j][0])) {
    const hi = B[i][1], hj = B[j][1], ci = centroid(B[i][0]);
    // sampled shared area (0.5 m grid): footprints that only share a wall score ~0
    const x0 = Math.max(a[0], c[0]), z0 = Math.max(a[1], c[1]), x1 = Math.min(a[2], c[2]), z1 = Math.min(a[3], c[3]); let n = 0;
    for (let x = x0 + .25; x < x1; x += .5) for (let z = z0 + .25; z < z1; z += .5) if (inPoly(x, z, B[i][0]) && inPoly(x, z, B[j][0])) n++;
    add('bld_overlap', { a: bname(B[i], i), b: bname(B[j], j), at: ci.map(R), heights: [hi, hj], areaA: R(Math.abs(area(B[i][0]))), areaB: R(Math.abs(area(B[j][0]))), overlapM2: n / 4 });
  }
}
// same-height overlapping buildings => coplanar roofs (z-fight)
res.bld_overlap?.forEach(o => { });
// parks / lots / water polygon overlaps (fills sit 6-30 mm apart in y => z-fight at distance)
{
  const sets = { park: [data.parks, -.105], lot: [data.lots, -.12], water: [data.water, -.09] };
  const names = Object.keys(sets);
  for (let s1 = 0; s1 < 3; s1++) for (let s2 = s1; s2 < 3; s2++) {
    const A = sets[names[s1]][0], Bp = sets[names[s2]][0];
    for (let i = 0; i < A.length; i++) for (let j = (s1 === s2 ? i + 1 : 0); j < Bp.length; j++) {
      const ba = bbox(A[i]), bb2 = bbox(Bp[j]); if (ba[2] < bb2[0] || bb2[2] < ba[0] || ba[3] < bb2[1] || bb2[3] < ba[1]) continue;
      if (polyOverlap(A[i], Bp[j])) add('ground_fill_overlap_' + names[s1] + '_' + names[s2], { i, j, at: centroid(A[i]).map(R), dy: R(Math.abs(sets[names[s1]][1] - sets[names[s2]][1]) * 1000) + ' mm' });
    }
  }
}
// buildings vs road corridors
const sw = 2.7; // night.js draws sidewalk to w/2+2.7
B.forEach((b, i) => {
  const pts = b[0]; if (pts.length < 3) return; const c = bb[i];
  let worst = null, sidewalk = null;
  for (const r of roads) {
    const m = r.w / 2 + sw + 1; if (r.a[0] < c[0] - m && r.b[0] < c[0] - m || r.a[0] > c[2] + m && r.b[0] > c[2] + m || r.a[1] < c[1] - m && r.b[1] < c[1] - m || r.a[1] > c[3] + m && r.b[1] > c[3] + m) continue;
    const d = polySegDist(pts, r.a, r.b);
    const depth = r.w / 2 - d;
    if (depth > 0.3 && (!worst || depth > worst.depth)) worst = { depth: R(depth), road: r.name, ri: r.i, w: r.w, d: R(d) };
    if (d < r.w / 2 + sw && depth <= 0.3 && (!sidewalk || d < sidewalk.d)) sidewalk = { road: r.name, ri: r.i, d: R(d), sidewalkDepth: R(r.w / 2 + sw - d) };
  }
  const at = centroid(pts).map(R);
  if (worst) add(worst.depth > 3 ? 'bld_on_road_severe' : 'bld_on_road', { bld: bname(b, i), at, h: b[1], ...worst });
  else if (sidewalk && sidewalk.sidewalkDepth > 1) add('bld_on_sidewalk', { bld: bname(b, i), at, h: b[1], ...sidewalk });
});
// buildings vs parks/water
B.forEach((b, i) => { const c = centroid(b[0]); for (const w of data.water) if (inPoly(c[0], c[1], w)) add('bld_in_water', { bld: bname(b, i), at: c.map(R) }); });
// road centre inside building (road mid or ends)
roads.forEach(r => { const m = [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2]; B.forEach((b, i) => { if (inPoly(m[0], m[1], b[0]) && r.w < 20) add('road_midpoint_inside_building', { road: r.name, ri: r.i, bld: bname(b, i), at: m.map(R) }); }); });
// road centerline sampled every 2 m inside a building (catches roads that cross a block diagonally)
{
  const hit = new Map();
  for (const r of roads) for (let s = 1; s < r.len; s += 2) { const x = r.a[0] + r.dx * s, z = r.a[1] + r.dz * s; for (let i = 0; i < B.length; i++) { const c = bb[i]; if (x < c[0] || x > c[2] || z < c[1] || z > c[3]) continue; if (inPoly(x, z, B[i][0])) { const k = r.i + '|' + i; const e = hit.get(k) || { road: r.name, ri: r.i, bld: bname(B[i], i), h: B[i][1], meters: 0, at: [R(x), R(z)] }; e.meters += 2; hit.set(k, e); } } }
  for (const e of hit.values()) if (e.meters >= 4) add('road_centerline_inside_building', e);
}
// roads in water
roads.forEach(r => { const m = [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2]; for (const w of data.water) if (inPoly(m[0], m[1], w)) add('road_in_water', { road: r.name, ri: r.i, at: m.map(R) }); });
res.bld_overlap_same_height = (res.bld_overlap || []).filter(o => o.heights[0] === o.heights[1]);
res.bld_overlap_real = (res.bld_overlap || []).filter(o => o.overlapM2 >= 5); // more than a shared-wall sliver
res.bld_overlap_deep = (res.bld_overlap || []).filter(o => Math.min(o.areaA, o.areaB) > 100);
// ---- signals
data.signals.forEach(([x, z], i) => {
  const d = Math.min(...track.crossings.map(c => Math.hypot(c.p[0] - x, c.p[1] - z)));
  if (d > 10) add('signal_not_near_junction', { i, at: [x, z], nearestJunction: R(d) });
  if (!inBox(x, z)) add('signal_outside_box', { i, at: [x, z] });
});
let lit = 0, unlit = 0; track.crossings.forEach(c => c.light ? lit++ : unlit++);
res.junction_stats = { crossings: track.crossings.length, lit, unlit, signals: data.signals.length };
// duplicated signals
const ss = new Set(); data.signals.forEach(([x, z], i) => { const k = Math.round(x / 3) + ',' + Math.round(z / 3); if (ss.has(k)) add('signal_duplicate_cluster', { i, at: [x, z] }); ss.add(k); });
// trees on road
data.trees.forEach(([x, z], i) => { const n = track.nearest(x, z, true); if (n.edge < 1.25) add('tree_on_road', { i, at: [x, z], edge: R(n.edge) }); if (!inBox(x, z)) add('tree_outside_box', { i, at: [x, z] }); });
// lots/parks overlapped by buildings is normal; lots overlapping water
// ---- landmarks (hand-placed, from houston-landmarks.js; local frame angle .601)
{
  const ang = .601, ux = Math.cos(ang), uz = Math.sin(ang);
  const local = (x, z) => (u, v) => [x + ux * u + uz * v, z + uz * u - ux * v];
  const L = [];
  const P = local(12.28, 128.61), Bq = local(42.57, 415.06), Dq = local(-191, 421);
  // Daikin Park roof / marquee / Union Station frontage
  L.push(['Daikin roof SW', P(27, 31)], ['Daikin roof NE', P(257, 31 + 3 * 73)], ['Daikin roof SE', P(257, 31)], ['Daikin roof NW', P(27, 31 + 219)], ['Daikin marquee', P(14, 33)], ['Daikin gate lamps', P(45, 14.8)], ['Union Station face', P(14, 50)]);
  L.push(['GRB west end', Bq(-1, 0)], ['GRB east end', Bq(-1, -16 * 29.1)], ['GRB far stacks', Bq(11, -9)]);
  L.push(['Shell Energy stadium C', local(502, 656)(0, 0)], ['Discovery Green gate', [-214.2, 432.5]], ['Chase Tower crown', local(-626, -265)(0, 0)]);
  // Daikin roof pts against roads: roof spans quads over u 27..257, v 31..250
  const roof = []; for (const u of [27, 142, 257]) for (const v of [31, 140, 250]) roof.push(P(u, v));
  roof.forEach(p => { const n = track.nearest(p[0], p[1], true); if (n.edge < 0) add('landmark_roof_over_road', { landmark: 'Daikin roof', at: p.map(R), road: n.r.name, intoRoad: R(-n.edge) }); });
  L.forEach(([name, p]) => {
    const n = track.nearest(p[0], p[1], true);
    let bi = B.findIndex(b => inPoly(p[0], p[1], b[0]));
    res.landmark_points ||= []; res.landmark_points.push({ name, at: p.map(R), roadEdge: R(n.edge), road: n.r.name, insideBuilding: bi >= 0 ? bname(B[bi], bi) : null });
    if (!inBox(p[0], p[1])) add('landmark_outside_box', { name, at: p.map(R) });
    if (n.edge < 0) add('landmark_on_road', { name, at: p.map(R), road: n.r.name, into: R(-n.edge) });
  });
  // Daikin: landmark footprint corners vs roads, polygon rectangle
  const rect = [P(27, 31), P(257, 31), P(257, 250), P(27, 250)];
  res.daikin_rect = rect.map(p => p.map(R));
  for (const r of roads) { const d = polySegDist(rect, r.a, r.b); if (d < r.w / 2) add('landmark_daikin_footprint_vs_road', { road: r.name, ri: r.i, depth: R(r.w / 2 - d) }); }
  const gr = []; for (const u of [-1, 11]) for (const v of [0, -16 * 29.1]) gr.push(Bq(u, v));
  for (const r of roads) { const d = polySegDist([Bq(-1, 0), Bq(-1, -16 * 29.1), Bq(11, -16 * 29.1), Bq(11, 0)], r.a, r.b); if (d < r.w / 2) add('landmark_grb_footprint_vs_road', { road: r.name, ri: r.i, depth: R(r.w / 2 - d) }); }
  // overlap of landmark footprint with data.buildings (expected: they replace specific styled buildings)
  const named = B.map((b, i) => [b, i]).filter(([b]) => /Daikin|Minute Maid|Union Station|George R|Shell Energy|Discovery|Chase/.test(b[3] || ''));
  res.landmark_building_matches = named.map(([b, i]) => ({ b: bname(b, i), h: b[1], c: centroid(b[0]).map(R) }));
  for (const [b, i] of B.map((b, i) => [b, i])) if (polyOverlap(rect, b[0]) && !/Union Station|Daikin/.test(b[3] || '')) add('landmark_daikin_overlaps_building', { bld: bname(b, i), at: centroid(b[0]).map(R) });
}
// expected real-world features present?
const names = new Set(roads.map(r => r.name));
res.expected_streets = Object.fromEntries(['Texas Avenue', 'Crawford Street', 'Capitol Street', 'Main Street', 'Fannin Street', 'Austin Street', 'La Branch Street', 'Bagby Street', 'Smith Street', 'Louisiana Street', 'McKinney Street', 'Walker Street', 'Preston Street', 'Congress Street', 'Commerce Street', 'Chartres Street', 'Chenevert Street', 'Jackson Street', 'Runnels Street', 'Dowling Street', 'Gray Street', 'Rusk Street', 'Lamar Street', 'Clay Street', 'Polk Street', 'Hamilton Street', 'San Jacinto Street', 'Milam Street', 'Travis Street', 'St Emanuel Street', 'Emancipation Avenue', 'Andrews Street', 'Brazos Street', 'Caroline Street', 'Franklin Street', 'Prairie Street', 'Pease Street', 'Leeland Street', 'Webster Street', 'Bell Street'].map(n => [n, [...names].some(x => x.toLowerCase().startsWith(n.toLowerCase().split(' ')[0] + ' ')) ? roads.filter(r => r.name?.toLowerCase().startsWith(n.toLowerCase().split(' ')[0] + ' ')).length : 0]));
res.street_names = [...names].sort();
res.sidewalk_note = 'night.js draws road strip w+5.4 (2.7 m sidewalk each side)';
// ---- freeway checks
data.freeways.forEach(([pts, w, y], i) => { if (y > 12 || y < 0) add('freeway_odd_height', { i, y }); if (pts.length < 2) add('freeway_degenerate', { i }); });
res.freeway_heights = [...new Set(data.freeways.map(f => f[2]))];
// ---- summary
res.counts = {}; for (const [k, v] of Object.entries(res)) if (Array.isArray(v) && !['component_sizes', 'landmark_points', 'street_names', 'landmark_building_matches', 'daikin_rect', 'bld_overlap_same_height', 'bld_overlap_deep'].includes(k)) res.counts[k] = v.length;
res.totals = { roads: roads.length, buildings: B.length, signals: data.signals.length, trees: data.trees.length, parks: data.parks.length, lots: data.lots.length, water: data.water.length, rail: data.rail.length, freeways: data.freeways.length, box: data.box };
fs.writeFileSync(path.join(out, 'data-checks.json'), JSON.stringify(res, null, 1));
console.log(JSON.stringify(res.counts, null, 1)); console.log('components', res.components_total, res.component_sizes.slice(0, 6).join(','), 'junction_stats', JSON.stringify(res.junction_stats));
