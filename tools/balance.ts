// Rounds of the game's own bots (shared/mate.ts) against the computer monster, to see how long a round runs and who gets out.
// Run: npx tsx tools/balance.ts [rounds] [map] [bots] [easy|normal|hard]   (no map or bots: both maps with 1, 3 and 7)
import { existsSync, readFileSync } from "node:fs";
import { Game } from "../shared/match.ts";
import { TICK } from "../shared/tuning.ts";
import { MAPS, world } from "../shared/maps/index.ts";

for (const { id } of MAPS) { const file = new URL(`../dist-nav/${id}.json`, import.meta.url); if (existsSync(file)) world(id).loadNav(JSON.parse(readFileSync(file, "utf8"))); }

export function play(seed: number, map: string, bots: number, level = "normal") {
  let fails = 0, saves = 0, says = 0; const g = new Game((e) => { if (e.e === "fail") fails++; else if (e.e === "saved") saves++; else if (e.e === "say") says++; }, seed), m = g.state;
  m.map = map; g.setLevel(level); g.setBots(bots); g.start();
  const hunter = [...m.players.values()].find((p) => p.monster)!, mates = [...m.players].filter(([, p]) => !p.monster);
  let t = 0, contacts = 0, lastSeen = -1e9, slow = 0, open = -1; const from = performance.now();
  for (; m.phase === "play" && t < 3600 * TICK; t++) {
    const a = performance.now(); g.tick(); slow = Math.max(slow, performance.now() - a);
    if (open < 0 && m.exits === "open") open = t / TICK;
    if (t % 15 === 0 && hunter.status === "up" && mates.some(([, p]) => p.status === "up" && g.canSee(hunter, p))) { if (t - lastSeen > 20 * TICK) contacts++; lastSeen = t; }
  }
  return { out: mates.filter(([, p]) => p.status === "out").map(([id]) => g.seats.get(id)!.mate!.kind), kinds: mates.map(([id]) => g.seats.get(id)!.mate!.kind), seconds: t / TICK, open, contacts, done: m.done / m.terminals.length, killed: m.monsterDead, fails, saves, says, ms: (performance.now() - from) / t, slow, money: mates.reduce((s, [, p]) => s + p.banked, 0) / mates.length };
}

if (process.argv[1]?.endsWith("balance.ts")) {
  const rounds = Number(process.argv[2]) || 30, maps = process.argv[3] ? [process.argv[3]] : MAPS.map((x) => x.id), sizes = process.argv[4] ? [Number(process.argv[4])] : [1, 3, 7];
  for (const map of maps) for (const bots of sizes) {
    const all = Array.from({ length: rounds }, (_, k) => play(k + 1, map, bots, process.argv[5])), mean = (f: (r: (typeof all)[number]) => number) => all.reduce((s, r) => s + f(r), 0) / rounds;
    const kinds = [...new Set(all.flatMap((r) => r.kinds))].map((k) => `${k} ${Math.round(100 * all.flatMap((r) => r.out).filter((x) => x === k).length / all.flatMap((r) => r.kinds).filter((x) => x === k).length)}%`);
    console.log(`${map} ${bots} bots: out ${Math.round(100 * mean((r) => r.out.length / bots))}% (${kinds.join(", ")}), round ${(mean((r) => r.seconds) / 60).toFixed(1)} min, exits opened in ${Math.round(100 * mean((r) => +(r.open >= 0)))}%, computers ${Math.round(100 * mean((r) => r.done))}%, contacts ${mean((r) => r.contacts).toFixed(1)}, mistakes ${mean((r) => r.fails).toFixed(1)}, saves ${mean((r) => r.saves).toFixed(1)}, lines ${mean((r) => r.says).toFixed(0)}, monster killed ${Math.round(100 * mean((r) => +r.killed))}%, $${Math.round(mean((r) => r.money))} each, tick ${mean((r) => r.ms).toFixed(3)} ms, slowest ${Math.max(...all.map((r) => r.slow)).toFixed(0)} ms`);
  }
}
