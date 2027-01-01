import test from "node:test";
import assert from "node:assert/strict";
import { FIRE, GEAR, USE } from "../shared/sim.ts";
import { world } from "../shared/maps/index.ts";
import { doorSolid } from "../shared/world.ts";
import type { DoorDef } from "../shared/maps/types.ts";
import { keyFor } from "../shared/items.ts";
import { DT, TICK } from "../shared/tuning.ts";
import { arm, rig } from "./rig.ts";

// Two doors of our own, so the tests don't move when the test map changes: the doorway out of the hall, and a locked one in the east wall
const w = world("test"), doors: DoorDef[] = [{ at: [-4, 0, -6], along: "x", w: 2, h: 2.4 }, { at: [16, 0, -1], along: "z", w: 2, h: 2.5, lock: "blue" }];
w.def.doors.splice(0, w.def.doors.length, ...doors); w.doors.splice(0, w.doors.length, ...doors.map(doorSolid));

function setup() {
  const r = rig(3), [[a, A], [b, B]] = r.humans(), [mid, m] = r.monster();
  r.m.items.clear(); r.put(A, -4, -4.8); r.put(B, 8, 5); r.put(m, 36, -13.1);
  const use = () => r.tap(a, USE, { yaw: A.yaw });
  const atLocked = () => r.put(A, 14.8, -1, -Math.PI / 2);
  const push = (z: number, secs: number) => { r.put(m, -4, z, Math.PI); r.hold(mid, secs, 0, { mz: 1, yaw: Math.PI }); };
  return { r, a, A, b, B, mid, m, use, atLocked, push, door: r.m.doors[0], locked: r.m.doors[1] };
}

test("use opens and shuts a door, and it can't shut on someone", () => {
  const { r, B, use, door } = setup(); use(); assert.equal(door.open, true); use(); assert.equal(door.open, false);
  use(); r.put(B, -4, -6); use(); assert.equal(door.open, true);
  assert.equal(r.count("door"), 3);
});
test("a higher card opens a lower door, never the other way round", () => {
  assert.equal(keyFor("black", "green"), "black"); assert.equal(keyFor("red", "blue"), "red"); assert.equal(keyFor("red,blue", "blue"), "blue", "uses the lowest that does"); assert.equal(keyFor("blue", "yellow"), "blue"); assert.equal(keyFor("blue", "red"), ""); assert.equal(keyFor("red", "black"), ""); assert.equal(keyFor("", "green"), ""); assert.equal(keyFor("black", "500"), "");
  const { A, use, atLocked, locked } = setup(); atLocked(); A.cards = "green"; use(); assert.equal(locked.open, false); A.cards = "red"; use(); assert.equal(locked.open, true); assert.equal(A.cards, "red", "and he keeps it");
});
test("a locked door needs its card, then stays unlocked", () => {
  const { r, A, use, atLocked, locked } = setup(); atLocked(); use(); assert.equal(locked.open, false); assert.equal((r.log.at(-1) as any).how, "locked");
  A.cards = "blue"; use(); assert.equal(locked.open, true); assert.equal((r.log.at(-1) as any).how, "card"); assert.equal(locked.lock, "");
  A.cards = ""; use(); use(); assert.equal(locked.open, true);
});
test("a lockpick takes 2 s, is used up, and moving breaks it off", () => {
  const { r, a, A, use, atLocked, locked } = setup(); atLocked(); A.gear = "lockpick:2"; A.chosen = "lockpick"; use(); assert.equal(A.using, "d1");
  r.hold(a, 1, 0, { mz: -1 }); assert.equal(A.using, ""); assert.equal(A.gear, "lockpick:2");
  atLocked(); r.send(a, {}); r.run(0.5); use(); r.run(1.8); assert.equal(locked.open, false); r.run(0.3); assert.equal(locked.open, true); assert.equal(A.gear, "lockpick:1"); assert.equal((r.log.at(-1) as any).how, "pick");
  assert.ok(GEAR);
});
test("the monster smashes a shut door after 0.9 s of pushing, 2.5 s if locked, and it stays open", () => {
  const { r, mid, m, door, locked, push, use } = setup();
  push(-7.5, 0.3); assert.ok(m.z < -6.4, "held by the door");
  r.hold(mid, 0.6, 0, { mz: 1, yaw: Math.PI }); assert.equal(door.open, false);
  r.hold(mid, 0.8, 0, { mz: 1, yaw: Math.PI }); assert.equal(door.open, true); assert.equal(door.broken, true); assert.equal((r.log.at(-1) as any).how, "break");
  use(); assert.equal(door.open, true, "a broken door can't be shut");
  r.put(m, 17, -1, Math.PI / 2); r.hold(mid, 2.3, 0, { mz: 1, yaw: Math.PI / 2 }); assert.equal(locked.open, false);
  r.hold(mid, 0.5, 0, { mz: 1, yaw: Math.PI / 2 }); assert.equal(locked.open, true); assert.equal(locked.lock, "");
  assert.ok(TICK * DT);
});
test("a shut door stops shots, swings and hands", () => {
  const { r, a, A, mid, m, use } = setup(); arm(A, "rifle"); r.put(A, -4, -5.2); r.put(m, -4, -6.9, Math.PI);
  r.run(0.5, () => r.send(a, {})); r.tap(a, FIRE, { yaw: 0 }); r.tap(mid, FIRE, { yaw: Math.PI }); assert.equal(m.shield, m.maxShield); assert.equal(A.hp, 100);
  r.lay("watch", -4, -6.6); r.put(A, -4, -5.4); use(); assert.equal(r.m.doors[0].open, true, "the door, not the thing behind it"); assert.equal(A.bag, "");
});
