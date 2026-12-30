// The computer-played monster. It only knows what a player could: what it sees, what it hears, and where the computers are.
// Once in a while it also gets a rough idea which part of the building is busy, so a huge map never leaves it lost.
import { shutDoors, type Game } from "./match.ts";
import { toSolid } from "./world.ts";
import type { Point } from "./world.ts";
import { FIRE, GEAR, LUNGE, SNEAK, SPRINT, USE, type Input } from "./sim.ts";
import type { Player } from "./state.ts";
import { BOT, DT, MONSTER } from "./tuning.ts";

const flat = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

export class Bot {
  private path: Point[] = []; private goal: Point | null = null;
  clue: Point | null = null; private sure = 0; // how recently it saw or heard something, in seconds
  area: Point | null = null; private roam = 0; // the busy part of the building, and when to think about it again
  private seen = 0; private lost = 99; private prey = "";
  private check = -1; // a hiding place it means to open
  private replan = false; private cool = 0; // routes are the costly part, so they are rationed
  private stuck = 0; private dodge = 0; private side = 1; private was: Point = { x: 0, y: 0, z: 0 }; private look = 0;
  private wind = BOT.burst; private gloat = 0; private wreck: "exits" | "vault" | null = null; private bored = 0;
  constructor(private rnd: () => number) {}

  /** strength: 0 faint to 1 right beside it. The further off, the vaguer. */
  hear(at: Point, strength: number) {
    const sure = 4 + 6 * strength;
    if (this.lost <= 1 || sure < this.sure * 0.8) return;
    const vague = 1.5 + 6 * (1 - strength);
    this.clue = { x: at.x + (this.rnd() - 0.5) * vague, y: at.y, z: at.z + (this.rnd() - 0.5) * vague };
    this.sure = sure; this.goTo(this.clue); this.wreck = null;
  }
  private goTo(to: Point) { this.goal = { ...to }; this.path = []; this.replan = true; }

  /** A way there that avoids shut vault and exit doors. Ordinary doors are no obstacle: it goes through them. */
  private route(g: Game, from: Point, to: Point) {
    const w = g.world, { gates } = w.def, m = g.state, no = [...(m.vault === "open" || m.vault === "closing" ? [] : [gates.vault]), ...gates.exits].map(toSolid);
    m.doors.forEach((d, n) => { if (d.jam) no.push(w.doors[n]); }); // a jammed door is no way through
    return w.path(from, to, (p) => !no.some((s) => p.x > s.x0 - 0.5 && p.x < s.x1 + 0.5 && p.z > s.z0 - 0.5 && p.z < s.z1 + 0.5 && p.y > s.y0 - 1 && p.y < s.y1));
  }

  /** Sometimes a hiding place near where the trail went cold gets opened. */
  private consider(g: Game) {
    const at = this.clue; if (!at || this.check >= 0) return;
    const close = g.world.def.hides.flatMap((h, i) => (Math.hypot(h.at[0] - at.x, h.at[2] - at.z) < BOT.searchNear ? [i] : []));
    if (close.length && this.rnd() < BOT.search) this.check = close[Math.floor(this.rnd() * close.length)];
  }

  /** Somewhere to wander when there is nothing to go on. */
  private patrol(g: Game, me: Player) {
    const m = g.state, can = (["exits", "vault"] as const).filter((w) => m[w] === "open"), undone = m.terminals.filter((t) => t.state !== "done"), pick = <T>(l: T[]) => l[Math.floor(this.rnd() * l.length)];
    this.wreck = null;
    if (can.length && this.rnd() < 0.55) { this.wreck = pick(can); const [x, y, z] = g.world.def.generators[this.wreck].at; return { x, y, z: z - 1.6 }; }
    const { p } = g.world.nav(), area = this.area ?? me;
    if (undone.length && this.rnd() < 0.4) {
      const spots = undone.map((t) => g.world.def.terminals[t.spot]).map((s) => ({ x: s.at[0] + Math.sin(s.yaw) * 1.6, y: s.at[1] - 1.45, z: s.at[2] + Math.cos(s.yaw) * 1.6 }));
      return spots.sort((a, b) => flat(a, area) - flat(b, area))[Math.floor(this.rnd() * Math.min(3, spots.length))];
    }
    // A point near the busy part; a few random tries is cheaper than sorting the whole grid
    let best = pick(p);
    for (let n = 0; n < 40 && flat(best, area) > BOT.roam; n++) { const q = pick(p); if (flat(q, area) < flat(best, area)) best = q; }
    return best;
  }

