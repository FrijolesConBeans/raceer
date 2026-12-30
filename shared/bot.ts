// The computer-played monster. It only knows what a player could: what it sees, what it hears, and where the computers are.
import { generators, links, nav, terminalSpots } from "./map.ts";
import { eyeOf, shutDoors, type Game } from "./match.ts";
import { FIRE, LUNGE, SNEAK, SPRINT, USE, firstHit, type Input, type Point } from "./sim.ts";
import type { Player } from "./state.ts";
import { BOT, DT, MONSTER } from "./tuning.ts";

const near = new Map<string, string[]>();
for (const [a, b] of links) { near.set(a, [...(near.get(a) ?? []), b]); near.set(b, [...(near.get(b) ?? []), a]); }
const flat = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const spot = (n: string): Point => ({ x: nav[n][0], y: nav[n][1], z: nav[n][2] });

export class Bot {
  private path: string[] = []; private goal: Point | null = null;
  private clue: Point | null = null; private sure = 0; // how recently it saw or heard something, in seconds
  private seen = 0; private lost = 99;
  private stuck = 0; private dodge = 0; private side = 1; private was: Point = { x: 0, y: 0, z: 0 }; private look = 0;
  private wind = BOT.burst; private gloat = 0; private wreck: "exits" | "vault" | null = null; private bored = 0;
  constructor(private rnd: () => number) {}

  hear(at: Point, sure: number) { if (this.lost > 1) { this.clue = { x: at.x + (this.rnd() - 0.5) * 3, y: at.y, z: at.z + (this.rnd() - 0.5) * 3 }; this.sure = 6 * sure + 4; this.path = []; this.goal = this.clue; } }

  private route(g: Game, from: Point, to: Point) {
    const open = g.state.vault === "open" || g.state.vault === "closing";
    const nearest = (p: Point) => { let best = "hC", d = Infinity; for (const n in nav) { const s = spot(n), far = flat(p, s) + Math.abs(p.y - s.y) * 4 + (firstHit({ ...p, y: p.y + 1.7 }, { ...s, y: s.y + 1.7 }) < 1 ? 30 : 0); if (far < d) { d = far; best = n; } } return best; };
    const a = nearest(from), b = nearest(to), cost = new Map([[a, 0]]), back = new Map<string, string>(), todo = new Set([a]);
    while (todo.size) {
      let n = "", c = Infinity; for (const k of todo) if (cost.get(k)! < c) { c = cost.get(k)!; n = k; }
      todo.delete(n); if (n === b) break;
      for (const k of near.get(n) ?? []) { if (!open && k === "vI") continue; const d = c + flat(spot(n), spot(k)); if (d < (cost.get(k) ?? Infinity)) { cost.set(k, d); back.set(k, n); todo.add(k); } }
    }
    const path = [b]; while (path[0] !== a && back.has(path[0])) path.unshift(back.get(path[0])!);
    // Skip a first point that would mean walking backwards
    if (path.length > 1 && flat(from, spot(path[1])) < flat(spot(path[0]), spot(path[1])) && firstHit({ ...from, y: from.y + 0.5 }, { ...spot(path[1]), y: spot(path[1]).y + 0.5 }, shutDoors(g.state)) === 1) path.shift();
    return path;
  }

  private asleep = BOT.headStart;
  think(g: Game, id: string, me: Player): Input {
    if ((this.asleep -= DT) > 0) return { seq: 0, mx: 0, mz: 0, yaw: me.yaw, pitch: 0, buttons: 0 };
    const m = g.state, eye = eyeOf(me), fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), shut = shutDoors(m);
    // Eyes: in front, in range, nothing between. Crouching in the dark halves how far it sees you
    let prey: Player | null = null, far = Infinity;
    m.players.forEach((q, k) => {
      if (k === id || q.monster || q.status !== "up") return;
      const d = flat(me, q), range = BOT.see * (q.crouch && !q.light ? 0.4 : q.light ? 1 : 0.7);
      if (d > range || d >= far || (d > 3 && ((q.x - me.x) * fx + (q.z - me.z) * fz) / d < BOT.cone) || firstHit(eye, eyeOf(q), shut) < 1) return;
      prey = q; far = d;
    });
    const target = prey as Player | null;
    this.seen = target ? this.seen + DT : 0; this.lost = target ? 0 : this.lost + DT; this.sure -= DT;
    if (target) { this.clue = { x: target.x, y: target.y, z: target.z }; this.sure = BOT.forget; }
    const chasing = !!target && this.seen > BOT.react, sameFloor = target ? Math.abs(target.y - me.y) < 0.8 : false;

