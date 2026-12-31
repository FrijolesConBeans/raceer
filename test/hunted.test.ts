import assert from "node:assert/strict";
import { test } from "node:test";
import { atLift } from "../shared/hunted.ts";
import { Game, usable } from "../shared/match.ts";
import { laneAt, laneHit, makeBreakers } from "../shared/puzzles.ts";
import { reachable } from "../shared/loot.ts";
import type { GameEvent } from "../shared/state.ts";
import { HUNTED, TICK } from "../shared/tuning.ts";
import { toSolid } from "../shared/world.ts";
import { USE } from "../shared/sim.ts";
import { CREW, PAWNS, SCREAM, STALK } from "../shared/tuning.ts";
import { play } from "../tools/hunted.ts";

function start(people = 1, seed = 3) {
  const log: GameEvent[] = [], g = new Game((e) => log.push(e), seed); for (let i = 0; i < people; i++) g.join(`p${i}`, ""); g.setMode("hunted"); g.start();
  const m = g.state, h = g.hunted as any, p = m.players.get("p0")!, run = (s: number) => { for (let i = 0; i < Math.round(s * TICK) && m.phase === "play"; i++) g.tick(); };
  const at = (spot: number, q = p) => { const s = g.world.def.terminals[m.terminals[spot].spot]; Object.assign(q, { x: s.at[0] + Math.sin(s.yaw) * 1.2, y: s.at[1] - 1.45, z: s.at[2] + Math.cos(s.yaw) * 1.2, yaw: s.yaw, vx: 0, vy: 0, vz: 0 }); };
  let n = 0; const press = (buttons: number, id = "p0") => { const q = m.players.get(id)!; g.input(id, [{ seq: ++n, mx: 0, mz: 0, yaw: q.yaw, pitch: 0, buttons, at: m.tick }]); g.tick(); };
  for (let i = 0; i < people; i++) press(0, `p${i}`); // buttons count as held when a round starts
  const quiet = () => { h.owed.length = 0; h.coming.length = 0; h.minds.clear(); m.pawns.clear(); h.scout = 0; h.wander = 1e9; };
  /** Through one computer the honest way, minus the monsters. */
  const site = () => { const a = m.done * 2; at(a); press(USE); press(0); run(3); g.solve("p0", makeBreakers(m.terminals[a].seed).sequence); quiet(); at(a + 1); press(USE); press(0); hack(a + 1); };
  const hack = (spot: number, to: number = HUNTED.locks) => { const t = m.terminals[spot]; for (let k = 0; k < 40 && t.step < to; k++) { run(3); let ms = 0; while (!laneHit(t.seed, t.step, ms)) ms += 10; g.solve("p0", [t.step, ms]); } };
  const send = () => { for (let k = 0; k < 90 && m.stage === "upload"; k++) { run(1); quiet(); } };
  const board = (id = "p0") => { const [x0, x1, z0, z1] = g.world.def.exitAreas[m.exit]; Object.assign(m.players.get(id)!, { x: (x0 + x1) / 2, y: g.world.def.gates.exits[m.exit].c[1] - 1.3, z: (z0 + z1) / 2, vx: 0, vz: 0 }); };
  return { g, m, h, p, log, run, at, press, quiet, site, hack, send, board, news: (w: string) => log.filter((e) => e.e === "hunted" && e.what === w).length };
}