  private asleep = BOT.headStart;
  think(g: Game, id: string, me: Player): Input {
    const still: Input = { seq: 0, mx: 0, mz: 0, yaw: me.yaw, pitch: 0, buttons: 0 };
    const activity = g.activity;
    if ((this.roam -= DT) <= 0) {
      // Where the noise has been lately; in a silent building, roughly where one of them is
      const up = [...g.state.players.values()].filter((q) => !q.monster && q.status === "up");
      const at = activity.length ? activity[Math.floor(this.rnd() * activity.length)] : up[Math.floor(this.rnd() * up.length)];
      if (at) this.area = { x: (Math.floor(at.x / BOT.cell) + 0.5) * BOT.cell, y: at.y, z: (Math.floor(at.z / BOT.cell) + 0.5) * BOT.cell };
      activity.length = 0; this.roam = BOT.district;
    }
    if ((this.asleep -= DT) > 0 || me.stunned) return still;
    const m = g.state, fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), shut = shutDoors(m);
    // Eyes: standing people first, then anyone on the floor
    let prey: Player | null = null, key = "", far = Infinity;
    m.players.forEach((q, k) => {
      if (k === id || q.monster || (q.status !== "up" && q.status !== "down")) return;
      const d = flat(me, q) + (q.status === "down" ? 100 : 0);
      if (d >= far || !g.canSee(me, q)) return;
      prey = q; key = k; far = d;
    });
    const target = prey as Player | null, had = this.lost === 0;
    this.seen = target ? this.seen + DT : 0; this.lost = target ? 0 : this.lost + DT; this.sure -= DT; this.cool -= DT;
    if (target) { this.clue = { x: target.x, y: target.y, z: target.z }; this.sure = BOT.forget; this.prey = key; this.check = -1; }
    const chasing = !!target && this.seen > BOT.react, sameFloor = target ? Math.abs(target.y - me.y) < 0.8 : false;

    // It saw them climb in, or it has lost them and thinks a locker worth a look
    const gone = m.players.get(this.prey);
    if (gone && gone.hidden >= 0 && g.watched(this.prey)) { this.check = gone.hidden; this.prey = ""; }
    else if (had && !target) this.consider(g); // the moment it loses sight of them

    // Choose somewhere to go
    let to: Point | null = null, buttons = 0, face: Point | null = null;
    const hide = this.check >= 0 && !target ? g.world.def.hides[this.check] : null;
    if (chasing && sameFloor && this.dodge <= 0) { to = target!; this.path = []; this.goal = null; this.wreck = null; }
    else {
      if (hide) {
        const front = { x: hide.at[0] + Math.sin(hide.yaw) * 0.9, y: hide.at[1], z: hide.at[2] + Math.cos(hide.yaw) * 0.9 };
        if (!this.goal || flat(this.goal, front) > 0.1) this.goTo(front);
        this.wreck = null;
      }
      else if (this.clue && this.sure > 0) { if (!this.goal || flat(this.goal, this.clue) > 2) this.goTo(this.clue); this.wreck = null; }
      else if (!this.goal) { this.clue = null; this.goTo(this.patrol(g, me)); this.bored = 0; }
      const goal = this.goal!;
      if (this.replan && this.cool <= 0) { this.path = this.route(g, me, goal); this.replan = false; this.cool = BOT.pathEvery; }
      while (this.path.length && flat(me, this.path[0]) < 0.55) this.path.shift();
      if (m.tick % 8 === 0) for (let i = Math.min(7, this.path.length - 1); i > 0; i--) if (g.world.canWalk(me, this.path[i], shut) !== null) { this.path.splice(0, i); break; } // cut corners
      to = this.path.length ? this.path[0] : goal;
      if (!this.path.length && flat(me, goal) < (this.wreck || hide ? 0.5 : 1.2)) {
        to = null;
        if (hide) {
          face = { x: hide.at[0], y: hide.at[1], z: hide.at[2] };
          // Open it once it is squarely in front
          if (Math.abs(Math.atan2(Math.sin(Math.atan2(me.x - face.x, me.z - face.z) - me.yaw), Math.cos(Math.atan2(me.x - face.x, me.z - face.z) - me.yaw))) < 0.3 && me.cooldown === 0) { buttons |= USE; this.check = -1; this.goal = null; this.sure = 0; }
        }
        else if (this.wreck && m[this.wreck] === "open") buttons |= USE;
        else {
          this.look += DT;
          if (this.look > 1.4) { this.look = 0; this.goal = null; this.consider(g); this.clue = null; this.sure = 0; } // one good look, and maybe a locker
        }
      }
      this.bored += DT; if (this.bored > 60) { this.goal = null; this.path = []; this.bored = 0; this.check = -1; }
    }

