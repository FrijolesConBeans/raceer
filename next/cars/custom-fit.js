// Where bolt-on parts meet each car. The few numbers here say where to look; the shapes themselves (outline of the bumpers, line of
// the sills, height of the boot lid) are read off the car's own triangles, once per car, so parts follow the body they sit on.
import { loose, partsOf } from './custom-parts.js';

// front, rear: [bottom of the bumper, where the wheel arch cuts it off]. sill: [bottom, front end, back end]. deck: half width a lip may
// use. out: the diffuser's [half width, height of its back edge]. edge, over: only for the Suzume, whose spoiler sits on the roof.
export const SHAPE = {
  kaze: { front: [.190, 1.60], rear: [.300, -1.77], sill: [.135, .70, -.88], deck: .74, out: [.62, .300] },
  suzume: { front: [.215, 1.45], rear: [.300, -1.83], sill: [.150, .62, -1.02], deck: .56, out: [.60, .235], edge: -1.52, over: .13 },
  tsubame: { front: [.165, 1.90], rear: [.300, -1.50], sill: [.120, 1.09, -.68], deck: .70, out: [.62, .300] },
  gt: { front: [.155, 1.62], rear: [.190, -1.79], sill: [.130, .73, -.93], deck: .74, out: [.37, .185] },
  c5: { front: [.150, 1.76], rear: [.185, -1.74], sill: [.140, .93, -.92], deck: .80, out: [.66, .150] },
  a80: { front: [.130, 1.62], rear: [.185, -1.76], sill: [.130, .82, -.90], deck: .74, out: [.53, .185] },
  m4: { front: [.150, 1.82], rear: [.190, -1.76], sill: [.135, 1.00, -.99], deck: .74, out: [.60, .195] },
  svj: { front: [.135, 1.76], rear: [.190, -1.80], sill: [.135, .94, -.93], deck: .78, out: [.76, .200] },
};
for (const [id, front, back, half] of [['kaze', 2.2, -2.2, .90], ['suzume', 1.95, -2.0, .88], ['tsubame', 2.2, -2.15, .92], ['gt', 2.13, -2.13, .95], ['c5', 2.28, -2.22, .88], ['a80', 2.25, -2.23, .90], ['m4', 2.35, -2.3, .90], ['svj', 2.4, -2.33, .98]])
  Object.assign(SHAPE[id], { front0: front, back0: back, half, tube: [half - .10, SHAPE[id].sill[0] + .012, SHAPE[id].sill[2] + .05, SHAPE[id].sill[1] - .05] });

// Factory pieces that make way for a new one: whole loose parts inside a box, by the slot that replaces them.
export const FACTORY_PARTS = {
  kaze: { spoiler: [[-.75, .85, -2.21, .75, 1.05, -1.82]], splitter: [[-.71, .14, 1.85, .71, .17, 2.21]], diffuser: [[-.48, .22, -2.2, .48, .38, -1.86]] },
  suzume: { spoiler: [[-.7, 1.34, -1.88, .7, 1.5, -1.39]], splitter: [[-.68, .16, 1.72, .68, .19, 2.0]], skirts: [[-.91, .09, .56, .91, .34, .6]], diffuser: [[-.91, .09, -1.96, .91, .34, -1.92]] },
  tsubame: { spoiler: [[-.81, .81, -2.22, .81, 1.0, -1.81]], splitter: [[-.72, .11, 1.95, .72, .23, 2.24, /black/]], diffuser: [[-.54, .24, -2.15, .54, .41, -1.88]] },
  gt: { spoiler: [[-.72, .945, -2.16, .72, 1.2, -1.75]] },
  c5: {},
  a80: { spoiler: [[-.82, .84, -2.18, .82, 1.23, -1.66, /Quicksilver/]], splitter: [[-.91, .085, 1.58, .91, .21, 2.32, /Quicksilver|Carbon satin/]], skirts: [[-.97, .10, -.94, .97, .26, .85]] },
  m4: { spoiler: [[-.83, .97, -2.24, .83, 1.24, -1.89]], splitter: [[-.93, .10, 1.79, .93, .145, 2.4]], skirts: [[-.94, .12, -1.02, .94, .18, 1.04]], diffuser: [[-.5, .12, -2.2, .5, .25, -1.93]] },
  svj: { spoiler: [[-.9, .8, -2.33, .9, 1.11, -1.84, /Carbon aero/]], splitter: [[-.97, .09, 1.71, .97, .14, 2.45], [-.51, .10, 2.33, .51, .24, 2.48], [-1, .12, 1.75, 1, .29, 2.06, /Carbon aero/]], skirts: [[-1.07, .11, -.97, 1.07, .21, .99]], diffuser: [[-.76, .11, -2.33, .76, .32, -1.82, /Carbon aero/]] },
};