    // Choose somewhere to go
    let to: Point | null = null, buttons = 0;
    if (chasing && sameFloor && this.dodge <= 0) { to = target!; this.path = []; this.goal = null; this.wreck = null; }
    else {
      if (this.clue && this.sure > 0) { if (!this.goal || flat(this.goal, this.clue) > 2) { this.goal = { ...this.clue }; this.path = this.route(g, me, this.goal); } this.wreck = null; }
      else if (!this.goal) {
        this.clue = null; this.wreck = null;
        const can = (["exits", "vault"] as const).filter((w) => m[w] === "open");
        const undone = m.terminals.filter((t) => t.state !== "done");
        if (can.length && this.rnd() < 0.55) { this.wreck = can[Math.floor(this.rnd() * can.length)]; const [x, , z] = generators[this.wreck].at; this.goal = { x, y: 0, z: z - 1.6 }; }
        else if (undone.length && this.rnd() < 0.6) { const s = terminalSpots[undone[Math.floor(this.rnd() * undone.length)].spot]; this.goal = { x: s.at[0] + Math.sin(s.yaw) * 1.6, y: 0, z: s.at[2] + Math.cos(s.yaw) * 1.6 }; }
        else { const names = Object.keys(nav).filter((n) => n !== "vI"); this.goal = spot(names[Math.floor(this.rnd() * names.length)]); }
        this.path = this.route(g, me, this.goal); this.bored = 0;
      }
      while (this.path.length && flat(me, spot(this.path[0])) < 0.55) this.path.shift();
      to = this.path.length ? spot(this.path[0]) : this.goal;
      if (!this.path.length && this.goal && flat(me, this.goal) < (this.wreck ? 0.5 : 1.2)) {
        if (this.wreck && m[this.wreck] === "open") { to = null; buttons |= USE; }
        else { to = null; this.look += DT; if (this.look > 1.4) { this.look = 0; this.goal = null; if (this.sure <= 0) this.clue = null; else this.sure -= 3; } }
      }
      this.bored += DT; if (this.bored > 40) { this.goal = null; this.path = []; this.bored = 0; }
    }

    // Not getting anywhere? Step round it, then find a proper route
    if (to) { this.stuck += DT; if (this.stuck > 0.5) { if (flat(me, this.was) < 0.5 && me.lungeWait < MONSTER.lungeCooldown - 1.5) { this.dodge = 0.5; this.side = -this.side; if (this.goal) this.path = this.route(g, me, this.goal); else if (this.clue) { this.goal = { ...this.clue }; this.path = this.route(g, me, this.goal); } } this.was = { x: me.x, y: me.y, z: me.z }; this.stuck = 0; } } else this.stuck = 0;
    this.dodge -= DT;

    // Limits that make it fair for one person
    this.gloat -= DT;
    if (me.cooldown === Math.round(MONSTER.hitCooldown * 10) && this.gloat < -1) this.gloat = BOT.afterHit;
    let want = to ? Math.atan2(me.x - to.x, me.z - to.z) : this.wreck ? Math.PI : me.yaw + Math.sin(m.tick / 25) * 0.9;
    if (target && chasing) want += Math.sin(m.tick / 40) * BOT.aimSlop;
    const off = Math.atan2(Math.sin(want - me.yaw), Math.cos(want - me.yaw)), turn = (chasing ? 5 : 3.6) * DT;
    const yaw = me.yaw + Math.max(-turn, Math.min(turn, off)), facing = Math.abs(off) < 0.5;
    const d = target ? flat(me, target) : 99;
    if (chasing && sameFloor) {
      if (d < MONSTER.hitRange - 0.15 && facing) buttons |= FIRE;
      if (d > 3.4 && d < 6.2 && Math.abs(off) < 0.12 && me.lungeWait <= 0 && this.rnd() < 0.02) buttons |= LUNGE;
    }
    const run = ((chasing && d > 2.6) || (this.sure > 3 && !target)) && this.wind > 0;
    if (run) { buttons |= SPRINT; if ((this.wind -= DT) <= 0) this.wind = -BOT.breather; } else this.wind = this.wind < 0 ? (this.wind + DT >= 0 ? BOT.burst : this.wind + DT) : Math.min(BOT.burst, this.wind + DT * 0.5);
    if (this.gloat > 0) return { seq: 0, mx: 0, mz: 0, yaw, pitch: 0, buttons: 0 };
    if (!chasing && this.sure > 0 && !me.sneakWait && this.rnd() < 0.004) buttons |= SNEAK;
    const go = to && (facing || Math.abs(off) < 1.2) && !(chasing && d < 1.1) ? 1 : 0, dodge = this.dodge > 0 && to ? this.side : 0;
    return { seq: 0, mx: dodge, mz: dodge ? 0.35 : go, yaw, pitch: 0, buttons };
  }
}
