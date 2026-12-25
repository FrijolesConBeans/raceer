// Our own cars are lofted from numbers: six guide points per cross-section, splined around the section and along the car. Wheel
// arches are cut out, and every lamp, vent, seam and stripe is drawn flat, then projected onto the skin. Each car is one table:
// kaze-body.js, suzume-body.js, tsubame-body.js. Frame: ground y = 0, +Z forward, +X left.
import * as T from 'three';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function along(table, z) { // smooth curve through the stations for every guide number
  const n = table.length; let i = 0; while (i < n - 2 && z < table[i + 1][0]) i++;
  const flat = r => r.slice(1).flat(), A = flat(table[Math.max(0, i - 1)]), B = flat(table[i]), C = flat(table[i + 1]), D = flat(table[Math.min(n - 1, i + 2)]);
  const zA = table[Math.max(0, i - 1)][0], zB = table[i][0], zC = table[i + 1][0], zD = table[Math.min(n - 1, i + 2)][0], h = zC - zB, t = clamp((z - zB) / h, 0, 1);
  return B.map((b, k) => { const c = C[k], m0 = (c - A[k]) / (zC - zA) * h, m1 = (D[k] - b) / (zD - zB) * h; return b * (2 * t ** 3 - 3 * t * t + 1) + m0 * (t ** 3 - 2 * t * t + t) + c * (3 * t * t - 2 * t ** 3) + m1 * (t ** 3 - t * t); });
}
function spline(P, n) { // centripetal Catmull-Rom through 2D points
  const out = [], d = (a, b) => Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1])) || 1e-4, segs = P.length - 3, lens = Array.from({ length: segs }, (_, i) => Math.hypot(P[i + 1][0] - P[i + 2][0], P[i + 1][1] - P[i + 2][1])), total = lens.reduce((a, b) => a + b);
  for (let k = 0; k <= n; k++) { let s = k / n * total, i = 0; while (i < segs - 1 && s > lens[i]) s -= lens[i++]; const [a, b, c, e] = P.slice(i, i + 4), t0 = 0, t1 = d(a, b), t2 = t1 + d(b, c), t3 = t2 + d(c, e), t = t1 + (t2 - t1) * clamp(s / lens[i], 0, 1), L = (p, q, u, v) => p.map((x, j) => (x * (v - t) + q[j] * (t - u)) / (v - u));
    const A1 = L(a, b, t0, t1), A2 = L(b, c, t1, t2), A3 = L(c, e, t2, t3); out.push(L(L(A1, A2, t0, t2), L(A2, A3, t1, t3), t1, t2)); }
  return out;
}

