// Walls, floors and ceilings, painted by code once per visit so there is nothing to download. Each surface is a colour picture and a relief picture (its fourth channel is roughness).
import * as THREE from "three";

const N = matchMedia("(pointer: coarse)").matches ? 512 : 1024;
let r = 17; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
const layers = new Map<string, Float32Array>();
/** Smooth random hills that tile, nx by ny of them across the picture. */
function hills(nx: number, ny = nx) {
  const name = `${nx},${ny}`, had = layers.get(name); if (had) return had;
  const g = Float32Array.from({ length: nx * ny }, rnd), out = new Float32Array(N * N), X0 = new Int32Array(N), X1 = new Int32Array(N), F = new Float32Array(N);
  for (let x = 0; x < N; x++) { const u = (x / N) * nx, i = Math.floor(u), f = u - i; X0[x] = i % nx; X1[x] = (i + 1) % nx; F[x] = f * f * (3 - 2 * f); }
  for (let y = 0; y < N; y++) { const v = (y / N) * ny, j = Math.floor(v), f = v - j, k = f * f * (3 - 2 * f), a = (j % ny) * nx, b = ((j + 1) % ny) * nx; for (let x = 0; x < N; x++) { const p = g[a + X0[x]], q = g[b + X0[x]], s = p + (g[a + X1[x]] - p) * F[x], t = q + (g[b + X1[x]] - q) * F[x]; out[y * N + x] = s + (t - s) * k; } }
  layers.set(name, out); return out;
}
const step = (a: number, b: number, x: number) => { const t = x < a ? 0 : x > b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
/** Thin wandering lines: where two sets of hills cross. */
const crack = (a: number, b: number, w: number, jag = 0) => { const d = Math.abs(a - b + jag); return d < w ? 1 - d / w : 0; };

type Dot = { r: number; g: number; b: number; h: number; rough: number };
type Paint = (x: number, y: number, k: number, d: Dot) => void; // x, y from 0 to 1
type Recipe = { metres: number; relief: number; make: () => Paint };
const grey = (d: Dot, v: number, warm = 1) => { d.r = v * (1 + 0.025 * warm); d.g = v; d.b = v * (1 - 0.055 * warm); };

const RECIPES: Record<string, Recipe> = {
  // poured concrete: board marks, tie holes, water streaks
  concrete: { metres: 3, relief: 5, make: () => { const a = hills(5), b = hills(17), c = hills(61), f = hills(190), s = hills(34, 3), m = hills(9), e = hills(8); return (x, y, k, d) => {
    const seam = Math.min(Math.abs(((y * 5) % 1) - 0.5), 0.5) > 0.492 ? 1 : 0, hx = (x * 2) % 1, hy = (y * 2.5) % 1, hole = Math.hypot((hx - 0.5) / 2, (hy - 0.5) / 2.5) * 3, pit = step(0.8, 0.88, f[k]) * step(0.45, 0.7, c[k]), line = crack(m[k], e[k], 0.007, (c[k] - 0.5) * 0.12 + (f[k] - 0.5) * 0.02) * step(0.6, 0.74, a[k]);
    const streak = step(0.6, 0.95, s[k]) * b[k]; let v = 118 + a[k] * 34 + b[k] * 26 + c[k] * 14 + (f[k] - 0.5) * 16 - streak * 38; v *= 1 - seam * 0.3; if (hole < 0.03) v *= 0.35; else if (hole < 0.036) v *= 0.75; v *= 1 - pit * 0.4 - line * 0.55;
    grey(d, v, 0.6 + b[k]); d.h = c[k] * 0.25 + f[k] * 0.25 + b[k] * 0.3 - seam * 0.9 - pit * 0.9 - line - (hole < 0.03 ? 2 : 0) + ((Math.floor(y * 5) * 0.37) % 1) * 0.3; d.rough = 0.88 + f[k] * 0.1; }; } },
  // painted plaster over concrete: roller marks, chips down to grey, drips
  paint: { metres: 3, relief: 3.2, make: () => { const a = hills(4), b = hills(15), c = hills(47), f = hills(150), s = hills(40, 4), w = hills(23), q = hills(26); return (_x, _y, k, d) => {
    const where = c[k] * 0.35 + b[k] * 0.35 + a[k] * 0.3 + (f[k] - 0.5) * 0.12, chip = step(0.7, 0.715, where), rim = step(0.67, 0.7, where) * (1 - chip), run = step(0.66, 0.95, s[k]) * a[k], line = crack(w[k], q[k], 0.008, (c[k] - 0.5) * 0.1 + (f[k] - 0.5) * 0.02) * step(0.58, 0.72, a[k]);
    let v = 176 + a[k] * 20 + (f[k] - 0.5) * 9 - run * 42 - b[k] * 16; if (chip > 0.5) v = 98 + f[k] * 34; v *= 1 - rim * 0.12 - line * 0.5; grey(d, v, 1.4 + run); d.h = 0.7 * (1 - chip) + f[k] * 0.16 - line * 0.8 + rim * 0.12; d.rough = chip > 0.5 ? 0.95 : 0.55 + f[k] * 0.12 + run * 0.2; }; } },
  plaster: { metres: 3, relief: 2.6, make: () => { const a = hills(4), b = hills(13), c = hills(43), f = hills(170), s = hills(28, 3), w = hills(12), q = hills(14), z = hills(31); return (_x, _y, k, d) => {
    const chip = step(0.725, 0.74, c[k] * 0.35 + b[k] * 0.35 + a[k] * 0.3 + (f[k] - 0.5) * 0.1), run = step(0.62, 0.95, s[k]) * a[k], line = crack(w[k], q[k], 0.008, (c[k] - 0.5) * 0.1 + (f[k] - 0.5) * 0.02) * step(0.58, 0.72, a[k]), mould = step(0.62, 0.85, z[k] * 0.5 + b[k] * 0.5) * f[k];
    let v = 186 + a[k] * 18 + (f[k] - 0.5) * 8 - run * 36 - b[k] * 14; if (chip > 0.5) v = 128 + f[k] * 30; v *= 1 - line * 0.55 - mould * 0.3; grey(d, v, 1.5 + run * 2); d.h = 0.8 * (1 - chip) + f[k] * 0.2 - line * 0.9; d.rough = 0.72 + f[k] * 0.12; }; } },
  // old brick, whitewashed long ago
  brick: { metres: 2.4, relief: 7, make: () => { const a = hills(5), b = hills(19), c = hills(71), f = hills(210), wob = hills(13), tone = Float32Array.from({ length: 1000 }, rnd); return (x, y, k, d) => {
    const row = Math.floor(y * 30), u = x * 10 + (row % 2) * 0.5 + (wob[k] - 0.5) * 0.06, col = ((Math.floor(u) % 10) + 10) % 10, fx = u - Math.floor(u), fy = y * 30 - row + (wob[k] - 0.5) * 0.12, edge = Math.min(fx * 2.9, (1 - fx) * 2.9, fy, 1 - fy), body = step(0.05, 0.13, edge + (c[k] - 0.5) * 0.06), t = tone[row * 10 + col], wash = 0.35 + 0.65 * step(0.3, 0.75, a[k] * 0.35 + b[k] * 0.3 + c[k] * 0.35 + (t - 0.5) * 0.25);
    const br = 112 + t * 46 + (c[k] - 0.5) * 40, mortar = 116 + f[k] * 34; const w = wash * (0.62 + 0.3 * f[k]);
    d.r = (body ? br * 1.0 : mortar) * (1 - w) + 146 * w; d.g = (body ? br * 0.77 : mortar * 0.96) * (1 - w) + 141 * w; d.b = (body ? br * 0.66 : mortar * 0.88) * (1 - w) + 128 * w; const dirt = 0.72 + a[k] * 0.4; d.r *= dirt; d.g *= dirt; d.b *= dirt;
    d.h = body * 0.85 + c[k] * 0.25 + f[k] * 0.2 + t * 0.12; d.rough = 0.88 + f[k] * 0.1; }; } },
  // glazed wall tiles, some cracked, a few missing
  tile: { metres: 2.4, relief: 4.5, make: () => { const a = hills(4), b = hills(21), f = hills(180), s = hills(32, 3), w = hills(10), q = hills(12), tone = Float32Array.from({ length: 256 }, rnd); return (x, y, k, d) => {
    const u = x * 16, v = y * 16, i = Math.floor(u), j = Math.floor(v), t = tone[(j * 16 + i) & 255], fx = u - i, fy = v - j, e = Math.min(fx, 1 - fx, fy, 1 - fy), body = step(0.018, 0.04, e), gone = t > 0.985, line = crack(w[k], q[k], 0.006) * step(0.5, 0.66, a[k]), run = step(0.62, 0.95, s[k]) * a[k], grime = step(0.4, 0.75, b[k] * 0.6 + a[k] * 0.4);
    if (gone && body) { grey(d, 104 + f[k] * 50, 1); d.h = f[k] * 0.5; d.rough = 0.95; return; }
    let g = body ? 190 + t * 20 + (t > 0.9 ? -26 : 0) : 96 + f[k] * 26; g *= 1 - run * 0.3 - line * 0.55 - grime * 0.13 * (1 + (1 - step(0, 0.12, e))); grey(d, g, 1 + run * 4 + grime); d.b *= 1 - 0.0 * t; d.h = body * (0.9 + step(0.04, 0.12, e) * 0.12 + (t - 0.5) * 0.12) - line * 0.6 + f[k] * 0.03; d.rough = body ? 0.2 + grime * 0.3 + run * 0.25 : 0.9; }; } },
  // small floor tiles in two greys, worn dull where people walked
  floortile: { metres: 2.4, relief: 4, make: () => { const a = hills(5), b = hills(17), c = hills(59), f = hills(190), w = hills(9), q = hills(11), tone = Float32Array.from({ length: 256 }, rnd); return (x, y, k, d) => {
    const u = x * 12, v = y * 12, i = Math.floor(u), j = Math.floor(v), t = tone[(j * 12 + i) & 255], fx = u - i, fy = v - j, e = Math.min(fx, 1 - fx, fy, 1 - fy), body = step(0.016, 0.036, e), dark = (i + j) % 2, line = crack(w[k], q[k], 0.007) * step(0.45, 0.62, a[k]), dirt = step(0.3, 0.8, b[k] * 0.5 + c[k] * 0.25 + a[k] * 0.25);
    if (t > 0.988 && body) { grey(d, 92 + f[k] * 46, 1); d.h = f[k] * 0.4; d.rough = 0.95; return; }
    let g = body ? (dark ? 112 : 158) + t * 16 : 66 + f[k] * 20; g *= 1 - dirt * 0.34 - line * 0.5; g += (f[k] - 0.5) * 8; grey(d, g, 1 + dirt); d.h = body * (0.8 + (t - 0.5) * 0.2) - line * 0.6 + f[k] * 0.04; d.rough = body ? 0.3 + dirt * 0.4 : 0.92; }; } },
  terrazzo: { metres: 2, relief: 1.6, make: () => { const a = hills(4), b = hills(16), s1 = hills(97), s2 = hills(83), s3 = hills(120), f = hills(200), w = hills(7), q = hills(9); return (x, y, k, d) => {
    const joint = Math.min(Math.abs(((x + 0.25) % 0.5) - 0.25), Math.abs(((y + 0.25) % 0.5) - 0.25)) < 0.002, line = crack(w[k], q[k], 0.005) * step(0.5, 0.65, a[k]), dirt = step(0.35, 0.8, b[k] * 0.6 + a[k] * 0.4);
    d.r = 150; d.g = 144; d.b = 130; if (s1[k] > 0.7) { d.r = 92; d.g = 84; d.b = 74; } else if (s2[k] > 0.72) { d.r = 196; d.g = 190; d.b = 176; } else if (s3[k] > 0.76) { d.r = 128; d.g = 76; d.b = 58; } if (joint) { d.r = 128; d.g = 104; d.b = 60; }
    const m = (0.8 + a[k] * 0.25) * (1 - dirt * 0.32 - line * 0.55); d.r *= m; d.g *= m; d.b *= m; d.h = 0.5 - line - (joint ? 0.1 : 0) + f[k] * 0.05; d.rough = 0.22 + dirt * 0.45; }; } },
  // sheet floor covering: scuffs, seams, a torn patch here and there
  lino: { metres: 3, relief: 2.4, make: () => { const a = hills(4), b = hills(14), c = hills(53), f = hills(160), s1 = hills(120, 6), s2 = hills(7, 110), w = hills(8), q = hills(9); return (x, _y, k, d) => {
    const seam = Math.abs(((x + 0.25) % 0.5) - 0.25) < 0.0016 ? 1 : 0, scuff = Math.max(step(0.8, 0.98, s1[k]), step(0.8, 0.98, s2[k])) * b[k], tear = step(0.755, 0.765, b[k] * 0.6 + c[k] * 0.4), dirt = step(0.35, 0.85, a[k] * 0.45 + b[k] * 0.35 + c[k] * 0.2), line = crack(w[k], q[k], 0.004) * step(0.55, 0.7, a[k]);
    let v = 168 + (f[k] > 0.62 ? 14 : 0) - (c[k] > 0.66 ? 12 : 0); v *= 1 - dirt * 0.42 - seam * 0.55 - line * 0.4; v += scuff * 26; if (tear > 0.5) v = 74 + f[k] * 40; grey(d, v, 0.8 + dirt); d.h = 0.6 * (1 - tear) - seam * 0.5 + f[k] * 0.07 - line * 0.4; d.rough = tear > 0.5 ? 0.95 : 0.34 + dirt * 0.35 + scuff * 0.25; }; } },
  // steel plate: raised studs, seams, rust creeping from the edges
  steel: { metres: 2.4, relief: 4, make: () => { const a = hills(5), b = hills(18), c = hills(67), f = hills(210), g = hills(170, 9), g2 = hills(44, 6); return (x, y, k, d) => {
    const u = x * 2, v = y * 2, fx = u % 1, fy = v % 1, e = Math.min(fx, 1 - fx, fy, 1 - fy), seam = e < 0.004 ? 1 : 0, rx = (fx * 8) % 1 - 0.5, ry = (fy * 8) % 1 - 0.5, stud = e < 0.0625 && e > 0.02 ? step(0.17, 0.12, Math.hypot(rx, ry)) : 0, edge = 1 - step(0, 0.1, e), rust = Math.min(1, step(0.62, 0.95, a[k] * 0.35 + b[k] * 0.35 + c[k] * 0.2 + (f[k] - 0.5) * 0.3 + edge * 0.24) * 0.85 + step(0.7, 0.95, g2[k]) * edge * 0.4), worn = step(0.3, 0.7, b[k] * 0.6 + a[k] * 0.4);
    const m = 88 + a[k] * 16 + (g[k] - 0.5) * 13 - worn * 14, z = 0.7 + f[k] * 0.6, q = 1 - seam * 0.6; d.r = (m * (1 - rust) + 62 * z * rust) * q; d.g = (m * 1.01 * (1 - rust) + 44 * z * rust) * q; d.b = (m * (1 - rust) + 33 * z * rust) * q;
    d.h = 0.4 + stud * 0.8 - seam + rust * (f[k] - 0.3) * 0.35; d.rough = 0.42 + rust * 0.5 + (g[k] - 0.5) * 0.12; }; } },
  // wet concrete: the low places hold water
  wet: { metres: 4, relief: 3.6, make: () => { const a = hills(6), b = hills(15), c = hills(57), f = hills(190), m = hills(8), e = hills(9); return (_x, _y, k, d) => {
    const low = a[k] * 0.62 + b[k] * 0.38, pool = step(0.5, 0.42, low), damp = step(0.62, 0.46, low), line = crack(m[k], e[k], 0.007, (c[k] - 0.5) * 0.12) * step(0.55, 0.7, a[k]); let v = 104 + b[k] * 22 + c[k] * 18 + (f[k] - 0.5) * 18; v *= 1 - damp * 0.45 - line * 0.4 * (1 - pool); grey(d, v, 0.5); d.g *= 1 + pool * 0.05; d.h = pool > 0.5 ? 0.3 : 0.32 + (low - 0.42) * 2 + c[k] * 0.3 + f[k] * 0.25 - line * 0.5; d.rough = pool > 0.5 ? 0.05 : 0.9 - damp * 0.55; }; } },
  // suspended ceiling: pin holes, brown rings, a slot of dark between the panels
  ceiltile: { metres: 4.8, relief: 3, make: () => { const a = hills(5), b = hills(18), f = hills(230), g = hills(160), c = hills(47), tone = Float32Array.from({ length: 64 }, rnd), odd = Float32Array.from({ length: 64 }, rnd); return (x, y, k, d) => {
    const u = x * 8, v = y * 8, i = Math.floor(u), j = Math.floor(v), n = j * 8 + i, t = tone[n], fx = u - i, fy = v - j, e = Math.min(fx, 1 - fx, fy, 1 - fy), bar = e < 0.022, pin = (f[k] > 0.76 || g[k] > 0.8) && !bar, gone = odd[n] > 0.965, ring = Math.hypot(fx - 0.35 - t * 0.3, fy - 0.6 + t * 0.2) + (b[k] - 0.5) * 0.22 + (c[k] - 0.5) * 0.08, wet = odd[n] < 0.085 ? step(0.34, 0.26, ring) * 0.35 + step(0.035, 0, Math.abs(ring - 0.31)) * 0.65 : 0;
    if (gone && !bar) { grey(d, 14 + f[k] * 10, 0); d.h = 0; d.rough = 1; return; }
    let m = bar ? 176 : 178 + t * 12 + a[k] * 10 - b[k] * 10; if (pin) m *= 0.72; if (e < 0.03 && !bar) m *= 0.6; grey(d, m, 0.9); d.r *= 1 - wet * 0.1; d.g *= 1 - wet * 0.19; d.b *= 1 - wet * 0.33; d.h = bar ? 0.9 : 0.6 - (pin ? 0.4 : 0) + (t - 0.5) * 0.4; d.rough = 0.92; }; } },
};

export type Surface = { colour: THREE.Texture; relief: THREE.Texture; metres: number };
const done = new Map<string, Surface>();
export function surface(name: string): Surface {
  const had = done.get(name); if (had) return had;
  const { metres, relief, make } = RECIPES[name] ?? RECIPES.concrete, paint = make(), C = new Uint8Array(N * N * 4), R = new Uint8Array(N * N * 4), H = new Float32Array(N * N), d: Dot = { r: 0, g: 0, b: 0, h: 0, rough: 1 };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = y * N + x, i = k * 4; paint(x / N, y / N, k, d); C[i] = d.r < 0 ? 0 : d.r > 255 ? 255 : d.r; C[i + 1] = d.g < 0 ? 0 : d.g > 255 ? 255 : d.g; C[i + 2] = d.b < 0 ? 0 : d.b > 255 ? 255 : d.b; C[i + 3] = 255; H[k] = d.h; R[i + 3] = Math.max(8, Math.min(255, d.rough * 255)); }
  const s = (relief * N) / 1024;
  for (let y = 0; y < N; y++) { const up = ((y + 1) % N) * N, dn = ((y + N - 1) % N) * N; for (let x = 0; x < N; x++) { const nx = (H[y * N + ((x + N - 1) % N)] - H[y * N + ((x + 1) % N)]) * s, ny = (H[dn + x] - H[up + x]) * s, l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1), i = (y * N + x) * 4; R[i] = nx * l + 127.5; R[i + 1] = ny * l + 127.5; R[i + 2] = l + 127.5; } }
  const tex = (data: Uint8Array<ArrayBuffer>, srgb: boolean) => { const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const out = { colour: tex(C, true), relief: tex(R, false), metres }; done.set(name, out); return out;
}
/** Random blotches at three sizes, for wear on furniture and to stop big walls looking stamped. */
let blots: THREE.Texture | null = null;
export function dirt() {
  if (blots) return blots; const a = hills(23), b = hills(71), c = hills(9), e = hills(31), n = N, D = new Uint8Array(n * n * 4); for (let k = 0; k < n * n; k++) { D[k * 4] = 255 * (a[k] * 0.55 + b[k] * 0.45); D[k * 4 + 1] = 255 * b[k]; D[k * 4 + 2] = 255 * (c[k] * 0.55 + e[k] * 0.45); D[k * 4 + 3] = 255; }
  blots = new THREE.DataTexture(D, n, n, THREE.RGBAFormat); blots.wrapS = blots.wrapT = THREE.RepeatWrapping; blots.magFilter = THREE.LinearFilter; blots.minFilter = THREE.LinearMipmapLinearFilter; blots.generateMipmaps = true; blots.needsUpdate = true; return blots;
}

