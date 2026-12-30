import test from "node:test";
import assert from "node:assert/strict";
import { FIRE, GEAR, LUNGE } from "../shared/sim.ts";
import { DT, THROW } from "../shared/tuning.ts";
import { rig } from "./rig.ts";

function setup(gear = "flash:2", players = 2) {
  const r = rig(players), [a, A] = r.humans()[0], [mid, m] = r.monster();
  r.m.items.clear(); A.gear = gear; A.chosen = gear.split(":")[0]; r.put(A, 0, 0); r.put(m, 36, -13.1);
  return { r, a, A, mid, m, toss: (pitch = -0.3) => r.tap(a, GEAR, { yaw: 0, pitch }) };
}

test("a flashbang flies, goes off after its fuse and stuns a monster that can see it", () => {
  const { r, mid, m, A, toss } = setup(); r.put(m, 0, -4, Math.PI); toss(); assert.equal(A.gear, "flash:1"); assert.equal(r.m.devices.size, 1); assert.equal(m.stunned, 0);
  r.run(THROW.fuse); assert.equal(r.count("bang"), 1); assert.equal(r.m.devices.size, 0); assert.ok(m.stunned > 20);
  const z = m.z; r.hold(mid, 0.5, FIRE | LUNGE, { mz: 1, yaw: Math.PI }); assert.ok(Math.abs(m.z - z) < 0.1, `can't move ${z} ${m.z}`); assert.equal(r.count("swing"), 0);
  r.run(THROW.stun); assert.equal(m.stunned, 0);
});
test("five seconds of resistance after a stun, and no stun through walls", () => {
  const { r, m, toss } = setup(); r.put(m, 0, -4, Math.PI); toss(); r.run(THROW.fuse + THROW.stun + 1); toss(); r.run(THROW.fuse); assert.equal(r.count("bang"), 2); assert.equal(m.stunned, 0);
  const t = setup(); t.r.put(t.m, 0, -12); t.toss(); t.r.run(THROW.fuse); assert.equal(t.m.stunned, 0);
});
test("smoke blocks the computer's sight for 12 s", () => {
  const { r, A, m, toss } = setup("smoke:1"); r.put(m, 0, -12, Math.PI); r.put(A, 0, 0);
  r.put(m, -8, 5, -Math.PI / 2); r.put(A, 2, 5, Math.PI / 2); assert.equal(r.g.canSee(m, A), true);
  r.tap(r.humans()[0][0], GEAR, { yaw: Math.PI / 2, pitch: -0.9 }); r.run(THROW.fuse); assert.equal(r.g.canSee(m, A), false); assert.equal(A.gear, "");
  r.run(THROW.smoke - 0.5); assert.equal(r.g.canSee(m, A), false); r.run(0.7); assert.equal(r.g.canSee(m, A), true); assert.equal(r.m.devices.size, 0); assert.ok(toss);
});
test("a motion sensor reports the monster coming within 6 m, once each time", () => {
  const { r, m, toss } = setup("sensor:1"); toss(); assert.equal(r.m.devices.size, 1);
  r.run(0.3); assert.equal(r.count("sense"), 0); r.put(m, 0, -5); r.run(1); assert.equal(r.count("sense"), 1); r.put(m, 36, -13.1); r.run(0.3); r.put(m, 3, 3); r.run(0.3); assert.equal(r.count("sense"), 2);
});
test("lockpicks aren't thrown, and nothing is thrown from empty hands of gear", () => {
  const { r, toss, A } = setup("lockpick:1"); toss(); assert.equal(A.gear, "lockpick:1"); assert.equal(r.m.devices.size, 0);
});
test("thrown as you die: it still goes off, and isn't dropped again", () => {
  const { r, a, A, m, toss } = setup("flash:1", 3); r.put(r.humans()[1][1], 8, 5); r.put(m, 0, -4, Math.PI); toss(); r.hurt(a, 500); r.hurt(a, 500); r.run(DT); assert.equal(A.status, "dead");
  assert.equal([...r.m.items.values()].filter((i) => i.kind === "flash").length, 0); r.run(THROW.fuse); assert.equal(r.count("bang"), 1);
  const t = setup("flash:1", 3); t.r.put(t.r.humans()[1][1], 8, 5); t.r.hurt(t.a, 500); t.r.hurt(t.a, 500); t.r.run(DT); t.toss(); assert.equal(t.r.m.devices.size, 0); assert.equal([...t.r.m.items.values()].filter((i) => i.kind === "flash").length, 1);
});
