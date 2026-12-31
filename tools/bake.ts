// Works out how every lamp lights every wall, with soft shadows and one bounce, and saves it as a picture. One process per map, so two maps use two cores.
import { spawn } from "node:child_process";
import { deflateSync, gzipSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { BUILT, world } from "../shared/maps/index.ts";
import type { KitLamp } from "../shared/maps/kit.ts";
import { along, circuits, layout, pointOn, RANGE, WIDTH, type Face } from "../shared/lightmap.ts";

function bake(id: string) {
const t0 = Date.now(), W = world(id), lamps = W.def.lamps as KitLamp[], { faces, height } = layout(W);
const REACH = 11, FILL = 0.042, GLOW = 13, wire = circuits(W), RED = [1, 0.1, 0.05], WARM = [1, 0.72, 0.44], COLD = [0.74, 0.92, 1];
const light = new Float32Array(WIDTH * height * 3), known = new Uint8Array(WIDTH * height);
const ID = [new Uint8Array(WIDTH * height).fill(255), new Uint8Array(WIDTH * height).fill(255)], PART = [new Float32Array(WIDTH * height), new Float32Array(WIDTH * height)], tally = new Float32Array(256); let used: number[] = [];
/** Whose light it is: adds up by circuit and keeps the two biggest. */
const note = (c: number, e: number) => { if (!tally[c]) used.push(c); tally[c] += e; };
const top2 = () => { let a = 255, b = 255; for (const c of used) if (tally[c] > (a < 255 ? tally[a] : 0)) { b = a; a = c; } else if (tally[c] > (b < 255 ? tally[b] : 0)) b = c; const v = [a, a < 255 ? tally[a] : 0, b, b < 255 ? tally[b] : 0]; for (const c of used) tally[c] = 0; used = []; return v; };
const jitter = [[0, 0, 0], [0.13, 0.02, 0], [-0.1, -0.03, 0.09], [0, 0.04, -0.14], [0.08, -0.05, 0.11], [-0.09, 0.05, -0.07]];

// Rays against flat lists of numbers, two metre squares at a time: the game's own lookup is too slow for this many
const S = [...W.solids, ...W.doors], N = S.length, B = new Float64Array(N * 6), CELL = 2, gx = Math.floor(W.bounds.x0 / CELL) - 1, gz = Math.floor(W.bounds.z0 / CELL) - 1, nx = Math.ceil(W.bounds.x1 / CELL) - gx + 2, nz = Math.ceil(W.bounds.z1 / CELL) - gz + 2;
const cells: number[][] = Array.from({ length: nx * nz }, () => []), stamp = new Uint32Array(N); let turn = 0;
S.forEach((s, i) => { B.set([s.x0, s.y0, s.z0, s.x1, s.y1, s.z1], i * 6); if (W.def.boxes[i]?.unseen && Math.min(s.x1 - s.x0, s.z1 - s.z0) < 0.2) return; for (let x = Math.floor(s.x0 / CELL) - gx; x <= Math.floor(s.x1 / CELL) - gx; x++) for (let z = Math.floor(s.z0 / CELL) - gz; z <= Math.floor(s.z1 / CELL) - gz; z++) cells[z * nx + x].push(i); });
let hitBox = -1, hitAxis = 0, hitSign = 1;
/** How far along p to q (0 to 1) something is. any: stop at the first thing found. */
function trace(px: number, py: number, pz: number, qx: number, qy: number, qz: number, any: boolean) {
  const now = ++turn, dx = qx - px, dy = qy - py, dz = qz - pz; let x = Math.floor(px / CELL) - gx, z = Math.floor(pz / CELL) - gz; const ex = Math.floor(qx / CELL) - gx, ez = Math.floor(qz / CELL) - gz;
  const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ax = dx ? CELL / Math.abs(dx) : Infinity, az = dz ? CELL / Math.abs(dz) : Infinity;
  let tx = dx ? ((x + gx + (dx > 0 ? 1 : 0)) * CELL - px) / dx : Infinity, tz = dz ? ((z + gz + (dz > 0 ? 1 : 0)) * CELL - pz) / dz : Infinity, best = 1; hitBox = -1;
  for (let guard = 0; guard < 99; guard++) {
    if (x >= 0 && z >= 0 && x < nx && z < nz) for (const i of cells[z * nx + x]) {
      if (stamp[i] === now) continue; stamp[i] = now;
      let t0 = 1e-4, t1 = best, axis = -1, sign = 1; const o = i * 6;
      for (let k = 0; k < 3; k++) {
        const d = k === 0 ? dx : k === 1 ? dy : dz, p = k === 0 ? px : k === 1 ? py : pz, lo = B[o + k], hi = B[o + k + 3];
        if (d > -1e-9 && d < 1e-9) { if (p <= lo || p >= hi) { t0 = 2; break; } continue; }
        const u = (lo - p) / d, v = (hi - p) / d, a = u < v ? u : v, b = u < v ? v : u;
        if (a > t0) { t0 = a; axis = k; sign = d > 0 ? -1 : 1; } if (b < t1) t1 = b; if (t0 >= t1) break;
      }
      if (t0 < t1) { if (any) return t0; best = t0; hitBox = axis < 0 ? -1 : i; hitAxis = axis; hitSign = sign; }
    }
    if ((x === ex && z === ez) || Math.min(tx, tz) > best) break;
    if (tx < tz) { x += sx; tx += ax; } else { z += sz; tz += az; }
  }
  return best;
}

const each = (step: number, fn: (f: Face, i: number, j: number, p: [number, number, number], at: number) => void) => {
  for (const f of faces) for (let j = 0; j < f.h; j += step) for (let i = 0; i < f.w; i += step) {
    const u = f.w > 1 ? i / (f.w - 1) : 0.5, v = f.h > 1 ? j / (f.h - 1) : 0.5, inset = (t: number, n: number) => Math.min(1 - 0.12 / n, Math.max(0.12 / n, t));
    fn(f, i, j, pointOn(W, f, inset(u, f.w), inset(v, f.h), 0.03), (f.y + j) * WIDTH + f.x + i);
  }
};

let face: Face | null = null, close: KitLamp[] = [];
each(1, (f, _i, _j, p, at) => {
  if (f !== face) { face = f; const s = S[f.box], gap = (v: number, a: number, b: number) => Math.max(0, a - v, v - b); close = lamps.filter((l) => Math.hypot(gap(l.at[0], s.x0, s.x1), gap(l.at[1], s.y0, s.y1), gap(l.at[2], s.z0, s.z1)) < REACH && (l.at[f.axis] - B[f.box * 6 + f.axis + (f.sign > 0 ? 3 : 0)]) * f.sign > 0); }
  if (W.solidAt(...p)) return;
  known[at] = 1;
  for (const l of close) {
    const d3 = [l.at[0] - p[0], l.at[1] - p[1], l.at[2] - p[2]], d = Math.hypot(...d3); if (d > REACH) continue;
    const cos = (d3[f.axis] * f.sign) / d; if (cos <= 0) continue;
    const fade = (1 - (d / REACH) ** 4) ** 2, full = (GLOW * (l.power ?? 1) * cos * fade) / Math.max(0.12, d * d); if (full < 0.012) continue; // too faint to see
    let open = 0; for (let n = 0; n < jitter.length; n++) { const [x, y, z] = jitter[n]; if (trace(p[0], p[1], p[2], l.at[0] + x, l.at[1] + y, l.at[2] + z, true) === 1) open++; if (n === 2 && (open === 0 || open === 3)) { open *= 2; break; } }
    if (!open) continue;
    const e = (full * open) / jitter.length, c = l.red ? RED : l.cold ? COLD : WARM;
    for (let k = 0; k < 3; k++) light[at * 3 + k] += e * c[k]; note(wire[lamps.indexOf(l)], e);
  }
  const [a, ea, b, eb] = top2(); ID[0][at] = a; PART[0][at] = ea; ID[1][at] = b; PART[1][at] = eb;
});

// One bounce: look around from each point and pick up a share of the light that lands on whatever is there.
// A faint fill comes with it, weaker in corners, so an unlit passage still shows where the floor meets the wall
const index = new Map(faces.map((f) => [f.box * 6 + f.axis * 2 + (f.sign > 0 ? 1 : 0), f])), bounce = new Float32Array(light.length), BID = [new Uint8Array(WIDTH * height).fill(255), new Uint8Array(WIDTH * height).fill(255)], BPART = [new Float32Array(WIDTH * height), new Float32Array(WIDTH * height)], RAYS = 20, HALF = 3;
const rays = Array.from({ length: RAYS }, (_, n) => { const r = Math.sqrt((n + 0.5) / RAYS), a = n * 2.39996; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; });
each(HALF, (f, i, j, p, at) => {
  if (!known[at]) return;
  const [a, b] = along(f.axis), sum = [0, 0, 0], q = [0, 0, 0]; let room = 0;
  for (const [x, y, z] of rays) {
    q[a] = p[a] + x * 14; q[b] = p[b] + y * 14; q[f.axis] = p[f.axis] + z * f.sign * 14;
    const t = trace(p[0], p[1], p[2], q[0], q[1], q[2], false); room += Math.min(1, (t * 14) / 2.2);
    const g = hitBox >= 0 ? index.get(hitBox * 6 + hitAxis * 2 + (hitSign > 0 ? 1 : 0)) : undefined; if (!g) continue;
    const [c, d] = along(g.axis), o = g.box * 6, u = (p[c] + (q[c] - p[c]) * t - B[o + c]) / (B[o + c + 3] - B[o + c]), v = (p[d] + (q[d] - p[d]) * t - B[o + d]) / (B[o + d + 3] - B[o + d]);
    const h = (g.y + Math.min(g.h - 1, Math.max(0, Math.round(v * (g.h - 1))))) * WIDTH + g.x + Math.min(g.w - 1, Math.max(0, Math.round(u * (g.w - 1)))); for (let k = 0; k < 3; k++) sum[k] += Math.min(6, light[h * 3 + k]); for (const n of [0, 1]) if (PART[n][h]) note(ID[n][h], PART[n][h] * Math.min(1, 6 / PART[0][h]) * 0.5 / RAYS);
  }
  const whose = top2(); for (let jj = j; jj < Math.min(f.h, j + HALF); jj++) for (let ii = i; ii < Math.min(f.w, i + HALF); ii++) { const q = (f.y + jj) * WIDTH + f.x + ii; for (const n of [0, 1]) { BID[n][q] = whose[n * 2]; BPART[n][q] = whose[n * 2 + 1]; } }
  for (let jj = j; jj < Math.min(f.h, j + HALF); jj++) for (let ii = i; ii < Math.min(f.w, i + HALF); ii++) for (let k = 0; k < 3; k++) bounce[((f.y + jj) * WIDTH + f.x + ii) * 3 + k] = (sum[k] / RAYS) * 0.5 + (room / RAYS) * FILL * [0.85, 0.95, 1.1][k];
});
// Smooth the coarse bounce within each face, add it, and fill spots hidden under furniture from their neighbours
const out = new Float32Array(light.length);
for (const f of faces) for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
  const at = (f.y + j) * WIDTH + f.x + i; let n = 0, r = 0, g = 0, b = 0;
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const a = i + x, c = j + y; if (a < 0 || c < 0 || a >= f.w || c >= f.h) continue; const q = (f.y + c) * WIDTH + f.x + a; if (!known[q]) continue; n++; const m = known[at] ? 0 : 1; r += bounce[q * 3] + m * light[q * 3]; g += bounce[q * 3 + 1] + m * light[q * 3 + 1]; b += bounce[q * 3 + 2] + m * light[q * 3 + 2]; }
  const m = known[at], d = Math.max(1, n); out[at * 3] = m * light[at * 3] + r / d; out[at * 3 + 1] = m * light[at * 3 + 1] + g / d; out[at * 3 + 2] = m * light[at * 3 + 2] + b / d;
}