test("four different places, each with its own breaker, all reachable without a card", () => {
  for (let s = 1; s < 25; s++) { const { g, m } = start(1, s), all = [...m.terminals].map((t) => t.spot); assert.equal(all.length, 8); assert.equal(new Set(all).size, 8); for (const x of all) assert.ok(reachable(g.world).open.includes(x)); }
});
test("only the breaker and computer whose turn it is can be used", () => {
  const { m, p, at, site, send } = start(); for (const n of [1, 2, 3, 6]) { at(n); assert.notEqual(usable(m, p)?.kind, "terminal", `spot ${n} too early`); }
  at(0); assert.deepEqual(usable(m, p), { kind: "terminal", spot: 0 }); site(); assert.equal(m.stage, "upload"); send(); assert.equal(m.done, 1); assert.equal(m.stage, "power");
  at(0); assert.notEqual(usable(m, p)?.kind, "terminal"); at(2); assert.deepEqual(usable(m, p), { kind: "terminal", spot: 2 });
});
test("leaving a hack keeps the pulses caught, and a made-up answer gets nothing", () => {
  const { g, m, at, press, run, hack } = start(); at(0); press(USE); press(0); run(3); g.solve("p0", makeBreakers(m.terminals[0].seed).sequence); at(1); press(USE); press(0);
  const t = m.terminals[1]; hack(1, 2); assert.equal(t.step, 2); press(USE); press(0); assert.equal(t.state, "locked"); assert.equal(t.step, 2);
  press(USE); press(0); let ms = 40_000; while (!laneHit(t.seed, 2, ms)) ms += 10; g.solve("p0", [2, ms]); assert.equal(t.step, 2, "claims more time than has passed"); g.solve("p0", [5, 100]); assert.equal(t.step, 2, "skips ahead");
  run(4); let bad = 0; while (laneHit(t.seed, 2, bad)) bad += 10; g.solve("p0", [2, bad]); assert.equal(t.step, 2); assert.ok(laneAt(t.seed, 2, 0).hi < 1);
});
test("a broken computer is repaired from where it stopped, without a second wave", () => {
  const { m, h, at, press, run, quiet, site, news } = start(); site(); run(8); const sent = m.upload, bursts = h.bursts.length; assert.ok(sent > 20); quiet(); for (let i = 0; i < 20 && m.stage === "upload"; i++) h.gnaw(); assert.equal(m.stage, "repair");
  run(3); quiet(); assert.equal(m.upload, sent); at(1); for (let i = 0; i < HUNTED.repair * TICK + 5; i++) press(USE); assert.equal(m.stage, "upload"); assert.ok(m.upload >= sent && m.upload < sent + 5); assert.equal(h.bursts.length, bursts); assert.equal(news("broken"), 1); assert.equal(m.panel, HUNTED.repaired);
});
test("pawns never go over the limit, and a group meets more of them than one person", () => {
  for (const [n, cap] of [[1, 4], [7, 8]]) { const { m, h, run } = start(n); m.players.forEach((q) => { q.hidden = 0; }); m.stage = "upload"; for (let i = 0; i < 40; i++) h.owed.push({ mode: "panel", kind: "runner" }); let most = 0; for (let i = 0; i < 40; i++) { run(1); h.panel = 100; most = Math.max(most, m.pawns.size); } assert.ok(most > 1 && most <= cap, `${n}: ${most} of ${cap}`); }
});
/** All four done, alarm on. */
const finale = (people = 1) => { const s = start(people); for (let i = 0; i < 4; i++) { s.site(); s.send(); } assert.equal(s.m.done, 4); assert.equal(s.m.stage, "quiet"); s.run(HUNTED.quiet + 0.1); assert.equal(s.m.stage, "escape"); s.h.release = 1e9; s.h.gap = 1e9; s.quiet(); return s; };
test("the fourth computer arms one bomb once, and killing the Alpha changes nothing", () => {
  const { g, m, h, run, news } = finale(); assert.equal(news("alarm"), 1); assert.ok(m.clock > 118); h.release = 0.01; run(0.1); const a = m.players.get("computer")!; assert.ok(a.monster); run(1); g.die("computer", a); run(1); assert.equal(m.phase, "play"); assert.equal(news("alpha"), 1); assert.equal([...m.players.values()].filter((p) => p.monster).length, 1);
});
test("the elevator: called once, comes, waits, leaves early when everyone is on", () => {
  const { g, m, p, run, press, board, news } = finale(), e = toSolid(g.world.def.gates.exits[m.exit]), [x0, x1, z0, z1] = g.world.def.exitAreas[m.exit], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, g0 = g.world.def.gates.exits[m.exit].c, k = Math.hypot(g0[0] - cx, g0[2] - cz);
  Object.assign(p, { x: g0[0] + ((g0[0] - cx) / k) * 1.2, y: g0[1] - 1.3, z: g0[2] + ((g0[2] - cz) / k) * 1.2 }); assert.ok(atLift(e, p)); press(USE); press(0); assert.equal(m.lift, "called"); g.hunted!.call(); assert.equal(news("called"), 1);
  run(HUNTED.arrive + 0.1); assert.equal(m.lift, "here"); board(); run(2); assert.ok(m.liftLeft <= 4); p.bagValue = 500; run(4); assert.equal(p.status, "out"); assert.equal(p.banked, 500); assert.equal(m.phase, "results");
});
test("someone left behind loses, someone down on the elevator gets out", () => {
  const { g, m, h, run, board } = finale(3); g.hunted!.call(); run(HUNTED.arrive + 0.1); board("p0"); board("p1"); m.players.get("p1")!.status = "down"; g.seats.get("p1")!.bleed = 60; run(HUNTED.board + 0.2);
  assert.equal(m.lift, "gone"); assert.deepEqual(["p0", "p1", "p2"].map((i) => m.players.get(i)!.status), ["out", "out", "up"]); h.quiet?.(); run(11); assert.equal(m.players.get("p2")!.status, "dead"); assert.equal(m.phase, "results");
});
test("the bomb wins a tie with the elevator, and running out of time loses", () => {
  const a = finale(); a.g.hunted!.call(); a.run(HUNTED.arrive + 0.1); a.board(); a.h.clock = 1; a.h.lift = 1; a.h.early = 99; a.run(1.2); assert.equal(a.p.status, "dead"); assert.equal(a.news("boom"), 1);
  const b = start(); b.h.clock = 0.5; b.quiet(); b.run(1); assert.equal(b.m.phase, "results"); assert.equal(b.p.status, "dead");
});
test("back to Heist with nothing left over, and bots come along in both", () => {
  const { g, m } = finale(); g.die("p0", m.players.get("p0")!); for (let i = 0; i < 40 * TICK && m.phase !== "lobby"; i++) g.tick(); assert.equal(m.phase, "lobby"); assert.equal(m.pawns.size, 0); assert.equal(m.stage + m.lift, ""); assert.equal(m.players.size, 1);
  g.setBots(3); assert.equal(m.players.size, 4); g.setMode("heist"); assert.equal(m.players.size, 4); g.start(); assert.equal(g.hunted, null); assert.ok([...m.terminals].every((t) => !t.kind)); assert.ok([...m.players.values()].some((p) => p.monster));
});
test("a saved gun comes along, a made-up one doesn't", () => {
  const g = new Game(() => {}, 4); g.join("a", ""); g.join("b", ""); g.setMode("hunted"); g.bring("a", "rifle|dot,vertical,,quiet"); g.bring("b", "rifle|scope,scope,,"); g.start(); const [a, b] = ["a", "b"].map((i) => g.state.players.get(i)!);
  assert.equal(a.primary, "rifle"); assert.equal(a.parts1, "dot,vertical,,quiet"); assert.equal(a.secondary, "pistol"); assert.equal(b.primary, ""); assert.equal(b.secondary, "pistol");
});
test("one person can finish it alone with ordinary inputs", () => { let out = 0; for (let s = 1; s <= 6 && !out; s++) out += play(1, s * 77, "normal", 1).out; assert.ok(out); });

