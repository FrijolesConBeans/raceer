import assert from "node:assert/strict";
import test from "node:test";
import { computerHunts, Game, usable } from "../shared/match.ts";
import { USE, type Input } from "../shared/sim.ts";
import type { GameEvent, Player } from "../shared/state.ts";
import { MATE, NET, ROUND, TICK, type MateKind } from "../shared/tuning.ts";

function room(bots: number, people = 1, kind: MateKind = "helper", hunts = false) {
  const log: GameEvent[] = [], g = new Game((e) => log.push(e), 7), m = g.state; m.map = "test"; for (let i = 0; i < people; i++) g.join(`p${i}`, ""); g.setBots(bots); if (hunts) g.setBot(false, true);
  const mates = () => [...m.players].filter(([id]) => g.seats.get(id)!.mate), run = (s: number, f?: () => void) => { for (let i = 0; i < s * TICK; i++) { f?.(); g.tick(); } }; let seq = 0;
  const send = (i: Partial<Input>) => g.input("p0", [{ seq: ++seq, mx: 0, mz: 0, yaw: m.players.get("p0")!.yaw, pitch: 0, buttons: 0, at: m.tick, ...i }]);
  const start = () => { g.start(); for (const [id] of mates()) g.seats.get(id)!.mate!.fresh(kind, 0.5); };
  /** Puts the first bot right in front of the first person, with everyone else and the monster far off. */
  const meet = () => { const me = m.players.get("p0")!, [id, bot] = mates()[0]; m.items.clear(); m.players.forEach((p) => { if (p.monster) Object.assign(p, { status: "dead" }); }); Object.assign(bot, { x: me.x + 2, y: me.y, z: me.z }); me.yaw = -Math.PI / 2; return { me, id, bot }; };
  return { g, m, log, mates, run, send, start, meet };
}

test("the host picks how many bots, people come first, and they stay for the next round", () => {
  const r = room(7); assert.equal(r.mates().length, 7); assert.ok(r.mates().every(([, p]) => p.bot && p.name.endsWith("(bot)"))); assert.equal(new Set(r.mates().map(([, p]) => p.name)).size, 7);
  r.g.join("p1", ""); assert.equal(r.m.players.size, NET.maxPlayers); assert.equal(r.mates().length, 6); r.g.leave("p1"); assert.equal(r.mates().length, 7);
  for (const bad of [-3, 99, 1.5, "4", null]) r.g.setBots(bad as number); assert.equal(r.m.bots, 7); assert.equal(r.m.host, "p0");
  r.g.setBots(2); assert.equal(r.mates().length, 2); r.start(); r.g.setBots(5); assert.equal(r.mates().length, 2);
  r.m.players.forEach((p) => { if (!p.monster) p.status = "dead"; }); r.run(ROUND.results + 1); assert.equal(r.m.phase, "lobby"); assert.equal(r.mates().length, 2); assert.equal(r.m.players.size, 3);
});
test("a bot is never the monster, and one person is only the monster if they ask to be", () => {
  const a = room(3); assert.ok(computerHunts(a.m)); a.start(); assert.equal([...a.m.players].find(([, p]) => p.monster)![0], "computer");
  const b = room(3, 1, "helper", true); b.start(); assert.ok(b.m.players.get("p0")!.monster); assert.equal(b.m.players.size, 4);
  const c = room(6, 2); c.g.start(); assert.ok(["p0", "p1"].includes([...c.m.players].find(([, p]) => p.monster)![0]));
});
test("asked along with the use button a helper comes, stays close, and goes when told", () => {
  const r = room(1); r.start(); const { me, id, bot } = r.meet(); assert.deepEqual(usable(r.m, me), { kind: "ask", id }); r.send({ yaw: me.yaw }); r.g.tick(); r.send({ yaw: me.yaw, buttons: USE }); r.g.tick(); assert.equal(bot.follow, "p0");
  assert.deepEqual(r.log.filter((e) => e.e === "answer"), [{ e: "answer", id, to: "p0", yes: true, off: false }]);
  r.run(0.5, () => r.send({ yaw: me.yaw })); r.meet(); r.send({ yaw: me.yaw, buttons: USE }); r.g.tick(); assert.equal(bot.follow, "");
});
test("nobody tags along uninvited: a helper asks, silence is a no, and it doesn't keep asking", () => {
  const r = room(1); r.start(); const { bot } = r.meet(); let asked = 0; const close = () => { r.send({}); if (bot.asks) asked++; };
  r.run(4, close); assert.equal(bot.asks, "p0"); assert.equal(bot.follow, ""); assert.ok(r.log.some((e) => e.e === "say" && e.text.includes("come with you")));
  r.run(MATE.asks + 2, close); assert.equal(bot.asks, ""); assert.equal(bot.follow, ""); asked = 0; r.run(40, close); assert.equal(asked, 0);
});
test("only helpers talk", () => {
  for (const kind of ["loner", "fighter", "coward"] as const) { const r = room(4, 1, kind); r.start(); r.run(60, () => r.send({})); assert.equal(r.log.filter((e) => e.e === "say").length, 0, kind); }
});
test("the round doesn't drag on once no real person is in it", () => {
  const r = room(3); r.start(); r.m.players.forEach((p: Player) => { if (p.monster) p.status = "dead"; }); r.m.players.get("p0")!.status = "dead"; r.run(ROUND.botsOnly - 2); assert.equal(r.m.phase, "play"); r.run(4); assert.equal(r.m.phase, "results");
});
