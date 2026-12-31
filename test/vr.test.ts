import test from "node:test";
import assert from "node:assert/strict";
import { Euler, Quaternion, Vector3 } from "three";
import { alongHands, boreFrom, facingOf, flicker, Hold, leaning, lift, pitchOf, raised, repeater, SIGHTS, stooped, yawOf } from "../client/src/grip.ts";
import { nudge, STOCK, stockWords, type Stock } from "../client/src/stock.ts";
import { cleanInput, FIRE, AIM } from "../shared/sim.ts";
import { eyeOf, gunLine } from "../shared/match.ts";
import { world } from "../shared/maps/index.ts";
import { DT, GUN } from "../shared/tuning.ts";
import { rig } from "./rig.ts";

const none: Stock = { stockUp: 0, stockSide: 0, stockOut: 0, stockTilt: 0, stockAngle: 0, stockRoll: 0 }, RAD = Math.PI / 180;
const turned = (pitch: number, yaw: number, roll = 0) => new Quaternion().setFromEuler(new Euler(pitch * RAD, yaw * RAD, roll * RAD, "YXZ"));
const barrel = (h: Hold) => new Vector3(0, 0, -1).applyQuaternion(h.turn);
const rear = () => new Vector3(0.1, 1.3, 0), dt = 1 / 72;
const settle = (h: Hold, front: Vector3 | null, turn = turned(0, 0), s = none, long = true) => { for (let i = 0; i < 90; i++) h.update(rear(), turn, front, long, SIGHTS, s, dt); };