const line = WIDTH * 3 + 1, raw = Buffer.alloc(line * height), level = (y: number, x: number) => { if (x < 0) return 0; const v = Math.min(1, out[y * WIDTH * 3 + x] / RANGE); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
for (let y = 0; y < height; y++) { raw[y * line] = 1; for (let x = 0; x < WIDTH * 3; x++) raw[y * line + 1 + x] = level(y, x) - level(y, x - 3); } // stored as differences from the pixel before: packs much smaller
const crc = (b: Buffer) => { let c = ~0; for (const n of b) { c ^= n; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
const chunk = (type: string, data: Buffer) => { const b = Buffer.concat([Buffer.from(type), data]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(data.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
const head = Buffer.alloc(13); head.writeUInt32BE(WIDTH, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 2;
const dir = new URL("../client/public/", import.meta.url); mkdirSync(dir, { recursive: true });
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
writeFileSync(new URL(`light-${id}.png`, dir), png);
// Two pictures more: which two circuits light each spot, lower number first so neighbours agree, and how much of the light is theirs
const planes = [0, 1, 2, 3].map(() => Buffer.alloc(WIDTH * height));
for (const f of faces) for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
  const q = (f.y + j) * WIDTH + f.x + i; let from = q; if (!known[q]) { found: for (let d = 1; d < 5; d++) for (const [x, y] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, -d]]) { const a = i + x, c = j + y; if (a < 0 || c < 0 || a >= f.w || c >= f.h) continue; const o = (f.y + c) * WIDTH + f.x + a; if (known[o]) { from = o; break found; } } }
  for (const n of [0, 1]) { if (PART[n][from]) note(ID[n][from], PART[n][from]); if (BPART[n][from]) note(BID[n][from], BPART[n][from]); }
  let all = 0.0; for (const c of used) all += tally[c]; const v = top2(), sum = Math.max(all, 1e-6); let [a, ea, b, eb] = v; if (a > b) [a, ea, b, eb] = [b, eb, a, ea]; planes[0][q] = a; planes[1][q] = b; planes[2][q] = Math.round((ea / sum) * 31) * 8; planes[3][q] = Math.round((eb / sum) * 31) * 8;
}
const wires = gzipSync(Buffer.concat(planes), { level: 9 }); writeFileSync(new URL(`light-${id}.pack`, dir), wires);
console.log(`light for ${id}: ${faces.length} faces, ${WIDTH}x${height}, ${Math.round(png.length / 1024)} KB and ${Math.round(wires.length / 1024)} KB of circuits, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
if (process.argv[2]) bake(process.argv[2]);
else for (const m of [...BUILT, { id: "lobby" }]) spawn(process.execPath, [...process.execArgv, process.argv[1], m.id], { stdio: "inherit" }).on("exit", (code) => { if (code) process.exitCode = 1; });
