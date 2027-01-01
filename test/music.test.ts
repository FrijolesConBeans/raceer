import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { test } from "node:test";
// The page is not there in a test, and settings.ts builds its card when it loads
const nothing: any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => "" : k === "matches" ? false : nothing), set: () => true, apply: () => nothing, construct: () => nothing });
Object.assign(globalThis, { document: nothing, matchMedia: () => ({ matches: false }), addEventListener: () => {}, localStorage: { getItem: () => null, setItem() {} } });
const { moodOf, TRACKS } = await import("../client/src/music.ts");
const at = { x: 0, y: 1, z: 0 }, pawn = (kind: string, x: number, hp = 10) => ({ kind, x, y: 0, z: 0, hp }), state = (pawns: any[] = [], more = {}): any => ({ mode: "zombies", phase: "play", stage: "fight", pawns: new Map(pawns.map((p, i) => [String(i), p])), players: new Map(), ...more });

test("every track is there and small enough for a phone", () => { for (const n of Object.values(TRACKS).flat()) { const f = `client/public/audio/music/${n}.mp3`; assert.ok(existsSync(f), n); assert.ok(statSync(f).size < 1e6, n); } });
test("music is for Zombies and Heist, and follows what is near you", () => {
  assert.equal(moodOf(null, at, "calm", 0.1), ""); assert.equal(moodOf(state([], { mode: "duel" }), at, "", 0.1), ""); assert.equal(moodOf(state([], { phase: "lobby" }), at, "", 0.1), ""); assert.equal(moodOf(state([], { phase: "results" }), at, "fight", 0.1), "end");
  assert.equal(moodOf(state(), at, "", 0.1), "calm"); assert.equal(moodOf(state([pawn("runner", 30)]), at, "calm", 0.1), "calm"); assert.equal(moodOf(state([pawn("runner", 5, 0)]), at, "calm", 0.1), "calm", "a dead one"); assert.equal(moodOf(state([pawn("stalker", 5)]), at, "calm", 0.1), "calm", "a stalker is not given away");
  assert.equal(moodOf(state([pawn("runner", 10)]), at, "calm", 0.1), "fight"); assert.equal(moodOf(state([pawn("runner", 17)]), at, "fight", 0.1), "fight"); assert.equal(moodOf(state(), at, "fight", 5), "fight", "not straight away"); assert.equal(moodOf(state(), at, "fight", 5), "calm");
  assert.equal(moodOf(state([], { players: new Map([["computer", { monster: true, status: "up", x: 25, y: 0, z: 0 }]]) }), at, "calm", 0.1), "fight"); moodOf(null, at, "", 0);
});
test("in Heist the music never gives the monster away: it only turns once he is seen", () => {
  const near = state([], { mode: "heist", players: new Map([["him", { monster: true, status: "up", x: 6, y: 0, z: 0 }]]) });
  assert.equal(moodOf(near, at, "", 0.1), "calm", "behind you, unseen"); assert.equal(moodOf(near, at, "calm", 0.1, () => true), "fight"); assert.equal(moodOf(near, at, "fight", 5), "fight", "not straight away"); assert.equal(moodOf(near, at, "fight", 5), "calm"); moodOf(null, at, "", 0);
});