test("two hands: the barrel runs from the rear hand to the front one, whatever way the rear hand points", () => {
  const h = new Hold(), front = rear().add(new Vector3(-0.05, 0.08, -0.4)); settle(h, front, turned(-25, 12));
  assert.ok(barrel(h).angleTo(front.clone().sub(rear())) < 0.001);
});
test("two hands: the rear hand sets the roll, and pointing straight up doesn't break it", () => {
  const q = new Quaternion(); alongHands(rear(), turned(0, 0, 20), rear().add(new Vector3(0, 0, -0.4)), q);
  assert.ok(Math.abs(new Vector3(0, 1, 0).applyQuaternion(q).angleTo(new Vector3(-Math.sin(20 * RAD), Math.cos(20 * RAD), 0))) < 1e-6);
  assert.ok(alongHands(rear(), turned(0, 0), rear().add(new Vector3(0, 0.4, 0)), q)); assert.ok(q.toArray().every(Number.isFinite)); assert.ok(new Vector3(0, 0, -1).applyQuaternion(q).y > 0.999);
  assert.equal(alongHands(rear(), turned(0, 0), rear(), q), false);
});
test("the front hand joining or leaving never makes the gun jump", () => {
  const h = new Hold(), front = rear().add(new Vector3(0, 0.12, -0.4)); settle(h, null); let last = barrel(h), most = 0;
  for (let i = 0; i < 160; i++) { h.update(rear(), turned(0, 0), i < 80 ? front : null, true, SIGHTS, none, dt); const now = barrel(h); most = Math.max(most, now.angleTo(last)); last = now; }
  assert.ok(most < 2.6 * RAD, `${most / RAD} degrees in one frame`); assert.ok(last.angleTo(new Vector3(0, 0, -1)) < 0.001);
});
test("shaking hands are calmed and a real swing isn't left behind", () => {
  const h = new Hold(), at = (yaw: number) => rear().add(new Vector3(-Math.sin(yaw) * 0.4, 0, -Math.cos(yaw) * 0.4)); settle(h, at(0)); let wild = 0;
  for (let i = 0; i < 200; i++) { h.update(rear(), turned(0, 0), at((i % 2 ? 1 : -1) * 0.2 * RAD), true, SIGHTS, none, dt); if (i > 20) wild = Math.max(wild, barrel(h).angleTo(new Vector3(0, 0, -1))); } assert.ok(wild < 0.08 * RAD, `${wild / RAD}`);
  let yaw = 0; for (let i = 0; i < 40; i++) { yaw += (120 * RAD) / 72; h.update(rear(), turned(0, 0), at(yaw), true, SIGHTS, none, dt); } // 120 degrees a second
  assert.ok(Math.abs(yawOf(barrel(h)) - yaw) < 3 * RAD, `${Math.abs(yawOf(barrel(h)) - yaw) / RAD} degrees behind`);
});
test("a second hand on a pistol doesn't aim it", () => { const h = new Hold(); settle(h, rear().add(new Vector3(0.1, -0.05, -0.02)), turned(5, 0), none, false); assert.ok(Math.abs(pitchOf(barrel(h)) - 5 * RAD) < 0.001); assert.equal(h.at.distanceTo(rear()), 0); });
test("gunstock numbers move and turn the gun the way their words say", () => {
  const front = rear().add(new Vector3(0, 0, -0.4)), at = (s: Partial<Stock>) => { const h = new Hold(); settle(h, front, turned(0, 0), { ...none, ...s }); return h; };
  const moved = at({ stockUp: 2, stockSide: -1.5, stockOut: 4 }).at.sub(rear()); assert.ok(moved.distanceTo(new Vector3(-0.015, 0.02, -0.04)) < 1e-6);
  assert.ok(Math.abs(pitchOf(barrel(at({ stockTilt: 3.5 }))) - 3.5 * RAD) < 1e-4); assert.ok(Math.abs(yawOf(barrel(at({ stockAngle: 2 }))) + 2 * RAD) < 1e-4); // right is a smaller yaw
  const top = new Vector3(0, 1, 0).applyQuaternion(at({ stockRoll: 10 }).turn); assert.ok(top.x > 0.17);
  assert.equal(stockWords("stockTilt", 3.5), "3.5° muzzle up"); assert.equal(stockWords("stockSide", -1.5), "1.5 cm left"); assert.equal(stockWords("stockUp", 0), "0 cm");
  assert.equal(nudge("stockUp", 0.5, 1), 1); assert.equal(nudge("stockUp", 20, 1), 20); assert.equal(nudge("stockUp", NaN, -1), -0.5); assert.equal(STOCK.length, 6);
});
test("every long gun's sights end up in the same place", () => { const y = [8.4, 16.8].map((sight) => { const h = new Hold(); for (let i = 0; i < 9; i++) h.update(rear(), turned(0, 0), null, true, sight, none, dt); return h.at.y + sight / 100; }); assert.ok(Math.abs(y[0] - y[1]) < 1e-9); });
test("a far-off gun slides back along its own barrel, so the bullet's line stays put", () => {
  const eye = new Vector3(0, 1.65, 0), bore = new Vector3(0.2, 1.4, -1.1), dir = new Vector3(0.1, 0.05, -1).normalize(), out = boreFrom(eye, bore, dir, 0.89, new Vector3());
  assert.ok(Math.abs(out.length() - 0.89) < 1e-6); assert.ok(out.clone().add(eye).sub(bore).cross(dir).length() < 1e-9); assert.deepEqual(boreFrom(eye, new Vector3(0.1, 1.5, -0.3), dir, 0.89, new Vector3()).toArray().map((n) => +n.toFixed(6)), [0.1, -0.15, -0.3]);
});
test("facing holds while looking straight up or down", () => { for (const pitch of [-89, -75, -40, 0, 40, 75, 89]) assert.ok(Math.abs(facingOf(turned(pitch, 30)) - 30 * RAD) < 1e-6, String(pitch)); });
test("raised to the eye", () => { const eye = new Vector3(0, 1.6, 0), f = new Vector3(0, 0, -1); assert.ok(raised(eye, f, new Vector3(0.03, 1.57, -0.3), f)); assert.ok(!raised(eye, f, new Vector3(0.15, 1.3, -0.3), f)); assert.ok(!raised(eye, f, new Vector3(0, 1.6, -0.3), new Vector3(1, 0, -1).normalize())); });
test("sticks: one snap a flick, a step then a run when held", () => {
  const f = flicker(); assert.deepEqual([0.2, 0.8, 1, 0.6, 0.3, -0.9].map(f), [0, 1, 0, 0, 0, -1]);
  const r = repeater(0.4, 8, 30); assert.equal(r(1, dt), 1); let n = 0; for (let i = 0; i < 28; i++) n += r(1, dt); assert.equal(n, 0); for (let i = 0; i < 72; i++) n += r(1, dt); assert.ok(n > 6 && n < 25, String(n)); assert.equal(r(0, dt), 0); assert.equal(r(-1, dt), -1);
  assert.deepEqual(leaning(0.9, -0.5), [1, 0]); assert.deepEqual(leaning(0.3, -0.8), [0, -1]); assert.deepEqual(leaning(0.3, 0.3), [0, 0]);
});
test("height: tall or short, the eyes are where the game expects, and a real crouch counts", () => {
  assert.ok(Math.abs(1.8 + lift(1.8, 1.8, 1.65, 1.72) - 1.65) < 1e-9); assert.ok(Math.abs(1.2 + lift(1.2, 1.2, 1.65, 1.72) - 1.65) < 1e-9); assert.ok(1.8 + lift(1.8, 1.8, 1.65, 0.92) <= 0.92 + 1e-9);
  assert.equal(stooped(false, 1.5, 1.7), false); assert.equal(stooped(false, 1.2, 1.7), true); assert.equal(stooped(true, 1.4, 1.7), true); assert.equal(stooped(true, 1.5, 1.7), false);
});

