import assert from "node:assert/strict";
import { test } from "node:test";
import { fit, has, measure } from "../client/src/letters.ts";

test("every letter a room code, player name or menu label can use has been drawn", () => {
  for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 -:.,'") assert.ok(has(c), `missing ${c}`);
});
test("a label is broken into lines that fit its tag, keeping every word", () => {
  const f = fit("Fly through walls: off", 116, 130, 21);
  assert.equal(f.lines.join(" "), "Fly through walls: off");
  for (const l of f.lines) assert.ok(measure(l, f.size) <= 116);
});