export function buildLoft(def, lite = false) { // lite: a coarser skin for everybody else's car
  const { wheels: WHEELS, r: R, body: BODY, cabin: CABIN } = def, ARCH = def.arch, WY = R, envMap = null;
  const NV = lite ? 26 : 46, NZ = lite ? 96 : 190, NC = lite ? 34 : 74, FINE = lite ? .10 : .055, ROUND = lite ? 24 : 44, [front, rear] = [WHEELS[0][1], WHEELS[2][1]], bend = (z, x) => z - def.nose * ease(def.from - .75, def.from, z) * (x / .85) ** 2 + def.tail * ease(def.to + .64, def.to, z) * (x / .85) ** 2; // plan view: nose and tail wrap round
    function section(z) {
    const g = along(BODY, z), [ax, ay, bx, by, cx, cy, dx, dy, ex, ey, fy] = g, crease = .026;
    const pts = [[ax - .2, ay - .01], [ax, ay], [bx, by], [cx, cy], [dx, dy - crease], [dx - .022, dy + crease * .7], [ex, ey], [ex * .5, ey * .35 + fy * .65], [0, fy], [-ex * .5, ey * .35 + fy * .65]];
    return spline(pts, NV).map(([x, y]) => {
      for (const [, wz] of [WHEELS[0], WHEELS[2]]) { const d = Math.hypot(z - wz, y - WY); if (x > .6) x += (wz > 0 ? def.flare[0] : def.flare[1]) * ease(R * 1.91, R * 1.167, d) * ease(1.05, .7, y); } // haunches over the wheels
      return [Math.max(0, x), y, bend(z, Math.max(0, x))];
    });
  }
  const mat = (color, roughness, metalness, o = {}) => new T.MeshStandardMaterial({ color, roughness, metalness, envMap, ...o });
  const M = { paint: mat(def.paint, .26, .45, { side: T.DoubleSide }), glass: mat(0x07090c, .06, .3), black: mat(0x0b0c0e, .62, .1, { side: T.DoubleSide }), gloss: mat(0x08090b, .14, .2, { side: T.DoubleSide }), copper: mat(def.metal, .34, .8), accent: mat(def.accent ?? def.metal, .35, .2, { side: T.DoubleSide }), steel: mat(0x9aa0a6, .32, .9), rubber: mat(0x101113, .88, 0),
    white: mat(0xffffff, .3, 0, { emissive: 0xeaf4ff, emissiveIntensity: 1.7 }), red: mat(0x5a0508, .25, 0, { emissive: 0xff1a10, emissiveIntensity: 1.5 }), amber: mat(0xff9a2a, .4, 0, { emissive: 0xff7a10, emissiveIntensity: .5 }) };
  const bins = new Map(), root = new T.Group();
  const add = (geo, m, bin = bins) => { geo = geo.index ? geo.toNonIndexed() : geo; if (!geo.attributes.normal) geo.computeVertexNormals(); (bin.get(m) || bin.set(m, []).get(m)).push(geo); };
  const flush = (bin, into, name) => { for (const [m, list] of bin) { const n = list.reduce((s, g) => s + g.attributes.position.count, 0), p = new Float32Array(n * 3), q = new Float32Array(n * 3); let o = 0; for (const g of list) { p.set(g.attributes.position.array, o); q.set(g.attributes.normal.array, o); o += g.attributes.position.count * 3; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(q, 3)); const mesh = new T.Mesh(g, m); mesh.name = name + ' | ' + Object.keys(M).find(k => M[k] === m); into.add(mesh); } };

  // Under the glasshouse the body is open, so the cabin has room.
  const open = (p, k) => { const x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2]; return y > def.open[2] && z < def.open[0] && z > def.open[1] && x < along(CABIN, z)[0] - .05; };

  // A grid of points -> smooth surface on both sides of the car. `cut` drops triangles inside the wheel arches.
  function skin(rows, m, cut = false) {
    const w = rows[0].length, pos = rows.flat(2), idx = [], inside = new Uint8Array(rows.length * w);
    if (cut) for (let k = 0; k < inside.length; k++) { const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2]; for (const wz of [front, rear]) if (x > .5 && Math.hypot(z - wz, y - WY) < ARCH) inside[k] = wz > 0 ? 1 : 2; }
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1; if (inside[a] && inside[b] && inside[c] && inside[d]) continue; if (cut && open(pos, a) && open(pos, d)) continue; idx.push(a, c, b, b, c, d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); // normals from the uncut shape...
    const p = g.attributes.position; for (let k = 0; k < inside.length; k++) if (inside[k]) { const wz = inside[k] === 1 ? front : rear, dz = p.getZ(k) - wz, dy = p.getY(k) - WY, s = ARCH / (Math.hypot(dz, dy) || 1); p.setZ(k, wz + dz * s); p.setY(k, WY + dy * s); } // ...then the edge is pulled onto a true circle
    both(g, m); return g;
  }
  function both(g, m) { g = g.index ? g.toNonIndexed() : g; add(g, m); const f = g.clone(), p = f.attributes.position.array, n = f.attributes.normal.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { p[i + k * 3] *= -1; n[i + k * 3] *= -1; } for (const a of [p, n]) for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } add(f, m); }

  // ---- body skin with rounded nose and tail
  const zs = Array.from({ length: NZ }, (_, i) => def.from - (def.from - def.to) * i / (NZ - 1)), hull = zs.map(section), cap = (row, z0, out) => Array.from({ length: 13 }, (_, k) => { const t = k / 12, u = 1 - (1 - t) ** 2; return row.map(([x, y]) => { const X = x * (1 - t), mid = .42 + (y - .42) * (1 - .05 * u); return [X, y + (mid - y) * u, bend(z0, X) + out * u]; }); });
  const shell = [...cap(hull[0], def.from, .055).reverse(), ...hull.slice(1), ...cap(hull.at(-1), def.to, -.05).slice(1)];

  // Depth maps of the skin seen from the side, top, front and back, so flat drawings can be laid onto it.
  const maps = {}, CELL = .012;
  function trace(name, grids, U, V, D, sign) { const map = new Map(), key = (a, b) => (a + 400) * 1000 + b + 100; for (const rows of grids) for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[0].length - 1; j++) for (const t of [[rows[i][j], rows[i + 1][j], rows[i][j + 1]], [rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]]]) {
    const [a, b, c] = t, den = (b[V] - c[V]) * (a[U] - c[U]) + (c[U] - b[U]) * (a[V] - c[V]); if (Math.abs(den) < 1e-9) continue; const lo = k => Math.floor(Math.min(a[k], b[k], c[k]) / CELL), hi = k => Math.ceil(Math.max(a[k], b[k], c[k]) / CELL);
    for (let p = lo(U); p <= hi(U); p++) for (let q = lo(V); q <= hi(V); q++) { const u = p * CELL, v = q * CELL, s = ((b[V] - c[V]) * (u - c[U]) + (c[U] - b[U]) * (v - c[V])) / den, r = ((c[V] - a[V]) * (u - c[U]) + (a[U] - c[U]) * (v - c[V])) / den; if (s < -.02 || r < -.02 || s + r > 1.02) continue; const d = (s * a[D] + r * b[D] + (1 - s - r) * c[D]) * sign, k = key(p, q), old = map.get(k); if (old === undefined || d > old) map.set(k, d); } }
    maps[name] = (u, v) => { u /= CELL; v /= CELL; const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; let sum = 0, w = 0; for (const [a, b, k] of [[0, 0, (1 - f) * (1 - g)], [1, 0, f * (1 - g)], [0, 1, (1 - f) * g], [1, 1, f * g]]) { const d = map.get(key(i + a, j + b)); if (d !== undefined) { sum += d * (k + 1e-6); w += k + 1e-6; } } return w ? sum / w * sign : null; }; }
  const cabinRows = Array.from({ length: NC }, (_, i) => { const z = CABIN[0][0] - (CABIN[0][0] - CABIN.at(-1)[0]) * i / (NC - 1), [xb, xt, yt, yr] = along(CABIN, z), base = def.beltline, curve = .17 * ease(CABIN[0][0] - .82, CABIN[0][0] - .02, z) - .10 * ease(CABIN.at(-1)[0] + .72, CABIN.at(-1)[0] + .02, z); return spline([[xb + .05, base - .14], [xb, base], [xb * .45 + xt * .55 + .022, base * .42 + yt * .58], [xt, yt], [xt * .52, yr - (yr - yt) * .24], [0, yr], [-xt * .52, yr - (yr - yt) * .24]], lite ? 16 : 26).map(([x, y]) => [Math.max(0, x), y, z + curve * (1 - (x / .72) ** 2)]); });
  trace('side', [shell], 2, 1, 0, 1); trace('top', [shell], 0, 2, 1, 1); trace('front', [shell], 0, 1, 2, 1); trace('back', [shell], 0, 1, 2, -1); trace('roof', [cabinRows], 0, 2, 1, 1); trace('pane', [cabinRows], 2, 1, 0, 1);
  const place = { side: (u, v, d) => [d, v, u], pane: (u, v, d) => [d, v, u], top: (u, v, d) => [u, d, v], roof: (u, v, d) => [u, d, v], front: (u, v, d) => [u, v, d], back: (u, v, d) => [u, v, d] }, outward = { side: 1, pane: 1, top: 1, roof: 1, front: 1, back: -1 }, flip = { side: true, pane: true, top: true, roof: true, front: false, back: true };
  function lay(view, tris, m, lift, mirror = true) { // tris: flat list of 2D points; split fine enough to follow the skin
    for (let pass = 0; pass < 7; pass++) { const next = []; let split = false; for (let i = 0; i < tris.length; i += 3) { const t = [tris[i], tris[i + 1], tris[i + 2]], L = [0, 1, 2].map(k => Math.hypot(t[k][0] - t[(k + 1) % 3][0], t[k][1] - t[(k + 1) % 3][1])), k = L.indexOf(Math.max(...L)); if (L[k] < FINE) { next.push(...t); continue; } split = true; const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; next.push(a, mid, c, mid, b, c); } tris = next; if (!split) break; }
    const pos = []; for (let i = 0; i < tris.length; i += 3) { const P = [tris[i], tris[i + 1], tris[i + 2]].map(([u, v]) => { const d = maps[view](u, v); return d === null ? null : place[view](u, v, d + lift * outward[view]); }); if (P.includes(null)) continue; const [a, b, c] = P, ccw = (tris[i + 1][0] - tris[i][0]) * (tris[i + 2][1] - tris[i][1]) - (tris[i + 2][0] - tris[i][0]) * (tris[i + 1][1] - tris[i][1]) > 0; pos.push(...(ccw !== flip[view] ? [a, b, c] : [a, c, b]).flat()); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); if (def.smooth) soften(g); mirror ? both(g, m) : add(g, m);
  }
  function soften(g) { // corners that share a spot share a normal, so a panel laid over a curve shines like one piece
    const p = g.attributes.position, n = g.attributes.normal, sums = new Map(), key = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 5000)).join();
    for (let i = 0; i < p.count; i++) { const k = key(i), s = sums.get(k) || sums.set(k, new T.Vector3()).get(k); s.x += n.getX(i); s.y += n.getY(i); s.z += n.getZ(i); }
    for (const s of sums.values()) s.normalize(); for (let i = 0; i < p.count; i++) { const s = sums.get(key(i)); n.setXYZ(i, s.x, s.y, s.z); }
  }
  const area = (view, pts, m, lift = .004, mirror = true) => { const v = pts.map(p => new T.Vector2(...p)); lay(view, T.ShapeUtils.triangulateShape(v, []).flat().map(i => pts[i]), m, lift, mirror); };
  const stroke = (view, pts, width, m, lift = .0025, mirror = true) => { const L = [], n = pts.length; for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = [-(b[1] - a[1]) / l * width / 2, (b[0] - a[0]) / l * width / 2]; L.push([[pts[i][0] + q[0], pts[i][1] + q[1]], [pts[i][0] - q[0], pts[i][1] - q[1]]]); } const t = []; for (let i = 0; i < n - 1; i++) t.push(L[i][0], L[i][1], L[i + 1][0], L[i][1], L[i + 1][1], L[i + 1][0]); lay(view, t, m, lift, mirror); };
  const curve = (pts, n = 24) => spline([pts[0].map((v, k) => 2 * v - pts[1][k]), ...pts, pts.at(-1).map((v, k) => 2 * v - pts.at(-2)[k])], n);

  skin(shell, M.paint, true);
  skin(cabinRows, M.glass);

  def.details({ T, M, add, both, skin, area, stroke, curve, maps, mat, ease });

  // ---- arches, liners, floor, mirrors
  for (const [x, wz] of [WHEELS[0], WHEELS[2]]) {
    const rim = []; for (let i = 0; i <= 40; i++) { const a = -.36 + (Math.PI + .72) * i / 40, z = wz + Math.cos(a) * (ARCH + .004), y = WY + Math.sin(a) * (ARCH + .004), d = maps.side(z, Math.max(y, .15)); if (y > .15 && d) rim.push(new T.Vector3(d - .004, y, z)); }
    both(new T.TubeGeometry(new T.CatmullRomCurve3(rim), 60, .0085, 6), M.paint); const c = new T.CylinderGeometry(ARCH, ARCH, .42, 30, 1, true, -.45, Math.PI + .9).rotateZ(Math.PI / 2).translate(x - .13, WY, wz); both(c, M.black); both(new T.CircleGeometry(ARCH, 30, -.45, Math.PI + .9).rotateY(Math.PI / 2).translate(x - .33, WY, wz), M.black); }
  add(new T.BoxGeometry(1.0, .02, def.from - def.to - .34).translate(0, .175, (def.from + def.to) / 2), M.black);
  { const [mx, my, mz] = def.mirror, g = new T.SphereGeometry(1, 20, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, mx + x * .092, my + y * .056 * (1 - .2 * x), mz + (z < 0 ? z * .02 : z * .10)); } g.computeVertexNormals(); both(g, M.paint); both(new T.BoxGeometry(.15, .018, .05).rotateZ(.35).translate(mx - .095, my - .04, mz + .02), M.gloss); both(new T.CircleGeometry(1, 20).scale(.080, .046, 1).rotateY(Math.PI).translate(mx + .002, my, mz - .0215), M.steel); }
  flush(bins, root, def.name);

  // ---- wheels: seven swept twin spokes in copper. The name is the slot cars.js looks for.
  const lathe = pts => new T.LatheGeometry(pts.map(([r, x]) => new T.Vector2(r, x)), ROUND).rotateZ(-Math.PI / 2);
  WHEELS.forEach(([x, z], i) => { const w = new T.Group(), s = Math.sign(x), bin = new Map(), W = i > 1 ? .128 : .118; w.name = ['Front L', 'Front R', 'Rear L', 'Rear R'][i] + ' | 10 spoke'; w.position.set(x, R, z);
    const k0 = R / .377, put = (g, m) => { g.scale(1, k0, k0); if (s < 0) g.rotateY(Math.PI); add(g, m, bin); };
    put(lathe([[.262, -W], [.34, -W * 1.0], [.369, -W * .82], [.377, -W * .55], [.377, W * .55], [.369, W * .82], [.34, W], [.268, W * .97], [.262, W * .86]]), M.rubber); for (const g of [-.045, 0, .045]) put(lathe([[.3776, g - .006], [.3776, g + .006]]), M.black);
    put(lathe([[.268, W * .97], [.274, W * .90], [.258, W * .84], [.246, W * .35], [.240, -W * .9]]), M.copper); put(lathe([[.240, -W * .9], [.246, W * .35], [.258, W * .84]]).scale(1, .995, .995), M.black);
    if (def.wheel) def.wheel({ T, M, put, W }); else for (let k = 0; k < 7; k++) for (const e of [-1, 1]) { const g = new T.BoxGeometry(.030, .205, .021, 1, 5, 1), p = g.attributes.position; for (let n = 0; n < p.count; n++) { const t = p.getY(n) / .205 + .5, r = .052 + .205 * t; p.setXYZ(n, p.getX(n) * (1 - .25 * t) + W * (.62 + .24 * t * t), r, p.getZ(n) * (1.25 - .3 * t) + e * (.012 + .030 * t) + .05 * t * t); } g.rotateX(k / 7 * Math.PI * 2); g.computeVertexNormals(); put(g, M.copper); }
    put(new T.CylinderGeometry(.062, .066, .035, 24).rotateZ(Math.PI / 2).translate(W * .62, 0, 0), M.copper); put(new T.CylinderGeometry(.027, .030, .02, 18).rotateZ(Math.PI / 2).translate(W * .62 + .022, 0, 0), M.gloss); for (let k = 0; k < 5; k++) put(new T.CylinderGeometry(.0085, .0085, .014, 8).rotateZ(Math.PI / 2).translate(W * .62 + .02, Math.cos(k * 1.2566) * .045, Math.sin(k * 1.2566) * .045), M.steel);
    put(new T.CylinderGeometry(.192, .192, .024, 40).rotateZ(Math.PI / 2).translate(W * .12, 0, 0), M.steel); flush(bin, w, 'Wheel'); root.add(w);
    const cal = new T.Mesh(new T.CylinderGeometry(.212 * k0, .212 * k0, .07, 16, 1, false, .5, 1.1).rotateZ(Math.PI / 2).translate(x + s * W * .12, R, z), M.black); cal.name = 'Caliper'; root.add(cal); });
  root.name = def.name; return root;
}
