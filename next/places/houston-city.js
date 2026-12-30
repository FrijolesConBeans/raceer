// Downtown Houston without the look: streets, solid buildings, water, and the 5 races Gus drew. Plain JS, metres, x east, z south, flat.
// Map data © OpenStreetMap contributors, ODbL 1.0 (keep the credit on screen).
import source from '../../data/houston-data.js';
import { RACES, STREET_RACES } from '../../data/houston-races.js';
import { buildings, solids, driveway } from './commerce-layout.js';
import { corners, hitCircle, push, touch } from '../drive/contact.js';
const STEP = 2, KEY = 65536, UP = { x: 0, y: 1, z: 0 }, name = p => p.join();
const put = (map, k, v) => (map.get(k) || map.set(k, []).get(k)).push(v), cell = (x, z, size) => Math.floor(x / size) * KEY + Math.floor(z / size);
function inside(p, x, z) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const P = p[i], Q = p[j], a = P[0], b = P[1], e = Q[0], f = Q[1]; if ((b > z) !== (f > z) && x < (e - a) * (z - b) / (f - b) + a) c = !c; } return c; }
function closest(p, x, z) { // nearest point on the outline, and how far
  let best = Infinity, X = 0, Z = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, az] = p[j], dx = p[i][0] - ax, dz = p[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), u = ax + dx * t, v = az + dz * t, d = (x - u) ** 2 + (z - v) ** 2; if (d < best) { best = d; X = u; Z = v; } }
  return [X, Z, Math.sqrt(best)];
}

