// Builds a big floor plan from a short list of rooms on a 2 m grid. Walls, doors, stairs, signs, lamps and loot places are worked out from it.
// Everything comes out as a plain MapDef: upright boxes and positions, nothing else.
import { DRESS, MORE, SPLIT } from "./dress.ts";
import { THINGS } from "./things.ts";
import type { Box, DoorDef, Facing, Lamp, MapDef, Prop, Room as RoomDef, Spot } from "./types.ts";

export type Rect = [x: number, z: number, w: number, d: number]; // in cells
export type Side = "n" | "s" | "e" | "w"; // n is -z, e is +x
/** Lamps with a bit more character than the shared type has: red for emergency, flicker for a bad tube. */
export type KitLamp = Lamp & { red?: boolean; flicker?: boolean; fire?: boolean }; // fire: light from something that is already there, so no lamp is drawn
export type Look = { floor: string; wall: string; ceil: string; tint: string; h: number; cold: boolean; light: "lit" | "dim" | "dark" | "red" };
type Opts = Partial<Look> & { pc?: number };
type Way = "door" | "arch" | "wide" | "open" | "vent" | "window" | "gate";
type Hole = { from: number; to: number; y0: number; y1: number };
type Taken = { x0: number; x1: number; z0: number; z1: number; soft: boolean; h: number };
/** A straight stretch of wall seen from inside a room. n points into the room. */
export type Run = { axis: "x" | "z"; line: number; from: number; to: number; nx: number; nz: number };
export type R = { id: string; i: number; name: string; kind: string; lv: number; cells: [number, number][]; look: Look; opts: Opts; taken: Taken[]; hung: { run: string; from: number; to: number }[]; runs: Run[]; up?: Side; tall?: number; locked?: boolean; rects: Rect[]; ways: { x: number; z: number }[] };

export const STOREY = 4.4, HALF = 0.15; // floor to floor, and half a wall
const STEPS = 22, DOOR = { w: 1.3, h: 2.45 }, VENT = { w: 0.9, h: 1.2 };
const key = (x: number, z: number) => (x + 100) * 1000 + z + 100;
const DIRS: Record<Side, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
/** One number for a square on a floor, and for stepping out of it in one of the four directions. */
const spot = (lv: number, x: number, z: number) => (lv + 4) * 1e6 + key(x, z), WAYS = [[0, -1], [0, 1], [1, 0], [-1, 0]] as const, stepOut = (lv: number, [x, z]: readonly number[], [a, b]: readonly number[]) => spot(lv, x, z) * 4 + (a > x ? 2 : a < x ? 3 : b > z ? 1 : 0);
export const HALLS = new Set(["corridor", "hall", "stairs", "shaft", "tunnel", "exit", "crawl", "den"]);

export class Kit {
  rooms: R[] = []; private byId = new Map<string, R>(); private grid = new Map<number, Map<number, R>>();
  private holes = new Map<string, Hole[]>(); private cuts = new Map<number, Way>(); private locks = new Set<number>();
  private links: { a: string; b: string; way: Way; at: number; lock?: string }[] = [];
  bright = false; // every lamp works, for the hall where people wait
  boxes: Box[] = []; props: Prop[] = []; lamps: KitLamp[] = []; doors: DoorDef[] = []; hides: Facing[] = []; terminals: Facing[] = []; benches: Facing[] = [];
  private gates: Record<string, Box> = {}; private signs: Record<string, Facing> = {}; private tops: { at: Spot; room: R }[] = [];
  private seed: number;
  /** ox, oz: where cell 0,0 starts, in metres. base: the look of each kind of room. */
  constructor(private ox: number, private oz: number, seed: number, private base: Record<string, Partial<Look>>) { this.seed = seed; }
  rnd = () => (this.seed = (this.seed * 16807) % 2147483647) / 2147483647;
  pick = <T>(l: readonly T[]) => l[Math.floor(this.rnd() * l.length)];
  X = (i: number) => this.ox + i * 2 + 0.5; Z = (j: number) => this.oz + j * 2 + 0.5; // walls sit on half metres, so the 1 m walking grid runs down the middle of doors and halls
  private level(lv: number) { let g = this.grid.get(lv); if (!g) this.grid.set(lv, (g = new Map())); return g; }
  at(lv: number, x: number, z: number) { return this.grid.get(lv)?.get(key(x, z)); }
  get(id: string) { const r = this.byId.get(id); if (!r) throw new Error(`no room called ${id}`); return r; }

  room(id: string, lv: number, name: string, kind: string, rects: Rect[], opts: Opts = {}, more: Partial<R> = {}) {
    const look: Look = { floor: "concrete", wall: "concrete", ceil: "concrete", tint: "grey", h: 3.2, cold: false, light: "dim", ...this.base.all, ...this.base[kind], ...opts };
    const r: R = { id, i: this.rooms.length, name, kind, lv, cells: [], look, opts, taken: [], hung: [], runs: [], ways: [], rects, ...more };
    if (this.byId.has(id)) throw new Error(`two rooms called ${id}`);
    for (const [x, z, w, d] of rects) for (let i = x; i < x + w; i++) for (let j = z; j < z + d; j++) {
      if (r.cells.some(([a, b]) => a === i && b === j)) continue;
      for (let l = lv; l <= lv + (r.tall ?? 0); l++) { const o = this.at(l, i, j); if (o) throw new Error(`${id} overlaps ${o.id} at ${i},${j} level ${l}`); this.level(l).set(key(i, j), r); }
      r.cells.push([i, j]);
    }
    this.rooms.push(r); this.byId.set(id, r); return r;
  }
  /** A straight flight up to the next floor. The last cell is a flat landing; `up` is the way it climbs. */
  stairs(id: string, lv: number, rect: Rect, up: Side, opts: Opts = {}) { return this.room(id, lv, "Stairs", "stairs", [rect], opts, { up, tall: 1 }); }
  /** An empty shaft through several floors: people can drop down it, nothing can climb it. */
  shaft(id: string, lv: number, name: string, rect: Rect, tall: number, opts: Opts = {}) { return this.room(id, lv, name, "shaft", [rect], opts, { tall }); }
  /** Joins two rooms that share a wall. at: how far along the shared wall, 0 to 1. */
  link(a: string, b: string, way: Way = "door", at = 0.5, lock?: string) { this.links.push({ a, b, way, at, lock }); }

