import test from "node:test";
import assert from "node:assert/strict";
import { FIRE, SWAP, USE } from "../shared/sim.ts";
import { fitted, PARTS, PART_SLOTS, WEAPONS } from "../shared/items.ts";
import { usable } from "../shared/match.ts";
import { testMap } from "../shared/maps/test.ts";
import { world } from "../shared/maps/index.ts";
import { DT } from "../shared/tuning.ts";
import { arm, rig } from "./rig.ts";

test("four slots of three parts each, and fitted works out the numbers", () => {
  for (const slot of PART_SLOTS) assert.equal(Object.values(PARTS).filter((p) => p.slot === slot).length, 3, slot);
  const w = WEAPONS.rifle, f = (parts: string) => fitted("rifle", parts);
  assert.deepEqual(f(""), fitted("rifle", ",,,")); assert.equal(f("").zoom, w.zoom); assert.equal(f("").kick, w.kick);
  assert.equal(f("holo,,,").zoom, 1.5); assert.equal(f("scope,,,").zoom, 3); assert.equal(f("dot,,,").zoom, 1); assert.ok(f("dot,,,").aim < w.aim);
  assert.ok(f(",vertical,,").kick < w.kick); assert.ok(f(",angled,,").side < f("").side); assert.ok(f(",light,,").draw < 1 && f(",light,,").kick > w.kick);
  assert.ok(f(",,short,").hip < w.hip && f(",,short,").far < w.far); assert.ok(f(",,long,").far > w.far && f(",,long,").draw > 1); assert.ok(f(",,heavy,").kick < w.kick && f(",,heavy,").interval > w.interval);
  assert.ok(f(",,,quiet").noise < w.noise * 0.5 && f(",,,quiet").far < w.far); assert.ok(f(",,,comp").kick < w.kick && f(",,,comp").noise > w.noise); assert.ok(f(",,,brake").side < f("").side && f(",,,brake").flash > 1);
  assert.deepEqual(w, WEAPONS.rifle, "the table itself is untouched");
});
test("the test map has a bench and a locked door of every colour", () => {
  const d = testMap(); assert.ok(d.benches.length >= 1); assert.deepEqual(d.doors.map((x) => x.lock).sort(), ["black", "blue", "green", "red", "yellow"]);
});

function atBench() {
  const r = rig(3), [[a, A], [, B]] = r.humans(), [mid, m] = r.monster(), bench = world("test").def.benches[0];
  r.m.items.clear(); r.put(A, bench.at[0], bench.at[2], bench.yaw + Math.PI); r.put(B, 8, 0); r.put(m, 36, -13.1);
  return { r, a, A, B, mid, m, use: () => r.tap(a, USE, { yaw: A.yaw }) };
}

test("loose parts are carried, six at most", () => {
  const { r, a, A } = atBench(); A.x = 0; A.z = 0; A.yaw = 0;
  for (let i = 0; i < 7; i++) { r.lay("part:dot", 0, -1); r.tap(a, USE, { yaw: 0 }); }
  assert.equal(A.spare.split(",").length, 6); assert.equal(r.m.items.size, 1);
});
test("fit and strip work only at a bench, and swap what was there back", () => {
  const { r, a, A, use } = atBench(); arm(A, "rifle"); A.spare = "dot,scope,vertical";
  r.g.act(a, { do: "fit", what: "primary:dot" }); assert.equal(A.parts1, "", "not at the bench yet");
  assert.equal(usable(r.m, A)?.kind, "bench"); use(); assert.equal(A.using, "b0");
  r.g.act(a, { do: "fit", what: "primary:dot" }); r.g.act(a, { do: "fit", what: "primary:vertical" }); assert.equal(A.parts1, "dot,vertical,,"); assert.equal(A.spare, "scope");
  r.g.act(a, { do: "fit", what: "primary:scope" }); assert.equal(A.parts1, "scope,vertical,,"); assert.equal(A.spare, "dot");
  r.g.act(a, { do: "strip", what: "primary:grip" }); assert.equal(A.parts1, "scope,,,"); assert.equal(A.spare, "dot,vertical");
  for (const what of ["primary:quiet", "secondary:dot", "primary:constructor", "pocket:dot", "primary"]) r.g.act(a, { do: "fit", what });
  r.g.act(a, { do: "strip", what: "primary:muzzle" }); assert.equal(A.parts1, "scope,,,"); assert.equal(A.spare, "dot,vertical");
});
test("walking off or being hit leaves the bench; the round goes on", () => {
  const { r, a, A, use } = atBench(); use(); r.hold(a, 0.3, 0, { mz: -1, yaw: A.yaw }); assert.equal(A.using, "");
  const t = atBench(); t.use(); t.r.hurt(t.a, 5); t.r.run(DT); assert.equal(t.A.using, ""); assert.equal(t.r.m.phase, "play");
});
test("a fitted gun shoots by its new numbers and keeps them on the floor", () => {
  const { r, a, A, use } = atBench(); arm(A, "rifle"); A.spare = "quiet,part"; A.spare = "quiet"; use(); r.g.act(a, { do: "fit", what: "primary:quiet" });
  r.g.activity.length = 0; let heard = 0; const real = (r.g as any).noise.bind(r.g); (r.g as any).noise = (at: unknown, radius: number) => { heard = radius; real(at, radius); };
  r.send(a, {}); r.run(DT); use(); r.tap(a, FIRE); assert.ok(heard > 0 && heard < WEAPONS.rifle.noise * 0.5, `${heard}`);
  r.g.act(a, { do: "drop", what: "primary" }); assert.equal(A.parts1, ""); const item = [...r.m.items.values()][0]; assert.equal(item.parts, ",,,quiet");
  r.tap(a, USE, { yaw: A.yaw }); assert.equal(A.primary, "rifle"); assert.equal(A.parts1, ",,,quiet");
  (r.g as any).die(a, A); assert.ok([...r.m.items.values()].some((i) => i.kind === "rifle" && i.parts === ",,,quiet")); assert.ok(SWAP);
});
test("spare parts fall with their owner", () => {
  const { r, a, A } = atBench(); A.spare = "dot,comp"; A.bandages = 0; (r.g as any).die(a, A);
  assert.deepEqual([...r.m.items.values()].map((i) => i.kind).sort(), ["part:comp", "part:dot"]);
});
