// Hunted: four computers, one after the other, then out before the bomb. The round itself (people, guns, doors, healing) is
// match.ts; this file adds the objectives, the small monsters and the elevator. Runs on the server, or in the browser when alone.
import { Bot } from "./bot.ts";
import { WEAPONS } from "./items.ts";
import type { Stall } from "./horde.ts";
import { computers, reachable } from "./loot.ts";
import { inside, type Spot } from "./maps/types.ts";
import { envFor, eyeOf, smoky, type Game } from "./match.ts";
import { laneHit } from "./puzzles.ts";
import { newBody, step, type Body, type Input } from "./sim.ts";
import { Pawn, Terminal, type GameEvent, type Match, type Player } from "./state.ts";
import { ALPHA, DT, HUMAN, CREW, TICK, GIANT, HUNTED, MONSTER, PAWN, PAWNS, SCREAM, STALK, SWARM, WAVES, type Level, type PawnKind } from "./tuning.ts";
import { toSolid, type Point, type Solid, type World } from "./world.ts";

const flat = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const alive = (p: Player) => p.status === "up" || p.status === "down";
export type Mode = "panel" | "hunt" | "roam"; // makes for the computer, for the nearest person, or wanders
export type Mind = {
  post: Point | null; heel: boolean; // ordered by a person playing the Alpha: a place to watch, or to stay by him
  way: number; side: number; turn: number; dart: number; aim: Point | null; // in a wild horde: which way round it is going (-1: the shortest), which hand it swings to, seconds until it changes its mind, seconds it breaks off for after a bite, and where it is swinging to
  kind: PawnKind; nerve: number; stared: number; howl: number; hush: number; screams: number; // seconds until a stalker strikes, and that it has been looked at; a screamer's scream under way, the wait for the next, and how many so far
  b: Body; hp: number; mode: Mode; prey: string; lost: number; angry: number; straight: boolean;
  node: number; to: number; path: Point[]; rest: number; // rest: seconds a wanderer stands still
  rise: number; rose: boolean; stand: number; // seconds until a dead one gets up (0: it won't), that it has, and seconds it takes to stand
  wait: number; wind: number; push: number; still: number; was: Point; dead: number; age: number; past: { tick: number; x: number; y: number; z: number }[];
};

/** Is this person standing where the elevator takes people from? */
export const aboard = (m: Match, areas: readonly (readonly [number, number, number, number])[], p: Point) => m.lift === "here" && !!areas[m.exit] && inside(areas[m.exit] as [number, number, number, number], p);
/** Is this spot right at the elevator's gate? */
export function atLift(gate: Solid, p: Point) { return Math.abs(p.y - gate.y0) < 1.9 && Math.hypot(Math.max(gate.x0 - p.x, 0, p.x - gate.x1), Math.max(gate.z0 - p.z, 0, p.z - gate.z1)) < 1.7; }

/** How tall the Alpha can stand here: the lowest thing over him and over the next step or two, so he ducks before the doorway and not in it. */
export function headroom(w: World, x: number, y: number, z: number, yaw: number, ahead = 1.2) {
  let low = 6; for (const d of [-0.5, 0, ahead * 0.35, ahead * 0.7, ahead]) { const px = x - Math.sin(yaw) * d, pz = z - Math.cos(yaw) * d; if (w.solidAt(px, y + 1, pz)) { if (d > 0) break; continue; } low = Math.min(low, 1 + w.firstHit({ x: px, y: y + 1, z: pz }, { x: px, y: y + 7, z: pz }) * 6); }
  return Math.max(2.3, low);
}

export class Hunted {
  // from: the side the wave now coming is on. gapNow: seconds between pawns
  readonly minds = new Map<string, Mind>();
  protected sent = 0; protected panel = 100; protected clock: number = HUNTED.mission; protected left = 0; protected lift = 0; protected early = 0; protected release = 0; protected shown = 0;
  protected waves: { at: number; n: number; gap: number }[] = []; protected from: Point | null = null; protected gapNow = 0.7; protected owed: { mode: Mode; kind: PawnKind }[] = []; protected gap = 0; protected coming: { at: Point; left: number; mode: Mode; kind: PawnKind }[] = []; protected scout = 0; protected wander = 25; protected next = 0;
  protected giantIn = Infinity; protected prowl = 0; protected sore = 0; protected whole = 1; protected told = 0; // the giant: seconds until he comes and until he closes in, hurt since he last reeled, full health, and how hurt he was when people were last told
  protected toPanel: Int16Array | null = null; protected toPeople: Int16Array | null = null; protected fresh = 0; protected walls = ""; protected closed = new Uint8Array(0); protected no = new Set<Point>();
  constructor(protected g: Game) {}
  /** The person playing the Alpha, "" when the computer does. He is loose from the start, and then there is no giant. */
  rage: number = 1; led = ""; private told_ = 0; private pinged = new Map<string, number>();
  protected get huge() { return this.g.state.giant && !this.led; }
  /** An order off his map: "go:x:y:z", "me", "computer" or "free", with ":half" behind it for only half of them. */
  order(id: string, p: Player, what: unknown) {
    const { g } = this, m = g.state; if (id !== this.led || typeof what !== "string" || what.length > 60 || m.tick - this.told_ < ALPHA.gap * TICK) return; this.told_ = m.tick;
    const half = what.endsWith(":half"), [verb, ...rest] = what.replace(/:half$/, "").split(":"), [x, y, z] = rest.map(Number); if (verb === "go" ? rest.length !== 3 || ![x, y, z].every((v) => Number.isFinite(v) && Math.abs(v) < 500) : !["me", "computer", "free"].includes(verb)) return; if (verb === "computer" && m.stage !== "upload") return g.emit({ e: "order", id, n: -1 });
    let l = [...this.minds.values()].filter((c) => c.hp > 0 && c.kind !== "giant" && (p.status !== "up" || flat(c.b, p) < ALPHA.near)); const w = g.world, at = verb === "go" ? w.nav().p[w.nearest({ x, y, z })] : null, from = at ?? p; l.sort((a, b) => flat(a.b, from) - flat(b.b, from)); if (half) l = l.slice(0, Math.ceil(l.length / 2));
    for (const c of l) { c.post = at; c.heel = verb === "me"; c.path = []; c.node = c.to = -1; c.rest = 0; if (!c.prey || flat(c.b, p) < 4) { c.prey = ""; c.straight = false; } c.mode = verb === "computer" && PAWNS[c.kind].panel ? "panel" : "roam"; if (at) this.send(c, at); }
    g.emit({ e: "order", id, n: l.length });
  }

  // ---- setting up

