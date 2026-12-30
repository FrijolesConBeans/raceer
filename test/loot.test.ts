import test from "node:test";
import assert from "node:assert/strict";
import { world } from "../shared/maps/index.ts";
import { doorSolid } from "../shared/world.ts";
import type { DoorDef } from "../shared/maps/types.ts";
import { AMMO_KINDS, WEAPONS } from "../shared/items.ts";
import { VALUABLES } from "../shared/tuning.ts";
import { lootRound, walking } from "../shared/loot.ts";
import { random } from "../shared/circuit.ts";

// The east wing shut behind blue, the west wing behind red
const w = world("test"), door = (x: number, z: number, lock: DoorDef["lock"], along: "x" | "z" = "z"): DoorDef => ({ at: [x, 0, z], along, w: 2, h: 2.5, lock });
const doors = [door(16, -9, "blue"), door(16, -1, "blue"), door(21, 8, "blue", "x"), door(-16, -13, "red"), door(-16, 1, "red"), door(-21, 8, "red", "x")];
w.def.doors.splice(0, w.def.doors.length, ...doors); w.doors.splice(0, w.doors.length, ...doors.map(doorSolid));

const rounds = (humans: number, n = 60) => Array.from({ length: n }, (_, s) => lootRound(w, random(s + 1), humans));
const long = (k: string) => WEAPONS[k]?.slot === "primary" && k !== "smg";

test("walking distance knows what a locked door shuts off", () => {
  const none = walking(w, new Set()), blue = walking(w, new Set(["blue"]));
  assert.equal(none([31, 0, 6.6]), Infinity); assert.ok(blue([31, 0, 6.6]) < 100); assert.ok(none([-8.3, 1.1, 2]) < 20); assert.equal(blue([-35, 0.8, -1.6]), Infinity);
});
test("every card can be got, none only behind its own door", () => {
  for (const loot of rounds(4)) {
    const cards = loot.filter(([k]) => k.startsWith("card:")); assert.deepEqual(cards.map(([k]) => k).sort(), ["card:blue", "card:red"]);
    const open = new Set<string>();
    for (let n = 0; n < 2; n++) for (const [k, at] of cards) if (walking(w, open)(at) < Infinity) open.add(k.slice(5));
    assert.equal(open.size, 2, JSON.stringify(cards));
  }
});
test("better things lie behind locked doors", () => {
  const shut = walking(w, new Set()); let inside = 0, a = 0, outside = 0, b = 0;
  for (const loot of rounds(4)) for (const [k, at] of loot) if (VALUABLES[k]) { if (shut(at) === Infinity) { inside += VALUABLES[k].value; a++; } else { outside += VALUABLES[k].value; b++; } }
  assert.ok(a && b); assert.ok(inside / a > (outside / b) * 1.5, `${inside / a} inside, ${outside / b} outside`);
});
test("about one gun each, a pistol by the start, few big guns, ammo for what is there", () => {
  for (const humans of [1, 2, 4, 7]) for (const loot of rounds(humans)) {
    const guns = loot.filter(([k]) => WEAPONS[k]); assert.equal(guns.length, humans);
    assert.ok(guns.filter(([k]) => long(k)).length <= Math.max(1, Math.floor(humans / 2)), guns.map(([k]) => k).join());
    assert.ok(guns.some(([k, at]) => k === "pistol" && Math.hypot(at[0] - w.def.spawns[0][0], at[2] - w.def.spawns[0][2]) < 16));
    const fits = new Set(guns.map(([k]) => WEAPONS[k].ammo)), boxes = loot.filter(([k]) => k.startsWith("ammo:")).map(([k]) => k.slice(5));
    assert.ok(boxes.every((x) => AMMO_KINDS.includes(x as any))); assert.ok(boxes.filter((x) => !fits.has(x as any)).length <= 1); assert.ok(boxes.length >= humans * 2);
  }
});
test("there is health, armour and gear to find, spread near and far", () => {
  const d = walking(w, new Set(["blue", "red"]));
  for (const loot of rounds(4, 20)) {
    for (const k of ["bandage", "medkit"]) assert.ok(loot.some(([x]) => x === k), k);
    assert.ok(loot.some(([k]) => k.startsWith("vest"))); assert.ok(loot.some(([k]) => ["flash", "smoke", "lockpick", "sensor"].includes(k)));
    const far = loot.filter(([k]) => VALUABLES[k]).map(([, at]) => d(at)); assert.ok(far.some((x) => x < 14) && far.some((x) => x > 26), far.join());
  }
});