/** One person in the main passage with one pawn a few metres in front, and nothing else about. */
const face = (kind: keyof typeof PAWNS, d: number) => { const s = start(); s.quiet(); s.h.hole = () => null; Object.assign(s.p, { x: -20, y: 0, z: -19.5, yaw: -Math.PI / 2, light: true }); s.p.bandages = 0; const id = s.h.add({ x: -20 + d, y: 0, z: -19.5 }, "hunt", kind), c = s.h.minds.get(id); c.b.yaw = Math.PI / 2; c.age = 1; return { ...s, id, c, gap: () => Math.hypot(c.b.x - s.p.x, c.b.z - s.p.z) }; };
test("a stalker hangs back until it is stared at, and then it comes", () => {
  const a = face("stalker", 12); a.p.yaw = Math.PI / 2; a.run(4); assert.ok(a.gap() > STALK.keep - 1.5, `came to ${a.gap()}`); assert.equal(a.p.hp, 100);
  const b = face("stalker", 12); b.run(6); assert.ok(b.p.hp < 100, "stared at and still waiting");
});
test("a screamer calls more, unless it is hit first", () => {
  const a = face("screamer", 10); a.run(4); assert.ok(a.log.some((e) => e.e === "scream")); assert.ok(a.h.owed.length + a.h.coming.length >= SCREAM.brings[0]);
  const b = face("screamer", 10); for (let i = 0; i < 300 && !b.c.howl; i++) b.run(1 / TICK); assert.ok(b.c.howl > 0); b.g.hunted!.hurt(`pawn:${b.id}`, 1, "p0"); b.run(1.5); assert.equal(b.h.owed.length, 0);
});
test("a brute goes through a barricade far faster than a runner", () => { assert.ok(PAWNS.brute.bar / PAWNS.brute.every > 3 * (PAWNS.runner.bar / PAWNS.runner.every)); const a = face("brute", 3); a.run(3); assert.equal(a.p.hp, 100 - PAWNS.brute.hit); });
test("rare kinds stay rare", () => { const { h, m, run, g } = start(1); m.players.forEach((q) => { q.hidden = 0; }); m.stage = "upload"; g.hunted!; for (let i = 0; i < 30; i++) h.owed.push({ mode: "hunt", kind: i % 2 ? "brute" : "screamer" }); for (let i = 0; i < 40; i++) { run(1); h.panel = 100; const n = (k: string) => [...m.pawns.values()].filter((q) => q.hp && q.kind === k).length; assert.ok(n("brute") <= 1 && n("screamer") <= 1); } });
const crew = () => { const log: GameEvent[] = [], g = new Game((e) => log.push(e), 9); g.join("p0", ""); g.setMode("hunted"); g.setBots(2); g.start(); const h = g.hunted as any, m = g.state; h.hole = () => null; h.wander = 1e9; const spot = (n: number) => { const s = g.world.def.terminals[m.terminals[n].spot]; return { x: s.at[0] + Math.sin(s.yaw) * 1.4, y: s.at[1] - 1.45, z: s.at[2] + Math.cos(s.yaw) * 1.4 }; }; const bots = [...m.players].filter(([, p]) => p.bot); bots.forEach(([, p], i) => Object.assign(p, spot(0), { x: spot(0).x + i * 0.6 })); const run = (s: number) => { for (let i = 0; i < s * TICK; i++) g.tick(); }; return { g, m, h, log, spot, bots, run }; };
test("a bot leaves the job to a person who is there, and does it when nobody is", () => {
  const a = crew(); Object.assign(a.m.players.get("p0")!, a.spot(0)); a.run(CREW.patience + 12); assert.equal(a.m.stage, "power"); assert.ok(a.bots.every(([, p]) => !p.using));
  const b = crew(); b.run(CREW.patience + 45); assert.notEqual(b.m.stage, "power");
});
test("bots don't keep the elevator waiting, and never take the good finds", () => {
  const { g, m, h, bots, run } = crew(); m.stage = "escape"; m.lift = "here"; h.lift = 20; h.early = 5; h.clock = 100; h.release = 1e9; h.gap = 1e9; const [x0, x1, z0, z1] = g.world.def.exitAreas[m.exit], p = m.players.get("p0")!; Object.assign(p, { x: (x0 + x1) / 2, y: g.world.def.gates.exits[m.exit].c[1] - 1.3, z: (z0 + z1) / 2 });
  run(5.2); assert.equal(p.status, "out"); assert.equal(m.lift, "gone"); assert.ok(bots.length === 2);
  const c = crew(), [, bot] = c.bots[0]; c.g.lay("rifle", [bot.x + 1, bot.y, bot.z]); c.g.lay("gem", [bot.x, bot.y, bot.z + 1]); c.run(8); assert.ok(c.bots.every(([, q]) => !q.primary && !q.bag));
});
