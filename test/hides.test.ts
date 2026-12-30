import test from "node:test";
import assert from "node:assert/strict";
import { FIRE, USE } from "../shared/sim.ts";
import { world } from "../shared/maps/index.ts";
import { usable } from "../shared/match.ts";
import { DT, MONSTER } from "../shared/tuning.ts";
import { arm, rig } from "./rig.ts";

const w = world("test");
w.def.hides.splice(0, w.def.hides.length, { at: [-14, 0, 5], yaw: Math.PI / 2 });

function setup() {
  const r = rig(3), [[a, A], [b, B]] = r.humans(), [mid, m] = r.monster();
  r.m.items.clear(); r.put(A, -12.8, 5, Math.PI / 2); r.put(B, 8, 5); r.put(m, 36, -13.1);
  const use = (id = a) => r.tap(id, USE, { yaw: r.m.players.get(id)!.yaw });
  const nextTo = () => r.put(m, -12.5, 5, Math.PI / 2);
  return { r, a, A, b, B, mid, m, use, nextTo };
}

test("use climbs in and out; inside you can't act, and only one fits", () => {
  const { r, a, A, b, B, use } = setup(); use(); assert.equal(A.hidden, 0); assert.equal(A.x, -14); assert.equal(r.count("hide"), 1);
  arm(A, "pistol"); r.tap(a, FIRE); r.hold(a, 0.5, 0, { mz: 1 }); assert.equal(r.count("shot"), 0); assert.equal(A.x, -14);
  r.put(B, -12.8, 5, Math.PI / 2); use(b); assert.equal(B.hidden, -1);
  use(); assert.equal(A.hidden, -1); assert.equal(A.x, -12.8); assert.equal(r.count("unhide"), 1);
});
test("unseen, a hidden player is safe until the monster searches", () => {
  const { r, A, mid, m, use, nextTo } = setup(); use(); r.run(4); nextTo(); r.run(1); r.tap(mid, FIRE, { yaw: Math.PI / 2 });
  assert.equal(A.hidden, 0); assert.equal(A.hp, 100);
  r.run(2); assert.equal(usable(r.m, m)?.kind, "search"); r.tap(mid, USE, { yaw: Math.PI / 2 }); assert.equal(A.hidden, -1); assert.equal(A.hp, 100 - MONSTER.hit);
});
test("seen going in, you are dragged out as soon as it gets there", () => {
  const { r, A, m, use, nextTo } = setup(); r.put(m, -6, 5, Math.PI / 2); r.run(0.3); use(); assert.equal(A.hidden, 0); r.run(1); assert.equal(A.hidden, 0);
  nextTo(); r.run(DT * 2); assert.equal(A.hidden, -1); assert.equal(A.hp, 65);
});
test("seen more than 3 s ago does not count", () => {
  const { r, A, m, use, nextTo } = setup(); r.put(m, -6, 5, Math.PI / 2); r.run(0.3); r.put(m, 36, -13.1); r.run(3.2); use(); nextTo(); r.run(0.5); assert.equal(A.hidden, 0); assert.equal(A.hp, 100);
});