export function createCity(more = null, races = RACES) { // more: extra streets and buildings, as east-end-city.js adds
  const data = { ...source, ...more, buildings: buildings({ buildings: more?.buildings || source.buildings }) }, junctions = new Map(), streets = new Map(), [x0, z0, x1, z1] = data.box;
  const roads = data.roads.map(([a, b, title, w, lanes, one], i) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), r = { a, b, name: title, w, lanes, one, i, len, dx: (b[0] - a[0]) / len, dz: (b[1] - a[1]) / len };
    for (const p of [a, b]) { const k = name(p); if (!junctions.has(k)) junctions.set(k, { p, list: [] }); junctions.get(k).list.push(r); }
    for (let x = Math.min(a[0], b[0]) - 24; x <= Math.max(a[0], b[0]) + 64; x += 40) for (let z = Math.min(a[1], b[1]) - 24; z <= Math.max(a[1], b[1]) + 64; z += 40) put(streets, cell(x, z, 40), r); return r;
  });
  const all = [...junctions.values()], crossings = all.filter(j => j.list.length > 2).map(j => ({ ...j, light: data.signals.some(([x, z]) => Math.hypot(x - j.p[0], z - j.p[1]) < 10) }));
  const ends = all.filter(j => j.list.length === 1).map(({ p, list: [r] }) => { const s = p === r.a ? -1 : 1; return { p, dx: s * r.dx, dz: s * r.dz, r }; });
  function nearest(x, z) { // the street whose edge is closest. edge < 0 = on the road
    let best = Infinity, r, sx, sz, dist; for (const t of streets.get(cell(x, z, 40)) || roads) { const u = Math.min(t.len, Math.max(0, (x - t.a[0]) * t.dx + (z - t.a[1]) * t.dz)), X = t.a[0] + t.dx * u, Z = t.a[1] + t.dz * u, d = Math.hypot(x - X, z - Z); if (d - t.w / 2 < best) { best = d - t.w / 2; r = t; sx = X; sz = Z; dist = d; } }
    return { i: r.i, r, sx, sz, dist, edge: best, s: 0 };
  }

  // ---- solid things: buildings, the shop's walls, water away from the bridges, and whatever the look registers (trees, poles)
  const shapes = new Map(), props = [], posts = new Map(); let counted = 0;
  for (const s of [...data.buildings.map(b => ({ pts: b[0] })), ...solids.map(pts => ({ pts })), ...data.water.map(pts => ({ pts, water: true }))]) {
    const xs = s.pts.map(p => p[0]), zs = s.pts.map(p => p[1]); Object.assign(s, { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }); if (s.x1 - s.x0 > 3000) continue; // the sheet of water in the far scenery is not a wall
    for (let x = Math.floor((s.x0 - 3) / 24); x <= Math.floor((s.x1 + 3) / 24); x++) for (let z = Math.floor((s.z0 - 3) / 24); z <= Math.floor((s.z1 + 3) / 24); z++) put(shapes, x * KEY + z, s);
  }
  function contain(car) {
    const p = car.pos; let hit = 0; const bump = v => { if (v > hit) hit = v; };
    for (const s of shapes.get(cell(p.x, p.z, 24)) || []) {
      if (p.x < s.x0 - 3 || p.x > s.x1 + 3 || p.z < s.z0 - 3 || p.z > s.z1 + 3) continue;
      if (s.water) { if (!inside(s.pts, p.x, p.z)) continue; const n = nearest(p.x, p.z); if (n.edge > .6) bump(push(car, p.x, p.z, (n.sx - p.x) / n.dist, (n.sz - p.z) / n.dist, n.edge < 6 ? n.edge - .6 : 0)); if (n.edge > 6) return home(car); continue; } // bridges cross the water
      if (inside(s.pts, p.x, p.z)) return home(car); // right inside a building: never from normal driving
      const t = touch(); for (const [x, z] of corners(car)) if (inside(s.pts, x, z)) { const [X, Z, d] = closest(s.pts, x, z); if (d > 1e-6) t.add(x, z, d, (X - x) / d, (Z - z) / d); } bump(t.push(car));
      for (const [x, z] of s.pts) if ((x - p.x) ** 2 + (z - p.z) ** 2 < 12) bump(hitCircle(car, x, z, .06)); // a sharp corner of a building into the side of the car
    }
    if (props.length !== counted) { posts.clear(); counted = props.length; for (const o of props) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) put(posts, cell(o[0] + a * 12, o[1] + b * 12, 12), o); }
    for (const o of posts.get(cell(p.x, p.z, 12)) || []) bump(hitCircle(car, o[0], o[1], o[2]));
    if (p.x < x0 + 3) bump(push(car, p.x, p.z, 1, 0, x0 + 3 - p.x)); if (p.x > x1 - 3) bump(push(car, p.x, p.z, -1, 0, p.x - x1 + 3)); if (p.z < z0 + 3) bump(push(car, p.x, p.z, 0, 1, z0 + 3 - p.z)); if (p.z > z1 - 3) bump(push(car, p.x, p.z, 0, -1, p.z - z1 + 3));
    return hit;
  }
  const wallAt = (x, z) => (shapes.get(cell(x, z, 24)) || []).some(s => !s.water && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && inside(s.pts, x, z)); // for the camera
  function home(car) { const n = nearest(car.pos.x, car.pos.z); car.pos.x = n.sx; car.pos.z = n.sz; car.vel.x = car.vel.z = 0; return 0; }
  const start = { pos: { x: -24.3, y: .63, z: 105.63 }, heading: Math.atan2(.825, .565) };
  function recovery(car) { // the nearest street, facing the way the car was going, and not off the end of a cut street
    const p = car.pos, q = car.quat; if (!Number.isFinite(p.x + p.z + q.y + q.w)) return { ...start.pos, y: 0, dirX: Math.sin(start.heading), dirZ: Math.cos(start.heading) };
    const { r, sx, sz } = nearest(p.x, p.z), end = ends.find(e => e.r === r && Math.hypot(sx - e.p[0], sz - e.p[1]) < 13); if (end) return { x: end.p[0] - end.dx * Math.min(10, r.len), y: 0, z: end.p[1] - end.dz * Math.min(10, r.len), dirX: -end.dx, dirZ: -end.dz };
    const way = 2 * (q.x * q.z + q.w * q.y) * r.dx + (1 - 2 * (q.x * q.x + q.y * q.y)) * r.dz < 0 ? -1 : 1; return { x: sx, y: 0, z: sz, dirX: r.dx * way, dirZ: r.dz * way };
  }
  const city = { id: 'houston', name: 'Downtown Houston', feel: 'street', roam: true, wet: true, data, start, roads, ends, crossings, junctions, nearest, contain, wallAt, recovery, props, heightAt: () => 0, normalAt: () => UP,
    centerline: roads.map(r => ({ x: r.a[0], y: 0, z: r.a[1], dirX: r.dx, dirZ: r.dz, s: 0 })), surfaceAt: (x, z) => nearest(x, z).edge < .2 || driveway(x, z) ? 'tarmac' : 'verge',
    route: id => made[id] ||= createRoute(city, id) }, made = {};
  city.routes = Object.entries(races).map(([id, r]) => ({ id, name: r.name, laps: r.open ? false : r.laps })); return city;
}

// Shortest way over the streets between the corners Gus drew. Returns the points, each with the street that leads to it.
export function plan(city, { via, open }) {
  const all = [...city.junctions.values()], from = ([a, b, [x, z]]) => all.filter(j => [a, b].every(s => j.list.some(r => r.name === s))).sort((p, q) => Math.hypot(p.p[0] - x, p.p[1] - z) - Math.hypot(q.p[0] - x, q.p[1] - z))[0];
  const stops = via.map(v => { const j = from(v); if (!j) throw new Error('No corner ' + v[0] + ' x ' + v[1]); return j; }), out = [{ p: stops[0].p }]; if (!open) stops.push(stops[0]);
  for (let k = 1; k < stops.length; k++) {
    const goal = name(stops[k].p), dist = new Map([[name(stops[k - 1].p), 0]]), came = new Map(), todo = [[0, name(stops[k - 1].p)]];
    while (todo.length) { todo.sort((a, b) => a[0] - b[0]); const [d, at] = todo.shift(); if (at === goal) break; if (d > dist.get(at)) continue; for (const r of city.junctions.get(at).list) { const to = name(r.a) === at ? r.b : r.a, n = name(to); if (d + r.len < (dist.get(n) ?? Infinity)) { dist.set(n, d + r.len); came.set(n, { at, r }); todo.push([d + r.len, n]); } } }
    const leg = []; for (let at = goal; came.has(at); at = came.get(at).at) leg.unshift({ p: city.junctions.get(at).p, r: came.get(at).r }); if (!leg.length) throw new Error('No street to ' + via[k % via.length][0]); out.push(...leg);
  }
  return out;
}

