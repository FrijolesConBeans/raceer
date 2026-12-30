import test from "node:test";
import assert from "node:assert/strict";
import { FIRE, GEAR, LIGHT, LUNGE, SNEAK, SPRINT, USE } from "../shared/sim.ts";
import { world } from "../shared/maps/index.ts";
import { doorSolid } from "../shared/world.ts";
import type { DoorDef } from "../shared/maps/types.ts";
import { moveEnv } from "../shared/match.ts";
import { LEVELS, DT, MONSTER, POWER, TICK } from "../shared/tuning.ts";
import { rig } from "./rig.ts";

const w = world("test"), door: DoorDef = { at: [-4, 0, -6], along: "x", w: 2, h: 2.4 };
w.def.doors.splice(0, w.def.doors.length, door); w.doors.splice(0, w.doors.length, doorSolid(door));

function setup(kit?: string) {
  const r = rig(3), [[a, A], [, B]] = r.humans(), [mid, m] = r.monster();
  r.m.items.clear(); r.put(A, 0, 0); r.put(B, 8, 5); r.put(m, -14, 5, -Math.PI / 2);
  // The kit is picked in the lobby; setting it here saves starting the round over
  if (kit) m.kit = kit;
  const press = (buttons: number) => r.tap(mid, buttons, { yaw: m.yaw });
  return { r, a, A, B, mid, m, press };
}
const events = (r: ReturnType<typeof rig>, kind: string) => r.log.filter((e: any) => e.e === "power" && e.kind === kind) as any[];

