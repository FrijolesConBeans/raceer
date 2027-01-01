// Plays Hunted from start to finish with ordinary inputs, the way a careful person would, to see that it can be done and how hard it is.
// npx tsx tools/hunted.ts [people] [rounds] [level] [skill 0-1] [bots] [-v]
import { atLift } from "../shared/hunted.ts";
import { eyeOf, Game, shutDoors, usable } from "../shared/match.ts";
import { reachable } from "../shared/loot.ts";
import { Bot } from "../shared/bot.ts";
import { laneHit, makeBreakers } from "../shared/puzzles.ts";
import { AIM, FIRE, HEAL, LIGHT, RELOAD, SPRINT, USE, type Input } from "../shared/sim.ts";
import type { GameEvent } from "../shared/state.ts";
import { PAWNS, TICK } from "../shared/tuning.ts";
import { toSolid, type Point } from "../shared/world.ts";
import { WEAPONS } from "../shared/items.ts";

const flat = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
/** Someone who shoots what they see, does the job, and picks up what lies close by. */
export class Player1 {
  private seq = 0; private path: Point[] = []; private goal: Point | null = null; private work = 0; private fire = 0; private seen = 0; private stuck = 0; private was: Point = { x: 0, y: 0, z: 0 }; private side = 0; private skip = new Set<string>(); private away = false; private tries = 0;
  constructor(private g: Game, private id: string, private rnd: () => number, private skill = 1, private n = 0) {}
  private route(to: Point) {
    const w = this.g.world, m = this.g.state, no = [w.def.gates.vault, ...w.def.gates.exits.filter((_, i) => !(m.lift === "here" && i === m.exit))].map(toSolid); m.doors.forEach((d, n) => { if (d.lock) no.push(w.doors[n]); });
    return w.path(this.p, to, (q) => !no.some((s) => q.x > s.x0 - 0.5 && q.x < s.x1 + 0.5 && q.z > s.z0 - 0.5 && q.z < s.z1 + 0.5 && q.y > s.y0 - 1 && q.y < s.y1));
  }
  private get p() { return this.g.state.players.get(this.id)!; }
  private wants(kind: string, spare: number) { const p = this.p; return kind === "ammo:light" ? p.ammo[0] < 70 : kind === "bandage" ? p.bandages < 5 : kind === "medkit" ? !p.medkits : kind.startsWith("vest") ? !p.vest : (WEAPONS[kind] && WEAPONS[kind].slot === "primary" ? !p.primary : kind.startsWith("ammo:") && !!p.primary && WEAPONS[p.primary].ammo === kind.slice(5) && spare < 60); }
  tick() {
    const { g, p } = this, m = g.state, w = g.world; if (m.phase !== "play" || p.status !== "up") return;
    const i: Input = { seq: ++this.seq, mx: 0, mz: 0, yaw: p.yaw, pitch: 0, buttons: LIGHT, at: m.tick }, shut = shutDoors(m), eye = eyeOf(p);
    const turnAway = (q: Point) => { let best = -1, yaw = p.yaw; for (let a = 0; a < 12; a++) { const y = (a / 12) * Math.PI * 2, r = w.firstHit(eye, { x: eye.x - Math.sin(y) * 9, y: eye.y - 0.6, z: eye.z - Math.cos(y) * 9 }, shut) * 9, away = Math.hypot(p.x - Math.sin(y) * Math.min(r, 4) - q.x, p.z - Math.cos(y) * Math.min(r, 4) - q.z); if (away + r * 0.2 > best) { best = away + r * 0.2; yaw = y; } } i.yaw = yaw; i.mz = 1; if (p.stamina > 2) i.buttons |= SPRINT; };
    // Anything to shoot?
    let foe: Point | null = null, far = 17; const look = (q: Point, h: number, bonus = 0) => { const at = { x: q.x, y: q.y + h, z: q.z }, d = flat(p, q) - bonus; if (d < far && Math.abs(q.y - p.y) < 3 && w.firstHit(eye, at, shut) === 1) { far = d; foe = at; } };
    m.pawns.forEach((q) => { if (q.hp > 0) look(q, PAWNS[q.kind as "runner"].height * 0.55); }); m.players.forEach((q) => { if (q.monster && q.status === "up") look(q, 1.4, -3); });
    this.seen = foe ? this.seen + 1 : 0;
    // Nobody shoots with a friend in the way
    let friend = false; if (foe) { const q = foe as Point, dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz) || 1; m.players.forEach((o) => { if (o === p || o.monster || o.status !== "up") return; const ox = o.x - p.x, oz = o.z - p.z, along = (ox * dx + oz * dz) / len; if (along > 0 && along < len + 2 && Math.abs(ox * dz - oz * dx) / len < 0.9) friend = true; }); }
    const huge = [...m.pawns.values()].find((q) => q.kind === "giant" && q.hp > 0 && flat(q, p) < (this.away ? 9 : 4.5) && Math.abs(q.y - p.y) < 2); this.away = !!huge; if (huge) { turnAway(huge); if (p.using) i.buttons |= USE; return g.input(this.id, [i]); } // walks off from the giant, and turns to shoot now and then
    const threat = foe && (far < 9 || !p.using), kind = p.hands === "secondary" ? p.secondary : p.primary, k = p.hands === "secondary" ? 1 : 0, spare = kind ? p.ammo[["light", "magnum", "smg", "shell", "rifle"].indexOf(WEAPONS[kind].ammo)] : 0;
    if (p.using[0] === "t" && !(foe && far < 5)) {
      const spot = Number(p.using.slice(1)), t = m.terminals[spot]; this.work++;
      if (t.kind === "power") { if (this.work > 9 * TICK) { g.solve(this.id, makeBreakers(t.seed).sequence); this.work = 0; } }
      else if (this.work > 3.6 * TICK) { const ms0 = Math.floor((this.work / TICK) * 1000) - 900; let ms = ms0; if (this.rnd() < 0.85) while (!laneHit(t.seed, t.step, ms) && ms > 0) ms -= 20; g.solve(this.id, [t.step, ms]); this.work = 0; }
      return g.input(this.id, [i]);
    }
    this.work = 0; const turnTo = (q: Point) => { const yaw = Math.atan2(p.x - q.x, p.z - q.z), off = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)); i.yaw = p.yaw + Math.max(-0.05 - this.skill * 0.1, Math.min(0.05 + this.skill * 0.1, off)); return Math.abs(off); };
    if (threat && kind) {
      const q = foe! as Point, d = flat(p, q), off = turnTo(q); i.pitch = Math.atan2(q.y - eye.y, d) + Math.sin(m.tick / 23) * (0.03 + 0.09 * (1 - this.skill)); i.yaw += Math.sin(m.tick / 31) * (0.03 + 0.09 * (1 - this.skill));
      if (!p.mags[k]) i.buttons |= RELOAD; else if (off < 0.12 && this.seen > 16 + 40 * (1 - this.skill) && !friend && (this.fire -= 1) <= 0) { i.buttons |= FIRE; this.fire = WEAPONS[kind].auto ? 0 : 15; }
      if (d > 5) i.buttons |= AIM; if (d < 4) i.mz = -1; if (friend) i.mx = this.n % 2 ? 1 : -1; if (p.using) i.mz = -1;
      return g.input(this.id, [i]);
    }
    if (kind && p.mags[k] < WEAPONS[kind].magazine * 0.5 && spare && !p.reloading) i.buttons |= RELOAD;
    if (!p.using && ((p.hp < 66 && p.bandages) || (p.hp < 40 && p.medkits)) && m.tick % 30 < 3) i.buttons |= HEAL;
    // Where to be
    const n = Math.min(m.done, 3) * 2, at = reachable(w).at, stand = (t: number) => { const a = at[m.terminals[t].spot]; return { x: a[0], y: a[1], z: a[2] }; }; let to = stand(m.stage === "power" ? n : n + 1), use = m.stage === "power" || m.stage === "hack" || m.stage === "repair";
    if (this.n && m.stage !== "escape") { use = false; const a = this.n * 2.1, r = 2.2, q = { x: to.x + Math.sin(a) * r, y: to.y, z: to.z + Math.cos(a) * r }; if (w.canWalk(to, q, shut) !== null) to = q; if (![...m.players.values()].slice(0, this.n).some((o) => !o.monster && o.status === "up")) this.n = 0; }
    if (m.stage === "escape") { const e = w.def.gates.exits[m.exit], [x0, x1, z0, z1] = w.def.exitAreas[m.exit], c = { x: (x0 + x1) / 2, y: e.c[1] - 1.3, z: (z0 + z1) / 2 }, out = Math.hypot(e.c[0] - c.x, e.c[2] - c.z), dir = { x: (e.c[0] - c.x) / out, z: (e.c[2] - c.z) / out }; use = !m.lift; to = m.lift === "here" ? { ...c, x: c.x + dir.x * out * 0.4, z: c.z + dir.z * out * 0.4 } : { x: e.c[0] + dir.x * 1.2, y: c.y, z: e.c[2] + dir.z * 1.2 }; if (m.lift === "here" && flat(p, c) < out - 0.8) return g.input(this.id, [i]); if (!m.lift && atLift(toSolid(e), p)) { i.buttons |= m.tick % 10 < 5 ? USE : 0; return g.input(this.id, [i]); } }
    // Worth bending down for
    if (m.stage !== "escape" && m.stage !== "repair") { let best = 7, after = ""; m.items.forEach((it, key) => { const good = !this.skip.has(key) && this.wants(it.kind, spare); if (good && flat(p, it) < best && Math.abs(it.y - p.y) < 1.6 && w.firstHit(eye, { x: it.x, y: it.y + 0.15, z: it.z }, shut) > 0.97) { best = flat(p, it); after = key; to = { x: it.x, y: p.y, z: it.z }; use = true; } }); if (after && ++this.tries > 6 * TICK) { this.skip.add(after); this.tries = 0; } if (!after) this.tries = 0; }
    const u = usable(m, p), press = m.tick % 12 < 6;
    if (use && u && (u.kind === "terminal" || (u.kind === "item" && this.wants(m.items.get(u.id)!.kind, spare))) && flat(p, to) < 1.9) { turnTo(u.kind === "item" ? m.items.get(u.id)! : { x: w.def.terminals[m.terminals[u.spot].spot].at[0], y: 0, z: w.def.terminals[m.terminals[u.spot].spot].at[2] }); if (press) i.buttons |= USE; return g.input(this.id, [i]); }
    if (m.stage === "repair" && (u?.kind === "repair" || p.using[0] === "x")) { i.buttons |= USE; return g.input(this.id, [i]); }
    if (p.using[0] === "h") return g.input(this.id, [i]);
    if (!this.goal || flat(this.goal, to) > 0.6 || (!this.path.length && flat(p, to) > 1.5 && m.tick % 40 === 0)) { this.goal = { ...to }; this.path = this.route(to); }
    while (this.path.length && flat(p, this.path[0]) < 0.5) this.path.shift();
    const next = this.path[0] ?? (flat(p, to) > (m.stage === "upload" ? 1.2 : 0.35) ? to : null);
    if (next) {
      const off = turnTo(next); i.mz = off < 0.9 ? 1 : 0; i.mx = this.side; if (p.stamina > 2 || m.stage === "escape") i.buttons |= SPRINT;
      if (u?.kind === "door" && !m.doors[u.door].open && !m.doors[u.door].lock && press) { const d = w.def.doors[u.door].at; if ((d[0] - p.x) * (next.x - p.x) + (d[2] - p.z) * (next.z - p.z) > 0) i.buttons |= USE; }
      if (++this.stuck > 45) { this.side = flat(p, this.was) < 0.5 ? (this.rnd() < 0.5 ? -0.8 : 0.8) : 0; if (this.side) { this.goal = null; } this.was = { x: p.x, y: p.y, z: p.z }; this.stuck = 0; }
    } else { i.yaw = p.yaw + 0.025; if (use) turnTo({ x: w.def.terminals[m.terminals[n + (m.stage === "power" ? 0 : 1)].spot].at[0], y: 0, z: w.def.terminals[m.terminals[n + (m.stage === "power" ? 0 : 1)].spot].at[2] }); } // on guard, looking round
    g.input(this.id, [i]);
  }
}
export function play(people: number, seed: number, level = "normal", skill = 1, log: (t: number, e: GameEvent, g: Game) => void = () => {}, max = 1500, bots = 0, shop = "", giant = false, alpha = false) {
  let g!: Game; g = new Game((e) => log(g.state.tick / TICK, e, g), seed); for (let i = 0; i < people; i++) g.join(`p${i}`, ""); g.setLevel(level); g.setMode("hunted"); g.setGiant(giant); if (alpha) { g.join("him", ""); g.state.host = "him"; g.setBot(false, true); } g.setBots(bots); for (let i = 0; i < people; i++) g.bring(`p${i}`, shop);
  let r = seed; const rnd = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), all = [...g.state.players.keys()].filter((id) => id[0] === "p").map((id, n) => new Player1(g, id, rnd, skill, n)); g.start(); if (alpha) { const a = g.state.players.get("him")!, b = new Bot(g.rnd, level as "normal"); g.seats.get("him")!.bot = b; b.wake(25, g.state.players.get("p0")); a.bot = false; } const at = g.state.tick; let worst = 0, busy = 0;
  while (g.state.phase === "play" && g.state.tick - at < max * TICK) { for (const a of all) a.tick(); const t = performance.now(); g.tick(); const ms = performance.now() - t; busy += ms; worst = Math.max(worst, ms); }
  const ps = [...g.state.players.values()].filter((p) => !p.monster); return { g, out: ps.filter((p) => p.status === "out").length, done: g.state.done, stage: g.state.stage, lift: g.state.lift, seconds: Math.round((g.state.tick - at) / TICK), ms: busy / (g.state.tick - at), worst };
}
if (process.argv[1]?.endsWith("hunted.ts")) {
  const [people = "1", rounds = "8", level = "normal", skill = "1", bots = "0", shop = ""] = process.argv.slice(2).filter((x) => x[0] !== "-" ), v = process.argv.includes("-v"), alpha = process.argv.includes("-alpha"); let won = 0;
  for (let s = 1; s <= Number(rounds); s++) {
    let bitten = 0; const n: Record<string, number> = {}, r = play(Number(people), s * 77, level, Number(skill), (t, e, g) => { const k = e.e === "hunted" ? e.what : e.e; n[k] = (n[k] ?? 0) + 1; if (e.e === "hurt" && e.by?.startsWith("pawn")) bitten++; if (v && ["hunted", "died", "out", "squeal"].includes(e.e) && e.e !== "squeal") console.log(t.toFixed(0).padStart(5), k, `hp ${g.state.players.get("p0")!.hp} rounds ${g.state.players.get("p0")!.ammo[0]} pawns ${g.state.pawns.size} up ${g.state.upload}`); }, 1500, Number(bots), shop, process.argv.includes("-giant"), alpha);
    if (r.out) won++; console.log(`round ${s}: ${r.out}/${Number(people) + Number(bots)} out, ${r.done} of 4 done, ${r.stage}${r.lift ? `, elevator ${r.lift}` : ""}, ${Math.floor(r.seconds / 60)}:${String(r.seconds % 60).padStart(2, "0")}, pawns ${n.vent ?? 0} came ${n.splat ?? 0} died, broken ${n.broken ?? 0}, bitten ${bitten}, tick ${r.ms.toFixed(2)} ms worst ${r.worst.toFixed(0)}`);
  }
  console.log(`${won} of ${rounds} got someone out`);
}
