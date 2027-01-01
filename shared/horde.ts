// Zombies: rounds of small monsters breaking in through boarded doorways, and points to spend on guns, doors, perks and boards.
// The people, guns and doors are match.ts, the monsters are hunted.ts. This file adds the rounds and everything money buys.
import { gunSlot, list, partsKey } from "./bag.ts";
import { AMMO, AMMO_KINDS, WEAPONS, fitted } from "./items.ts";
import { Hunted, type Mind } from "./hunted.ts";
import type { Facing } from "./maps/types.ts";
import type { Game, Seat } from "./match.ts";
import { readShop } from "./shop.ts";
import type { Match, Player } from "./state.ts";
import { BOOSTS, DT, GIANT, HUMAN, MIGHT, PAWNS, PERKS, SWARM, ZOMBIES as Z, type Level, type PawnKind } from "./tuning.ts";
import type { Point, Solid, World } from "./world.ts";
import { world } from "./maps/index.ts";

const holes = new WeakMap<World, Solid[]>();
/** The boarded doorways, as walls. */
export function holesOf(w: World) { let l = holes.get(w); if (!l) holes.set(w, (l = (w.def.horde?.holes ?? []).map((i) => w.doors[i]))); return l; }
export const idOf = (m: Match, p: Player) => { for (const [id, q] of m.players) if (q === p) return id; return ""; };
export const hasPerk = (m: Match, p: Player, perk: string) => m.mode === "zombies" && m.phase === "play" && list(m.perks.get(idOf(m, p)) ?? "").includes(perk);

/** Something to use at a wall or a machine. n: which one of its kind. */
export type Stall = { kind: "stall"; what: "gun" | "perk" | "box" | "power" | "forge" | "ammo"; n: number };
/** The one in front of someone. */
export function stall(m: Match, p: Player, near: (x: number, z: number, reach: number) => number): Stall | null {
  const h = world("clinic").def.horde!, [where, who, gun] = m.box.split("|"); let best: Stall | null = null, far = Infinity;
  const look = (what: Stall["what"], at: Facing[]) => at.forEach((f, n) => { if (Math.abs(f.at[1] - p.y) > 2 || (what === "box" && (n !== Number(where) || (who && (!gun || m.players.get(who) !== p)))) || (what === "power" && m.power)) return; const d = near(f.at[0] + Math.sin(f.yaw) * 0.4, f.at[2] + Math.cos(f.yaw) * 0.4, 2); if (d < far) { far = d; best = { kind: "stall", what, n }; } });
  look("gun", h.guns); look("perk", h.perks); look("box", h.boxes); look("ammo", h.ammo); look("power", [h.power]); look("forge", [h.forge]); return best;
}
/** What it costs this person now, and why they can't have it. The browser shows the same. */
export function price(m: Match, p: Player, s: Stall): { cost: number; name: string; no?: string } {
  const h = world("clinic").def.horde!, id = idOf(m, p);
  if (s.what === "power") return { cost: 0, name: "Turn the power on" };
  if (s.what === "box") return m.box.split("|")[2] ? { cost: 0, name: `Take the ${WEAPONS[m.box.split("|")[2]].name}` } : { cost: Z.box, name: "Open the mystery box" };
  if (s.what === "perk") { const k = h.perks[s.n].kind, has = list(m.perks.get(id) ?? ""), { name, cost, what } = PERKS[k]; return { cost, name: `${name}: ${what.toLowerCase()}`, ...(has.includes(k) ? { no: "You have it" } : !m.power ? { no: "Needs power" } : has.length >= Z.perks ? { no: `${Z.perks} perks at most` } : {}) }; }
  if (s.what === "forge") { const gun = p.hands ? p[p.hands as "primary"] : ""; return { cost: Z.forge, name: gun ? `Upgrade the ${WEAPONS[gun].name}` : "Upgrade a gun", ...(!m.power ? { no: "Needs power" } : !gun ? { no: "Hold the gun first" } : list(m.forged.get(id) ?? "").includes(gun) ? { no: "Already upgraded" } : {}) }; }
  if (s.what === "ammo") {
    const gun = p.hands ? p[p.hands as "primary"] : "", w = WEAPONS[gun]; if (!w) return { cost: Z.refill, name: "Ammo", no: "Hold the gun it is for" }; if (gun === "pistol") return { cost: Z.refill, name: "Ammo", no: `The ${w.name} never runs out` };
    return { cost: Z.refill, name: `Fill up the ${w.name}`, ...(p.ammo[AMMO_KINDS.indexOf(w.ammo)] >= AMMO[w.ammo].most && p.mags[gunSlot(w.slot)] >= fitted(gun, p[partsKey(w.slot)]).magazine ? { no: "Full" } : {}) };
  }
  const { kind, cost } = h.guns[s.n], w = WEAPONS[kind]; if (p[w.slot] !== kind) return { cost, name: w.name }; const k = gunSlot(w.slot);
  return { cost: cost * Z.ammo, name: `Rounds for the ${w.name}`, ...(p.ammo[AMMO_KINDS.indexOf(w.ammo)] >= AMMO[w.ammo].most && p.mags[k] >= fitted(kind, p[partsKey(w.slot)]).magazine ? { no: "Full" } : {}) };
}
const up = ([a, b, most]: readonly [number, number, number], n: number) => Math.min(most, a + b * n);
/** How many come in a round for this many people. */
export const inRound = (r: number, people: number, level: Level) => Math.min(Z.most, Math.round((Z.count[0] + Z.count[1] * r + Z.count[2] * r * r) * (1 + Z.each * (people - 1)) * Z.level[level]));
/** How much more health than usual they have. */
export const tough = (r: number) => (Z.hp[0] + Z.hp[1] * Math.min(9, r)) * Z.hp[2] ** Math.max(0, r - 9);
/** The one kind that comes in this round, or "". */
export const special = (r: number): PawnKind | "" => (r % 4 || r % 5 === 0 ? "" : (r / 4) % 2 ? "crawler" : "stalker");