test("the kit is one of each group, picked in the lobby", async () => {
  const { Game } = await import("../shared/match.ts"); const g = new Game(); g.state.map = "test"; const p = g.join("a", "");
  assert.equal(p.kit, "lunge,stalker,blackout"); g.kit("a", "charge,echo,roar"); assert.equal(p.kit, "charge,echo,roar");
  for (const bad of ["charge,echo", "echo,charge,roar", "charge,echo,roar,lunge", "charge,echo,constructor", 7, null]) g.kit("a", bad);
  assert.equal(p.kit, "charge,echo,roar");
  const s = setup(); s.r.g.kit(s.mid, "charge,echo,roar"); assert.equal(s.m.kit, "lunge,stalker,blackout", "not once the round is on");
});
test("holding the swing for 0.9 s and letting go hits for 55", () => {
  const { r, mid, m, A } = setup(); r.put(m, 0, 1.6);
  r.hold(mid, 1, FIRE, { yaw: 0 }); assert.equal(A.hp, 100, "nothing until it lets go"); r.tap(mid, 0, { yaw: 0 }); assert.equal(A.hp, 100 - MONSTER.chargedHit);
  r.run(2); r.tap(mid, FIRE, { yaw: 0 }); assert.equal(A.status, "up"); assert.equal(A.hp, 45 - MONSTER.hit);
});
test("lunge is only for the kit that has it; charge rushes for 3 s, smashes doors and steers badly", () => {
  const no = setup("ambush,stalker,blackout"); no.press(LUNGE); assert.equal(no.m.lunge, 0);
  const { r, mid, m, press } = setup("charge,stalker,blackout"); r.put(m, -4, 0, 0); press(LUNGE); assert.ok(m.lunge > 2.9); assert.equal(events(r, "charge").length, 1);
  r.hold(mid, 1.8, 0, { yaw: 0 }); assert.equal(r.m.doors[0].broken, true); assert.ok(m.z < -6, `${m.z}`);
  const t = setup("charge,stalker,blackout"); t.r.put(t.m, -14, 5, -Math.PI / 2); t.press(LUNGE); t.r.hold(t.mid, 1.1, 0, { yaw: -Math.PI / 2 }); const vx = t.m.vx; assert.ok(vx > 7);
  t.r.hold(t.mid, 0.3, 0, { yaw: Math.PI / 2 }); assert.ok(t.m.vx > 0, "still carried the old way"); assert.ok(t.m.powers[0] > 20);
  t.r.hold(t.mid, 3, 0); t.r.hold(t.mid, 0.1, LUNGE); assert.ok(t.m.lunge === 0);
});
test("ambush vanishes for a second, then drops on someone ahead for 40", () => {
  const { r, A, mid, m, press } = setup("ambush,stalker,blackout"); r.put(m, 0, 7, 0); r.put(A, 0, 0); press(LUNGE); assert.equal(m.vanished, true);
  r.hold(mid, 0.5, FIRE, { mz: 1, yaw: 0 }); assert.equal(m.z, 7);
  r.run(0.6); assert.equal(m.vanished, false); assert.ok(Math.hypot(m.x - A.x, m.z - A.z) < 1.8, `${m.x},${m.z}`); assert.equal(A.hp, 100 - POWER.ambushDamage);
  assert.equal(events(r, "ambush").length, 2); assert.ok(events(r, "ambush")[1].at);
  const t = setup("ambush,stalker,blackout"); t.r.put(t.m, -14, 5, -Math.PI / 2); t.r.put(t.A, 8, -3); t.press(LUNGE); t.r.run(1.1); assert.ok(t.m.x > -7 && t.m.x <= -4.9, `${t.m.x}`);
});
test("echo shows the monster who is moving within 30 m", () => {
  const { r, a, A, m, press } = setup("lunge,echo,blackout"); r.put(m, -14, 5, 0); r.put(A, 0, 0); r.send(a, { mz: 1, yaw: 0 }); r.run(DT); A.vz = -4; press(SNEAK);
  const e = r.log.find((x: any) => x.e === "echo") as any; assert.equal(e.id, r.monster()[0]); assert.equal(e.at.length, 1); assert.ok(Math.abs(e.at[0][0]) < 0.1);
  assert.ok(m.powers[1] >= 29);
});
test("mimic makes a believable noise 8 to 20 m away; stalker silences for 8 s", () => {
  const { r, m, press } = setup("lunge,mimic,blackout"); r.put(m, 0, 0, 0); press(SNEAK);
  const e = r.log.find((x: any) => x.e === "noise") as any; assert.ok(["steps", "reload", "door"].includes(e.kind)); const d = Math.hypot(e.at[0], e.at[2]); assert.ok(d >= 8 && d <= 20, `${d}`); assert.equal(m.sneak, 0);
  const s = setup(); s.press(SNEAK); assert.equal(s.m.sneak, MONSTER.stalkerSeconds);
});
test("blackout, roar and static", () => {
  const b = setup("lunge,stalker,blackout"); b.press(GEAR); assert.ok(events(b.r, "blackout")[0].at); assert.ok(b.m.powers[2] >= 44); b.press(GEAR); assert.equal(events(b.r, "blackout").length, 1);
  const roar = setup("lunge,stalker,roar"); roar.r.put(roar.m, 0, 8); roar.r.put(roar.A, 0, 0); roar.r.put(roar.B, 36, -13.1); roar.A.stamina = 2; roar.A.rest = 1; roar.press(GEAR);
  assert.ok(roar.A.winded > 0); assert.equal(roar.B.winded ?? 0, 0); roar.r.hold(roar.a, 4, 0); assert.ok(roar.A.stamina <= 2.05, `${roar.A.stamina}`); roar.r.hold(roar.a, 3, 0); assert.ok(roar.A.stamina > 2.5); assert.equal(roar.A.winded, 0);
  const s = setup("lunge,stalker,static"); s.r.put(s.m, 0, 8); s.r.put(s.A, 0, 0); s.A.gear = "sensor:1"; s.A.chosen = "sensor"; s.r.tap(s.a, GEAR);
  const t = s.r.m.terminals[0], spot = w.def.terminals[t.spot]; s.r.put(s.m, spot.at[0] + Math.sin(spot.yaw) * 3, spot.at[2] + Math.cos(spot.yaw) * 3); s.r.put(s.A, spot.at[0] + Math.sin(spot.yaw) * 0.9, spot.at[2] + Math.cos(spot.yaw) * 0.9, spot.yaw);
  s.r.tap(s.a, USE, { yaw: spot.yaw }); assert.equal(s.A.using, "t0"); s.press(GEAR);
  assert.equal(s.A.using, ""); assert.equal(t.state, "jammed"); assert.equal(t.left, POWER.staticSeconds); assert.ok(s.A.zapped > 0); s.r.hold(s.a, 1, LIGHT); assert.equal(s.A.light, false);
  s.r.run(POWER.staticSeconds); assert.equal(t.state, "locked"); s.r.hold(s.a, 0.2, LIGHT); assert.equal(s.A.light, true);
  assert.ok(SPRINT && TICK && moveEnv);
});
test("the computer monster turns the lights out now and then", () => {
  let dark = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const r = rig(1, false, seed), [mid, m] = r.monster(); assert.equal(m.kit, "lunge,stalker,blackout");
    r.put(r.humans()[0][1], 36, -13.1); r.run(LEVELS.normal.headStart); r.run(90, () => { r.put(r.humans()[0][1], 36, -13.1); r.g.seats.get(r.humans()[0][0])!.hp = 100; if (r.m.tick % 120 === 0) (r.g as any).noise({ x: m.x + 6, y: 0, z: m.z }, 30); });
    dark += events(r, "blackout").length; assert.ok(r.g.seats.get(mid));
  }
  assert.ok(dark >= 1 && dark <= 8, `${dark}`);
});
