// Computer-played looters. They only know what they have seen or heard themselves: rooms they walked into, computers they came near, a monster in sight.
import { gear, hasRoom, list } from "./bag.ts";
import { AMMO_KINDS, CARDS, WEAPONS } from "./items.ts";
import { eyeOf, shutDoors, usable, type Game } from "./match.ts";
import type { Spot } from "./maps/types.ts";
import { AIM, FIRE, HEAL, RELOAD, SPRINT, SWAP, USE, type Input } from "./sim.ts";
import type { Player } from "./state.ts";
import { aboard, atLift } from "./hunted.ts";
import { CREW, MATE, MATES, PAWNS, TICK, type MateKind, type PawnKind } from "./tuning.ts";
import { enters, toSolid, type Point } from "./world.ts";

const flat = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const far3 = (a: Point, b: Point) => Math.hypot(a.x - b.x, (a.y - b.y) * 3, a.z - b.z);
const front = (s: { at: Spot; yaw: number }): Point => ({ x: s.at[0] + Math.sin(s.yaw) * 0.9, y: s.at[1] - 1.45, z: s.at[2] + Math.cos(s.yaw) * 0.9 });
const near2 = (s: { at: Spot; yaw: number }): Point => ({ x: s.at[0] + Math.sin(s.yaw) * 0.9, y: s.at[1], z: s.at[2] + Math.cos(s.yaw) * 0.9 });

type Goal = { kind: "room" | "computer" | "item" | "save" | "exit" | "flee" | "hide" | "follow" | "ask" | "repair" | "guard" | "lift"; at: Point; key: string };

export class Mate {
  kind!: MateKind; private how!: (typeof MATES)[MateKind];
  /** 0 clumsy to 1 sharp: aim, reactions, puzzles. */
  skill = 0.5;
  private goal: Goal | null = null; private path: Point[] = [];
  private seen = new Set<string>(); private known = new Set<number>(); private skip = new Set<string>(); private locked = new Set<number>();
  private held = 0; private puzzle = 0; private hp = 100; private hit = -1e9; private threat = -1e9; private hidden = 0; private was: Point = { x: 0, y: 0, z: 0 }; private checked = 0;
  private sees = false; private noticed = -1; private cards = ""; private talked = new Map<string, number>(); private asked = new Map<string, number>(); private askUntil = 0; private replan = 0; private phase = 0; private opened = -1; private rest = 0; // when it is ready for another puzzle
  private foe = ""; private met = 0; private left = 0; private job = ""; // Hunted: the pawn it is fighting and since when, and since when a job has been left lying

  constructor(private rnd: () => number) { this.fresh(); }
  /** A new round: a new character, and nothing learned yet. */
  fresh(kind?: MateKind, skill = this.rnd()) {
    const all = Object.keys(MATES) as MateKind[]; this.kind = kind ?? all[Math.floor(this.rnd() * all.length)]; this.how = MATES[this.kind]; this.skill = skill;
    this.goal = null; this.path = []; for (const s of [this.seen, this.known, this.skip, this.locked, this.talked, this.asked]) s.clear();
    this.held = this.puzzle = this.hidden = this.checked = this.askUntil = this.replan = this.rest = 0; this.hp = 100; this.hit = this.threat = -1e9; this.sees = false; this.noticed = this.opened = -1; this.cards = ""; this.phase = Math.floor(this.rnd() * 30); this.foe = this.job = ""; this.met = this.left = 0;
  }

  /** Someone asked it to come along, said yes to its own request, or sent it off. Returns whether it agrees. */
  told(g: Game, id: string, p: Player, by: string) {
    if (p.follow === by) { p.follow = ""; this.goal = null; this.asked.set(by, g.state.tick); this.say(g, id, "Okay, I'll look around", 0); return true; }
    const yes = p.asks === by || this.rnd() < this.how.agrees; p.asks = "";
    if (yes) { p.follow = by; this.goal = null; this.say(g, id, "Right behind you", 0); }
    return yes;
  }
  /** Only the helpful ones speak. Followers just ask to come along. */
  private say(g: Game, id: string, text: string, every: number, always = false) {
    const t = g.state.tick; if (!always && !this.how.talks) return;
    if (every && t - (this.talked.get(text) ?? -1e9) < every * TICK) return;
    if (every && t - (this.talked.get("") ?? -1e9) < MATE.quiet * TICK) return;
    this.talked.set(text, t); this.talked.set("", t); g.say(id, text);
  }

