// How long the rules take per tick in a busy Hunted round. npx tsx tools/load.ts [people] [bots] [rounds]
import { Game } from "../shared/match.ts";
import type { Hunted } from "../shared/hunted.ts";
import { play } from "./hunted.ts";

const [people = "4", bots = "3", rounds = "3"] = process.argv.slice(2), all: number[] = [], packed: number[] = []; let most = 0;
const tick = Game.prototype.tick; Game.prototype.tick = function () { const t = performance.now(); tick.call(this); const ms = performance.now() - t, h = (this as unknown as { hunted?: Hunted }).hunted, n = h ? [...h.minds.values()].filter((c) => c.hp > 0).length : 0; most = Math.max(most, n); all.push(ms); if (n >= 6) packed.push(ms); };
play(1, 5, "normal", 1, undefined, 60); all.length = packed.length = 0; // warm up first
for (let s = 1; s <= Number(rounds); s++) { const r = play(Number(people), s * 31, "hard", 0.8, undefined, 1500, Number(bots)); console.log(`round ${s}: ${r.done} of 4, ${r.stage}, ${r.seconds} s`); }
const line = (name: string, l: number[]) => { l.sort((a, b) => a - b); const at = (k: number) => (l[Math.floor(l.length * k)] ?? 0).toFixed(2); console.log(`${name}: ${l.length} ticks, usual ${at(0.5)} ms, 99% under ${at(0.99)}, 99.9% under ${at(0.999)}, worst ${(l.at(-1) ?? 0).toFixed(1)}, over 8 ms ${l.filter((x) => x > 8).length}`); };
line("whole round", all); line("6 or more pawns", packed); console.log(`most pawns alive ${most}`);
