import test from "node:test";
import assert from "node:assert/strict";
import { world, MAPS } from "../shared/maps/index.ts";
import { inside, type Spot } from "../shared/maps/types.ts";
import { toSolid, type Point, type World } from "../shared/world.ts";
import { layout } from "../shared/lightmap.ts";
import { HUMAN } from "../shared/tuning.ts";

const P = ([x, y, z]: Spot): Point => ({ x, y, z });
const length = (p: Point[], a: Point) => { let d = 0; for (const q of p) { d += Math.hypot(q.x - a.x, q.z - a.z); a = q; } return d; };
const QUIET = new Set(["corridor", "hall", "tunnel", "stairs", "shaft", "exit", "crawl"]);

/** Everywhere a person can get to from the start, on foot or crouching, on a half metre grid. */
function onFoot(w: World, shut: ReturnType<typeof toSolid>[]) {
  const s = w.def.spawns[0], at = new Map<string, Point & { stand: boolean }>(), key = (p: Point) => `${Math.round(p.x * 2)},${Math.round(p.y / 0.6)},${Math.round(p.z * 2)}`, first = { x: Math.round(s[0] * 2) / 2, y: s[1], z: Math.round(s[2] * 2) / 2, stand: true }, todo = [first]; at.set(key(first), first);
  for (let i = 0; i < todo.length; i++) for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
    const a = todo[i]; let y = a.y, ok = true, stand = true;
    for (const k of [0.5, 1]) { const x = a.x + dx * k, z = a.z + dz * k, f = w.floor(x, y + HUMAN.stepHeight, z, HUMAN.radius); if (f < y - 5 || w.touching(x, f, z, HUMAN.crouchHeight, HUMAN.radius, shut).length) { ok = false; break; } stand = !w.touching(x, f, z, HUMAN.standHeight, HUMAN.radius, shut).length; y = f; }
    const p = { x: a.x + dx, y, z: a.z + dz, stand }; if (ok && !at.has(key(p))) { at.set(key(p), p); todo.push(p); }
  }
  return [...at.values()];
}

