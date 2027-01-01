// The rules of a round. The server runs this for every room; playing alone runs the very same code in the browser.
import { add, everything, fresh, gear, gunSlot, list, partsKey, remove, setGear, type Thing } from "./bag.ts";
import { Bot } from "./bot.ts";
import { aboard, atLift, headroom, Hunted } from "./hunted.ts";
import { newDuel } from "./duel.ts";
import { hasPerk, holesOf, newHorde, stall, type Stall } from "./horde.ts";
import { Mate } from "./mate.ts";
import { random } from "./circuit.ts";
import { readLook } from "./look.ts";
import { computers, lootRound } from "./loot.ts";
import { DUELS, MAPS, placeOf, world } from "./maps/index.ts";
import { checkPuzzle, makeBreakers } from "./puzzles.ts";
import { inside, type Spot } from "./maps/types.ts";
import { AIM, FIRE, FLY, GEAR as GEARBUTTON, HEAL, LUNGE, RELOAD, SNEAK, SWAP, USE, cleanInput, newBody, step, type Env, type Input } from "./sim.ts";
import { Device, Door, Item, Match, Player, Terminal, type GameEvent } from "./state.ts";
import { Admin, FORMS } from "./admin.ts";
import { AMMO, AMMO_KINDS, fitted, keyFor, PARTS, PART_SLOTS, WEAPONS, type Weapon, GEAR } from "./items.ts";
import { ALPHA, BOT, CARRY, DOOR, DT, GUN, HEALTH, HIDE, HUMAN, LEVELS, MATE, MONSTER, NET, BARRIER, HUNTED, POWER, POWERS, ROUND, SOUND, THROW, TICK, VAULT_LOOT, type Level, CREW, ZOMBIES, PAWNS, type PawnKind } from "./tuning.ts";
import { enters, toSolid, type Point, type Solid, type World } from "./world.ts";

type Where = { tick: number; x: number; y: number; z: number; h: number };
export type Seat = {
  queue: Input[]; budget: number; last: number; held: number; past: Where[];
  hp: number; shield: number; calm: number; // calm: seconds since last hurt
  wait: number; reload: number; bleed: number; saves: number;
  stun: number; resist: number;
  disrupt: number; grip: number; vanish: number; winded: number; zapped: number; // monster powers, and what they do to people
  push: number; door: number; // how long the monster has been shoving which door
  // Hiding: the last tick a monster saw them, whether it saw them go in, and where they got in from
  seenAt: number; spotted: boolean; from: Point; sneak: number; sneakWait: number; work: number; hackLeft: number; hackTime: number; strode: number; leapHit: boolean;
  grabs: boolean; // in a headset: things are taken by hand, and the Use button leaves them alone
  bring: string; // Hunted: a gun from what they saved, "kind|parts"
  bot: Bot | null; mate: Mate | null; // the computer monster, or a computer looter
};

/** What the monster brings if nobody picks, and what the computer always brings. */
const KIT = "lunge,stalker,blackout";

const envs = new Map<string, Env>();
/** The map and the doors that are solid for this player right now. Browsers use it too, to predict their own movement. */
export function envFor(m: Match, p: { monster: boolean }): Env {
  const open = m.vault === "open" || m.vault === "closing", out = m.exits === "open", lift = m.lift === "here" ? m.exit : -1; let key = `${placeOf(m)}|${open}${out}${lift}${p.monster}|`;
  m.doors.forEach((d) => { key += d.open ? 1 : 0; });
  let e = envs.get(key);
  if (!e) {
    if (envs.size > 400) envs.clear();
    const w = world(placeOf(m)), { gates } = w.def;
    // The monster can never walk out of the exits
    envs.set(key, (e = { world: w, monster: p.monster, shut: [...(open ? [] : [toSolid(gates.vault)]), ...gates.exits.filter((_, i) => p.monster || !(out || i === lift)).map(toSolid), ...w.doors.filter((_, i) => m.doors[i] && !m.doors[i].open && (p.monster || w.def.doors[i].lock !== "boards"))] }));
  }
  return e;
}
/** envFor, plus whatever is slowing this player on this input. The browser must use the same to predict. */
export function moveEnv(m: Match, p: Player, i: Input): Env { const e = walkEnv(m, p, i); if (m.free.size) for (const [id, q] of m.players) if (q === p && m.free.has(id)) return { ...e, fly: true }; return e; }
function walkEnv(m: Match, p: Player, i: Input): Env {
  const env = envFor(m, p);
  if (p.hidden >= 0 || p.stunned || p.vanished) return { ...env, slow: 0, leap: "ambush" };
  if (p.monster) { let k = 1; if (m.forms.size) for (const [id, f] of m.forms) if (m.players.get(id) === p) k = FORMS[f]?.speed ?? 1; return { ...env, leap: p.kit.split(",")[0] as Env["leap"], ...(k === 1 ? {} : { slow: k }) }; }
  if (m.mode === "zombies" && m.phase === "play") { const e = moveHuman(env, p, i); return { ...e, shut: [...env.shut!, ...holesOf(env.world)], slow: (e.slow ?? 1) * (p.status === "up" && hasPerk(m, p, "feet") ? 1.14 : 1) }; } // nobody climbs out through the boards
  if (p.winded || p.zapped) return { ...moveHuman(env, p, i), winded: !!p.winded, dark: !!p.zapped };
  return moveHuman(env, p, i);
}
function moveHuman(env: Env, p: Player, i: Input): Env {
  if (p.status === "down") return { ...env, down: true };
  if (p.using === "h:bandage") return { ...env, slow: HEALTH.bandageSlow };
  return i.buttons & AIM && p.hands && !p.reloading ? { ...env, slow: GUN.aimSlow } : env;
}
export const shutDoors = (m: Match): Solid[] => envFor(m, { monster: false }).shut!;
export const eyeOf = (p: { x: number; y: number; z: number; crouch: boolean; monster: boolean }): Point => ({ x: p.x, y: p.y + (p.monster ? MONSTER.standEye : p.crouch ? HUMAN.crouchEye : HUMAN.standEye), z: p.z });

/** Where a shot starts and which way it goes. Everyone shoots from the eye along their view, except in a headset, where it is the gun's own barrel. A hand put through a wall stays on this side of it. */
export function gunLine(w: World, eye: Point, i: Input, shut: Solid[]): { a: Point; yaw: number; pitch: number } {
  if (!i.aim) return { a: eye, yaw: i.yaw, pitch: i.pitch };
  const [yaw, pitch, x, y, z] = i.aim, far = Math.hypot(x, y, z); if (far < 0.01) return { a: eye, yaw, pitch };
  const past = 1 + 0.05 / far, t = w.firstHit(eye, { x: eye.x + x * past, y: eye.y + y * past, z: eye.z + z * past }, shut), k = t < 1 ? Math.max(0, t * past - 0.05 / far) : 1;
  return { a: { x: eye.x + x * k, y: eye.y + y * k, z: eye.z + z * k }, yaw, pitch };
}

export type Use = { kind: "item"; id: string } | { kind: "terminal"; spot: number } | { kind: "sabotage"; what: "exits" | "vault" } | { kind: "save"; id: string }
  | { kind: "repair"; spot: number } | { kind: "lift" } | { kind: "start" } | { kind: "look" } | { kind: "shop" } | { kind: "map" } | { kind: "level" } | { kind: "door"; door: number } | { kind: "hide"; hide: number } | { kind: "unhide" } | { kind: "bench"; bench: number } | { kind: "search"; hide: number } | { kind: "ask"; id: string } | Stall | { kind: "plank"; door: number };
/** Still in the building: standing or down. */
const alive = (p: Player) => p.status === "up" || p.status === "down";

/** What pressing "use" would do from here. The browser shows the same answer as the prompt. */
/** What the Use button would do here. items: false for someone in a headset, who takes things with his hands. */
export function usable(m: Match, p: Player, items = true): Use | null {
  if (m.phase === "results" || p.status !== "up") return null;
  const { def } = world(placeOf(m)), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const near = (x: number, z: number, reach: number) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); return d > reach ? Infinity : d < 0.7 ? d : (dx * fx + dz * fz) / d < 0.35 ? Infinity : d; };
  if (p.hidden >= 0) return { kind: "unhide" };
  if (p.monster) {
    const hide = def.hides.findIndex((h) => Math.abs(h.at[1] - p.y) < 1.5 && near(h.at[0], h.at[2], HIDE.reach) < Infinity);
    for (const what of ["exits", "vault"] as const) {
      if (m[what] !== "open") continue;
      const [x, , z] = def.generators[what].at;
      if (Math.abs(p.x - x) < 2.5 && Math.abs(p.z - z) < 1.9) return { kind: "sabotage", what };
    }
    return hide < 0 ? null : { kind: "search", hide };
  }
  const hall = m.phase === "lobby" ? def.hall : undefined;
  if (hall) for (const kind of ["start", "map", "level"] as const) { const { at } = hall[kind]; if (Math.abs(p.x - at[0]) < 1.5 && Math.abs(p.z - at[2]) < 2.4 && near(at[0], at[2], 3) < Infinity) return m.players.get(m.host) === p ? { kind } : null; }
  if (m.stage === "escape" && !m.lift && atLift(toSolid(def.gates.exits[m.exit]), p)) return { kind: "lift" };
  if (hall) for (const [kind, { at }] of [["look", hall.table], ["shop", hall.shop]] as const) if (Math.hypot(p.x - at[0], p.z - at[2]) < ROUND.reach + (kind === "shop" ? 0.5 : 0) && near(at[0], at[2], ROUND.reach + 0.5) < Infinity) return { kind };
  let best: Use | null = null, far = Infinity;
  const eye = eyeOf(p), shut = shutDoors(m); // nothing is reached through a shut door
  if (items) m.items.forEach((i, id) => { if (i.kind.startsWith("boost:")) return; const d = near(i.x, i.z, ROUND.reach); if (d < far && Math.abs(i.y - p.y) < 1.9 && !shut.some((s) => enters(s, eye, { x: i.x, y: i.y + 0.1, z: i.z }) >= 0)) { far = d; best = { kind: "item", id }; } });
  m.terminals.forEach((t, spot) => { const s = def.terminals[t.spot]; const d = near(s.at[0], s.at[2], ROUND.reach) - (t.kind ? 1.2 : 0); /* Hunted: the job comes before whatever lies around it */ if (d < far && Math.abs(s.at[1] - 1.45 - p.y) < 1.9 && (t.state === "locked" || t.state === "broken")) { far = d; best = { kind: t.state === "broken" ? "repair" : "terminal", spot }; } });
  m.players.forEach((q, id) => { if (q === p || q.status !== "down") return; const d = near(q.x, q.z, ROUND.reach); if (d < far && Math.abs(q.y - p.y) < 1.9) { far = d; best = { kind: "save", id }; } });
  if (!hall) def.hides.forEach((h, hide) => { const d = near(h.at[0], h.at[2], HIDE.reach); if (d < far && Math.abs(h.at[1] - p.y) < 1.5 && ![...m.players.values()].some((q) => q.hidden === hide)) { far = d; best = { kind: "hide", hide }; } });
  def.benches.forEach((b, bench) => { const d = near(b.at[0] + Math.sin(b.yaw) * 0.6, b.at[2] + Math.cos(b.yaw) * 0.6, ROUND.reach); if (d < far && Math.abs(b.at[1] - p.y) < 1.5) { far = d; best = { kind: "bench", bench }; } });
  // A door counts as a little further off, so things lying by it are picked up first
  def.doors.forEach((o, door) => {
    const boards = o.lock === "boards"; if ((boards ? m.phase !== "play" || m.doors[door].bar >= 100 : m.doors[door]?.broken) || Math.abs(o.at[1] - p.y) > 1.9) return;
    const half = o.w / 2, x = o.along === "x" ? Math.max(o.at[0] - half, Math.min(o.at[0] + half, p.x)) : o.at[0], z = o.along === "z" ? Math.max(o.at[2] - half, Math.min(o.at[2] + half, p.z)) : o.at[2];
    const d = near(x, z, ROUND.reach) + 0.3;
    if (d < far) { far = d; best = { kind: boards ? "plank" : "door", door }; }
  });
  if (def.horde && m.phase === "play" && (best as Use | null)?.kind !== "save") { const s = stall(m, p, near); if (s) return s; }
  // A bot you look straight at, if there is nothing else to use. One that already follows someone else is left alone
  if (!best && !p.bot && m.phase === "play") m.players.forEach((q, id) => {
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (!q.bot || q.monster || q.status !== "up" || q.hidden >= 0 || q.using || d > MATE.behind + 0.6 || d >= far || Math.abs(q.y - p.y) > 1.9 || (dx * fx + dz * fz) / (d || 1) < 0.9 || (q.follow && m.players.get(q.follow) !== p)) return;
    far = d; best = { kind: "ask", id };
  });
  return best;
}
import { readShop, writeShop } from "./shop.ts";
export { hasRoom } from "./bag.ts";