// Number plates: middle of the plate on the car, how far the top leans in (degrees), and the factory plate it replaces.
export const PLATES = {
  kaze: [{ at: [0, .600, -2.206], hide: [-.2, .55, -2.21, .2, .65, -2.18] }],
  suzume: [{ at: [0, .560, -2.022], hide: [-.2, .48, -2.03, .2, .61, -1.99] }],
  tsubame: [{ at: [0, .512, -2.172], hide: [-.2, .43, -2.18, .2, .56, -2.14] }],
  gt: [{ at: [0, .537, -2.120], hide: [-.23, .45, -2.13, .23, .62, -2.10] }, { at: [0, .43, 2.165] }],
  c5: [{ at: [0, .548, -2.219], hide: [-.18, .46, -2.215, .18, .625, -2.195] }],
  a80: [{ at: [0, .495, -2.207], hide: [-.17, .42, -2.21, .17, .57, -2.18] }],
  m4: [{ at: [0, .640, -2.350], hide: [-.25, .58, -2.36, .25, .71, -2.32] }, { at: [0, .405, 2.362], hide: [-.27, .32, 2.33, .27, .45, 2.37] }],
  svj: [{ at: [0, .268, -2.342], hide: [-.23, .19, -2.336, .23, .34, -2.30] }],
};

