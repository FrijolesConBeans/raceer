import test from "node:test";
import assert from "node:assert/strict";
import { newBody, step, FLY, SPRINT, CROUCH, wallsBetween, cleanInput, type Body } from "../shared/sim.ts";
import { fits, toSolid, type Env } from "../shared/sim.ts";
import { exitAreas, gates, inside, lamps, links, lootSpots, monsterSpawn, nav, rooms, spawns, terminalSpots, vaultSpots } from "../shared/map.ts";
import { DT, HUMAN, MONSTER, TICK } from "../shared/tuning.ts";

let seq = 0;
const go = (b: Body, seconds: number, mz = 1, buttons = 0, yaw = b.yaw, mx = 0) => {
  for (let i = 0; i < Math.round(seconds * TICK); i++) step(b, { seq: ++seq, mx, mz, yaw, pitch: 0, buttons });
  return b;
};
/** Walks toward a point, turning to face it. */
const to = (b: Body, x: number, z: number, buttons = 0, limit = 12, env: Env = {}) => {
  for (let t = 0; t < limit * TICK; t++) {
    if (Math.hypot(x - b.x, z - b.z) < 0.15) return true;
    step(b, { seq: ++seq, mx: 0, mz: 1, yaw: Math.atan2(b.x - x, b.z - z), pitch: 0, buttons }, env);
  }
  return false;
};
const near = (a: number, b: number, e: number, m?: string) => assert.ok(Math.abs(a - b) <= e, `${m ?? ""} got ${a}, wanted ${b}`);
const W = -Math.PI / 2; // facing +x

