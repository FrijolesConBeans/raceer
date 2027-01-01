import assert from "node:assert/strict";
import { test } from "node:test";
import { tryCode } from "../server/code.ts";
import { Game } from "../shared/match.ts";
import { FLY } from "../shared/sim.ts";
import { AMMO_KINDS, CARDS } from "../shared/items.ts";
import { makePuzzle } from "../shared/puzzles.ts";
import { rig } from "./rig.ts";

const heist = (people = 3) => { const r = rig(people, true), m = r.g.state, [a, b] = [m.players.get("p0")!, m.players.get("p1")!], act = (what: string, to = "me", extra = "") => r.g.admin.act("p0", { do: what, to, what: extra }); return { r, g: r.g, m, a, b, act }; };
const hunted = () => { const log: any[] = [], g = new Game((e) => log.push(e), 7); g.join("p0", ""); g.join("p1", ""); g.setMode("hunted"); g.start(); const m = g.state; return { g, m, log, a: m.players.get("p0")!, b: m.players.get("p1")!, act: (what: string, to = "me", extra = "") => g.admin.act("p0", { do: what, to, what: extra }), run: (s: number) => { for (let t = 0; t < s * 60; t++) { for (const id of ["p0", "p1"]) { const q = g.seats.get(id); if (q) q.hp = Math.max(q.hp, 100); } g.tick(); } } }; };