// One race as a Place: the same streets and walls, with a route through them.
export function createRoute(city, id, R = STREET_RACES[id]) {
  const open = R.open, path = plan(city, R), raw = []; let left = 0;
  for (let i = 1; i < path.length; i++) { const [ax, az] = path[i - 1].p, { p: [bx, bz], r } = path[i], len = Math.hypot(bx - ax, bz - az); let d = left; for (; d < len; d += STEP) raw.push({ x: ax + (bx - ax) * d / len, z: az + (bz - az) * d / len, halfWidth: r.w / 2, street: r.name, y: city.roadHeight?.(r, ax + (bx - ax) * d / len, az + (bz - az) * d / len) || 0 }); left = d - len; }
  if (!open) { const near = p => Math.hypot(p.x - R.start[0], p.z - R.start[1]), k = raw.reduce((b, p, i) => near(p) < near(raw[b]) ? i : b, 0); raw.push(...raw.splice(0, k)); } // the start line is where Gus drew it
  const N = raw.length; let s = 0; raw.forEach((p, i) => { const a = raw[open ? Math.max(0, i - 1) : (i + N - 1) % N], b = raw[open ? Math.min(N - 1, i + 1) : (i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; Object.assign(p, { s, surface: 'tarmac', dirX: (b.x - a.x) / l, dirZ: (b.z - a.z) / l }); if (i < N - 1) s += Math.hypot(raw[i + 1].x - p.x, raw[i + 1].z - p.z); });
  if (!open) raw.push({ ...raw[0], s: s + Math.hypot(raw[0].x - raw[N - 1].x, raw[0].z - raw[N - 1].z) });
  const P = raw, M = P.length - 1, L = P[M].s, finishS = open ? L - 20 : L, grid = new Map(), segs = [...Array(M).keys()]; for (const i of segs) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) put(grid, cell(P[i].x + a * 24, P[i].z + b * 24, 24), i);
  function nearest(x, z) { let best = Infinity, i = 0, t = 0; for (const j of grid.get(cell(x, z, 24)) || segs) { const a = P[j], b = P[j + 1], dx = b.x - a.x, dz = b.z - a.z, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))), d = (x - a.x - dx * u) ** 2 + (z - a.z - dz * u) ** 2; if (d < best) { best = d; i = j; t = u; } }
    const a = P[i], b = P[i + 1], sx = a.x + (b.x - a.x) * t, sz = a.z + (b.z - a.z) * t; return { i, t, s: a.s + (b.s - a.s) * t, dist: Math.sqrt(best), lateral: (x - sx) * a.dirZ - (z - sz) * a.dirX, sx, sz, y: a.y, halfWidth: a.halfWidth }; }
  const advance = (before, n) => { const s = open ? n.s : n.s + Math.round((before - n.s) / L) * L; return Math.abs(s - before) < 40 ? s : before; }, wall = n => n.halfWidth + 2.6; // how far the race's own road reaches. Nothing stands there: Gus had the barriers taken out (Dec 24, 2026), so the whole city is open during a race, and timing.js only counts the route
  const onRoad = (x, z, room) => city.nearest(x, z).edge < -room; // junctions are wider than one street: the racing line may use all of it
  const at = s => P[Math.max(0, Math.min(M, Math.round((open ? s : (s % L + L) % L) / STEP)))], first = at(open ? 10 : -10), route = { ...city.routes.find(r => r.id === id) || { id, name: R.name, laps: open ? false : R.laps }, length: L };
  return { ...city, name: R.name, roam: false, centerline: P, finishS, halfWidth: 7, nearest, advance, wall, onRoad, routes: [route], recovery: car => at(car.s ?? nearest(car.pos.x, car.pos.z).s), progressAt: (x, z) => nearest(x, z).s,
    start: { pos: { x: first.x, y: first.y + .63, z: first.z }, heading: Math.atan2(first.dirX, first.dirZ) }, checkpoints: [1 / 3, 2 / 3, 1].map(f => ({ ...at(f < 1 ? L * f : open ? finishS : 0), s: finishS * f, finish: f === 1 })) };
}
