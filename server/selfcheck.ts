// Plays against this server through its own public address, the way a real player would, and logs the result.
import { Client } from "@colyseus/sdk";
import { envFor } from "../shared/match.ts";
import { copyBody, newBody, step, type Input } from "../shared/sim.ts";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function selfCheck(url: string) {
  try {
    const a: any = await new Client(url).create("below", { name: "Check 1" }), b: any = await new Client(url).joinById(a.roomId, { name: "Check 2" });
    const lag: number[] = [], sent = new Map<number, number>();
    a.onStateChange((s: any) => { const q = s.players.get(a.sessionId)?.seq; for (const [seq, t] of sent) if (seq <= q) { lag.push(performance.now() - t); sent.delete(seq); } });
    await wait(800);
    const mine = newBody([0, 0, 0]); copyBody(mine, a.state.players.get(a.sessionId));
    for (let seq = 0; seq < 240;) {
      const list: Input[] = [0, 1].map(() => ({ seq: ++seq, mx: 0, mz: 1, yaw: Math.PI / 2, pitch: 0, buttons: 0 }));
      for (const i of list) step(mine, i, envFor(a.state, { monster: false }));
      a.send("i", list); sent.set(seq, performance.now()); await wait(33);
    }
    await wait(1500);
    const seen = b.state.players.get(a.sessionId); lag.sort((x, y) => x - y);
    console.log(`self check: 2 players joined by code, off by ${Math.hypot(seen.x - mine.x, seen.z - mine.z).toFixed(4)} m, answer ${Math.round(lag[lag.length >> 1])} ms typical, ${Math.round(lag[Math.floor(lag.length * 0.95)])} ms slow`);
    await a.leave(); await b.leave();
  } catch (e: any) { console.log(`self check FAILED: ${e?.code ?? ""} ${e?.message || e}`); }
}

/** A round full of bots, only to see in the log how hard the server has to work. */
export async function loadCheck(url: string) {
  try { const a: any = await new Client(url).create("below", { name: "Load" }); a.onMessage("e", () => {}); a.send("bots", 7); a.send("go"); await wait(95_000); await a.leave(); } catch (e: any) { console.log(`load check FAILED: ${e?.message || e}`); }
}
