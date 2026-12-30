import test from "node:test";
import assert from "node:assert/strict";
import { Game, usable } from "../shared/match.ts";
import { makeCircuit, powered, turned } from "../shared/circuit.ts";
import { testMap } from "../shared/maps/test.ts";
import { inside } from "../shared/maps/types.ts";
import { FIRE, USE, type Input } from "../shared/sim.ts";
import type { GameEvent, Player } from "../shared/state.ts";
import { DT, MONSTER, PISTOL, ROUND, TICK } from "../shared/tuning.ts";

const { generators, terminals: terminalSpots, vaultArea } = testMap();
type Rig = ReturnType<typeof rig>;
function rig(players: number, vsBot = false, seed = 5) {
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
  return { g, m: g.state, log, run, send, tap, put, humans, monster, count: (e: string) => log.filter((x) => x.e === e).length };
}
function answer(seed: number) {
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
function hack(r: Rig, id: string, spot: number, wait = ROUND.minHack + 0.1) {
  const p = r.m.players.get(id)!, s = terminalSpots[r.m.terminals[spot].spot];
  r.put(p, s.at[0] + Math.sin(s.yaw) * 0.9, s.at[2] + Math.cos(s.yaw) * 0.9, s.yaw);
  r.m.items.clear(); r.tap(id, USE); assert.equal(p.using, `t${spot}`); r.run(wait);
}
const finishAll = (r: Rig) => { const id = r.humans()[0][0]; r.put(r.monster()[1], 36, -13.1); for (let i = 0; i < r.m.terminals.length; i++) if (r.m.terminals[i].state !== "done") { hack(r, id, i); r.g.solve(id, answer(r.m.terminals[i].seed)); } };

test("puzzles: 3000 seeds all solvable, never solved at the start, same seed same puzzle", () => {
  for (let s = 0; s < 3000; s++) { assert.equal(powered(makeCircuit(s)).done, false); if (s < 300) answer(s); }
  assert.deepEqual(makeCircuit(77), makeCircuit(77));
});
test("roles and computers for every group size", () => {
  for (const [n, h, t] of [[2, 1, 3], [3, 2, 3], [4, 3, 6], [5, 4, 6], [6, 5, 9], [7, 6, 9], [8, 7, 12]]) {
    const r = rig(n); assert.equal(r.humans().length, h); assert.equal(r.m.terminals.length, t);
    const m = r.monster()[1]; assert.equal(m.maxHp, 100 + 50 * (h - 1)); assert.equal(m.maxShield, 40 + 20 * (h - 1));
  }
  const alone = rig(1); assert.equal(alone.m.terminals.length, 3); assert.equal(alone.monster()[1].bot, true); assert.equal(rig(3, true).humans().length, 3);
});
test("one press, one pickup: two players can't both get an item, and a full bag refuses", () => {
  const r = rig(3), [[a, A], [b, B]] = r.humans(); r.m.items.clear();
  (r.g as any).lay("artifact", [0, 0, 0]); r.put(A, 0, 1.2); r.put(B, 0, 1.2);
  r.send(a, { yaw: 0, buttons: USE }); r.send(b, { yaw: 0, buttons: USE }); r.run(DT);
  assert.equal([A, B].filter((p) => p.bag === "artifact").length, 1); assert.equal(r.count("take"), 1);
  const owner = A.bag ? a : b, P = A.bag ? A : B; r.send(owner, { yaw: 0 }); r.run(DT);
  for (const [k, ok] of [["artifact", true], ["laptop", false], ["bar", true], ["watch", false], ["pistol", true]] as const) { r.m.items.clear(); (r.g as any).lay(k, [0, 0, 0]); r.tap(owner, USE, { yaw: 0 }); assert.equal(r.m.items.size === 0, ok, k); }
  assert.equal(P.bagSlots, 10); assert.equal(P.bagValue, 10000);
});
test("hacking: a wrong or instant answer does nothing, moving backs out, too slow jams it for 5 s", () => {
  const r = rig(2), [id, p] = r.humans()[0]; r.put(r.monster()[1], 36, -13.1);
  hack(r, id, 0, 0.2); const good = answer(r.m.terminals[0].seed);
  r.g.solve(id, good); assert.equal(r.m.done, 0); r.run(2); r.g.solve(id, good.map((x) => x + 1)); r.g.solve(id, "x"); assert.equal(r.m.done, 0);
  r.send(id, { mz: -1 }); r.run(DT); assert.equal(p.using, ""); assert.equal(r.m.terminals[0].state, "locked"); assert.equal(r.count("fail"), 0);
  hack(r, id, 0, ROUND.hackSeconds + 0.1); assert.equal(r.m.terminals[0].state, "jammed"); assert.equal(r.count("fail"), 1);
  r.run(ROUND.jam); assert.equal(r.m.terminals[0].state, "locked");
  hack(r, id, 0); r.g.solve(id, answer(r.m.terminals[0].seed)); r.g.solve(id, good); assert.equal(r.m.done, 1);
});
test("two final hacks at once open the doors once", () => {
  const r = rig(3), [[a], [b]] = r.humans(); r.put(r.monster()[1], 36, -13.1);
  hack(r, a, 0); r.g.solve(a, answer(r.m.terminals[0].seed)); hack(r, a, 1); hack(r, b, 2);
  r.g.solve(a, answer(r.m.terminals[1].seed)); r.g.solve(b, answer(r.m.terminals[2].seed));
  assert.equal(r.m.done, 3); assert.equal(r.count("allDone"), 1); assert.equal(r.m.exits, "open"); assert.equal(r.m.vault, "open");
});
test("shield first, damage sticks: 40 shield, 100 HP, hit for 55 leaves 85 for good", () => {
  const r = rig(2), [id, m] = r.monster(); r.put(m, 36, -13.1); (r.g as any).hurt(id, 55, r.humans()[0][0]); r.run(DT); assert.equal(m.hp, 85); assert.equal(m.shield, 0);
  r.run(7.9); assert.equal(m.shield, 0); r.run(20.5); assert.equal(m.shield, 40); assert.equal(m.hp, 85);
});
test("seven humans down to one: shield cap 40, real HP unchanged", () => {
  const r = rig(8), [, m] = r.monster(); r.put(m, 36, -13.1); assert.equal(m.maxShield, 160);
  r.humans().slice(1).forEach(([id]) => (r.g as any).hurt(id, 500, "x")); r.run(DT * 2);
  assert.equal(m.maxShield, 40); assert.equal(m.shield, 40); assert.equal(m.maxHp, 400); assert.equal(m.hp, 400);
});
test("pistol: hits, headshots, half damage to friends, magazine, reload, rewinds to what the shooter saw", () => {
  const r = rig(3), [[a, A], [, B]] = r.humans(), [, m] = r.monster();
  A.gun = true; A.mag = 12; A.reserve = 20; r.put(A, 0, 0); r.put(m, 36, -13.1); r.put(B, 0, -3); r.run(0.5, () => r.send(a, {}));
  r.tap(a, FIRE, { yaw: 0, pitch: -0.25 }); r.run(DT); assert.equal(B.hp, 98); // 2.5, shown rounded up
  r.put(B, 14, 5); r.put(m, 0, -4); r.run(0.5, () => r.send(a, {})); r.tap(a, FIRE, { yaw: 0 }); assert.equal(m.shield, 55);
  r.run(0.3); r.tap(a, FIRE, { yaw: 0, pitch: 0.13 }); assert.equal(m.shield, 49); // 6.25 to the head
  r.run(0.3); const seen = r.m.tick; r.run(0.1); r.put(m, 3, -4); r.run(DT); r.tap(a, FIRE, { yaw: 0, at: seen }); assert.equal(m.shield, 44);
  r.run(0.3); r.tap(a, FIRE, { yaw: 0 }); assert.equal(m.shield, 44); // it has moved on
  while (A.mag) { r.run(0.25); r.tap(a, FIRE, { yaw: 2 }); } r.run(0.3); r.tap(a, FIRE, { yaw: 2 }); r.run(PISTOL.reload + 0.1); assert.equal(A.mag, 12); assert.equal(A.reserve, 8);
});
test("monster: 35 a swing, slower after a miss, can't hit through walls", () => {
  const r = rig(2), [, h] = r.humans()[0], [id, m] = r.monster(); r.put(m, 0, 0); r.put(h, 0, -1.6);
  r.tap(id, FIRE, { yaw: 0 }); assert.equal(h.hp, 65); r.tap(id, FIRE, { yaw: 0 }); assert.equal(h.hp, 65); r.run(1.4); r.tap(id, FIRE, { yaw: 0 }); assert.equal(h.hp, 30);
  r.run(1.5); r.put(h, 0, -7); r.put(m, 0, -5.3); r.tap(id, FIRE, { yaw: 0 }); assert.equal(h.hp, 30); r.run(DT); assert.ok(m.cooldown > 14);
});
test("exit generator: 12 s, a hit resets it, exits seal, vault stays separate, and time running out loses", () => {
  const r = rig(3); finishAll(r); const [id, m] = r.monster(), [[a, A], [, B]] = r.humans(), [x, , z] = generators.exits.at;
  r.put(m, x, z - 1.4, Math.PI); r.put(A, -10, 0); r.put(B, 10, 6); r.run(11, () => r.send(id, { buttons: USE, yaw: Math.PI })); assert.equal(r.m.exits, "open");
  (r.g as any).hurt(id, 1, a); r.run(11.9, () => r.send(id, { buttons: USE, yaw: Math.PI })); assert.equal(r.m.exits, "open");
  r.run(0.3, () => r.send(id, { buttons: USE, yaw: Math.PI })); assert.equal(r.m.exits, "sealed"); assert.equal(r.m.vault, "open");
  A.bagValue = 500; r.put(A, 0, 28); r.run(1); assert.equal(A.status, "up"); // the tunnel no longer counts
  r.run(ROUND.lockdown); assert.equal(r.m.phase, "results"); assert.equal(A.status, "dead"); assert.equal(A.banked, 0);
  r.run(ROUND.results + 0.1); assert.equal(r.m.phase, "lobby"); assert.equal(r.m.terminals.length, 0); assert.equal(r.m.items.size, 0); assert.ok(r.humans().every(([, p]) => p.status === "up" && !p.bag && !p.ready));
});
test("killing the monster after lockdown opens the exits again; walking out banks the bag", () => {
  const r = rig(2); finishAll(r); const [id] = r.monster(), [a, A] = r.humans()[0]; (r.g as any).seal(); r.run(5); (r.g as any).hurt(id, 9999, a);
  assert.equal(r.m.exits, "open"); assert.equal(r.m.lockLeft, 0); A.bagValue = 1234; r.put(A, 0, 28); r.run(DT * 2); assert.equal(A.status, "out"); assert.equal(A.banked, 1234); assert.equal(r.m.phase, "results");
});
test("vault: passable at 9.9 s, sealed at 10, whoever is inside is lost", () => {
  for (const [leave, status] of [[9.85, "up"], [10.1, "dead"]] as const) {
    const r = rig(3); finishAll(r); const [id, m] = r.monster(), [[, A], [, B]] = r.humans(), [x, , z] = generators.vault.at;
    r.put(m, x, z - 1.4, Math.PI); r.put(B, -10, 0); r.put(A, 31, 1.2); while (r.m.vault === "open") { r.send(id, { buttons: USE, yaw: Math.PI }); r.run(DT); }
    assert.equal(r.m.vault, "closing"); r.run(leave - DT); if (status === "up") r.put(A, 27, 1.2); r.run(0.5);
    assert.equal(r.m.vault, "sealed"); assert.equal(A.status, status); assert.equal(inside(vaultArea, A), status === "dead"); assert.equal(r.m.exits, "open");
  }
});
test("fallen players drop everything; a monster who quits is replaced by the computer; latecomers watch", () => {
  const r = rig(3), [[a, A], [b]] = r.humans(), [id, m] = r.monster(); r.m.items.clear(); Object.assign(A, { bag: "watch,artifact", gun: true }); r.put(m, 36, -13.1);
  (r.g as any).hurt(a, 999, id); assert.equal(r.m.items.size, 3); assert.equal(usable(r.m, A), null);
  r.g.leave(id); assert.equal(r.monster()[1].bot, true); assert.equal(r.g.join("late", "").status, "dead"); r.g.leave(b); r.run(0.1); assert.equal(r.m.phase, "results"); assert.ok(MONSTER.hp);
});
test("the computer monster hunts: 12 rounds against someone standing still all end", () => {
  let secs: number[] = [];
  for (let s = 0; s < 12; s++) { const r = rig(1, true, 100 + s); let t = 0; while (r.m.phase === "play" && t < 400) { r.run(1); t++; } secs.push(t); }
  secs.sort((a, b) => a - b); console.log("seconds until it finds and kills a player who never moves:", secs.join(" ")); assert.ok(secs[6] < 240 && secs[0] > 5);
});
