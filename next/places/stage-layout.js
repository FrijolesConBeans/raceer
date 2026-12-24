// Point-to-point rally roads: what Momiji Pass and the Desert share. Plain JS. Metres, +X left of +Z, distance s along the road.
import { hitCircle, hitWall } from '../drive/contact.js';
const STEP = 2, TILE = 32, NEAR = 40, CELL = 24, KEY = 8192;
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const random = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

// route: [x, z] points the road runs through. height(s), surface(s): the road. ground(x, z, dist): land away from it.
// blend: [from, to] metres from the middle where road turns into land. kerb: drop at the road's edge. limit: how far the car may stray.
export function createStage({ route, halfWidth, height, surface, off, ground, blend, kerb = 0, limit, scenery }) {
  const P = [route[0], ...route, route.at(-1)], raw = [], spline = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
  for (let i = 1; i < P.length - 2; i++) for (let k = 0; k < 40; k++) raw.push([0, 1].map(j => spline(P[i - 1][j], P[i][j], P[i + 1][j], P[i + 2][j], k / 40)));
  raw.push(route.at(-1));
  const centerline = [{ x: raw[0][0], z: raw[0][1], s: 0 }]; let carry = 0;
  for (let i = 1; i < raw.length; i++) { const [ax, az] = raw[i - 1], [bx, bz] = raw[i], L = Math.hypot(bx - ax, bz - az); let d = STEP - carry; for (; d <= L; d += STEP) centerline.push({ x: ax + (bx - ax) * d / L, z: az + (bz - az) * d / L, s: centerline.length * STEP }); carry = L - d + STEP; }
  const N = centerline.length - 1;
  centerline.forEach((p, i) => { const a = centerline[Math.max(0, i - 1)], b = centerline[Math.min(N, i + 1)], d = Math.hypot(b.x - a.x, b.z - a.z); Object.assign(p, { y: height(p.s), dirX: (b.x - a.x) / d, dirZ: (b.z - a.z) / d, halfWidth, surface: surface(p.s) }); });
  const length = centerline[N].s, finishS = length - 20, all = [...Array(N).keys()], cellOf = (x, z) => Math.floor(x / CELL) * KEY + Math.floor(z / CELL);
  const bucket = (map, k, v) => (map.get(k) || map.set(k, []).get(k)).push(v), around = (map, p, v) => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) bucket(map, cellOf(p.x + a * CELL, p.z + b * CELL), v); };
  const roads = new Map(), solid = new Map(), walls = new Map(); for (const i of all) around(roads, centerline[i], i);

  function nearest(x, z) {
    let best = Infinity, i = 0, t = 0;
    for (const j of roads.get(cellOf(x, z)) || all) { const a = centerline[j], b = centerline[j + 1], dx = b.x - a.x, dz = b.z - a.z, u = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))), d = (x - a.x - u * dx) ** 2 + (z - a.z - u * dz) ** 2; if (d < best) { best = d; i = j; t = u; } }
    const a = centerline[i], b = centerline[i + 1], sx = a.x + (b.x - a.x) * t, sz = a.z + (b.z - a.z) * t;
    return { i, t, s: a.s + t * (b.s - a.s), dist: Math.sqrt(best), lateral: (x - sx) * a.dirZ - (z - sz) * a.dirX, sx, sz, y: a.y + (b.y - a.y) * t }; // lateral: + = left of travel
  }
  // Heights near the road come from 1 m squares worked out once, a tile at a time: fast, and smooth where two parts of the road pass close to each other.
  const tiles = new Map(); let lastKey, last;
  function bake(tx, tz) {
    const x0 = tx * TILE, z0 = tz * TILE, pts = centerline.filter(p => p.x > x0 - NEAR && p.x < x0 + TILE + NEAR && p.z > z0 - NEAR && p.z < z0 + TILE + NEAR); if (!pts.length) return null;
    const n = TILE + 1, H = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = x0 + i, z = z0 + j; let sum = 0, y = 0, min = NEAR * NEAR; for (const p of pts) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < NEAR * NEAR) { const w = 1 / (d + 2) ** 2; sum += w; y += w * p.y; if (d < min) min = d; } }
      const d = Math.sqrt(min), w = sum ? smooth(blend[0], blend[1], d) : 1; H[j * n + i] = (w < 1 ? (y / sum - kerb * smooth(halfWidth, halfWidth + 1, d)) * (1 - w) : 0) + (w ? ground(x, z, d) * w : 0);
    }
    return H;
  }
  function heightAt(x, z) {
    const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE), k = tx * KEY + tz; if (k !== lastKey) { if (!tiles.has(k)) tiles.set(k, bake(tx, tz)); last = tiles.get(k); lastKey = k; }
    if (!last) return ground(x, z, nearest(x, z).dist);
    const u = x - tx * TILE, v = z - tz * TILE, i = Math.min(TILE - 1, u | 0), j = Math.min(TILE - 1, v | 0), a = u - i, b = v - j, o = j * (TILE + 1) + i; return (last[o] * (1 - a) + last[o + 1] * a) * (1 - b) + (last[o + TILE + 1] * (1 - a) + last[o + TILE + 2] * a) * b;
  }
  function normalAt(x, z) { const e = .5, nx = heightAt(x - e, z) - heightAt(x + e, z), nz = heightAt(x, z - e) - heightAt(x, z + e), l = Math.hypot(nx, 1, nz); return { x: nx / l, y: 1 / l, z: nz / l }; }
  const surfaceAt = (x, z) => { const n = nearest(x, z); return n.dist <= halfWidth ? centerline[n.i].surface : off; };
  // Progress only follows the road. Cutting from one switchback to the next leaves it where it was until the car is back there.
  const advance = (before, n) => Math.abs(n.s - before) < 45 ? n.s : before, at = s => centerline[Math.max(0, Math.min(N, Math.round(s / STEP)))];

  const { obstacles = [], trees = [], rails = [], built } = scenery({ centerline, nearest, halfWidth, length });
  for (const o of obstacles) around(solid, o, o);
  rails.forEach((a, k) => { const b = rails[k + 1]; if (b?.i !== a.i + 1 || b.side !== a.side) return; const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; around(walls, a, { a, b, nx: -(b.z - a.z) / l * a.side, nz: (b.x - a.x) / l * a.side }); }); // the road is on the inside
  function contain(car) {
    const k = cellOf(car.pos.x, car.pos.z); let hit = 0;
    for (const o of solid.get(k) || []) hit = Math.max(hit, hitCircle(car, o.x, o.z, o.r));
    for (const w of walls.get(k) || []) hit = Math.max(hit, hitWall(car, w.a, w.b, w.nx, w.nz));
    const n = nearest(car.pos.x, car.pos.z); if (n.dist > limit) { const nx = (car.pos.x - n.sx) / n.dist, nz = (car.pos.z - n.sz) / n.dist, out = car.vel.x * nx + car.vel.z * nz; car.pos.x = n.sx + nx * limit; car.pos.z = n.sz + nz * limit; if (out > 0) { car.vel.x -= out * nx; car.vel.z -= out * nz; } }
    return hit;
  }
  const s0 = at(10);
  return { centerline, length, finishS, halfWidth, nearest, advance, heightAt, normalAt, surfaceAt, contain, obstacles, trees, rails, built, progressAt: (x, z) => nearest(x, z).s,
    start: { pos: { x: s0.x, y: s0.y + .63, z: s0.z }, heading: Math.atan2(s0.dirX, s0.dirZ) },
    recovery: car => at(car.s ?? nearest(car.pos.x, car.pos.z).s), // car.s = progress, if the game keeps it on the car
    checkpoints: [.25, .5, .75, 1].map(f => f < 1 ? { ...at(length * f), finish: false } : { ...at(finishS), finish: true }) };
}
