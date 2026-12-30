// Shared by the rules tests: a started round on the test map and a few shortcuts.
import { Game } from "../shared/match.ts";
import type { Input } from "../shared/sim.ts";
import type { GameEvent, Player } from "../shared/state.ts";
import { DT, ROUND, TICK } from "../shared/tuning.ts";
import { AMMO_KINDS, WEAPONS } from "../shared/items.ts";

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
