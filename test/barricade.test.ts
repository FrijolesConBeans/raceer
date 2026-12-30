import test from "node:test";
import assert from "node:assert/strict";
import { FIRE, GEAR, USE } from "../shared/sim.ts";
import { world } from "../shared/maps/index.ts";
import { doorSolid } from "../shared/world.ts";
import type { DoorDef } from "../shared/maps/types.ts";
import { Game } from "../shared/match.ts";
import { BARRIER, DT, ROUND } from "../shared/tuning.ts";
import { rig } from "./rig.ts";

const w = world("test"), door: DoorDef = { at: [-4, 0, -6], along: "x", w: 2, h: 2.4 };
w.def.doors.splice(0, w.def.doors.length, door); w.doors.splice(0, w.doors.length, doorSolid(door));

function setup(gear: string) {
  const r = rig(3), [[a, A], [, B]] = r.humans(), [mid, m] = r.monster();
  r.m.items.clear(); A.gear = gear; A.chosen = gear.split(":")[0]; r.put(A, -4, -4.8); r.put(B, 8, 5); r.put(m, 36, -13.1);
  const place = () => r.tap(a, GEAR, { yaw: 0 });
  const swing = () => { r.put(m, -4, -6.9, Math.PI); r.tap(mid, FIRE, { yaw: Math.PI }); r.run(1.9); };
  return { r, a, A, B, mid, m, place, swing, d: r.m.doors[0] };
}

test("a round starts with five bandages and a medkit", () => {
  const g = new Game(); g.state.map = "test"; const p = g.join("a", ""); g.ready("a", true);
  for (let i = 0; i < (ROUND.countdown + 1) * 60; i++) g.tick();
  assert.equal(p.bandages, 5); assert.equal(p.medkits, 1);
});
test("a barricade shuts a doorway and takes 120 points of swings", () => {
  const { r, A, place, swing, d, mid } = setup("barricade:1"); r.tap(r.humans()[0][0], USE, { yaw: 0 }); assert.equal(d.open, true);
  place(); assert.equal(d.open, false); assert.equal(d.bar, BARRIER.strength); assert.equal(A.gear, "");
  r.tap(r.humans()[0][0], USE, { yaw: 0 }); assert.equal(d.open, false, "no opening it by hand");
  r.put(r.monster()[1], -4, -6.9, Math.PI); r.hold(mid, 4, 0, { mz: 1, yaw: Math.PI }); assert.equal(d.open, false, "leaning does nothing");
  swing(); assert.equal(d.bar, 85); swing(); swing(); assert.equal(d.bar, 15); swing(); assert.equal(d.bar, 0); assert.equal(d.open, true); assert.equal(d.broken, true);
});
test("with no doorway in front, or someone standing in it, nothing is used up", () => {
  const { r, A, B, place, d } = setup("barricade:1"); r.put(A, -12, 0); place(); assert.equal(A.gear, "barricade:1");
  r.tap(r.humans()[0][0], USE); r.put(A, -4, -4.8); r.tap(r.humans()[0][0], USE, { yaw: 0 }); assert.equal(d.open, true); r.put(B, -4, -6); place(); assert.equal(A.gear, "barricade:1"); assert.equal(d.bar, 0);
});
test("a jammer holds a door shut for 20 s against anyone", () => {
  const { r, a, A, m, mid, place, d } = setup("jammer:1"); place(); assert.equal(d.jam, BARRIER.jam); assert.equal(A.gear, "");
  r.tap(a, USE, { yaw: 0 }); assert.equal(d.open, false);
  r.put(m, -4, -6.9, Math.PI); r.hold(mid, 5, 0, { mz: 1, yaw: Math.PI }); assert.equal(d.open, false);
  r.run(BARRIER.jam - 5.5); assert.ok(d.jam > 0); r.run(1); assert.equal(d.jam, 0); r.hold(mid, 1.2, 0, { mz: 1, yaw: Math.PI }); assert.equal(d.open, true); assert.ok(DT);
});
test("the computer monster hacks through a barricade", () => {
  const r = rig(1), [a, A] = r.humans()[0], [mid, m] = r.monster(); r.m.items.clear(); A.gear = "barricade:1"; A.chosen = "barricade";
  r.put(A, -4, -4.8); r.tap(a, GEAR, { yaw: 0 }); r.put(A, 36, -13.1); r.put(m, -4, -12); r.run(45.1); r.put(m, -4, -12);
  (r.g as any).noise({ x: -4, y: 0, z: -1 }, 30); r.run(15); assert.equal(r.m.doors[0].open, true); assert.ok(r.g.seats.get(mid));
});
