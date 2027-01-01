import assert from "node:assert/strict";
import { test } from "node:test";
import { HAUNT, makeHaunt, type Beat, type View } from "../client/src/haunt.ts";
import { world } from "../shared/maps/index.ts";


const w = world("bunker"), seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647), DT = 1 / 30;
/** A person standing at a spawn. */
const rig = (seed: number, still = true) => { const s = w.def.spawns[seed % w.def.spawns.length], v: View = { w, shut: [], eye: { x: s[0], y: s[1] + 1.55, z: s[2] }, yaw: seed, still, ok: true }, h = makeHaunt(seeded(seed + 1)), beats: Beat[] = []; return { v, h, beats, run: (sec: number, until?: Beat) => { for (let t = 0; t < sec; t += DT) { const b = h.update(DT, v); if (b) beats.push(b); if (b && b === until) return true; } return false; } }; };
const turn = (v: View, at: { x: number; z: number }) => { v.yaw = Math.atan2(v.eye.x - at.x, v.eye.z - at.z); };

test("he turns up behind you, in plain sight of your back, and is gone once you look", () => {
  const ways = new Set<string>();
  for (let n = 1; n < 30; n++) {
    const r = rig(n); if (!r.run(400, "there")) continue; const { at } = r.h, x = at.x - r.v.eye.x, z = at.z - r.v.eye.z; ways.add(r.h.how);
    assert.ok((-Math.sin(r.v.yaw) * x - Math.cos(r.v.yaw) * z) / Math.hypot(x, z) < -0.4, "behind"); assert.equal(w.firstHit(r.v.eye, { ...at, y: at.y + 1.6 }), 1); assert.ok(Math.hypot(x, z) > 1 && Math.hypot(x, z) < HAUNT.far[1]); r.run(1); assert.ok(r.h.on);
    turn(r.v, at); assert.ok(r.run(3, "gone"), r.h.how); assert.equal(r.h.on, false); assert.equal(r.h.light, 1); assert.equal(r.h.count, 1);
  }
  assert.deepEqual([...ways].sort(), ["corner", "face", "flicker"]);
});
test("never more than twice a round, and not before a while", () => {
  const r = rig(3); assert.equal(r.run(HAUNT.first[0] - 1, "there"), false); for (let n = 0; n < 4; n++) if (r.run(900, "there")) { turn(r.v, r.h.at); r.run(3, "gone"); } assert.equal(r.h.count, 2); assert.equal(r.run(900, "there"), false); r.h.reset(); assert.ok(r.run(400, "there"), "a new round starts over");
});
test("he goes without a word if you never look, walk away, or something real comes", () => {
  const a = rig(3); a.run(400, "there"); a.run(HAUNT.stay + 1); assert.ok(!a.beats.includes("seen")); assert.equal(a.h.count, 0);
  const b = rig(4); b.run(400, "there"); b.v.ok = false; b.run(0.1); assert.equal(b.h.on, false); assert.equal(b.h.count, 0); assert.equal(b.run(300, "there"), false, "and stays away while it is near");
});