// Made on first use: match.ts, hunted.ts and this file import each other, and a class can only extend one that exists already
const rules = () => class Horde extends Hunted {
  private due: PawnKind[] = []; private wait: number = Z.first; private dropsLeft = 0; private lying = new Map<string, number>(); private boosts = new Map<string, number>(); private planks = new Map<string, number>();
  private boxLeft = 0; private boxGoes = 0; private boxLast = 0; private winds = new Map<string, number>(); private beast = false;
  private get h() { return this.g.world.def.horde!; }

  override begin() {
    const { g } = this, m = g.state; Object.assign(m, { stage: "break", round: 0, power: false, togo: 0, box: `${Math.floor(g.rnd() * this.h.boxes.length)}||`, boost: "", clock: 0, lift: "", exit: 0 }); this.boxGoes = this.goes();
    m.players.forEach((_, id) => { m.points.set(id, Z.start); m.kills.set(id, 0); m.forged.set(id, ""); m.perks.set(id, ""); });
  }
  /** How far on the round plays for health, speed and numbers: a big gun from the start brings tougher ones, and it wears off as the rounds catch up. */
  private get ahead() { const l = this.people().filter(([, p]) => !p.bot).map(([id]) => MIGHT[readShop(g_(this.g, id).bring).primary] ?? 0), r = this.g.state.round; return (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0) * Math.max(0, 1 - (r - 1) / Z.catch); }
  private goes = () => Z.boxStay[0] + Math.floor(this.g.rnd() * (Z.boxStay[1] - Z.boxStay[0]));
  override get front(): Point { return this.point(this.g.world.def.spawns[0]); }
  private get n() { return Math.max(1, this.people().reduce((n, [, p]) => n + (p.bot ? 0.6 : 1), 0)); }
  protected override pace(c: Mind) { return c.kind === "giant" ? 1 : c.kind === "brute" ? 1.1 : up(Z.pace, this.g.state.round - 1 + this.ahead); }
  protected override get bite() { return up(Z.bite, this.g.state.round) * this.level.hit; }
  protected override get ring() { return Z.ring; }
  protected override get wild() { const [a, z] = SWARM.wild; return Math.max(0, Math.min(1, (this.g.state.round - a + 1) / (z - a + 1))); }
  private area: Int16Array | null = null; private areaFor = "";
  /** Everywhere that can be walked to now. */
  private get open_() { const key = this.g.state.doors.map((d) => (d.lock ? 1 : d.jam ? 2 : 0)).join(""); if (key !== this.areaFor || !this.area) { this.areaFor = key; this.area = this.steps([this.g.world.nearest(this.front)]); } return this.area; }
  /** Someone squeezed in behind furniture or up against a wall counts as standing on the nearest open floor, so they are never out of reach. */
  protected override by(q: Player) { const w = this.g.world, i = w.beside(q), open = this.open_; if (open[i] >= 0) return i; const { p } = w.nav(); let best = i, far = 36; for (let k = 0; k < p.length; k++) if (open[k] >= 0) { const d = (p[k].x - q.x) ** 2 + (p[k].z - q.z) ** 2; if (d < far) { far = d; best = k; } } return best; }
  override punch(id: string, weapon: string) { const m = this.g.state; return (list(m.forged.get(id) ?? "").includes(weapon) ? Z.stronger : 1) * (list(m.perks.get(id) ?? "").includes("trigger") ? 1.33 : 1); }

  // ---- rounds

  override tick() {
    const { g } = this, m = g.state, dt = DT * g.fast;
    if (m.stage === "break") { if ((this.wait -= dt) <= 0) this.next_(); }
    else if (!this.due.length && !this.coming.length && !this.living) this.over();
    m.togo = Math.min(255, this.due.length + this.coming.length + this.living);
    this.spawning(dt); this.stray(dt); if (this.giantIn < Infinity && (this.giantIn -= dt) <= 0) this.walkIn();
    this.box(dt); this.lights(dt); this.mend(); this.beastly(); this.creatures();
  }
  private next_() {
    const { g } = this, m = g.state, r = ++m.round, one = special(r); m.stage = "fight"; this.dropsLeft = Z.drops; this.planks.clear();
    let n = inRound(r + this.ahead * 0.5, this.n, m.level as Level); if (one) n = Math.round(n * (one === "crawler" ? 0.9 : 0.5));
    const mix: [PawnKind, number][] = one ? [[one, 1]] : [["runner", 10], ["crawler", r >= 4 ? 3 : 0], ["screamer", r >= 6 ? 0.7 : 0], ["stalker", r >= 9 ? 1.2 : 0], ["brute", r >= 12 ? 0.4 : 0]], all = mix.reduce((s, [, k]) => s + k, 0);
    this.due = Array.from({ length: n }, () => { let k = g.rnd() * all; for (const [kind, w] of mix) if ((k -= w) <= 0) return kind; return "runner"; });
    if (r % 5 === 0) for (let k = 0; k < 1 + Math.floor(r / 10); k++) this.due.splice(Math.floor(this.due.length * (0.35 + 0.2 * k)), 0, "brute");
    if (r >= 10 && r % 5 === 0 && ![...this.minds.values()].some((c) => c.kind === "giant" && c.hp > 0)) this.giantIn = r % 10 === 0 || r > 20 ? 14 : Infinity;
    if (r >= 15 && r % 10 === 5 && !m.players.has("computer")) { this.alpha(); this.beast = true; }
    g.emit({ e: "round", n: r, kind: one });
  }
  override clear() { super.clear(); this.coming.length = 0; }
  override skip() { if (this.g.state.stage === "break") this.wait = 0; else { this.due.length = 0; this.clear(); } return "Next round"; }
  private over() {
    const { g } = this, m = g.state; m.stage = "break"; this.wait = Z.rest; g.emit({ e: "round", n: 0, kind: "" });
    if (special(m.round)) this.boost("", "ammo");
    let n = 0; m.players.forEach((p, id) => { // the ones who fell come back with the guns they chose, and no perk
      if (!p.monster && p.status === "dead") { g.place(p, id, g.world.def.spawns[n++ % 8], false); m.perks.set(id, ""); m.forged.set(id, ""); if (!m.points.has(id)) { m.points.set(id, Z.start); m.kills.set(id, 0); } g.outfit(p, g.seats.get(id)!); }
      if (p.bot && !p.monster) this.arm(p, m.round + 1);
    });
  }
  /** Any two guns, one gadget and one perk. The perk only comes with a new game. */
  override start(p: Player, id: string) { const l = readShop(g_(this.g, id).bring); this.gain(p, id, p.bot ? Object.keys(PERKS)[Math.floor(this.g.rnd() * 5)] : l.perk); }
  private gain(p: Player, id: string, perk: string) { if (!PERKS[perk]) return; const { perks } = this.g.state; perks.set(id, [...list(perks.get(id) ?? ""), perk].join()); if (perk === "blood") { p.maxHp = HUMAN.hp * 1.5; const s = g_(this.g, id); s.hp = p.hp = p.maxHp; } }
  /** Bots don't shop. They get better guns as the rounds go by, and full pockets between them. */
  private arm(p: Player, r: number) { const k = r < 3 ? "" : r < 7 ? "compact" : r < 12 ? "smg" : "rifle"; if (k && p.primary !== k) this.give(p, k); this.fill(p); if (r >= 12) this.g.state.forged.set(idOf(this.g.state, p), k); }
  private fill(p: Player) { for (const s of ["primary", "secondary"] as const) if (p[s]) { const w = fitted(p[s], p[partsKey(s)]); p.mags[gunSlot(s)] = w.magazine; p.ammo[AMMO_KINDS.indexOf(w.ammo)] = AMMO[w.ammo].most; } }
  private give(p: Player, kind: string) {
    const { slot, magazine, ammo } = WEAPONS[kind], id = idOf(this.g.state, p), s = g_(this.g, id), { forged } = this.g.state, old = p[slot]; if (old && old !== kind) forged.set(id, list(forged.get(id) ?? "").filter((k) => k !== old).join());
    p[slot] = kind; if (old !== kind) p[partsKey(slot)] = ""; p.mags[gunSlot(slot)] = magazine; p.ammo[AMMO_KINDS.indexOf(ammo)] = AMMO[ammo].most; p.hands = slot; s.reload = 0; p.reloading = 0;
  }

  /** Out of the dark behind the boards, in rooms people can get to, mostly the ones near them. */
  protected override spawning(dt: number) {
    const { g } = this, m = g.state, alive = Math.min(Z.alive[3], Math.round(Z.alive[0] + Z.alive[1] * m.round + Z.alive[2] * (this.n - 1)));
    for (const o of this.owed.splice(0)) this.due.unshift(o.kind); // whoever a screamer called
    if (this.due.length && (this.gap -= dt) <= 0 && this.living + this.coming.length < alive) {
      const at = this.pen(); this.gap = at ? Math.max(Z.gap[2], Z.gap[0] - Z.gap[1] * m.round) * (0.7 + g.rnd() * 0.6) : 0.5; if (at) this.coming.push({ at, left: 0.4, mode: "hunt", kind: this.due.shift()! });
    }
    for (const c of this.coming) if ((c.left -= DT) <= 0) this.born(c.at, c.kind);
    this.coming = this.coming.filter((c) => c.left > 0);
  }
  private born(at: Point, kind: PawnKind) { const id = this.add(at, "hunt", kind), c = this.minds.get(id)!, k = tough(this.g.state.round + this.ahead); c.hp *= k; this.g.state.pawns.get(id)!.hp = Math.min(255, Math.ceil(c.hp)); }
  private pen(): Point | null {
    const { g } = this, w = g.world, field = this.steps(this.people().filter(([, p]) => p.status === "up").map(([, p]) => this.by(p))), open = this.open_;
    const l = this.h.pens.map((s) => { const at = this.point(s); return { at, d: open[w.nearest(at)] < 0 ? -1 : field[w.nearest(at)] }; }).filter((x) => x.d >= 0).sort((a, b) => a.d - b.d); if (!l.length) return null;
    // Late on, some climb out in front of someone on the run, not all behind them
    const q = this.people()[0]?.[1], v = q ? Math.hypot(q.vx, q.vz) : 0; if (q && v > 1.5 && g.rnd() < this.wild * SWARM.front) { const f = l.filter(({ at, d }) => d < 45 && (at.x - q.x) * q.vx + (at.z - q.z) * q.vz > 0.4 * v * Math.hypot(at.x - q.x, at.z - q.z)); if (f.length) l.splice(0, l.length, ...f); }
    const { at } = l[Math.floor(g.rnd() ** 1.6 * Math.min(l.length, 7))]; return { x: at.x + (g.rnd() - 0.5) * 1.2, y: at.y, z: at.z + (g.rnd() - 0.5) * 1.2 };
  }

  private spots = new Map<string, Point & { n: number }>(); private look = 10;
  /** One that has got stuck somewhere, far from everyone, climbs out of another window, so a round always ends. */
  private stray(dt: number) {
    if ((this.look -= dt) > 0) return; this.look = 10; const people = this.people();
    for (const [id, c] of this.minds) {
      const was = this.spots.get(id), far = (q: Point) => Math.hypot(q.x - c.b.x, q.z - c.b.z), n = was && far(was) < 1 ? was.n + 1 : 0; this.spots.set(id, { x: c.b.x, y: c.b.y, z: c.b.z, n }); if (c.hp <= 0 || !n || (n < 4 && people.some(([, p]) => far(p) < 7)) || (n < 6 && this.g.world.roomAt({ x: c.b.x, y: c.b.y + 0.3, z: c.b.z })?.kind === "den")) continue;
      const at = this.pen(); if (at) { Object.assign(c.b, at, { vx: 0, vz: 0 }); c.node = c.to = -1; c.path = []; c.past.length = 0; }
    }
    for (const id of this.spots.keys()) if (!this.minds.has(id)) this.spots.delete(id);
  }

  // ---- the big ones

  private walkIn() {
    const { g } = this, at = this.hole(12, 200, 14, this.steps(this.people().map(([, p]) => g.world.beside(p)))) ?? this.pen(); if (!at) { this.giantIn = 2; return; } this.giantIn = Infinity;
    const c = this.minds.get(this.add(at, "roam", "giant"))!; this.whole = c.hp = Math.round(PAWNS.giant.hp * GIANT.level[g.state.level as Level] * (1 + GIANT.each * (this.n - 1)) * (0.7 + 0.03 * g.state.round)); c.hush = 0; this.sore = this.told = 0; this.prowl = 3; g.state.pawns.forEach((p) => { if (p.kind === "giant" && p.hp) p.hp = 100; }); this.tell("giant");
  }
  /** The Alpha down: a reward, and room for the next one. */
  private beastly() { const { g } = this, m = g.state, b = m.players.get("computer"); if (!this.beast || !b || b.status === "up") return; this.beast = false; m.monsterDead = false; this.prize({ x: b.x, y: b.y, z: b.z }); m.players.delete("computer"); g.seats.delete("computer"); }
  private prize(at: Point) { this.g.state.players.forEach((p, id) => { if (!p.monster) this.earn(id, Z.boss); }); this.lay("ammo", at); }

  // ---- points

  private earn(id: string, n: number) { const { points, players } = this.g.state, p = players.get(id); if (p && !p.monster) points.set(id, Math.min(4e9, (points.get(id) ?? 0) + n * (this.boosts.has("double") ? 2 : 1))); }
  private pay(id: string, cost: number) { const { points } = this.g.state, have = points.get(id) ?? 0; if (have < cost) return false; points.set(id, have - cost); return true; }
  override hurt(key: string, amount: number, by: string, head = false) {
    const { g } = this, m = g.state, id = key.slice(5), c = this.minds.get(id); if (!c) return; const was = c.hp, giant = c.kind === "giant"; if (this.boosts.has("one") && !giant) amount = Math.max(amount, c.hp);
    super.hurt(key, amount, by); if (was <= 0) return; this.earn(by, Z.hit); if (c.hp > 0) return;
    this.earn(by, head ? Z.head : Z.kill); m.kills.set(by, (m.kills.get(by) ?? 0) + 1); if (giant) return this.prize(c.b);
    if (this.dropsLeft > 0 && g.rnd() < (c.kind === "brute" ? 0.6 : Z.drop)) { this.dropsLeft--; const all = Object.keys(BOOSTS); this.lay(all[Math.floor(g.rnd() * all.length)], c.b); }
  }
  /** Boards put back, one at a time. Says whether there is room for another. */
  override plank(id: string, door: number) {
    const { g } = this, d = g.state.doors[door]; if (!d || d.bar >= 100) return false; const s = g.world.doors[door];
    for (const c of this.minds.values()) if (c.hp > 0 && c.b.x > s.x0 - 0.3 && c.b.x < s.x1 + 0.3 && c.b.z > s.z0 - 0.3 && c.b.z < s.z1 + 0.3) return true; // something is in the way
    d.bar = Math.min(100, d.bar + Z.plankHp); d.open = d.broken = false; const n = this.planks.get(id) ?? 0; this.planks.set(id, n + 1); if (n < Z.planks) this.earn(id, Z.plank); g.emit({ e: "plank", door }); return d.bar < 100;
  }
  override open(p: Player, door: number) {
    const { g } = this, d = g.state.doors[door], id = idOf(g.state, p), ok = this.pay(id, Number(d.lock)); g.emit({ e: "buy", id, what: "door", ok }); if (ok) { g.swing(door, true, "card"); d.broken = true; } // for good
  }
  override buy(id: string, p: Player, s: Stall) {
    const { g } = this, m = g.state, { cost, no } = price(m, p, s), ok = !no && this.pay(id, cost); let what: string = s.what;
    if (ok) {
      if (s.what === "gun") { const { kind } = this.h.guns[s.n]; what = kind; if (p[WEAPONS[kind].slot] === kind) this.fill1(p, kind); else this.give(p, kind); }
      else if (s.what === "perk") { what = this.h.perks[s.n].kind; this.gain(p, id, what); }
      else if (s.what === "ammo") { what = "refill"; this.fill1(p, p[p.hands as "primary"]); }
      else if (s.what === "power") { m.power = true; g.noise(p, 60); }
      else if (s.what === "forge") { const gun = p[p.hands as "primary"]; what = `+${gun}`; m.forged.set(id, [...list(m.forged.get(id) ?? ""), gun].join()); this.fill1(p, gun); }
      else { const [where, who, gun] = m.box.split("|"); if (who) { what = gun; this.give(p, gun); this.shut(); } else { m.box = `${where}|${id}|`; this.boxLeft = Z.boxPick; } }
    }
    g.emit({ e: "buy", id, what, ok });
  }
  private fill1(p: Player, kind: string) { const { slot, ammo } = WEAPONS[kind], w = fitted(kind, p[partsKey(slot)]); p.mags[gunSlot(slot)] = w.magazine; p.ammo[AMMO_KINDS.indexOf(ammo)] = AMMO[ammo].most; }

  // ---- the mystery box

  private box(dt: number) {
    const { g } = this, m = g.state, [where, who, gun] = m.box.split("|"); if (!who || (this.boxLeft -= dt) > 0) return; if (gun) return this.shut();
    const p = m.players.get(who), odds: Record<string, number> = { revolver: 3, smg: 3, compact: 3, double: 3, rifle: 3, drum: 2.2, lmg: 2 }, l = Object.entries(odds).filter(([k]) => p?.[WEAPONS[k].slot] !== k); let k = g.rnd() * l.reduce((n, [, x]) => n + x, 0), out = l[0][0]; for (const [kind, x] of l) if ((k -= x) <= 0) { out = kind; break; }
    m.box = `${where}|${who}|${out}`; this.boxLeft = Z.boxWait;
  }
  /** Shut again. After a few goes it turns up somewhere else. */
  private shut() { const { g } = this, m = g.state, n = this.h.boxes.length; let where = Number(m.box.split("|")[0]); if (++this.boxLast >= this.boxGoes) { this.boxLast = 0; this.boxGoes = this.goes(); where = (where + 1 + Math.floor(g.rnd() * (n - 1))) % n; } m.box = `${where}||`; }

  // ---- power-ups

  private lay(kind: string, at: Point) { this.lying.set(this.g.lay(`boost:${kind}`, [at.x, at.y, at.z], 1), Z.dropStay); }
  private lights(dt: number) {
    const { g } = this, m = g.state;
    for (const [key, left] of this.lying) { const i = m.items.get(key); let who = ""; if (i) for (const [id, p] of this.people()) if (!p.bot && p.status === "up" && Math.abs(p.y - i.y) < 1.5 && Math.hypot(p.x - i.x, p.z - i.z) < 1) who = id; if (i && !who && left > dt) { this.lying.set(key, left - dt); continue; } this.lying.delete(key); m.items.delete(key); if (i && who) this.boost(who, i.kind.slice(6)); }
    for (const [k, left] of this.boosts) if (left <= dt) this.boosts.delete(k); else this.boosts.set(k, left - dt);
    const line = [...this.boosts].map(([k, n]) => `${k}:${Math.ceil(n)}`).join(); if (line !== m.boost) m.boost = line;
  }
  private boost(id: string, what: string) {
    const { g } = this, m = g.state, all = (n: number) => m.players.forEach((_, k) => this.earn(k, n)); g.emit({ e: "boost", id, what });
    if (what === "ammo") m.players.forEach((p) => { if (!p.monster) this.fill(p); });
    else if (what === "clear") { for (const [k, c] of this.minds) if (c.hp > 0 && c.kind !== "giant") { c.rose = true; super.hurt(`pawn:${k}`, c.hp, ""); } all(Z.clear); }
    else if (what === "boards") { for (const n of this.h.holes) Object.assign(m.doors[n], { bar: 100, open: false, broken: false }); all(Z.boards); }
    else this.boosts.set(what, Z.boost);
  }

  /** Health comes back when nothing has hurt you for a while, and second wind gets you up once. */
  private mend() {
    const { g } = this, m = g.state;
    for (const [id, p] of this.people()) {
      if (p.secondary === "pistol" && p.ammo[0] !== AMMO.light.most) p.ammo[0] = AMMO.light.most; // endless rounds for the 1911 (Gus), so nobody is ever left with nothing
      const s = g_(g, id); if (p.status === "up") { this.winds.delete(id); if (s.calm > Z.regen[0] && s.hp < p.maxHp) s.hp = Math.min(p.maxHp, s.hp + Z.regen[1] * DT); continue; }
      const has = list(m.perks.get(id) ?? ""); if (!has.includes("wind")) continue; const n = (this.winds.get(id) ?? 0) + DT; this.winds.set(id, n); if (n < Z.wind) continue;
      this.winds.delete(id); m.perks.set(id, has.filter((k) => k !== "wind").join()); Object.assign(p, { status: "up", bleed: 0 }); s.hp = p.hp = 60; s.calm = 0; s.saves = 0; for (const c of this.minds.values()) if (c.hp > 0 && c.kind !== "giant" && Math.hypot(c.b.x - p.x, c.b.z - p.z) < 6) { c.stand = 2.5; c.wind = 0; } /* everything near reels, so it is worth something */ g.emit({ e: "saved", id });
    }
  }
};
const g_ = (g: Game, id: string): Seat => g.seats.get(id)!;
let made: ReturnType<typeof rules> | null = null;
export const newHorde = (g: Game) => new (made ??= rules())(g);
export type Horde = ReturnType<typeof newHorde>;
