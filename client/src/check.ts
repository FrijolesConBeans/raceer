// Two players from one page against the real server: joins by code, walks one, and checks the other sees the exact same spot.
import { newBody, copyBody, step, type Body, type Input } from "../../shared/sim.ts";
import { envFor } from "../../shared/match.ts";
import { Net } from "./net.ts";
import { spawns } from "../../shared/map.ts";

const say = (t: string) => { const li = document.createElement("li"); li.textContent = t; document.getElementById("log")!.append(li); };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const none = { moved() {}, event() {}, closed() {} };
const gl = (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })();
say(gl ? "3D graphics: working" : "3D graphics: not available in this browser, so the game can't run here");
try {
  const a = newBody(spawns[0]), b = newBody(spawns[0]), t = performance.now();
  const A = await Net.open(null, a, none), B = await Net.open(A.code, b, none);
  say(`Room ${A.code} opened and joined by code in ${Math.round(performance.now() - t)} ms`);
  await wait(700);
  const mine: Body = { ...a }; copyBody(mine, a);
  const start = mine.x; let seq = 0; const t0 = performance.now();
  while (seq < 180) {
    while (seq < ((performance.now() - t0) / 1000) * 60 && seq < 180) {
      const i: Input = { seq: ++seq, mx: 0, mz: 1, yaw: Math.PI / 2, pitch: 0, buttons: 0 };
      step(mine, i, envFor(A.state, A.me!)); A.send(i);
    }
    await wait(8);
  }
  await wait(1500);
  const seen = [...B.others.values()][0]?.snaps.at(-1);
  say(`Player 1 walked ${Math.abs(mine.x - start).toFixed(2)} m`);
  say(seen ? `Player 2 sees them ${Math.hypot(seen.x - mine.x, seen.z - mine.z).toFixed(4)} m from the right spot` : "Player 2 can't see player 1");
  const p = A.pings.sort((x, y) => x - y);
  say(`Server answer time: usually ${Math.round(p[p.length >> 1])} ms, slowest 5% ${Math.round(p[Math.floor(p.length * 0.95)])} ms (includes up to 50 ms between updates)`);
  A.leave(); B.leave(); say("Finished");
} catch (e) { say(`Failed: ${e instanceof Error ? e.message : e}`); }