    // Not getting anywhere? Step round it, then find a proper route. Leaning on a door is getting somewhere
    if (to && !g.pushing(id)) { this.stuck += DT; if (this.stuck > 0.5) { if (flat(me, this.was) < 0.5 && me.lungeWait < MONSTER.lungeCooldown - 1.5) { this.dodge = 0.5; this.side = -this.side; this.replan = !!this.goal; if (!this.goal && this.clue) this.goTo(this.clue); } this.was = { x: me.x, y: me.y, z: me.z }; this.stuck = 0; } } else this.stuck = 0;
    this.dodge -= DT;

    if (g.barred(id) && m.tick % 4 < 2) buttons |= FIRE; // boards have to be broken

    // Limits that make it fair for one person
    this.gloat -= DT;
    if (me.cooldown === Math.round(MONSTER.hitCooldown * 10) && this.gloat < -1) this.gloat = BOT.afterHit;
    const look = face ?? to;
    let want = look ? Math.atan2(me.x - look.x, me.z - look.z) : this.wreck ? Math.PI : me.yaw + Math.sin(m.tick / 25) * 0.9;
    if (target && chasing) want += Math.sin(m.tick / 40) * BOT.aimSlop;
    const off = Math.atan2(Math.sin(want - me.yaw), Math.cos(want - me.yaw)), turn = (chasing ? 5 : 3.6) * DT;
    const yaw = me.yaw + Math.max(-turn, Math.min(turn, off)), facing = Math.abs(off) < 0.5;
    const d = target ? flat(me, target) : 99;
    // fx, fz: which way it was looking, for the swing at someone at its feet
    if (chasing && sameFloor) {
      if (d < MONSTER.hitRange - 0.15 && (facing || (target!.x - me.x) * fx + (target!.z - me.z) * fz > 0.55 * d) && m.tick % 4 < 2) buttons |= FIRE; // the swing lands on letting go
      if (d > 3.4 && d < 6.2 && Math.abs(off) < 0.12 && me.lungeWait <= 0 && this.rnd() < 0.02) buttons |= LUNGE;
    }
    const run = ((chasing && d > 2.6) || (this.sure > 3 && !target)) && this.wind > 0;
    if (run) { buttons |= SPRINT; if ((this.wind -= DT) <= 0) this.wind = -BOT.breather; } else this.wind = this.wind < 0 ? (this.wind + DT >= 0 ? BOT.burst : this.wind + DT) : Math.min(BOT.burst, this.wind + DT * 0.5);
    if (this.gloat > 0) return { ...still, yaw };
    if (!chasing && this.sure > 0 && !me.sneakWait && this.rnd() < 0.004) buttons |= SNEAK;
    // Now and then, when it has a lead, it puts the lights out
    if (this.sure > 0 && !me.powers[2] && this.rnd() < DT / BOT.blackoutEvery) buttons |= GEAR;
    const go = to && (facing || Math.abs(off) < 1.2) && !(chasing && d < 1.1) ? 1 : 0, dodge = this.dodge > 0 && to ? this.side : 0;
    return { seq: 0, mx: dodge, mz: dodge ? 0.35 : go, yaw, pitch: 0, buttons };
  }
}
