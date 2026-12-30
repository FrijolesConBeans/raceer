// Twenty rounds alone against the computer with a careless scripted player, to see how often it gets out.
// Run: npx tsx tools/balance.ts [rounds]
import { Game } from "../shared/match.ts";
import { WEAPONS } from "../shared/items.ts";
import { AIM, FIRE, HEAL, SPRINT, USE, type Input } from "../shared/sim.ts";
import { ROUND, TICK } from "../shared/tuning.ts";
import type { Point } from "../shared/world.ts";
import { answer } from "../test/rig.ts";

export function play(seed: number, map = "test") {
  const g = new Game(() => {}, seed), m = g.state;
  m.map = map; g.join("you", ""); g.ready("you", true);
  let seq = 0, path: Point[] = [], goal = "", thinking = 0, hp = 100, flee = 0;
  for (let t = 0; t < (ROUND.countdown + 1) * TICK; t++) g.tick();
  const p = m.players.get("you")!, hunter = m.players.get("computer")!, { def } = g.world;
  m.doors.forEach((d) => { d.open = true; }); // the script carries no cards
  let t = 0;
  for (; m.phase === "play" && t < 900 * TICK; t++) {
    const i: Input = { seq: ++seq, mx: 0, mz: 0, yaw: p.yaw, pitch: 0, buttons: 0, at: m.tick };
    // Drops the computer only when the thing is nearly on top of them
    const close = p.status === "up" && Math.hypot(hunter.x - p.x, hunter.z - p.z) < 7 && g.world.firstHit({ x: p.x, y: 1.6, z: p.z }, { x: hunter.x, y: 1.6, z: hunter.z }) === 1;
    if (p.status === "up" && (close || !p.using.startsWith("t"))) {
      // Where to: a gun first, then each computer, then out
      let to: Point, name: string;
      const gun = !p.hands && [...m.items.entries()].filter(([, x]) => WEAPONS[x.kind]).sort(([, a], [, b]) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      const todo = m.terminals.find((x) => x.state === "locked");
      if (gun) { to = { x: gun[1].x, y: 0, z: gun[1].z }; name = gun[0]; }
      else if (todo) { const s = def.terminals[todo.spot]; to = { x: s.at[0] + Math.sin(s.yaw) * 1.1, y: 0, z: s.at[2] + Math.cos(s.yaw) * 1.1 }; name = `t${todo.spot}`; }
      else { const [x0, x1, z0, z1] = def.exitAreas[0]; to = { x: (x0 + x1) / 2, y: 0, z: (z0 + z1) / 2 }; name = "out"; }
      if (name !== goal || (t % (2 * TICK) === 0 && path.length)) { goal = name; path = g.world.path(p, to); }
      while (path.length && Math.hypot(path[0].x - p.x, path[0].z - p.z) < 0.4) path.shift();
      const next = path[0] ?? to, d = Math.hypot(to.x - p.x, to.z - p.z);
      i.yaw = Math.atan2(p.x - next.x, p.z - next.z); i.mz = d > 0.5 ? 1 : 0; i.buttons = SPRINT;
      if (d < (gun ? 1.9 : 0.7) && name !== "out") {
        const at = todo && !gun ? def.terminals[todo.spot].at : [to.x, 0, to.z];
        i.yaw = Math.atan2(p.x - at[0], p.z - at[2]); if (todo && !gun) i.mz = 0;
        if (t % 20 === 0) i.buttons |= USE;
      }
      // Sees it close: turns round and shoots while backing off
      const far = Math.hypot(hunter.x - p.x, hunter.z - p.z);
      // Just been hit: runs for a while before turning to shoot again
      if (p.hp < hp) flee = t + 5 * TICK;
      hp = p.hp;
      if (t > flee && p.hands && p.mags[p.hands === "primary" ? 0 : 1] && far < 14 && hunter.status === "up" && g.world.firstHit({ x: p.x, y: 1.6, z: p.z }, { x: hunter.x, y: 1.6, z: hunter.z }) === 1) {
        i.yaw = Math.atan2(p.x - hunter.x, p.z - hunter.z) + Math.sin(t / 9) * 0.08; i.mz = far < 6 ? -1 : 0; i.buttons = AIM | (t % 24 < 12 ? FIRE : 0);
      }
      if (p.hp < 70 && t % 90 === 0) i.buttons |= HEAL;
    }
    // Takes a while over each puzzle
    if (p.using.startsWith("t")) { if (!thinking) thinking = t + (8 + (seed % 7)) * TICK; else if (t >= thinking) { g.solve("you", answer(m.terminals[Number(p.using.slice(1))].seed)); thinking = 0; } }
    else thinking = 0;
    g.input("you", [i]); g.tick();
  }
  return { out: p.status === "out", seconds: Math.round(t / TICK), done: m.done, of: m.terminals.length, killed: m.monsterDead };
}

if (process.argv[1]?.endsWith("balance.ts")) {
  const rounds = Number(process.argv[2]) || 20, map = process.argv[3] || "test", all = Array.from({ length: rounds }, (_, n) => play(n + 1, map));
  for (const r of all) console.log(`${r.out ? "escaped" : "caught "} after ${r.seconds} s, ${r.done}/${r.of} computers${r.killed ? ", monster killed" : ""}`);
  console.log(`escape rate ${Math.round((100 * all.filter((r) => r.out).length) / rounds)}% of ${rounds} (${map})`);
}