/** Is there smoke between these two? */
export function smoky(m: Match, a: Point, b: Point) {
  const dx = b.x - a.x, dz = b.z - a.z, len = dx * dx + dz * dz;
  if (len < THROW.closeSight ** 2) return false;
  for (const d of m.devices.values()) {
    if (d.kind !== "smoke" || !d.on || Math.abs(d.y - a.y) > 3) continue;
    const t = Math.max(0, Math.min(1, ((d.x - a.x) * dx + (d.z - a.z) * dz) / len));
    if (Math.hypot(a.x + dx * t - d.x, a.z + dz * t - d.z) < THROW.smokeRadius) return true;
  }
  return false;
}

/** Is the computer going to be the monster? With one real person it is, unless they chose to hunt the bots. */
export const computerHunts = (m: Match) => { if (m.mode !== "heist" && m.mode !== "hunted") return true; let real = 0; m.players.forEach((p) => { if (!p.bot) real++; }); return m.players.size < 2 || (!m.hostHunts && (m.vsBot || real < 2)); };
/** Easy, normal, hard, and round again. */
export const nextLevel = (l: string): string => { const all = Object.keys(LEVELS); return all[(all.indexOf(l) + 1) % all.length]; };
/** Hunted's own state when there is no such round. */
const NOTHING = { stage: "", upload: 0, panel: 0, clock: 0, lift: "", liftLeft: 0, exit: 0, round: 0, power: false, togo: 0, box: "", boost: "" };
const EVERY_PART = Object.keys(PARTS).join();

export class Game {
  readonly state = new Match();
  seats = new Map<string, Seat>();
  lastMonster = "";
  /** Where noise has been made since the computer monster last thought about it. */
  readonly activity: Point[] = [];
  private count = 0; private results = 0; private round = 0; private lock = 0; private vaultTime = 0; private nextItem = 0;
  readonly rnd: () => number;

  hunted: Hunted | null = null;
  readonly admin = new Admin(this);
  fast = 1; // for tests and development: Hunted's clocks run this many times faster
  constructor(readonly emit: (ev: GameEvent) => void = () => {}, seed = (Math.random() * 2 ** 31) | 0) {
    this.rnd = random(seed);
    Object.assign(this.state, { ...NOTHING, mode: "heist", map: MAPS[0].id, level: "normal", phase: "lobby", giant: false, vsBot: false, hostHunts: false, bots: 0, tick: 0, countdown: 0, done: 0, exits: "shut", vault: "shut", vaultLeft: 0, lockLeft: 0, roundLeft: 0, monsterDead: false, resultsLeft: 0 });
    this.hall();
  }

  get world(): World { return world(placeOf(this.state)); }
  see(a: Point, b: Point) { return this.world.firstHit(a, b, shutDoors(this.state)); }

  /** Heist, or Hunted, which so far only has the bunker. */
  setMode(mode: string) { const m = this.state; if (m.phase !== "lobby" || !["heist", "hunted", "zombies", "duel"].includes(mode)) return; m.mode = "heist"; m.map = "bunker"; m.players.forEach((p) => { p.ready = false; }); if (mode === "zombies") m.map = "clinic"; if (mode === "duel") m.map = DUELS[0].id; m.mode = mode; m.vsBot = mode === "hunted"; m.hostHunts = false; /* in Hunted the computer is the Alpha unless the host says otherwise */ this.starting = false; this.fill(); }
  /** A saved gun someone wants to take into the next Hunted round. */
  bring(id: string, what: unknown) {
    const s = this.seats.get(id); if (s && this.state.phase === "lobby") s.bring = writeShop(readShop(what));
  }
  /** Changes the map while everyone is still waiting. */
  setMap(id: string) {
    const m = this.state; if (m.phase !== "lobby" || id === m.map || !(m.mode === "duel" ? DUELS : m.mode === "heist" ? MAPS : []).some((x) => x.id === id)) return;
    m.map = id; this.starting = false; m.players.forEach((p) => { p.ready = false; });
  }
  /** Lays out the waiting hall: one of every gun, never used up. */
  private hall() { this.shutAll(); Object.keys(WEAPONS).forEach((k, i) => this.lay(k, this.world.def.hall?.guns[i])); }
  private starting = false;
  /** The host starts the round, or calls it off during the countdown. */
  go(id: string) { if (this.state.phase === "lobby" && id === this.state.host) this.starting = !this.starting; }
  /** The first person in is the host. If they leave or drop, the next one is. */
  pickHost() { const m = this.state; if (!m.players.get(m.host)?.connected) m.host = [...m.players].find(([, p]) => p.connected && !p.bot)?.[0] ?? ""; }
  /** How sharp the computer monster is. */
  setGiant(on: unknown) { if (this.state.phase === "lobby") this.state.giant = on === true; }
  setLevel(level: string) { if (this.state.phase === "lobby" && Object.hasOwn(LEVELS, level)) this.state.level = level; }
  private clearDevices() { this.state.devices.clear(); this.flying.clear(); this.jammers.clear(); }
  private shutAll() { const m = this.state; m.doors.clear(); for (const d of this.world.def.doors) { const o = new Door(); Object.assign(o, { open: false, lock: d.lock === "boards" ? "" : d.lock ?? "", broken: false, bar: d.lock === "boards" ? 100 : 0, jam: 0 }); m.doors.push(o); } }

  // ---- people coming and going

  /** How many computer looters the host wants. People come first: with eight of them there is no room for any. */
  setBots(n: unknown) { if (this.state.phase === "lobby" && Number.isInteger(n)) { this.state.bots = Math.max(0, Math.min(NET.maxPlayers - 1, n as number)); this.fill(); } }
  private fill() {
    const m = this.state; if (m.phase !== "lobby") return;
    const mates = [...this.seats].filter(([, s]) => s.mate).map(([id]) => id), want = m.mode === "duel" ? (m.players.size - mates.length < 2 ? 1 : 0) : Math.min(m.bots, NET.maxPlayers - (m.players.size - mates.length)); // in a 1v1 the computer only fills in for a missing person
    for (const id of mates.splice(want)) { m.players.delete(id); this.seats.delete(id); }
    for (let n = mates.length; n < want; n++) {
      const used = [...m.players.values()].map((p) => p.name), name = MATE.names.map((x) => `${x} (bot)`).find((x) => !used.includes(x))!;
      const p = this.join(`bot:${name}`, name); p.bot = true; this.seats.get(`bot:${name}`)!.mate = new Mate(this.rnd);
    }
  }
  /** Any bot may put a question to this person only once in a while. */
  mayAsk(id: string) { if (this.state.tick - (this.askedAt.get(id) ?? -1e9) < MATE.askGap * TICK) return false; this.askedAt.set(id, this.state.tick); return true; }
  private askedAt = new Map<string, number>(); private alone = 0;
  say(id: string, text: string) { this.emit({ e: "say", id, text }); }
  /** A bot done with a puzzle, right or wrong. */
  crack(id: string, ok: boolean) {
    const p = this.state.players.get(id)!; if (p.using[0] !== "t") return; const spot = Number(p.using.slice(1)), t = this.state.terminals[spot];
    if (t.kind) { if (ok) { if (t.kind === "hack") t.step = HUNTED.locks; this.finish(id, p, spot); } else { this.emit({ e: "slip", id, spot }); this.noise(p, HUNTED.slipNoise); } return; }
    if (ok) this.finish(id, p, spot); else this.jam(id, p, spot);
  }

  join(id: string, name: string, bot: Bot | null = null) {
    const p = new Player(), used = [...this.state.players.values()].map((q) => q.name);
    let n = 1; while (used.includes(`Player ${n}`)) n++;
    p.name = name || `Player ${n}`; p.kit = KIT; p.connected = true; p.bot = !!bot; p.ready = false; p.seq = 0;
    this.seats.set(id, { queue: [], budget: 0, grabs: false, last: 0, held: 0, past: [], hp: 0, shield: 0, calm: 99, wait: 0, reload: 0, bleed: 0, saves: 0, disrupt: 0, grip: 0, vanish: 0, winded: 0, zapped: 0, stun: 0, resist: 0, push: 0, door: -1, seenAt: -1e9, spotted: false, from: { x: 0, y: 0, z: 0 }, sneak: 0, sneakWait: 0, work: 0, hackLeft: 0, hackTime: 0, strode: 0, leapHit: false, bring: "", bot, mate: null });
    this.place(p, id, this.world.def.spawns[Math.min(this.state.players.size, 7)], false);
    // Someone who arrives mid-round watches until the next one
    if (this.state.phase !== "lobby" && !bot) p.status = "dead";
    this.state.players.set(id, p); this.pickHost(); if (!bot && !id.startsWith("bot:")) this.fill();
    return p;
  }

  leave(id: string) {
    const p = this.state.players.get(id); if (!p) return; if (this.admin.kept.has(id)) this.admin.back(id); this.state.free.delete(id); this.admin.safe.delete(id);
    if (this.state.phase === "play" && p.monster && p.status === "up") {
      // The hunt goes on: the computer takes over
      p.bot = true; p.name = "The computer"; p.connected = true; this.seats.get(id)!.bot = new Bot(this.rnd, this.state.level as Level); return;
    }
    if (alive(p) && this.state.phase === "play") this.drop(p);
    this.stopUsing(p, id);
    this.state.looks.delete(id); this.state.players.delete(id); this.seats.delete(id); this.pickHost(); this.fill();
  }

