import test from "node:test";
import assert from "node:assert/strict";
import { CROUCH, FIRE, HEAL, SPRINT, USE } from "../shared/sim.ts";
import { HEALTH } from "../shared/tuning.ts";
import { DT } from "../shared/tuning.ts";
import { arm, rig } from "./rig.ts";

function group(n = 3) {
  const r = rig(n), humans = r.humans(), [mid, m] = r.monster();
  r.m.items.clear(); humans.forEach(([, p], i) => r.put(p, i * 6 - 6, 0)); r.put(m, 36, -13.1);
  const [[a, A], [b, B] = humans[0]] = humans;
  return { r, a, A, b, B, mid, m };
}
/** Knocks b down and stands a next to them. */
function fallen(n = 3) { const g = group(n); g.r.hurt(g.b, 200, g.mid); g.r.put(g.B, -5, 0); g.r.run(DT); return g; }

test("a bandage takes 2 s for +10 up to 75, walking is allowed but slow", () => {
  const { r, a, A } = group(); r.hurt(a, 30); r.run(DT); r.tap(a, HEAL); assert.equal(A.using, "h:bandage");
  r.hold(a, 1, 0, { mz: 1 }); assert.ok(Math.hypot(A.vx, A.vz) < 3); assert.equal(A.hp, 70);
  r.hold(a, 1, 0); assert.equal(A.hp, 75); assert.equal(A.bandages, 1); assert.equal(A.using, ""); assert.equal(r.count("healed"), 1);
  r.tap(a, HEAL); assert.equal(A.using, "", "nothing a bandage can do above 75");
});
test("a medkit takes 6 s standing still and damage cancels it without using it", () => {
  const { r, a, A } = group(); A.medkits = 1; r.hurt(a, 70); r.run(DT); r.tap(a, HEAL); assert.equal(A.using, "h:medkit", "badly hurt picks the medkit");
  r.run(3); r.hurt(a, 1); r.run(4); assert.equal(A.medkits, 1); assert.equal(A.using, "");
  r.tap(a, HEAL); r.hold(a, 0.5, 0, { mz: 1 }); assert.equal(A.using, ""); assert.equal(A.medkits, 1);
  r.send(a, {}); r.run(0.5); r.tap(a, HEAL); r.run(HEALTH.medkitSeconds); assert.equal(A.hp, 100); assert.equal(A.medkits, 0);
});
test("the bag can ask for a particular one, and firing breaks off", () => {
  const { r, a, A } = group(); A.medkits = 1; r.hurt(a, 30); r.run(DT); r.g.act(a, { do: "heal", what: "medkit" }); assert.equal(A.using, "h:medkit");
  arm(A, "pistol"); r.tap(a, FIRE); assert.equal(A.using, ""); assert.equal(A.medkits, 1); assert.equal(r.count("shot"), 0);
});
test("at nothing a human goes down, crawls, and bleeds out in 45 s", () => {
  const { r, b, B } = fallen(); assert.equal(B.status, "down"); assert.equal(B.hp, 0); assert.equal(r.count("down"), 1); assert.equal(r.count("died"), 0);
  arm(B, "pistol"); r.tap(b, FIRE); assert.equal(r.count("shot"), 0);
  r.put(B, -14, 5); r.hold(b, 1, SPRINT, { mz: 1, yaw: -Math.PI / 2 }); assert.ok(B.crouch); assert.ok(Math.abs(B.vx - HEALTH.crawl) < 0.01, `${B.vx}`);
  r.hold(b, 0.2, CROUCH); r.send(b, {}); r.run(0.2); assert.ok(B.crouch, "can't stand up");
  assert.ok(B.bleed <= 45 && B.bleed > 40); r.run(HEALTH.bleed); assert.equal(B.status, "dead"); assert.equal(r.count("died"), 1);
});
test("a teammate holds use for 6 s to save them: 2 bandages give 25, a medkit 75", () => {
  const { r, a, A, B } = fallen();
  r.hold(a, 5.9, USE, { yaw: -Math.PI / 2 }); assert.equal(B.status, "down"); assert.equal(A.using, `r:p${r.humans()[1][0].slice(1)}`); assert.ok(A.progress > 90);
  r.hold(a, 0.2, USE, { yaw: -Math.PI / 2 }); assert.equal(B.status, "up"); assert.equal(B.hp, 25); assert.equal(A.bandages, 0); assert.equal(r.count("saved"), 1);
  const t = fallen(); t.A.medkits = 1; t.r.hold(t.a, 6.1, USE, { yaw: -Math.PI / 2 }); assert.equal(t.B.hp, 75); assert.equal(t.A.medkits, 0); assert.equal(t.A.bandages, 2);
});
test("letting go stops it, one bandage is not enough, and only two saves each", () => {
  const { r, a, A, b, B, mid } = fallen(); r.hold(a, 3, USE, { yaw: -Math.PI / 2 }); r.hold(a, 0.2, 0); assert.equal(A.using, ""); assert.equal(A.bandages, 2);
  A.bandages = 1; r.hold(a, 7, USE, { yaw: -Math.PI / 2 }); assert.equal(B.status, "down");
  for (let k = 0; k < 2; k++) { A.medkits = 1; r.send(a, {}); r.run(DT); r.hold(a, 6.1, USE, { yaw: -Math.PI / 2 }); assert.equal(B.status, "up"); r.hurt(b, 200, mid); r.run(DT); }
  assert.equal(B.status, "dead", "third time there is no coming back");
});
test("two savers: one save, supplies spent once", () => {
  const { r, humans, mid, m } = (() => { const g = group(4); return { ...g, humans: g.r.humans() }; })();
  const [[a, A], [b, B], [c, C]] = humans; r.put(m, 36, -13.1); r.hurt(b, 200, mid); r.put(B, 0, 0); r.put(A, -1, 0); r.put(C, 1, 0); A.medkits = 1; C.medkits = 1;
  r.run(6.2, () => { r.send(a, { buttons: USE, yaw: -Math.PI / 2 }); r.send(c, { buttons: USE, yaw: Math.PI / 2 }); });
  assert.equal(B.status, "up"); assert.equal(A.medkits + C.medkits, 1); assert.equal(r.count("saved"), 1); assert.equal(A.using + C.using, "");
});
test("the monster can finish someone who is down", () => {
  const { r, A, B, mid, m } = fallen(); r.put(A, 8, 0); r.put(m, -5, 1.6); r.run(0.2); r.tap(mid, FIRE, { yaw: 0 }); assert.equal(B.status, "dead");
});
test("when nobody is left to save them it ends at once", () => {
  const alone = rig(1), [[a, A]] = alone.humans(); alone.hurt(a, 200); alone.run(DT); assert.equal(A.status, "dead"); assert.equal(alone.m.phase, "results");
  const { r, a: x, A: X, B, mid } = fallen(); r.hurt(x, 200, mid); r.run(DT); assert.equal(X.status, "dead"); assert.equal(B.status, "dead"); assert.equal(r.m.phase, "results");
});
