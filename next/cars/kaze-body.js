// "Kaze": an original front-engine, rear-drive coupe, modelled entirely in code (no Blender, no model file).
// The body is one lofted skin: six guide points per cross-section, splined around the section and along the car. Wheel
// arches are cut out of it, and every lamp, vent, seam and stripe is drawn flat, then projected onto the skin.
// Frame: ground y = 0, +Z forward, +X left. Wheels sit exactly where the 'gt' physics puts them.
import * as T from 'three';

const WHEELS = [[.818, 1.153], [-.818, 1.153], [.853, -1.333], [-.853, -1.333]], R = .377, ARCH = .425, WY = .377;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Cross-sections, nose to tail: z, then [x, y] of sill, lower side, waist, shoulder, deck edge, and centre height.
const BODY = [
  [2.10, [.60, .205], [.715, .275], [.735, .40], [.705, .535], [.46, .605], .622], [1.96, [.735, .165], [.825, .26], [.84, .41], [.805, .60], [.54, .682], .697],
  [1.62, [.80, .14], [.88, .265], [.89, .44], [.875, .705], [.62, .79], .772], [1.153, [.82, .14], [.90, .28], [.91, .50], [.905, .80], [.66, .862], .828],
  [.70, [.83, .13], [.895, .255], [.868, .48], [.892, .822], [.70, .902], .882], [.20, [.83, .13], [.892, .25], [.850, .47], [.888, .838], [.74, .925], .925],
  [-.40, [.83, .13], [.895, .25], [.858, .47], [.902, .855], [.75, .940], .945], [-.90, [.84, .14], [.915, .265], [.905, .49], [.940, .872], [.75, .960], .968],
  [-1.333, [.84, .165], [.935, .30], [.945, .53], [.958, .880], [.75, .972], .985], [-1.75, [.80, .20], [.90, .32], [.915, .54], [.925, .868], [.73, .968], .982],
  [-2.00, [.74, .255], [.85, .355], [.868, .54], [.875, .838], [.71, .958], .974], [-2.14, [.67, .31], [.79, .395], [.812, .54], [.815, .79], [.66, .915], .938]];
// Glasshouse: z, then half-width at the base, half-width and height of the roof edge, centre height.
const CABIN = [[.92, .60, .44, .885, .905], [.62, .715, .535, .985, 1.03], [.28, .765, .575, 1.115, 1.172], [-.06, .775, .580, 1.198, 1.262], [-.42, .770, .572, 1.222, 1.286], [-.80, .745, .545, 1.186, 1.254], [-1.18, .69, .49, 1.098, 1.164], [-1.52, .61, .415, 1.004, 1.055], [-1.82, .50, .33, .948, .975]];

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
const bend = (z, x) => z - .20 * ease(1.35, 2.1, z) * (x / .85) ** 2 + .13 * ease(-1.5, -2.14, z) * (x / .85) ** 2; // plan view: nose and tail wrap round

const NV = 46;
function section(z) {
  const g = along(BODY, z), [ax, ay, bx, by, cx, cy, dx, dy, ex, ey, fy] = g, crease = .026;
  const pts = [[ax - .2, ay - .01], [ax, ay], [bx, by], [cx, cy], [dx, dy - crease], [dx - .022, dy + crease * .7], [ex, ey], [ex * .5, ey * .35 + fy * .65], [0, fy], [-ex * .5, ey * .35 + fy * .65]];
  return spline(pts, NV).map(([x, y]) => {
    for (const [, wz] of [WHEELS[0], WHEELS[2]]) { const d = Math.hypot(z - wz, y - WY); if (x > .6) x += (wz > 0 ? .046 : .052) * ease(.72, .44, d) * ease(1.05, .7, y); } // haunches over the wheels
    return [Math.max(0, x), y, bend(z, Math.max(0, x))];
  });
}