  /** Four computers in walking order, each with a breaker a little way off. In m.terminals they lie breaker, computer, breaker, computer... */
  begin() {
    for (const [id, p] of this.g.state.players) if (p.monster) { this.led = id; this.rage = ALPHA.tough; this.wander = 6; }
    const { g } = this, m = g.state, w = g.world, { at, open } = reachable(w), node = (i: number) => w.nearest({ x: at[i][0], y: at[i][1], z: at[i][2] });
    let from = this.steps([w.nearest(this.point(w.def.spawns[0]))]); const left = computers(w, g.rnd, HUNTED.sites.length, HUNTED.roomy), used = new Set(left);
    while (left.length) {
      const site = left.splice(left.reduce((best, _, i) => (from[node(left[i])] < from[node(left[best])] ? i : best), 0), 1)[0]; from = this.steps([node(site)]);
      const far = (i: number) => { const d = from[node(i)]; return d < 0 ? 1e6 : d < 9 ? 1e3 - d : d; }, near = open.filter((i) => !used.has(i)).sort((a, b) => far(a) - far(b)).slice(0, 3), breaker = near[Math.floor(g.rnd() * near.length)] ?? site; used.add(breaker);
      for (const [spot, kind] of [[breaker, "power"], [site, "hack"]] as const) { const t = new Terminal(); Object.assign(t, { spot, kind, state: "off", user: "", seed: g.seed(), left: 0, step: 0 }); m.terminals.push(t); }
    }
    Object.assign(m, { stage: "power", upload: 0, panel: 100, clock: HUNTED.mission, lift: "", liftLeft: 0, exit: 0, done: 0 }); m.terminals[0].state = "locked";
    if (this.huge) this.giantIn = GIANT.comes[0] + g.rnd() * (GIANT.comes[1] - GIANT.comes[0]);
    this.aim();
  }
  protected point = (s: Spot): Point => ({ x: s[0], y: s[1], z: s[2] });
  protected get spot() { return Math.min(this.g.state.done, HUNTED.sites.length - 1) * 2 + 1; }
  /** Where you stand to use the computer that counts now. */
  get front(): Point { return this.point(reachable(this.g.world).at[this.g.state.terminals[this.spot].spot]); }
  protected aim() { this.toPanel = this.steps([this.g.world.beside(this.front)]); }

  /** Steps to the nearest of these grid points from everywhere, -1 where there is no way. Pawns just walk downhill, however many there are. */
  protected steps(goals: number[], round?: Point) {
    const w = this.g.world, m = this.g.state, { p, next } = w.nav(), { gates } = w.def; let key = ""; m.doors.forEach((d) => { key += d.lock ? 1 : d.jam ? 2 : 0; });
    if (key !== this.walls || this.closed.length !== p.length) {
      this.walls = key; this.no.clear(); this.closed = new Uint8Array(p.length); const no = [gates.vault, ...gates.exits].map(toSolid); m.doors.forEach((d, n) => { if (d.lock || d.jam) no.push(w.doors[n]); });
      p.forEach((q, i) => { if (no.some((s) => q.x > s.x0 - 0.5 && q.x < s.x1 + 0.5 && q.z > s.z0 - 0.5 && q.z < s.z1 + 0.5 && q.y > s.y0 - 1 && q.y < s.y1)) { this.closed[i] = 1; this.no.add(q); } });
    }
    const far = new Int16Array(p.length).fill(-1), todo = goals.filter((i) => i >= 0); for (const i of todo) far[i] = 0;
    for (let n = 0; n < todo.length; n++) { const i = todo[n]; for (let k = 0; k < 4; k++) { const j = next[i * 8 + k]; if (j >= 0 && far[j] < 0 && !this.closed[j] && !(round && flat(p[j], round) < 3.2)) { far[j] = far[i] + 1; todo.push(j); } } }
    return far;
  }

  // ---- how many people, and what that means

  protected people() { const l: [string, Player][] = []; this.g.state.players.forEach((p, id) => { if (!p.monster && alive(p)) l.push([id, p]); }); return l; }
  /** 0 for one person, 1 for seven or more. */
  protected get crowd() { let n = 0; for (const [, p] of this.people()) n += p.bot ? CREW.strength : 1; return Math.min(1, (Math.max(1, n) - 1) / 6); }
  protected get cap() { return Math.round(HUNTED.cap[0] + (HUNTED.cap[1] - HUNTED.cap[0]) * Math.min(1, this.crowd * 2)); }
  protected get living() { let n = 0; for (const c of this.minds.values()) if (c.kind !== "giant" && (c.hp > 0 || c.rise > 0)) n++; return n; } // the giant is extra
  protected get level() { return HUNTED.levels[this.g.state.level as Level] ?? HUNTED.levels.normal; }
  /** One of what this stage sends. */
  protected pick(stage: number): PawnKind { const l = Object.entries(WAVES[stage].mix) as [PawnKind, number][]; let r = this.g.rnd() * l.reduce((n, [, k]) => n + k, 0); for (const [k, n] of l) if ((r -= n) <= 0) return k; return "runner"; }
  /** Enough of a rare kind alive already: a plain one instead. */
  protected room(kind: PawnKind): PawnKind { const { most } = PAWNS[kind], top = Math.round(most[0] + (most[1] - most[0]) * this.crowd); let n = 0; for (const c of this.minds.values()) if (c.hp > 0 && c.kind === kind) n++; for (const c of this.coming) if (c.kind === kind) n++; return n < top ? kind : "runner"; }
  /** Stalkers and screamers come for people, never for the computer. */
  protected want(mode: Mode, kind: PawnKind) { this.owed.push({ mode: PAWNS[kind].panel ? mode : "hunt", kind }); }
  protected tell(what: (GameEvent & { e: "hunted" })["what"]) { this.g.emit({ e: "hunted", what }); }

  // ---- what people do

  /** A breaker thrown, or the last pulse of a hack caught. */
  solved(spot: number) {
    const { g } = this, m = g.state, at = this.point(g.world.def.terminals[m.terminals[spot].spot].at);
    if (m.terminals[spot].kind === "power") { m.stage = "hack"; m.terminals[spot + 1].state = "locked"; this.scout = 7 + g.rnd() * 5; g.noise(at, HUNTED.relayNoise); return this.tell("power"); }
    m.stage = "upload"; m.terminals[spot].state = "upload"; this.sent = 0; this.panel = 100; this.scout = 0;
    const total = Math.max(2, Math.round(HUNTED.sites[m.done].pawns * this.level.pawns * (this.huge ? GIANT.waves : 1) * (this.led ? ALPHA.waves : 1) * (HUNTED.solo + (1 - HUNTED.solo) * this.crowd))); let sum = 0, given = 0;
    this.waves = HUNTED.waves.map((v) => { sum += v.share; const n = Math.max(1, Math.round(total * sum) - given); given += n; return { at: v.at * 100, n, gap: v.gap }; }); m.wave = 0; m.hush = false;
    this.tell("upload");
  }
  /** One try at a pulse. The time it had been moving is checked against how long they have really been here. */
  pulse(id: string, p: Player, spot: number, answer: unknown[], seconds: number) {
    const { g } = this, t = g.state.terminals[spot], [n, ms] = answer as [number, number];
    if (n !== t.step || !Number.isFinite(ms) || ms < 0 || ms > seconds * 1000 + 700) return;
    if (!laneHit(t.seed, n, ms)) { g.emit({ e: "slip", id, spot }); g.noise(p, HUNTED.slipNoise); return; }
    if (++t.step >= HUNTED.locks) g.finish(id, p, spot);
  }
  mended(id: string, spot: number) {
    const m = this.g.state; if (m.terminals[spot]?.state !== "broken") return;
    m.terminals[spot].state = "upload"; m.stage = "upload"; this.panel = HUNTED.repaired; this.tell("repaired"); this.g.emit({ e: "solved", id, spot });
  }
  call() {
    const m = this.g.state; if (m.stage !== "escape" || m.lift) return;
    m.lift = "called"; this.lift = HUNTED.arrive; const [x, y, z] = this.g.world.def.gates.exits[m.exit].c; this.g.noise({ x, y: y - 1.3, z }, HUNTED.callNoise * this.level.rush); this.tell("called");
  }

