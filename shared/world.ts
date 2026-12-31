// One loaded map: fast collision lookups and a walkable grid for the computer monster, both worked out from the blocks alone.
import { inside, type Box, type DoorDef, type MapDef } from "./maps/types.ts";
import { HUMAN, MONSTER } from "./tuning.ts";

export type Point = { x: number; y: number; z: number };
export type Solid = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number };
export const toSolid = ({ c, s }: { c: readonly number[]; s: readonly number[] }): Solid => ({ x0: c[0] - s[0] / 2, x1: c[0] + s[0] / 2, y0: c[1] - s[1] / 2, y1: c[1] + s[1] / 2, z0: c[2] - s[2] / 2, z1: c[2] + s[2] / 2 });
export const doorSolid = (d: DoorDef): Solid => toSolid({ c: [d.at[0], d.at[1] + d.h / 2, d.at[2]], s: d.along === "x" ? [d.w, d.h, 0.12] : [0.12, d.h, d.w] });
export const SKIN = 1e-4;
const NONE: Solid[] = [], CELL = 4;

/** Where along the line a to b (0 to 1) a solid is entered, or -1. */
export function enters(s: Solid, a: Point, b: Point) {
  let t0 = 0.001, t1 = 0.999;
  for (let k = 0; k < 3; k++) {
    const p = k === 0 ? a.x : k === 1 ? a.y : a.z, d = (k === 0 ? b.x : k === 1 ? b.y : b.z) - p;
    const lo = k === 0 ? s.x0 : k === 1 ? s.y0 : s.z0, hi = k === 0 ? s.x1 : k === 1 ? s.y1 : s.z1;
    if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return -1; continue; }
    const u = (lo - p) / d, v = (hi - p) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    if (t0 >= t1) return -1;
  }
  return t0;
}

