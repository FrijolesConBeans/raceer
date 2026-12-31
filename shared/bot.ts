// The computer-played monster. It only knows what a player could: what it sees, what it hears, and where the computers are.
// Once in a while it also gets a rough idea which part of the building is busy, so a huge map never leaves it lost.
import { eyeOf, shutDoors, type Game } from "./match.ts";
import { toSolid } from "./world.ts";
import type { Point } from "./world.ts";
import { FIRE, GEAR, LUNGE, SNEAK, SPRINT, USE, type Input } from "./sim.ts";
import type { Player } from "./state.ts";
import { BOT, DT, LEVELS, MONSTER, STYLES, type Level, type Style } from "./tuning.ts";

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
  /** How it hunts this round, and how sharp the host made it. */
  readonly style: Style; private readonly how: (typeof STYLES)[Style]; private readonly wit: (typeof LEVELS)[Level];
  // What it has learned this round
  habit = 0; // times it has found people in, or heard them climb into, hiding places
  private doors: boolean[] = []; private done = new Set<number>(); private things = new Map<string, Point>(); private notice = 0;
  private run: Point = { x: 0, y: 0, z: 0 }; // which way the prey was moving when it was last seen
  private trail = 0; private angry = 0; private patience = 0; private post = 0; private hurt = 0; private cover = -9; private searches = 0;
  constructor(private rnd: () => number, level: Level = "normal", style?: Style) {
    const all = Object.keys(STYLES) as Style[]; this.style = style ?? all[Math.floor(rnd() * all.length)]; this.how = STYLES[this.style]; this.wit = LEVELS[level] ?? LEVELS.normal; this.asleep = this.wit.headStart;
  }

  /** Hunted: let out in the middle of a round, with a fair idea of where someone is. */
  wake(seconds: number, near?: Point) { this.asleep = seconds; if (near) { this.clue = { x: near.x, y: near.y, z: near.z }; this.area = { ...this.clue }; this.sure = 30; this.goTo(this.clue); } }
  /** Someone climbed into a hiding place near enough to hear, or was found in one. */
  learnHide() { this.habit++; }
  /** Shot from somewhere. The more it hurts, the less it feels like walking straight at the gun. */
  shot(amount: number, by: Point) { this.hurt += amount; this.angry = 8; this.trail = 99; this.gunman = { x: by.x, y: by.y, z: by.z }; }
  private gunman: Point | null = null; private rest = 0;

  /** A spot close by that whoever is shooting can't see, so it can come at them from another side. */
  private hideFrom(g: Game, me: Player, gun: Point) {
    const { p } = g.world.nav(), shut = shutDoors(g.state), eye = { x: gun.x, y: gun.y + 1.6, z: gun.z }; let best: Point | null = null, score = Infinity;
    for (let n = 0, tries = 0; n < 14 && tries < 900; tries++) {
      const q = p[Math.floor(this.rnd() * p.length)], d = flat(q, me); if (d < 3 || d > 14 || Math.abs(q.y - me.y) > 2) continue; n++;
      if (g.world.firstHit(eye, { x: q.x, y: q.y + 1.4, z: q.z }, shut) >= 1) continue;
      const s = d + Math.max(0, 9 - flat(q, gun)) * 2; if (s < score) { score = s; best = q; }
    }
    return best;
  }

  /** Things a careful hunter would spot: a door that was shut, a computer that is working, something gone from a desk, a beam on a wall. */
  private clues(g: Game, me: Player, busy: boolean) {
    const m = g.state, { def } = g.world, eye = eyeOf(me), shut = shutDoors(m), fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw); let found: Point | null = null, sure = 0;
    const sees = (q: Point, range: number) => { const d = flat(me, q); return d < range && Math.abs(q.y - me.y) < 3 && (d < 3 || ((q.x - me.x) * fx + (q.z - me.z) * fz) / d > 0.2) && g.world.firstHit(eye, q, shut) > 0.9; };
    const spot = (at: Point, how: number) => { if (how > sure && this.rnd() < this.wit.wits) { found = at; sure = how; } };
    def.doors.forEach((o, n) => {
      const d = m.doors[n]; if (!d || d.open === !!this.doors[n]) return; const at = { x: o.at[0], y: o.at[1] + 1.2, z: o.at[2] };
      if (!sees(at, 13)) return; this.doors[n] = d.open; if (d.open && !d.broken) spot({ x: at.x + (o.along === "z" ? Math.sign(at.x - me.x) * 2 : 0), y: o.at[1], z: at.z + (o.along === "x" ? Math.sign(at.z - me.z) * 2 : 0) }, 5);
    });
    m.terminals.forEach((t, n) => { if (t.state !== "done" || this.done.has(n)) return; const s = def.terminals[t.spot], at = { x: s.at[0] + Math.sin(s.yaw) * 0.4, y: s.at[1], z: s.at[2] + Math.cos(s.yaw) * 0.4 }; if (sees(at, 13)) { this.done.add(n); spot({ x: at.x, y: at.y - 1.45, z: at.z }, 4); } });
    m.items.forEach((i, k) => { if (flat(me, i) < 6 && !this.things.has(k) && sees({ x: i.x, y: i.y + 0.15, z: i.z }, 6)) this.things.set(k, { x: i.x, y: i.y, z: i.z }); });
    for (const [k, at] of this.things) if (!m.items.has(k) && flat(me, at) < 6 && sees({ x: at.x, y: at.y + 0.15, z: at.z }, 6)) { this.things.delete(k); spot(at, 4.5); }
    m.players.forEach((q) => {
      if (q.monster || q.status !== "up" || !q.light || q.hidden >= 0 || Math.abs(q.y - me.y) > 3 || flat(me, q) > 34) return;
      const a = eyeOf(q), c = Math.cos(q.pitch), r = 16, far = { x: a.x - Math.sin(q.yaw) * c * r, y: a.y + Math.sin(q.pitch) * r, z: a.z - Math.cos(q.yaw) * c * r }, t = Math.max(0, g.world.firstHit(a, far, shut) - 0.02), hit = { x: a.x + (far.x - a.x) * t, y: a.y + (far.y - a.y) * t, z: a.z + (far.z - a.z) * t };
      if (t * r < 13 && sees(hit, 18)) spot({ x: (hit.x + q.x) / 2, y: q.y, z: (hit.z + q.z) / 2 }, 6); // light tells it which way, not exactly where
    });
    if (found && !busy) { this.clue = found; this.sure = sure; this.post = 0; this.wreck = null; this.goTo(found); }
  }

  /** strength: 0 faint to 1 right beside it. The further off, the vaguer. */
  hear(at: Point, strength: number) {
    const sure = 4 + 6 * strength;
    if (this.rest > 0 && strength < 0.55) return; // it has moved off; only something close brings it straight back
    if (this.lost <= 1 || sure < this.sure * 0.8) return;
    this.post = 0;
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
    // The more people have hidden from it, the more lockers it opens and the further from the trail it looks
    const near = BOT.searchNear + Math.min(5, this.habit * 1.5), close = g.world.def.hides.flatMap((h, i) => (Math.hypot(h.at[0] - at.x, h.at[2] - at.z) < near && Math.abs(h.at[1] - at.y) < 2 && i !== this.opened ? [i] : []));
    if (close.length && this.rnd() < Math.min(0.97, BOT.search * this.how.search * this.wit.search + this.habit * 0.16)) this.check = close[Math.floor(this.rnd() * close.length)];
  }

  private opened = -1; // the locker it looked in last
  /** Somewhere to wander when there is nothing to go on. */
  private patrol(g: Game, me: Player) {
    const m = g.state, can = (["exits", "vault"] as const).filter((w) => m[w] === "open"), undone = m.terminals.filter((t) => t.state !== "done"), pick = <T>(l: T[]) => l[Math.floor(this.rnd() * l.length)];
    this.wreck = null;
    if (can.length && this.rnd() < 0.55) { this.wreck = pick(can); const [x, y, z] = g.world.def.generators[this.wreck].at; return { x, y, z: z - 1.6 }; }
    const { p } = g.world.nav(), area = this.area ?? me;
    if (undone.length && this.rnd() < (this.how.post ? 0.75 : 0.4)) {
      this.post = this.how.post * (0.6 + this.rnd() * 0.8);
      const spots = undone.map((t) => g.world.def.terminals[t.spot]).map((s) => ({ x: s.at[0] + Math.sin(s.yaw) * 1.6, y: s.at[1] - 1.45, z: s.at[2] + Math.cos(s.yaw) * 1.6 }));
      return spots.sort((a, b) => flat(a, area) - flat(b, area))[Math.floor(this.rnd() * Math.min(3, spots.length))];
    }
    // A point near the busy part; a few random tries is cheaper than sorting the whole grid
    let best = pick(p);
    for (let n = 0; n < 40 && flat(best, area) > BOT.roam; n++) { const q = pick(p); if (flat(q, area) < flat(best, area)) best = q; }
    return best;
  }

  private asleep: number;
  private get long() { return BOT.burst * this.how.burst * this.wit.burst; }
  think(g: Game, id: string, me: Player): Input {
    const still: Input = { seq: 0, mx: 0, mz: 0, yaw: me.yaw, pitch: 0, buttons: 0 };
    const activity = g.activity;
    if ((this.roam -= DT) <= 0) {
      // Where the noise has been lately; in a silent building, roughly where one of them is
      const up = [...g.state.players.values()].filter((q) => !q.monster && q.status === "up");
      // Of a few noises it heads for the one with the least going on around it: someone alone
      const alone = (l: readonly Point[]) => { let best: Point | undefined, crowd = Infinity; for (let n = 0; n < 3; n++) { const q = l[Math.floor(this.rnd() * l.length)]; if (!q) break; const c = up.filter((o) => flat(o, q) < 10 && Math.abs(o.y - q.y) < 2).length || 9; if (c < crowd) { crowd = c; best = q; } } return best; };
      const at = alone(activity.length ? activity : up);
      if (at) this.area = { x: (Math.floor(at.x / BOT.cell) + 0.5) * BOT.cell, y: at.y, z: (Math.floor(at.z / BOT.cell) + 0.5) * BOT.cell };
      activity.length = 0; this.roam = this.wit.district;
    }
    if ((this.asleep -= DT) > 0 || me.stunned) return still;
    const m = g.state, fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), shut = shutDoors(m);
    // Eyes: standing people first, then anyone on the floor
    let prey: Player | null = null, key = "", far = Infinity;
    m.players.forEach((q, k) => {
      if (k === id || q.monster || (q.status !== "up" && q.status !== "down")) return;
      let company = 0; m.players.forEach((o) => { if (o !== q && !o.monster && o.status === "up" && flat(o, q) < 8 && Math.abs(o.y - q.y) < 2) company++; });
      const d = flat(me, q) + (q.status === "down" ? 100 : 0) + company * 9 - (k === this.prey ? 3 : 0); // someone on their own is worth a longer walk
      if (d >= far || !g.canSee(me, q, this.wit.see)) return;
      prey = q; key = k; far = d;
    });
    const target = prey as Player | null, had = this.lost === 0;
    this.seen = target ? this.seen + DT : 0; this.lost = target ? 0 : this.lost + DT; this.sure -= DT; this.cool -= DT;
    if (target) { this.clue = { x: target.x, y: target.y, z: target.z }; this.sure = BOT.forget * this.how.forget * this.wit.forget; if (key !== this.prey) { this.trail = 0; this.patience = this.how.follow * (0.6 + this.rnd() * 0.8); } this.prey = key; this.check = -1; this.post = 0; this.searches = 0; this.run = { x: target.vx, y: 0, z: target.vz }; }
    this.rest = target ? 0 : this.rest - DT;
    if (!target && this.lost >= 6 && this.lost - DT < 6 && this.prey && this.check < 0) {
      // Lost them for good: it goes and prowls another part of the building for a while
      this.rest = this.wit.rest * (0.7 + this.rnd() * 0.6); this.prey = ""; this.sure = 0; this.clue = null; this.goal = null; const { p } = g.world.nav(); let best = p[0];
      for (let n = 0; n < 12; n++) { const q = p[Math.floor(this.rnd() * p.length)]; if (Math.abs(flat(q, me) - 45) < Math.abs(flat(best, me) - 45)) best = q; } this.area = { ...best }; this.roam = Math.max(this.roam, this.rest);
    }
    this.angry -= DT; this.cover -= DT; this.hurt = Math.max(0, this.hurt - DT * 6);
    if ((this.notice -= DT) <= 0) { this.notice = 0.5; this.clues(g, me, !!target || this.sure > 5 || this.check >= 0 || this.rest > 0); }
    // Enough lead in it, and the gun is not right in front: get out of the line of fire and come round
    if (this.gunman && this.hurt > 14 && this.cover < -6 && flat(me, this.gunman) > 4.5 && this.wit.wits > 0.2) { const q = this.hideFrom(g, me, this.gunman); this.hurt = 0; if (q) { this.cover = 4; this.goTo(q); this.wreck = null; this.check = -1; } }
    // A stalker trails someone who has not noticed it, and strikes when they are busy, close, looking straight at it, or its patience runs out
    let trailing = false;
    if (target && this.how.follow && this.angry <= 0 && this.trail < this.patience) {
      const d = flat(me, target), looks = ((me.x - target.x) * -Math.sin(target.yaw) + (me.z - target.z) * -Math.cos(target.yaw)) / (d || 1) > 0.8;
      this.trail += DT * (looks && d < 14 ? 4 : 1); trailing = d > 4.2 && !target.using && target.status === "up"; if (!trailing) this.trail = 99;
    } else if (!target && this.lost > 12) this.trail = 0;
    const chasing = !!target && this.seen > this.wit.react && !trailing && this.cover <= 0, sameFloor = target ? Math.abs(target.y - me.y) < 0.8 : false;

    // It saw them climb in, or it has lost them and thinks a locker worth a look
    const gone = m.players.get(this.prey);
    if (gone && gone.hidden >= 0 && g.watched(this.prey)) { this.check = gone.hidden; this.prey = ""; }
    else if (had && !target) {
      // The moment it loses sight of them: a locker, or a guess at where they were running to
      this.consider(g); const v = Math.hypot(this.run.x, this.run.z);
      if (this.check < 0 && this.clue && v > 2 && this.rnd() < this.how.guess * this.wit.wits) {
        const reach = this.how.guess >= 1 ? 13 : 8, q = g.world.nearest({ x: this.clue.x + (this.run.x / v) * reach, y: this.clue.y, z: this.clue.z + (this.run.z / v) * reach }), at = g.world.nav().p[q];
        if (at && Math.abs(at.y - this.clue.y) < 2) { this.clue = { ...at }; this.sure += 2; this.goTo(this.clue); }
      }
    }

    // Choose somewhere to go
    let to: Point | null = null, buttons = 0, face: Point | null = null;
    const hide = this.check >= 0 && !target ? g.world.def.hides[this.check] : null;
    if (this.cover > 0 && this.goal) { if (this.replan && this.cool <= 0) { this.path = this.route(g, me, this.goal); this.replan = false; this.cool = BOT.pathEvery; } while (this.path.length && flat(me, this.path[0]) < 0.55) this.path.shift(); to = this.path[0] ?? null; if (!to) { this.cover = Math.min(this.cover, 0.8); if (this.cover < 0.1) { this.goal = null; this.sure = 6; if (this.gunman) this.clue = { ...this.gunman }; } } }
    else if (trailing && target) { this.goal = null; this.path = []; this.wreck = null; const d = flat(me, target); face = target; to = d > 9.5 && sameFloor ? target : null; if (!sameFloor) { this.goTo(target); } }
    else if (chasing && sameFloor && this.dodge <= 0) { to = target!; this.path = []; this.goal = null; this.wreck = null; }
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
          if (Math.abs(Math.atan2(Math.sin(Math.atan2(me.x - face.x, me.z - face.z) - me.yaw), Math.cos(Math.atan2(me.x - face.x, me.z - face.z) - me.yaw))) < 0.3 && me.cooldown === 0) { buttons |= USE; this.opened = this.check; this.check = -1; this.goal = null; this.sure = 0; if (++this.searches <= Math.min(3, this.habit >> 1)) this.consider(g); else this.searches = 0; }
        }
        else if (this.wreck && m[this.wreck] === "open") buttons |= USE;
        else {
          if (this.post > 0) { this.post -= DT; this.bored = 0; if (this.how.post && !me.sneakWait) buttons |= SNEAK; return { ...still, buttons, yaw: me.yaw + Math.sin(m.tick / 70) * 0.012 }; } // waiting, quite still, for someone to come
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
    if (me.cooldown === Math.round(MONSTER.hitCooldown * 10) && this.gloat < -1) this.gloat = this.wit.afterHit;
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
    if (run) { buttons |= SPRINT; if ((this.wind -= DT) <= 0) this.wind = -BOT.breather * this.wit.breather; } else this.wind = this.wind < 0 ? (this.wind + DT >= 0 ? this.long : this.wind + DT) : Math.min(this.long, this.wind + DT * 0.5);
    if (this.gloat > 0) return { ...still, yaw };
    if (!chasing && this.sure > 0 && !me.sneakWait && this.rnd() < 0.004) buttons |= SNEAK;
    // Now and then, when it has a lead, it puts the lights out
    if (this.sure > 0 && !me.powers[2] && this.rnd() < DT / BOT.blackoutEvery) buttons |= GEAR;
    if (this.cover > 0 && to && this.wind > 0) buttons |= SPRINT;
    const go = to && (facing || Math.abs(off) < 1.2) && !(chasing && d < 1.1) ? 1 : 0, dodge = this.dodge > 0 && to ? this.side : 0;
    // Under fire it weaves instead of running in a straight line
    const weave = !dodge && go && chasing && this.angry > 0 && d > 5 && this.wit.wits > 0.2 && target!.hands ? Math.sign(Math.sin(m.tick / 17)) * 0.7 : 0;
    return { seq: 0, mx: dodge || weave, mz: dodge ? 0.35 : go, yaw, pitch: 0, buttons };
  }
}