/** Stains and marks, four by four on one see-through picture. Rows: water runs, patches, cracks, painted marks. */
let marks: THREE.CanvasTexture | null = null;
export function decals() {
  if (marks) return marks; const c = document.createElement("canvas"), S = 256; c.width = c.height = S * 4; const g = c.getContext("2d")!; r = 91;
  const cell = (i: number, j: number, draw: () => void) => { g.save(); g.beginPath(); g.rect(i * S, j * S, S, S); g.clip(); g.translate(i * S, j * S); draw(); g.restore(); };
  for (let i = 0; i < 4; i++) {
    cell(i, 0, () => { for (let n = 0; n < 34; n++) { const x = 40 + rnd() * 176, h = 40 + rnd() ** 1.6 * 200, w = 2 + rnd() * 11, l = g.createLinearGradient(0, 0, 0, h), t = i % 2 ? "72,40,18" : "24,22,16"; l.addColorStop(0, `rgba(${t},${0.1 + rnd() * 0.24})`); l.addColorStop(0.6, `rgba(${t},${0.05 + rnd() * 0.1})`); l.addColorStop(1, `rgba(${t},0)`); g.fillStyle = l; g.beginPath(); g.moveTo(x - w / 2, 0); g.lineTo(x + w / 2, 0); g.lineTo(x + w * 0.3 + rnd() * 3, h); g.lineTo(x - w * 0.3, h); g.fill(); } });
    // Damp: ragged, faint, a little darker at the rim. Cut from the hills so no two edges are round
    { const p = g.createImageData(S, S), big = hills(11 + i * 2), mid = hills(38 + i * 5), fine = hills(120), t = [[34, 29, 21], [58, 40, 24], [30, 32, 24], [26, 24, 22]][i], m = N / S; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = Math.floor(y * m * 0.55 + i * 90 * (N / 1024)) % N * N + Math.floor(x * m * 0.55 + i * 170 * (N / 1024)) % N, far = Math.hypot(x / S - 0.5, y / S - 0.5) * 2, v = big[k] * 0.55 + mid[k] * 0.3 + fine[k] * 0.15 + 0.42 - far * 0.8, a = step(0.44, 0.52, v) * 0.13 + step(0.1, 0, Math.abs(v - 0.47)) * 0.1 + step(0.55, 0.8, v) * 0.1, q = (y * S + x) * 4; p.data[q] = t[0]; p.data[q + 1] = t[1]; p.data[q + 2] = t[2]; p.data[q + 3] = far > 0.99 ? 0 : a * 255 * step(1, 0.85, far); } g.putImageData(p, i * S, S); }
    cell(i, 2, () => { g.lineCap = "round"; const run = (x: number, y: number, a: number, w: number, n: number) => { for (let q = 0; q < n && w > 0.4; q++) { const l = 8 + rnd() * 16, nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; g.lineWidth = w; g.strokeStyle = "rgba(14,12,10,0.75)"; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); g.lineWidth = w * 0.6; g.strokeStyle = "rgba(210,200,180,0.12)"; g.beginPath(); g.moveTo(x + 1.5, y + 1.5); g.lineTo(nx + 1.5, ny + 1.5); g.stroke(); x = nx; y = ny; a += (rnd() - 0.5) * 1.1; w *= 0.96; if (rnd() < 0.16) run(x, y, a + (rnd() < 0.5 ? 0.9 : -0.9), w * 0.6, n >> 1); } }; run(20 + rnd() * 40, 40 + rnd() * 170, (rnd() - 0.5) * 0.9, 2.6, 17); });
  }
  const worn = (n: number) => { g.globalCompositeOperation = "destination-out"; for (let i = 0; i < n; i++) { g.globalAlpha = 0.25 + rnd() * 0.75; g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 1 + rnd() * 6, 1 + rnd() * 2.4, rnd() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; };
  cell(0, 3, () => { for (let x = -S; x < S * 2; x += 64) { g.fillStyle = "rgba(196,150,34,0.9)"; g.beginPath(); g.moveTo(x, S); g.lineTo(x + 32, S); g.lineTo(x + 32 + S, 0); g.lineTo(x + S, 0); g.fill(); g.fillStyle = "rgba(18,17,16,0.88)"; g.beginPath(); g.moveTo(x + 32, S); g.lineTo(x + 64, S); g.lineTo(x + 64 + S, 0); g.lineTo(x + 32 + S, 0); g.fill(); } worn(260); });
  cell(1, 3, () => { g.fillStyle = "rgba(188,178,150,0.8)"; g.fillRect(0, 108, S, 40); worn(200); });
  cell(2, 3, () => { g.fillStyle = "rgba(188,178,150,0.8)"; g.beginPath(); g.moveTo(128, 20); g.lineTo(220, 128); g.lineTo(160, 128); g.lineTo(160, 236); g.lineTo(96, 236); g.lineTo(96, 128); g.lineTo(36, 128); g.fill(); worn(200); });
  cell(3, 3, () => { for (let n = 0; n < 22; n++) { g.strokeStyle = `rgba(12,12,12,${0.1 + rnd() * 0.25})`; g.lineWidth = 2 + rnd() * 5; g.beginPath(); const y = 60 + rnd() * 136, x = rnd() * 150; g.moveTo(x, y); g.quadraticCurveTo(x + 50, y + (rnd() - 0.5) * 60, x + 60 + rnd() * 80, y + (rnd() - 0.5) * 30); g.stroke(); } });
  marks = new THREE.CanvasTexture(c); marks.colorSpace = THREE.SRGBColorSpace; marks.anisotropy = 4; return marks;
}