for (const { id } of MAPS) {
  const w = world(id), d = w.def, t0 = performance.now(), { p, next } = w.nav(), took = performance.now() - t0;
  const gates = [d.gates.vault, ...d.gates.exits].map(toSolid), locked = w.doors.filter((_, i) => d.doors[i].lock);
  const free = onFoot(w, [...gates, ...locked]), all = onFoot(w, []);
  const reach = (l: Point[], q: Point, far: number, tall = 1.9) => l.some((a) => a.stand !== false && Math.hypot(a.x - q.x, a.z - q.z) <= far && q.y - a.y > -0.3 && q.y - a.y < tall) as boolean;
  type Point = { x: number; y: number; z: number; stand?: boolean };

  test(`${id}: sizes`, () => {
    const names = new Set(d.rooms.filter((r) => !QUIET.has(r.kind)).map((r) => `${r.name} ${r.y}`));
    console.log(`${id}: ${names.size} rooms, ${Math.round(w.bounds.x1 - w.bounds.x0)} x ${Math.round(w.bounds.z1 - w.bounds.z0)} m, ${d.boxes.length} blocks (${d.boxes.filter((b) => b.unseen).length} unseen), ${d.props.length} props, ${d.doors.length} doors, ${d.terminals.length} computers, ${d.loot.length} loot, ${d.hides.length} hides, ${p.length} walking points in ${Math.round(took)} ms`);
    assert.ok(names.size >= 35); assert.ok(took < 1500, `walking grid took ${took} ms`);
    assert.ok(d.terminals.length >= 16 && d.loot.length >= 70 && d.vaultLoot.length >= 4 && d.vaultLoot.length <= 6 && d.hides.length >= 12 && d.doors.length >= 25 && d.spawns.length === 8 && d.gates.exits.length >= 2);
    assert.ok(d.rooms.filter((r) => r.kind === "stairs").length >= 3);
  });
  test(`${id}: the monster can walk into every room, but not the vents`, () => {
    const seen = new Set<unknown>(); for (const q of p) for (const r of d.rooms) if (inside(r.area, q) && q.y > r.y - 1 && q.y < r.y + r.h) seen.add(r);
    for (const r of d.rooms) assert.equal(seen.has(r), r.kind !== "crawl", `${r.name} (${r.kind})`);
    for (const [what, s] of [["spawn", d.spawns[0]], ["vault generator", d.generators.vault.at], ["exit generator", d.generators.exits.at]] as const) assert.ok(w.path(P(d.monsterSpawn), P(s)).length, what);
    for (const g of Object.values(d.generators)) for (const s of [-1.6, 1.6]) { const n = p[w.nearest({ x: g.at[0], y: g.at[1], z: g.at[2] + s })]; assert.ok(Math.abs(n.x - g.at[0]) < 2.5 && Math.abs(n.z - g.at[2]) < 1.9 && Math.abs(n.y - g.at[1]) < 0.5, "room to wreck the generator"); }
  });
  test(`${id}: people can get to everything they need without a card`, () => {
    for (const s of d.spawns) assert.ok(w.fits(P(s)), `spawn ${s}`);
    d.terminals.forEach((t) => assert.ok(reach(free, { x: t.at[0] + Math.sin(t.yaw) * 0.8, y: t.at[1], z: t.at[2] + Math.cos(t.yaw) * 0.8 }, 0.5), `computer at ${t.at}`));
    for (const e of d.exitAreas) assert.ok(all.some((q) => inside(e, q)), "exit"); assert.ok(all.some((q) => inside(d.vaultArea, q)), "vault");
    d.gates.exits.concat(d.gates.vault).forEach((g) => assert.ok(reach(free, { x: g.c[0], y: g.c[1], z: g.c[2] }, 1.6), "the front of a gate"));
    assert.ok(d.benches.filter((b) => reach(free, P(b.at), 0.6)).length >= 1, "a bench without a card"); assert.ok(d.benches.filter((b) => !reach(free, P(b.at), 0.6)).length >= 1, "a bench behind a card");
  });
  test(`${id}: loot, hiding places and benches can be stood next to`, () => {
    for (const l of [...d.loot, ...d.vaultLoot]) assert.ok(reach(all, P(l), 1.9), `loot at ${l}`);
    for (const h of d.hides) assert.ok(reach(free, P(h.at), 0.5) || reach(all, P(h.at), 0.5), `hide at ${h.at}`); for (const b of d.benches) assert.ok(reach(all, P(b.at), 0.5), `bench at ${b.at}`);
  });
  test(`${id}: every room has a floor and a ceiling that catch light`, () => {
    const { faces } = layout(w);
    for (const r of d.rooms) { const x = (r.area[0] + r.area[1]) / 2, z = (r.area[2] + r.area[3]) / 2, over = (s: { x0: number; x1: number; z0: number; z1: number }) => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1;
      assert.ok(faces.some((f) => f.axis === 1 && f.sign < 0 && d.boxes[f.box].roof && over(w.solids[f.box]) && Math.abs(w.solids[f.box].y0 - r.y - r.h) < 0.5), `ceiling of ${r.name}`);
      if (r.kind !== "stairs") assert.ok(faces.some((f) => f.axis === 1 && f.sign > 0 && over(w.solids[f.box]) && Math.abs(w.solids[f.box].y1 - r.y) < 0.02), `floor of ${r.name}`); }
  });
  test(`${id}: cards`, () => {
    const count: Record<string, number> = {}; for (const q of d.doors) if (q.lock) count[q.lock] = (count[q.lock] ?? 0) + 1;
    for (const [c, n] of [["green", 2], ["blue", 2], ["yellow", 2], ["red", 2], ["black", 1]] as const) assert.ok((count[c] ?? 0) >= n, `${c} doors: ${count[c]}`);
    // Locked rooms hold more: compare loot per room
    const roomOf = (l: Spot) => w.roomAt({ x: l[0], y: l[1] + 0.05, z: l[2] }), tally = new Map<unknown, number>(); for (const l of d.loot) { const r = roomOf(l); if (r) tally.set(r, (tally.get(r) ?? 0) + 1); }
    const shutIn = [...tally].filter(([r]) => !free.some((q) => inside((r as { area: [number, number, number, number] }).area, q) && Math.abs(q.y - (r as { y: number }).y) < 0.5)).map(([, n]) => n), open = [...tally.values()], mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
    console.log(`${id}: ${shutIn.length} locked rooms with ${mean(shutIn).toFixed(1)} loot places each, others ${mean(open).toFixed(1)}`); assert.ok(shutIn.length >= 6 && mean(shutIn) > mean(open) * 1.3);
  });
  test(`${id}: important places are far apart`, () => {
    const places: [string, Point][] = [...d.gates.exits.map((g, i) => [`exit ${i}`, { x: g.c[0], y: g.c[1] - 1.3, z: g.c[2] }] as [string, Point]), ["vault", { x: d.gates.vault.c[0], y: d.gates.vault.c[1] - 1.3, z: d.gates.vault.c[2] }], ["exit generator", P(d.generators.exits.at)], ["vault generator", P(d.generators.vault.at)]];
    for (let i = 0; i < places.length; i++) for (let j = i + 1; j < places.length; j++) { const n = length(w.path(places[i][1], places[j][1]), places[i][1]); assert.ok(n >= 35, `${places[i][0]} to ${places[j][0]}: ${n.toFixed(0)} m`); }
    const m = length(w.path(P(d.monsterSpawn), P(d.spawns[0])), P(d.monsterSpawn)); console.log(`${id}: the monster starts ${m.toFixed(0)} m away`); assert.ok(m >= 45);
  });
  test(`${id}: nothing walkable above or below the vault and the exits`, () => { for (const [a, y] of [[d.vaultArea, d.gates.vault.c[1]], ...d.exitAreas.map((e, i) => [e, d.gates.exits[i].c[1]])] as [typeof d.vaultArea, number][]) assert.ok(!all.some((q) => inside(a, q) && Math.abs(q.y - y) > 2)); });
  test(`${id}: doors do not overlap`, () => { for (let i = 0; i < w.doors.length; i++) for (let j = i + 1; j < w.doors.length; j++) { const a = w.doors[i], b = w.doors[j]; assert.ok(!(a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0 && a.z0 < b.z1 && a.z1 > b.z0)); } });
  test(`${id}: loops and distances`, () => {
    // Rooms as dots, ways between them as lines: lines - dots + 1 is the number of separate loops
    const room = p.map((q) => d.rooms.findIndex((r) => inside(r.area, q) && q.y > r.y - 1 && q.y < r.y + r.h)), dots = new Set<number>(), lines = new Set<string>();
    p.forEach((_, i) => { if (room[i] >= 0) dots.add(room[i]); for (let k = 0; k < 4; k++) { const j = next[i * 8 + k]; if (j < 0) continue; let b = room[j]; if (b < 0) { const l = next[j * 8 + k]; if (l < 0) continue; b = room[l]; } if (room[i] >= 0 && b >= 0 && b !== room[i]) lines.add([room[i], b].sort((x, y) => x - y).join()); } });
    const loops = lines.size - dots.size + 1; let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, rooms = d.rooms.filter((q) => !QUIET.has(q.kind)), mid = (q: (typeof rooms)[0]) => ({ x: (q.area[0] + q.area[1]) / 2, y: q.y, z: (q.area[2] + q.area[3]) / 2 });
    const far = Array.from({ length: 60 }, () => { const a = mid(rooms[Math.floor(rnd() * rooms.length)]), b = mid(rooms[Math.floor(rnd() * rooms.length)]); return length(w.path(a, b), a); }).sort((a, b) => a - b);
    console.log(`${id}: ${loops} loops, room to room usually ${far[30].toFixed(0)} m, at most ${far[59].toFixed(0)} m`); assert.ok(loops >= 12); assert.ok(far[30] > 40);
  });
}
