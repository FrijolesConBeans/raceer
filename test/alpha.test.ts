import assert from "node:assert/strict";
import { test } from "node:test";
import { computerHunts, Game } from "../shared/match.ts";
import type { GameEvent } from "../shared/state.ts";
import { ALPHA, HUNTED, MONSTER, TICK } from "../shared/tuning.ts";

/** p0 hosts and plays the Alpha against p1. */
const start = (people = 2) => {
  const events: GameEvent[] = [], g = new Game((e) => events.push(e), 9); for (let n = 0; n < people; n++) g.join(`p${n}`, ""); g.setMode("hunted"); g.setGiant(true); g.setBot(false, true); g.start(); const m = g.state, h = g.hunted as any;
  return { g, m, h, events, a: m.players.get("p0")!, p: m.players.get("p1")!, run: (s: number) => { for (let t = 0; t < s * TICK; t++) { for (let n = 1; n < people; n++) { const q = g.seats.get(`p${n}`); if (q) q.hp = 100; } g.tick(); } }, order: (what: string) => { h.told_ = -1e9; g.act("p0", { do: "order", what }); } };
};
test("in Hunted the computer is the Alpha unless the host takes him", () => {
  const g = new Game(() => {}, 3); g.join("p0", ""); g.join("p1", ""); g.setMode("hunted"); assert.equal(computerHunts(g.state), true); g.start(); assert.ok(![...g.state.players.values()].some((p) => p.monster));
  const h = new Game(() => {}, 3); h.join("p0", ""); h.setMode("hunted"); h.setBots(2); h.setBot(false, true); h.start(); assert.equal(h.state.players.get("p0")!.monster, true, "alone with bots works too"); h.setMode("heist");
  const k = new Game(() => {}, 3); k.join("p0", ""); k.join("p1", ""); assert.equal(computerHunts(k.state), false, "Heist still picks one of the people");
});
test("he is loose from the start, far from them, without guns, and no giant comes", () => {
  const { m, a, p, h } = start(); assert.equal(a.monster, true); assert.equal(a.hp, MONSTER.hp * ALPHA.tough); assert.equal(a.primary + a.secondary, ""); assert.equal(p.monster, false); assert.equal(p.secondary, "pistol"); assert.equal(h.giantIn, Infinity); assert.ok(Math.hypot(a.x - p.x, a.z - p.z) > 15); assert.equal(m.terminals.length, 8);
});
test("small ones turn up for him and do what he says", () => {
  const { g, m, h, a, run, order, events } = start(); run(60); assert.ok(h.minds.size >= 2, `${h.minds.size} about`); const all = [...h.minds.values()] as any[];
  for (const c of all) { c.b.x = a.x + 1; c.b.z = a.z; c.b.y = a.y; } const { p: grid } = g.world.nav(), to = grid.find((q) => Math.abs(q.y - a.y) < 0.5 && Math.abs(Math.hypot(q.x - a.x, q.z - a.z) - 18) < 1)!; order(`go:${to.x}:${to.y}:${to.z}`);
  const e = events.filter((x) => x.e === "order").at(-1) as any; assert.equal(e.n, all.length); assert.equal(e.id, "p0"); run(25); const far = (c: any) => Math.hypot(c.b.x - to.x, c.b.z - to.z); assert.ok(all.filter((c) => c.hp > 0 && !c.prey).every((c) => far(c) < ALPHA.post + 3), all.map(far).join());
  order("me:half"); assert.equal(all.filter((c) => c.heel).length, Math.ceil(all.length / 2)); order("me"); run(20); assert.ok(all.filter((c) => !c.prey).every((c) => Math.hypot(c.b.x - a.x, c.b.z - a.z) < 9));
  order("computer"); assert.equal((events.filter((x) => x.e === "order").at(-1) as any).n, -1, "nothing to attack yet"); m.stage = "upload"; order("computer"); assert.ok(all.some((c) => c.mode === "panel"));
});
test("nobody else can give orders, and nonsense is ignored", () => {
  const { g, h, events, order } = start(); g.act("p1", { do: "order", what: "me" }); for (const w of ["go:1:2", "go:a:b:c", "go:9999:0:0", "kill", "x".repeat(99)]) order(w); h.told_ = -1e9; g.act("p0", { do: "order", what: { x: 1 } }); assert.equal(events.filter((e) => e.e === "order").length, 0);
});
test("his map hears loud things roughly, and never someone walking", () => {
  const { g, events, p } = start(); g.noise(p, 7); assert.ok(!events.some((e) => e.e === "ping")); g.noise(p, 50); const e = events.find((x) => x.e === "ping") as any; assert.equal(e.id, "p0"); assert.equal(Math.abs(e.at[0] % 6), 0); assert.ok(Math.abs(e.at[0] - p.x) <= 3); g.noise(p, 50); assert.equal(events.filter((x) => x.e === "ping").length, 1, "one place, once");
});
test("the escape makes him stronger and brings no second one; dead he stays dead and still commands", () => {
  const { g, m, h, a, run, order, events } = start(); const was = a.maxShield; m.done = HUNTED.sites.length; m.stage = "quiet"; h.left = 0.1; run(8); assert.equal(m.stage, "escape"); assert.equal([...m.players.values()].filter((p) => p.monster).length, 1); assert.ok(a.maxShield > was); run(1); assert.ok(a.maxShield > was, "and it lasts");
  g.hurt("p0", 9999, "p1"); assert.equal(a.status, "dead"); run(1); assert.equal(m.phase, "play"); order("free"); assert.ok(events.some((e) => e.e === "order"));
});
test("if he leaves, the computer carries on as the same one", () => { const { g, m, a, run } = start(); a.hp = g.seats.get("p0")!.hp = 60; g.leave("p0"); run(1); assert.equal(m.phase, "play"); const l = [...m.players.values()].filter((p) => p.monster); assert.equal(l.length, 1); assert.ok(l[0].bot && l[0].hp <= 60); });
