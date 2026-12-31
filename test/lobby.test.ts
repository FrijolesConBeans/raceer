import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../shared/match.ts";
import { world } from "../shared/maps/index.ts";
import { FIRE, USE, RELOAD, type Input } from "../shared/sim.ts";
import { WEAPONS } from "../shared/items.ts";
import { LOOK, givenLook, lookOf, readLook } from "../shared/look.ts";
import type { GameEvent } from "../shared/state.ts";

const def = world("lobby").def;
function room() {
  const events: GameEvent[] = [], g = new Game((e) => events.push(e), 5), seq = { a: 0, b: 0 }; g.join("a", ""); g.join("b", "");
  const run = (n: number, i: Partial<Input> = {}, id: "a" | "b" = "a") => { for (let k = 0; k < n; k++) { g.input(id, [{ seq: ++seq[id], mx: 0, mz: 0, yaw: g.state.players.get(id)!.yaw, pitch: 0, buttons: 0, ...i }]); g.tick(); } };
  const stand = (id: "a" | "b", x: number, z: number, yaw: number) => Object.assign(g.state.players.get(id)!, { x, y: 0, z, yaw, vx: 0, vz: 0 });
  const grab = (kind: string) => { const [x, , z] = def.hall!.guns[Object.keys(WEAPONS).indexOf(kind)]; stand("a", x, z + 0.9, 0); run(2, { yaw: 0 }); run(1, { yaw: 0, buttons: USE }); run(2, { yaw: 0 }); };
  return { g, m: g.state, a: g.state.players.get("a")!, events, run, stand, grab };
}
test("hall: one long gun and one pistol, and they stay on the counter for the next person", () => {
  const r = room(); r.grab("rifle"); r.grab("revolver"); assert.equal(r.a.primary, "rifle"); assert.equal(r.a.secondary, "revolver"); r.grab("double"); assert.equal(r.a.primary, "double"); assert.equal(r.a.secondary, "revolver"); assert.equal(r.m.items.size, 8);
});
test("hall: shooting hits targets, never people, and rounds never run out", () => {
  const r = room(); r.grab("rifle"); const t = def.props.filter((p) => p.kind === "target")[2].at; r.stand("a", t[0], t[2] + 6, 0); r.stand("b", t[0], t[2] + 4, 0);
  r.run(40, { yaw: 0 }); r.run(30, { yaw: 0, pitch: Math.atan2(1.35 - 1.65, 6), buttons: FIRE });
  const shots = r.events.filter((e) => e.e === "shot"); assert.ok(shots.length > 2); assert.ok(shots.some((e) => e.e === "shot" && e.hit)); assert.equal(r.m.players.get("b")!.hp, 100);
  r.run(2, { yaw: 0 }); r.run(1, { yaw: 0, buttons: RELOAD }); r.run(200, { yaw: 0 }); assert.equal(r.a.mags[0], 20);
});
test("hall: every part can go on at the bench, and nothing comes along into the round", () => {
  const r = room(); r.grab("rifle"); const b = def.benches[0]; r.stand("a", b.at[0], b.at[2], b.yaw + Math.PI); r.run(2); r.run(1, { buttons: USE }); assert.equal(r.a.using[0], "b");
  r.g.act("a", { do: "fit", what: "primary:scope" }); r.g.act("a", { do: "fit", what: "primary:quiet" }); assert.equal(r.a.parts1, "scope,,,quiet");
  r.g.go("a"); r.run(60 * 4); assert.equal(r.m.phase, "play"); const p = r.m.players.get("a")!; assert.equal(p.primary + p.parts1 + p.spare, "");
});
test("hall: only the host starts the round or changes the map, and the next person takes over", () => {
  const r = room(); assert.equal(r.m.host, "a"); r.g.go("b"); r.run(5); assert.equal(r.m.countdown, 0);
  const s = def.hall!.map.at; r.stand("b", s[0], s[2] + 1.2, 0); r.run(1, { yaw: 0 }, "b"); r.run(1, { yaw: 0, buttons: USE }, "b"); assert.equal(r.m.map, "bunker");
  r.stand("a", s[0], s[2] + 1.2, 0); r.run(1, { yaw: 0 }); r.run(1, { yaw: 0, buttons: USE }); assert.equal(r.m.map, "hospital");
  r.g.leave("a"); assert.equal(r.m.host, "b"); r.g.go("b"); r.run(1, {}, "b"); assert.equal(r.m.countdown, 3); r.g.join("c", ""); r.run(200, {}, "b"); assert.equal(r.m.phase, "play");
});
test("hall: anyone can change their look at the table, everyone keeps it into the round, and nonsense is ignored", () => {
  const r = room(), t = def.hall!.table; r.stand("b", t.at[0] + 0.9, t.at[2], Math.PI / 2); r.run(2, {}, "b"); r.run(1, { buttons: USE }, "b"); assert.equal(r.m.players.get("b")!.using, "look");
  for (const bad of ["9,0,0,0,0", "1,2,3", "1,1,1,1,1.5", "", null, 7, "a,b,c,d,e", "-1,0,0,0,0"]) r.g.dress("b", bad); assert.equal(r.m.looks.get("b"), undefined);
  r.g.dress("b", "5,1,0,2,4"); assert.equal(r.m.looks.get("b"), "5,1,0,2,4"); r.run(1, {}, "b"); r.run(1, { buttons: USE }, "b"); assert.equal(r.m.players.get("b")!.using, "");
  r.g.go("a"); r.run(60 * 4); assert.equal(r.m.phase, "play"); const b = r.m.players.get("b")!; assert.equal(r.m.looks.get("b"), "5,1,0,2,4"); assert.equal(b.using, ""); r.g.dress("b", "0,0,0,0,0"); assert.equal(r.m.looks.get("b"), "5,1,0,2,4");
  assert.deepEqual(lookOf("x", "nope"), givenLook("x")); for (let i = 0; i < 200; i++) assert.ok(readLook(givenLook(`id${i}`).join())); assert.equal(LOOK.length, 5);
});
test("hall: the mirror and table can be walked up to, clear of furniture", () => {
  const w = world("lobby"), { mirror, table } = def.hall!; for (const [a, d] of [[mirror, 1], [mirror, 2.7], [table, 0.9]] as const) assert.ok(w.fits({ x: a.at[0] + Math.sin(a.yaw) * d, y: 0, z: a.at[2] + Math.cos(a.yaw) * d }), String(d));
});
