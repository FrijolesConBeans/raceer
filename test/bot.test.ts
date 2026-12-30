import test from "node:test";
import assert from "node:assert/strict";
import { world } from "../shared/maps/index.ts";
import { doorSolid } from "../shared/world.ts";
import type { DoorDef } from "../shared/maps/types.ts";
import { BOT, LEVELS, TICK } from "../shared/tuning.ts";
import { rig } from "./rig.ts";

const w = world("test"), door: DoorDef = { at: [-4, 0, -6], along: "x", w: 2, h: 2.4 };
w.def.doors.splice(0, w.def.doors.length, door); w.doors.splice(0, w.doors.length, doorSolid(door));
w.def.hides.splice(0, w.def.hides.length, { at: [-14, 0, 5], yaw: Math.PI / 2 });

/** One player against the computer, past its head start. The player is parked out of earshot and sight. */
function alone(seed = 5) {
  const r = rig(1, false, seed), [a, A] = r.humans()[0], [mid, m] = r.monster(), bot = r.g.seats.get(mid)!.bot!;
  r.m.items.clear(); r.put(A, 36, -13.1); r.put(m, -26, 16); r.run(LEVELS.normal.headStart);
  r.put(m, -26, 16);
  return { r, a, A, mid, m, bot, noise: (x: number, z: number, radius: number) => (r.g as any).noise({ x, y: 0, z }, radius) };
}
const dist = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);

test("it hears by distance: nothing out of range, and it goes to what it does hear", () => {
  const { r, m, bot, noise } = alone();
  noise(10, 0, 15); assert.equal(bot.clue, null);
  noise(-14, 5, 30); assert.ok(bot.clue && dist(bot.clue, -14, 5) < 4);
  const before = dist(m, -14, 5); r.run(3); assert.ok(dist(m, -14, 5) < before - 8);
});
test("a faint noise does not pull it off a strong one", () => {
  const { bot, noise } = alone(); noise(-28, 14, 40); const at = { ...bot.clue! }; noise(10, -10, 49); assert.deepEqual(bot.clue, at);
});
test("every so often it takes a rough idea of where the activity is", () => {
  const { r, bot, noise } = alone();
  let near = false; (bot as any).roam = 3; r.run(4, () => { noise(31, 3, 0.1); near ||= !!bot.area && dist(bot.area, 31, 3) <= BOT.cell; }); assert.ok(near, JSON.stringify(bot.area));
});
test("it plans a route at most a few times a second", () => {
  const { r, noise } = alone(); let calls = 0; const real = w.path; w.path = function (...a) { calls++; return real.apply(this, a); };
  let n = 0; r.run(20, () => { if (n++ % 6 === 0) noise(n % 12 ? -14 : 20, n % 12 ? 5 : 3, 200); }); w.path = real;
  assert.ok(calls > 0 && calls <= 20 / BOT.pathEvery + 1, `${calls} routes in 20 s`);
});
test("a shut door does not stop it: it smashes through", () => {
  const { r, m, bot, noise } = alone(); r.put(m, -4, -12); noise(-4, 0, 30); assert.ok(bot.clue);
  r.run(8, () => {}); assert.equal(r.m.doors[0].broken, true); assert.ok(m.z > -6, `${m.z}`);
});
test("it drags out someone it watched hide", () => {
  const { r, a, A, m } = alone(); r.put(A, -12.8, 5, Math.PI / 2); r.put(m, -4, 5, Math.PI / 2); r.run(0.3);
  r.tap(a, 32, { yaw: Math.PI / 2 }); assert.equal(A.hidden, 0); r.run(6); assert.equal(A.hidden, -1); assert.ok(A.hp < 100);
});
test("having lost someone by a hiding place it searches it sometimes, not always", () => {
  let found = 0;
  for (let seed = 1; seed <= 16; seed++) {
    const { r, A, m, noise } = alone(seed); r.put(A, -12.8, 5, Math.PI / 2); r.run(4 / TICK); A.hidden = 0; A.x = -14; // never seen going in
    r.g.seats.get(r.humans()[0][0])!.from = { x: -12.8, y: 0, z: 5 };
    r.put(m, -4, 5, Math.PI / 2); noise(-13, 5, 40); r.run(10); if (A.hidden < 0) found++;
  }
  assert.ok(found >= 3 && found <= 13, `${found} of 16`);
});
test("stunned, it does nothing", () => {
  const { r, m, mid, noise } = alone(); r.g.seats.get(mid)!.stun = 2; m.stunned = 20; noise(-14, 5, 30); const at = { x: m.x, z: m.z }; r.run(1); assert.ok(dist(m, at.x, at.z) < 0.1);
});