test("the code: only the right one, none when it is too short, and a wait after too many tries", () => {
  const t = 1e9; assert.equal(tryCode("short", "short", t), "off"); assert.equal(tryCode("big-secret", "big-secret", t), "ok"); assert.equal(tryCode("big-secret", "", t), "no", "the easy one is something else"); assert.equal(tryCode({ a: 1 }, "big-secret", t), "no");
  for (let n = 0; n < 6; n++) assert.equal(tryCode("nope" + n, "big-secret", t), "no"); assert.equal(tryCode("big-secret", "big-secret", t), "wait"); assert.equal(tryCode("big-secret", "big-secret", t + 11 * 60_000), "ok");
});
test("gives guns, ammo, cards, armor and heals, to one or to everyone", () => {
  const { a, b, act, m } = heist(); assert.match(act("give", "me", "rifle"), /given/); assert.equal(a.primary, "rifle"); assert.equal(a.hands, "primary"); assert.ok(a.mags[0] > 0); act("give", "all", "cards"); assert.equal(b.cards, Object.keys(CARDS).join()); act("give", "p1", "ammo"); assert.ok(b.ammo.every((n: number) => n > 0)); assert.equal(b.ammo.length, AMMO_KINDS.length);
  act("give", "me", "armor"); assert.ok(a.vest > 0); act("give", "me", "heals"); assert.ok(a.medkits > 0); assert.match(act("give", "me", "money"), /only for Zombies/); for (const bad of ["__proto__", "constructor", "nuke"]) assert.match(act("give", "me", bad), /No such/); assert.equal(m.phase, "play");
});
test("the monster and back: everything he had is there again, also when he is killed as him", () => {
  const { g, r, a, b, act, m } = heist(); act("give", "me", "rifle"); act("give", "me", "cards"); a.bag = "watch"; g.seats.get("p0")!.hp = 61; r.run(0.1); const was = JSON.stringify([a.primary, a.secondary, a.cards, a.bag, [...a.ammo], [...a.mags], a.medkits, a.hp]);
  assert.match(act("monster"), /Turned/); assert.equal(a.monster, true); assert.equal(a.primary, ""); assert.ok(a.hp > 100); r.run(1); assert.equal(m.phase, "play"); assert.match(act("monster"), /normal/); assert.equal(a.monster, false); assert.equal(JSON.stringify([a.primary, a.secondary, a.cards, a.bag, [...a.ammo], [...a.mags], a.medkits, a.hp]), was);
  act("monster"); g.hurt("p0", 9999, "p1"); assert.equal(a.monster, false); assert.equal(a.status, "up"); assert.equal(JSON.stringify([a.primary, a.secondary, a.cards, a.bag, [...a.ammo], [...a.mags], a.medkits, a.hp]), was); assert.equal(m.monsterDead, false); assert.equal(b.status, "up");
});
test("alone as the monster the round goes on, and leaving as him leaves no extra monster behind", () => {
  const { g, r, m, act } = heist(1); act("monster"); r.run(2); assert.equal(m.phase, "play"); act("monster"); const two = heist(2); two.act("monster"); two.g.leave("p0"); assert.equal(two.m.players.has("p0"), false); assert.equal([...two.m.players.values()].filter((p) => p.monster).length, 1); void g;
});
test("can't be hurt, flies through walls and lands on a floor, heals, brings back and moves people", () => {
  const { g, r, a, b, act } = heist(); act("safe"); g.hurt("p0", 500, "p1"); assert.equal(a.status, "up"); act("safe");
  act("safe", "me", "fake"); for (let n = 0; n < 6; n++) g.hurt("p0", 60, "p1"); assert.equal(a.status, "up"); assert.ok(a.hp > 0 && a.hp < 20, `${a.hp}`); assert.ok(r.log.filter((e: any) => e.e === "hurt" && e.id === "p0").length >= 6, "everyone sees it"); r.run(12); assert.equal(a.hp, 100); act("safe", "me", "fake");
  assert.match(act("fly"), /on/); const y = a.y; r.hold("p0", 1, FLY, { mz: 1, pitch: 1.2 }); assert.ok(a.y > y + 2, `${a.y}`); assert.match(act("fly"), /off/); assert.ok(g.world.roomAt(a)); r.hold("p0", 1, FLY, { mz: 1, pitch: 1.2 }); assert.ok(a.y < 1.6, "walking again");
  g.die("p1", b); assert.match(act("heal", "p1"), /back/); assert.equal(b.status, "up"); act("bring", "p1"); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1.5); assert.match(act("goto"), /someone else/);
});
test("the round: doors, skipping, ending, and nothing outside one", () => {
  const { m, act, r } = heist(); act("round", "me", "doors"); assert.ok([...m.doors].every((d) => d.open)); act("round", "me", "skip"); assert.equal(m.exits, "open"); r.run(0.5); act("round", "me", "end"); assert.equal(m.phase, "results"); assert.match(act("give", "me", "rifle"), /Start a round/);
});
test("Hunted: skips every step to the elevator, sends small monsters and clears them, and he leads as the Alpha", () => {
  const { g, m, act, run, a } = hunted(); assert.match(act("round", "me", "brute"), /front/); assert.equal(m.pawns.size, 1); act("round", "me", "clear"); run(8); assert.equal([...m.pawns.values()].filter((p) => p.hp > 0).length, 0);
  act("monster"); assert.equal(g.hunted!.led, "p0"); assert.ok(a.hp >= 300); run(1); act("monster"); assert.equal(g.hunted!.led, ""); for (let n = 0; n < 40 && m.stage !== "escape"; n++) { act("round", "me", "skip"); run(0.2); } assert.equal(m.stage, "escape"); act("round", "me", "skip"); run(2); assert.equal(m.lift, "here");
});
test("scares go to the one picked, never to a bot or the monster, and nonsense does nothing", () => {
  const { r, act } = heist(); act("scare", "p1", "face"); assert.deepEqual(r.log.filter((e: any) => e.e === "spook"), [{ e: "spook", id: "p1", what: "face" }]); assert.match(act("scare", "computer", "face"), /./); assert.equal(r.log.filter((e: any) => e.e === "spook").length, 1);
  for (const bad of [null, 5, {}, { do: "give" }, { do: {}, to: "me" }, { do: "give", to: "me", what: {} }, { do: "x", to: "zz" }]) assert.equal(typeof r.g.admin.act("p0", bad), "string"); assert.equal(r.g.admin.act("ghost", { do: "safe", to: "me" }), "That didn't work"); void makePuzzle;
});
test("a new round forgets all of it", () => { const { g, m, act } = heist(); act("safe"); act("fly"); act("monster", "p1"); act("round", "me", "end"); for (let t = 0; t < 60 * 60 && m.phase !== "lobby"; t++) g.tick(); assert.equal(m.phase, "lobby"); assert.equal(m.free.size + g.admin.safe.size + g.admin.kept.size, 0); assert.ok([...m.players.values()].every((p) => !p.monster)); });
test("he picks which monster, can change it on the way, and the same one again turns him back", () => {
  const { m, a, act, r, g } = heist(); assert.match(act("monster", "me", "giant"), /giant/); const big = a.maxHp; assert.equal(m.forms.get("p0"), "giant"); act("monster", "me", "runner"); assert.equal(a.monster, true); assert.ok(a.maxHp < big / 5); assert.equal(m.forms.get("p0"), "runner"); r.run(0.5);
  assert.match(act("monster", "me", "runner"), /normal/); assert.equal(a.monster, false); assert.equal(m.forms.size, 0); act("monster", "me", "alpha"); act("monster"); assert.equal(a.monster, false); assert.match(act("monster", "me", "nonsense"), /Alpha/); g.hurt("p0", 9999, "p1"); assert.equal(m.forms.size, 0);
});
