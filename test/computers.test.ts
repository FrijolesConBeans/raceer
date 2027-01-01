import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../shared/match.ts";
import { walking } from "../shared/loot.ts";
import { world, MAPS } from "../shared/maps/index.ts";
import { inside, type Spot } from "../shared/maps/types.ts";
import { ROUND, TICK } from "../shared/tuning.ts";

function round(map: string, players: number, seed: number) {
  const g = new Game(() => {}, seed); g.state.map = map;
  for (let i = 0; i < players; i++) g.join(`p${i}`, "");
  g.setBot(true); for (let i = 0; i < players; i++) g.ready(`p${i}`, true);
  for (let t = 0; t < (ROUND.countdown + 0.2) * TICK; t++) g.tick();
  return g;
}
const front = (map: string, spot: number): Spot => { const s = world(map).def.terminals[spot]; return [s.at[0] + Math.sin(s.yaw) * 0.9, s.at[1] - 1.45, s.at[2] + Math.cos(s.yaw) * 0.9]; };

for (const { id } of MAPS) test(`${id}: computers are spread over floors, never locked away, never close to the start`, () => {
  const w = world(id), none = walking(w, new Set()), [sx, sy, sz] = w.def.spawns[0];
  for (let seed = 1; seed <= 20; seed++) for (const players of [1, 3, 8]) {
    const g = round(id, players, seed), at = g.state.terminals.map((t) => front(id, t.spot));
    assert.equal(at.length, Math.min(ROUND.computers, ROUND.need[players - 1] + ROUND.extra));
    for (const p of at) assert.ok(none(p) < Infinity, `locked ${p}`);
    for (const [x, y, z] of at) assert.ok(Math.hypot(x - sx, y - sy, z - sz) >= 30, `too close ${x},${y},${z}`);
    const rooms = at.map(([x, y, z]) => w.roomAt({ x, y: y + 0.5, z })?.name);
    assert.equal(new Set(rooms).size, rooms.length, `two in one room: ${rooms}`);
    assert.ok(new Set(at.map(([, y]) => Math.round(y))).size >= 2, "all on one floor");
    // No three within shouting distance of each other
    for (const [x, y, z] of at) assert.ok(at.filter(([a, b, c]) => Math.hypot(a - x, (b - y) * 6, c - z) < 16).length < 3, `three together: ${rooms}`);
  }
});

for (const { id } of MAPS) test(`${id}: all three exits can be walked to and get you out`, () => {
  const w = world(id), walk = walking(w, new Set(["green", "blue", "yellow", "red", "black"]));
  assert.equal(w.def.exitAreas.length, 3); assert.equal(w.def.gates.exits.length, 3);
  for (const [x0, x1, z0, z1] of w.def.exitAreas) {
    const g = round(id, 3, 4), p = [...g.state.players.values()].find((q) => !q.monster)!, spot: Spot = [(x0 + x1) / 2, 0, (z0 + z1) / 2];
    assert.ok(walk(spot) < Infinity, `no way to ${spot}`);
    g.state.exits = "open"; Object.assign(p, { x: spot[0], y: 0, z: spot[2] }); g.tick();
    assert.equal(p.status, "out", `${spot}`); assert.ok(inside([x0, x1, z0, z1], p));
  }
});