  ready(id: string, yes: boolean) { const p = this.state.players.get(id); if (p && this.state.phase === "lobby") p.ready = yes; }
  /** Who the monster is: the computer, the host, or any of the people. */
  setBot(yes: boolean, host = false) { if (this.state.phase === "lobby") { this.state.vsBot = yes; this.state.hostHunts = !yes && host; this.state.players.forEach((p) => { p.ready = false; }); } }

  input(id: string, list: unknown) {
    const seat = this.seats.get(id); if (!seat || !Array.isArray(list)) return;
    for (const raw of list.slice(0, TICK)) {
      const i = cleanInput(raw);
      if (!i || i.seq <= seat.last || i.seq > 0xffffffff) continue;
      seat.last = i.seq; seat.queue.push(i);
    }
    if (seat.queue.length > TICK) seat.queue.splice(0, seat.queue.length - TICK);
  }

  /** A finished puzzle. It is checked here, so claiming "solved" is not enough. */
  solve(id: string, answer: unknown) {
    const p = this.state.players.get(id), seat = this.seats.get(id); if (!p || !seat || !p.using.startsWith("t")) return;
    const spot = Number(p.using.slice(1)), t = this.state.terminals[spot];
    if (!t || t.user !== id || !Array.isArray(answer)) return;
    if (t.kind === "hack") return this.hunted?.pulse(id, p, spot, answer, seat.hackTime);
    if (seat.hackTime < ROUND.minHack) return;
    if (t.kind === "power") { const { sequence } = makeBreakers(t.seed); if (answer.length === sequence.length && sequence.every((v, i) => v === answer[i])) this.finish(id, p, spot); return; }
    if (!checkPuzzle(t.seed, answer as number[])) return this.jam(id, p, spot);
    this.finish(id, p, spot);
  }
  finish(id: string, p: Player, spot: number) {
    const t = this.state.terminals[spot];
    t.state = "done"; t.user = ""; t.left = 0; p.using = "";
    if (this.state.mode === "hunted") { this.emit({ e: "solved", id, spot }); return this.hunted!.solved(spot); }
    this.state.done++;
    this.emit({ e: "solved", id, spot });
    if (this.state.done >= Math.min(this.state.need, this.state.terminals.length)) this.unlockAll();
  }
  /** A mistake: the computer is out for a while, with a new puzzle, and the monster hears it. */
  private jam(id: string, p: Player, spot: number) {
    const t = this.state.terminals[spot];
    p.using = ""; t.user = ""; t.state = "jammed"; t.left = ROUND.jam; t.seed = this.seed(); this.jams.set(spot, ROUND.jam);
    this.emit({ e: "fail", id, spot }); this.noise(p, 200);
  }

  /** What someone wears. Only before a round, and only things that exist. */
  dress(id: string, look: unknown) { if (this.state.players.has(id) && this.state.phase === "lobby" && readLook(look)) this.state.looks.set(id, look as string); }

  /** The monster picks its powers before the round. */
  kit(id: string, kit: unknown) {
    const p = this.state.players.get(id); if (!p || this.state.phase !== "lobby" || typeof kit !== "string") return;
    const picks = kit.split(",");
    if (picks.length === 3 && picks.every((k, i) => Object.hasOwn(POWERS[i], k))) p.kit = kit;
  }

  /** Bag buttons. Everything here comes off the network, so it is all checked. */
  act(id: string, msg: unknown) {
    const p = this.state.players.get(id), seat = this.seats.get(id);
    if (p?.monster && this.hunted && this.state.phase === "play" && msg && typeof msg === "object" && (msg as { do?: unknown }).do === "order") return this.hunted.order(id, p, (msg as { what?: unknown }).what);
    if (seat && msg && typeof msg === "object" && (msg as { do?: unknown }).do === "headset") { seat.grabs = (msg as { what?: unknown }).what === "on"; return; }
    if (!p || !seat || this.state.phase === "results" || p.monster || p.status !== "up" || !msg || typeof msg !== "object") return;
    const { do: verb, what } = msg as { do?: unknown; what?: unknown };
    if (typeof what !== "string") return;
    if (this.state.phase === "lobby" && !["hands", "fit", "strip", "grab"].includes(verb as string)) return;
    if (verb === "hands" && (what === "" || ((what === "primary" || what === "secondary") && p[what]))) this.hold(p, seat, what);
    else if (verb === "gear" && gear(p).has(what)) p.chosen = what;
    else if (verb === "drop") { const x = this.without(p, seat, what); if (x) this.scatter(p, x, 0); }
    else if (verb === "grab") this.grab(id, p, seat, what);
    else if (verb === "give") this.give(id, p, seat, what);
    else if ((verb === "fit" || verb === "strip") && p.using[0] === "b") this.workbench(p, verb, what);
    else if (verb === "heal" && (what === "bandage" || what === "medkit")) this.heal(p, seat, what);
  }
  /** what: "primary:dot" to fit a spare part, "primary:optic" to take one off. */
  private workbench(p: Player, verb: "fit" | "strip", what: string) {
    const [slot, name] = what.split(":");
    if ((slot !== "primary" && slot !== "secondary") || !p[slot]) return;
    const key = partsKey(slot), on = PART_SLOTS.map((_, i) => p[key].split(",")[i] ?? ""), spare = list(p.spare);
    if (verb === "fit") {
      const at = spare.indexOf(name);
      if (at < 0 || !Object.hasOwn(PARTS, name)) return;
      const i = PART_SLOTS.indexOf(PARTS[name].slot), old = on[i];
      spare.splice(at, 1); if (old) spare.push(old); on[i] = name;
    } else {
      const i = PART_SLOTS.indexOf(name as "optic");
      if (i < 0 || !on[i] || (this.state.phase !== "lobby" && spare.length >= CARRY.parts)) return;
      spare.push(on[i]); on[i] = "";
    }
    p[key] = on.some(Boolean) ? on.join() : ""; p.spare = spare.join();
  }
  private without(p: Player, seat: Seat, what: string) {
    if (what === p.hands) { seat.reload = 0; p.reloading = 0; }
    return remove(p, what);
  }
  private give(id: string, p: Player, seat: Seat, what: string) {
    let to: Player | null = null, far: number = ROUND.reach;
    this.state.players.forEach((q, other) => {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (other !== id && !q.monster && q.status === "up" && q.hidden < 0 && d <= far && Math.abs(q.y - p.y) < 1.9 && this.see(eyeOf(p), eyeOf(q)) === 1) { to = q; far = d; }
    });
    const mate = to as Player | null, x = mate && this.without(p, seat, what);
    if (!mate || !x) return;
    const got = add(mate, x.kind, x.n, x.parts);
    if (!got) { add(p, x.kind, x.n, x.parts); return; }
    if (got.left) add(p, x.kind, got.left);
    if (got.swapped) this.scatter(mate, got.swapped, 0);
  }

  // ---- one tick of the whole room

  tick() {
    const m = this.state; m.tick++;
    for (const [id, seat] of [...this.seats]) {
      const p = m.players.get(id); if (!p) continue;
      if (seat.bot) { this.move(id, p, seat, m.phase === "play" && p.status === "up" ? seat.bot.think(this, id, p) : { seq: 0, mx: 0, mz: 0, yaw: p.yaw, pitch: 0, buttons: 0 }); }
      else if (seat.mate) this.move(id, p, seat, m.phase === "play" && alive(p) ? this.hunted?.drive(id, p) ?? seat.mate.think(this, id, p) : seat.mate.idle(this, p));
      else {
        // One tick of real time buys one tick of movement, so sending inputs faster gains nothing
        seat.budget = Math.min(NET.catchUpTicks, seat.budget + 1);
        while (seat.budget >= 1 && seat.queue.length) { const i = seat.queue.shift()!; seat.budget--; this.move(id, p, seat, i); p.seq = i.seq; }
      }
      this.timers(id, p, seat);
      seat.past.push({ tick: m.tick, x: p.x, y: p.y, z: p.z, h: p.monster ? MONSTER.standHeight : p.crouch ? HUMAN.crouchHeight : HUMAN.standHeight });
      if (seat.past.length > 24) seat.past.shift();
    }
    if (m.phase === "lobby") this.lobby(); else if (m.phase === "play") this.play(); else { this.results -= DT; m.resultsLeft = Math.max(0, Math.ceil(this.results)); if (this.results <= 0) this.reset(); }
  }

  private lobby() {
    const m = this.state, people = [...m.players.values()].filter((p) => p.connected && !p.bot);
    for (const p of people) this.stock(p);
    if (people.length && (this.starting || people.every((p) => p.ready))) {
      this.count = this.count || ROUND.countdown; this.count = Math.max(1e-6, this.count - DT); m.countdown = Math.ceil(this.count);
      if (this.count <= 1e-5) this.start();
    } else { this.count = 0; m.countdown = 0; }
  }

  /** In the hall nobody runs out: every part is on the bench and the rounds never end. None of it goes into the round. */
  private stock(p: Player) {
    if (p.spare !== EVERY_PART) p.spare = EVERY_PART;
    for (const k of [p.primary, p.secondary]) if (k) { const { ammo } = WEAPONS[k], i = AMMO_KINDS.indexOf(ammo); if (p.ammo[i] !== AMMO[ammo].most) p.ammo[i] = AMMO[ammo].most; }
  }

  place(p: Player, id: string, at: Spot, monster: boolean) {
    Object.assign(p, newBody(at));
    Object.assign(p, { monster, status: "up", follow: "", asks: "", vanished: false, winded: 0, zapped: 0, parts1: "", parts2: "", spare: "", primary: "", secondary: "", hands: "", aiming: false, reloading: 0, bleed: 0, hidden: -1, stunned: 0, vest: 0, vestMax: 0, gear: "", chosen: "", cards: "", bandages: monster ? 0 : CARRY.startBandages, medkits: monster ? 0 : CARRY.startMedkits, cooldown: 0, sneak: 0, sneakWait: 0, bag: "", bagSlots: 0, bagValue: 0, banked: 0, using: "", progress: 0, maxShield: 0, shield: 0, maxHp: HUMAN.hp, hp: HUMAN.hp });
    p.powers.clear(); p.powers.push(0, 0, 0);
    p.mags.clear(); p.mags.push(0, 0); p.ammo.clear(); p.ammo.push(...AMMO_KINDS.map(() => 0));
    if (monster) p.stamina = MONSTER.sprintSeconds;
    Object.assign(this.seats.get(id)!, { hp: p.hp, shield: 0, calm: 99, wait: 0, reload: 0, bleed: 0, saves: 0, disrupt: 0, grip: 0, vanish: 0, winded: 0, zapped: 0, stun: 0, resist: 0, push: 0, door: -1, seenAt: -1e9, spotted: false, sneak: 0, sneakWait: 0, work: 0, held: ~0, past: [], strode: 0 });
  }