  private go(g: Game, p: Player, goal: Goal) {
    const w = g.world, no = [...this.locked].map((d) => w.doors[d]); this.goal = goal; // doors found locked are remembered and walked round
    this.path = w.path(p, goal.at, no.length ? (q) => !no.some((s) => q.x > s.x0 - 0.45 && q.x < s.x1 + 0.45 && q.z > s.z0 - 0.45 && q.z < s.z1 + 0.45 && q.y > s.y0 - 1 && q.y < s.y1) : undefined);
    this.was = { x: p.x, y: p.y, z: p.z }; this.checked = 0; this.opened = -1;
    if (!this.path.length && flat(p, goal.at) > 2) { this.skip.add(goal.key); this.goal = null; }
  }

  /** Where to run: somewhere away from it, better still out of its sight. */
  private escape(g: Game, p: Player, from: Point) {
    const { p: nodes } = g.world.nav(), shut = shutDoors(g.state), eye = { x: from.x, y: from.y + 1.7, z: from.z }; let best: Point | null = null, score = -1e9;
    for (let k = 0, tries = 0; k < 16 && tries < 2500; tries++) {
      const q = nodes[Math.floor(this.rnd() * nodes.length)], d = flat(p, q); if (d < 10 || d > 30 || Math.abs(q.y - p.y) > 2) continue; k++;
      const toward = ((q.x - p.x) * (from.x - p.x) + (q.z - p.z) * (from.z - p.z)) / (d * (flat(p, from) || 1));
      const s = flat(q, from) - toward * 20 + (g.world.firstHit({ x: q.x, y: q.y + 1.6, z: q.z }, eye, shut) === 1 ? 0 : 15); if (s > score) { score = s; best = q; }
    }
    return best;
  }

  /** Waiting in the hall: turns to whoever comes close. */
  idle(g: Game, p: Player): Input {
    let to: Player | null = null, far = 5; g.state.players.forEach((q) => { const d = flat(p, q); if (!q.bot && d < far) { far = d; to = q; } });
    const q = to as Player | null; return { seq: 0, mx: 0, mz: 0, yaw: q ? Math.atan2(p.x - q.x, p.z - q.z) : p.yaw, pitch: 0, buttons: 0 };
  }