  // ---- shared walls
  private edges(a: R, b: R, way: Way) {
    const out: { lv: number; axis: "x" | "z"; line: number; pos: number; c: [number, number]; d: [number, number] }[] = [];
    for (let lv = Math.max(a.lv, b.lv); lv <= Math.min(a.lv + (a.tall ?? 0), b.lv + (b.tall ?? 0)); lv++) for (const [x, z] of a.cells) for (const [dx, dz] of Object.values(DIRS)) {
      if (this.at(lv, x + dx, z + dz) !== b) continue;
      if (![[a, x, z], [b, x + dx, z + dz]].every(([r, i, j]) => this.canEnter(r as R, lv, i as number, j as number, r === a ? [dx, dz] : [-dx, -dz]))) continue;
      out.push(dx ? { lv, axis: "z", line: x + (dx > 0 ? 1 : 0), pos: z, c: [x, z], d: [x + dx, z + dz] } : { lv, axis: "x", line: z + (dz > 0 ? 1 : 0), pos: x, c: [x, z], d: [x + dx, z + dz] });
    }
    if (!out.length) throw new Error(`${a.id} and ${b.id} do not share a wall (${way})`);
    return out.sort((p, q) => p.lv - q.lv || p.axis.localeCompare(q.axis) || p.line - q.line || p.pos - q.pos);
  }
  /** Stairs open only at the foot (lower floor) and around the landing (upper floor). */
  private canEnter(r: R, lv: number, x: number, z: number, out: [number, number]) {
    if (!r.up) return true;
    const [ux, uz] = DIRS[r.up], along = (c: [number, number]) => c[0] * ux + c[1] * uz, all = r.cells.map(along), me = along([x, z]);
    return lv > r.lv ? me === Math.max(...all) : me === Math.min(...all) && out[0] === -ux && out[1] === -uz;
  }
  private hole(lv: number, axis: string, line: number, h: Hole) { const k = `${lv}${axis}${line}`, l = this.holes.get(k); if (l) l.push(h); else this.holes.set(k, [h]); }

  private open() {
    for (const { a, b, way, at, lock } of this.links) {
      const price = Number(lock) > 0, card = lock && !price && lock !== "boards" ? lock : undefined; // Zombies: a door with a price on it, or a doorway only monsters come through
      const A = this.get(a), B = this.get(b), E = this.edges(A, B, way), top = A.tall || B.tall || A.look.h !== B.look.h ? Math.min(A.look.h, B.look.h) : 99;
      const e = E[Math.min(E.length - 1, Math.round(at * (E.length - 1)))], base = (r: "x" | "z") => (r === "x" ? this.X : this.Z), y = e.lv * STOREY;
      const cut = (f: typeof e) => { for (const k of [stepOut(f.lv, f.c, f.d), stepOut(f.lv, f.d, f.c)]) { this.cuts.set(k, way); if (lock) this.locks.add(k); } };
      const mid = (pos: number, line: number): [number, number] => (e.axis === "x" ? [this.X(pos) , this.Z(line)] : [this.X(line), this.Z(pos)]);
      const clear = (from: number, to: number, deep: number) => { // nothing may stand in front of an opening
        for (const [r, c] of [[A, e.c], [B, e.d]] as const) {
          const s = e.axis === "x" ? (c[1] < e.line ? -1 : 1) : (c[0] < e.line ? -1 : 1), l = e.axis === "x" ? this.Z(e.line) : this.X(e.line), p0 = Math.min(l, l + s * deep), p1 = Math.max(l, l + s * deep);
          r.taken.push(e.axis === "x" ? { x0: from, x1: to, z0: p0, z1: p1, soft: true, h: 3 } : { x0: p0, x1: p1, z0: from, z1: to, soft: true, h: 3 });
          r.hung.push({ run: `${e.lv}${e.axis}${e.line}${s}`, from, to });
        }
      };
      if (way === "open") { for (const f of E.filter((g) => g.lv === e.lv)) { cut(f); const p = base(f.axis)(f.pos); this.hole(f.lv, f.axis, f.line, { from: p, to: p + 2, y0: 0, y1: top }); }
        const all = E.filter((g) => g.lv === e.lv); for (const f of all) for (const r of [A, B]) { const c = r === A ? f.c : f.d; r.taken.push({ x0: this.X(c[0]), x1: this.X(c[0]) + 2, z0: this.Z(c[1]), z1: this.Z(c[1]) + 2, soft: true, h: 3 }); } continue; }
      const two = way === "wide" || way === "gate" ? E.find((f) => f !== e && f.lv === e.lv && f.axis === e.axis && f.line === e.line && Math.abs(f.pos - e.pos) === 1) : undefined;
      if ((way === "wide" || way === "gate") && !two) throw new Error(`${a} and ${b}: no room for a wide opening`);
      const c = base(e.axis)(two ? Math.max(e.pos, two.pos) : e.pos) + (two ? 0 : 1), w = way === "vent" ? VENT.w : way === "wide" ? 3 : way === "gate" ? (B.kind === "exit" || A.kind === "exit" ? 3 : 2.6) : way === "window" ? 1.6 : DOOR.w, hh = way === "vent" ? VENT.h : way === "wide" ? 2.7 : way === "gate" ? 2.6 : way === "window" ? 2.2 : DOOR.h;
      this.hole(e.lv, e.axis, e.line, { from: c - w / 2, to: c + w / 2, y0: way === "window" ? 1.05 : 0, y1: hh });
      if (way !== "window") { cut(e); if (two) cut(two); }
      clear(c - w / 2 - 0.35, c + w / 2 + 0.35, way === "window" ? 0.3 : way === "vent" ? 1.1 : 1.7);
      const [px, pz] = mid(0, e.line), cx = e.axis === "x" ? c : px, cz = e.axis === "x" ? pz : c, yaw = e.axis === "x" ? 0 : Math.PI / 2;
      const trim = { door: "frame", arch: "frame", wide: "framewide", gate: "framegate", vent: "framevent", window: "framewindow" }[way as "door"];
      this.props.push({ kind: `${trim}${card ? ":" + card : ""}`, at: [cx, y, cz], yaw });
      if (way === "door") this.doors.push({ at: [cx, y, cz], along: e.axis, w, h: hh, ...(lock ? { lock } : {}) });
      if (way !== "vent" && way !== "window") { const f = (e.axis === "x" ? e.c[1] < e.line : e.c[0] < e.line) ? -1 : 1; A.ways.push(e.axis === "x" ? { x: cx, z: cz + f } : { x: cx + f, z: cz }); B.ways.push(e.axis === "x" ? { x: cx, z: cz - f } : { x: cx - f, z: cz }); }
      // Names over doors, readable from the side you come from. Locked ones get a panel in the card's colour
      const first = e.axis === "x" ? e.c[1] < e.line : e.c[0] < e.line;
      for (const [other, s] of [[B, first ? -1 : 1], [A, first ? 1 : -1]] as const) {
        const nx = e.axis === "x" ? 0 : s, nz = e.axis === "x" ? s : 0, face = Math.atan2(nx, nz);
        if (way === "gate") { const g: Facing = { at: [cx + nx * 0.22, y + 2.85, cz + nz * 0.22], yaw: face }; if (other.kind === "exit") this.signs[other.id] = g; else if (other.kind === "vault") this.signs.vault = g; continue; }
        if (way === "vent" || way === "window") continue;
        if (!HALLS.has(other.kind)) this.props.push({ kind: `sign:${card ?? other.look.tint}:${other.name}${price ? `~$${Number(lock).toLocaleString("en-US")}` : card ? `~${card[0].toUpperCase()}${card.slice(1)} card` : ""}`, at: [cx + nx * 0.19, y + 2.75, cz + nz * 0.19], yaw: face });
        if (card) this.props.push({ kind: `cardpanel:${card}`, at: [cx + nx * 0.17 + (e.axis === "x" ? 1 : 0), y + 1.3, cz + nz * 0.17 + (e.axis === "x" ? 0 : 1)], yaw: face });
      }
      if (way === "gate") { const other = [A, B].find((r) => r.kind === "exit" || r.kind === "vault")!; this.gates[other.id] = { c: [cx, y + 1.3, cz], s: e.axis === "x" ? [w, 2.6, 0.24] : [0.24, 2.6, w] }; }
    }
  }