test("walk, sprint and crouch speeds match the tuning file", () => {
  for (const [buttons, speed] of [[0, HUMAN.walk], [SPRINT, HUMAN.sprint], [CROUCH, HUMAN.crouchWalk]]) {
    const b = newBody([-14, 0, 5]); go(b, 0.5, 1, buttons, W);
    const x = b.x; go(b, 1, 1, buttons, W);
    near(b.x - x, speed, 0.05);
  }
});
test("diagonal walking is not faster", () => {
  const i = cleanInput({ seq: 1, mx: 1, mz: 1, yaw: 0, pitch: 0, buttons: 0 })!;
  near(Math.hypot(i.mx, i.mz), 1, 1e-9);
});
test("full sprint lasts 8 s, then locks until rested", () => {
  const b = newBody([-14, 0, 5]); let t = 0;
  do { go(b, DT, 1, SPRINT, W); t += DT; } while (b.sprint && t < 20);
  near(t, HUMAN.sprintSeconds, 0.05);
  assert.ok(b.tired);
  go(b, 1, 1, SPRINT, W); assert.equal(b.sprint, false);
  go(b, 3, 1, SPRINT, W); assert.equal(b.tired, false);
});
test("half sprint uses half the bar; interrupted recovery keeps what came back", () => {
  const b = newBody([-14, 0, 5]);
  go(b, 4, 1, SPRINT, W); near(b.stamina, 4, 0.05);
  go(b, HUMAN.recoverDelay + 2, 0); near(b.stamina, 4 + 2 * 0.8, 0.05);
  go(b, 1, 1, SPRINT, W + Math.PI); near(b.stamina, 4.6, 0.05);
  go(b, 12, 0); assert.equal(b.stamina, HUMAN.sprintSeconds);
});
test("crawl space: blocked standing, passable crouched, can't stand up inside", () => {
  const a = newBody([9.7, 0, -4]); assert.equal(to(a, 9.7, -10, 0, 5), false);
  const b = newBody([9.7, 0, -4]); assert.equal(to(b, 9.7, -7.4, CROUCH), true);
  go(b, 0.2, 0, 0); assert.equal(b.crouch, true);
  assert.equal(to(b, 9.7, -10, 0), true); go(b, 0.1, 0); assert.equal(b.crouch, false);
});
test("whole loop: hall, corner, up the stairs, gallery, down, crawl back", () => {
  const b = newBody([-2, 0, 6]);
  for (const [x, z, buttons, y] of [[-4, -4, 0, 0], [-4, -8.3, 0, 0], [-12, -8.5, 0, 0], [-12, -15, 0, 0], [-9.5, -18, 0, 0], [0, -18, 0, 3],
    [4.2, -18, 0, 3], [4.2, -9, 0, 0], [9.7, -9.4, 0, 0], [9.7, -4, CROUCH, 0]] as const) {
    assert.ok(to(b, x, z, buttons), `stuck at ${b.x.toFixed(1)},${b.y.toFixed(1)},${b.z.toFixed(1)} heading for ${x},${z}`);
    near(b.y, y, 0.12, `height at ${x},${z}`);
  }
});
test("nobody leaves the building in 10 minutes of random sprinting", () => {
  const b = newBody([-2, 0, 6]); let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1200; i++) {
    go(b, 0.5, rnd() * 2 - 0.6, rnd() < 0.5 ? SPRINT : rnd() < 0.4 ? CROUCH : 0, rnd() * 6.28, rnd() * 2 - 1);
    assert.ok(b.y > -0.1 && b.y < 5 && (rooms.some((r) => inside(r.area, b)) || exitAreas.some(([p, q, u, v]) => b.x > p - 1.5 && b.x < q + 1.5 && b.z > u - 1.5 && b.z < v + 1.5)), `escaped to ${b.x},${b.y},${b.z}`);
  }
});
test("bad network input is thrown away", () => {
  for (const v of [null, 5, {}, { seq: 1, mx: NaN, mz: 0, yaw: 0, pitch: 0, buttons: 0 }, { seq: 1.5, mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0 }]) assert.equal(cleanInput(v), null);
});
test("flat ground never hitches", () => {
  const b = newBody([-14, 0, 5]); go(b, 0.3, 1, SPRINT, W);
  for (let i = 0; i < 150; i++) { const x = b.x; go(b, DT, 1, SPRINT, W); near((b.x - x) * TICK, HUMAN.sprint, 1e-6); }
});
test("flying passes through walls, but only where allowed", () => {
  const f = newBody([0, 0, 5]), n = newBody([0, 0, 5]);
  for (let i = 0; i < 120; i++) { const inp = { seq: 1, mx: 0, mz: 1, yaw: Math.PI, pitch: 0.2, buttons: FLY }; step(f, inp, { fly: true }); step(n, inp); }
  assert.ok(f.z > 9 && f.y > 1); assert.ok(n.z < 8 && n.y === 0);
});
test("walls between a sound and an ear are counted", () => {
  const at = (x: number, y: number, z: number) => ({ x, y, z });
  assert.equal(wallsBetween(at(-4, 1, 0), at(2, 1, 0)), 0); // across the open hall
  assert.equal(wallsBetween(at(-4, 1, -4), at(-4, 1, -8)), 0); // straight through the doorway
  assert.equal(wallsBetween(at(0, 1, -4), at(0, 1, -8)), 1); // through the wall beside it
  assert.ok(wallsBetween(at(0, 1, -4), at(0, 1, -14)) >= 2); // and the next one behind
});
test("the monster can walk every link both ways, and no link needs a closed door except the vault", () => {
  const shut = [gates.dock, gates.office].map(toSolid);
  for (const [a, b] of links) for (const [p, q] of [[a, b], [b, a]]) {
    const m = newBody(nav[p]);
    assert.ok(to(m, nav[q][0], nav[q][2], 0, 6, { monster: true, shut }), `stuck going ${p} to ${q} at ${m.x.toFixed(1)},${m.y.toFixed(1)},${m.z.toFixed(1)}`);
    near(m.y, nav[q][1], 0.15, `height ${p} to ${q}`);
  }
});
test("every room is reachable, and every computer, item and spawn can be stood at", () => {
  const seen = new Set(["hC"]); for (let n = 0; n < 60; n++) for (const [a, b] of links) { if (seen.has(a)) seen.add(b); if (seen.has(b)) seen.add(a); }
  assert.equal(seen.size, Object.keys(nav).length);
  for (const r of rooms) assert.ok(Object.values(nav).some((p) => inside(r.area, { x: p[0], z: p[2] })), r.name);
  const okAt = (x: number, y: number, z: number, what: string) => assert.ok(fits(newBody([x, y, z])), what);
  terminalSpots.forEach((t, i) => okAt(t.at[0] + Math.sin(t.yaw) * 0.9, 0, t.at[2] + Math.cos(t.yaw) * 0.9, `computer ${i}`));
  for (const s of [...spawns, monsterSpawn]) okAt(...s, `spawn ${s}`);
  for (const s of [...lootSpots, ...vaultSpots]) {
    const base = s[1] === 3 ? 3 : 0;
    assert.ok([0, 1, 2, 3, 4, 5, 6, 7].some((k) => fits(newBody([s[0] + Math.sin(k * 0.785) * 1.5, base, s[2] + Math.cos(k * 0.785) * 1.5]))), `item ${s}`);
  }
  assert.ok(lamps.length > 0);
});
test("the monster can't use the crawl space, swings wide at speed, and its lunge carries it forward", () => {
  assert.equal(to(newBody([9.7, 0, -4]), 9.7, -10, CROUCH, 5, { monster: true }), false);
  const turn = (env: Env) => { const b = newBody([-14, 0, -4.8]); go2(b, 1.2, W, SPRINT, env); const x = b.x; go2(b, 0.5, Math.PI, SPRINT, env); return b.x - x; };
  assert.ok(turn({ monster: true }) > turn({}) * 2);
  const b = newBody([-14, 0, 5]); step(b, { seq: 1, mx: 0, mz: 0, yaw: W, pitch: 0, buttons: 128 }, { monster: true }); go2(b, 0.6, W, 0, { monster: true });
  near(b.x + 14, MONSTER.lungeSpeed * MONSTER.lungeSeconds + 0.9, 0.5);
});
function go2(b: Body, seconds: number, yaw: number, buttons: number, env: Env) { for (let i = 0; i < seconds * TICK; i++) step(b, { seq: ++seq, mx: 0, mz: 1, yaw, pitch: 0, buttons }, env); }
