import test from "node:test";
import assert from "node:assert/strict";
import { world } from "../shared/maps/index.ts";
import { doorSolid } from "../shared/world.ts";
import type { DoorDef } from "../shared/maps/types.ts";
import { AMMO_KINDS, GEAR, WEAPONS } from "../shared/items.ts";
import { inside } from "../shared/maps/types.ts";
import { VALUABLES } from "../shared/tuning.ts";
import { lootRound, walking } from "../shared/loot.ts";
import { random } from "../shared/circuit.ts";

// The east wing shut behind blue, the west wing behind red
const w = world("test"), door = (x: number, z: number, lock: DoorDef["lock"], along: "x" | "z" = "z"): DoorDef => ({ at: [x, 0, z], along, w: 2, h: 2.5, lock });
const doors = [door(16, -9, "blue"), door(16, -1, "blue"), door(21, 8, "blue", "x"), door(-16, -13, "red"), door(-16, 1, "red"), door(-21, 8, "red", "x")];
w.def.doors.splice(0, w.def.doors.length, ...doors); w.doors.splice(0, w.doors.length, ...doors.map(doorSolid));

const rounds = (humans: number, n = 60) => Array.from({ length: n }, (_, s) => lootRound(w, random(s + 1), humans));
const long = (k: string) => WEAPONS[k]?.slot === "primary" && WEAPONS[k].ammo !== "smg";

