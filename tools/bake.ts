// Works out how every lamp lights every wall, with soft shadows and one bounce, and saves it as a picture.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { MAPS, world } from "../shared/maps/index.ts";
import { along, layout, pointOn, RANGE, WIDTH, type Face } from "../shared/lightmap.ts";

function bake(id: string) {
const t0 = Date.now(), W = world(id), { lamps } = W.def, { faces, height } = layout(W), S = W.solids;
const REACH = 13, WARM = [1, 0.72, 0.44], COLD = [0.72, 0.9, 1];
const light = new Float32Array(WIDTH * height * 3), known = new Uint8Array(WIDTH * height);
const jitter = [[0, 0, 0], [0.13, 0.02, 0], [-0.1, -0.03, 0.09], [0, 0.04, -0.14], [0.08, -0.05, 0.11], [-0.09, 0.05, -0.07]];
const each = (step: number, fn: (f: Face, i: number, j: number, p: [number, number, number], at: number) => void) => {
  for (const f of faces) for (let j = 0; j < f.h; j += step) for (let i = 0; i < f.w; i += step) {
    const u = f.w > 1 ? i / (f.w - 1) : 0.5, v = f.h > 1 ? j / (f.h - 1) : 0.5, inset = (t: number, n: number) => Math.min(1 - 0.12 / n, Math.max(0.12 / n, t));
    fn(f, i, j, pointOn(W, f, inset(u, f.w), inset(v, f.h), 0.03), (f.y + j) * WIDTH + f.x + i);
  }
};

each(1, (f, _i, _j, p, at) => {
  if (W.solidAt(...p)) return;
  known[at] = 1;
  for (const l of lamps) {
    const d3 = [l.at[0] - p[0], l.at[1] - p[1], l.at[2] - p[2]], d = Math.hypot(...d3); if (d > REACH) continue;
    const cos = (d3[f.axis] * f.sign) / d; if (cos <= 0) continue;
    let open = 0; for (const [x, y, z] of jitter) if (W.firstHit({ x: p[0], y: p[1], z: p[2] }, { x: l.at[0] + x, y: l.at[1] + y, z: l.at[2] + z }) === 1) open++;
    if (!open) continue;
    const fade = (1 - (d / REACH) ** 4) ** 2, e = (24 * (l.power ?? 1) * cos * fade * open) / jitter.length / Math.max(0.12, d * d), c = l.cold ? COLD : WARM;
    for (let k = 0; k < 3; k++) light[at * 3 + k] += e * c[k];
  }
});

// One bounce: look around from each point and pick up a share of the light that lands on whatever is there
const index = new Map(faces.map((f) => [f.box * 6 + f.axis * 2 + (f.sign > 0 ? 1 : 0), f])), bounce = new Float32Array(light.length), RAYS = 18, HALF = 3;
const rays = Array.from({ length: RAYS }, (_, n) => { const r = Math.sqrt((n + 0.5) / RAYS), a = n * 2.39996; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; });
function hit(p: number[], q: number[]) {
  let best = 1, box = -1, axis = 0, sign = 1;
  for (let i = 0; i < S.length; i++) {
    const s = S[i], L = [s.x0, s.y0, s.z0], H = [s.x1, s.y1, s.z1]; let t0 = 1e-4, t1 = best, ax = -1, sg = 1;
    for (let k = 0; k < 3; k++) { const d = q[k] - p[k]; if (Math.abs(d) < 1e-9) { if (p[k] <= L[k] || p[k] >= H[k]) { t0 = 2; break; } continue; } const u = (L[k] - p[k]) / d, v = (H[k] - p[k]) / d, a = Math.min(u, v), b = Math.max(u, v); if (a > t0) { t0 = a; ax = k; sg = d > 0 ? -1 : 1; } if (b < t1) t1 = b; if (t0 >= t1) break; }
    if (t0 < t1 && ax >= 0) { best = t0; box = i; axis = ax; sign = sg; }
  }
  if (box < 0) return -1;
  const f = index.get(box * 6 + axis * 2 + (sign > 0 ? 1 : 0)); if (!f) return -1;
  const [a, b] = along(f.axis), s = S[box], L = [s.x0, s.y0, s.z0], H = [s.x1, s.y1, s.z1], at = (k: number) => (p[k] + (q[k] - p[k]) * best - L[k]) / (H[k] - L[k]);
  return (f.y + Math.min(f.h - 1, Math.max(0, Math.round(at(b) * (f.h - 1))))) * WIDTH + f.x + Math.min(f.w - 1, Math.max(0, Math.round(at(a) * (f.w - 1))));
}
each(HALF, (f, i, j, p, at) => {
  if (!known[at]) return;
  const [a, b] = along(f.axis), sum = [0, 0, 0];
  for (const [x, y, z] of rays) { const q = [...p]; q[a] += x * 14; q[b] += y * 14; q[f.axis] += z * f.sign * 14; const h = hit(p, q); if (h >= 0) for (let k = 0; k < 3; k++) sum[k] += Math.min(6, light[h * 3 + k]); }
  for (let jj = j; jj < Math.min(f.h, j + HALF); jj++) for (let ii = i; ii < Math.min(f.w, i + HALF); ii++) for (let k = 0; k < 3; k++) bounce[((f.y + jj) * WIDTH + f.x + ii) * 3 + k] = (sum[k] / RAYS) * 0.42;
});
// Smooth the coarse bounce within each face, add it, and fill spots hidden under furniture from their neighbours
const out = new Float32Array(light.length);
for (const f of faces) for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
  const at = (f.y + j) * WIDTH + f.x + i; let n = 0; const s = [0, 0, 0];
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const a = i + x, b = j + y; if (a < 0 || b < 0 || a >= f.w || b >= f.h) continue; const q = (f.y + b) * WIDTH + f.x + a; if (!known[q]) continue; n++; for (let k = 0; k < 3; k++) s[k] += bounce[q * 3 + k] + (known[at] ? 0 : light[q * 3 + k]); }
  for (let k = 0; k < 3; k++) out[at * 3 + k] = (known[at] ? light[at * 3 + k] : 0) + (n ? s[k] / n : 0);
}

const raw = Buffer.alloc((WIDTH * 3 + 1) * height);
for (let y = 0; y < height; y++) for (let x = 0; x < WIDTH * 3; x++) { const v = Math.min(1, out[y * WIDTH * 3 + x] / RANGE); raw[y * (WIDTH * 3 + 1) + 1 + x] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); }
const crc = (b: Buffer) => { let c = ~0; for (const n of b) { c ^= n; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
const chunk = (type: string, data: Buffer) => { const b = Buffer.concat([Buffer.from(type), data]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(data.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
const head = Buffer.alloc(13); head.writeUInt32BE(WIDTH, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 2;
const dir = new URL("../client/public/", import.meta.url); mkdirSync(dir, { recursive: true });
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
writeFileSync(new URL(`light-${id}.png`, dir), png);
console.log(`light for ${id}: ${faces.length} faces, ${WIDTH}x${height}, ${Math.round(png.length / 1024)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
for (const m of MAPS) if (!process.argv[2] || process.argv[2] === m.id) bake(m.id);
