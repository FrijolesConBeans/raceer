import test from "node:test";
import assert from "node:assert/strict";
import { AMMO_KINDS, WEAPONS } from "../shared/items.ts";
import { RELOAD } from "../shared/sim.ts";
import { looseMag, makeReload, type ReloadIn, type ReloadOut } from "../client/src/vrreload.ts";
import { arm, rig as round } from "./rig.ts";

const FAR = { x: 0, y: 1.3, z: -0.7 }, MAG = { x: 0, y: 1.3, z: -0.3 }, OUT = { x: 0, y: 1.1, z: -0.3 }, WAIST = { x: 0.1, y: 0.9, z: 0 }, dt = 1 / 72;
/** A hand, a gun and a stand-in for the server that reloads the way match.ts does. */
function rig(gun = "smg", mag = 0, spare = 60) {
  const r = makeReload(), i: ReloadIn = { gun, magWorld: MAG, magDir: { x: 0, y: -1, z: 0 }, offHand: { ...FAR }, offTrigger: 0, belt: false, serverReloading: 0, mag, spare };
  const s = { r, i, left: 0, sends: 0, feels: 0, deaf: false, t: 0, out: null as unknown as ReloadOut,
    run(seconds = dt) {
      for (let n = Math.max(1, Math.round(seconds / dt)); n--;) {
        s.t += dt; s.out = r.step(i, dt); if (s.out.haptic) s.feels++;
        if (s.out.send) { s.sends++; if (!s.deaf && !s.left && i.mag < WEAPONS[i.gun].magazine && i.spare) s.left = WEAPONS[i.gun].reload; }
        if (s.left > 0) { s.left = Math.max(0, s.left - dt); if (!s.left) { const k = Math.min(WEAPONS[i.gun].magazine - i.mag, i.spare); i.mag += k; i.spare -= k; } }
        i.serverReloading = s.left ? Math.max(1, Math.round((1 - s.left / WEAPONS[i.gun].reload) * 100)) : 0;
      }
      return s.out;
    },
    /** Moves the hand, then squeezes or lets go. */
    hand(at: typeof FAR, trigger: number, seconds = 0.1) { i.offHand = { ...at }; i.belt = at === WAIST; s.run(); i.offTrigger = trigger; return s.run(seconds); },
    pull() { s.hand(MAG, 0); s.hand(MAG, 1); i.offHand = { ...OUT }; return s.run(0.1); },
    fresh() { i.offTrigger = 0; s.run(0.05); return s.hand(WAIST, 1); },
    push() { i.belt = false; i.offHand = { ...MAG }; return s.run(0.1); },
  };
  s.run(); return s;
}

