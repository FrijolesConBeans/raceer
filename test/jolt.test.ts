import assert from "node:assert/strict";
import { test } from "node:test";
import { Loose, dying, oddOne, rising, type Fallen } from "../client/src/jolt.ts";
import { PAWN, PAWNS } from "../shared/tuning.ts";
const none = (): Fallen => ({ tip: 0, limp: 0, crumple: 0, spasm: 0 });
test("a loose joint overshoots, settles, and never blows up on a slow machine", () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 20, 0.14]) for (const w of [5, 19, 60]) { const l = new Loose(1); let most = 0, x = 0; for (let t = 0; t < 4; t += dt) { x = l.to(0, 1, w, 0.3, dt); most = Math.max(most, x); assert.ok(Number.isFinite(x) && Math.abs(x) < 3, `${w} at ${dt}`); } assert.ok(Math.abs(x - 1) < 0.03, `${w} at ${dt}: ${x}`); if (dt < 0.1) assert.ok(most > 1.05); }
  const l = new Loose(1); assert.equal(l.to(0, 0.7, 30, 0.3, 1), 0.7, "one that was out of sight is just there");
});
test("the dead end up flat and still, and one that gets up ends up standing", () => {
  for (const slow of [1, 0.65, 0.45]) { const f = dying(none(), 9, slow, 3); assert.ok(Math.abs(f.tip - 1) < 0.02 && f.limp === 1 && f.spasm === 0 && Math.abs(f.crumple) < 1e-6); assert.equal(dying(none(), 0, slow, 3).tip, 0); }
  const a = rising(none(), 0), b = rising(none(), 1); assert.ok(a.tip > 0.99 && a.limp === 1); assert.ok(b.tip === 0 && b.limp === 0 && Math.abs(b.crumple) < 1e-6 && b.spasm === 0); assert.ok(PAWN.stand > 0.4);
});
test("each one is different, and a blow is over before the next", () => { const l = Array.from({ length: 40 }, oddOne); assert.ok(new Set(l.map((o) => o.lame)).size > 30); assert.ok(l.some((o) => o.way) && l.some((o) => !o.way)); for (const k of Object.values(PAWNS)) assert.ok(k.windup / 0.6 < k.every, "the swing lasts longer than the time between two"); });
