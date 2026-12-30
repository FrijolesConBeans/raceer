// What the computer monster learns and notices, and what the host's difficulty changes.
import test from "node:test";
import assert from "node:assert/strict";
import { Bot } from "../shared/bot.ts";
import { world } from "../shared/maps/index.ts";
import { doorSolid } from "../shared/world.ts";
import { arm, rig } from "./rig.ts";
import { STYLES, type Level, type Style } from "../shared/tuning.ts";

const w = world("test"), door = { at: [-4, 0, -6], along: "x", w: 2, h: 2.4 } as const;
w.def.doors.splice(0, w.def.doors.length, { ...door, at: [...door.at] }); w.doors.splice(0, w.doors.length, doorSolid(w.def.doors[0]));
const start = (style: Style, level: Level = "hard", seed = 5) => {
  // Hard notices nearly everything; the odds are set to always here so the test is about seeing, not luck
  const r = rig(1, false, seed), [a, A] = r.humans()[0], [mid, m] = r.monster(), seat = r.g.seats.get(mid)!; r.m.items.clear(); seat.bot = new Bot(r.g.rnd, level, style); (seat.bot as any).wit = { ...(seat.bot as any).wit, wits: 1 }; r.put(A, 36, -13.1); r.put(m, -26, 16); (seat.bot as any).asleep = 0; r.run(0.05); r.put(m, -26, 16); r.g.activity.length = 0;
  return { r, a, A, m, bot: seat.bot };
};
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

test("every style turns up, picked at random", () => { const s = new Set<string>(); for (let i = 0; i < 80; i++) s.add(new Bot(Math.random).style); assert.equal(s.size, Object.keys(STYLES).length); });
test("a stalker trails someone who hasn't noticed; a chaser goes straight in", () => {
  const near = (style: Style) => { const { r, A, m } = start(style); r.put(A, -6, 5, -Math.PI / 2); r.put(m, 6, 5, Math.PI / 2); r.run(3); return { d: dist(A, m), hp: A.hp }; };
  const s = near("stalker"), c = near("chaser"); assert.equal(s.hp, 100); assert.ok(s.d > 5, `${s.d}`); assert.ok(c.d < 4 || c.hp < 100, `${c.d}`);
});
test("a stalker strikes in the end", () => { const { r, A, m } = start("stalker"); r.put(A, -6, 5, -Math.PI / 2); r.put(m, 6, 5, Math.PI / 2); let hit = false; r.run(34, () => { hit ||= A.hp < 100; }); assert.ok(hit); });
test("it notices a door that has been opened", () => {
  const { r, m, bot } = start("prowler"), at = { x: -4, z: -6 }; let found = false; // from any of a few places in front of it
  for (const [x, z] of [[-4, -9], [-4.5, -8.5], [-3.5, -8.5], [-4, -3], [-4, -2]]) { r.m.doors[0].open = true; (bot as any).doors = []; bot.clue = null; (bot as any).notice = 0; r.put(m, x, z, z < -6 ? Math.PI : 0); (bot as any).goal = { x, y: 0, z }; r.run(0.05); found ||= !!bot.clue && dist(bot.clue, at) < 3; }
  assert.ok(found);
});
test("it notices when something it saw is gone", () => {
  const { r, m, bot } = start("prowler"); r.put(m, -13, 5, Math.PI / 2); const key = r.lay("watch", -15, 5); (bot as any).notice = 0; (bot as any).goal = { x: -13, y: 0, z: 5 }; r.run(0.1); assert.equal(bot.clue, null);
  r.m.items.delete(key); (bot as any).notice = 0; r.put(m, -13, 5, Math.PI / 2); r.run(0.1); assert.ok(bot.clue && dist(bot.clue, { x: -15, z: 5 }) < 0.5);
});
test("shot from far off, it gets out of the line of fire instead of walking in", () => {
  const { r, a, A, m, bot } = start("chaser"); r.put(A, -14, 5, -Math.PI / 2); r.put(m, 2, 5, Math.PI / 2); arm(A, "rifle", 40); r.hurt(r.monster()[0], 30, a); r.run(0.1); assert.ok((bot as any).cover > 0); const { x, z } = m; r.run(1.5); assert.ok(dist(m, { x, z }) > 2);
});
test("the more people hide, the more it looks in lockers", () => { const { bot } = start("chaser"); const b = bot.habit; bot.learnHide(); bot.learnHide(); assert.equal(bot.habit, b + 2); });
test("only a lobby can change the difficulty, and only to a real one", () => { const r = rig(1); r.g.setLevel("hard"); assert.equal(r.m.level, "normal"); });