// ---- Reading the car's shape.
const seen = new Map(), BINS = 30;
export function shape(S) {
  const key = S.id + (S.lite ? ' lite' : ''); if (seen.has(key)) return seen.get(key);
  const H = SHAPE[S.id], [fy, fz] = H.front, [ry, rz] = H.rear, [sy, s1, s0] = H.sill, boxes = Object.values(FACTORY_PARTS[S.id]).flat();
  const nose = new Float32Array(BINS + 1), tail = new Float32Array(BINS + 1), chin = new Float32Array(BINS + 1), sill = new Float32Array(41), GX = 22, GZ = 60, z0 = H.back0 - .1, deck = new Float32Array(GX * GZ).fill(-1);
  const polar = (list, x, z) => { const a = Math.atan2(Math.abs(x), Math.max(0, z)) / (Math.PI / 2) * BINS, r = Math.hypot(x, z); if (z > -.01) { const i = Math.round(a); list[i] = Math.max(list[i], r); } };
  const touch = (x, y, z) => {
    const ax = Math.abs(x); if (y >= fy && y <= fy + .075) polar(nose, ax, z - fz); if (y >= ry && y <= ry + .075) polar(tail, ax, rz - z); if (y > .28 && y < .36) polar(chin, ax, z - fz);
    if (y >= sy && y <= sy + .085 && z > s0 - .03 && z < s1 + .03) { const i = Math.round((z - s0) / (s1 - s0) * 40); if (i >= 0 && i <= 40) sill[i] = Math.max(sill[i], ax); }
  };
  for (const mesh of S.body.children) {
    if (!mesh.isMesh || mesh.userData.custom || !mesh.geometry.attributes.normal) continue; const g = mesh.geometry, p = g.attributes.position, I = ('whole' in mesh.userData ? mesh.userData.whole : g.index)?.array, n = I ? I.length : p.count;
    const gone = boxes.map(b => loose(mesh, b[6] || /./, b)).filter(Boolean);
    for (let t = 0; t < n; t += 3) {
      if (gone.some(h => h[t / 3])) continue; const [a, b, c] = [0, 1, 2].map(k => { const i = I ? I[t + k] : t + k; return [p.getX(i), p.getY(i), p.getZ(i)]; }), low = Math.min(a[1], b[1], c[1]), back = Math.min(a[2], b[2], c[2]);
      if (low < .37) { const steps = Math.min(60, Math.ceil(Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])) / .015) + 1);
        for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) { const u = i / steps, v = j / steps, w = 1 - u - v; touch(a[0] * u + b[0] * v + c[0] * w, a[1] * u + b[1] * v + c[1] * w, a[2] * u + b[2] * v + c[2] * w); } }
      if (back < z0 + GZ * .015 && Math.max(a[1], b[1], c[1]) > .6) { // heights seen from above, on a grid of 5 by 1.5 cm
        const den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(den) < 1e-9) continue;
        for (let i = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) / .05 - 1e-4)); i <= Math.min(GX - 1, Math.floor(Math.max(a[0], b[0], c[0]) / .05 + 1e-4)); i++) for (let j = Math.max(0, Math.ceil((back - z0) / .015)); j <= Math.min(GZ - 1, Math.floor((Math.max(a[2], b[2], c[2]) - z0) / .015)); j++) {
          const x = i * .05, z = z0 + j * .015, u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / den, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / den; if (u < -.001 || v < -.001 || u + v > 1.001) continue;
          deck[i * GZ + j] = Math.max(deck[i * GZ + j], u * a[1] + v * b[1] + (1 - u - v) * c[1]); } }
    }
  }
  const smooth = (list, times) => { const a = Array.from(list); for (let i = 1; i < a.length; i++) if (!a[i]) a[i] = a[i - 1]; for (let k = 0; k < times; k++) { const w = a.slice(); for (let i = 0; i < a.length; i++) a[i] = (w[Math.max(0, i - 1)] + 2 * w[i] + w[Math.min(a.length - 1, i + 1)]) / 4; } return a; };
  const outline = (list, zc, dir) => smooth(list, 3).slice(0, -1).map((r, i) => { const a = i / BINS * Math.PI / 2; return [Math.sin(a) * r, zc + dir * Math.cos(a) * r]; });
  // Height of the body at (x, z). Past the edge of the boot it carries on from the last place that had one.
  const top = (x, z) => { const u = Math.min(GX - 1.001, Math.abs(x) / .05), v = Math.min(GZ - 1.001, Math.max(0, (z - z0) / .015)), i = Math.floor(u), at = (q, w) => { let j = Math.floor(w), f = w - j; const read = k => { while (k < GZ - 1 && deck[q * GZ + k] < 0) k++; return deck[q * GZ + k]; }; return read(j) * (1 - f) + read(Math.min(GZ - 1, j + 1)) * f; }; return at(i, v) * (1 - u + i) + at(i + 1, v) * (u - i); };
  // The edge of the boot: coming from behind, the first place near the top of the tail that lies flat for a while.
  const lid = Math.max(...[0, .2, .4].map(x => top(x, H.back0 + .22))) - .16, flat = (x, z) => { const y = top(x, z); return deck[Math.round(x / .05) * GZ + Math.max(0, Math.round((z - z0) / .015))] > lid && top(x, z + .03) - y < .017 && top(x, z + .06) - y < .034; };
  const edge = smooth(Array.from({ length: 21 }, (_, i) => { const x = i / 20 * H.deck; if (H.edge) return H.edge + .10 * (x / H.deck) ** 2; let z = H.back0 - .06; while (z < H.back0 + .5 && !flat(x, z)) z += .008; return z; }), 8);
  const even = (f, half, n) => { const a = Array.from({ length: n + 1 }, (_, i) => f(i / n * half)), m = [a[2], a[1], ...a]; return smooth(m, 6).slice(2); }; // a height along the car's width, without the small steps of the grid
  const out = { even, nose: outline(nose, fz, 1), tail: outline(tail, rz, -1), chin: outline(chin, fz, 1), sill: smooth(sill, 2).map((x, i) => [x, s0 + (s1 - s0) * i / 40]), top, edge: x => { const u = Math.min(19.999, Math.abs(x) / H.deck * 20), i = Math.floor(u); return edge[i] * (1 - u + i) + edge[i + 1] * (u - i); } };
  seen.set(key, out); return out;
}
export { partsOf };
