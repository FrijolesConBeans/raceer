import test, { after } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@colyseus/sdk";
import { start } from "../server/index.ts";
import { envFor } from "../shared/match.ts";
import { step, newBody, copyBody, SPRINT, type Input } from "../shared/sim.ts";
import { HUMAN } from "../shared/tuning.ts";

const PORT = 2999;
const server = await start(PORT);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const client = () => new Client(`ws://localhost:${PORT}`);
after(async () => { await server.gracefullyShutdown(false); setTimeout(() => process.exit(), 200).unref(); });

const fwd = (seq: number, buttons = 0): Input => ({ seq, mx: 0, mz: 1, yaw: -Math.PI / 2, pitch: 0, buttons });

test("two players meet by code, see each other move, and prediction matches the server exactly", async () => {
  const a: any = await client().create("below", { name: "Gus" });
  assert.match(a.roomId, /^[A-Z]{4}$/);
  const b: any = await client().joinById(a.roomId, { name: "<b>Bro</b>" });
  await wait(200);
  assert.equal(a.state.players.size, 2); assert.equal(b.state.players.size, 2);
  assert.equal(b.state.players.get(b.sessionId).name, "bBrob");

  const mine = newBody([0, 0, 0]); copyBody(mine, a.state.players.get(a.sessionId));
  const startX = mine.x; let seq = 0;
  for (let n = 0; n < 30; n++) {
    const list = [fwd(++seq), fwd(++seq)];
    for (const i of list) step(mine, i, envFor(a.state, { monster: false }));
    a.send("i", list); await wait(33);
  }
  await wait(300);
  const seen = b.state.players.get(a.sessionId);
  assert.equal(seen.seq, 60); assert.ok(seen.x - startX > 3);
  assert.equal(seen.x, mine.x); assert.equal(seen.z, mine.z); assert.equal(seen.y, mine.y);
  await a.leave(); await wait(200); assert.equal(b.state.players.size, 1); await b.leave();
});

test("a wrong code is refused", async () => { await assert.rejects(client().joinById("ZZZZ")); });

test("flooding inputs does not make you faster", async () => {
  const a: any = await client().create("below"); await wait(150);
  const x = a.state.players.get(a.sessionId).x, t = Date.now(); let seq = 0;
  while (Date.now() - t < 1000) { a.send("i", Array.from({ length: 10 }, () => fwd(++seq, SPRINT))); await wait(10); }
  await wait(100);
  const secs = (Date.now() - t) / 1000 + 0.4;
  assert.ok(a.state.players.get(a.sessionId).x - x < HUMAN.sprint * secs, "moved too far");
  await a.leave();
});

test("a dropped player keeps their spot and comes back", async () => {
  const a: any = await client().create("below"), b: any = await client().joinById(a.roomId);
  a.reconnection.minUptime = 0;
  await wait(200);
  a.send("i", Array.from({ length: 12 }, (_, i) => fwd(i + 1))); await wait(300);
  const x = b.state.players.get(a.sessionId).x;
  let back = false; a.onReconnect(() => { back = true; });
  a.connection.transport.ws.close(4010); // 4010 = dropped, 4000 would be a goodbye
  for (let i = 0; i < 50 && !back; i++) await wait(100);
  assert.ok(back, "never reconnected"); await wait(150);
  assert.equal(b.state.players.size, 2); assert.equal(b.state.players.get(a.sessionId).x, x);
  assert.equal(b.state.players.get(a.sessionId).connected, true);
  await a.leave(); await b.leave();
});

test("the map and bag messages reach the rules", async () => {
  const a: any = await client().create("below"); await wait(150);
  a.send("map", "hospital"); a.send("act", { do: "drop", what: "constructor" }); a.send("act", 5); await wait(250);
  for (let i = 0; i < 100 && a.state.map !== "hospital"; i++) await wait(100); // the first time, the map has to be built
  assert.equal(a.state.map, "hospital"); assert.equal(a.state.players.size, 1);
  await a.leave();
});

test("the monster kit message reaches the rules", async () => {
  const a: any = await client().create("below"); await wait(150);
  a.send("kit", "charge,mimic,roar"); await wait(250);
  assert.equal(a.state.players.get(a.sessionId).kit, "charge,mimic,roar");
  await a.leave();
});
