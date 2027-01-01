import test from "node:test";
import assert from "node:assert/strict";
import { USE } from "../shared/sim.ts";
import { DT, HUMAN } from "../shared/tuning.ts";
import { arm, rig } from "./rig.ts";

function two() {
  const r = rig(3), [[a, A], [b, B]] = r.humans(), [mid, m] = r.monster();
  r.m.items.clear(); r.put(A, 0, 0); r.put(B, 8, 0); r.put(m, 36, -13.1);
  const grab = (kind: string, n?: number) => { r.lay(kind, 0, -1, n); r.tap(a, USE, { yaw: 0 }); };
  const floor = () => [...r.m.items.values()].map((i) => `${i.kind}:${i.n}`).sort();
  return { r, a, A, b, B, mid, m, grab, floor };
}

test("gear stacks in three slots and no more", () => {
  const { r, A, grab } = two();
  grab("flash"); grab("flash"); assert.equal(A.gear, "flash:2"); grab("flash"); assert.equal(A.gear, "flash:2"); assert.equal(r.m.items.size, 1); r.m.items.clear();
  grab("smoke"); grab("sensor"); grab("lockpick"); assert.equal(A.gear, "flash:2,smoke:1,sensor:1"); assert.equal(r.m.items.size, 1);
});
test("a vest soaks damage first, breaks at nothing, and doesn't slow", () => {
  const { r, a, A, grab, floor } = two();
  grab("vest1"); assert.equal(A.vest, 15); assert.equal(A.vestMax, 15);
  r.hurt(a, 10); r.run(DT); assert.equal(A.hp, 100); assert.equal(A.vest, 5);
  grab("vest2"); assert.equal(A.vest, 30); assert.deepEqual(floor(), ["vest1:5"]);
  r.hurt(a, 35); r.run(DT); assert.equal(A.hp, 95); assert.equal(A.vest, 0); assert.equal(A.vestMax, 0);
  r.put(A, -14, 5); r.run(1, () => r.send(a, { yaw: -Math.PI / 2, mz: 1 })); assert.ok(Math.abs(A.vx - HUMAN.walk) < 0.01);
});
test("cards are kept by colour, one of each; bandages and medkits have limits", () => {
  const { r, A, grab } = two();
  grab("card:blue"); grab("card:red"); grab("card:blue"); assert.equal(A.cards, "blue,red"); assert.equal(r.m.items.size, 1); r.m.items.clear();
  assert.equal(A.bandages, 2); assert.equal(A.medkits, 0);
  grab("bandage", 9); assert.equal(A.bandages, 5); assert.equal([...r.m.items.values()][0].n, 6); r.m.items.clear();
  grab("medkit"); grab("medkit"); assert.equal(A.medkits, 1); assert.equal(r.m.items.size, 1);
});
test("drop puts exactly what was asked on the floor", () => {
  const { r, a, A, grab, floor } = two(); arm(A, "rifle", 7); A.mags[0] = 4;
  for (const k of ["watch", "laptop", "flash", "flash", "vest1", "card:blue"]) grab(k);
  for (const what of ["primary", "rifle", "laptop", "flash", "vest", "card:blue", "bandage"]) r.g.act(a, { do: "drop", what });
  assert.deepEqual(floor(), ["bandage:1", "card:blue:1", "flash:2", "laptop:1", "ammo:rifle:7", "rifle:4", "vest1:15"].sort());
  assert.equal(A.bag, "watch"); assert.equal(A.bagSlots, 1); assert.equal(A.gear, ""); assert.equal(A.vest, 0); assert.equal(A.primary, ""); assert.equal(A.hands, ""); assert.equal(A.bandages, 1);
});
test("hands and gear choose what is held and thrown", () => {
  const { r, a, A, grab } = two(); arm(A, "rifle"); arm(A, "pistol");
  r.g.act(a, { do: "hands", what: "primary" }); assert.equal(A.hands, "primary"); r.g.act(a, { do: "hands", what: "" }); assert.equal(A.hands, ""); r.g.act(a, { do: "hands", what: "pocket" }); assert.equal(A.hands, "");
  grab("flash"); grab("smoke"); assert.equal(A.chosen, "flash"); r.g.act(a, { do: "gear", what: "smoke" }); assert.equal(A.chosen, "smoke"); r.g.act(a, { do: "gear", what: "sensor" }); assert.equal(A.chosen, "smoke");
  r.g.act(a, { do: "drop", what: "smoke" }); assert.equal(A.chosen, "flash");
});
test("give hands it to a teammate in reach, only if they have room", () => {
  const { r, a, A, B, grab } = two(); arm(A, "pistol", 20);
  r.g.act(a, { do: "give", what: "light" }); assert.equal(A.ammo[0], 20, "nobody near");
  r.put(B, 1, 0); r.g.act(a, { do: "give", what: "light" }); assert.equal(B.ammo[0], 20); assert.equal(A.ammo[0], 0);
  grab("medkit"); B.medkits = 1; r.g.act(a, { do: "give", what: "medkit" }); assert.equal(A.medkits, 1); assert.equal(B.medkits, 1);
  r.g.act(a, { do: "give", what: "secondary" }); assert.equal(B.secondary, "pistol"); assert.equal(B.mags[1], 12); assert.equal(A.secondary, "");
});
test("nonsense from the network changes nothing", () => {
  const { r, a, A, mid } = two(); arm(A, "pistol"); const before = JSON.stringify(A.toJSON());
  for (const msg of [null, 5, "drop", {}, { do: 1, what: 2 }, { do: "drop", what: "constructor" }, { do: "drop", what: "__proto__" }, { do: "give", what: "toString" }, { do: "gear", what: "constructor" }, { do: "hands", what: "constructor" }, { do: "fly", what: "primary" }]) r.g.act(a, msg);
  r.g.act("nobody", { do: "drop", what: "secondary" }); r.g.act(mid, { do: "drop", what: "secondary" });
  assert.equal(JSON.stringify(A.toJSON()), before); assert.equal(r.m.items.size, 0);
});
test("a fallen player drops everything", () => {
  const { r, a, A, grab, floor } = two(); arm(A, "pistol", 3);
  for (const k of ["chain", "smoke", "vest2", "card:green", "medkit"]) grab(k);
  A.vest = 0; A.vestMax = 0; (r.g as any).die(a, A);
  assert.deepEqual(floor(), ["ammo:light:3", "bandage:2", "card:green:1", "chain:1", "medkit:1", "pistol:12", "smoke:1"]);
  assert.equal(A.gear + A.cards + A.bag + A.secondary, ""); assert.equal(A.bandages + A.medkits, 0);
});

test("in a headset things are taken by hand, and the Use button leaves them alone", () => {
  const { r, A, a } = two(); const key = r.lay("medkit", 0.5, 2.2), far = r.lay("medkit", 0.5, 5); assert.ok(key); const n = A.medkits;
  r.g.act(a, { do: "headset", what: "on" }); const near = r.lay("bandage", 0, -0.6); r.tap(a, USE); assert.ok(r.m.items.has(near), "Use leaves it");
  r.g.act(a, { do: "grab", what: far }); assert.ok(r.m.items.has(far), "too far"); r.g.act(a, { do: "grab", what: key }); assert.equal(A.medkits, n + 1); assert.equal(r.m.items.has(key), false); r.g.act(a, { do: "grab", what: "nope" }); r.g.act(a, { do: "headset", what: "off" }); r.tap(a, USE); assert.equal(r.m.items.has(near), false);
});
