// What is hidden behind the buildings. In a street most of the city stands behind the first row of houses: it is in front of the camera, so it was drawn, and then
// painted over. This works out, for the exact spot the camera is at, how high the skyline is in every direction and how far off, and leaves out what lies wholly behind it.
// It only ever errs on the side of drawing: a wall counts where it covers a direction completely, at its lowest, and things count at their nearest and highest.
// Plain numbers, no three.js, no reading back from the graphics card.
const N = 1024, TURN = Math.PI * 2, STEP = TURN / N, RINGS = 26, FIRST = 6, GROW = 1.22, CELL = 60;
const EDGE = Float64Array.from({ length: RINGS }, (_, i) => FIRST * GROW ** i), DX = Float64Array.from({ length: N + 1 }, (_, i) => Math.cos(i * STEP)), DZ = Float64Array.from({ length: N + 1 }, (_, i) => Math.sin(i * STEP));
const ringOf = d => { let i = 0; while (i < RINGS && EDGE[i] < d) i++; return i; }; // the first ring that is at least this far

export function createHidden() {
  const cells = new Map(), hit = new Float64Array(N + 1), sky = new Float32Array(N * RINGS), was = { x: 1e9, y: 0, z: 0, fx: 0, fz: 0 }; let blocks = 0, on = true, eye = { x: 0, y: 0, z: 0 }, stamp = 0;
 
  // pts: the outline [[x, z], ...] of a building with solid walls all round, from the ground to `top`. alive(): is it being drawn at all?
  function block(pts, top, alive = null) {
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), b = { pts: Float64Array.from(pts.flat()), n: pts.length, top, alive, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), r: Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2, turn: -1 }; blocks++;
    for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++) for (let j = Math.floor(b.z0 / CELL); j <= Math.floor(b.z1 / CELL); j++) { const k = i * 4096 + j; (cells.get(k) || cells.set(k, []).get(k)).push(b); }
  }
  function wall(b) { // where this building stands on the horizon
    if (b.top < eye.y + .5 || eye.x > b.x0 - .5 && eye.x < b.x1 + .5 && eye.z > b.z0 - .5 && eye.z < b.z1 + .5) return; const P = b.pts; let from = 1e9, to = -1e9, last = 0;
    for (let i = 0; i <= b.n; i++) { const k = i % b.n * 2; let a = Math.atan2(P[k + 1] - eye.z, P[k] - eye.x); if (i) { while (a - last > Math.PI) a -= TURN; while (last - a > Math.PI) a += TURN; } last = a; if (a < from) from = a; if (a > to) to = a; }
    const k0 = Math.ceil(from / STEP), k1 = Math.floor(to / STEP), n = k1 - k0; if (n < 1 || n >= N / 2) return; for (let k = 0; k <= n; k++) hit[k] = 1e9;
    for (let i = 0; i < b.n; i++) { const p = i * 2, q = (i + 1) % b.n * 2, ax = P[p] - eye.x, az = P[p + 1] - eye.z, ex = P[q] - P[p], ez = P[q + 1] - P[p + 1]; let a = Math.atan2(az, ax), c = Math.atan2(az + ez, ax + ex); while (a < from - 1e-9) a += TURN; while (a > to + 1e-9) a -= TURN; while (c - a > Math.PI) c -= TURN; while (a - c > Math.PI) c += TURN; if (a > c) { const t = a; a = c; c = t; }
      const across = ax * ez - az * ex; for (let k = Math.max(k0, Math.ceil(a / STEP - 1e-9)), e = Math.min(k1, Math.floor(c / STEP + 1e-9)); k <= e; k++) { const m = (k % N + N) % N, den = DX[m] * ez - DZ[m] * ex; if (Math.abs(den) < 1e-9) continue; const d = across / den; if (d > 0 && d < hit[k - k0]) hit[k - k0] = d; } }
    for (let k = 0; k < n; k++) { const d = Math.max(hit[k], hit[k + 1]); if (d > 1e8) continue; const r = ringOf(d); if (r >= RINGS) continue; const at = ((k + k0) % N + N) % N * RINGS + r, up = (b.top - eye.y) / d * .98; if (up > sky[at]) sky[at] = up; }
  }
  // Once a frame at most, and only when the camera has moved or turned. reach: how far off buildings still count. fx, fz: which way it looks; wide: the cosine of how far
  // to the side of that it can see. Buildings outside it are left out, so ask only about things that are in view.
  function look(p, reach = 420, fx = 0, fz = 0, wide = -2) {
    if (Math.abs(p.x - was.x) + Math.abs(p.y - was.y) + Math.abs(p.z - was.z) + Math.abs(fx - was.fx) + Math.abs(fz - was.fz) < 1e-3) return false; was.fx = fx; was.fz = fz; was.x = eye.x = p.x; was.y = eye.y = p.y; was.z = eye.z = p.z; stamp++; if (!on || eye.y < -.4) return true;
    sky.fill(-1); for (let i = Math.floor((p.x - reach) / CELL); i <= Math.floor((p.x + reach) / CELL); i++) for (let j = Math.floor((p.z - reach) / CELL); j <= Math.floor((p.z + reach) / CELL); j++) for (const b of cells.get(i * 4096 + j) || []) { if (b.turn === stamp) continue; b.turn = stamp; const cx = (b.x0 + b.x1) / 2 - p.x, cz = (b.z0 + b.z1) / 2 - p.z, d = Math.hypot(cx, cz), r = b.r; if (d - r > reach || cx * fx + cz * fz < wide * d - r) continue; if (!b.alive || b.alive()) wall(b); }
    for (let k = 0; k < N; k++) { const o = k * RINGS; for (let r = 1; r < RINGS; r++) if (sky[o + r] < sky[o + r - 1]) sky[o + r] = sky[o + r - 1]; } return true;
  }
  // Is this box, up to `y1`, wholly behind the skyline?
  function box(x0, z0, x1, z1, y1) {
    if (!on || eye.y < -.4) return false; const ax = x0 - eye.x, bx = x1 - eye.x, az = z0 - eye.z, bz = z1 - eye.z, nx = Math.max(ax, -bx, 0), nz = Math.max(az, -bz, 0), d0 = Math.sqrt(nx * nx + nz * nz); if (d0 < FIRST) return false; const up = y1 - eye.y + .05;
    let from, to; if (ax > 0) { from = Math.atan2(az, az < 0 ? ax : bx); to = Math.atan2(bz, bz > 0 ? ax : bx); } else if (bx < 0) { from = Math.atan2(bz, bz > 0 ? bx : ax); to = Math.atan2(az, az < 0 ? bx : ax); if (to < from) to += TURN; } else if (az > 0) { from = Math.atan2(az, bx); to = Math.atan2(az, ax); } else { from = Math.atan2(bz, ax); to = Math.atan2(bz, bx); if (to < from) to += TURN; }
    const k0 = Math.floor(from / STEP - 1e-6), k1 = Math.floor(to / STEP + 1e-6);
    for (let k = k0; k <= k1; k++) { const m = (k % N + N) % N; let d = d0; if (k > k0 && k < k1) { d = Math.min(entry(m, ax, az, bx, bz), entry(m + 1, ax, az, bx, bz)) * .995; if (!(d > d0)) d = d0; } const r = ringOf(d + 1e-6) - 1; if (r < 0) return false; const s = sky[m * RINGS + r]; if (s < 0 || s < (up > 0 ? up / d : 0)) return false; }
    return true;
  }
  const entry = (m, ax, az, bx, bz) => { const dx = DX[m], dz = DZ[m]; let t = 0; if (ax > 0) t = dx > 1e-9 ? ax / dx : 1e9; else if (bx < 0) t = dx < -1e-9 ? bx / dx : 1e9; if (az > 0) t = Math.max(t, dz > 1e-9 ? az / dz : 1e9); else if (bz < 0) t = Math.max(t, dz < -1e-9 ? bz / dz : 1e9); return t > 1e8 ? 0 : t; };
  // The small boxes a big mesh really fills: [x0, z0, x1, z1, top] one after the other, the whole of it first. at(i) reads corner i of the mesh as [x, y, z].
  function boxes(count, corner, cell = 25) { const run = filling(count, corner, cell); for (;;) { const r = run.next(); if (r.done) return r.value; } }
  function* filling(count, corner, cell = 25) { // the same, a slice at a time
    const map = new Map(), all = [1e9, 1e9, -1e9, -1e9, -1e9], grow = (b, x0, y, z0, x1, z1) => { if (x0 < b[0]) b[0] = x0; if (z0 < b[1]) b[1] = z0; if (x1 > b[2]) b[2] = x1; if (z1 > b[3]) b[3] = z1; if (y > b[4]) b[4] = y; };
    for (let t = 0; t < count; t += 3) { if (t % 3000 === 2997) yield; const a = corner(t), b = corner(t + 1), c = corner(t + 2), x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), z0 = Math.min(a[2], b[2], c[2]), z1 = Math.max(a[2], b[2], c[2]), y = Math.max(a[1], b[1], c[1]); grow(all, x0, y, z0, x1, z1); const k = Math.floor((x0 + x1) / 2 / cell) * 8192 + Math.floor((z0 + z1) / 2 / cell); grow(map.get(k) || map.set(k, [1e9, 1e9, -1e9, -1e9, -1e9]).get(k), x0, y, z0, x1, z1); }
    return Float32Array.from([...all, ...(map.size > 1 ? [...map.values()].flat() : [])]);
  }
  function behind(list) { if (box(list[0], list[1], list[2], list[3], list[4])) return true; if (list.length < 10) return false; for (let i = list.length - 5; i > 0; i -= 5) if (!box(list[i], list[i + 1], list[i + 2], list[i + 3], list[i + 4])) return false; return true; }
  // The answer for something that stands still, asked again only when the camera has moved. o: { boxes, block }, block: the box round everything on the same plot, shared
  function gone(o) { if (o.asked === stamp) return o.hid; o.asked = stamp; const b = o.block; if (b) { if (b.asked !== stamp) { b.asked = stamp; b.hid = box(b.box[0], b.box[1], b.box[2], b.box[3], b.box[4]); } if (b.hid) return o.hid = true; } return o.hid = behind(o.boxes); }
  return { block, look, box, boxes, filling, behind, gone, get blocks() { return blocks; }, get on() { return on; }, set on(v) { on = v; was.x = 1e9; } };
}
