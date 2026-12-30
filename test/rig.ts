// Shared by the rules tests: a started round on the test map and a few shortcuts.
import { Game } from "../shared/match.ts";
import type { Input } from "../shared/sim.ts";
import type { GameEvent, Player } from "../shared/state.ts";
import { DT, ROUND, TICK } from "../shared/tuning.ts";
import { AMMO_KINDS, WEAPONS } from "../shared/items.ts";
import assert from "node:assert/strict";
import { makeCircuit, powered, turned } from "../shared/circuit.ts";
import { makePuzzle, meters } from "../shared/puzzles.ts";

export type Rig = ReturnType<typeof rig>;
export function rig(players: number, vsBot = false, seed = 5) {
  const log: GameEvent[] = [], g = new Game((e) => log.push(e), seed), seq = new Map<string, number>();
  g.state.map = "test";
  for (let i = 0; i < players; i++) g.join(`p${i}`, "");
  g.setBot(vsBot); for (let i = 0; i < players; i++) g.ready(`p${i}`, true);
  const run = (s: number, f?: () => void) => { for (let i = 0; i < Math.round(s * TICK); i++) { f?.(); g.tick(); } };
  const send = (id: string, i: Partial<Input>) => { const n = (seq.get(id) ?? 0) + 1; seq.set(id, n); g.input(id, [{ seq: n, mx: 0, mz: 0, yaw: g.state.players.get(id)!.yaw, pitch: 0, buttons: 0, at: g.state.tick, ...i }]); };
  run(ROUND.countdown + 0.1);
  g.state.players.forEach((p, id) => { if (!p.bot) send(id, {}); }); run(DT);
  // Most tests want to count supplies from a lean start, not the full one a round begins with
  g.state.players.forEach((p) => { if (!p.monster) { p.bandages = 2; p.medkits = 0; } });
  const all = () => [...g.state.players.entries()], humans = () => all().filter(([, p]) => !p.monster), monster = () => all().find(([, p]) => p.monster)!;
  const put = (p: Player, x: number, z: number, yaw = 0, y = 0) => Object.assign(p, { x, y, z, yaw, vx: 0, vy: 0, vz: 0 });
  /** Press and let go of a button. */
  const tap = (id: string, buttons: number, extra: Partial<Input> = {}) => { send(id, { buttons, ...extra }); run(DT); send(id, { buttons: 0, ...extra }); run(DT); };
  /** Holds buttons down for s seconds. */
  const hold = (id: string, s: number, buttons: number, extra: Partial<Input> = {}) => run(s, () => send(id, { buttons, ...extra }));
  /** Lays an item on the floor and returns its key. */
  const lay = (kind: string, x: number, z: number, n?: number) => (g as any).lay(kind, [x, 0, z], n) as string;
  const hurt = (id: string, amount: number, by = "x") => (g as any).hurt(id, amount, by);
  return { g, m: g.state, log, run, send, tap, hold, lay, hurt, put, humans, monster, count: (e: string) => log.filter((x) => x.e === e).length };
}
/** Puts a loaded gun in someone's hands. */
export function arm(p: Player, key: string, spare = 0) {
  const w = WEAPONS[key], i = w.slot === "primary" ? 0 : 1;
  p[w.slot] = key; p.hands = w.slot; p.mags[i] = w.magazine; p.ammo[AMMO_KINDS.indexOf(w.ammo)] = spare;
}

/** Solves any computer the way a player would, from what the puzzle shows. */
export function answer(seed: number): number[] {
  const p = makePuzzle(seed);
  if (p.kind === "signal") return [...p.target];
  if (p.kind === "firewall") return [...p.gaps];
  if (p.kind === "memory") return [...p.sequence];
  if (p.kind === "code") return p.columns.map((c, i) => c.indexOf(p.target[i]));
  if (p.kind === "circuit") return wire(seed);
  for (let n = 0; n < 11 ** 4; n++) {
    const a = [0, 1, 2, 3].map((i) => Math.floor(n / 11 ** i) % 11);
    if (meters(p.links, a).every((v, i) => v >= p.goal[i][0] && v <= p.goal[i][1])) return a;
  }
  throw new Error(`balance ${seed} can't be solved`);
}
function wire(seed: number) {
  // Try turns tile by tile along the lit edge until power gets through
  const c = makeCircuit(seed), n = c.tiles.length;
  const solve = (i: number, from: number, seen: Set<number>): boolean => {
    const x = i % 5, y = (i / 5) | 0; if (seen.has(i)) return false; seen.add(i);
    for (let t = 0; t < 4; t++) { const s = turned(c.tiles[i], t); if (!(s & from)) continue; const was = c.turns[i]; c.turns[i] = t;
      if (i === c.outRow * 5 + 4 && s & 2) return true;
      for (const [b, dx, dy, back] of [[1, 0, -1, 4], [2, 1, 0, 8], [4, 0, 1, 1], [8, -1, 0, 2]]) { const a = x + dx, d = y + dy; if (s & b && b !== from && a >= 0 && a < 5 && d >= 0 && d < 4 && solve(d * 5 + a, back, seen)) return true; }
      c.turns[i] = was; }
    seen.delete(i); return false;
  };
  assert.ok(solve(c.inRow * 5, 8, new Set()), `puzzle ${seed} can't be solved`); assert.equal(c.turns.length, n); assert.ok(powered(c).done);
  return c.turns;
}