  /** 1v1: how hard people hit each other, what happens when one dies, and whether it is over. */
  get harm(): number { return HUMAN.friendlyFire; } fell(_id: string, _by: string) {} ended = false; drive(_id: string, _p: Player): Input | null { return null; }

  // ---- one tick

  tick() {
    const { g } = this, m = g.state, dt = DT * g.fast;
    this.clock -= m.stage === "quiet" ? 0 : dt; m.clock = Math.max(0, Math.ceil(this.clock));
    if (this.clock <= 0) { this.tell("boom"); for (const [id, p] of this.people()) g.die(id, p); return; } // the bomb wins a tie with the elevator
    if (m.stage === "upload") this.sending(dt);
    else if (m.stage === "quiet" && (this.left -= dt) <= 0) this.alarm();
    else if (m.stage === "escape") this.escape(dt);
    this.spawning(dt);
    if (this.giantIn < Infinity && m.stage !== "quiet" && (this.giantIn -= dt) <= 0) this.giant();
    this.creatures();
  }

  protected sending(dt: number) {
    const m = this.g.state, site = HUNTED.sites[m.done]; this.sent = Math.min(100, this.sent + (dt / site.seconds) * 100); m.upload = Math.floor(this.sent); m.panel = Math.ceil(this.panel);
    const next = this.waves[0];
    if (next && !m.hush && m.wave < HUNTED.waves.length + 1 - this.waves.length && this.sent >= next.at - (HUNTED.hush / site.seconds) * 100) {
      m.wave++; m.hush = true; this.from = this.hole(PAWN.near, PAWN.far + 14, PAWN.clear, this.toPanel!); const q = this.from ?? this.front; this.g.emit({ e: "wave", n: m.wave, at: [q.x, q.y, q.z] });
    }
    if (next && this.sent >= next.at) {
      this.waves.shift(); m.hush = false; this.gapNow = next.gap; let left: number = next.n; const k = m.wave - 1, first = k ? WAVES[m.done].first.slice(0, k === 1 ? 1 : undefined) : [];
      while (left > 0.4) { const kind = first.shift() ?? (k ? this.pick(m.done) : "runner"); left -= PAWNS[kind].cost; this.want(this.g.rnd() < 0.65 ? "panel" : "hunt", kind); }
    }
    if (this.sent < 100) return;
    const t = m.terminals[this.spot]; t.state = "done"; this.owed.length = 0; this.waves.length = 0; m.wave = 0; m.hush = false; this.supplies(); m.done++; m.upload = 0; m.panel = 100;
    for (const c of this.minds.values()) if (c.mode === "panel") c.mode = "hunt"; // what is left of the wave comes after people instead
    if (m.done < HUNTED.sites.length) { m.stage = "power"; m.terminals[m.done * 2].state = "locked"; this.wander = 30 + this.g.rnd() * 20; this.aim(); return this.tell("sent"); }
    m.stage = "quiet"; this.left = HUNTED.quiet; this.tell("last");
  }
  /** A little something by the computer: rounds for the guns people carry, bandages, and a medkit every other time. */
  protected supplies() {
    const { g } = this, m = g.state, at = this.front, people = this.people(), kinds: string[] = [];
    for (const [, p] of people) kinds.push(...[p.primary, p.secondary].filter(Boolean).slice(0, 2).map((k) => `ammo:${WEAPONS[k].ammo}`), "bandage");
    if (m.done % 2) kinds.push("medkit"); kinds.push("ammo:light");
    const { p } = g.world.nav(), spots = p.filter((q) => Math.abs(q.y - at.y) < 0.5 && flat(q, at) < 3.4 && flat(q, at) > 1.5 && g.see({ ...at, y: at.y + 0.8 }, { ...q, y: q.y + 0.4 }) === 1);
    kinds.slice(0, 12).forEach((k, i) => { const q = spots[(i * 5) % Math.max(1, spots.length)] ?? at; g.lay(k, [q.x + (g.rnd() - 0.5) * 0.4, q.y, q.z + (g.rnd() - 0.5) * 0.4]); });
  }

  protected alarm() {
    const { g } = this, m = g.state, w = g.world; m.stage = "escape"; this.gapNow = 0.7; this.from = null; this.clock = HUNTED.finale; m.clock = HUNTED.finale; this.release = this.level.release; this.gap = 9;
    // A way out they can really reach in time, and not always the nearest
    const from = this.steps([w.nearest(this.front)]), ways = w.def.gates.exits.map((e, i) => { const [x0, x1, z0, z1] = w.def.exitAreas[i], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, out = Math.hypot(e.c[0] - cx, e.c[2] - cz) || 1, q = { x: e.c[0] + ((e.c[0] - cx) / out) * 1.4, y: e.c[1] - e.s[1] / 2, z: e.c[2] + ((e.c[2] - cz) / out) * 1.4 }; return { i, d: from[w.nearest(q)] }; }).filter((x) => x.d >= 0).sort((a, b) => a.d - b.d);
    const ok = ways.filter((x) => x.d < 190); m.exit = (ok.length ? ok[Math.floor(g.rnd() * ok.length)] : ways[0] ?? { i: 0 }).i;
    this.tell("alarm");
  }
  protected escape(dt: number) {
    const { g } = this, m = g.state;
    if (this.release > 0 && (this.release -= dt) <= 0) this.alpha();
    if ((this.gap -= dt) <= 0) { this.gap = (this.huge ? 1 / GIANT.waves : 1) * (HUNTED.finaleGap[0] + (HUNTED.finaleGap[1] - HUNTED.finaleGap[0]) * this.crowd) / this.level.rush; if (this.owed.length < 3) this.want("hunt", this.pick(4)); }
    if (m.lift === "called" && (this.lift -= dt) <= 0) { m.lift = "here"; this.lift = HUNTED.board; this.early = HUNTED.early; this.tell("here"); }
    else if (m.lift === "here") {
      this.lift -= dt; const areas = g.world.def.exitAreas, people = this.people().filter(([, p]) => p.connected), real = people.filter(([, p]) => !p.bot), all = real.length ? real : people; /* it never waits for a bot */ this.early = all.length && all.every(([, p]) => aboard(m, areas, p)) ? this.early - dt : HUNTED.early;
      if (this.lift <= 0 || this.early <= 0) {
        for (const [id, p] of this.people()) if (aboard(m, areas, p)) g.away(id, p);
        m.lift = "gone"; this.clock = Math.min(this.clock, 10); this.tell("gone");
      }
    }
    m.liftLeft = m.lift === "called" || m.lift === "here" ? Math.max(0, Math.ceil(Math.min(this.lift, m.lift === "here" && this.early < HUNTED.early ? this.early : Infinity))) : 0;
  }
  /** The big one comes out, somewhere nobody is looking. */
  protected alpha() {
    // A person has been him all along: no second one. Dead stays dead, alive comes back whole-shielded and stronger
    if (this.led) { const a = this.g.state.players.get(this.led), s = this.g.seats.get(this.led); if (a && s && a.status === "up") { this.rage = ALPHA.tough * ALPHA.fury; a.maxShield = a.shield = s.shield = Math.round((MONSTER.shield + MONSTER.shieldPerHuman * (Math.max(1, this.people().length) - 1)) * this.rage); this.tell("alpha"); } return; }
    const { g } = this, m = g.state, people = this.people(), n = Math.max(1, people.length), at = this.hole(26, 70, 20, this.steps(people.map(([, p]) => g.world.beside(p)))) ?? this.point(g.world.def.monsterSpawn);
    const bot = new Bot(g.rnd, m.level as Level), p = g.join("computer", "The Alpha", bot); g.place(p, "computer", [at.x, at.y, at.z], true); g.lastMonster = "computer";
    const seat = g.seats.get("computer")!; p.maxHp = p.hp = seat.hp = MONSTER.hp + MONSTER.hpPerHuman * (n - 1); p.maxShield = p.shield = seat.shield = MONSTER.shield + MONSTER.shieldPerHuman * (n - 1);
    bot.wake(2, people[Math.floor(g.rnd() * people.length)]?.[1]); this.tell("alpha");
  }