  think(g: Game, id: string, p: Player): Input {
    const m = g.state, w = g.world, { def } = w, t = m.tick, { how, rnd } = this, turn = (t + this.phase) % 30; // the costly looks are spread out, so bots never all think in the same tick
    const i: Input = { seq: 0, mx: 0, mz: 0, yaw: p.yaw, pitch: 0, buttons: 0, at: t };
    const press = (b: number) => { if (t - this.held >= 20) { i.buttons |= b; this.held = t; } };
    const face = (q: Point) => { i.yaw = Math.atan2(p.x - q.x, p.z - q.z); };
    const clear = (a: Player | Point, b: Point) => w.firstHit(eyeOf(p), b, shutDoors(m)) === 1 && !!a;
    let hunter: Player | null = null; m.players.forEach((q) => { if (q.monster) hunter = q; }); const beast = hunter as Player | null;

    if (p.status === "down") { // crawls towards help
      p.asks = ""; let mate: Player | null = null; m.players.forEach((q) => { if (!q.monster && q.status === "up" && (!mate || flat(p, q) < flat(p, mate))) mate = q; });
      if (mate && flat(p, mate) > 1.5) { face(mate); i.mz = 1; } return i;
    }
    if (p.hp < this.hp) this.hit = t; this.hp = p.hp;
    if (p.hidden >= 0) { if (t > this.hidden) press(USE); return i; }

    const d = beast ? flat(p, beast) : 99;
    if (turn % 5 === 0) {
      const ahead = beast ? ((beast.x - p.x) * -Math.sin(p.yaw) + (beast.z - p.z) * -Math.cos(p.yaw)) / (d || 1) : 0;
      const now = !!beast && beast.status === "up" && !beast.vanished && d < MATE.sees && Math.abs(beast.y - p.y) < 3 && (d < 6 || ahead > 0 || this.sees) && clear(p, eyeOf(beast));
      if (!now) this.noticed = -1; else if (this.noticed < 0) this.noticed = t;
      this.sees = now && t - this.noticed >= (0.7 - 0.5 * this.skill) * TICK;
    }
    const sees = this.sees && !!beast && beast.status === "up";
    if (sees || t - this.hit < 2) this.threat = t;
    const chased = t - this.threat < how.nerves * TICK;
    if (sees) this.say(g, id, d < 9 ? "It's here, run!" : "I see it, careful", 14);

    // Someone to stay with, for as long as they are still in the building
    let boss = p.follow ? m.players.get(p.follow) ?? null : null;
    if (p.follow && (!boss || boss.monster || (boss.status !== "up" && boss.status !== "down"))) { p.follow = ""; boss = null; }

    const foe = g.hunted ? this.pawn(g, p, turn) : null;
    if (p.using[0] === "t") {
      if (foe && flat(p, foe) < 5) { i.mz = -1; return i; }
      if (sees && d < 8) { i.mz = -1; return i; } // drops it and backs off
      if (g.hunted) { // the same work a person does, only slower
        const term = m.terminals[Number(p.using.slice(1))], power = term.kind === "power"; if (!this.puzzle) { this.puzzle = t + Math.round((power ? 18 - 8 * this.skill : (42 - 16 * this.skill) * (1 - term.step / 7)) * TICK); this.say(g, id, power ? "I'll get the power" : "I'm on the computer, cover me", 20); }
        else if (t >= this.puzzle) { const ok = power || rnd() > 0.3 - 0.22 * this.skill; this.puzzle = ok ? 0 : t + 8 * TICK; if (ok) this.goal = null; g.crack(id, ok); }
        return i;
      }
      if (!this.puzzle) { this.puzzle = t + Math.round((40 - 16 * this.skill + rnd() * 4) * TICK); this.say(g, id, "Working on this computer", 40); }
      else if (t >= this.puzzle) { const ok = rnd() > 0.3 - 0.22 * this.skill; this.puzzle = 0; this.goal = null; this.rest = t + (MATE.rest[0] + MATE.rest[1] * (1 - this.skill)) * TICK; g.crack(id, ok); this.say(g, id, ok ? "Got this computer working" : "I messed that one up", 5); }
      return i;
    }
    this.puzzle = 0;
    if (t % (90 * TICK) === 0) for (const key of this.skip) if (key[0] === "t" || key[0] === "x") this.skip.delete(key); // tries again later
    if (p.using) { if (foe && p.using[0] === "x" && flat(p, foe) < 3) return i; if (this.goal?.kind === "save" || p.using[0] === "x") i.buttons |= USE; return i; } // bandaging or saving: holds still
    if (p.cards !== this.cards) { // a new card opens doors it gave up on, and the rooms behind them
      const got = list(p.cards).find((c) => !list(this.cards).includes(c)); this.cards = p.cards; this.locked.clear(); this.skip.clear();
      if (got) this.say(g, id, `Found a ${CARDS[got].name.toLowerCase()}`, 5);
    }

    if (turn === 15) for (const n of this.locked) { const o = m.doors[n]; if (!o.lock && !o.bar && !o.jam) { this.locked.delete(n); this.skip.clear(); } } // someone got it open
    // Notices: rooms walked into, computers heard or seen
    if (turn === 0) {
      for (const r of def.rooms) if (p.x > r.area[0] && p.x < r.area[1] && p.z > r.area[2] && p.z < r.area[3] && Math.abs(p.y - r.y) < 2) this.seen.add(`${r.name}|${r.area[0]}|${r.area[2]}|${r.y}`);
      m.terminals.forEach((term, k) => { if (this.known.has(k)) return; const at = front(def.terminals[term.spot]), far = far3(p, at); if (far < MATE.hears || (far < 40 && Math.abs(at.y - p.y) < 2 && clear(p, { ...at, y: at.y + 1.45 }))) this.known.add(k); });
    }

    const mag = p.hands ? p.mags[p.hands === "primary" ? 0 : 1] : 0;
    if (foe && !(m.lift === "here" && this.goal?.kind === "lift")) return this.fight(g, id, p, foe, i, press, face);
    if (chased && beast && m.lift !== "here") {
      if (p.asks) p.asks = "";
      const gun = p.hands ? WEAPONS[p[p.hands as "primary"]] : null, spare = gun ? p.ammo[AMMO_KINDS.indexOf(gun.ammo)] : 0;
      if (!p.hands && (p.primary || p.secondary)) press(SWAP);
      // Stands and shoots at first; once hit or cornered, runs. A fallen friend makes most of them braver, to draw it off
      let brave: boolean = how.brave; if (how.saves > 10 && how.shoots) m.players.forEach((q) => { if (q.status === "down" && flat(p, q) < how.shoots) brave = true; });
      if (sees && d < how.shoots && d > 3 && mag && (t - this.hit > 4 * TICK || (brave && p.hp > 45))) {
        face(beast); const off = 0.13 - 0.1 * this.skill; i.yaw += Math.sin(t / 7 + this.phase) * off; i.pitch = Math.atan2(beast.y + 1.3 - eyeOf(p).y, d) + Math.sin(t / 11) * off * 0.5;
        i.buttons |= AIM | (t % 30 < 15 ? FIRE : 0); i.mz = d < 7 ? -1 : 0; this.goal = null; return i;
      }
      if (gun && !mag && spare && !p.reloading) press(RELOAD);
      if (!sees && t - this.threat > 2 * TICK && this.goal?.kind !== "hide" && turn === 10) {
        const h = def.hides.findIndex((x, k) => Math.abs(x.at[1] - p.y) < 1.5 && Math.hypot(x.at[0] - p.x, x.at[2] - p.z) < 6 && !this.skip.has(`h${k}`));
        if (h >= 0) { this.skip.add(`h${h}`); if (rnd() < how.hides) this.go(g, p, { kind: "hide", at: near2(def.hides[h]), key: `h${h}` }); }
      }
      if (this.goal?.kind !== "flee" && this.goal?.kind !== "hide" && turn % 10 === 0) { const to = this.escape(g, p, beast); if (to) this.go(g, p, { kind: "flee", at: to, key: "flee" }); }
    } else {
      if (this.goal?.kind === "flee") this.goal = null;
      if (p.hp < 70 && p.bandages + p.medkits > 0) press(HEAL);
      if (!p.hands && (p.primary || p.secondary)) press(SWAP);
      if (p.hands && !mag && !p.reloading && t % 120 === 0) press(RELOAD);
      if (turn === 0) this.choose(g, id, p, boss); if (g.hunted && !this.goal) { i.yaw = p.yaw + Math.sin(t / 50 + this.phase) * 0.02; return i; }
      if (this.goal?.kind === "ask") { // walks up, asks, and takes silence or walking off as a no
        const q = m.players.get(this.goal.key.slice(1)), far = q ? flat(p, q) : 99;
        if (!q || q.status !== "up" || (p.asks ? t > this.askUntil || far > 9 : far > 14)) { p.asks = ""; this.goal = null; return i; }
        face(q);
        if (far > 2.6) { if (turn % 15 === 0) this.path = w.path(p, q).slice(1); const n = this.path[0]; while (this.path.length && flat(p, this.path[0]) < 0.5) this.path.shift(); if (n) face(n); i.mz = 1; }
        else if (!p.asks) { p.asks = this.goal.key.slice(1); this.askUntil = t + MATE.asks * TICK; this.say(g, id, "Can I come with you?", 0, true); }
        return i;
      }
    }

    const goal = this.goal; if (!goal) return i;
    if (goal.kind === "lift" && !m.lift && atLift(toSolid(def.gates.exits[m.exit]), p)) { if (t - this.left > CREW.patience * TICK) press(USE); return i; } // people get to call it first
    if (goal.kind === "guard" && flat(p, goal.at) < 0.9) { if (m.mode === "zombies") { i.yaw = p.yaw + Math.sin(t / 60 + this.phase) * 0.03; return i; } const c = g.hunted!.front; i.yaw = Math.atan2(c.x - p.x, c.z - p.z) + Math.sin(t / 70 + this.phase) * 1.1; return i; } // back to the computer, watching the room
    if (goal.kind === "follow" && boss) {
      goal.at = { x: boss.x, y: boss.y, z: boss.z }; const far = flat(p, boss);
      if (far < MATE.behind && Math.abs(boss.y - p.y) < 1.5) { this.path = []; if (far > 1) face({ x: p.x * 2 - boss.x, y: 0, z: p.z * 2 - boss.z }); this.goal = null; return i; } // looks the other way, to watch their back
      if (t > this.replan) { this.replan = t + TICK; this.go(g, p, goal); if (!this.goal) return i; }
      if (far > 9) i.buttons |= SPRINT;
    }
    while (this.path.length && flat(p, this.path[0]) < 0.5) this.path.shift();
    const next = this.path[0] ?? goal.at, left = flat(p, goal.at);
    const arrive = goal.kind === "item" || goal.kind === "save" ? 1.5 : goal.kind === "room" ? 1.6 : goal.kind === "follow" ? MATE.behind : (goal.kind === "computer" || goal.kind === "hide") && this.path.length < 2 ? 1.4 : 0.6;
    if (left > arrive || Math.abs(goal.at.y - p.y) > 1.5) {
      face(next); i.mz = 1;
      if (goal.kind === "flee" || goal.kind === "save" || (goal.kind === "exit" && t % (20 * TICK) < 6 * TICK) || goal.kind === "lift" || goal.kind === "repair") i.buttons |= SPRINT;
      // A shut door on the way
      const dx = next.x - p.x, dz = next.z - p.z, len = Math.hypot(dx, dz) || 1, ahead = { x: p.x + (dx / len) * 1.2, y: p.y + 1, z: p.z + (dz / len) * 1.2 };
      const door = t % 3 ? this.opened : w.doors.findIndex((s, k) => !m.doors[k].open && enters(s, { x: p.x, y: p.y + 1, z: p.z }, ahead) >= 0); this.opened = door;
      if (door >= 0 && !m.doors[door].open) {
        const { lock, bar, jam } = m.doors[door];
        if (bar || jam || (lock && !list(p.cards).includes(lock) && !gear(p).has("lockpick"))) { this.locked.add(door); if (CARDS[lock]) this.say(g, id, `We need a ${CARDS[lock].name.toLowerCase()} for this door`, 60); this.goal = null; } // picks again, going round it
        else { const u = usable(m, p); if (u?.kind === "door") press(USE); }
      }
      if (++this.checked > 4 * TICK) { if (flat(p, this.was) < 1) { this.skip.add(goal.key); this.goal = null; } this.was = { x: p.x, y: p.y, z: p.z }; this.checked = 0; }
      // Room centres under furniture can't be stood on
      if (goal.kind === "room" && !this.path.length && left < 3) { this.seen.add(goal.key); this.goal = null; }
    } else if (goal.kind === "computer") {
      const k = Number(goal.key.slice(1)), spot = def.terminals[m.terminals[k].spot];
      if (m.terminals[k].state !== "locked") this.goal = null;
      else { face({ x: spot.at[0], y: p.y, z: spot.at[2] }); if (usable(m, p)?.kind === "terminal") press(USE); else i.mz = 0.4; }
      if (++this.checked > 6 * TICK) { this.skip.add(goal.key); this.goal = null; }
    } else if (goal.kind === "repair") {
      const s = def.terminals[Number(goal.key.slice(1))]; face({ x: s.at[0], y: p.y, z: s.at[2] }); if (m.stage !== "repair") this.goal = null; else if (usable(m, p)?.kind === "repair") i.buttons |= USE; else i.mz = 0.4;
      if (++this.checked > 8 * TICK) this.goal = null;
    } else if (goal.kind === "lift") { if (!m.lift || m.lift === "called") face({ x: def.gates.exits[m.exit].c[0], y: p.y, z: def.gates.exits[m.exit].c[2] });
    } else if (goal.kind === "item") {
      face(goal.at); if (usable(m, p)?.kind === "item") press(USE);
      if (t - this.held === 0 || !m.items.has(goal.key) || ++this.checked > 3 * TICK) { this.skip.add(goal.key); this.goal = null; }
    } else if (goal.kind === "save") {
      const q = m.players.get(goal.key.slice(1)); face(q ?? goal.at); press(USE); if (q?.status !== "down" || ++this.checked > 9 * TICK) { if (q?.status === "down") this.skip.add(goal.key); this.goal = null; }
    } else if (goal.kind === "hide") {
      const h = def.hides[Number(goal.key.slice(1))]; face({ x: h.at[0], y: p.y, z: h.at[2] });
      if (usable(m, p)?.kind === "hide") press(USE);
      this.hidden = t + Math.round((8 + rnd() * 12) * TICK); if (t - this.held === 0 || ++this.checked > 3 * TICK) this.goal = null;
    } else { this.seen.add(goal.key); this.goal = null; }
    return i;
  }