  start() {
    const m = this.state, ids = [...m.players.keys()]; m.phase = "play"; this.starting = false; // from here on, places mean the round's map
    let hunter = "";
    if (m.mode !== "heist" && (m.mode !== "hunted" || computerHunts(m))) { /* the Alpha comes later, if at all */ }
    else if (computerHunts(m)) { hunter = "computer"; this.join(hunter, "The computer", new Bot(this.rnd, m.level as Level)); }
    else if (m.hostHunts) hunter = m.host;
    else { const real = ids.filter((i) => !m.players.get(i)!.bot), pool = real.filter((i) => i !== this.lastMonster || real.length === 1); hunter = pool[Math.floor(this.rnd() * pool.length)]; }
    this.admin.reset(); this.lastMonster = hunter; this.alone = 0; this.askedAt.clear(); for (const s of this.seats.values()) s.mate?.fresh();
    let n = 0; const humans = m.players.size - (hunter ? 1 : 0), { def } = this.world;
    m.players.forEach((p, id) => {
      p.ready = false;
      if (id !== hunter) return this.place(p, id, def.spawns[n++], false);
      this.place(p, id, def.monsterSpawn, true); p.yaw = Math.PI / 2;
      const seat = this.seats.get(id)!;
      p.maxHp = p.hp = seat.hp = MONSTER.hp + MONSTER.hpPerHuman * (humans - 1);
      p.maxShield = p.shield = seat.shield = MONSTER.shield + MONSTER.shieldPerHuman * (humans - 1);
      if (m.mode === "hunted") { p.maxHp = p.hp = seat.hp *= ALPHA.tough; p.maxShield = p.shield = seat.shield *= ALPHA.tough; }
    });
    const mix = <T>(list: T[]) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    m.terminals.clear(); m.items.clear(); this.clearDevices(); m.done = 0; m.pawns.clear(); Object.assign(m, NOTHING); this.wipe(); this.hunted = null;
    m.need = m.mode === "heist" ? ROUND.need[Math.max(1, Math.min(ROUND.need.length, ids.length)) - 1] : 0;
    if (m.mode === "heist") for (const spot of computers(this.world, this.rnd, Math.min(ROUND.computers, m.need + ROUND.extra))) {
      const t = new Terminal(); Object.assign(t, { spot, state: "locked", user: "", seed: this.seed(), left: 0, kind: "", step: 0 }); m.terminals.push(t);
    }
    this.shutAll(); if (m.mode !== "heist") { this.hunted = m.mode === "zombies" ? newHorde(this) : m.mode === "duel" ? newDuel(this) : new Hunted(this); this.hunted.begin(); m.players.forEach((p, id) => { if (p.monster) return; this.outfit(p, this.seats.get(id)!); this.hunted!.start(p, id); }); }
    if (m.mode === "heist" || m.mode === "hunted") for (const [kind, at] of lootRound(this.world, this.rnd, humans)) this.lay(kind, at);
    if (m.mode !== "duel") mix(VAULT_LOOT).forEach((k, i) => this.lay(k, def.vaultLoot[i]));
    this.round = ROUND.maxSeconds; this.activity.length = 0; this.lock = 0; this.count = 0;
    Object.assign(m, { phase: "play", countdown: 0, exits: "shut", vault: "shut", vaultLeft: 0, lockLeft: 0, monsterDead: false, roundLeft: ROUND.maxSeconds });
    this.emit({ e: "start" });
  }
  /** Zombies' own lists. */
  private wipe() { const m = this.state; for (const l of [m.points, m.kills, m.perks, m.forged]) l.clear(); }
  /** Hunted starts everyone with what they took from the shop, or a loaded pistol. Bots shop too. */
  outfit(p: Player, seat: Seat) {
    const give = (kind: string, parts: string) => { const { slot, magazine, ammo } = WEAPONS[kind], i = AMMO_KINDS.indexOf(ammo); p[slot] = kind; p[partsKey(slot)] = parts; p.mags[gunSlot(slot)] = magazine; p.ammo[i] = Math.max(p.ammo[i], AMMO[ammo].most); p.hands = slot; };
    const l = readShop(p.bot && this.state.mode === "duel" ? `${["smg", "rifle", "compact", "double"][Math.floor(this.rnd() * 4)]}|;pistol|;vest1;` : p.bot ? `${CREW.guns[Math.floor(this.rnd() * CREW.guns.length)]}|;;vest1;` : seat.bring);
    if (this.state.mode === "zombies") Object.assign(l, { ...(p.bot ? { primary: "" } : {}), parts1: "", parts2: "", vest: "", gear: l.gear.slice(0, 1) });
    if (this.state.mode === "duel" && !l.primary) { l.primary = "rifle"; l.parts1 = ""; } // nobody turns up to a 1v1 with only a pistol
    give(l.secondary, l.parts2); if (l.primary) give(l.primary, l.parts1); if (l.vest) add(p, l.vest, fresh(l.vest)); for (const k of l.gear) add(p, k, GEAR[k].most); seat.bring = this.state.mode === "hunted" ? "" : seat.bring;
  }
  seed = () => Math.floor(this.rnd() * 2 ** 31);
  lay(kind: string, at?: Spot, n = fresh(kind), parts = "") {
    if (!at) return "";
    const i = new Item(), key = `i${this.nextItem++}`; Object.assign(i, { kind, x: at[0], y: at[1], z: at[2], n, parts }); this.state.items.set(key, i);
    return key;
  }

  private reset() {
    const m = this.state; m.phase = "lobby"; this.admin.reset();
    for (const [id, p] of [...m.players]) if (p.bot && !this.seats.get(id)?.mate) { m.players.delete(id); this.seats.delete(id); }
    let n = 0; m.players.forEach((p, id) => { this.place(p, id, this.world.def.spawns[n++], false); p.ready = false; });
    m.terminals.clear(); m.items.clear(); this.clearDevices(); m.pawns.clear(); Object.assign(m, NOTHING); this.wipe(); this.hunted = null; this.hall(); this.pickHost(); this.fill();
    Object.assign(m, { phase: "lobby", done: 0, countdown: 0, exits: "shut", vault: "shut", vaultLeft: 0, lockLeft: 0, roundLeft: 0, monsterDead: false, resultsLeft: 0 });
  }

  // ---- what one player does in one tick

  private move(id: string, p: Player, seat: Seat, i: Input) {
    const m = this.state, pressed = i.buttons & ~seat.held; seat.held = i.buttons;
    if (m.phase === "results" || !alive(p)) { p.yaw = i.yaw; p.pitch = i.pitch; return; }
    if (p.hidden >= 0) {
      p.yaw = i.yaw; p.pitch = i.pitch;
      if (pressed & USE) this.unhide(id, p);
      return;
    }
    const x = p.x, z = p.z, leaping = p.lunge > 0;
    step(p, i, moveEnv(m, p, i));
    if (p.status === "down" || p.stunned || p.vanished) return;

    // Footsteps carry: running is loud, crouching is silent
    if (!p.monster && !(i.buttons & FLY && m.free.has(id))) { seat.strode += Math.hypot(p.x - x, p.z - z); if (seat.strode > SOUND.stride) { seat.strode = 0; if (!p.crouch) this.noise(p, p.sprint ? 15 : 7); } }

    // Walking off breaks off anything but a bandage; so does pressing a button for something else
    const off = p.using && ((p.using !== "h:bandage" && Math.hypot(i.mx, i.mz) > 0.3) || (p.using[0] === "t" && pressed & USE) || (p.using[0] === "h" && pressed & (FIRE | USE | SWAP)) || ("rxw".includes(p.using[0]) && !(i.buttons & USE)) || ((p.using[0] === "d" || p.using[0] === "b" || p.using[0] === "l") && pressed & USE));
    if (off) { this.stopUsing(p, id); if (pressed & (USE | FIRE)) return; }
    if (p.monster) this.hunt(id, p, seat, i, pressed, leaping); else this.survive(id, p, seat, i, pressed);
  }

  private survive(id: string, p: Player, seat: Seat, i: Input, pressed: number) {
    const m = this.state;
    if (pressed & USE && !p.using) {
      const u = usable(m, p, !seat.grabs);
      if (u?.kind === "start") return this.go(id);
      if (u?.kind === "map") { const l = m.mode === "duel" ? DUELS : MAPS; return this.setMap(l[(l.findIndex((x) => x.id === m.map) + 1) % l.length].id); }
      if (u?.kind === "level") return this.setLevel(nextLevel(m.level));
      if (u?.kind === "item") { if (m.phase === "lobby") this.borrow(id, p, seat, u.id); else this.take(id, p, u.id); }
      else if (u?.kind === "terminal") {
        const t = m.terminals[u.spot]; t.state = "busy"; t.user = id; p.using = `t${u.spot}`; seat.hackLeft = ROUND.hackSeconds; seat.hackTime = 0;
        this.emit({ e: "hack", id, spot: u.spot });
      } else if (u?.kind === "save" && (m.mode === "zombies" || p.medkits || p.bandages >= HEALTH.bandagesToSave)) this.begin(p, seat, `r:${u.id}`);
      else if (u?.kind === "stall") return this.hunted?.buy(id, p, u);
      else if (u?.kind === "plank") this.begin(p, seat, `w${u.door}`);
      else if (u?.kind === "repair") this.begin(p, seat, `x${u.spot}`);
      else if (u?.kind === "lift") return this.hunted?.call();
      else if (u?.kind === "door") this.useDoor(p, seat, u.door);
      else if (u?.kind === "hide") return this.hide(id, p, seat, u.hide);
      else if (u?.kind === "bench") this.begin(p, seat, `b${u.bench}`);
      else if (u?.kind === "look" || u?.kind === "shop") this.begin(p, seat, u.kind);
      else if (u?.kind === "ask") { const q = m.players.get(u.id)!, off = q.follow === id, yes = this.seats.get(u.id)!.mate?.told(this, u.id, q, id) ?? false; this.emit({ e: "answer", id: u.id, to: id, yes, off }); }
    }
    if (m.phase === "lobby") return this.gun(id, p, seat, i, pressed);
    if (pressed & HEAL) this.heal(p, seat);
    if (pressed & GEARBUTTON && !p.using) { if (p.chosen === "barricade" || p.chosen === "jammer") this.fortify(p); else this.toss(id, p, i); }
    this.gun(id, p, seat, i, pressed);
  }

