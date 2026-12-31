import assert from "node:assert/strict";
import { test } from "node:test";
import { Game, moveEnv, shutDoors, usable } from "../shared/match.ts";
import { hasPerk, inRound, price, special, tough, type Stall } from "../shared/horde.ts";
import { AMMO, WEAPONS } from "../shared/items.ts";
import { BUILT, MAPS, world } from "../shared/maps/index.ts";
import { readShop, writeShop } from "../shared/shop.ts";
import { FIRE, USE } from "../shared/sim.ts";
import type { GameEvent } from "../shared/state.ts";
import { HUMAN, PERKS, TICK, ZOMBIES as Z } from "../shared/tuning.ts";
import type { Facing } from "../shared/maps/types.ts";
import { play } from "../tools/zombies.ts";

const w = world("clinic"), H = w.def.horde!;
function start(people = 1, bring = "", seed = 5) {
  const log: GameEvent[] = [], g = new Game((e) => log.push(e), seed); for (let i = 0; i < people; i++) g.join(`p${i}`, ""); g.setMode("zombies"); for (let i = 0; i < people; i++) g.bring(`p${i}`, bring); g.start();
  const m = g.state, h = g.hunted as any, p = m.players.get("p0")!; let n = 0;
  const run = (s: number) => { for (let i = 0; i < Math.round(s * TICK) && m.phase === "play"; i++) g.tick(); };
  const press = (buttons: number, id = "p0") => { const q = m.players.get(id)!; g.input(id, [{ seq: ++n, mx: 0, mz: 0, yaw: q.yaw, pitch: 0, buttons, at: m.tick }]); g.tick(); };
  const at = (f: Facing, id = "p0") => Object.assign(m.players.get(id)!, { x: f.at[0] + Math.sin(f.yaw) * 1.1, y: 0, z: f.at[2] + Math.cos(f.yaw) * 1.1, yaw: f.yaw, vx: 0, vy: 0, vz: 0 });
  const use = (f: Facing, id = "p0") => { at(f, id); press(0, id); press(USE, id); press(0, id); };
  const door = (k: number, side = 1, id = "p0") => { const o = w.def.doors[k]; Object.assign(m.players.get(id)!, { x: o.at[0] + (o.along === "z" ? side * 1.1 : 0), y: 0, z: o.at[2] + (o.along === "x" ? side * 1.1 : 0), yaw: o.along === "z" ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : side > 0 ? 0 : Math.PI, vx: 0, vy: 0, vz: 0 }); };
  const calm = () => { h.due.length = h.coming.length = 0; h.minds.clear(); m.pawns.clear(); }; for (let i = 0; i < people; i++) press(0, `p${i}`);
  return { g, m, h, p, log, run, press, at, use, door, calm };
}