  /** What to do next when nothing is after it. Twice a second. */
  private choose(g: Game, id: string, p: Player, boss: Player | null) {
    const m = g.state, w = g.world, { def } = w, { how, rnd } = this, t = m.tick, shut = shutDoors(m), kind = () => this.goal?.kind, idle = () => !this.goal || kind() === "room" || kind() === "follow" || kind() === "guard";
    const within = (q: Point) => !boss || flat(q, boss) < MATE.leash; // while following, only bothers with things close to who it follows
    if (kind() !== "save" && (m.mode === "zombies" || p.medkits > 0 || p.bandages >= 2)) {
      let who = "", far: number = how.saves; m.players.forEach((q, k) => { if (q.monster || q.status !== "down" || this.skip.has(`s${k}`)) return; const d = flat(p, q); if (d < far && Math.abs(q.y - p.y) < 2) { far = d; who = k; } });
      const q = who && m.players.get(who); if (q) { p.asks = ""; this.go(g, p, { kind: "save", at: { x: q.x, y: q.y, z: q.z }, key: `s${who}` }); this.say(g, id, "Hang on, I'm coming", 10); }
    }
    if (kind() === "save" || kind() === "ask") return;
    // Something worth taking close by
    if (idle()) {
      const eye = eyeOf(p); let key = "", far: number = how.loots;
      m.items.forEach((x, k) => {
        const d = Math.hypot(x.x - p.x, x.z - p.z) * (how.brave && WEAPONS[x.kind] ? 0.6 : 1); if (d >= far || this.skip.has(k) || Math.abs(x.y - p.y) > 1.9 || !within(x) || !hasRoom(p, x.kind)) return;
        if (g.hunted && !this.needs(p, x.kind)) return; // the good finds are for the people
        const gun = WEAPONS[x.kind]; if (gun && p[gun.slot]) return; // one of each is enough
        if (x.kind.startsWith("card:") && list(p.cards).includes(x.kind.slice(5))) return;
        if (w.firstHit(eye, { x: x.x, y: x.y + 0.2, z: x.z }, shut) === 1) { far = d; key = k; }
      });
      const x = key && m.items.get(key); if (x) this.go(g, p, { kind: "item", at: { x: x.x, y: p.y, z: x.z }, key });
    }
    if (g.hunted && this.team(g, id, p, boss)) return;
    if (!g.hunted && idle() && m.exits !== "open" && t > this.rest) { // a computer it knows of beats wandering
      const open = [...this.known].filter((k) => m.terminals[k].state === "locked" && !this.skip.has(`t${k}`)).map((k) => ({ k, at: front(def.terminals[m.terminals[k].spot]) })).filter((o) => within(o.at)).sort((a, b) => far3(p, a.at) - far3(p, b.at))[0];
      if (open) this.go(g, p, { kind: "computer", at: open.at, key: `t${open.k}` });
    }
    if (boss) { if (!this.goal || kind() === "room") if (flat(p, boss) > MATE.behind || Math.abs(boss.y - p.y) > 1.5) this.goal = { kind: "follow", at: { x: boss.x, y: boss.y, z: boss.z }, key: "follow" }; return; }
    if (idle() && m.exits === "open") {
      const out = def.exitAreas.map(([x0, x1, z0, z1], k) => ({ k, at: { x: (x0 + x1) / 2, y: 0, z: (z0 + z1) / 2 } })).filter((o) => !this.skip.has(`x${o.k}`)).sort((a, b) => flat(p, a.at) - flat(p, b.at))[0];
      if (out) { this.go(g, p, { kind: "exit", at: out.at, key: `x${out.k}` }); this.say(g, id, "Exits are open, let's go!", 60); }
    }
    // Would like company, but always asks first and never keeps asking
    if (idle() && how.asks && m.exits !== "open" && m.stage !== "upload" && m.stage !== "repair") m.players.forEach((q, k) => {
      if (!idle() || q.bot || q.monster || q.status !== "up" || q.hidden >= 0 || q.using || Math.abs(q.y - p.y) > 1.5 || flat(p, q) > 8 || t - (this.asked.get(k) ?? -1e9) < how.asks * TICK || !g.mayAsk(k) || w.firstHit(eyeOf(p), eyeOf(q), shut) < 1) return;
      this.asked.set(k, t); this.path = []; this.goal = { kind: "ask", at: { x: q.x, y: q.y, z: q.z }, key: `a${k}` };
    });
    if (!this.goal && !g.hunted) {
      const all = def.rooms.filter((r) => r.kind !== "crawl" && r.kind !== "shaft" && r.kind !== "vault").map((r) => ({ key: `${r.name}|${r.area[0]}|${r.area[2]}|${r.y}`, at: { x: (r.area[0] + r.area[1]) / 2, y: r.y, z: (r.area[2] + r.area[3]) / 2 } }));
      let next = all.filter((r) => !this.seen.has(r.key) && !this.skip.has(r.key)); if (!next.length) { this.seen.clear(); this.skip.clear(); next = all; } // seen it all: starts over
      next = next.sort((a, b) => far3(p, a.at) - far3(p, b.at)).slice(0, 6); const r = next[Math.floor(rnd() * next.length)]; this.go(g, p, { kind: "room", at: r.at, key: r.key });
    }
  }