  // ---- blocks
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: string, more: Partial<Box> = {}) { if (x1 - x0 > 0.01 && y1 - y0 > 0.01 && z1 - z0 > 0.01) this.boxes.push({ c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], s: [x1 - x0, y1 - y0, z1 - z0], mat, ...more }); }
  private wallMat = (r: R | undefined, o: R | undefined) => { const q = r ?? o!; return `${q.look.wall}:${q.look.tint}`; };

  private walls() {
    for (const [lv, g] of this.grid) {
      const y0 = lv * STOREY, xs = [...g.keys()].map((k) => Math.floor(k / 1000) - 100), zs = [...g.keys()].map((k) => (k % 1000) - 100), lo = [Math.min(...xs), Math.min(...zs)], hi = [Math.max(...xs) + 1, Math.max(...zs) + 1];
      const cell = (x: number, z: number) => g.get(key(x, z)), solid = (axis: "x" | "z", line: number, pos: number) => (axis === "x" ? cell(pos, line - 1) !== cell(pos, line) : cell(line - 1, pos) !== cell(line, pos));
      for (const axis of ["x", "z"] as const) {
        const [L, P] = axis === "x" ? [1, 0] : [0, 1], M = axis === "x" ? this.X : this.Z, N = axis === "x" ? this.Z : this.X;
        for (let line = lo[L]; line <= hi[L]; line++) for (let pos = lo[P]; pos < hi[P]; ) {
          if (!solid(axis, line, pos)) { pos++; continue; }
          const sides = (p: number) => (axis === "x" ? [cell(p, line - 1), cell(p, line)] : [cell(line - 1, p), cell(line, p)]), [a, b] = sides(pos); let end = pos + 1;
          while (end < hi[P] && solid(axis, line, end) && sides(end)[0] === a && sides(end)[1] === b) end++;
          // Corners: walls along x run through, walls along z stop against them, so no two faces share a place
          const node = (p: number, dir: number) => { const mine = solid(axis, line, dir > 0 ? p : p - 1), cross = axis === "x" ? solid("z", p, line - 1) || solid("z", p, line) : solid("x", p, line - 1) || solid("x", p, line); return axis === "x" ? (mine ? 0 : cross ? HALF : 0) : cross ? -HALF : 0; };
          const from = M(pos) - node(pos, -1), to = M(end) + node(end, 1), c = N(line), mat = `${this.wallMat(a, b)}|${this.wallMat(b, a)}`;
          const over = this.grid.has(lv + 1) && [a, b].some((r) => r && r.cells.some(([i, j]) => this.at(lv + 1, i, j)));
          const top = over || (a?.tall && lv < a.lv + a.tall) || (b?.tall && lv < b.lv + b.tall) ? y0 + Math.max(STOREY - 0.01, ...[a, b].map((r) => (r && !r.tall ? r.look.h + 0.1 : 0))) : y0 + Math.max(a?.look.h ?? 0, b?.look.h ?? 0) + 0.1;
          const put = (p0: number, p1: number, h0: number, h1: number) => (axis === "x" ? this.box(p0, p1, h0, h1, c - HALF, c + HALF, mat) : this.box(c - HALF, c + HALF, h0, h1, p0, p1, mat));
          let p = from; const cuts = (this.holes.get(`${lv}${axis}${line}`) ?? []).filter((h) => h.from >= M(pos) - 0.01 && h.to <= M(end) + 0.01).sort((h, k) => h.from - k.from);
          for (const h of cuts) { const a0 = Math.max(h.from, from), a1 = Math.min(h.to, to); if (a0 > p) put(p, a0, y0, top); put(a0, a1, y0, y0 + h.y0); put(a0, a1, y0 + h.y1, top); p = Math.max(p, a1); }
          put(p, to, y0, top); pos = end;
        }
      }
    }
  }
  /** Splits a set of cells into a few big rectangles. */
  private blocks(cells: [number, number][]) {
    const left = new Set(cells.map(([x, z]) => key(x, z))), out: Rect[] = [];
    for (const [x, z] of [...cells].sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
      if (!left.has(key(x, z))) continue;
      let w = 1, d = 1; while (left.has(key(x + w, z))) w++;
      while (Array.from({ length: w }, (_, i) => left.has(key(x + i, z + d))).every(Boolean)) d++;
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) left.delete(key(x + i, z + j));
      out.push([x, z, w, d]);
    }
    return out;
  }
  private slabs() {
    for (const r of this.rooms) {
      const y = r.lv * STOREY, top = y + (r.tall ?? 0) * STOREY, { floor, ceil, h } = r.look, parts = this.blocks(r.cells);
      for (const [x, z, w, d] of parts) { const a = [this.X(x), this.X(x + w), this.Z(z), this.Z(z + d)]; this.box(a[0], a[1], y - 0.3, y, a[2], a[3], floor); this.box(a[0], a[1], top + h, top + h + 0.15, a[2], a[3], ceil, { roof: true }); }
      if (!r.up) continue;
      const [ux, uz] = DIRS[r.up], [x, z, w, d] = r.rects[0], long = Math.max(w, d) * 2, run = long - 2, x0 = this.X(x), x1 = this.X(x + w), z0 = this.Z(z), z1 = this.Z(z + d);
      const strip = (a: number, b: number, h0: number, h1: number, mat: string) => (uz < 0 ? this.box(x0, x1, h0, h1, z1 - b, z1 - a, mat) : uz > 0 ? this.box(x0, x1, h0, h1, z0 + a, z0 + b, mat) : ux > 0 ? this.box(x0 + a, x0 + b, h0, h1, z0, z1, mat) : this.box(x1 - b, x1 - a, h0, h1, z0, z1, mat));
      for (let i = 0; i < STEPS; i++) { const t = (STOREY * (i + 1)) / STEPS; strip((run * i) / STEPS, (run * (i + 1)) / STEPS, y + Math.max(0, t - 0.6), y + t, "steel"); }
      strip(run, long, y + STOREY - 0.3, y + STOREY, "steel");
    }
  }

  // ---- finding room for things
  private findRuns() {
    for (const r of this.rooms) {
      const cells = new Set(r.cells.map(([x, z]) => key(x, z)));
      for (const [axis, dx, dz] of [["x", 0, -1], ["x", 0, 1], ["z", -1, 0], ["z", 1, 0]] as const) {
        const mine = r.cells.filter(([x, z]) => !cells.has(key(x + dx, z + dz))).map(([x, z]) => (axis === "x" ? [z + (dz > 0 ? 1 : 0), x] : [x + (dx > 0 ? 1 : 0), z])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        for (let i = 0; i < mine.length; ) { let j = i + 1; while (j < mine.length && mine[j][0] === mine[i][0] && mine[j][1] === mine[j - 1][1] + 1) j++;
          const M = axis === "x" ? this.X : this.Z, N = axis === "x" ? this.Z : this.X; r.runs.push({ axis, line: N(mine[i][0]), from: M(mine[i][1]), to: M(mine[j - 1][1] + 1), nx: -dx, nz: -dz }); i = j; }
      }
    }
  }
  /** Long halls get pairs of half walls to weave round, so nobody sees (or runs) straight from end to end. */
  private baffles() {
    for (const r of this.rooms) {
      if (!["corridor", "hall", "tunnel"].includes(r.kind)) continue;
      for (const u of r.runs) {
        if (u.nx + u.nz < 0 || u.to - u.from < 15) continue;
        const X = (a: number, b: number): [number, number, number, number] => (u.axis === "x" ? [a, b, u.line, u.line + 4] : [u.line, u.line + 4, a, b]);
        let last = u.from - 4;
        for (let t = u.from + 6; t < u.to - 6; t += 1) {
          if (t - last < 13) continue;
          const [x0, x1, z0, z1] = X(t - 0.7, t + 3), y = r.lv * STOREY, top = y + r.look.h, m = this.wallMat(r, r), mat = `${m}|${m}`, long = 2.2;
          if (!this.free(r, x0, x1, z0 + HALF + 0.01, z1 - HALF - 0.01) && !this.free(r, x0 + (u.axis === "z" ? HALF + 0.01 : 0), x1 - (u.axis === "z" ? HALF + 0.01 : 0), z0 + (u.axis === "x" ? HALF + 0.01 : 0), z1 - (u.axis === "x" ? HALF + 0.01 : 0))) continue;
          const side = this.rnd() < 0.5;
          for (const [s, first] of [[t, side], [t + 2.2, !side]] as const) { const a = first ? u.line + HALF : u.line + 4 - long, b = first ? u.line + long : u.line + 4 - HALF; u.axis === "x" ? this.box(s - 0.12, s + 0.12, y, top, a, b, mat) : this.box(a, b, y, top, s - 0.12, s + 0.12, mat); }
          r.taken.push({ x0, x1, z0, z1, soft: true, h: 3 }); const l = this.lineKey(r, u), far = l.slice(0, -1).replace(/(-?\d+(\.\d+)?)$/, (n) => String(Number(n) + 2)) + "-1"; r.hung.push({ run: l, from: t - 0.2, to: t + 2.5 }, { run: far, from: t - 0.2, to: t + 2.5 }); last = t;
        }
      }
    }
  }
  private lineKey(r: R, u: Run) { const l = u.axis === "x" ? (u.line - this.oz - 0.5) / 2 : (u.line - this.ox - 0.5) / 2; return `${r.lv}${u.axis}${l}${u.axis === "x" ? u.nz : u.nx}`; }
  inRoom(r: R, x0: number, x1: number, z0: number, z1: number) { for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [z0, (z0 + z1) / 2, z1]) if (this.at(r.lv, Math.floor((x - this.ox - 0.5) / 2), Math.floor((z - this.oz - 0.5) / 2)) !== r) return false; return true; }
  free(r: R, x0: number, x1: number, z0: number, z1: number, soft = true) { return this.inRoom(r, x0 - HALF, x1 + HALF, z0 - HALF, z1 + HALF) && !r.taken.some((t) => (soft || !t.soft) && x1 > t.x0 && x0 < t.x1 && z1 > t.z0 && z0 < t.z1); }
  /** Puts a thing down for good: what you see, what you bump into, where loot can lie. */
  put(r: R, kind: string, x: number, z: number, yaw: number, y = 0) {
    const T = THINGS[kind.split(":")[0]], cos = Math.cos(yaw), sin = Math.sin(yaw), Y = r.lv * STOREY + y, turn = (a: number, b: number) => [x + a * cos + b * sin, z - a * sin + b * cos];
    if (!T) throw new Error(`no thing called ${kind}`);
    this.steps?.push([this.boxes.length, this.props.length, r.taken.length, this.tops.length, this.hides.length]); this.props.push({ kind, at: [x, Y, z], yaw });
    const flat = Math.abs(cos) > 0.5;
    for (const [a, h, b, w, t, d] of T.solid ?? [[0, T.s[1] / 2, 0, ...T.s]]) { const [px, pz] = turn(a, b); this.boxes.push({ c: [px, Y + h, pz], s: flat ? [w, t, d] : [d, t, w], unseen: true }); }
    const [w, d] = flat ? [T.s[0], T.s[2]] : [T.s[2], T.s[0]];
    if (T.solid?.length !== 0) r.taken.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, soft: false, h: y + T.s[1] });
    for (const [a, h, b] of T.tops ?? []) { const [px, pz] = turn(a, b); this.tops.push({ at: [px, Y + h, pz], room: r }); }
    if (T.hide) { const [px, pz] = turn(0, T.s[2] / 2 + 0.45); this.hides.push({ at: [px, Y, pz], yaw }); }
  }
  /** Tries to stand something with its back to this wall, leaving space in front of it. */
  against(r: R, u: Run, kind: string, t: number, front = 1.1) {
    const [w, , d] = THINGS[kind].s, back = HALF + 0.01, x = u.axis === "x" ? t : u.line + u.nx * (back + d / 2), z = u.axis === "x" ? u.line + u.nz * (back + d / 2) : t, hw = u.axis === "x" ? w / 2 : d / 2, hd = u.axis === "x" ? d / 2 : w / 2;
    if (t - w / 2 < u.from + HALF + 0.02 || t + w / 2 > u.to - HALF - 0.02 || !this.free(r, x - hw, x + hw, z - hd, z + hd)) return false;
    const f = { x0: x - hw + (u.nx < 0 ? -front : 0), x1: x + hw + (u.nx > 0 ? front : 0), z0: z - hd + (u.nz < 0 ? -front : 0), z1: z + hd + (u.nz > 0 ? front : 0) };
    if (!this.free(r, f.x0 + 0.05, f.x1 - 0.05, f.z0 + 0.05, f.z1 - 0.05, false) || r.hung.some((h) => h.run === this.lineKey(r, u) + "!" && t + w / 2 > h.from && t - w / 2 < h.to)) return false;
    this.put(r, kind, x, z, Math.atan2(u.nx, u.nz)); r.taken.push({ ...f, soft: true, h: 0 }); return true;
  }
  /** Up to n things in a row along the walls. gap: space between them; loose: random extra space, so rows look used. */
  row(r: R, kind: string, n: number, gap = 0.04, loose = 0) {
    const w = THINGS[kind].s[0], runs = r.runs.filter((u) => u.to - u.from > w + 0.4), first = Math.floor(this.rnd() * runs.length); let done = 0;
    for (let i = 0; i < runs.length && done < n; i++) { const u = runs[(first + i) % runs.length]; for (let t = u.from + 0.2 + w / 2 + this.rnd() * loose; t <= u.to - 0.2 - w / 2 && done < n; ) { if (this.against(r, u, kind, t)) { done++; t += w + gap + this.rnd() * loose; } else t += 0.25; } }
    return done;
  }
  /** One thing at a time in random places along the walls. */
  spread(r: R, kind: string, n: number, front = 1.1) { const w = THINGS[kind].s[0], runs = r.runs.filter((u) => u.to - u.from > w + 0.4); let done = 0; for (let i = 0; i < 60 && done < n && runs.length; i++) { const u = this.pick(runs); if (this.against(r, u, kind, u.from + 0.2 + w / 2 + this.rnd() * (u.to - u.from - 0.4 - w), front)) done++; } return done; }
  /** Free-standing, with room to walk all the way round. u, v: where in the room's first rectangle, 0 to 1. */
  stand(r: R, kind: string, u: number, v: number, yaw = 0, margin = 1.15, y = 0) {
    const [x, z, w, d] = r.rects[0], px = this.X(x) + u * w * 2, pz = this.Z(z) + v * d * 2, T = THINGS[kind], flat = Math.abs(Math.cos(yaw)) > 0.5, hw = (flat ? T.s[0] : T.s[2]) / 2, hd = (flat ? T.s[2] : T.s[0]) / 2;
    if (!this.free(r, px - hw, px + hw, pz - hd, pz + hd) || !this.free(r, px - hw - margin, px + hw + margin, pz - hd - margin, pz + hd + margin, false) && margin > 0) return false;
    this.put(r, kind, px, pz, yaw, y); return true;
  }
  /** Rows of the same thing across the middle of a room. */
  field(r: R, kind: string, gapX: number, gapZ: number, yaw = 0, each?: (x: number, z: number) => void, edge = 1.5) {
    const [x, z, w, d] = r.rects[0], T = THINGS[kind], flat = Math.abs(Math.cos(yaw)) > 0.5, sx = flat ? T.s[0] : T.s[2], sz = flat ? T.s[2] : T.s[0], W = w * 2 - edge * 2, D = d * 2 - edge * 2;
    const nx = Math.max(0, Math.floor((W + gapX) / (sx + gapX))), nz = Math.max(0, Math.floor((D + gapZ) / (sz + gapZ))), px = (W - nx * sx - (nx - 1) * gapX) / 2, pz = (D - nz * sz - (nz - 1) * gapZ) / 2; let done = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const cx = this.X(x) + edge + px + sx / 2 + i * (sx + gapX), cz = this.Z(z) + edge + pz + sz / 2 + j * (sz + gapZ); if (!this.free(r, cx - sx / 2, cx + sx / 2, cz - sz / 2, cz + sz / 2) || !this.free(r, cx - sx / 2 - 0.7, cx + sx / 2 + 0.7, cz - sz / 2 - 0.7, cz + sz / 2 + 0.7, false) && gapX > 0.5 && gapZ > 0.5) continue; this.put(r, kind, cx, cz, yaw); each?.(cx, cz); done++; }
    return done;
  }
  /** Things on a wall, clear of doors, tall furniture and each other. y: height of the thing's bottom edge. */
  hang(r: R, kind: string, n: number, y: number) {
    const [w, h, d] = THINGS[kind.split(":")[0]]?.s ?? [1.5, 0.3, 0.04]; let done = 0; const runs = r.runs.filter((u) => u.to - u.from > w + 0.5);
    for (let i = 0; i < 40 && done < n && runs.length; i++) {
      const u = this.pick(runs), t = u.from + 0.3 + w / 2 + this.rnd() * (u.to - u.from - 0.6 - w), k = this.lineKey(r, u), x = u.axis === "x" ? t : u.line + u.nx * (HALF + d / 2), z = u.axis === "x" ? u.line + u.nz * (HALF + d / 2) : t;
      if (r.hung.some((q) => (q.run === k || q.run === k + "!") && t + w / 2 + 0.1 > q.from && t - w / 2 - 0.1 < q.to)) continue;
      const near = (q: Taken) => !q.soft && q.h > y - 0.05 && (u.axis === "x" ? t + w / 2 > q.x0 && t - w / 2 < q.x1 && Math.min(Math.abs(q.z0 - u.line), Math.abs(q.z1 - u.line)) < 0.4 : t + w / 2 > q.z0 && t - w / 2 < q.z1 && Math.min(Math.abs(q.x0 - u.line), Math.abs(q.x1 - u.line)) < 0.4);
      if (r.taken.some(near)) continue;
      r.hung.push({ run: k, from: t - w / 2, to: t + w / 2 }); this.props.push({ kind, at: [x, r.lv * STOREY + y, z], yaw: Math.atan2(u.nx, u.nz) }); done++; void h;
    }
    return done;
  }
  /** Litter lying about. */
  strew(r: R, kind: string, n: number) { for (let i = 0; i < n; i++) { const [cx, cz] = this.pick(r.cells); this.props.push({ kind, at: [this.X(cx) + 0.5 + this.rnd(), r.lv * STOREY + 0.004 + this.rnd() * 0.004, this.Z(cz) + 0.5 + this.rnd()], yaw: this.rnd() * 6.28 }); } }
  /** A place to fit gun parts. */
  workplace(r: R) { const was = this.props.length; if (!this.spread(r, "gunbench", 1, 1.3)) throw new Error(`no space for a bench in ${r.id}`); const p = this.props[was]; this.benches.push({ at: [p.at[0] + Math.sin(p.yaw) * 1.05, p.at[1], p.at[2] + Math.cos(p.yaw) * 1.05], yaw: p.yaw + Math.PI }); }

  /** Rows of something tall across a big room, each leaving a gap at the opposite end from the last. */
  private split(r: R) {
    const kinds = SPLIT[r.kind], n = r.cells.length; if (!kinds || n < 20) return; const use = kinds.slice(0, n < 36 ? 1 : 2), [x, z, w, d] = r.rects[0], along = w >= d, side = this.rnd() < 0.5 ? 0 : 1;
    use.forEach((mix, i) => {
      const names = mix.split(" "), len = (along ? w : d) * 2, from = (along ? this.Z(z) : this.X(x)) + HALF, to = from + (along ? d : w) * 2 - HALF * 2, deep = Math.max(...names.map((n) => THINGS[n].s[2])), start = Math.round(len * (use.length === 1 ? 0.45 : i ? 0.69 : 0.32)) + (along ? this.X(x) : this.Z(z)), end = (i + side) % 2;
      // Four or five metres of something, then a gap to slip through, then more. Slides a little if doors or machines are in the way
      const fits = (l: number) => { const out: [string, number, boolean][] = []; let t = end ? from + 0.02 : from + 2.1, run = 0, k = 0; for (;;) { const kind = names[k++ % names.length], wide = THINGS[kind].s[0]; if (t + wide > (end ? to - 2.1 : to)) break; if (run > 3.2) { t += 2; run = 0; continue; } const c = t + wide / 2; if (along ? this.free(r, l - deep / 2, l + deep / 2, c - wide / 2, c + wide / 2) : this.free(r, c - wide / 2, c + wide / 2, l - deep / 2, l + deep / 2)) out.push([kind, c, run === 0]); t += wide + 0.02; run += wide; } return out; };
      let line = start, best = fits(start); for (const q of [1, -1, 2, -2, 3, -3]) { const f = fits(start + q); if (f.length > best.length) { best = f; line = start + q; } }
      const yaw = (along ? Math.PI / 2 : 0) + (this.rnd() < 0.5 ? Math.PI : 0), out = this.rnd() < 0.5 ? 1 : -1;
      for (const [kind, t, first] of best) {
        along ? this.put(r, kind, line, t, yaw) : this.put(r, kind, t, line, yaw); if (!first || (kind !== "curtain" && kind !== "screenwall" && kind !== "mesh")) continue;
        const e = t - THINGS[kind].s[0] / 2, c = line + out * 1.1, [px, pz] = along ? [c, e] : [e, c], hw = along ? 1 : 0.1, hd = along ? 0.1 : 1; if (this.free(r, px - hw, px + hw, pz - hd, pz + hd)) this.put(r, kind, px, pz, yaw + Math.PI / 2); // a short return at the end makes a bay of it
      }
      if (best.length) r.taken.push(along ? { x0: line - 1.4, x1: line + 1.4, z0: from, z1: to, soft: true, h: 0 } : { x0: from, x1: to, z0: line - 1.4, z1: line + 1.4, soft: true, h: 0 });
    });
  }
  /** The spots in a room a monster-sized body can walk to from its first doorway, on the same 1 m grid the game uses. */
  private walk(r: R) {
    const hard = r.taken.filter((t) => !t.soft), ok = (x: number, z: number) => this.inRoom(r, x - 0.24, x + 0.24, z - 0.24, z + 0.24) && !hard.some((t) => x + 0.41 > t.x0 && x - 0.41 < t.x1 && z + 0.41 > t.z0 && z - 0.41 < t.z1), out = new Map<number, { x: number; z: number }>(), id = (x: number, z: number) => Math.round(x * 2 + 500) * 2000 + Math.round(z * 2 + 500), todo = r.ways.slice(0, 1);
    for (const p of todo) out.set(id(p.x, p.z), p);
    for (let i = 0; i < todo.length; i++) for (const [dx, dz] of Object.values(DIRS)) { const x = todo[i].x + dx, z = todo[i].z + dz; if (out.has(id(x, z)) || !ok(x - dx / 2, z - dz / 2) || !ok(x, z)) continue; const p = { x, z }; out.set(id(x, z), p); todo.push(p); }
    return { list: todo, has: (x: number, z: number, far: number) => todo.some((p) => Math.abs(p.x - x) < far && Math.abs(p.z - z) < far) };
  }
  /** Can you still get from every doorway to every other, and to the computers, lockers and benches in here? */
  private whole(r: R) {
    if (!r.ways.length || r.up) return true; const w = this.walk(r), here = (f: Facing) => this.inRoom(r, f.at[0], f.at[0], f.at[2], f.at[2]) && Math.abs(f.at[1] - r.lv * STOREY) < 2;
    return r.ways.every((p) => w.has(p.x, p.z, 0.1)) && this.terminals.every((t) => { const f = { at: [t.at[0] + Math.sin(t.yaw) * 0.9, t.at[1], t.at[2] + Math.cos(t.yaw) * 0.9] as Spot, yaw: 0 }; return !here(f) || w.has(f.at[0], f.at[2], 0.8); }) && [...this.hides, ...this.benches].every((h) => !here(h) || w.has(h.at[0], h.at[2], 1.05));
  }
  /** Does something to a room, then takes back the last things put down until the room can be walked again. */
  private safely(r: R, act: () => void) {
    this.steps = []; act(); const steps = this.steps; this.steps = null;
    while (steps.length && !this.whole(r)) { const [a, b, c, d, e] = steps.pop()!; this.boxes.length = a; this.props.length = b; r.taken.length = c; this.tops.length = d; this.hides.length = e; }
  }
  private steps: number[][] | null = null;
  /** Tops a room up until it looks used: about one thing every two or three metres of wall, and one per 18 square metres of floor. */
  private fill(r: R) {
    const more = MORE[r.kind]; if (!more) return; const round = r.runs.reduce((a, u) => a + u.to - u.from, 0), stood = r.taken.filter((t) => !t.soft).length;
    for (let i = 0, n = Math.round(round / 2.3) - stood * 0.5; i < n; i++) this.spread(r, this.pick(more[0]), 1);
    if (more[1].length) for (let i = 0, n = Math.round(r.cells.length / 4.5), done = 0; i < 40 && done < n; i++) if (this.stand(r, this.pick(more[1]), 0.12 + this.rnd() * 0.76, 0.12 + this.rnd() * 0.76, this.rnd() < 0.5 ? 0 : Math.PI / 2, 1.15)) done++;
  }
  /** Big rooms get pillars and the beams they carry. */
  private pillars() {
    for (const r of this.rooms) {
      if (HALLS.has(r.kind) || ["range", "cistern", "chapel", "brig", "records", "pharmacy", "store", "lab"].includes(r.kind)) continue; const [x, z, w, d] = r.rects[0]; if (Math.max(w, d) < 7 || Math.min(w, d) < 5) continue;
      const cut = (n: number) => (n < 7 ? [n >> 1] : n < 11 ? [Math.round(n / 3), n - Math.round(n / 3)] : [Math.round(n / 4), n >> 1, n - Math.round(n / 4)]), y = r.lv * STOREY, top = y + r.look.h, mat = `${r.look.wall}:${r.look.tint}`, P = 0.26, beam = r.look.ceil === "ceiltile" ? "plaster" : r.look.ceil, xs = cut(w), zs = cut(d);
      for (const i of xs) for (const j of zs) { const px = this.X(x + i), pz = this.Z(z + j); if (!this.free(r, px - P, px + P, pz - P, pz + P)) continue; this.box(px - P, px + P, y, top, pz - P, pz + P, `${mat}|${mat}`); r.taken.push({ x0: px - P, x1: px + P, z0: pz - P, z1: pz + P, soft: false, h: 3 }); }
      if (w >= d) for (const i of xs) this.box(this.X(x + i) - 0.18, this.X(x + i) + 0.18, top - 0.35, top, this.Z(z), this.Z(z + d), beam, { roof: true }); else for (const j of zs) this.box(this.X(x), this.X(x + w), top - 0.35, top, this.Z(z + j) - 0.18, this.Z(z + j) + 0.18, beam, { roof: true });
    }
  }

  private computers() {
    for (const r of this.rooms) for (let n = r.opts.pc ?? 0, tries = 0; n > 0; tries++) {
      if (tries > 200) throw new Error(`no wall for a computer in ${r.id}`);
      const u = this.pick(r.runs), t = Math.round(u.from + 0.9 + this.rnd() * (u.to - u.from - 1.8)), k = this.lineKey(r, u), w = 0.7; if (t < u.from + 0.8 || t > u.to - 0.8) continue;
      const x = u.axis === "x" ? t : u.line + u.nx * HALF, z = u.axis === "x" ? u.line + u.nz * HALF : t, a = { x0: x - (u.nx ? 0 : w) + Math.min(0, u.nx * 1.5), x1: x + (u.nx ? 0 : w) + Math.max(0, u.nx * 1.5), z0: z - (u.nz ? 0 : w) + Math.min(0, u.nz * 1.5), z1: z + (u.nz ? 0 : w) + Math.max(0, u.nz * 1.5) };
      if (r.taken.some((q) => a.x1 > q.x0 && a.x0 < q.x1 && a.z1 > q.z0 && a.z0 < q.z1) || r.hung.some((q) => q.run === k && t + w > q.from && t - w < q.to)) continue;
      r.taken.push({ ...a, soft: true, h: 3 }); r.hung.push({ run: k, from: t - w, to: t + w }, { run: k + "!", from: t - w, to: t + w }); this.terminals.push({ at: [x, r.lv * STOREY + 1.45, z], yaw: Math.atan2(u.nx, u.nz) }); n--;
    }
  }
  private lights() {
    // Which lamps still work is decided by where they hang, not by the running dice: every desk, crate and gun stays where it was
    const chance = (at: Spot, n: number) => { const v = Math.sin(at[0] * 12.9898 + at[1] * 4.1414 + at[2] * 78.233 + n * 37.719) * 43758.5453; return v - Math.floor(v); };
    const tired = (from: number, hall: boolean, light: string) => { // a pool of light, a weak service lamp, or nothing. Never more than two dark ones in a row down a passage, and never a room without any
      const out = this.lamps.splice(from); let dark = 0, lit = 0;
      out.forEach((l, i) => {
        if (l.red) { this.lamps.push(l); lit++; return; } const p = chance(l.at, 1), last = i === out.length - 1 && !lit, most = hall ? 2 : 1, off = this.bright ? -1 : hall ? 0.42 : light === "lit" ? 0.1 : 0.28, weak = off + (hall ? 0.24 : 0.2);
        if (p < off && dark < most && !last) { dark++; this.props.push({ kind: l.cold ? "deadtube" : "deadbulb", at: [l.at[0], l.at[1] + 0.3, l.at[2]], yaw: 0 }); return; }
        dark = 0; lit++; this.lamps.push(p < weak ? { ...l, cold: hall ? undefined : l.cold, power: (l.power ?? 1) * 0.4 } : l);
      });
    };
    for (const r of this.rooms) { const from = this.lamps.length;
      const { h, cold, light } = r.look, y = (r.lv + (r.tall ?? 0)) * STOREY + h, hall = HALLS.has(r.kind); if (r.kind === "crawl") continue;
      for (const [x, z, w, d] of this.blocks(r.cells)) {
        const nx = Math.max(1, Math.round((w * 2) / (hall ? 9 : 7.5))), nz = Math.max(1, Math.round((d * 2) / (hall ? 9 : 7.5)));
        if (w * d < 2 && !r.up && r.cells.length > 2) continue;
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          const at: Spot = [this.X(x) + ((i + 0.5) / nx) * w * 2, y - 0.3, this.Z(z) + ((j + 0.5) / nz) * d * 2], only = nx * nz === 1 && r.cells.length < 40, p = this.rnd(), yaw = cold && w < d ? Math.PI / 2 : 0;
          if (light === "red") { if ((i + j) % 2 === 0) { this.lamps.push({ at, red: true, power: 0.55 }); continue; } }
          const out = light === "lit" ? 0.12 : light === "dim" ? 0.34 : light === "red" ? 1 : 0.68;
          if (p < out && !(only && light !== "dark" && light !== "red")) { this.props.push({ kind: cold ? "deadtube" : "deadbulb", at: [at[0], y, at[2]], yaw }); continue; }
          this.lamps.push({ at, ...(cold ? { cold } : {}), power: (h > 4 ? 1.7 : 1) * (0.75 + this.rnd() * 0.45) * (light === "dark" ? 0.6 : 1), ...(this.rnd() < 0.1 ? { flicker: true } : {}) });
        }
      }
      if (this.rooms.some((q) => q.opts.pc)) tired(from, hall, light);
    }
  }
  /** Pipes, cable trays and ducts under the ceiling, following the walls. */
  private overhead() {
    for (const r of this.rooms) {
      const { h } = r.look; if (r.up || ["crawl", "exit", "chapel", "shaft"].includes(r.kind) || (!HALLS.has(r.kind) && !["plant", "boilers", "garage", "workshop", "store", "laundry", "kitchen"].includes(r.kind))) continue;
      for (const u of r.runs) {
        const n = Math.round((u.to - u.from) / 2), kind = this.rnd() < 0.55 ? "pipes" : this.rnd() < 0.5 ? "tray" : "duct"; if (n < 2 || this.rnd() < (u.nx + u.nz > 0 ? 0.1 : 0.55)) continue;
        for (let i = 0; i < n; i++) { const t = u.from + 1 + i * 2; this.props.push({ kind, at: [u.axis === "x" ? t : u.line + u.nx * HALF, r.lv * STOREY + h, u.axis === "x" ? u.line + u.nz * HALF : t], yaw: Math.atan2(u.nx, u.nz) }); }
        if (kind === "pipes") for (const [t, s] of [[u.from, 1], [u.to, -1]]) this.props.push({ kind: "pipesup", at: [u.axis === "x" ? t + s * 0.2 : u.line + u.nx * HALF, r.lv * STOREY + h, u.axis === "x" ? u.line + u.nz * HALF : t + s * 0.2], yaw: Math.atan2(u.nx, u.nz) });
      }
    }
  }

  // ---- ways through, in cells: used for signs and to know which rooms are behind a locked door
  private flood(from: R, locked: boolean) {
    const far = new Map<number, number>(), todo: [number, number, number][] = from.cells.map(([x, z]) => [from.lv, x, z]); for (const c of todo) far.set(spot(...c), 0);
    for (let i = 0; i < todo.length; i++) {
      const [lv, x, z] = todo[i], me = this.at(lv, x, z)!, code = spot(lv, x, z), d = far.get(code)!, go = (l: number, a: number, b: number) => { const k = spot(l, a, b); if (!far.has(k)) { far.set(k, d + 1); todo.push([l, a, b]); } };
      if (me.up) for (const l of [me.lv, me.lv + 1]) if (l !== lv) go(l, x, z);
      for (let w = 0; w < 4; w++) { const [dx, dz] = WAYS[w], o = this.at(lv, x + dx, z + dz); if (!o) continue; if (o === me) { go(lv, x + dx, z + dz); continue; } const way = this.cuts.get(code * 4 + w); if (way && way !== "vent" && (locked || (way !== "gate" && !this.locks.has(code * 4 + w)))) go(lv, x + dx, z + dz); }
    }
    return far;
  }
  /** Signs with arrows on corridor walls, each pointing the shorter way to a few places. */
  /** A map of this floor on the wall of every passage, with a dot where it hangs. Rolls its own dice, so nothing else moves. */
  private plans() { const was = this.seed; for (const r of this.rooms) if (["corridor", "hall", "tunnel", "reception", "lifts", "lobby"].includes(r.kind) && r.cells.length > 11) this.hang(r, "plan", r.cells.length > 40 ? 2 : 1, 1.1); this.seed = was; }

  private guide(marks: string[]) {
    const maps = marks.map((id) => ({ r: this.get(id), far: this.flood(this.get(id), true) }));
    for (const r of this.rooms) {
      if (!["corridor", "hall", "tunnel"].includes(r.kind)) continue;
      const was = this.props.length; this.hang(r, "sign:grey:?", r.cells.length > 30 ? 2 : 1, 1.75);
      for (const p of this.props.slice(was)) {
        const nx = Math.round(Math.sin(p.yaw)), nz = Math.round(Math.cos(p.yaw)), cx = Math.floor((p.at[0] + nx * 0.6 - this.ox - 0.5) / 2), cz = Math.floor((p.at[2] + nz * 0.6 - this.oz - 0.5) / 2);
        const lines = maps.map(({ r: m, far }) => { const d = (k: number) => far.get(spot(r.lv, cx + nz * -k, cz + nx * k)) ?? 1e9, here = d(0); return { m, here, left: d(1) < d(-1) }; }).filter((l) => l.here < 1e9 && l.here > 3).sort((a, b) => a.here - b.here).slice(0, 3);
        if (!lines.length) { this.props.splice(this.props.indexOf(p), 1); continue; }
        p.kind = `sign:${r.look.tint}:${lines.map((l) => (l.left ? `< ${l.m.name}` : `${l.m.name} >`)).join("|")}`;
      }
    }
  }

  finish(id: string, name: string, o: { spawn: string; monster?: string; exits?: string[]; vault?: string; generators?: { exits: string; vault: string }; marks: string[]; custom?: (k: Kit) => void }): MapDef & { lamps: KitLamp[]; rich: number } {
    this.open(); this.walls(); this.slabs(); this.findRuns(); if (o.vault) this.baffles(); // walls across long halls hide the monster from far off; in Zombies they would only be in the way
    const reach = this.flood(this.get(o.spawn), false); for (const r of this.rooms) r.locked = !r.cells.some(([x, z]) => reach.has(spot(r.lv, x, z)));
    // Generators first: they are solid, 2.4 m wide, and the monster needs the floor on both sides
    const gen = (rid: string): { at: Spot } => { const r = this.get(rid), [x, z, w, d] = r.rects[0]; const at: Spot = [this.X(x) + w, r.lv * STOREY, this.Z(z) + d + 0.5]; this.boxes.push({ c: [at[0], at[1] + 0.76, at[2]], s: [2.4, 1.52, 1.2], unseen: true }); r.taken.push({ x0: at[0] - 1.2, x1: at[0] + 1.2, z0: at[2] - 0.6, z1: at[2] + 0.6, soft: false, h: 2 }, { x0: at[0] - 2.2, x1: at[0] + 2.2, z0: at[2] - 2.1, z1: at[2] + 2.1, soft: true, h: 0 }); return { at }; };
    // A place without a round in it, such as the waiting hall, keeps these far below the floor
    const away: Spot = [0, -60, 0], generators = o.generators ? { exits: gen(o.generators.exits), vault: gen(o.generators.vault) } : { exits: { at: away }, vault: { at: away } }, exits = o.exits ?? [];
    const S = this.get(o.spawn), [sx, sz, sw, sd] = S.rects[0], mx = this.X(sx) + sw, mz = this.Z(sz) + sd, spawns: Spot[] = Array.from({ length: 8 }, (_, i) => [mx + ((i % 4) - 1.5) * 1.1, S.lv * STOREY, mz + (i < 4 ? -0.6 : 0.6)]);
    S.taken.push({ x0: mx - 2.4, x1: mx + 2.4, z0: mz - 1.3, z1: mz + 1.3, soft: true, h: 0 });
    const M = this.get(o.monster ?? o.spawn), [ax, az, aw, ad] = M.rects[0], monsterSpawn: Spot = [this.X(ax) + (aw >> 1) * 2 + 1, M.lv * STOREY, this.Z(az) + (ad >> 1) * 2 + 1]; M.taken.push({ x0: monsterSpawn[0] - 1.5, x1: monsterSpawn[0] + 1.5, z0: monsterSpawn[2] - 1.5, z1: monsterSpawn[2] + 1.5, soft: true, h: 0 });
    this.computers(); if (o.vault) this.pillars(); o.custom?.(this);
    for (const r of this.rooms) { const dress = () => DRESS[r.kind]?.(this, r); if (o.exits?.length && !o.vault) this.safely(r, dress); else dress(); if (o.vault) this.safely(r, () => this.split(r)); this.safely(r, () => this.fill(r)); }
    this.guide(o.marks); this.plans(); this.lights(); this.overhead();
    // Loot: no more than a few places a room, more behind locked doors, and those come first in the list
    const paths = new Map<R, ReturnType<Kit["walk"]>>(), near = (t: { at: Spot; room: R }) => { if (HALLS.has(t.room.kind)) return true; let w = paths.get(t.room); if (!w) paths.set(t.room, (w = this.walk(t.room))); return w.list.some((p) => Math.hypot(p.x - t.at[0], p.z - t.at[2]) < 1.7); };
    const count = new Map<R, number>(), vaultLoot: Spot[] = [], loot: Spot[][] = [[], []];
    for (const t of this.tops.map((v) => ({ v, k: this.rnd() })).sort((a, b) => a.k - b.k)) { const { at, room } = t.v, n = count.get(room) ?? 0; if (!near(t.v)) continue; if (room.kind === "vault") { if (vaultLoot.length < 6) vaultLoot.push(at); continue; } if (n >= (room.locked ? 6 : HALLS.has(room.kind) ? 1 : 3)) continue; count.set(room, n + 1); loot[room.locked ? 0 : 1].push(at); }
    const V = o.vault ? this.get(o.vault).rects[0] : null, rect = ([x, z, w, d]: Rect): [number, number, number, number] => [this.X(x), this.X(x + w), this.Z(z), this.Z(z + d)];
    // Hollow shafts and stairs belong to every floor they pass through
    const rooms: RoomDef[] = this.rooms.flatMap((r) => this.blocks(r.cells).map((b) => ({ name: r.name, kind: r.kind, area: rect(b), y: r.lv * STOREY, h: (r.tall ?? 0) * STOREY + r.look.h })));
    return {
      id, name, boxes: this.boxes, rooms, props: this.props, lamps: this.lamps, doors: this.doors, gates: { vault: o.vault ? this.gates[o.vault] : { c: away, s: [1, 1, 1] }, exits: exits.map((e) => this.gates[e]) },
      vaultArea: V ? rect(V) : [0, 0, 0, 0], exitAreas: exits.map((e) => rect(this.get(e).rects[0])), generators, terminals: this.terminals, loot: loot.flat(), vaultLoot, hides: this.hides, benches: this.benches, spawns, monsterSpawn,
      signs: { exits: exits.map((e) => this.signs[e]), vault: this.signs.vault ?? { at: away, yaw: 0 } }, rich: loot[0].length,
    };
  }
  /** The plan as text, for the person drawing it. */
  print(lv: number) { const g = this.grid.get(lv)!, ks = [...g.keys()], xs = ks.map((k) => Math.floor(k / 1000) - 100), zs = ks.map((k) => (k % 1000) - 100); let s = ""; for (let z = Math.min(...zs); z <= Math.max(...zs); z++) { s += String(z).padStart(3) + " "; for (let x = Math.min(...xs); x <= Math.max(...xs); x++) { const r = g.get(key(x, z)); s += !r ? " ." : r.id.slice(0, 2).padStart(2); } s += "\n"; } return s; }
}