test("walking distance knows what a locked door shuts off", () => {
  const none = walking(w, new Set()), blue = walking(w, new Set(["blue"]));
  assert.equal(none([31, 0, 6.6]), Infinity); assert.ok(blue([31, 0, 6.6]) < 100); assert.ok(none([-8.3, 1.1, 2]) < 20); assert.equal(blue([-35, 0.8, -1.6]), Infinity);
});
test("every card can be got, none only behind its own door", () => {
  for (const loot of rounds(4)) {
    const cards = loot.filter(([k]) => k.startsWith("card:")); assert.deepEqual(cards.map(([k]) => k).sort(), ["card:black", "card:blue", "card:green", "card:red", "card:yellow"]);
    const open = new Set<string>();
    for (let n = 0; n < 5; n++) for (const [k, at] of cards) if (walking(w, open)(at) < Infinity) open.add(k.slice(5));
    assert.equal(open.size, 5, JSON.stringify(cards));
  }
});
test("better things lie behind locked doors", () => {
  // Guns, armour, parts and medkits gather there; valuables too where the colour is for them
  const shut = walking(w, new Set()), good = (k: string) => !!WEAPONS[k] || k.startsWith("vest") || k.startsWith("part:") || k === "medkit" || (VALUABLES[k]?.value ?? 0) >= 600;
  let inside = 0, a = 0, outside = 0, b = 0;
  for (const loot of rounds(4)) for (const [k, at] of loot) if (!k.startsWith("card:")) { if (shut(at) === Infinity) { inside += +good(k); a++; } else { outside += +good(k); b++; } }
  assert.ok(a && b); assert.ok(inside / a > (outside / b) * 1.5, `${inside / a} inside, ${outside / b} outside`);
});
test("guns to spare, a pistol by the start, few big guns, ammo for what is there", () => {
  for (const humans of [1, 2, 4, 7]) for (const loot of rounds(humans)) {
    const guns = loot.filter(([k]) => WEAPONS[k]), shut = walking(w, new Set()), outside = guns.filter(([, at]) => shut(at) < Infinity).map(([k]) => k), n = (k: string) => outside.filter((x) => x === k || (k === "smg" && x === "compact")).length;
    assert.ok(n("pistol") >= 2 && n("pistol") <= 4 && n("smg") >= 1 && n("smg") <= 3 && n("rifle") <= 1, outside.join()); assert.equal(outside.length, n("pistol") + n("smg") + n("rifle"), `strong gun in the open: ${outside}`);
    if (humans >= 4) assert.deepEqual([n("pistol"), n("smg"), n("rifle")], [4, 3, 1]);
    assert.ok(loot.filter(([k]) => k.startsWith("part:")).length >= 4);
    assert.ok(guns.filter(([k]) => long(k)).length <= 2 + Math.ceil(humans / 2), guns.map(([k]) => k).join());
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

const inArea = (at: number[], ...names: string[]) => w.def.rooms.some((r) => names.includes(r.name) && inside(r.area, { x: at[0], z: at[2] }));
/** What turns up in two rooms, over many rounds, with the east doors one colour and the west doors another. */
function found(east: DoorDef["lock"], west: DoorDef["lock"]) {
  doors.forEach((d, i) => { d.lock = i < 3 ? east : west; });
  const all = rounds(4).flat().filter(([k]) => !k.startsWith("card:"));
  const share = (kinds: (k: string) => boolean, ...names: string[]) => { const there = all.filter(([, at]) => inArea(at, ...names)); return there.filter(([k]) => kinds(k)).length / there.length; };
  return { share, east: (f: (k: string) => boolean) => share(f, "Security", "Servers"), west: (f: (k: string) => boolean) => share(f, "Offices", "West corridor") };
}
const armoury = (k: string) => !!WEAPONS[k] || k.startsWith("vest") || k.startsWith("part:");
const healing = (k: string) => k === "bandage" || k === "medkit" || k.startsWith("ammo:") || WEAPONS[k]?.slot === "secondary";
const gearOnly = (k: string) => Object.hasOwn(GEAR, k);
const rich = (k: string) => (VALUABLES[k]?.value ?? 0) >= 600;

test("what lies behind a door follows its colour", () => {
  const a = found("blue", "red");
  assert.ok(a.west(armoury) > 0.7, `red ${a.west(armoury)}`); assert.ok(a.east(healing) > 0.6, `blue ${a.east(healing)}`);
  const b = found("yellow", "black");
  assert.ok(b.west(rich) > 0.6, `black ${b.west(rich)}`); assert.ok(b.east(gearOnly) > a.east(gearOnly) * 2, `yellow ${b.east(gearOnly)} against ${a.east(gearOnly)}`);
  const c = found("green", "red");
  assert.ok(c.east((k) => k === "bandage" || !!VALUABLES[k] || k.startsWith("ammo:")) > 0.8, "green");
});

test("rooms further in behind a locked door count as locked too", () => {
  // Medical has no door of its own here: it is only reached through the west corridor, which is shut in red
  const a = found("blue", "red");
  assert.ok(a.share(armoury, "Medical") > 0.7, `${a.share(armoury, "Medical")}`);
});

test("there is something to find in about half the rooms, without making anyone rich", () => {
  const PASSAGE = ["corridor", "hall", "tunnel", "stairs", "crawl", "shaft", "vault"];
  for (const map of ["bunker", "hospital"]) {
    const real = world(map), rooms = real.def.rooms.filter((r) => !PASSAGE.includes(r.kind))
      .filter((r) => real.def.loot.some(([x, y, z]) => inside(r.area, { x, z }) && y > r.y - 0.5 && y < r.y + r.h));
    for (const [humans, least, most, share] of [[1, 85, 110, 0.5], [7, 140, 170, 0.65]]) {
      const all = Array.from({ length: 8 }, (_, s) => lootRound(real, random(s + 1), humans));
      let cash = 0, rare = 0;
      for (const loot of all) {
        assert.ok(loot.length >= least && loot.length <= most, `${map} ${humans}: ${loot.length}`);
        assert.equal(new Set(loot.map(([, at]) => at)).size, loot.length, "one to a spot");
        const used = rooms.filter((r) => loot.some(([, [x, y, z]]) => inside(r.area, { x, z }) && y > r.y - 0.5 && y < r.y + r.h));
        assert.ok(used.length >= rooms.length * share, `${map} ${humans}: ${used.length} of ${rooms.length} rooms`);
        for (const [k] of loot) { cash += VALUABLES[k]?.value ?? 0; rare += +((VALUABLES[k]?.value ?? 0) >= 4000); }
      }
      assert.ok(cash / all.length < (humans === 1 ? 22000 : 30000), `${map} ${humans}: ${cash / all.length} a round`);
      assert.ok(rare / all.length <= 3.5, `${map} ${humans}: ${rare / all.length} rare finds a round`);
    }
  }
});
test("all five cards are in both buildings every round, and each can be reached with the ones below it", () => {
  for (const id of ["bunker", "hospital"]) for (let s = 1; s < 5; s++) { let r = s; const b = world(id), l = lootRound(b, () => ((r = (r * 16807) % 2147483647) / 2147483647), 4).filter(([k]) => k.startsWith("card:")), open = new Set<string>(); assert.equal(l.length, 5); for (const c of ["green", "yellow", "blue", "red", "black"]) { const at = l.find(([k]) => k === `card:${c}`)![1]; assert.ok(walking(b, open)(at) < Infinity, `${id} ${c}`); open.add(c); } }
});
