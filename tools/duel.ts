// Plays whole 1v1s, the computer on both sides. npx tsx tools/duel.ts [games] [easy|normal|hard] ["rifle|;pistol|;;"]
import { Game } from "../shared/match.ts";
import { DUELS } from "../shared/maps/index.ts";
import { TICK } from "../shared/tuning.ts";

const [, , n = "6", level = "normal", bring = "rifle|;pistol|;;"] = process.argv;
for (const map of DUELS) for (let s = 1; s <= Number(n); s++) {
  const log: Record<string, number> = { kills: 0, monster: 0, shots: 0, hits: 0, loose: 0 }; let first = 0, worst = 0, spent = 0;
  const g = new Game((e) => { if (e.e === "kill") { log[e.by ? "kills" : "monster"]++; first ||= g.state.tick; } if (e.e === "shot") { log.shots++; if (e.hit) log.hits++; } if (e.e === "hunted" && e.what === "loose") log.loose++; }, s * 131); g.join("p0", ""); g.join("p1", ""); g.setMode("duel"); g.setMap(map.id); g.setLevel(level); g.bring("p0", bring); g.bring("p1", bring); g.start(); const from = g.state.tick, m = g.state; let t = 0;
  for (; t < TICK * 60 * 20 && m.phase === "play"; t++) { for (const id of ["p0", "p1"]) { const p = m.players.get(id)!; if (p.status === "up") g.input(id, [{ ...g.hunted!.drive(id, p)!, seq: t + 1 }]); } const a = performance.now(); g.tick(); const d = performance.now() - a; spent += d; worst = Math.max(worst, d); }
  console.log(map.id, `${m.kills.get("p0")}-${m.kills.get("p1")}`, `${(t / TICK / 60).toFixed(1)} min`, `first ${((first - from) / TICK).toFixed(0)} s`, JSON.stringify(log), `${(spent / t).toFixed(2)} ms a tick, worst ${worst.toFixed(0)}`, m.phase);
}