export function buildZCoupe(envMap = null) {
  const mat = (color, roughness, metalness, o = {}) => new T.MeshStandardMaterial({ color, roughness, metalness, envMap, ...o });
  const M = { paint: mat(0x0d6470, .26, .45, { side: T.DoubleSide }), glass: mat(0x07090c, .06, .3), black: mat(0x0b0c0e, .62, .1, { side: T.DoubleSide }), gloss: mat(0x08090b, .14, .2, { side: T.DoubleSide }), copper: mat(0x8a4f27, .34, .8), steel: mat(0x9aa0a6, .32, .9), rubber: mat(0x101113, .88, 0),
    white: mat(0xffffff, .3, 0, { emissive: 0xeaf4ff, emissiveIntensity: 1.7 }), red: mat(0x5a0508, .25, 0, { emissive: 0xff1a10, emissiveIntensity: 1.5 }), amber: mat(0xff9a2a, .4, 0, { emissive: 0xff7a10, emissiveIntensity: .5 }) };
  const bins = new Map(), root = new T.Group();
  const add = (geo, m, bin = bins) => { geo = geo.index ? geo.toNonIndexed() : geo; if (!geo.attributes.normal) geo.computeVertexNormals(); (bin.get(m) || bin.set(m, []).get(m)).push(geo); };
  const flush = (bin, into, name) => { for (const [m, list] of bin) { const n = list.reduce((s, g) => s + g.attributes.position.count, 0), p = new Float32Array(n * 3), q = new Float32Array(n * 3); let o = 0; for (const g of list) { p.set(g.attributes.position.array, o); q.set(g.attributes.normal.array, o); o += g.attributes.position.count * 3; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(q, 3)); const mesh = new T.Mesh(g, m); mesh.name = name + ' | ' + Object.keys(M).find(k => M[k] === m); into.add(mesh); } };

  // Under the glasshouse the body is open, so the cabin has room.
  const open = (p, k) => { const x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2]; return y > .8 && z < .80 && z > -1.62 && x < along(CABIN, z)[0] - .05; };

  // A grid of points -> smooth surface on both sides of the car. `cut` drops triangles inside the wheel arches.
  function skin(rows, m, cut = false) {
    const w = rows[0].length, pos = rows.flat(2), idx = [], inside = new Uint8Array(rows.length * w);
    if (cut) for (let k = 0; k < inside.length; k++) { const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2]; for (const wz of [1.153, -1.333]) if (x > .5 && Math.hypot(z - wz, y - WY) < ARCH) inside[k] = wz > 0 ? 1 : 2; }
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1; if (inside[a] && inside[b] && inside[c] && inside[d]) continue; if (cut && open(pos, a) && open(pos, d)) continue; idx.push(a, c, b, b, c, d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); // normals from the uncut shape...
    const p = g.attributes.position; for (let k = 0; k < inside.length; k++) if (inside[k]) { const wz = inside[k] === 1 ? 1.153 : -1.333, dz = p.getZ(k) - wz, dy = p.getY(k) - WY, s = ARCH / (Math.hypot(dz, dy) || 1); p.setZ(k, wz + dz * s); p.setY(k, WY + dy * s); } // ...then the edge is pulled onto a true circle
    both(g, m); return g;
  }
  function both(g, m) { g = g.index ? g.toNonIndexed() : g; add(g, m); const f = g.clone(), p = f.attributes.position.array, n = f.attributes.normal.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { p[i + k * 3] *= -1; n[i + k * 3] *= -1; } for (const a of [p, n]) for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } add(f, m); }

  // ---- body skin with rounded nose and tail
  const zs = Array.from({ length: 190 }, (_, i) => 2.10 - 4.24 * i / 189), hull = zs.map(section), cap = (row, z0, out) => Array.from({ length: 13 }, (_, k) => { const t = k / 12, u = 1 - (1 - t) ** 2; return row.map(([x, y]) => { const X = x * (1 - t), mid = .42 + (y - .42) * (1 - .05 * u); return [X, y + (mid - y) * u, bend(z0, X) + out * u]; }); });
  const shell = [...cap(hull[0], 2.10, .055).reverse(), ...hull.slice(1), ...cap(hull.at(-1), -2.14, -.05).slice(1)];

  // Depth maps of the skin seen from the side, top, front and back, so flat drawings can be laid onto it.
  const maps = {}, CELL = .012;
  function trace(name, grids, U, V, D, sign) { const map = new Map(), key = (a, b) => (a + 400) * 1000 + b + 100; for (const rows of grids) for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[0].length - 1; j++) for (const t of [[rows[i][j], rows[i + 1][j], rows[i][j + 1]], [rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]]]) {
    const [a, b, c] = t, den = (b[V] - c[V]) * (a[U] - c[U]) + (c[U] - b[U]) * (a[V] - c[V]); if (Math.abs(den) < 1e-9) continue; const lo = k => Math.floor(Math.min(a[k], b[k], c[k]) / CELL), hi = k => Math.ceil(Math.max(a[k], b[k], c[k]) / CELL);
    for (let p = lo(U); p <= hi(U); p++) for (let q = lo(V); q <= hi(V); q++) { const u = p * CELL, v = q * CELL, s = ((b[V] - c[V]) * (u - c[U]) + (c[U] - b[U]) * (v - c[V])) / den, r = ((c[V] - a[V]) * (u - c[U]) + (a[U] - c[U]) * (v - c[V])) / den; if (s < -.02 || r < -.02 || s + r > 1.02) continue; const d = (s * a[D] + r * b[D] + (1 - s - r) * c[D]) * sign, k = key(p, q), old = map.get(k); if (old === undefined || d > old) map.set(k, d); } }
    maps[name] = (u, v) => { u /= CELL; v /= CELL; const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; let sum = 0, w = 0; for (const [a, b, k] of [[0, 0, (1 - f) * (1 - g)], [1, 0, f * (1 - g)], [0, 1, (1 - f) * g], [1, 1, f * g]]) { const d = map.get(key(i + a, j + b)); if (d !== undefined) { sum += d * (k + 1e-6); w += k + 1e-6; } } return w ? sum / w * sign : null; }; }
  const cabinRows = Array.from({ length: 74 }, (_, i) => { const z = .92 - 2.74 * i / 73, [xb, xt, yt, yr] = along(CABIN, z), base = .84, curve = .17 * ease(.1, .9, z) - .10 * ease(-1.1, -1.8, z); return spline([[xb + .05, base - .14], [xb, base], [xb * .45 + xt * .55 + .022, base * .42 + yt * .58], [xt, yt], [xt * .52, yr - (yr - yt) * .24], [0, yr], [-xt * .52, yr - (yr - yt) * .24]], 26).map(([x, y]) => [Math.max(0, x), y, z + curve * (1 - (x / .72) ** 2)]); });
  trace('side', [shell], 2, 1, 0, 1); trace('top', [shell], 0, 2, 1, 1); trace('front', [shell], 0, 1, 2, 1); trace('back', [shell], 0, 1, 2, -1); trace('roof', [cabinRows], 0, 2, 1, 1); trace('pane', [cabinRows], 2, 1, 0, 1);
  const place = { side: (u, v, d) => [d, v, u], pane: (u, v, d) => [d, v, u], top: (u, v, d) => [u, d, v], roof: (u, v, d) => [u, d, v], front: (u, v, d) => [u, v, d], back: (u, v, d) => [u, v, d] }, outward = { side: 1, pane: 1, top: 1, roof: 1, front: 1, back: -1 }, flip = { side: true, pane: true, top: true, roof: true, front: false, back: true };
  function lay(view, tris, m, lift, mirror = true) { // tris: flat list of 2D points; split fine enough to follow the skin
    for (let pass = 0; pass < 7; pass++) { const next = []; let split = false; for (let i = 0; i < tris.length; i += 3) { const t = [tris[i], tris[i + 1], tris[i + 2]], L = [0, 1, 2].map(k => Math.hypot(t[k][0] - t[(k + 1) % 3][0], t[k][1] - t[(k + 1) % 3][1])), k = L.indexOf(Math.max(...L)); if (L[k] < .055) { next.push(...t); continue; } split = true; const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; next.push(a, mid, c, mid, b, c); } tris = next; if (!split) break; }
    const pos = []; for (let i = 0; i < tris.length; i += 3) { const P = [tris[i], tris[i + 1], tris[i + 2]].map(([u, v]) => { const d = maps[view](u, v); return d === null ? null : place[view](u, v, d + lift * outward[view]); }); if (P.includes(null)) continue; const [a, b, c] = P, ccw = (tris[i + 1][0] - tris[i][0]) * (tris[i + 2][1] - tris[i][1]) - (tris[i + 2][0] - tris[i][0]) * (tris[i + 1][1] - tris[i][1]) > 0; pos.push(...(ccw !== flip[view] ? [a, b, c] : [a, c, b]).flat()); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); mirror ? both(g, m) : add(g, m);
  }
  const area = (view, pts, m, lift = .004, mirror = true) => { const v = pts.map(p => new T.Vector2(...p)); lay(view, T.ShapeUtils.triangulateShape(v, []).flat().map(i => pts[i]), m, lift, mirror); };
  const stroke = (view, pts, width, m, lift = .0025, mirror = true) => { const L = [], n = pts.length; for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = [-(b[1] - a[1]) / l * width / 2, (b[0] - a[0]) / l * width / 2]; L.push([[pts[i][0] + q[0], pts[i][1] + q[1]], [pts[i][0] - q[0], pts[i][1] - q[1]]]); } const t = []; for (let i = 0; i < n - 1; i++) t.push(L[i][0], L[i][1], L[i + 1][0], L[i][1], L[i + 1][1], L[i + 1][0]); lay(view, t, m, lift, mirror); };
  const curve = (pts, n = 24) => spline([pts[0].map((v, k) => 2 * v - pts[1][k]), ...pts, pts.at(-1).map((v, k) => 2 * v - pts.at(-2)[k])], n);

  skin(shell, M.paint, true);
  skin(cabinRows, M.glass);

  // ---- roof: a painted twin-bubble skin floating on the black glasshouse, with slim pillars
  area('roof', [[0, .02], [.30, .03], [.47, -.03], [.555, -.20], [.553, -.52], [.51, -.84], [.44, -1.10], [.30, -.98], [0, -.93]], M.paint, .007);
  stroke('roof', curve([[.655, .86], [.66, .62], [.615, .34], [.572, .08], [.548, -.14]]), .044, M.paint, .006); stroke('roof', curve([[.50, -.86], [.47, -1.12], [.45, -1.42], [.47, -1.66]]), .085, M.paint, .006);
  stroke('pane', [[-.52, .90], [-.56, 1.16]], .022, M.black, .003); stroke('roof', curve([[0, .035], [.30, .045], [.48, -.02]]), .014, M.black, .006); stroke('roof', [[0, -1.06], [.33, -1.10], [.41, -1.2]], .01, M.black, .004);

  // ---- panel gaps
  const gap = .0085; stroke('side', curve([[.60, .30], [.615, .55], [.60, .80], [.56, .895]]), gap, M.black); stroke('side', curve([[-.66, .915], [-.70, .80], [-.72, .55], [-.60, .34], [-.50, .235]]), gap, M.black); stroke('side', [[.60, .30], [.53, .222], [-.50, .235]], gap, M.black);
  stroke('top', curve([[0, 1.985], [.36, 1.955], [.585, 1.80], [.675, 1.40], [.695, 1.0], [.705, .80]]), gap, M.black); stroke('top', curve([[0, -1.93], [.38, -1.925], [.60, -1.88], [.64, -1.72], [.60, -1.50]]), gap, M.black);
  stroke('side', curve([[1.72, .665], [1.80, .55], [1.79, .36]]), gap, M.black); stroke('side', curve([[-1.78, .80], [-1.86, .66], [-1.80, .44]]), gap, M.black); stroke('top', curve([[.20, 1.86], [.235, 1.5], [.30, 1.1], [.40, .86]]), .012, M.gloss, .0018); // hood pressing line
  area('side', [[-.38, .755], [-.56, .762], [-.565, .735], [-.385, .728]], M.gloss, .005); area('top', [[.30, 1.30], [.44, 1.27], [.47, 1.02], [.35, 1.05]], M.black, .003); for (let i = 0; i < 4; i++) stroke('top', [[.315 + i * .008, 1.255 - i * .058], [.45 + i * .006, 1.228 - i * .058]], .02, M.gloss, .009);

  // ---- face: slim blade lamps in smoked glass, one wide low intake
  area('front', [[.335, .515], [.40, .575], [.60, .588], [.755, .612], [.775, .575], [.70, .525], [.52, .497], [.40, .492]], M.gloss, .004);
  stroke('front', curve([[.395, .557], [.55, .570], [.745, .594]]), .013, M.white, .008); for (let i = 0; i < 3; i++) area('front', [[.47 + i * .075, .515 + i * .007], [.515 + i * .075, .519 + i * .007], [.522 + i * .075, .545 + i * .008], [.477 + i * .075, .541 + i * .008]], M.white, .013);
  area('front', [[0, .405], [.42, .405], [.56, .36], [.60, .25], [.48, .222], [0, .222]], M.black, .003); for (let i = 0; i < 5; i++) stroke('front', [[0, .248 + i * .033], [.565 - Math.abs(i - 1) * .022, .248 + i * .033]], .010, M.gloss, .014);
  stroke('front', curve([[0, .418], [.43, .418], [.575, .37], [.622, .245]]), .012, M.copper, .008); area('front', [[.66, .43], [.735, .445], [.745, .29], [.675, .25]], M.black, .003); stroke('front', [[.70, .425], [.708, .275]], .012, M.gloss, .012); area('front', [[-.028, .650], [.028, .650], [.040, .632], [0, .598], [-.040, .632]], M.copper, .006, false);

  // ---- flank: air outlet behind the front wheel, black sills
  area('side', [[.655, .70], [.60, .72], [.47, .52], [.52, .46], [.625, .50]], M.black, .003); stroke('side', [[.628, .690], [.533, .478]], .012, M.copper, .010); area('side', [[1.72, .505], [1.80, .505], [1.79, .478], [1.715, .478]], M.amber, .004);
  area('side', [[.72, .235], [.66, .155], [.62, .135], [-.86, .145], [-.92, .165], [-.93, .245], [-.80, .222], [.60, .205]], M.black, .012);

  // ---- tail: a dark band with one unbroken light line, diffuser, centre exhausts
  area('back', [[0, .822], [.56, .815], [.765, .785], [.785, .70], [.70, .675], [0, .675]], M.gloss, .004); stroke('back', curve([[0, .770], [.55, .764], [.735, .740], [.752, .712]]), .016, M.red, .009); stroke('back', [[.60, .715], [.725, .705]], .022, M.red, .008); stroke('back', [[.44, .715], [.555, .715]], .018, M.white, .007);
  area('back', [[0, .475], [.50, .475], [.60, .43], [.655, .345], [0, .325]], M.black, .004); area('back', [[-.20, .655], [.20, .655], [.20, .555], [-.20, .555]], M.black, .005, false); area('back', [[-.185, .645], [.185, .645], [.185, .565], [-.185, .565]], mat(0xe9e4d4, .6, 0), .010, false);
  const pipe = (x) => { add(new T.CylinderGeometry(.052, .052, .16, 22, 1, true).rotateX(Math.PI / 2).translate(x, .392, -2.185), M.steel); add(new T.RingGeometry(.040, .054, 22).rotateY(Math.PI).translate(x, .392, -2.266), M.steel); add(new T.CircleGeometry(.041, 18).rotateY(Math.PI).translate(x, .392, -2.225), M.black); }; pipe(.085); pipe(-.085);
  for (const x of [-.46, -.28, .28, .46]) add(new T.BoxGeometry(.012, .13, .30).translate(x, .30, -2.03), M.gloss);
  { const rows = []; for (let i = 0; i <= 24; i++) { const x = .735 * i / 24, k = x / .735, y = (maps.top(x, -1.96) ?? .9) - .014, up = .072 * (1 - k ** 3.2) + .003; rows.push([[x, y, -1.93 + .1 * k * k], [x, y + up * .45, -2.05 + .1 * k * k], [x, y + up, -2.185 + .13 * k * k], [x, y + up - .016, -2.192 + .13 * k * k], [x, y - .05, -2.13 + .1 * k * k]]); } skin(rows, M.paint); } // ducktail
  { const s = new T.Shape([[-.70, 1.86], [-.62, 2.02], [-.30, 2.165], [0, 2.195], [.30, 2.165], [.62, 2.02], [.70, 1.86]].map(p => new T.Vector2(...p))); add(new T.ExtrudeGeometry(s, { depth: .016, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, .165, 0), M.rubber); } // splitter

  // ---- arches, liners, floor, mirrors
  for (const [x, wz] of [WHEELS[0], WHEELS[2]]) {
    const rim = []; for (let i = 0; i <= 40; i++) { const a = -.36 + (Math.PI + .72) * i / 40, z = wz + Math.cos(a) * (ARCH + .004), y = WY + Math.sin(a) * (ARCH + .004), d = maps.side(z, Math.max(y, .15)); if (y > .15 && d) rim.push(new T.Vector3(d - .004, y, z)); }
    both(new T.TubeGeometry(new T.CatmullRomCurve3(rim), 60, .0085, 6), M.paint); const c = new T.CylinderGeometry(ARCH, ARCH, .42, 30, 1, true, -.45, Math.PI + .9).rotateZ(Math.PI / 2).translate(x - .13, WY, wz); both(c, M.black); both(new T.CircleGeometry(ARCH, 30, -.45, Math.PI + .9).rotateY(Math.PI / 2).translate(x - .33, WY, wz), M.black); }
  add(new T.BoxGeometry(1.0, .02, 3.9).translate(0, .175, -.05), M.black);
  { const g = new T.SphereGeometry(1, 20, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, .925 + x * .092, .975 + y * .056 * (1 - .2 * x), .50 + (z < 0 ? z * .02 : z * .10)); } g.computeVertexNormals(); both(g, M.paint); both(new T.BoxGeometry(.15, .018, .05).rotateZ(.35).translate(.83, .935, .52), M.gloss); both(new T.CircleGeometry(1, 20).scale(.080, .046, 1).rotateY(Math.PI).translate(.927, .975, .4785), M.steel); }
  flush(bins, root, 'Kaze');

  // ---- wheels: seven swept twin spokes in copper. The name is the slot cars.js looks for.
  const lathe = pts => new T.LatheGeometry(pts.map(([r, x]) => new T.Vector2(r, x)), 44).rotateZ(-Math.PI / 2);
  WHEELS.forEach(([x, z], i) => { const w = new T.Group(), s = Math.sign(x), bin = new Map(), W = i > 1 ? .128 : .118; w.name = ['Front L', 'Front R', 'Rear L', 'Rear R'][i] + ' | 10 spoke'; w.position.set(x, R, z);
    const put = (g, m) => { if (s < 0) g.rotateY(Math.PI); add(g, m, bin); };
    put(lathe([[.262, -W], [.34, -W * 1.0], [R - .008, -W * .82], [R, -W * .55], [R, W * .55], [R - .008, W * .82], [.34, W], [.268, W * .97], [.262, W * .86]]), M.rubber); for (const g of [-.045, 0, .045]) put(lathe([[R + .0006, g - .006], [R + .0006, g + .006]]), M.black);
    put(lathe([[.268, W * .97], [.274, W * .90], [.258, W * .84], [.246, W * .35], [.240, -W * .9]]), M.copper); put(lathe([[.240, -W * .9], [.246, W * .35], [.258, W * .84]]).scale(1, .995, .995), M.black);
    for (let k = 0; k < 7; k++) for (const e of [-1, 1]) { const g = new T.BoxGeometry(.030, .205, .021, 1, 5, 1), p = g.attributes.position; for (let n = 0; n < p.count; n++) { const t = p.getY(n) / .205 + .5, r = .052 + .205 * t; p.setXYZ(n, p.getX(n) * (1 - .25 * t) + W * (.62 + .24 * t * t), r, p.getZ(n) * (1.25 - .3 * t) + e * (.012 + .030 * t) + .05 * t * t); } g.rotateX(k / 7 * Math.PI * 2); g.computeVertexNormals(); put(g, M.copper); }
    put(new T.CylinderGeometry(.062, .066, .035, 24).rotateZ(Math.PI / 2).translate(W * .62, 0, 0), M.copper); put(new T.CylinderGeometry(.027, .030, .02, 18).rotateZ(Math.PI / 2).translate(W * .62 + .022, 0, 0), M.gloss); for (let k = 0; k < 5; k++) put(new T.CylinderGeometry(.0085, .0085, .014, 8).rotateZ(Math.PI / 2).translate(W * .62 + .02, Math.cos(k * 1.2566) * .045, Math.sin(k * 1.2566) * .045), M.steel);
    put(new T.CylinderGeometry(.192, .192, .024, 40).rotateZ(Math.PI / 2).translate(W * .12, 0, 0), M.steel); flush(bin, w, 'Wheel'); root.add(w);
    const cal = new T.Mesh(new T.CylinderGeometry(.212, .212, .07, 16, 1, false, .5, 1.1).rotateZ(Math.PI / 2).translate(x + s * W * .12, R, z), M.black); cal.name = 'Caliper'; root.add(cal); });
  root.name = 'Kaze'; return root;
}