  /** The giant walks in, somewhere nobody is looking. */
  protected giant() {
    const { g } = this, at = this.hole(30, 110, 22, this.steps(this.people().map(([, p]) => g.world.beside(p)))); if (!at) { this.giantIn = 3; return; } this.giantIn = Infinity;
    const id = this.add(at, "roam", "giant"), c = this.minds.get(id)!, n = Math.max(1, 1 + this.crowd * 6); this.whole = c.hp = Math.round(PAWNS.giant.hp * GIANT.level[this.g.state.level as Level] * (1 + GIANT.each * (n - 1))); this.g.state.pawns.get(id)!.hp = 100; c.hush = 0; this.sore = this.told = 0; this.prowl = 6; this.tell("giant");
  }

  // ---- where pawns come from

  /** A doorway or vent this many steps along `field`, out of everyone's sight. */
  protected hole(near: number, far: number, clear: number, field: Int16Array, vent = false, side: Point | null = null): Point | null {
    const { g } = this, w = g.world, { p } = w.nav(), people = this.people().map(([, q]) => q), shut = envFor(g.state, { monster: true }).shut!;
    const ok = (i: number) => { const q = p[i]; return field[i] >= near && field[i] <= far && !this.closed[i] && people.every((h) => flat(h, q) >= (Math.abs(h.y - q.y) > 2 ? 4 : clear) && (flat(h, q) > 40 || w.firstHit(eyeOf(h), { x: q.x, y: q.y + 1, z: q.z }, shut) < 1)); };
    const all = this.holes; let good = vent ? this.vents.filter(ok) : []; if (!good.length) good = all.filter(ok); if (side) { const near_ = good.filter((i) => flat(p[i], side) < 12 && Math.abs(p[i].y - side.y) < 2); if (near_.length) good = near_; } if (good.length) return p[good[Math.floor(g.rnd() * good.length)]];
    for (let n = 0; n < 160; n++) { const i = Math.floor(g.rnd() * p.length); if (ok(i)) return p[i]; }
    return null;
  }
  protected known: number[] | null = null; protected vents: number[] = [];
  protected get holes() {
    if (this.known) return this.known; const w = this.g.world, { p } = w.nav(), near = (x: number, y: number, z: number) => { const i = w.nearest({ x, y, z }); return Math.hypot(p[i].x - x, p[i].z - z) < 2.5 && Math.abs(p[i].y - y) < 1 ? [i] : []; };
    this.vents = w.def.rooms.filter((r) => r.kind === "crawl").flatMap(({ area: [x0, x1, z0, z1], y }) => [[x0 - 0.8, (z0 + z1) / 2], [x1 + 0.8, (z0 + z1) / 2], [(x0 + x1) / 2, z0 - 0.8], [(x0 + x1) / 2, z1 + 0.8]].flatMap(([x, z]) => near(x, y, z)));
    return (this.known = [...new Set([...this.vents, ...w.def.doors.flatMap((d) => [-1.2, 1.2].flatMap((o) => near(d.at[0] + (d.along === "z" ? o : 0), d.at[1], d.at[2] + (d.along === "x" ? o : 0))))])]);
  }
  protected spawning(dt: number) {
    const { g } = this, m = g.state;
    if (this.scout > 0 && (this.scout -= dt) <= 0) this.want("panel", m.done === 2 ? "stalker" : m.done && g.rnd() < 0.5 ? "crawler" : "runner");
    // Now and then something wanders between the computers. Never many: quiet is what makes the next noise count
    if ((m.stage === "power" || m.stage === "hack") && (this.wander -= dt) <= 0) { const few = this.led ? ALPHA.pack : HUNTED.roamers; this.wander = this.led ? ALPHA.roam[0] + g.rnd() * ALPHA.roam[1] : 40 + g.rnd() * 35; if (this.living < few[0] + Math.round((few[1] - few[0]) * this.crowd) + (this.led && m.players.get(this.led)?.status !== "up" ? ALPHA.mourn : 0) && !this.coming.length) { const at = this.hole(30, 90, 24, this.toPanel!); if (at) this.coming.push({ at, left: 0, mode: "roam", kind: this.room(m.done >= 3 && g.rnd() < 0.4 ? "stalker" : m.done >= 2 && g.rnd() < 0.4 ? "crawler" : "runner") }); } }
    if (this.owed.length && (this.shown -= dt) <= 0 && this.living + this.coming.length < this.cap) {
      const { mode } = this.owed[0], kind = this.room(this.owed[0].kind), at = this.hole(PAWN.near, PAWN.far, PAWN.clear, m.stage === "escape" ? (this.toPeople ?? this.toPanel!) : this.toPanel!, kind === "crawler", m.stage === "upload" && (m.wave < 3 || g.rnd() < 0.4) ? this.from : null); // the last wave comes from everywhere
      this.shown = at ? this.gapNow : 1.5; if (at) { this.owed.shift(); this.coming.push({ at, left: PAWN.cue, mode, kind }); g.emit({ e: "vent", at: [at.x, at.y, at.z] }); }
    }
    for (const c of this.coming) if ((c.left -= DT) <= 0) this.add(c.at, c.mode, c.kind);
    this.coming = this.coming.filter((c) => c.left > 0);
  }
  add(at: Point, mode: Mode, kind: PawnKind = "runner") {
    const id = `w${this.next++}`, p = new Pawn(); Object.assign(p, { x: at.x, y: at.y, z: at.z, yaw: 0, hp: PAWNS[kind].hp, kind }); this.g.state.pawns.set(id, p);
    this.minds.set(id, { post: null, heel: false, way: -1, side: this.g.rnd() < 0.5 ? -1 : 1, turn: 0, dart: 0, aim: null, kind, nerve: STALK.patience[0] + this.g.rnd() * (STALK.patience[1] - STALK.patience[0]), stared: 0, howl: 0, hush: 1.5, screams: 0, b: newBody([at.x, at.y, at.z]), hp: PAWNS[kind].hp, mode, prey: "", lost: 9, angry: 0, straight: false, node: -1, to: -1, path: [], rest: 0, rise: 0, rose: false, stand: 0, wait: 0.6, wind: 0, push: 0, still: 0, was: { ...at }, dead: 0, age: 0, past: [] }); return id;
  }