  private begin(p: Player, seat: Seat, what: string) { p.using = what; p.progress = 0; seat.work = 0; seat.reload = 0; p.reloading = 0; }
  private heal(p: Player, seat: Seat, what?: string) {
    if (p.using) return;
    const med = p.medkits > 0 && seat.hp < p.maxHp, band = p.bandages > 0 && seat.hp < HEALTH.bandageTo;
    const pick = what ?? (med && (seat.hp <= HEALTH.badly || !band) ? "medkit" : "bandage");
    if (pick === "medkit" ? med : pick === "bandage" && band) this.begin(p, seat, `h:${pick}`);
  }
  /** Bandaging and saving take time. */
  private working(id: string, p: Player, seat: Seat) {
    if (p.using[0] === "d") return this.picking(id, p, seat);
    if (p.using[0] === "x") { const spot = Number(p.using.slice(1)); if (this.state.terminals[spot]?.state !== "broken") return this.stopUsing(p, id); seat.work += DT; p.progress = Math.min(100, Math.floor((seat.work / HUNTED.repair) * 100)); if (seat.work >= HUNTED.repair) { this.stopUsing(p, id); this.hunted?.mended(id, spot); } return; }
    if (p.using[0] === "w") { const door = Number(p.using.slice(1)); seat.work += DT; p.progress = Math.min(100, Math.floor((seat.work / ZOMBIES.board) * 100)); if (seat.work >= ZOMBIES.board) { seat.work = 0; if (!this.hunted?.plank(id, door)) this.stopUsing(p, id); } return; }
    const save = p.using[0] === "r", free = this.state.mode === "zombies", mate = save ? this.state.players.get(p.using.slice(2)) : null;
    // Someone else got there first, or they are gone
    if (save && (mate?.status !== "down" || Math.hypot(mate.x - p.x, mate.z - p.z) > ROUND.reach + 0.3)) return this.stopUsing(p, id);
    const need = save ? free ? ZOMBIES.revive : HEALTH.saveSeconds : p.using === "h:medkit" ? HEALTH.medkitSeconds : HEALTH.bandageSeconds;
    seat.work += DT; p.progress = Math.min(100, Math.floor((seat.work / need) * 100));
    if (seat.work < need - 1e-9) return;
    if (mate) {
      const other = p.using.slice(2), theirs = this.seats.get(other)!, med = p.medkits > 0;
      if (!free && !med && p.bandages < HEALTH.bandagesToSave) return this.stopUsing(p, id);
      if (free) theirs.saves = -1; else if (med) p.medkits--; else p.bandages -= HEALTH.bandagesToSave;
      mate.status = "up"; mate.bleed = 0; theirs.saves++; theirs.hp = mate.hp = med ? HEALTH.medkitSaved : HEALTH.bandageSaved;
      this.emit({ e: "saved", id: other });
    } else {
      const med = p.using === "h:medkit";
      if (med) { p.medkits--; seat.hp = p.maxHp; } else { p.bandages--; seat.hp = Math.max(seat.hp, Math.min(HEALTH.bandageTo, seat.hp + HEALTH.bandage)); }
      p.hp = Math.ceil(seat.hp); this.emit({ e: "healed", id });
    }
    this.stopUsing(p, id);
  }

  // ---- thrown and placed gear

  private toss(id: string, p: Player, i: Input) {
    const g = gear(p), kind = p.chosen, n = g.get(kind);
    if (!n || kind === "lockpick") return;
    setGear(p, g.set(kind, n - 1));
    const placed = kind === "sensor", eye = eyeOf(p), c = Math.cos(i.pitch), key = `v${this.nextItem++}`, d = new Device();
    Object.assign(d, { kind, owner: id, x: p.x, y: placed ? p.y : eye.y, z: p.z, on: placed });
    this.state.devices.set(key, d);
    const s = placed ? 0 : THROW.speed;
    this.flying.set(key, { vx: -Math.sin(i.yaw) * c * s, vy: placed ? 0 : Math.sin(i.pitch) * s + THROW.lift, vz: -Math.cos(i.yaw) * c * s, left: placed ? Infinity : THROW.fuse, near: false });
  }
  private devices() {
    const m = this.state;
    for (const [key, f] of this.flying) {
      const d = m.devices.get(key)!;
      if (!d.on) {
        const to = { x: d.x + f.vx * DT, y: d.y + f.vy * DT, z: d.z + f.vz * DT };
        if ((f.vx || f.vz) && this.see(d, to) < 1) { f.vx = f.vz = 0; to.x = d.x; to.z = d.z; } // hits a wall and drops
        const floor = this.world.floor(to.x, d.y, to.z, 0.05);
        if (to.y <= floor + 0.05) { to.y = floor + 0.05; f.vx = f.vy = f.vz = 0; } else f.vy -= THROW.gravity * DT;
        Object.assign(d, to);
      }
      f.left -= DT;
      if (f.dead) f.dead = Math.max(0, f.dead - DT);
      if (d.kind === "sensor" && !f.dead && m.tick % 6 === 0) {
        let near = false;
        m.players.forEach((p) => { if (p.monster && p.status === "up" && Math.abs(p.y - d.y) < 3 && Math.hypot(p.x - d.x, p.z - d.z) < THROW.sense) near = true; });
        if (near && !f.near) this.emit({ e: "sense", at: [d.x, d.y, d.z] });
        f.near = near;
      }
      if (f.left > 1e-9) continue;
      if (d.kind === "smoke" && !d.on) { d.on = true; f.left = THROW.smoke; f.vx = f.vy = f.vz = 0; this.emit({ e: "bang", kind: "smoke", at: [d.x, d.y, d.z] }); continue; }
      if (d.kind === "flash") this.flash(d);
      m.devices.delete(key); this.flying.delete(key);
    }
  }
  private flash(d: Device) {
    this.emit({ e: "bang", kind: "flash", at: [d.x, d.y, d.z] });
    this.state.players.forEach((p, id) => {
      const seat = this.seats.get(id)!;
      if (!p.monster || p.status !== "up" || seat.resist > 0 || Math.hypot(p.x - d.x, p.z - d.z) > THROW.flashRange || this.see({ x: d.x, y: d.y + 0.3, z: d.z }, eyeOf(p)) < 1) return;
      seat.stun = THROW.stun; seat.resist = THROW.stun + THROW.resist; p.stunned = Math.round(THROW.stun * 10);
      p.lunge = 0; p.using = ""; p.progress = 0; seat.work = 0; p.vx = p.vz = 0;
    });
  }
  private clouded(a: Point, b: Point) { return smoky(this.state, a, b); }

  // ---- doors and hiding places