export class World {
  readonly solids: Solid[];
  readonly doors: Solid[];
  readonly bounds: Solid;
  private cells = new Map<number, number[]>();
  private stamp: Uint32Array; private turn = 0;
  constructor(readonly def: MapDef) {
    this.solids = def.boxes.map(toSolid); this.doors = def.doors.map(doorSolid); this.stamp = new Uint32Array(this.solids.length);
    this.bounds = this.solids.reduce((b, s) => ({ x0: Math.min(b.x0, s.x0), x1: Math.max(b.x1, s.x1), y0: Math.min(b.y0, s.y0), y1: Math.max(b.y1, s.y1), z0: Math.min(b.z0, s.z0), z1: Math.max(b.z1, s.z1) }), { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 });
    this.solids.forEach((s, i) => { for (let x = Math.floor(s.x0 / CELL); x <= Math.floor(s.x1 / CELL); x++) for (let z = Math.floor(s.z0 / CELL); z <= Math.floor(s.z1 / CELL); z++) { const k = x * 4096 + z, l = this.cells.get(k); if (l) l.push(i); else this.cells.set(k, [i]); } });
  }
  /** Every solid whose ground square touches this one, each once. */
  private around(x0: number, x1: number, z0: number, z1: number, fn: (s: Solid) => void) {
    const now = ++this.turn;
    for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
      const l = this.cells.get(x * 4096 + z); if (!l) continue;
      for (const i of l) if (this.stamp[i] !== now) { this.stamp[i] = now; fn(this.solids[i]); }
    }
  }
  /** Solids an upright body of height h and half-width r would overlap at this spot. */
  touching(x: number, y: number, z: number, h: number, r: number, shut = NONE) {
    const hits: Solid[] = [], test = (s: Solid) => { if (x + r > s.x0 && x - r < s.x1 && z + r > s.z0 && z - r < s.z1 && y + h > s.y0 && y < s.y1 - SKIN) hits.push(s); };
    this.around(x - r, x + r, z - r, z + r, test); shut.forEach(test);
    return hits;
  }
  /** The highest surface under a body that is no higher than y. */
  floor(x: number, y: number, z: number, r: number) {
    let top = -Infinity;
    this.around(x - r, x + r, z - r, z + r, (s) => { if (x + r > s.x0 && x - r < s.x1 && z + r > s.z0 && z - r < s.z1 && s.y1 <= y + SKIN && s.y1 > top) top = s.y1; });
    return top;
  }
  private along(a: Point, b: Point, fn: (s: Solid) => void) {
    // Walk the line in short pieces so a long shot only looks at blocks near it
    const now = ++this.turn, n = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.z - a.z)) / CELL));
    for (let i = 0; i < n; i++) {
      const x0 = a.x + ((b.x - a.x) * i) / n, x1 = a.x + ((b.x - a.x) * (i + 1)) / n, z0 = a.z + ((b.z - a.z) * i) / n, z1 = a.z + ((b.z - a.z) * (i + 1)) / n;
      for (let x = Math.floor(Math.min(x0, x1) / CELL); x <= Math.floor(Math.max(x0, x1) / CELL); x++) for (let z = Math.floor(Math.min(z0, z1) / CELL); z <= Math.floor(Math.max(z0, z1) / CELL); z++) {
        const l = this.cells.get(x * 4096 + z); if (!l) continue;
        for (const k of l) if (this.stamp[k] !== now) { this.stamp[k] = now; fn(this.solids[k]); }
      }
    }
  }
  /** How far along the line (0 to 1) the first solid thing is. 1 means nothing in the way. */
  firstHit(a: Point, b: Point, shut = NONE) {
    let best = 1; const test = (s: Solid) => { const t = enters(s, a, b); if (t >= 0 && t < best) best = t; };
    this.along(a, b, test); shut.forEach(test); return best;
  }
  /** How many solid things a straight line passes through. */
  wallsBetween(a: Point, b: Point, shut = NONE) {
    let n = 0; const test = (s: Solid) => { if (enters(s, a, b) >= 0) n++; };
    this.along(a, b, test); shut.forEach(test); return n;
  }
  solidAt(x: number, y: number, z: number) { let hit = false; this.around(x, x, z, z, (s) => { if (x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1 && z > s.z0 && z < s.z1) hit = true; }); return hit; }
  roomAt(p: Point) { let best = null as MapDef["rooms"][number] | null; for (const r of this.def.rooms) if (inside(r.area, p) && p.y > r.y - 1 && p.y < r.y + r.h && (!best || r.y > best.y)) best = r; return best; }
  /** Is there room for a standing person here, inside the building? */
  fits(b: Point, shut = NONE) { return !this.touching(b.x, b.y, b.z, HUMAN.standHeight, HUMAN.radius, shut).length && !!this.roomAt(b); }

  /** Can a monster-sized body walk straight from a to b? Climbs and drops at most one step at a time. */
  canWalk(a: Point, b: Point, shut = NONE): number | null {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / 0.25)); let y = a.y;
    for (let i = 1; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n, f = this.floor(x, y + HUMAN.stepHeight, z, MONSTER.radius);
      if (f < y - 0.45 || this.touching(x, f, z, MONSTER.standHeight, MONSTER.radius, shut).length) return null;
      y = f;
    }
    return y;
  }

  // ---- walkable grid, one point per metre, found by flooding out from where the monster starts
  private grid: { p: Point[]; next: Int32Array; at: Map<string, number[]> } | null = null;
  private static key = (x: number, z: number) => `${Math.floor(x)},${Math.floor(z)}`;
  nav() {
    if (this.grid) return this.grid;
    const p: Point[] = [], at = new Map<string, number[]>(), next: number[] = [];
    const add = (x: number, y: number, z: number) => { const k = World.key(x, z), l = at.get(k) ?? []; for (const i of l) if (Math.abs(p[i].y - y) < 0.7) return i; p.push({ x, y, z }); l.push(p.length - 1); at.set(k, l); return p.length - 1; };
    const [sx, sy, sz] = this.def.monsterSpawn; add(Math.floor(sx) + 0.5, sy, Math.floor(sz) + 0.5);
    for (let i = 0; i < p.length; i++) for (let k = 0; k < 8; k++) {
      const a = p[i], dx = [1, 0, -1, 0, 1, -1, -1, 1][k], dz = [0, 1, 0, -1, 1, 1, -1, -1][k];
      let to = -1; if (k < 4 || (next[i * 8 + (k & 3)] >= 0 && next[i * 8 + ((k + 1) & 3)] >= 0)) { const y = this.canWalk(a, { x: a.x + dx, y: a.y, z: a.z + dz }); if (y !== null) to = add(a.x + dx, y, a.z + dz); }
      next[i * 8 + k] = to;
    }
    return (this.grid = { p, next: Int32Array.from(next), at });
  }
  /** The grid point nearest to somewhere, on the same floor if there is one. */
  nearest(q: Point) {
    const { p, at } = this.nav(); let best = 0, far = Infinity;
    for (let r = 0; r < 12 && far > r - 1; r++) for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) { if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue; for (const i of at.get(World.key(q.x + x, q.z + z)) ?? []) { const d = Math.hypot(p[i].x - q.x, p[i].z - q.z) + Math.abs(p[i].y - q.y) * 6; if (d < far) { far = d; best = i; } } }
    return best;
  }
  /** The same, but never the other side of a wall: squeezed in beside a bed, the nearest point can be in the next room. */
  beside(q: Point) {
    const first = this.nearest(q), { p, at } = this.nav(), clear = (i: number) => this.firstHit({ x: q.x, y: q.y + 1.6, z: q.z }, { x: p[i].x, y: p[i].y + 1.6, z: p[i].z }) === 1; if (clear(first)) return first;
    let best = first, far = Infinity; for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) for (const i of at.get(World.key(q.x + x, q.z + z)) ?? []) { const d = Math.hypot(p[i].x - q.x, p[i].z - q.z) + Math.abs(p[i].y - q.y) * 6; if (d < far && clear(i)) { far = d; best = i; } } return best;
  }
  /** The grid as plain numbers, worked out once when the game is built, so a small server never stops to think about it. */
  saveNav() { const { p, next } = this.nav(); return { p: p.flatMap((q) => [q.x, Math.round(q.y * 1000) / 1000, q.z]), next: [...next] }; }
  loadNav(d: { p: number[]; next: number[] }) {
    const p: Point[] = [], at = new Map<string, number[]>();
    for (let i = 0; i < d.p.length; i += 3) { const k = World.key(d.p[i], d.p[i + 2]), l = at.get(k); if (l) l.push(p.length); else at.set(k, [p.length]); p.push({ x: d.p[i], y: d.p[i + 1], z: d.p[i + 2] }); }
    this.grid = { p, next: Int32Array.from(d.next), at };
  }
  // Kept between searches, because making big lists many times a second is what costs
  private work: { cost: Float32Array; back: Int32Array; mark: Uint32Array; turn: number; heapF: Float64Array; heapI: Int32Array } | null = null;
  /** Shortest way between two places as points to walk to. `ok` can rule points out, such as those inside a shut door. */
  path(from: Point, to: Point, ok?: (p: Point) => boolean): Point[] {
    const { p, next } = this.nav(), a = this.beside(from), b = this.beside(to); if (a === b) return [];
    const w = (this.work ??= { cost: new Float32Array(p.length), back: new Int32Array(p.length), mark: new Uint32Array(p.length), turn: 0, heapF: new Float64Array(p.length * 8 + 8), heapI: new Int32Array(p.length * 8 + 8) });
    const { cost, back, mark, heapF: F, heapI: I } = w, open = (w.turn += 2), shut = open + 1, gx = p[b].x, gz = p[b].z; let n = 0;
    const push = (f: number, i: number) => { let c = n++; while (c > 0) { const u = (c - 1) >> 1; if (F[u] <= f) break; F[c] = F[u]; I[c] = I[u]; c = u; } F[c] = f; I[c] = i; };
    const pop = () => { const top = I[0], f = F[--n], i = I[n]; let c = 0; for (;;) { let k = c * 2 + 1; if (k >= n) break; if (k + 1 < n && F[k + 1] < F[k]) k++; if (f <= F[k]) break; F[c] = F[k]; I[c] = I[k]; c = k; } F[c] = f; I[c] = i; return top; };
    cost[a] = 0; back[a] = -1; mark[a] = open; push(0, a);
    while (n) {
      const i = pop(); if (i === b) break; if (mark[i] === shut) continue; mark[i] = shut;
      for (let k = 0; k < 8; k++) {
        const j = next[i * 8 + k]; if (j < 0 || mark[j] === shut || (ok && !ok(p[j]))) continue;
        const c = cost[i] + (k < 4 ? 1 : 1.4142); if (mark[j] === open && c >= cost[j]) continue;
        const dx = Math.abs(p[j].x - gx), dz = Math.abs(p[j].z - gz); cost[j] = c; back[j] = i; mark[j] = open; push(c + dx + dz - 0.5858 * Math.min(dx, dz), j);
      }
    }
    if (mark[b] < open) return [];
    const out: Point[] = []; for (let i = b; i !== a; i = back[i]) out.push(p[i]); return out.reverse();
  }
}
export type { Box };
