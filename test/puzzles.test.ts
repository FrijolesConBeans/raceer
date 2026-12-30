import test from "node:test";
import assert from "node:assert/strict";
import { checkPuzzle, makePuzzle, meters } from "../shared/puzzles.ts";
import { answer } from "./rig.ts";

test("all six kinds, always solvable, never solved at the start, same seed same puzzle", () => {
  const count: Record<string, number> = {};
  for (let s = 0; s < 1500; s++) {
    const p = makePuzzle(s); count[p.kind] = (count[p.kind] ?? 0) + 1;
    assert.equal(checkPuzzle(s, answer(s)), true, `${p.kind} ${s}`);
    if (p.kind === "signal") { assert.ok(p.target.every((v, i) => v >= 0 && v < 12 && v !== p.start[i])); assert.equal(checkPuzzle(s, p.start), false); }
    if (p.kind === "memory") assert.ok(p.sequence.length >= 5 && p.sequence.length <= 7 && p.sequence.every((v, i) => v >= 0 && v < 16 && v !== p.sequence[i - 1]));
    if (p.kind === "code") { assert.equal(p.columns.length, 4); assert.ok(p.columns.every((c, i) => new Set(c).size === 8 && c[0] !== p.target[i])); assert.equal(checkPuzzle(s, [0, 0, 0, 0]), false); }
    if (p.kind === "firewall") { assert.equal(p.gaps.length, 10); assert.ok(p.gaps.every((g, i) => g >= 0 && g <= 9 && (!i || Math.abs(g - p.gaps[i - 1]) <= 3))); assert.equal(checkPuzzle(s, p.gaps.map((g) => (g + 1) % 10)), false); }
    if (p.kind === "balance") { assert.equal(checkPuzzle(s, p.start), false); assert.ok(!meters(p.links, p.start).every((v, i) => v >= p.goal[i][0] && v <= p.goal[i][1])); }
  }
  assert.deepEqual(Object.keys(count).sort(), ["balance", "circuit", "code", "firewall", "memory", "signal"]);
  assert.deepEqual(makePuzzle(77), makePuzzle(77));
});
test("wrong shapes and out of range answers are refused", () => {
  for (let s = 0; s < 10; s++) for (const bad of [[], [1], Array(20).fill(99), Array(4).fill(-1), [0.5, 1, 2], [NaN, 0, 0, 0]]) assert.equal(checkPuzzle(s, bad), false);
});