test("the whole thing: grab, pull, drop, belt, push. Nothing is loaded before the server says so", () => {
  const s = rig("smg", 4); assert.equal(s.out.rounds, 4); assert.equal(s.out.fire, true);
  s.hand(MAG, 0); s.hand(MAG, 1); assert.equal(s.out.state, "grab"); assert.equal(s.sends, 0); assert.equal(s.out.magInGun, true);
  s.i.offHand = { ...OUT }; s.run(0.1); const start = s.t; assert.deepEqual([s.out.state, s.out.magInGun, s.out.magInHand, s.sends, s.out.rounds, s.out.fire], ["old", false, "old", 1, 0, false]);
  s.i.offTrigger = 0; s.run(0.1); assert.deepEqual([s.out.state, s.out.magInHand], ["empty", ""]);
  s.fresh(); assert.deepEqual([s.out.state, s.out.magInHand, s.out.magInGun], ["fresh", "fresh", false]);
  s.push(); assert.deepEqual([s.out.state, s.out.magInGun, s.out.fire, s.out.rounds], ["wait", true, false, 0]);
  while (!s.out.fire) s.run(); assert.ok(s.t - start >= WEAPONS.smg.reload - 0.15, `${s.t - start}`);
  assert.deepEqual([s.out.state, s.out.rounds, s.out.fire, s.i.spare, s.sends], ["in", 25, true, 39, 1]);
});
test("a slow player sees an empty gun until the magazine is in, even though the server finished long ago", () => {
  const s = rig("smg", 0, 10); s.pull(); s.run(6); assert.equal(s.i.mag, 10); assert.deepEqual([s.out.rounds, s.out.fire, s.out.magInGun], [0, false, false]);
  s.fresh(); assert.equal(s.out.state, "fresh", "the belt still gives one though the spare count is now 0"); s.push(); assert.deepEqual([s.out.state, s.out.rounds, s.out.fire, s.sends], ["in", 10, true, 1]);
});
test("full or no spares: it won't come out, and says why", () => {
  for (const [mag, spare, says] of [[25, 60, /full/], [3, 0, /No spare/]] as const) { const s = rig("smg", mag, spare); s.pull(); assert.equal(s.out.state, "in"); assert.equal(s.sends, 0); assert.match(s.out.hint, says); assert.equal(s.feels, 1); assert.equal(s.out.fire, true); s.run(2); assert.equal(s.out.hint, ""); }
});
test("a small tug and letting go leaves the magazine in", () => {
  const s = rig("rifle", 5); s.hand(MAG, 0); s.hand(MAG, 1); s.i.offHand = { ...MAG, y: 1.27 }; s.run(0.2); assert.equal(s.out.state, "grab"); s.i.offTrigger = 0; s.run(0.1); assert.equal(s.out.state, "in"); assert.equal(s.sends, 0);
});
test("squeezing just before the hand gets there counts, squeezing from across the gun doesn't", () => {
  const s = rig("rifle", 5); s.hand(FAR, 1, 0.15); s.i.offHand = { ...MAG }; s.run(0.05); assert.equal(s.out.state, "grab");
  const t = rig("rifle", 5); t.hand(FAR, 1, 0.6); t.i.offHand = { ...MAG }; t.run(0.3); assert.equal(t.out.state, "in");
});
test("dropping the fresh one, or taking it anywhere but the belt", () => {
  const s = rig(); s.pull(); s.i.offTrigger = 0; s.run(0.1); s.hand(FAR, 1); assert.equal(s.out.state, "empty"); s.fresh(); s.hand(FAR, 0); assert.equal(s.out.state, "empty"); s.push(); assert.equal(s.out.state, "empty", "an empty hand puts nothing in");
  s.fresh(); s.push(); s.run(3); assert.equal(s.out.rounds, 25);
});
test("the old magazine can't be pushed back in for free rounds", () => { const s = rig("smg", 7); s.pull(); s.push(); s.run(4); assert.equal(s.out.state, "old"); assert.equal(s.out.fire, false); });
test("a reload the server stopped or never heard is asked for again, and still takes its full time", () => {
  const s = rig("smg", 5); s.pull(); s.run(1); s.left = 0; s.i.serverReloading = 0; s.fresh(); s.push(); assert.equal(s.out.fire, false); const t0 = s.t; while (s.out.state === "wait" && s.t < t0 + 9) s.run(); assert.equal(s.out.rounds, 25); assert.equal(s.sends, 2); assert.ok(s.t - t0 > 1.5);
  const d = rig("smg", 5); d.deaf = true; d.pull(); d.run(3); assert.ok(d.sends >= 4 && d.sends <= 6, `${d.sends}`); d.deaf = false; d.run(0.7); d.fresh(); d.push(); d.run(3); assert.equal(d.out.rounds, 25);
});
test("spares thrown away halfway: the gun closes again on what it had", () => { const s = rig("smg", 5); s.deaf = true; s.pull(); s.i.spare = 0; s.run(1); assert.deepEqual([s.out.state, s.out.rounds, s.out.fire], ["in", 5, true]); });
test("swapping guns starts over, a loosened grip only waits, and reset clears it", () => {
  const s = rig("smg", 5); s.pull(); s.left = 0; s.i.gun = "pistol"; s.i.mag = 12; s.i.serverReloading = 0; s.run(); assert.deepEqual([s.out.state, s.out.rounds, s.out.fire, s.out.magInHand], ["in", 12, true, ""]);
  const g = rig("smg", 5); g.pull(); g.fresh(); const { mag } = g.i; g.left = 0; g.i.gun = ""; g.i.mag = 0; g.run(0.5); assert.equal(g.out.state, "fresh"); assert.equal(g.out.fire, false); g.push(); assert.equal(g.out.state, "fresh", "no gun to push it into"); g.i.gun = "smg"; g.i.mag = mag; g.run(0.1); assert.equal(g.out.state, "wait"); assert.equal(g.out.fire, false); g.run(4); assert.equal(g.out.rounds, 25);
  const d = rig("smg", 5); d.pull(); d.r.reset(); d.i.offTrigger = 0; d.run(); assert.equal(d.out.state, "in");
});
test("a shot still on its way back from the server doesn't confuse it", () => { const s = rig("smg", 5, 1); s.pull(); s.i.mag = 4; s.fresh(); s.push(); s.run(4); assert.deepEqual([s.out.state, s.out.rounds], ["in", 5]); });
test("every gun, against the real rules: never quicker than the button, always ends full", () => {
  for (const [kind, w] of Object.entries(WEAPONS)) {
    const g = round(2), [id, p] = g.humans()[0], k = w.slot === "primary" ? 0 : 1; g.put(p, 0, 0); arm(p, kind, 80); p.mags[k] = 1;
    const s = rig(kind, 1, 80); let start = 0, tick = 0;
    // The same hand, but every step is a tick of a real round
    s.run = (seconds = 0) => { for (let n = Math.max(1, Math.round(seconds * 60)); n--; tick++) { Object.assign(s.i, { mag: p.mags[k], serverReloading: p.reloading, spare: p.ammo[AMMO_KINDS.indexOf(w.ammo)] }); s.out = s.r.step(s.i, 1 / 60); if (s.out.send) start ||= tick; g.send(id, { buttons: s.out.send ? RELOAD : 0 }); g.run(1 / 60); } return s.out; };
    s.pull(); s.fresh(); s.push(); while (s.out.state !== "in" && tick < 900) s.run();
    assert.equal(s.out.rounds, w.magazine, kind); assert.ok((tick - start) / 60 >= w.reload - 0.04, `${kind} ${(tick - start) / 60}`); assert.equal(g.count("reload"), 1, kind);
  }
});
test("every gun has something to hold, about the right size", () => { for (const kind of Object.keys(WEAPONS)) { const g = looseMag(kind); assert.ok(g.children.length > 1, kind); assert.ok(g.children.every((o) => Math.abs(o.position.y) < 0.2)); } });

test("the light points at the empty gun, then the belt, then the gun again, and goes out", () => {
  const s = rig("rifle", 0, 60); assert.equal(s.run().light, "gun"); s.pull(); assert.equal(s.out.light, "belt"); s.fresh(); assert.equal(s.out.state, "fresh"); assert.equal(s.out.light, "gun");
  s.hand(MAG, 1); s.run(WEAPONS.rifle.reload + 1); assert.equal(s.out.state, "in"); assert.equal(s.out.light, "");
  assert.equal(rig("rifle", 5, 60).run().light, "", "still loaded"); assert.equal(rig("rifle", 0, 0).run().light, "", "nothing left to grab");
});