  // ---- the pawns themselves

  // What Zombies changes about them
  protected pace(_c: Mind) { return 1; }
  /** 0: they come the shortest way, straight at you. 1: they spread out, go round by other doors, swing in from the sides and circle until there is room. */
  protected get wild(): number { return 0; }
  private ways: (Int16Array | null)[] = SWARM.from.map(() => null); private scouted = 0;
  /** Ways round: maps that lead to a spot behind or beside someone without going past them. One is worked out afresh at a time, so they keep up as people move. */
  private findWays() {
    if (this.g.state.tick % SWARM.every) return; const k = this.scouted++ % this.ways.length, l = this.people().filter(([, q]) => q.status === "up" && q.hidden < 0), q = l[Math.floor(this.scouted / this.ways.length) % l.length]?.[1], near = this.toPeople; this.ways[k] = null; if (!q || !near) return;
    const { p } = this.g.world.nav(), run = Math.hypot(q.vx, q.vz) > 1.5, a = (run ? Math.atan2(-q.vx, -q.vz) : q.yaw) + SWARM.from[k], [lo, hi] = run ? SWARM.ahead : SWARM.spot; let at = -1, best = 0.2; for (let i = 0; i < p.length; i++) { const d = flat(p[i], q); if (d < lo || d > hi || near[i] < 0 || near[i] > 30 || Math.abs(p[i].y - q.y) > 1) continue; const s = ((p[i].x - q.x) * -Math.sin(a) + (p[i].z - q.z) * -Math.cos(a)) / d - near[i] / 60; if (s > best) { best = s; at = i; } }
    if (at >= 0) this.ways[k] = this.steps([at], q);
  }
  /** Somewhere to swing to: round someone by `turn`, `far` from them, on whichever hand there is room. */
  private swing(c: Mind, q: Point, far: number, turn: number, shut: Solid[]) {
    const { b } = c, a = Math.atan2(b.x - q.x, b.z - q.z); for (const s of [c.side, -c.side]) { const t = { x: q.x + Math.sin(a + s * turn) * far, y: b.y, z: q.z + Math.cos(a + s * turn) * far }; if (this.g.world.canWalk(b, t, shut) !== null) { c.side = s; return t; } } return null;
  }
  protected get bite(): number { return this.level.hit; }
  protected get ring(): number { return HUNTED.ring; }
  /** The grid point to come to for this person. */
  protected by(q: Player) { return this.g.world.beside(q); }
  /** How much harder this person's shots land. */
  punch(_id: string, _weapon: string) { return 1; }
  start(_p: Player, _id: string) {}
  buy(_id: string, _p: Player, _s: Stall) {}
  open(_p: Player, _door: number) {}
  plank(_id: string, _door: number) { return false; }

  // ---- for the admin panel
  /** Someone becomes the Alpha in the middle of a round, or stops ("") being him. */
  lead(id: string) { this.led = id; this.rage = id ? ALPHA.tough : 1; }
  clear() { this.owed.length = 0; for (const [id, c] of this.minds) { c.rose = true; c.rise = 0; if (c.hp > 0) this.hurt(`pawn:${id}`, 1e6, ""); } }
  /** On to the next thing. */
  skip(): string {
    const m = this.g.state, s = Math.min(m.done, HUNTED.sites.length - 1) * 2; if (m.stage === "power" || m.stage === "hack") { const n = m.stage === "power" ? s : s + 1; m.terminals[n].state = "done"; m.terminals[n].user = ""; this.solved(n); return m.stage === "hack" ? "Power is on" : "Hacked. It's sending"; }
    if (m.stage === "upload" || m.stage === "repair") { m.stage = "upload"; this.waves.length = 0; this.sent = 100; return "Sent"; } if (m.stage === "quiet") { this.left = 0; return "Alarm on"; }
    if (m.stage === "escape") { if (!m.lift) { this.call(); this.lift = 1; return "The elevator is here"; } this.lift = 0; return "The elevator moves on"; } return "Nothing to skip";
  }
  /** Someone made a noise. Wanderers go and look. */
  hear(at: Point, radius: number) {
    // What the Alpha's map shows of a noise: the 6 m square it came from, never more, and not his own
    if (this.led && radius >= ALPHA.hears) { const { g } = this, a = g.state.players.get(this.led), k = `${Math.round(at.x / 6)},${Math.round(at.z / 6)}`; if (a && !a.bot && flat(a, at) > 2.5 && g.state.tick - (this.pinged.get(k) ?? -1e9) > TICK * 1.5) { this.pinged.set(k, g.state.tick); g.emit({ e: "ping", id: this.led, at: [Math.round(at.x / 6) * 6, at.y, Math.round(at.z / 6) * 6] }); } }
    for (const c of this.minds.values()) if (c.hp > 0 && c.mode === "roam" && !c.prey && !(c.kind === "giant" && c.hush > 0) && flat(c.b, at) < radius * 0.7 && Math.abs(c.b.y - at.y) < 3) this.send(c, at);
  }
  protected send(c: Mind, to: Point) { c.rest = 0; c.path = this.g.world.path(c.b, to, (q) => !this.no.has(q)); }
  /** What a bullet could hit, where it was at that tick. */
  targets(then: number) {
    const out: { id: string; x: number; y: number; z: number; h: number; r: number }[] = [];
    for (const [id, c] of this.minds) { if ((c.hp <= 0 && c.rise <= 0) || !c.past.length) continue; const at = c.past.reduce((a, b) => (Math.abs(b.tick - then) < Math.abs(a.tick - then) ? b : a)); out.push({ id: `pawn:${id}`, x: at.x, y: at.y, z: at.z, h: c.hp > 0 ? PAWNS[c.kind].height : 0.55, r: PAWNS[c.kind].wide + (c.hp > 0 ? 0 : 0.25) }); }
    return out;
  }
  hurt(key: string, amount: number, by: string, _head = false) {
    const id = key.slice(5), c = this.minds.get(id); if (!c) return; if (c.kind === "giant") return this.wound(id, c, amount, by); if (c.hp <= 0) { if (c.rise > 0) { c.rise = 0; c.dead = PAWN.gone; this.g.emit({ e: "splat", pawn: id }); } return; } /* shot while it plays dead: it stays dead */ c.hp -= amount; c.angry = 5; if (c.howl > 0 && c.hp > 0) { c.howl = 0; c.hush = 4; } /* a hit shuts a screamer up */ if (this.g.state.players.get(by)) { c.prey = by; c.lost = 0; }
    this.g.state.pawns.get(id)!.hp = Math.max(0, Math.min(255, Math.ceil(c.hp))); this.g.emit({ e: c.hp > 0 ? "squeal" : "splat", pawn: id }); if (c.hp > 0) return; c.dead = PAWN.gone; c.wind = c.howl = c.stand = 0; if (!c.rose && c.kind !== "brute" && this.g.rnd() < HUNTED.sites[Math.min(3, this.g.state.done)].rise) c.rise = PAWN.up[0] + this.g.rnd() * (PAWN.up[1] - PAWN.up[0]); c.b.vx = c.b.vz = 0;
  }
  /** Bullets hardly bother the giant. Enough of them make him stop for a moment, which is when to get away. His health is sent in percent. */
  protected wound(id: string, c: Mind, amount: number, by: string) {
    if (c.hp <= 0) return; const { g } = this; c.hp -= amount; this.sore += amount; const left = Math.max(0, Math.ceil((c.hp / this.whole) * 100)); g.state.pawns.get(id)!.hp = left; const q = g.state.players.get(by); if (q && c.hush <= 0 && (!c.prey || c.lost > 2)) { c.prey = by; c.lost = 0; }
    if (c.hp <= 0) { c.dead = GIANT.gone; c.wind = c.stand = 0; c.b.vx = c.b.vz = 0; g.emit({ e: "splat", pawn: id }); return this.tell("giantDead"); }
    if (this.sore >= this.whole * GIANT.stagger && c.stand <= 0) { this.sore = 0; c.stand = GIANT.reel; c.wind = 0; g.emit({ e: "squeal", pawn: id }); }
    const part = Math.floor((100 - left) / 25); if (part > this.told) { this.told = part; this.tell("giantHurt"); c.hush = GIANT.slink; c.prey = ""; c.node = c.to = -1; this.prowl = GIANT.slink + 4; const { p } = g.world.nav(), far = p.filter((s) => Math.abs(s.y - c.b.y) < 1 && flat(s, c.b) > 28 && this.people().every(([, h]) => flat(s, h) > 22)); if (far.length) this.send(c, far[Math.floor(g.rnd() * far.length)]); }
  }
  /** Nobody in sight: every so often he heads for somewhere near one of them, so he is never far for long. */
  protected hunting(c: Mind) { const l = this.people().filter(([, q]) => q.status === "up"), q = l[Math.floor(this.g.rnd() * l.length)]?.[1]; if (!q) return; const { p } = this.g.world.nav(), spots = p.filter((s) => Math.abs(s.y - q.y) < 1 && flat(s, q) > GIANT.near * 0.4 && flat(s, q) < GIANT.near); if (spots.length) this.send(c, spots[Math.floor(this.g.rnd() * spots.length)]); }
  protected sees(c: Mind, q: Player) {
    if (c.kind === "giant" && c.hush > 0 && flat(c.b, q) > 3) return false; // off licking his wounds
    if (q.hidden >= 0 || q.status !== "up") return false; const d = flat(c.b, q), a = { x: c.b.x, y: c.b.y + Math.min(1.8, PAWNS[c.kind].height * 0.82), z: c.b.z } /* a giant stoops to look through doors */, e = eyeOf(q);
    if (d > PAWNS[c.kind].see * (q.crouch && !q.light ? 0.45 : q.light ? 1 : 0.75) || (d > 3 && ((q.x - c.b.x) * -Math.sin(c.b.yaw) + (q.z - c.b.z) * -Math.cos(c.b.yaw)) / d < 0.1 && c.angry <= 0)) return false;
    return !smoky(this.g.state, a, e) && this.g.see(a, e) === 1;
  }

