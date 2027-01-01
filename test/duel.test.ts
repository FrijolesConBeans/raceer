import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../shared/match.ts";
import { DUELS, world } from "../shared/maps/index.ts";
import { eyeOf } from "../shared/match.ts";
import { WEAPONS } from "../shared/items.ts";
import { DUEL, TICK } from "../shared/tuning.ts";
import type { GameEvent } from "../shared/state.ts";

const start = (people = 2, map = "boiler") => {
  const events: GameEvent[] = [], g = new Game((e) => events.push(e), 5); for (let n = 0; n < people; n++) g.join(`p${n}`, ""); g.setMode("duel"); g.setMap(map); for (let n = 0; n < people; n++) g.bring(`p${n}`, "rifle|;revolver|;vest2;flash"); g.start();
  return { g, m: g.state, events, p: (n: number) => g.state.players.get(`p${n}`)!, run: (s: number) => { for (let t = 0; t < s * TICK; t++) g.tick(); } };
};
test("both 1v1 maps are about as big as the hall, all in one piece, and the train can be walked through", () => {
  const size = (id: string) => world(id).def.rooms.reduce((n, r) => n + (r.area[1] - r.area[0]) * (r.area[3] - r.area[2]), 0);
  for (const { id } of DUELS) { const w = world(id), { p } = w.nav(); assert.ok(size(id) / size("lobby") > 0.9 && size(id) / size("lobby") < 1.4, id); for (const r of w.def.rooms) assert.ok(p.some((q) => q.x > r.area[0] && q.x < r.area[1] && q.z > r.area[2] && q.z < r.area[3]), `${id}: nobody can get into ${r.name}`); assert.equal(w.def.loot.length, 0); }
  const w = world("subway"), to = { x: -6.5, y: 0.02, z: 7.5 }; assert.ok(w.path({ x: -6.5, y: 0, z: 3.5 }, to).length, "into the carriage"); assert.ok(w.path(to, { x: 6.5, y: 0.02, z: 7.5 }).every((q) => q.y > -0.1), "and through to the next one"); assert.ok(w.path({ x: -6.5, y: 0, z: 3.5 }, { x: 0.5, y: -0.96, z: 9.5 }).length, "behind the train");
});
test("two people start far apart, out of sight, with what they picked", () => {
  for (const { id } of DUELS) { const { g, m, p } = start(2, id); assert.equal(m.map, id); assert.equal(m.players.size, 2, "no computer when two are here"); assert.ok(Math.hypot(p(0).x - p(1).x, p(0).z - p(1).z) > 6); assert.ok(g.see(eyeOf(p(0)), eyeOf(p(1))) < 1); assert.equal(p(0).primary, "rifle"); assert.equal(p(0).vest, 30); assert.equal(m.items.size, 0); }
});
test("a kill scores, the dead come back with everything, and ten wins", () => {
  const { g, m, p, run, events } = start(); g.hurt("p1", 500, "p0"); assert.equal(p(1).status, "dead"); assert.equal(m.kills.get("p0"), 1); assert.equal(m.items.size, 0, "nothing falls on the floor"); assert.ok(events.some((e) => e.e === "kill" && e.id === "p1" && e.by === "p0"));
  run(DUEL.back + 0.2); assert.equal(p(1).status, "up"); assert.equal(p(1).hp, 100); assert.equal(p(1).primary, "rifle"); assert.ok(g.see(eyeOf(p(0)), eyeOf(p(1))) < 1);
  for (let n = 1; n < DUEL.kills; n++) { assert.equal(m.phase, "play"); g.hurt("p1", 500, "p0"); run(DUEL.back + 0.2); } assert.equal(m.phase, "results"); assert.equal(m.kills.get("p0"), DUEL.kills);
});
test("both dying at once doesn't end it, and someone leaving does", () => {
  const { g, m, run } = start(); g.hurt("p1", 500, "p0"); g.hurt("p0", 500, "p1"); run(1); assert.equal(m.phase, "play"); run(3); assert.equal([...m.players.values()].filter((p) => p.status === "up").length, 2); g.leave("p1"); run(0.2); assert.equal(m.phase, "results");
});
test("something comes in when nobody has died for a while, and goes when someone does", () => {
  const { g, m, run, events } = start(2, "subway"); run(DUEL.calm - 2); assert.equal(m.pawns.size, 0); assert.ok(events.some((e) => e.e === "hunted" && e.what === "soon")); run(3); assert.equal(m.stage, "hunt"); assert.ok(m.pawns.size > 0); if (m.players.get("p1")!.status === "up") g.hurt("p1", 500, "p0"); assert.equal(m.stage, "duel"); assert.ok([...m.pawns.values()].every((q) => !q.hp)); run(0.1); assert.ok(m.clock > 80);
});
test("alone you get the computer, and it goes when a second person comes", () => {
  const g = new Game(() => {}, 3); g.join("p0", ""); g.setMode("duel"); assert.equal(g.state.players.size, 2); g.join("p1", ""); assert.equal(g.state.players.size, 2); assert.ok(![...g.state.players.values()].some((p) => p.bot));
  const h = new Game(() => {}, 3); h.join("p0", ""); h.setMode("duel"); h.start(); let shots = 0; for (let t = 0; t < TICK * 60 && h.state.phase === "play"; t++) { h.tick(); if ([...h.state.players.values()].some((p) => p.bot && p.mags[0] < WEAPONS[p.primary].magazine)) shots++; } assert.ok(h.state.kills.size === 2 && shots > 0, "it comes looking for you");
});
test("other modes keep their own maps", () => { const g = new Game(() => {}, 3); g.join("p0", ""); g.setMap("hospital"); g.setMode("duel"); assert.equal(g.state.map, "boiler"); g.setMap("hospital"); assert.equal(g.state.map, "boiler"); g.setMode("heist"); g.setMap("subway"); assert.equal(g.state.map, "bunker"); });