test("the map is only for Zombies, and everything in it can be reached and used", () => {
  assert.ok(!MAPS.some((x) => x.id === "clinic")); assert.ok(BUILT.some((x) => x.id === "clinic")); const { m, p, at } = start(), all: [Stall["what"], Facing[]][] = [["gun", H.guns], ["perk", H.perks], ["power", [H.power]], ["forge", [H.forge]]];
  for (const [what, l] of all) l.forEach((f, n) => { at(f); assert.deepEqual(usable(m, p), { kind: "stall", what, n }, `${what} ${n}`); });
  H.ammo.forEach((f, n) => { at(f); assert.deepEqual(usable(m, p), { kind: "stall", what: "ammo", n }); }); assert.ok(H.ammo.length >= 6);
  H.boxes.forEach((f, n) => { m.box = `${n}||`; at(f); assert.deepEqual(usable(m, p), { kind: "stall", what: "box", n }); }); assert.deepEqual([...new Set(H.perks.map((x) => x.kind))].sort(), Object.keys(PERKS).sort());
  const { p: grid } = w.nav(); for (const f of [...H.guns, ...H.perks, ...H.boxes, ...H.ammo, H.power, H.forge]) { const q = { x: f.at[0] + Math.sin(f.yaw) * 1.1, y: 0, z: f.at[2] + Math.cos(f.yaw) * 1.1 }, spots = grid.filter((n) => { Object.assign(p, { x: n.x, y: 0, z: n.z, yaw: Math.atan2(n.x - f.at[0], n.z - f.at[2]) }); m.box = `${H.boxes.indexOf(f)}||`; return Math.hypot(n.x - q.x, n.z - q.z) < 3 && usable(m, p)?.kind === "stall"; }); assert.ok(spots.some((n) => w.path(n, { x: w.def.spawns[0][0], y: 0, z: w.def.spawns[0][2] }).length), JSON.stringify(f)); }
  assert.ok(H.pens.every(([x, , z]) => w.path({ x, y: 0, z }, { x: w.def.spawns[0][0], y: 0, z: w.def.spawns[0][2] }).length));
});
test("a round of Zombies starts with any two guns, one gadget and one perk, and no vest", () => {
  const { m, p } = start(1, "rifle|;revolver|;vest3;flash,smoke;blood"); assert.equal(p.primary, "rifle"); assert.equal(p.secondary, "revolver"); assert.equal(p.vest, 0); assert.equal(p.gear, "flash:2"); assert.equal(m.perks.get("p0"), "blood"); assert.equal(p.maxHp, 150); assert.equal(p.hp, 150); assert.equal(m.points.get("p0"), Z.start);
  assert.equal(readShop("|;pistol|;;flash;nonsense").perk, ""); assert.equal(writeShop(readShop("|;pistol|;;flash;wind")), "|;pistol|;;flash;wind"); assert.equal(writeShop(readShop("|;pistol|;;flash")), "|;pistol|;;flash");
});
test("rounds come one after the other and get bigger and tougher", () => {
  const { m, run, calm, log } = start(); assert.equal(m.round, 0); run(Z.first + 0.2); assert.equal(m.round, 1); assert.equal(m.stage, "fight"); assert.ok(m.togo > 0); calm(); run(0.1); assert.equal(m.stage, "break"); run(Z.rest + 0.1); assert.equal(m.round, 2); assert.equal(log.filter((e) => e.e === "round" && e.n).length, 2);
  for (let r = 1; r < 30; r++) { assert.ok(inRound(r + 1, 1, "normal") >= inRound(r, 1, "normal")); assert.ok(tough(r + 1) > tough(r)); assert.ok(inRound(r, 4, "normal") >= inRound(r, 1, "normal")); } assert.equal(special(4), "crawler"); assert.equal(special(8), "stalker"); assert.equal(special(5), ""); assert.equal(special(20), "");
});
test("hits and kills pay, a gun on the wall takes the money, and rounds for it cost half", () => {
  const { m, h, p, use, run, calm } = start(); run(Z.first + 3); calm(); const id = h.add({ x: p.x, y: 0, z: p.z - 4 }, "hunt", "runner"); h.hurt(`pawn:${id}`, 5, "p0"); assert.equal(m.points.get("p0"), Z.start + Z.hit); h.hurt(`pawn:${id}`, 99, "p0", true); assert.equal(m.points.get("p0"), Z.start + Z.hit * 2 + Z.head); assert.equal(m.kills.get("p0"), 1);
  const g0 = H.guns.find((x) => x.kind === "double")!; m.points.set("p0", g0.cost - 1); use(g0); assert.equal(p.primary, ""); m.points.set("p0", g0.cost + 10); use(g0); assert.equal(p.primary, "double"); assert.equal(m.points.get("p0"), 10);
  m.points.set("p0", 5000); use(g0); assert.equal(m.points.get("p0"), 5000, "full already"); p.ammo[3] = 0; use(g0); assert.equal(m.points.get("p0"), 5000 - g0.cost / 2); assert.equal(p.ammo[3], AMMO.shell.most);
});
test("a door with a price stays shut until it is paid for, then stays open for everyone", () => {
  const { m, p, door, press } = start(2), k = w.def.doors.findIndex((d) => Number(d.lock) === 750); door(k); assert.deepEqual(usable(m, p), { kind: "door", door: k }); press(USE); press(0); assert.equal(m.doors[k].open, false); m.points.set("p0", 800); press(USE); press(0); assert.ok(m.doors[k].open && m.doors[k].broken); assert.equal(m.points.get("p0"), 50); assert.notDeepEqual(usable(m, p), { kind: "door", door: k });
});
test("boards: bullets and eyes go through, people don't, monsters tear them off and people put them back", () => {
  const { m, h, p, door, press, run, calm, g } = start(), k = H.holes[0], s = w.doors[k]; run(Z.first + 0.5); calm(); h.wait = 1e9; const i = { seq: 1, mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0 };
  assert.ok(!shutDoors(m).includes(s)); assert.ok(moveEnv(m, p, i).shut!.includes(s)); m.doors[k].bar = 0; m.doors[k].open = true; assert.ok(moveEnv(m, p, i).shut!.includes(s), "even with no boards left");
  Object.assign(m.doors[k], { bar: 100, open: false }); const [x, , z] = H.pens[0]; Object.assign(p, { x: w.def.spawns[0][0], z: w.def.spawns[0][2] }); h.add({ x, y: 0, z }, "hunt", "runner"); let t = 0; for (; t < 40 && m.doors[k].bar; t++) run(1); assert.ok(t > 5 && t < 40, `${t} s`); assert.ok(m.doors[k].open); calm();
  const side = [1, -1].find((v) => { door(k, v); return w.roomAt({ x: p.x, y: 0.3, z: p.z })?.kind !== "den"; })!; door(k, side); assert.deepEqual(usable(m, p), { kind: "plank", door: k }); const had = m.points.get("p0")!; for (let n = 0; n < 6 * TICK; n++) press(USE); assert.equal(m.doors[k].bar, 100); assert.equal(m.points.get("p0"), had + 60); assert.equal(m.doors[k].open, false); assert.equal(p.using, ""); void g;
});
test("perks and the upgrade bench need the power, and do what they say", () => {
  const { m, p, use, g, calm, run } = start(); run(Z.first + 0.1); calm(); m.points.set("p0", 60000); const perk = (k: string) => H.perks.find((x) => x.kind === k)!; use(perk("blood")); assert.equal(p.maxHp, 100); use(H.power); assert.ok(m.power);
  use(perk("blood")); assert.equal(p.maxHp, 150); use(perk("hands")); use(perk("feet")); use(perk("trigger")); assert.ok(hasPerk(m, p, "trigger")); use(perk("wind")); assert.ok(!hasPerk(m, p, "wind"), "four at most"); assert.ok((moveEnv(m, p, { seq: 1, mx: 0, mz: 1, yaw: 0, pitch: 0, buttons: 0 }).slow ?? 1) > 1);
  assert.ok(Math.abs(g.hunted!.punch("p0", "pistol") - 1.33) < 1e-9); const before = m.points.get("p0")!; use(H.forge); assert.equal(m.points.get("p0"), before - Z.forge); assert.equal(m.forged.get("p0"), "pistol"); assert.ok(g.hunted!.punch("p0", "pistol") > 3); use(H.forge); assert.equal(m.points.get("p0"), before - Z.forge, "once only");
});
test("the mystery box picks a gun for whoever paid, and moves on after a while", () => {
  const { m, p, g, h, use, run, calm } = start(2), seen = new Set<string>(), spots = new Set<string>(); run(Z.first + 0.1); h.wait = 1e9; m.stage = "break"; calm();
  for (let n = 0; n < 24; n++) { m.points.set("p0", 5000); const k = Number(m.box.split("|")[0]); spots.add(String(k)); use(H.boxes[k]); assert.equal(m.points.get("p0"), 5000 - Z.box); run(Z.boxPick + 0.2); const gun = m.box.split("|")[2]; assert.ok(WEAPONS[gun]); seen.add(gun); use(H.boxes[k], "p1"); assert.equal(m.box.split("|")[2], gun, "not for someone else"); use(H.boxes[k]); assert.equal(p[WEAPONS[gun].slot], gun); assert.equal(m.box.split("|")[1], ""); }
  assert.ok(seen.size > 3 && spots.size > 1); m.points.set("p0", 5000); use(H.boxes[Number(m.box.split("|")[0])]); run(Z.boxPick + Z.boxWait + 0.5); assert.equal(m.box.split("|")[1], "", "it shuts by itself"); void g;
});
test("power-ups are picked up by walking over them", () => {
  const { m, h, p, run, calm } = start(); run(Z.first + 0.1); calm(); h.wait = 1e9; m.stage = "break"; for (const what of ["ammo", "double", "one", "boards"]) { p.ammo[0] = 20; m.doors[H.holes[0]].bar = 0; h.lay(what, p); run(0.1); assert.equal(m.items.size, 0); if (what === "ammo") assert.equal(p.ammo[0], AMMO.light.most); if (what === "boards") assert.equal(m.doors[H.holes[0]].bar, 100); }
  assert.match(m.boost, /double:\d+,one:\d+/); const had = m.points.get("p0")!, id = h.add({ x: p.x, y: 0, z: p.z - 5 }, "hunt", "brute"); h.hurt(`pawn:${id}`, 1, "p0"); assert.equal(m.pawns.get(id)!.hp, 0); assert.equal(m.points.get("p0"), had + 2 * (Z.hit + Z.kill)); h.add({ x: p.x, y: 0, z: p.z - 5 }, "hunt", "runner"); h.lay("clear", p); run(0.1); assert.equal(h.living, 0); run(Z.boost); assert.equal(m.boost, "");
});
test("health comes back, second wind works once alone, and nobody can shoot a friend", () => {
  const { g, m, p, h, run, calm } = start(1, "|;pistol|;;;wind"); run(Z.first + 0.1); calm(); h.wait = 1e9; m.stage = "break"; g.hurt("p0", 60, "x"); run(1); assert.equal(p.hp, 40); run(Z.regen[0] + 6); assert.equal(p.hp, 100); g.hurt("p0", 200, "x"); assert.equal(p.status, "down"); run(Z.wind + 0.2); assert.equal(p.status, "up"); assert.equal(m.perks.get("p0"), ""); g.hurt("p0", 200, "x"); assert.equal(p.status, "dead"); run(0.1); assert.equal(m.phase, "results");
  const two = start(2), a = two.p, b = two.m.players.get("p1")!; Object.assign(b, { x: a.x, z: a.z - 3 }); a.yaw = 0; two.press(0, "p1"); two.run(0.5); two.press(FIRE); assert.equal(b.hp, HUMAN.hp);
});
test("a friend can be picked up without bandages, and the dead come back next round with a pistol", () => {
  const { g, m, p, h, run, press, calm } = start(2), q = m.players.get("p1")!; run(Z.first + 0.1); calm(); h.due = ["runner"]; h.gap = 1e9; p.bandages = 0; g.hurt("p1", 500, "x"); assert.equal(q.status, "down"); Object.assign(p, { x: q.x, z: q.z + 1, yaw: 0 }); assert.equal(usable(m, p)?.kind, "save"); for (let n = 0; n < (Z.revive + 0.3) * TICK; n++) press(USE); assert.equal(q.status, "up");
  g.die("p1", q); assert.equal(m.items.size, 0); run(1); assert.equal(q.status, "dead"); h.due.length = 0; run(0.2); assert.equal(q.status, "up"); assert.equal(q.secondary, "pistol"); assert.equal(m.phase, "play");
});
test("the big ones turn up in their rounds and pay when they fall", () => {
  const { g, m, p, h, run, calm, log } = start(); m.doors.forEach((d) => { if (Number(d.lock) > 0) Object.assign(d, { lock: "", open: true, broken: true }); }); const safe = (s: number) => { for (let n = 0; n < s * 5; n++) { run(0.2); p.hp = p.maxHp; g.seats.get("p0")!.hp = 100; } };
  m.round = 14; h.wait = 0; safe(3); assert.equal(m.round, 15); const boss = m.players.get("computer")!; assert.ok(boss.monster); assert.ok(h.due.includes("brute") || [...m.pawns.values()].some((x) => x.kind === "brute")); const had = m.points.get("p0")!; Object.assign(g.seats.get("computer")!, { shield: 0 }); g.hurt("computer", 1e5, "p0"); run(0.1); assert.ok(!m.players.has("computer")); assert.equal(m.points.get("p0"), had + Z.boss);
  calm(); m.round = 19; m.stage = "break"; h.wait = 0; safe(30); assert.equal(m.round, 20); const giant = [...h.minds].find(([, c]: any) => c.kind === "giant"); assert.ok(giant, "no giant"); assert.ok(log.some((e) => e.e === "hunted" && e.what === "giant"));
});
test("the 1911 has endless rounds", () => { const { p, run, calm } = start(); run(Z.first + 0.1); calm(); for (let n = 0; n < 40; n++) { p.mags[1] = 0; p.ammo[0] = 0; run(0.05); assert.equal(p.ammo[0], AMMO.light.most); } });
test("back to Heist or Hunted afterwards with the right map", () => { const g = new Game(() => {}, 2); g.join("p0", ""); g.setMode("zombies"); assert.equal(g.state.map, "clinic"); g.setMap("hospital"); assert.equal(g.state.map, "clinic"); g.setMode("heist"); assert.equal(g.state.map, "bunker"); g.setMap("hospital"); g.setMode("hunted"); assert.equal(g.state.map, "bunker"); });
test("a whole game can be played, alone and with bots, and always ends", () => { const a = play(1, "normal", 0.6, 0, 21); assert.equal(a.g.state.phase, "results"); assert.ok(a.round >= 2); const b = play(1, "normal", 0.6, 2, 22, undefined, 25); assert.ok(b.round >= 2); assert.ok(b.g.state.players.size === 3 || b.g.state.players.has("computer")); });
void price;
test("an ammo box fills the gun in your hand for money, and not the 1911", () => {
  const { m, p, use } = start(1, "rifle|;pistol|;;;"), id = "p0", i = 4; p.ammo[i] = 3; p.mags[0] = 1; m.points.set(id, Z.refill + 100); use(H.ammo[0]); assert.equal(m.points.get(id), 100); assert.equal(p.ammo[i], AMMO.rifle.most); assert.equal(p.mags[0], WEAPONS.rifle.magazine);
  p.ammo[i] = 3; use(H.ammo[0]); assert.equal(p.ammo[i], 3, "no money"); m.points.set(id, 5000); p.hands = "secondary"; use(H.ammo[0]); assert.equal(m.points.get(id), 5000); assert.match(price(m, p, { kind: "stall", what: "ammo", n: 0 }).no!, /never runs out/);
});
test("a big gun from the start brings tougher monsters, less so every round", () => {
  const plain = start(1, ""), big = start(1, "lmg|;pistol|;;;"); assert.equal(plain.h.ahead, 0); big.m.round = 1; const one = big.h.ahead; assert.ok(one > 3); big.m.round = 8; assert.ok(big.h.ahead < one && big.h.ahead > 0); big.m.round = 20; assert.equal(big.h.ahead, 0);
});
test("late on they stop queueing: they surround someone standing still, and cut off someone on the run", () => {
  const { g, m, h, p, run } = start(); m.round = 2; assert.equal(h.wild, 0); m.round = 11; assert.equal(h.wild, 1); m.doors.forEach((d) => { if (Number(d.lock) > 0) { d.lock = ""; d.open = true; } });
  Object.assign(p, { x: 20.6, y: 0, z: 41 }); let gap = 0, n = 0; for (let t = 0; t < TICK * 40; t++) { g.seats.get("p0")!.hp = p.hp = 100; run(1 / TICK); if (t < TICK * 15 || t % 10) continue;
    const l = [...h.minds.values()].filter((c: any) => c.hp > 0 && Math.hypot(c.b.x - p.x, c.b.z - p.z) < 7).map((c: any) => Math.atan2(c.b.x - p.x, c.b.z - p.z)).sort((a, b) => a - b); if (l.length < 4) continue; gap += Math.max(...l.map((a, i) => (i ? a - l[i - 1] : a + Math.PI * 2 - l[l.length - 1]))); n++; }
  assert.ok(n > 20); assert.ok(gap / n < 2.9, `widest empty side ${((gap / n) * 57.3).toFixed(0)} degrees`); assert.ok(h.ways.some(Boolean));
});