  swing(door: number, open: boolean, how: "hand" | "break" | "card" | "pick" | "locked" | "barricade" | "jam") {
    const d = this.state.doors[door];
    if (how === "card" || how === "pick" || how === "break") d.lock = "";
    if (how === "break") { d.broken = true; d.bar = 0; }
    if (how !== "locked") d.open = open;
    this.emit({ e: "door", door, open: d.open, how });
  }
  private useDoor(p: Player, seat: Seat, door: number) {
    const d = this.state.doors[door];
    if (Number(d.lock) > 0) return void this.hunted?.open(p, door);
    if (d.bar || d.jam) this.swing(door, false, "locked");
    else if (d.open) { if (!this.occupied(door)) this.swing(door, false, "hand"); }
    else if (!d.lock) this.swing(door, true, "hand");
    else if (keyFor(p.cards, d.lock)) this.swing(door, true, "card");
    else if (gear(p).has("lockpick")) this.begin(p, seat, `d${door}`);
    else this.swing(door, false, "locked");
  }
  private occupied(door: number) {
    const s = this.world.doors[door]; let blocked = false;
    this.state.players.forEach((q) => { const r = q.monster ? MONSTER.radius : HUMAN.radius; if (alive(q) && q.hidden < 0 && q.x + r > s.x0 && q.x - r < s.x1 && q.z + r > s.z0 && q.z - r < s.z1 && Math.abs(q.y - s.y0) < 1.9) blocked = true; });
    return blocked;
  }
  /** The doorway in front of someone, within this far, or -1. */
  private doorAhead(p: Player, reach: number) {
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); let best = -1, far = reach;
    this.world.def.doors.forEach((o, n) => {
      if (Math.abs(o.at[1] - p.y) > 1.9) return;
      const half = o.w / 2, dx = (o.along === "x" ? Math.max(o.at[0] - half, Math.min(o.at[0] + half, p.x)) : o.at[0]) - p.x, dz = (o.along === "z" ? Math.max(o.at[2] - half, Math.min(o.at[2] + half, p.z)) : o.at[2]) - p.z, d = Math.hypot(dx, dz);
      if (d < far && (d < 0.7 || (dx * fx + dz * fz) / d > 0.35)) { far = d; best = n; }
    });
    return best;
  }
  /** Barricade or jammer on the doorway ahead. Nothing is used up unless it goes on. */
  private fortify(p: Player) {
    const g = gear(p), kind = p.chosen, n = g.get(kind), door = this.doorAhead(p, ROUND.reach), d = this.state.doors[door];
    if (!n || !d || d.bar || d.jam || (d.open && this.occupied(door))) return;
    setGear(p, g.set(kind, n - 1));
    d.open = false; d.broken = false;
    if (kind === "barricade") d.bar = BARRIER.strength;
    else { d.jam = BARRIER.jam; this.jammers.set(door, BARRIER.jam); }
    this.swing(door, false, kind === "barricade" ? "barricade" : "jam");
  }
  /** The monster's blows wear a barricade down. */
  private batter(p: Player, amount: number) {
    const door = this.doorAhead(p, MONSTER.hitRange), d = this.state.doors[door];
    if (!d?.bar) return false;
    d.bar = Math.max(0, d.bar - amount);
    if (!d.bar) this.swing(door, true, "break");
    return true;
  }
  /** Is it up against a barricade? */
  barred(id: string) { const s = this.seats.get(id); return !!s && s.push > 0 && !!this.state.doors[s.door]?.bar; }

  private picking(id: string, p: Player, seat: Seat) {
    const door = Number(p.using.slice(1)), g = gear(p), picks = g.get("lockpick");
    const d = this.state.doors[door];
    if (!picks || !d?.lock || d.bar || d.jam) return this.stopUsing(p, id);
    seat.work += DT; p.progress = Math.min(100, Math.floor((seat.work / DOOR.pick) * 100));
    if (seat.work < DOOR.pick - 1e-9) return;
    setGear(p, g.set("lockpick", picks - 1)); this.stopUsing(p, id); this.swing(door, true, "pick");
  }
  /** The monster goes through a shut door by leaning on it for long enough. */
  private shove(p: Player, seat: Seat, i: Input) {
    const sin = Math.sin(i.yaw), cos = Math.cos(i.yaw), mx = p.lunge > 0 ? 0 : i.mx, mz = p.lunge > 0 ? 1 : i.mz, charging = p.lunge > 0 && p.kit.startsWith("charge");
    let hit = -1;
    if (Math.hypot(mx, mz) > 0.3) {
      // A charge carries its speed, so it is the way it is moving that counts
      const fast = charging && Math.hypot(p.vx, p.vz) > 1, k = fast ? 1 / Math.hypot(p.vx, p.vz) : 0;
      const x = p.x + (fast ? p.vx * k : mx * cos - mz * sin) * 0.25, z = p.z + (fast ? p.vz * k : -mx * sin - mz * cos) * 0.25, r = MONSTER.radius;
      hit = this.world.doors.findIndex((s, n) => !this.state.doors[n].open && x + r > s.x0 && x - r < s.x1 && z + r > s.z0 && z - r < s.z1 && p.y + 1 > s.y0 && p.y < s.y1);
    }
    if (hit < 0) { seat.push = Math.max(0, seat.push - DT); return; }
    if (hit !== seat.door) { seat.door = hit; seat.push = 0; }
    seat.push += DT;
    const d = this.state.doors[hit];
    if (charging && !d.jam) {
      seat.push = 0;
      if (d.bar) { d.bar = Math.max(0, d.bar - POWER.chargeDamage); p.lunge = 0; if (d.bar) return; }
      return this.swing(hit, true, "break");
    }
    if (!d.bar && !d.jam && seat.push >= (d.lock ? DOOR.smashLocked : DOOR.smash)) { seat.push = 0; this.swing(hit, true, "break"); }
  }
  /** Is the monster leaning on a door right now? */
  pushing(id: string) { return (this.seats.get(id)?.push ?? 0) > 0; }

  private hide(id: string, p: Player, seat: Seat, hide: number) {
    const [x, , z] = this.world.def.hides[hide].at;
    seat.from = { x: p.x, y: p.y, z: p.z }; seat.spotted = this.state.tick - seat.seenAt <= HIDE.seen * TICK;
    this.stopUsing(p, id); seat.reload = 0; p.reloading = 0; p.aiming = false;
    Object.assign(p, { hidden: hide, x, z, vx: 0, vz: 0 });
    this.emit({ e: "hide", id });
    for (const [other, s] of this.seats) { const q = this.state.players.get(other); if (s.bot && q && Math.hypot(q.x - x, q.z - z) < 12 && Math.abs(q.y - p.y) < 2) s.bot.learnHide(); }
  }
  private unhide(id: string, p: Player) {
    const { from } = this.seats.get(id)!;
    Object.assign(p, { hidden: -1, x: from.x, y: from.y, z: from.z });
    this.emit({ e: "unhide", id });
  }
  private drag(id: string, by: string) { this.seats.get(by)?.bot?.learnHide(); this.unhide(id, this.state.players.get(id)!); this.hurt(id, HIDE.damage, by); }
  /** The giant saw them climb in. */
  pull(id: string, by: string) { this.unhide(id, this.state.players.get(id)!); this.hurt(id, HIDE.damage, by); }
  /** A monster that saw them go in needs no search. */
  private collect(id: string, p: Player) {
    this.state.players.forEach((q, other) => {
      if (q.hidden < 0 || !alive(q) || !this.seats.get(other)!.spotted) return;
      const [x, y, z] = this.world.def.hides[q.hidden].at;
      if (Math.hypot(x - p.x, z - p.z) < HIDE.reach && Math.abs(y - p.y) < 1.5) this.drag(other, id);
    });
  }
  /** What a monster standing here, looking this way, can make out. */
  canSee(me: Player, q: Player, sharp = 1) {
    if (q.hidden >= 0) return false;
    const d = Math.hypot(q.x - me.x, q.z - me.z), range = BOT.see * sharp * (q.crouch && !q.light ? 0.4 : q.light ? 1 : 0.7);
    if (d > range || (d > 3 && ((q.x - me.x) * -Math.sin(me.yaw) + (q.z - me.z) * -Math.cos(me.yaw)) / d < BOT.cone)) return false;
    return !this.clouded(eyeOf(me), eyeOf(q)) && this.see(eyeOf(me), eyeOf(q)) === 1;
  }

  private gun(id: string, p: Player, seat: Seat, i: Input, pressed: number) {
    if (pressed & SWAP) {
      // Round the guns they carry; with only one, it goes away and comes back
      const have = (["primary", "secondary"] as const).filter((s) => p[s]), next = have[have.indexOf(p.hands as "primary") + 1];
      this.hold(p, seat, next ?? (have.length > 1 ? have[0] : ""));
    }
    const slot = p.hands as "primary" | "secondary" | "", w = slot && p[slot] ? fitted(p[slot], p[partsKey(slot)]) : null;
    p.aiming = !!w && !p.using && !!(i.buttons & AIM) && !seat.reload;
    if (!w || p.using) return;
    const k = gunSlot(slot);
    if (pressed & RELOAD) this.reload(id, p, seat, w, k);
    if (!(i.buttons & FIRE) || (!w.auto && !(pressed & FIRE))) return;
    if (!p.mags[k]) { if (pressed & FIRE && !seat.reload && (i.aim || !this.reload(id, p, seat, w, k))) this.emit({ e: "dry", id }); return; } // in a headset the hands reload, never the trigger
    if (seat.reload) { if (!w.each) return; seat.reload = 0; p.reloading = 0; } // shells already in can be fired
    if (seat.wait > 1e-9) return;
    // Carrying the remainder keeps the true rate even though time moves in ticks
    p.mags[k]--; seat.wait = w.interval + (seat.wait > 1e-9 - DT ? seat.wait : 0); this.shoot(id, p, i, p[slot as "primary"], w);
  }
  private hold(p: Player, seat: Seat, slot: string) {
    if (p.hands === slot) return;
    p.hands = slot; seat.reload = 0; p.reloading = 0; seat.wait = Math.max(seat.wait, GUN.draw * (slot === "primary" || slot === "secondary" ? fitted(p[slot], p[partsKey(slot)]).draw : 1));
  }
  private reload(id: string, p: Player, seat: Seat, w: Weapon, k: number) {
    if (seat.reload || p.mags[k] >= w.magazine || !p.ammo[AMMO_KINDS.indexOf(w.ammo)]) return false;
    seat.reload = this.quick(p, w); this.emit({ e: "reload", id }); return true;
  }
  /** Seconds a reload takes this person. */
  private quick(p: Player, w: Weapon) { return w.reload * (hasPerk(this.state, p, "hands") ? 0.55 : 1); }
  private loading(p: Player, seat: Seat) {
    const slot = p.hands as "primary" | "secondary" | "", w = slot && p[slot] ? fitted(p[slot], p[partsKey(slot)]) : null;
    if (!w) { seat.reload = 0; p.reloading = 0; return; }
    seat.reload = Math.max(0, seat.reload - DT);
    if (seat.reload) { p.reloading = Math.max(1, Math.round((1 - seat.reload / this.quick(p, w)) * 100)); return; }
    const k = gunSlot(slot), a = AMMO_KINDS.indexOf(w.ammo), n = Math.min(w.each ? 1 : w.magazine - p.mags[k], p.ammo[a]);
    p.mags[k] += n; p.ammo[a] -= n; p.reloading = 0;
    if (w.each && p.mags[k] < w.magazine && p.ammo[a]) { seat.reload = this.quick(p, w); p.reloading = 1; }
  }

  /** Picking a gun up in the hall: it stays on the counter for the next person. One long gun and one pistol at a time. */
  private borrow(id: string, p: Player, seat: Seat, key: string) {
    const item = this.state.items.get(key)!, { kind } = item, { slot, magazine } = WEAPONS[kind];
    p[slot] = kind; p[partsKey(slot)] = ""; p.mags[gunSlot(slot)] = magazine; p.hands = ""; this.stock(p); this.hold(p, seat, slot);
    this.emit({ e: "take", id, kind, at: [item.x, item.y, item.z] });
  }
  /** In a headset: a hand closes on something, or points at it from a step away. Never through a wall or a shut door. */
  private grab(id: string, p: Player, seat: Seat, key: string) {
    const i = this.state.items.get(key); if (!i || i.kind.startsWith("boost:") || p.hidden >= 0 || Math.hypot(i.x - p.x, i.z - p.z) > ROUND.grab || Math.abs(i.y - p.y) > 2.2 || this.see(eyeOf(p), { x: i.x, y: i.y + 0.12, z: i.z }) < 0.97) return;
    if (this.state.phase === "lobby") { if (WEAPONS[i.kind]) this.borrow(id, p, seat, key); } else this.take(id, p, key);
  }
  private take(id: string, p: Player, key: string) {
    const item = this.state.items.get(key)!, { kind } = item, got = add(p, kind, item.n, item.parts);
    if (!got) return;
    if (WEAPONS[kind] && p.hands === WEAPONS[kind].slot) { const seat = this.seats.get(id)!; seat.reload = 0; p.reloading = 0; }
    if (got.left) item.n = got.left; else this.state.items.delete(key);
    if (got.swapped) this.lay(got.swapped.kind, [item.x, item.y, item.z], got.swapped.n, got.swapped.parts);
    this.emit({ e: "take", id, kind, at: [item.x, item.y, item.z] });
  }

  private shoot(id: string, p: Player, i: Input, weapon: string, w: Weapon) {
    const m = this.state, range = Math.min(130, w.far * 2), spread = p.aiming ? w.aim : w.hip, shut = shutDoors(m), { a, yaw: yaw0, pitch: pitch0 } = gunLine(this.world, eyeOf(p), i, shut);
    // Check against where everyone was on the shooter's screen, up to a third of a second ago
    const then = Math.max(m.tick - GUN.rewind, Math.min(m.tick, i.at || m.tick)), targets: { id: string; monster: boolean; box: Solid; head: number }[] = [];
    const range0 = m.phase === "lobby", boards = range0 ? this.world.def.props.filter((o) => o.kind === "target").map(({ at: [x, y, z] }): Solid => ({ x0: x - 0.23, x1: x + 0.23, y0: y + 1, y1: y + 1.7, z0: z - 0.03, z1: z + 0.03 })) : []; let struck = false;
    if (!range0) for (const [other, seat] of this.seats) {
      const q = m.players.get(other); if (!q || other === id || q.status !== "up" || q.hidden >= 0 || q.vanished) continue;
      const at = seat.past.reduce<Where | null>((best, x) => (!best || Math.abs(x.tick - then) < Math.abs(best.tick - then) ? x : best), null); if (!at) continue;
      const f = q.monster ? m.forms.get(other) ?? "alpha" : "", big = f === "alpha" || f === "giant", k = PAWNS[f as PawnKind], h = big ? Math.min(3.1, headroom(this.world, at.x, at.y, at.z, q.yaw) - 0.1) : k?.height ?? at.h, r = big ? 0.5 : k?.wide ?? (q.monster ? 0.42 : 0.32); // the Alpha is as tall as the ceiling lets him be
      targets.push({ id: other, monster: q.monster, head: at.y + h - (big ? 0.48 : 0.34), box: { x0: at.x - r, x1: at.x + r, z0: at.z - r, z1: at.z + r, y0: at.y, y1: at.y + h } });
    }
    for (const q of this.hunted?.targets(then) ?? []) targets.push({ id: q.id, monster: true, head: q.y + q.h * 0.83, box: { x0: q.x - q.r, x1: q.x + q.r, z0: q.z - q.r, z1: q.z + q.r, y0: q.y, y1: q.y + q.h } });
    const to: Spot[] = [], harm = new Map<string, number>(), heads = new Set<string>(), punch = this.hunted?.punch(id, weapon) ?? 1, team = m.mode === "zombies" ? 0 : this.hunted?.harm ?? HUMAN.friendlyFire;
    for (let n = 0; n < w.pellets; n++) {
      const off = spread * Math.sqrt(this.rnd()), turn = this.rnd() * Math.PI * 2;
      const pitch = pitch0 + off * Math.sin(turn), yaw = yaw0 + (off * Math.cos(turn)) / Math.cos(pitch0), c = Math.cos(pitch);
      const b = { x: a.x - Math.sin(yaw) * c * range, y: a.y + Math.sin(pitch) * range, z: a.z - Math.cos(yaw) * c * range };
      let t = this.world.firstHit(a, b, shut), who: (typeof targets)[number] | null = null;
      // A line that long skips its own first few centimetres, and a hand can be closer to a wall than any eye
      if (i.aim) { const near = this.world.firstHit(a, { x: a.x + (b.x - a.x) / range, y: a.y + (b.y - a.y) / range, z: a.z + (b.z - a.z) / range }, shut); if (near < 1) t = Math.min(t, near / range); }
      for (const q of targets) { const at = enters(q.box, a, b); if (at >= 0 && at < t) { t = at; who = q; } }
      for (const s of boards) { const at = enters(s, a, b); if (at >= 0 && at < t) { t = at; struck = true; } }
      to.push([a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t]);
      if (!who) continue;
      const head = enters({ ...who.box, y0: who.head }, a, b) >= 0, share = Math.max(0, Math.min(1, (t * range - w.near) / (w.far - w.near)));
      harm.set(who.id, (harm.get(who.id) ?? 0) + w.damage * (1 - (1 - w.least) * share) * (head ? GUN.headshot : 1) * (who.monster ? punch : team)); if (head) heads.add(who.id);
    }
    this.emit({ e: "shot", id, weapon, to, hit: struck || harm.size > 0 });
    this.noise(p, w.noise);
    for (const [who, amount] of harm) if (who.startsWith("pawn:")) this.hunted?.hurt(who, amount, id, heads.has(who)); else if (amount) this.hurt(who, amount, id);
  }

  private hunt(id: string, p: Player, seat: Seat, i: Input, pressed: number, leaping: boolean) {
    const m = this.state;
    this.shove(p, seat, i);
    const [move, sense, chaos] = p.kit.split(",");
    if (p.lunge > 0 && !leaping) { seat.leapHit = false; this.emit(move === "charge" ? { e: "power", id, kind: "charge" } : { e: "lunge", id }); }
    if (move === "ambush" && pressed & LUNGE && p.lungeWait <= 0) {
      p.lungeWait = POWERS[0].ambush; seat.vanish = POWER.vanish; p.vanished = true; p.vx = p.vz = 0; this.stopUsing(p, id);
      return this.emit({ e: "power", id, kind: "ambush" });
    }
    if (move === "lunge" && p.lunge > 0 && !seat.leapHit) { const v = this.inFront(id, p, 1.7, 0.2); if (v) { seat.leapHit = true; this.hurt(v, MONSTER.lungeHit, id); } }
    if (pressed & SNEAK && !seat.sneakWait) this.senses(id, p, seat, sense as "echo");
    if (pressed & GEARBUTTON && !seat.disrupt) this.disrupt(id, p, seat, chaos as "roar");
    // The swing lands when the button comes up; held long enough, it lands harder
    if (i.buttons & FIRE) { seat.grip += DT; return; }
    const charged = seat.grip >= MONSTER.chargeAfter - 1e-9, swung = seat.grip > 0; seat.grip = 0;
    if (swung && seat.wait <= 0 && !(move === "lunge" && p.lunge)) {
      const damage = charged ? MONSTER.chargedHit : MONSTER.hit, v = this.inFront(id, p, MONSTER.hitRange, MONSTER.hitCone);
      seat.wait = v ? MONSTER.hitCooldown : MONSTER.missCooldown; p.using = ""; seat.work = 0;
      this.emit({ e: "swing", id, hit: !!v });
      if (v) this.hurt(v, damage, id); else this.batter(p, damage);
    }
    const u = i.buttons & USE ? usable(m, p, !seat.grabs) : null;
    if (u?.kind === "search" && pressed & USE && seat.wait <= 0) {
      seat.wait = MONSTER.missCooldown;
      m.players.forEach((q, other) => { if (q.hidden === u.hide && alive(q)) this.drag(other, id); });
    }
    if (u?.kind === "sabotage" && Math.hypot(i.mx, i.mz) < 0.3 && seat.wait <= 0) {
      if (p.using !== `g:${u.what}`) { p.using = `g:${u.what}`; seat.work = 0; this.emit({ e: "sabotage", what: u.what }); }
      const need = u.what === "exits" ? ROUND.breakExits : ROUND.breakVault;
      seat.work += DT; p.progress = Math.min(100, Math.floor((seat.work / need) * 100));
      if (seat.work >= need) { p.using = ""; p.progress = 0; seat.work = 0; if (u.what === "exits") this.seal(); else { m.vault = "closing"; this.vaultTime = ROUND.vaultEvacuation; this.emit({ e: "vaultCut" }); } }
    } else if (p.using) { p.using = ""; p.progress = 0; seat.work = 0; }
  }

  // ---- monster powers

  private senses(id: string, p: Player, seat: Seat, kind: keyof (typeof POWERS)[1]) {
    seat.sneakWait = POWERS[1][kind];
    if (kind === "stalker") { seat.sneak = MONSTER.stalkerSeconds; this.emit({ e: "sneak", id }); return; }
    if (kind === "echo") {
      const at: Spot[] = [];
      this.state.players.forEach((q) => { if (!q.monster && alive(q) && q.hidden < 0 && Math.hypot(q.vx, q.vz) > 0.5 && Math.hypot(q.x - p.x, q.z - p.z) < POWER.echoRange) at.push([q.x, q.y, q.z]); });
      this.emit({ e: "echo", id, at }); return;
    }
    // A false sound from somewhere someone could really be
    const ring = (x: number, z: number) => { const d = Math.hypot(x - p.x, z - p.z); return d >= POWER.mimicNear && d <= POWER.mimicFar; };
    const what = (["steps", "reload", "door"] as const)[Math.floor(this.rnd() * 3)], doors = this.world.def.doors.filter((o) => ring(o.at[0], o.at[2]));
    const spots = what === "door" && doors.length ? doors.map((o) => o.at) : this.world.nav().p.filter((q) => ring(q.x, q.z)).map((q): Spot => [q.x, q.y, q.z]);
    if (spots.length) this.emit({ e: "noise", kind: what === "door" && !doors.length ? "steps" : what, at: spots[Math.floor(this.rnd() * spots.length)] });
  }
  private disrupt(id: string, p: Player, seat: Seat, kind: keyof (typeof POWERS)[2]) {
    seat.disrupt = POWERS[2][kind];
    const near = (x: number, z: number, range: number) => Math.hypot(x - p.x, z - p.z) < range;
    this.emit({ e: "power", id, kind, at: [p.x, p.y, p.z] });
    if (kind === "blackout") return; // lamps are the browser's business
    this.state.players.forEach((q, other) => {
      const s = this.seats.get(other)!, range = kind === "roar" ? POWER.roarRange : POWER.staticRange;
      if (q.monster || !alive(q) || !near(q.x, q.z, range)) return;
      if (kind === "roar") { s.winded = POWER.winded; q.winded = POWER.winded * 10; }
      else { s.zapped = POWER.staticSeconds; q.zapped = POWER.staticSeconds * 10; q.light = false; }
    });
    if (kind !== "static") return;
    this.state.terminals.forEach((t, spot) => {
      const at = this.world.def.terminals[t.spot].at;
      if (t.kind || t.state === "done" || !near(at[0], at[2], POWER.staticRange)) return;
      const user = this.state.players.get(t.user); if (user) user.using = "";
      t.state = "jammed"; t.user = ""; t.left = POWER.staticSeconds; this.jams.set(spot, POWER.staticSeconds);
    });
    for (const [key, f] of this.flying) { const d = this.state.devices.get(key)!; if (d.kind === "sensor" && near(d.x, d.z, POWER.staticRange)) f.dead = POWER.staticSeconds; }
  }
  /** Down from the ceiling: onto someone ahead if there is anyone, otherwise as far along as it can see. */
  private land(id: string, p: Player) {
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), shut = shutDoors(this.state), from = { x: p.x, y: p.y, z: p.z };
    const reach = (x: number, z: number) => this.world.canWalk(from, { x, y: from.y, z }, shut);
    let to: Point | null = null, far: number = POWER.ambushRange + 0.5;
    this.state.players.forEach((q) => {
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (q.monster || !alive(q) || q.hidden >= 0 || d >= far || d < 0.1 || (dx * fx + dz * fz) / d < MONSTER.hitCone) return;
      const short = Math.max(0, d - 0.9) / d, x = p.x + dx * short, z = p.z + dz * short, y = reach(x, z);
      if (y !== null) { to = { x, y, z }; far = d; }
    });
    for (let d: number = POWER.ambushRange; !to && d > 0; d -= 0.5) { const x = p.x + fx * d, z = p.z + fz * d, y = reach(x, z); if (y !== null) to = { x, y, z }; }
    const at = (to ?? from) as Point;
    Object.assign(p, { x: at.x, y: at.y, z: at.z, vanished: false });
    this.emit({ e: "power", id, kind: "ambush", at: [at.x, at.y, at.z] });
    const hit: string[] = [];
    this.state.players.forEach((q, other) => { if (!q.monster && alive(q) && q.hidden < 0 && Math.hypot(q.x - p.x, q.z - p.z) < POWER.ambushReach && this.see(eyeOf(p), { x: q.x, y: q.y + 0.6, z: q.z }) === 1) hit.push(other); });
    for (const other of hit) this.hurt(other, POWER.ambushDamage, id);
  }

  private inFront(id: string, p: Player, range: number, cone: number) {
    const m = this.state, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); let best = "", far = Infinity;
    m.players.forEach((q, other) => {
      if (other === id || !alive(q) || q.hidden >= 0) return;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      // Someone standing is hit before someone already on the floor
      const rank = d + (q.status === "down" ? range : 0);
      if (d < range && rank < far && Math.abs(q.y - p.y) < 1.8 && (d < 0.6 || (dx * fx + dz * fz) / d > cone) && this.see(eyeOf(p), { x: q.x, y: q.y + (q.status === "down" ? 0.4 : 0.9), z: q.z }) === 1) { far = rank; best = other; }
    });
    return best;
  }

  hurt(id: string, amount: number, by: string) {
    const safe = this.admin.safe.get(id); if (safe === "full") return;
    const p = this.state.players.get(id)!, seat = this.seats.get(id)!;
    if (p.status === "down") return this.die(id, p); // only the monster reaches someone on the floor
    if (this.seats.get(by)?.bot) amount = Math.round(amount * LEVELS[this.state.level as Level].hit);
    seat.calm = 0;
    const soak = Math.min(seat.shield, amount); seat.shield -= soak;
    // A vest takes it first, and is gone at nothing
    const armour = Math.min(p.vest, amount - soak); if (armour) { p.vest = Math.floor(p.vest - armour); if (!p.vest) p.vestMax = 0; }
    seat.hp -= amount - soak - armour; if (safe) seat.hp = Math.max(seat.hp, Math.ceil(p.maxHp * 0.12)); // only looks like it hurts
    p.hp = Math.max(0, Math.ceil(seat.hp));
    if (p.monster) { seat.work = 0; p.progress = 0; p.using = ""; const from = this.state.players.get(by); if (from) { seat.bot?.hear(from, 1); seat.bot?.shot(amount, from); } } else this.stopUsing(p, id);
    this.emit({ e: "hurt", id, by });
    if (seat.hp > 0) return;
    if (this.state.mode === "duel") { this.die(id, p); return this.hunted!.fell(id, by); }
    let helper = false; this.state.players.forEach((q) => { if (q !== p && !q.monster && q.status === "up") helper = true; });
    if (p.monster || (!helper && !hasPerk(this.state, p, "wind")) || seat.saves >= HEALTH.saves) return this.die(id, p);
    seat.hp = p.hp = 0; p.status = "down"; p.crouch = true; seat.bleed = HEALTH.bleed; p.bleed = HEALTH.bleed; seat.reload = 0; p.reloading = 0; p.aiming = false;
    this.emit({ e: "down", id });
  }

  /** Out of the building with everything they carry. */
  away(id: string, p: Player) { p.status = "out"; p.banked = p.bagValue; this.stopUsing(p, id); this.emit({ e: "out", id }); }
  die(id: string, p: Player) {
    if (this.admin.safe.has(id)) return; if (p.monster && this.admin.kept.has(id)) return void this.admin.back(id); // borrowed, not his own death
    const m = this.state; if (p.hidden >= 0) this.unhide(id, p); this.seats.get(id)!.hp = 0; p.hp = 0; p.bleed = 0; p.status = "dead"; this.stopUsing(p, id);
    if (p.monster) {
      m.monsterDead = true;
      if (m.exits === "sealed") { m.exits = "open"; this.lock = 0; m.lockLeft = 0; this.emit({ e: "exitsBack" }); }
    } else if (m.mode !== "zombies" && m.mode !== "duel") this.drop(p);
    this.emit({ e: "died", id });
  }
  /** Everything a fallen player carried ends up on the floor around them. */
  private drop(p: Player) { everything(p).forEach((x, n) => this.scatter(p, x, n)); }
  /** Lays something beside a player, without putting it through a wall. */
  private scatter(p: Player, x: Thing, n: number) {
    const a = n * 2.4, r = 0.5 + n * 0.04, to = { x: p.x + Math.sin(a) * r, y: p.y + 0.4, z: p.z + Math.cos(a) * r };
    const clear = this.see({ x: p.x, y: p.y + 0.4, z: p.z }, to) === 1;
    this.lay(x.kind, [clear ? to.x : p.x, p.y, clear ? to.z : p.z], x.n, x.parts);
  }

  private stopUsing(p: Player, id: string) {
    p.progress = 0;
    if (p.using[0] === "t") { const t = this.state.terminals[Number(p.using.slice(1))]; if (t && t.user === id && t.state === "busy") { t.state = "locked"; t.user = ""; t.left = 0; } }
    p.using = "";
  }

  private timers(id: string, p: Player, seat: Seat) {
    if (this.state.phase === "results" || !alive(p)) return;
    if (p.status === "down") {
      // The clock waits while someone is working on them
      let held = false; this.state.players.forEach((q) => { if (q.using === `r:${id}`) held = true; });
      if (!held && (seat.bleed -= DT) <= 0) return this.die(id, p);
      p.bleed = Math.ceil(seat.bleed); return;
    }
    if (seat.winded) { seat.winded = Math.max(0, seat.winded - DT); p.winded = Math.ceil(seat.winded * 10 - 1e-6) || 0; }
    if (seat.zapped) { seat.zapped = Math.max(0, seat.zapped - DT); p.zapped = Math.ceil(seat.zapped * 10 - 1e-6) || 0; }
    seat.wait = Math.max(p.monster ? 0 : -DT, seat.wait - DT); seat.calm += DT;
    if (seat.reload) this.loading(p, seat);
    if (p.using[0] === "h" || p.using[0] === "r" || p.using[0] === "d" || p.using[0] === "x" || p.using[0] === "w") this.working(id, p, seat);
    if (p.monster) {
      seat.stun = Math.max(0, seat.stun - DT); seat.resist = Math.max(0, seat.resist - DT); p.stunned = Math.max(0, Math.ceil(seat.stun * 10 - 1e-6));
      seat.sneak = Math.max(0, seat.sneak - DT); seat.sneakWait = Math.max(0, seat.sneakWait - DT); seat.disrupt = Math.max(0, seat.disrupt - DT);
      if (seat.vanish && (seat.vanish = Math.max(0, seat.vanish - DT)) < 1e-9) { seat.vanish = 0; this.land(id, p); }
      p.powers[0] = Math.ceil(p.lungeWait - 1e-6); p.powers[1] = Math.ceil(seat.sneakWait - 1e-6); p.powers[2] = Math.ceil(seat.disrupt - 1e-6);
      p.sneak = Math.ceil(seat.sneak); p.sneakWait = Math.ceil(seat.sneakWait); p.cooldown = Math.ceil(seat.wait * 10);
      // The shield shrinks with the number of humans left. Real health never comes back
      let left = 0; this.state.players.forEach((q) => { if (!q.monster && alive(q)) left++; });
      p.maxShield = Math.min(p.maxShield, Math.round((MONSTER.shield + MONSTER.shieldPerHuman * (Math.max(1, left) - 1)) * (this.hunted?.rage ?? 1)));
      seat.shield = Math.min(p.maxShield, seat.calm > MONSTER.shieldDelay ? seat.shield + p.maxShield * MONSTER.shieldPerSecond * DT : seat.shield);
      p.shield = Math.ceil(seat.shield);
    }
    p.hp = Math.max(0, Math.ceil(seat.hp));
    if (p.using[0] === "t") {
      const spot = Number(p.using.slice(1)), t = this.state.terminals[spot];
      seat.hackTime += DT; if (t.kind) return; seat.hackLeft -= DT; t.left = Math.max(0, Math.ceil(seat.hackLeft));
      if (seat.hackLeft <= 0) this.jam(id, p, spot);
    }
  }
  private jams = new Map<number, number>();
  private jammers = new Map<number, number>(); // seconds left, by door
  private flying = new Map<string, { vx: number; vy: number; vz: number; left: number; near: boolean; dead?: number }>(); // by device key

  private play() {
    const m = this.state;
    this.devices();
    for (const [door, left] of this.jammers) { const n = left - DT, d = m.doors[door]; if (n <= 0) this.jammers.delete(door); else this.jammers.set(door, n); if (d) d.jam = Math.max(0, Math.ceil(n)); }
    // Ten looks a second is enough to know who was watched climbing into a locker
    m.players.forEach((p, id) => { if (p.monster && p.status === "up") this.collect(id, p); });
    if (m.tick % 6 === 0) m.players.forEach((hunter) => {
      if (!hunter.monster || hunter.status !== "up") return;
      m.players.forEach((q, id) => { if (!q.monster && alive(q) && this.canSee(hunter, q)) this.seats.get(id)!.seenAt = m.tick; });
    });
    for (const [spot, left] of this.jams) { const n = left - DT, t = m.terminals[spot]; if (n <= 0) { this.jams.delete(spot); if (t?.state === "jammed") { t.state = "locked"; t.left = 0; } } else { this.jams.set(spot, n); if (t) t.left = Math.ceil(n); } }
    if (this.hunted) this.hunted.tick(); this.admin.tick(DT);
    if (m.vault === "closing") {
      this.vaultTime -= DT; m.vaultLeft = Math.max(0, Math.ceil(this.vaultTime));
      if (this.vaultTime <= 0) { m.vault = "sealed"; m.vaultLeft = 0; this.emit({ e: "vaultSealed" }); m.players.forEach((p, id) => { if (alive(p) && !p.monster && inside(this.world.def.vaultArea, p)) this.die(id, p); }); this.freeMonster(); }
    }
    if (this.round > 0) { this.round -= DT; m.roundLeft = Math.max(0, Math.ceil(this.round)); if (this.round <= 0 && !this.hunted && m.exits !== "sealed" && !m.monsterDead) this.seal(); }
    if (this.lock > 0) { this.lock -= DT; m.lockLeft = Math.max(0, Math.ceil(this.lock)); if (this.lock <= 0) m.players.forEach((p, id) => { if (alive(p) && !p.monster) this.die(id, p); }); }
    let up = 0;
    m.players.forEach((p, id) => {
      if (p.status === "down" && this.hunted && aboard(m, this.world.def.exitAreas, p)) up++; // someone carried onto the elevator still gets out
      if (this.admin.kept.has(id)) up++; // he will be one of the people again
      if (p.monster || p.status !== "up") return;
      if (m.exits === "open" && this.world.def.exitAreas.some((a) => inside(a, p))) this.away(id, p); else up++;
    });
    if (!up) m.players.forEach((p, id) => { if (p.status === "down" && !hasPerk(m, p, "wind")) this.die(id, p); });
    // Nobody wants to wait for the bots to finish on their own
    let real = 0, still = 0; m.players.forEach((p) => { if (!p.bot) { real++; if (alive(p)) still++; } });
    this.alone = real && !still ? this.alone + DT : 0; if (this.alone > (m.mode === "zombies" ? ZOMBIES.quiet : ROUND.botsOnly)) up = 0; if (!up && m.mode === "zombies") m.players.forEach((p) => { if (p.status === "down") up++; }); // second wind
    if (m.mode === "duel") up = this.hunted!.ended ? 0 : 1;
    if (!up) this.finishRound();
  }
  finishRound() { const m = this.state; m.phase = "results"; this.results = ROUND.results; m.resultsLeft = ROUND.results; m.lockLeft = 0; m.vaultLeft = 0; this.emit({ e: "results" }); }
  /** Heist: enough computers are on. The others come on by themselves, and nobody has to finish what he was doing. */
  unlockAll() { const m = this.state; m.players.forEach((p, id) => { if (p.using[0] === "t") this.stopUsing(p, id); }); m.terminals.forEach((t) => { t.state = "done"; t.user = ""; t.left = 0; }); m.done = m.need; m.exits = "open"; m.vault = "open"; this.lock = 0; m.lockLeft = 0; this.emit({ e: "allDone" }); }
  shutNow() { return shutDoors(this.state); }
  private seal() { this.state.exits = "sealed"; this.lock = ROUND.lockdown; this.state.lockLeft = ROUND.lockdown; this.emit({ e: "exitsSealed" }); }
  /** The monster shut in the vault would end the round for everyone, so it gets out in front of the door. */
  private freeMonster() { this.state.players.forEach((p) => { if (p.monster && inside(this.world.def.vaultArea, p)) { const [x0, x1, z0, z1] = this.world.def.vaultArea, [gx, , gz] = this.world.def.gates.vault.c; p.x = gx + (gx - (x0 + x1) / 2 > 0 ? 1.4 : -1.4) * (this.world.def.gates.vault.s[0] < this.world.def.gates.vault.s[2] ? 1 : 0); p.z = gz + (gz - (z0 + z1) / 2 > 0 ? 1.4 : -1.4) * (this.world.def.gates.vault.s[0] < this.world.def.gates.vault.s[2] ? 0 : 1); p.vx = p.vz = 0; } }); }

  /** Lets the computer monster hear something. Player monsters use their own ears. */
  noise(at: Point, radius: number) {
    if (this.state.phase !== "play") return; this.hunted?.hear(at, radius);
    this.activity.push({ x: at.x, y: at.y, z: at.z }); if (this.activity.length > 30) this.activity.shift();
    for (const [id, s] of this.seats) if (s.bot) { const p = this.state.players.get(id)!, d = Math.hypot(at.x - p.x, at.z - p.z); if (d < radius) s.bot.hear(at, 1 - d / radius); }
  }
  /** Did a monster watch this person climb into where they are? */
  watched(id: string) { return !!this.seats.get(id)?.spotted; }
}