  // ---- Hunted: everyone is on the same side, whatever their character

  private needs(p: Player, kind: string) { const gun = p.hands ? WEAPONS[p[p.hands as "primary"]] : null; return (kind === "bandage" && p.bandages < 3) || (!!gun && kind === `ammo:${gun.ammo}` && p.ammo[AMMO_KINDS.indexOf(gun.ammo)] < 40); }
  /** The nearest pawn it can see, once it has had time to notice it. */
  private pawn(g: Game, p: Player, turn: number) {
    const m = g.state;
    if (turn % 6 === 1) {
      const eye = eyeOf(p), shut = shutDoors(m); let best = "", far: number = CREW.shoots;
      m.pawns.forEach((q, k) => { if (!q.hp) return; const K = PAWNS[q.kind as PawnKind], d = flat(p, q); if (d >= far || Math.abs(q.y - p.y) > 2.5 || (d > 5 && ((q.x - p.x) * -Math.sin(p.yaw) + (q.z - p.z) * -Math.cos(p.yaw)) / d < -0.2) || g.world.firstHit(eye, { x: q.x, y: q.y + K.height * 0.6, z: q.z }, shut) < 1) return; far = d; best = k; });
      if (best !== this.foe) { if (!this.foe) this.met = m.tick; this.foe = best; }
    }
    const q = this.foe ? m.pawns.get(this.foe) : null; return q?.hp && m.tick - this.met > (0.8 - 0.5 * this.skill) * TICK ? q : null;
  }
  /** Stands its ground, gives way when they get close, never shoots through a friend. */
  private fight(g: Game, id: string, p: Player, foe: { x: number; y: number; z: number; kind: string }, i: Input, press: (b: number) => void, face: (q: Point) => void) {
    const m = g.state, t = m.tick, K = PAWNS[foe.kind as PawnKind], d = flat(p, foe), dx = (foe.x - p.x) / (d || 1), dz = (foe.z - p.z) / (d || 1); let block = false; if (p.asks) p.asks = "";
    m.players.forEach((q) => { if (q === p || q.monster || q.status !== "up") return; const ox = q.x - p.x, oz = q.z - p.z, along = ox * dx + oz * dz; if (along > 0 && along < d + 1.5 && Math.abs(ox * dz - oz * dx) < 0.8) block = true; });
    face(foe); const slot = p.hands === "primary" ? 0 : 1, gun = p.hands ? WEAPONS[p[p.hands as "primary"]] : null, spare = gun ? p.ammo[AMMO_KINDS.indexOf(gun.ammo)] : 0, off = 0.1 - 0.075 * this.skill;
    if (!p.hands && (p.primary || p.secondary)) press(SWAP); else if (gun && !p.mags[slot] && !p.reloading) press(spare ? RELOAD : SWAP); // out of rounds: the other gun
    i.yaw += Math.sin(t / 7 + this.phase) * off; i.pitch = Math.atan2(foe.y + K.height * 0.6 - eyeOf(p).y, d) + Math.sin(t / 11) * off * 0.4;
    if (gun && p.mags[slot] && !block) i.buttons |= (d > 5 ? AIM : 0) | (t % 26 < 13 ? FIRE : 0);
    i.mz = d < (foe.kind === "giant" ? 9 : foe.kind === "brute" ? 6 : 3.2) ? -1 : 0; i.mx = block ? (this.phase % 2 ? 1 : -1) : 0; this.say(g, id, foe.kind === "giant" ? "The giant! Run!" : foe.kind === "brute" ? "Big one, keep back!" : foe.kind === "screamer" ? "Shoot the screamer!" : "They're coming!", 25); return i;
  }
  /** What the team needs next. People come first at every job; a bot only steps in when nobody does. */
  private team(g: Game, id: string, p: Player, boss: Player | null): boolean {
    const m = g.state, w = g.world, { def } = w, t = m.tick, kind = this.goal?.kind; if (kind === "item" || kind === "computer") return true;
    if (m.mode === "zombies") { // stays around the nearest person, and never spends anything
      if (boss) return false; let at = g.hunted!.front, far = Infinity; m.players.forEach((q) => { if (!q.bot && q.status === "up" && flat(p, q) < far) { far = flat(p, q); at = { x: q.x, y: q.y, z: q.z }; } });
      if (kind !== "guard" || flat(this.goal!.at, at) > 9) { const { p: grid } = w.nav(), shut = shutDoors(m); for (let n = 0; n < 400; n++) { const q = grid[Math.floor(this.rnd() * grid.length)], d = flat(q, at); if (d > 2.5 && d < 7 && w.firstHit({ ...at, y: at.y + 1.4 }, { ...q, y: q.y + 1.4 }, shut) === 1) { this.skip.delete("gz"); this.go(g, p, { kind: "guard", at: q, key: "gz" }); break; } } }
      return false;
    }
    if (m.stage === "escape") {
      if (m.lift === "gone") { this.goal = null; return true; }
      const e = def.gates.exits[m.exit], [x0, x1, z0, z1] = def.exitAreas[m.exit], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = e.c[1] - e.s[1] / 2, out = Math.hypot(e.c[0] - cx, e.c[2] - cz) || 1, nx = (e.c[0] - cx) / out, nz = (e.c[2] - cz) / out, side = ((this.phase % 5) - 2) * 0.45, here = m.lift === "here";
      const at = here ? { x: cx + nx * out * 0.2 - nz * side, y, z: cz + nz * out * 0.2 + nx * side } : { x: e.c[0] + nx * 1.1 - nz * side, y, z: e.c[2] + nz * 1.1 + nx * side }, key = `lift${m.lift}`;
      if (!here && !m.lift && !atLift(toSolid(e), p)) this.left = t;
      if (here) this.say(g, id, "Elevator's here, come on!", 30); if (here && aboard(m, def.exitAreas, p) && flat(p, at) < 1.2) { this.goal = null; return true; }
      if (this.goal?.key !== key) { this.go(g, p, { kind: "lift", at, key }); this.skip.delete(key); } return true;
    }
    if (m.stage === "quiet") { this.goal = null; return true; }
    const k = Math.min(3, m.done) * 2 + (m.stage === "power" ? 0 : 1), term = m.terminals[k], at = front(def.terminals[term.spot]), key = `${m.done}${m.stage}`;
    let person = false, nearest = p, far = flat(p, at) + Math.abs(p.y - at.y) * 4; m.players.forEach((q) => { if (q.monster || q.status !== "up") return; const d = flat(q, at) + Math.abs(q.y - at.y) * 4; if (!q.bot && d < CREW.near) person = true; if (q.bot && !q.using && d < far) { far = d; nearest = q; } });
    if (this.job !== key || term.state === "busy") { this.job = key; this.left = t; }
    const waited = (t - this.left) / TICK; let mending = false; m.players.forEach((q) => { if (q.using[0] === "x") mending = true; });
    if (term.state === "broken" && nearest === p && !mending && waited > (person ? 5 : 1)) { this.say(g, id, "I'll fix it", 15); if (kind !== "repair") this.go(g, p, { kind: "repair", at, key: `r${term.spot}` }); return true; }
    if (term.state === "locked" && nearest === p && far < 14 && waited > (person ? CREW.polite : CREW.patience)) { this.skip.delete(`t${k}`); this.go(g, p, { kind: "computer", at, key: `t${k}` }); return true; }
    if (boss) return false; // whoever it follows leads
    if (this.goal?.kind !== "guard" || this.goal.key !== `g${key}`) {
      const { p: grid } = w.nav(), shut = shutDoors(m); let spot = at; for (let n = 0; n < 400; n++) { const q = grid[Math.floor(this.rnd() * grid.length)], d = flat(q, at); if (d > CREW.guard[0] && d < CREW.guard[1] && Math.abs(q.y - at.y) < 0.6 && w.firstHit({ ...at, y: at.y + 1.4 }, { ...q, y: q.y + 1.4 }, shut) === 1) { spot = q; break; } }
      this.go(g, p, { kind: "guard", at: spot, key: `g${key}` }); this.skip.delete(`g${key}`);
    }
    return false; // still free to ask someone along
  }
}