const base = { seq: 1, mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, at: 0 };
test("the aim is checked, and flat players' input is exactly what it was", () => {
  assert.deepEqual(cleanInput(base), base); assert.ok(!("aim" in cleanInput({ ...base, aim: "x" })!));
  for (const aim of [[0, 0, 0, 0], [0, 0, NaN, 0, 0], [0, Infinity, 0, 0, 0], [0, 0, 0, 0, "1"], [0, 0, 1.7e308, 1.7e308, 0], null, {}]) assert.ok(!cleanInput({ ...base, aim })!.aim, JSON.stringify(aim));
  const far = cleanInput({ ...base, aim: [7, 9, 3, 0, -4] })!.aim!; assert.ok(Math.abs(Math.hypot(far[2], far[3], far[4]) - GUN.reach) < 1e-9); assert.equal(far[1], 1.5); assert.ok(far[0] < Math.PI * 2);
});
test("a hand through a wall shoots from this side of it", () => {
  const w = world("test"), eye = { x: 0, y: 1.65, z: 0 }, wall = [{ x0: -5, x1: 5, y0: 0, y1: 3, z0: -0.5, z1: -0.4 }], at = (z: number) => gunLine(w, eye, { ...base, aim: [0, 0, 0, 0, z] }, wall).a.z;
  assert.ok(at(-0.8) > -0.4 && at(-0.8) < -0.3); assert.ok(at(-0.42) > -0.4); assert.ok(Math.abs(at(-0.2) + 0.2) < 1e-9); assert.deepEqual(gunLine(w, eye, { ...base, yaw: 1, pitch: 0.2 }, wall), { a: eye, yaw: 1, pitch: 0.2 });
});
test("a gun held right up against a wall still can't shoot through it", () => {
  const r = rig(2, true), [id, p] = [...r.g.state.players].find(([, q]) => !q.monster)!, w = r.g.world, eye = eyeOf(p); let a = 0; while (w.firstHit(eye, { x: eye.x - Math.sin(a) * 40, y: eye.y, z: eye.z - Math.cos(a) * 40 }) === 1) a += 0.1;
  a = Math.round(a / (Math.PI / 2)) * (Math.PI / 2); const s = Math.sin(a), c = Math.cos(a), far = w.firstHit(eye, { x: eye.x - s * 100, y: eye.y, z: eye.z - c * 100 }) * 100; assert.ok(far < 100); Object.assign(p, { x: p.x - s * (far - 0.4), z: p.z - c * (far - 0.4), primary: "rifle", hands: "primary" }); p.mags[0] = 20; const from = eyeOf(p);
  for (const gap of [0.01, 0.03, 0.06, 0.12]) { r.log.length = 0; const aim = [a, 0, -s * (0.4 - gap), 0, -c * (0.4 - gap)] as [number, number, number, number, number]; r.run(1, () => r.send(id, { yaw: a, aim })); r.tap(id, FIRE | AIM, { yaw: a, aim }); const shot = r.log.find((e) => e.e === "shot") as any; assert.ok(Math.hypot(shot.to[0][0] - from.x, shot.to[0][2] - from.z) < 0.5, `${gap}: ${shot.to[0]}`); }
});
test("in a round: a VR shot leaves along the barrel, not the view, and the empty trigger never reloads", () => {
  const r = rig(2, true), id = [...r.g.state.players].find(([, p]) => !p.monster)![0], p = r.g.state.players.get(id)!; Object.assign(p, { primary: "rifle", hands: "primary", crouch: false }); p.mags[0] = 1; p.ammo[4] = 20; r.run(1, () => r.send(id, {}));
  const aim = [1.2, 0.15, 0.2, -0.3, -0.35] as [number, number, number, number, number], eye = eyeOf(p); r.log.length = 0; r.tap(id, FIRE | AIM, { yaw: 0, aim });
  const shot = r.log.find((e) => e.e === "shot") as any, a = { x: eye.x + 0.2, y: eye.y - 0.3, z: eye.z - 0.35 }, d = [shot.to[0][0] - a.x, shot.to[0][1] - a.y, shot.to[0][2] - a.z], n = Math.hypot(...d);
  const want = [-Math.sin(1.2) * Math.cos(0.15), Math.sin(0.15), -Math.cos(1.2) * Math.cos(0.15)], off = Math.acos(d.reduce((s, v, i) => s + (v / n) * want[i], 0)); assert.ok(off < 0.009, `${off}`); assert.equal(p.yaw, 0);
  r.run(0.3, () => r.send(id, { aim })); r.log.length = 0; r.tap(id, FIRE, { aim }); assert.equal(p.reloading, 0); assert.ok(r.log.some((e) => e.e === "dry")); r.run(DT); r.tap(id, FIRE); r.run(0.1); assert.ok(p.reloading > 0, "flat players still reload on an empty trigger");
});
