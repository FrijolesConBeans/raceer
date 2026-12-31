import test from "node:test";
import assert from "node:assert/strict";
import { AIM, FIRE, RELOAD, SWAP, USE } from "../shared/sim.ts";
import { AMMO, AMMO_KINDS, WEAPONS } from "../shared/items.ts";
import { moveEnv } from "../shared/match.ts";
import { DT, HUMAN } from "../shared/tuning.ts";
import { arm, rig } from "./rig.ts";

const ammo = (p: { ammo: ArrayLike<number> & { [i: number]: number } }, k: string) => p.ammo[AMMO_KINDS.indexOf(k as any)];
/** One shooter at the middle of the hall facing -z, the monster out of the way. */
function range() {
  const r = rig(2), [id, p] = r.humans()[0], [mid, m] = r.monster();
  r.m.items.clear(); r.put(p, 0, 0); r.put(m, 36, -13.1);
  return { r, id, p, mid, m };
}

test("picking up a gun fills its slot; a full slot swaps and the old gun keeps its rounds", () => {
  const { r, id, p } = range();
  r.lay("pistol", 0, -1); r.tap(id, USE); assert.equal(p.secondary, "pistol"); assert.equal(p.hands, "secondary"); assert.equal(p.mags[1], 12);
  p.mags[1] = 3; r.lay("revolver", 0, -1); r.tap(id, USE); assert.equal(p.secondary, "revolver"); assert.equal(p.mags[1], 6);
  const [old] = [...r.m.items.values()]; assert.equal(old.kind, "pistol"); assert.equal(old.n, 3); assert.equal(r.m.items.size, 1);
  r.tap(id, USE); assert.equal(p.secondary, "pistol"); assert.equal(p.mags[1], 3);
  r.m.items.clear(); r.lay("rifle", 0, -1); r.tap(id, USE); assert.equal(p.primary, "rifle"); assert.equal(p.hands, "secondary", "keeps what was held");
});
test("two players press on one gun in the same tick: one gets it", () => {
  const r = rig(3), [[a, A], [b, B]] = r.humans(); r.m.items.clear(); r.put(r.monster()[1], 36, -13.1); r.put(A, 0, 0); r.put(B, 0, 0);
  r.lay("rifle", 0, -1); r.send(a, { buttons: USE }); r.send(b, { buttons: USE }); r.run(DT);
  assert.equal([A, B].filter((p) => p.primary === "rifle").length, 1); assert.equal(r.m.items.size, 0); assert.equal(r.count("take"), 1);
});
test("swap changes hands, bare hands fire nothing", () => {
  const { r, id, p } = range(); arm(p, "rifle"); arm(p, "pistol"); r.tap(id, SWAP); assert.equal(p.hands, "primary"); r.tap(id, SWAP); assert.equal(p.hands, "secondary");
  p.hands = ""; r.tap(id, FIRE); assert.equal(r.count("shot"), 0);
});
test("single press fires once however long it is held; auto keeps firing at its interval", () => {
  const { r, id, p } = range(); arm(p, "pistol"); r.hold(id, 1, FIRE); assert.equal(r.count("shot"), 1); assert.equal(p.mags[1], 11);
  r.send(id, {}); r.run(0.5); arm(p, "smg"); r.hold(id, 0.75, FIRE); assert.equal(p.mags[0], 15, "10 shots in 0.75 s");
});
test("reload takes its time and moves rounds; shotguns load one shell at a time and firing interrupts", () => {
  const { r, id, p } = range(); arm(p, "pistol", 5); p.mags[1] = 2; r.tap(id, RELOAD); r.run(WEAPONS.pistol.reload - 0.1); assert.equal(p.mags[1], 2); assert.ok(p.reloading > 80);
  r.run(0.2); assert.equal(p.mags[1], 7); assert.equal(ammo(p, "light"), 0); assert.equal(p.reloading, 0);
  WEAPONS.pump = { ...WEAPONS.double, magazine: 5, reload: 0.55, interval: 0.85, each: true }; // no gun loads one shell at a time right now, but the rule stays for when one does
  arm(p, "pump", 10); p.mags[0] = 1; r.tap(id, RELOAD); r.run(WEAPONS.pump.reload * 2 + 0.1); assert.equal(p.mags[0], 3); assert.equal(ammo(p, "shell"), 8);
  r.tap(id, FIRE); assert.equal(p.mags[0], 2); assert.equal(p.reloading, 0); r.run(2); assert.equal(p.mags[0], 2); delete WEAPONS.pump;
});
test("the shot event carries the weapon and one end point per pellet, all inside the spread", () => {
  const { r, id, p } = range(); arm(p, "double"); r.tap(id, FIRE);
  const s = r.log.find((e) => e.e === "shot") as any; assert.equal(s.weapon, "double"); assert.equal(s.to.length, 8);
  assert.ok(new Set(s.to.map((q: number[]) => q.join())).size > 4, "pellets spread");
  for (const [x, y, z] of s.to) assert.ok(Math.hypot(x, y - HUMAN.standEye) <= Math.abs(z) * WEAPONS.double.hip * 1.2 + 0.01, `${x},${y},${z}`);
});
test("aiming tightens the spread and slows the walk", () => {
  const spread = (buttons: number) => { const { r, id, p } = range(); let worst = 0; for (let i = 0; i < 12; i++) { arm(p, "pistol"); r.put(p, 0, 0); r.tap(id, FIRE | buttons); r.run(0.3); const [x, y, z] = (r.log.at(-1) as any).to[0]; worst = Math.max(worst, Math.hypot(x, y - HUMAN.standEye) / Math.abs(z)); } return worst; };
  assert.ok(spread(AIM) <= WEAPONS.pistol.aim * 1.1); assert.ok(spread(0) > WEAPONS.pistol.aim);
  const { r, id, p } = range(); arm(p, "pistol"); r.put(p, 0, 5); r.hold(id, 1, AIM, { mz: 1 }); assert.ok(Math.abs(Math.hypot(p.vx, p.vz) - HUMAN.walk * 0.6) < 0.05);
  assert.equal(moveEnv(r.m, p, { seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: AIM }).slow, 0.6);
  assert.equal(moveEnv(r.m, p, { seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0 }).slow ?? 1, 1);
});
test("damage falls with distance, headshots 1.25x, friends take half", () => {
  const { r, id, p, m } = range();
  const shot = (key: string, far: number, pitch = 0) => { arm(p, key); r.put(p, -14, 5, -Math.PI / 2); r.put(m, -14 + far + 0.42, 5); r.run(1.5, () => r.send(id, {})); const was = r.g.seats.get(r.monster()[0])!; was.shield = 40; was.hp = 100; r.tap(id, FIRE | AIM, { pitch }); return Math.round((140 - was.shield - was.hp) * 100) / 100; };
  assert.equal(shot("pistol", 8), 5); assert.equal(shot("pistol", 27), 4); // half way from 14 to 40: 1 to 0.6
  const hit = shot("smg", 20, -0.015); assert.ok(Math.abs(hit - 2.175) < 0.02, `${hit}`); // half way from 10 to 30: 1 to 0.45
  assert.equal(shot("pistol", 8, 0.046), 6.25);
  const t = rig(3), [[a, A], [b, B]] = t.humans(); t.put(t.monster()[1], 36, -13.1); arm(A, "revolver"); t.put(A, 0, 0); t.put(B, 0, -5); t.run(0.5, () => t.send(a, {}));
  t.tap(a, FIRE | AIM, { pitch: -0.1 }); assert.equal(t.g.seats.get(b)!.hp, 92.5);
});
test("rounds are limited per kind and leftover stays on the floor", () => {
  const { r, id, p } = range(); p.ammo[0] = AMMO.light.most - 10; r.lay("ammo:light", 0, -1); r.tap(id, USE);
  assert.equal(ammo(p, "light"), AMMO.light.most); assert.equal([...r.m.items.values()][0].n, AMMO.light.box - 10);
  r.tap(id, USE); assert.equal(r.m.items.size, 1); assert.equal(r.count("take"), 1);
  assert.ok(DT);
});