  protected creatures() {
    const { g } = this, m = g.state, w = g.world, env = envFor(m, { monster: true }), shut = env.shut!, { p: grid, next } = w.nav(); let n = 0, hunting = false;
    for (const c of this.minds.values()) if (c.hp > 0 && (c.mode === "hunt" || c.prey)) hunting = true;
    if ((this.fresh -= DT) <= 0 && (hunting || m.stage === "escape")) { this.fresh = 1.1; this.toPeople = this.steps(this.people().filter(([, q]) => q.hidden < 0).map(([, q]) => this.by(q))); }
    const wild = this.wild; if (wild) this.findWays();
    for (const [id, c] of this.minds) {
      const s = m.pawns.get(id)!, b = c.b, K = PAWNS[c.kind]; n++;
      if (c.hp <= 0 && c.rise > 0) { if ((c.rise -= DT) <= 0) { c.rise = 0; c.rose = true; c.stand = PAWN.stand; c.hp = Math.ceil(K.hp * PAWN.half); s.hp = c.hp; c.angry = 4; c.node = c.to = -1; c.path = []; g.emit({ e: "rise", pawn: id }); } continue; }
      if (c.stand > 0) { c.stand -= DT; c.past.push({ tick: m.tick, x: b.x, y: b.y, z: b.z }); continue; }
      if (c.hp <= 0) { if ((c.dead -= DT) <= 0) { this.minds.delete(id); m.pawns.delete(id); } continue; }
      c.angry -= DT; c.wait -= DT; c.age += DT; if (c.kind === "giant") c.hush -= DT;
      const attack = c.mode === "panel" && m.stage === "upload";
      // Five looks a second each, taken in turn
      if ((m.tick + n * 5) % 12 === 0) {
        let best = "", far: number = attack && c.angry <= 0 ? K.bold : Infinity; for (const [k, q] of this.people()) { const d = flat(b, q) + Math.abs(q.y - b.y) * 4 + (c.kind === "stalker" ? this.company(q) * 8 : 0) - (k === c.prey ? 2 : 0); if (d < far && this.sees(c, q)) { far = d; best = k; } }
        const big = c.kind === "giant", q0 = big && c.prey ? m.players.get(c.prey) : null;
        // Hide while he is watching and he pulls you out
        if (q0 && q0.hidden >= 0 && c.lost < 0.7) { if (flat(b, q0) < K.reach && Math.abs(q0.y - b.y) < 1) { g.emit({ e: "bite", pawn: id }); g.pull(c.prey, `pawn:${id}`); c.wait = K.every; } else { c.lost = 0; this.send(c, q0); } }
        else if (best) { c.prey = best; c.lost = 0; } else if (c.prey && (c.lost += 0.2) > (big ? GIANT.lose : 3.5)) { c.prey = ""; c.path = []; c.node = -1; if (c.kind === "stalker") { c.stared = 0; c.nerve = STALK.patience[0]; } if (c.mode === "hunt" && c.age > 40 && m.stage !== "escape" && m.stage !== "upload") c.mode = "roam"; }
        const q = m.players.get(c.prey); if (q && q.status !== "up") c.prey = ""; c.straight = !!q && c.lost === 0 && ((flat(b, q) < 2.6 && Math.abs(q.y - b.y) < 0.6) || w.canWalk(b, q, shut) !== null);
      }
      const prey = c.prey ? m.players.get(c.prey) ?? null : null; let to: Point | null = null, face: Point | null = null, speed: number = K.speed * this.pace(c);
      const sly = wild > 0 && c.kind !== "giant" && c.kind !== "brute"; // the heavy ones just come
      if (sly) {
        c.dart -= DT; if ((c.turn -= DT) <= 0) { const [a, z] = SWARM.turn[c.kind === "crawler" ? 1 : 0]; c.turn = a + g.rnd() * (z - a); if (g.rnd() < 0.6) c.side = -c.side; if (c.way >= 0) c.way = -1; else if (g.rnd() < wild * SWARM.round && !(prey && flat(b, prey) < SWARM.close)) { c.way = Math.floor(g.rnd() * this.ways.length); c.turn = SWARM.long; } }
        if (c.way >= 0 && (!this.ways[c.way] || (prey && c.straight && flat(b, prey) < SWARM.close) || c.angry > 3.5)) c.way = -1;
      }
      if (c.way >= 0) speed *= 1 + SWARM.rush * wild;
      if (prey && c.straight && c.way < 0) { to = face = prey; c.node = -1; if (flat(b, prey) < 0.95) to = null; }
      else {
        const field = prey && prey.hidden >= 0 ? null : prey || c.mode === "hunt" ? this.round(c) ?? this.toPeople : c.mode === "panel" ? this.toPanel : null, front = this.front;
        if (c.mode === "panel" && !prey && flat(b, front) < 1.6 && Math.abs(b.y - front.y) < 1) { const t = w.def.terminals[m.terminals[this.spot].spot].at; face = this.point(t); to = flat(b, front) > 0.7 ? front : null; }
        else if (field) {
          if (c.node < 0 || (c.to >= 0 && flat(b, grid[c.to]) > 2.6)) { c.node = w.beside(b); c.to = -1; }
          if (c.to < 0 || flat(b, grid[c.to]) < 0.45) { if (c.to >= 0) c.node = c.to; let best = field[c.node] < 0 ? 1e9 : field[c.node], j = -1; for (let k = 0; k < 8; k++) { const i = next[c.node * 8 + k]; if (i >= 0 && field[i] >= 0 && field[i] < best) { best = field[i]; j = i; } } c.to = sly ? this.apart(c, field, next, j) : j; }
          if (c.to >= 0) to = grid[c.to];
        } else {
          speed = c.kind === "giant" ? K.speed * 0.8 : PAWN.wander; if (c.kind === "giant" && !c.prey && (this.prowl -= DT) <= 0) { this.prowl = GIANT.prowl[0] + g.rnd() * (GIANT.prowl[1] - GIANT.prowl[0]); this.hunting(c); } if (c.path.length > (c.kind === "giant" ? 400 : 40)) c.path.length = c.kind === "giant" ? 400 : 40;
          while (c.path.length && flat(b, c.path[0]) < 0.5) c.path.shift();
          const lord = c.heel ? m.players.get(this.led) : null; if (lord && lord.status === "up" && m.tick % 30 === n % 30) { if (flat(b, lord) > 5) this.send(c, lord); else c.path = []; }
          if (c.path.length) to = c.path[0]; else if (c.post && (c.rest -= DT) <= 0) { c.rest = 2 + g.rnd() * 4; const q = grid[Math.floor(g.rnd() * grid.length)], near = grid.filter((s) => Math.abs(s.y - c.post!.y) < 1 && flat(s, c.post!) < ALPHA.post); this.send(c, near[Math.floor(g.rnd() * near.length)] ?? q); } else if (!c.post && !lord && (c.rest -= DT) <= 0) { c.rest = 3 + g.rnd() * 6; for (let k = 0; k < 20; k++) { const q = grid[Math.floor(g.rnd() * grid.length)]; if (Math.abs(q.y - b.y) < 1 && flat(q, b) > 6 && flat(q, b) < 22) { this.send(c, q); break; } } }
        }
      }
      if (prey && c.lost === 0) {
        const d = flat(b, prey);
        if (c.kind === "stalker" && c.angry <= 0 && c.nerve > 0) {
          // Hangs back and creeps closer. Busy, near, looked at for too long, or tired of waiting: it comes
          const looked = d < 15 && ((b.x - prey.x) * -Math.sin(prey.yaw) + (b.z - prey.z) * -Math.cos(prey.yaw)) / (d || 1) > 0.86; c.stared = looked ? c.stared + DT : Math.max(0, c.stared - DT * 0.5);
          c.nerve = (prey.using[0] === "t" && d < 11) || d < 3 || c.stared > STALK.stared ? 0 : c.nerve - DT; speed = STALK.creep; if (d < STALK.keep) { to = null; face = prey; }
        } else if (c.kind === "screamer") {
          if (c.howl > 0) { to = null; face = prey; if ((c.howl -= DT) <= 0) this.scream(c, c.prey); }
          else if ((c.hush -= DT) <= 0 && d < 14 && c.screams < SCREAM.most) { c.howl = SCREAM.windup; c.hush = SCREAM.every; c.screams++; to = null; g.emit({ e: "scream", pawn: id }); }
          else if (d < SCREAM.shy && c.straight) { const k = 3 / (d || 1), q = { x: b.x + (b.x - prey.x) * k, y: b.y, z: b.z + (b.z - prey.z) * k }; if (w.canWalk(b, q, shut) !== null) to = face = q; } // cornered, it bites after all
          else if (d < 11) { to = null; face = prey; }
        }
      }
      // A wild one never comes in a line: it swings in from the side, and with no room it runs round them until there is
      if (sly && prey && face === prey && to === prey && c.wind <= 0) {
        // Each one keeps to a side of its own: whoever is beside it, seen from the person, pushes it round the other way
        const d = flat(b, prey), at = Math.atan2(b.x - prey.x, b.z - prey.z); let on = 0, shove = 0, taken = false;
        for (const o of this.minds.values()) {
          if (o === c || o.hp <= 0 || o.prey !== c.prey) continue; const e = flat(o.b, prey), t = Math.atan2(o.b.x - prey.x, o.b.z - prey.z) - at, off = Math.atan2(Math.sin(t), Math.cos(t)), side = Math.abs(off);
          if (e < SWARM.crowd && side < SWARM.apart) shove -= (off || c.side) / (side || 1) * (1 - side / SWARM.apart); if (o.kind !== "giant" && o.straight && (o.dart > 0 || e < d)) { on++; if (side < 0.6 && e < d) taken = true; }
        }
        const wait = d < SWARM.close && (on >= this.ring || c.dart > 0 || taken); if (Math.abs(shove) > 0.25) c.side = Math.sign(shove);
        if ((m.tick + n) % 4 === 0 || (c.aim && flat(b, c.aim) < 0.4)) { const soon = SWARM.lead * (wait ? 2 : 1), lead = { x: prey.x + prey.vx * soon, y: prey.y, z: prey.z + prey.vz * soon }; c.aim = wait ? this.swing(c, lead, SWARM.ring + (n % 3) * 0.6, 1.6, shut) ?? this.swing(c, lead, SWARM.ring, 0.5, shut) : d > SWARM.lunge ? this.swing(c, lead, Math.max(1.6, d - 3), wild * Math.min(SWARM.wide[1], SWARM.wide[0] + Math.abs(shove) * 0.7), shut) : null; }
        if (wait) speed *= 1 + SWARM.rush * wild; if (c.aim) to = c.aim; else if (wait) to = d < 2.4 ? { x: b.x * 2 - prey.x, y: b.y, z: b.z * 2 - prey.z } : null;
      }
      // Two on someone is a fight, five is a wall: the rest hang back until there is room
      if (prey && face === prey && to && c.wind <= 0 && c.kind !== "giant") { const d = flat(b, prey); if (d < 3.4) { let on = 0; for (const o of this.minds.values()) if (o !== c && o.hp > 0 && o.kind !== "giant" && o.prey === c.prey && o.straight && flat(o.b, prey) < d) on++; if (on >= this.ring && !sly) to = d < 2.4 ? { x: b.x * 2 - prey.x, y: b.y, z: b.z * 2 - prey.z } : null; } }
      // Biting: a wind-up you can see, then it lands if you are still there
      const aimed = prey && c.straight ? prey : face, close = !!aimed && flat(b, aimed) < K.reach + (aimed === prey ? 0 : 0.5) && Math.abs(aimed.y - b.y) < 1.7;
      if (c.wind > 0) {
        if ((c.wind -= DT) <= 0) { c.wait = K.every * (sly ? 1 + wild * SWARM.slack : 1); if (sly && g.rnd() < wild * SWARM.off) c.dart = K.every; if (c.kind === "giant" && prey && close) c.stand = GIANT.gloat; if (c.kind === "stalker") c.nerve = 3 + g.rnd() * 4; if (prey && c.straight && close) g.hurt(c.prey, Math.round(K.hit * this.bite), `pawn:${id}`); else if (attack && aimed && close) this.gnaw(K.panel); }
        to = null;
      } else if (close && c.wait <= 0 && c.howl <= 0 && (c.kind !== "stalker" || c.nerve <= 0 || c.angry > 0) && ((prey && c.straight) || attack)) { c.wind = K.windup; g.emit({ e: "bite", pawn: id }); }
      // Shut doors: it scratches at them until they give
      let yaw = b.yaw; const look = to ?? aimed; if (look) { const off = Math.atan2(Math.sin(Math.atan2(b.x - look.x, b.z - look.z) - b.yaw), Math.cos(Math.atan2(b.x - look.x, b.z - look.z) - b.yaw)); yaw = b.yaw + Math.max(-10 * DT, Math.min(10 * DT, off)); if (Math.abs(off) > 1.3) speed *= 0.25; }
      if (to) this.door(c, id, yaw);
      let side = 0; if (to) for (const [k, o] of this.minds) if (k !== id && o.hp > 0) { const d = flat(o.b, b); if (d < 0.8 && Math.abs(o.b.y - b.y) < 1) side += ((o.b.x - b.x) * Math.cos(yaw) - (o.b.z - b.z) * Math.sin(yaw) > 0 ? -0.6 : 0.6) * (1 - d / 0.8); }
      step(b, { seq: 0, mx: Math.max(-0.7, Math.min(0.7, side)), mz: to ? 1 : 0, yaw, pitch: 0, buttons: 0 }, { world: w, shut, slow: speed / HUMAN.walk });
      if (to && c.push <= 0 && (c.still += DT) > 0.7) { if (flat(b, c.was) < 0.35) { c.way = -1; c.aim = null; c.side = -c.side; c.node = -1; c.to = next[w.beside(b) * 8 + Math.floor(g.rnd() * 8)]; if (c.to < 0) c.to = -1; c.straight = false; if (c.mode === "roam") c.path = []; } c.was = { x: b.x, y: b.y, z: b.z }; c.still = 0; }
      Object.assign(s, { x: b.x, y: b.y, z: b.z, yaw: b.yaw }); c.past.push({ tick: m.tick, x: b.x, y: b.y, z: b.z }); if (c.past.length > 24) c.past.shift();
    }
  }
  /** The way round it has picked, until it gets there. */
  private round(c: Mind) { const f = c.way < 0 ? null : this.ways[c.way], i = c.node < 0 ? this.g.world.beside(c.b) : c.node; if (!f) return null; if (f[i] < 3) { c.way = -1; c.turn = 1 + this.g.rnd() * 2; return null; } return f; }
  /** Of the steps that lead there, one nobody else is taking, so a crowd fills the hall instead of walking in file. */
  private apart(c: Mind, field: Int16Array, next: Int32Array, j: number) {
    let best = 1e9; const here = field[c.node]; if (here < 0) return j; for (let k = 0; k < 8; k++) { const i = next[c.node * 8 + k]; if (i < 0 || field[i] < 0 || field[i] >= here) continue; let s = field[i] + this.g.rnd(); for (const o of this.minds.values()) if (o !== c && o.hp > 0 && (o.to === i || o.node === i)) s += 2; if (s < best) { best = s; j = i; } } return j;
  }
  /** How many friends someone has close by. */
  protected company(q: Player) { let n = 0; for (const [, o] of this.people()) if (o !== q && flat(o, q) < 7 && Math.abs(o.y - q.y) < 2) n++; return n; }
  /** Everything that hears it comes for who it saw, and a few more climb out. */
  protected scream(c: Mind, at: string) {
    const { g } = this; for (const o of this.minds.values()) if (o !== c && o.hp > 0 && o.mode !== "panel" && o.kind !== "giant" && flat(o.b, c.b) < SCREAM.calls) { o.mode = "hunt"; o.prey ||= at; o.lost = 0.1; o.angry = 4; }
    const more = Math.round(SCREAM.brings[0] + (SCREAM.brings[1] - SCREAM.brings[0]) * this.crowd); for (let i = 0; i < more && this.owed.length < 4; i++) this.want("hunt", g.rnd() < 0.5 ? "crawler" : "runner"); g.noise(c.b, 60);
  }
  /** One bite out of the computer. */
  protected gnaw(bite: number = PAWNS.runner.panel) {
    const m = this.g.state; this.panel = Math.max(0, this.panel - bite * this.level.panel); m.panel = Math.ceil(this.panel); if (this.panel > 0) return;
    m.terminals[this.spot].state = "broken"; m.stage = "repair"; m.hush = false; for (const c of this.minds.values()) if (c.mode === "panel") c.mode = "hunt"; this.tell("broken");
  }
  protected door(c: Mind, id: string, yaw: number) {
    const { g } = this, x = c.b.x - Math.sin(yaw) * 0.3, z = c.b.z - Math.cos(yaw) * 0.3, r = PAWN.radius, n = g.world.doors.findIndex((s, i) => !g.state.doors[i].open && x + r > s.x0 && x - r < s.x1 && z + r > s.z0 && z - r < s.z1 && c.b.y + 1 > s.y0 && c.b.y < s.y1), d = g.state.doors[n];
    if (!d || d.lock || d.jam) { c.push = Math.max(0, c.push - DT); return; }
    c.push += DT; if (c.push < (d.bar ? PAWNS[c.kind].every : PAWNS[c.kind].door)) return; c.push = 0.01; g.emit({ e: "bite", pawn: id });
    if (d.bar) { d.bar = Math.max(0, d.bar - PAWNS[c.kind].bar); if (!d.bar) g.swing(n, true, "break"); } else g.swing(n, true, c.kind === "brute" || c.kind === "giant" ? "break" : "hand");
  }
}
