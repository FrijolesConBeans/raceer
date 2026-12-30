// The rules of a round. The server runs this for every room; playing alone runs the very same code in the browser.
import { Bot } from "./bot.ts";
import { makeCircuit, powered, random } from "./circuit.ts";
import { MAPS, world } from "./maps/index.ts";
import { inside, type Spot } from "./maps/types.ts";
import { FIRE, RELOAD, SNEAK, USE, cleanInput, newBody, step, type Env, type Input } from "./sim.ts";
import { Door, Item, Match, Player, Terminal, type GameEvent } from "./state.ts";
import { DT, FLOOR_LOOT, HUMAN, MONSTER, NET, PISTOL, ROUND, SOUND, TICK, VALUABLES, VAULT_LOOT } from "./tuning.ts";
import { enters, toSolid, type Point, type Solid, type World } from "./world.ts";

type Where = { tick: number; x: number; y: number; z: number; h: number };
type Seat = {
  queue: Input[]; budget: number; last: number; held: number; past: Where[];
  hp: number; shield: number; calm: number; // calm: seconds since last hurt
  wait: number; reload: number; sneak: number; sneakWait: number; work: number; hackLeft: number; hackTime: number; strode: number; leapHit: boolean;
  bot: Bot | null;
};

const envs = new Map<string, Env>();
/** The map and the doors that are solid for this player right now. Browsers use it too, to predict their own movement. */
export function envFor(m: Match, p: { monster: boolean }): Env {
  const open = m.vault === "open" || m.vault === "closing", out = m.exits === "open"; let key = `${m.map}|${open}${out}${p.monster}|`;
  m.doors.forEach((d) => { key += d.open ? 1 : 0; });
  let e = envs.get(key);
  if (!e) {
    if (envs.size > 400) envs.clear();
    const w = world(m.map), { gates } = w.def;
    // The monster can never walk out of the exits
    envs.set(key, (e = { world: w, monster: p.monster, shut: [...(open ? [] : [toSolid(gates.vault)]), ...(out && !p.monster ? [] : gates.exits.map(toSolid)), ...w.doors.filter((_, i) => m.doors[i] && !m.doors[i].open)] }));
  }
  return e;
}
export const shutDoors = (m: Match): Solid[] => envFor(m, { monster: false }).shut!;
export const eyeOf = (p: { x: number; y: number; z: number; crouch: boolean; monster: boolean }): Point => ({ x: p.x, y: p.y + (p.monster ? MONSTER.standEye : p.crouch ? HUMAN.crouchEye : HUMAN.standEye), z: p.z });

export type Use = { kind: "item"; id: string } | { kind: "terminal"; spot: number } | { kind: "sabotage"; what: "exits" | "vault" };
/** What pressing "use" would do from here. The browser shows the same answer as the prompt. */
export function usable(m: Match, p: Player): Use | null {
  if (m.phase !== "play" || p.status !== "up") return null;
  const { def } = world(m.map), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const near = (x: number, z: number, reach: number) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); return d > reach ? Infinity : d < 0.7 ? d : (dx * fx + dz * fz) / d < 0.35 ? Infinity : d; };
  if (p.monster) {
    for (const what of ["exits", "vault"] as const) {
      if (m[what] !== "open") continue;
      const [x, , z] = def.generators[what].at;
      if (Math.abs(p.x - x) < 2.5 && Math.abs(p.z - z) < 1.9) return { kind: "sabotage", what };
    }
    return null;
  }
  let best: Use | null = null, far = Infinity;
  m.items.forEach((i, id) => { const d = near(i.x, i.z, ROUND.reach); if (d < far && Math.abs(i.y - p.y) < 1.9) { far = d; best = { kind: "item", id }; } });
  m.terminals.forEach((t, spot) => { const s = def.terminals[t.spot]; const d = near(s.at[0], s.at[2], ROUND.reach); if (d < far && t.state === "locked") { far = d; best = { kind: "terminal", spot }; } });
  return best;
}
/** Would this fit in the bag? */
export const hasRoom = (p: Player, kind: string) => !VALUABLES[kind] || p.bagSlots + VALUABLES[kind].slots <= HUMAN.bagSlots;

export class Game {
  readonly state = new Match();
  seats = new Map<string, Seat>();
  lastMonster = "";
  private count = 0; private results = 0; private round = 0; private lock = 0; private vaultTime = 0; private nextItem = 0;
  readonly rnd: () => number;

  constructor(private emit: (ev: GameEvent) => void = () => {}, seed = (Math.random() * 2 ** 31) | 0) {
    this.rnd = random(seed);
    Object.assign(this.state, { map: MAPS[0].id, phase: "lobby", vsBot: false, tick: 0, countdown: 0, done: 0, exits: "shut", vault: "shut", vaultLeft: 0, lockLeft: 0, roundLeft: 0, monsterDead: false, resultsLeft: 0 });
  }

  get world(): World { return world(this.state.map); }
  private see(a: Point, b: Point) { return this.world.firstHit(a, b, shutDoors(this.state)); }

  /** Changes the map while everyone is still waiting. */
  setMap(id: string) {
    const m = this.state; if (m.phase !== "lobby" || id === m.map || !MAPS.some((x) => x.id === id)) return;
    m.map = id; let n = 0; m.players.forEach((p, k) => { this.place(p, k, this.world.def.spawns[n++], false); p.ready = false; }); this.shutAll();
  }
  private shutAll() { const m = this.state; m.doors.clear(); for (const d of this.world.def.doors) { const o = new Door(); o.open = false; o.lock = d.lock ?? ""; m.doors.push(o); } }

  // ---- people coming and going

  join(id: string, name: string, bot: Bot | null = null) {
    const p = new Player(), used = [...this.state.players.values()].map((q) => q.name);
    let n = 1; while (used.includes(`Player ${n}`)) n++;
    p.name = name || `Player ${n}`; p.connected = true; p.bot = !!bot; p.ready = false; p.seq = 0;
    this.seats.set(id, { queue: [], budget: 0, last: 0, held: 0, past: [], hp: 0, shield: 0, calm: 99, wait: 0, reload: 0, sneak: 0, sneakWait: 0, work: 0, hackLeft: 0, hackTime: 0, strode: 0, leapHit: false, bot });
    this.place(p, id, this.world.def.spawns[Math.min(this.state.players.size, 7)], false);
    // Someone who arrives mid-round watches until the next one
    if (this.state.phase !== "lobby" && !bot) p.status = "dead";
    this.state.players.set(id, p);
    return p;
  }

  leave(id: string) {
    const p = this.state.players.get(id); if (!p) return;
    if (this.state.phase === "play" && p.monster && p.status === "up") {
      // The hunt goes on: the computer takes over
      p.bot = true; p.name = "The computer"; p.connected = true; this.seats.get(id)!.bot = new Bot(this.rnd); return;
    }
    if (p.status === "up" && this.state.phase === "play") this.drop(p);
    this.stopUsing(p, id);
    this.state.players.delete(id); this.seats.delete(id);
  }

  ready(id: string, yes: boolean) { const p = this.state.players.get(id); if (p && this.state.phase === "lobby") p.ready = yes; }
  setBot(yes: boolean) { if (this.state.phase === "lobby") { this.state.vsBot = yes; this.state.players.forEach((p) => { p.ready = false; }); } }

  input(id: string, list: unknown) {
    const seat = this.seats.get(id); if (!seat || !Array.isArray(list)) return;
    for (const raw of list.slice(0, TICK)) {
      const i = cleanInput(raw);
      if (!i || i.seq <= seat.last || i.seq > 0xffffffff) continue;
      seat.last = i.seq; seat.queue.push(i);
    }
    if (seat.queue.length > TICK) seat.queue.splice(0, seat.queue.length - TICK);
  }

  /** A finished puzzle. The tiles are checked here, so claiming "solved" is not enough. */
  solve(id: string, turns: unknown) {
    const p = this.state.players.get(id), seat = this.seats.get(id); if (!p || !seat || !p.using.startsWith("t")) return;
    const spot = Number(p.using.slice(1)), t = this.state.terminals[spot];
    if (!t || t.user !== id || seat.hackTime < ROUND.minHack || !Array.isArray(turns)) return;
    const c = makeCircuit(t.seed);
    if (turns.length !== c.tiles.length || !turns.every(Number.isInteger) || !powered({ ...c, turns: turns as number[] }).done) return;
    t.state = "done"; t.user = ""; t.left = 0; p.using = "";
    this.state.done++;
    this.emit({ e: "solved", id, spot });
    if (this.state.done === this.state.terminals.length) { this.state.exits = "open"; this.state.vault = "open"; this.emit({ e: "allDone" }); }
  }

  // ---- one tick of the whole room

  tick() {
    const m = this.state; m.tick++;
    for (const [id, seat] of [...this.seats]) {
      const p = m.players.get(id); if (!p) continue;
      if (seat.bot) { this.move(id, p, seat, m.phase === "play" && p.status === "up" ? seat.bot.think(this, id, p) : { seq: 0, mx: 0, mz: 0, yaw: p.yaw, pitch: 0, buttons: 0 }); }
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
    const m = this.state, people = [...m.players.values()].filter((p) => p.connected);
    if (people.length && people.every((p) => p.ready)) {
      this.count = this.count || ROUND.countdown; this.count = Math.max(1e-6, this.count - DT); m.countdown = Math.ceil(this.count);
      if (this.count <= 1e-5) this.start();
    } else { this.count = 0; m.countdown = 0; }
  }

  private place(p: Player, id: string, at: Spot, monster: boolean) {
    Object.assign(p, newBody(at));
    Object.assign(p, { monster, status: "up", gun: false, mag: 0, reserve: 0, reloading: 0, cooldown: 0, sneak: 0, sneakWait: 0, bag: "", bagSlots: 0, bagValue: 0, banked: 0, using: "", progress: 0, maxShield: 0, shield: 0, maxHp: HUMAN.hp, hp: HUMAN.hp });
    if (monster) p.stamina = MONSTER.sprintSeconds;
    Object.assign(this.seats.get(id)!, { hp: p.hp, shield: 0, calm: 99, wait: 0, reload: 0, sneak: 0, sneakWait: 0, work: 0, held: ~0, past: [], strode: 0 });
  }

  start() {
    const m = this.state, ids = [...m.players.keys()];
    let hunter: string;
    if (m.vsBot || ids.length < 2) { hunter = "computer"; this.join(hunter, "The computer", new Bot(this.rnd)); }
    else { const pool = ids.filter((i) => i !== this.lastMonster || ids.length === 1); hunter = pool[Math.floor(this.rnd() * pool.length)]; }
    this.lastMonster = hunter;
    let n = 0; const humans = m.players.size - 1, { def } = this.world;
    m.players.forEach((p, id) => {
      p.ready = false;
      if (id !== hunter) return this.place(p, id, def.spawns[n++], false);
      this.place(p, id, def.monsterSpawn, true); p.yaw = Math.PI / 2;
      const seat = this.seats.get(id)!;
      p.maxHp = p.hp = seat.hp = MONSTER.hp + MONSTER.hpPerHuman * (humans - 1);
      p.maxShield = p.shield = seat.shield = MONSTER.shield + MONSTER.shieldPerHuman * (humans - 1);
    });
    const mix = <T>(list: T[]) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    m.terminals.clear(); m.items.clear(); m.done = 0;
    for (const spot of mix(def.terminals.map((_, i) => i)).slice(0, Math.min(12, Math.ceil(humans / 2) * 3))) {
      const t = new Terminal(); Object.assign(t, { spot, state: "locked", user: "", seed: this.seed(), left: 0 }); m.terminals.push(t);
    }
    this.shutAll();
    const spots = mix(def.loot);
    // The first pistol is never far from where the humans start
    const close = spots.findIndex(([x, , z]) => Math.hypot(x - def.spawns[0][0], z - def.spawns[0][2]) < 16); this.lay("pistol", ...spots.splice(Math.max(0, close), 1));
    for (let i = 1; i < Math.ceil(humans / PISTOL.perHumans); i++) this.lay("pistol", ...spots.splice(0, 1));
    for (let i = 0; i < 2 + humans; i++) this.lay("ammo", ...spots.splice(0, 1));
    for (const at of spots.slice(0, 9 + humans * 2)) this.lay(FLOOR_LOOT[Math.floor(this.rnd() * FLOOR_LOOT.length)], at);
    mix(VAULT_LOOT).forEach((k, i) => this.lay(k, def.vaultLoot[i]));
    this.round = ROUND.maxSeconds; this.lock = 0; this.count = 0;
    Object.assign(m, { phase: "play", countdown: 0, exits: "shut", vault: "shut", vaultLeft: 0, lockLeft: 0, monsterDead: false, roundLeft: ROUND.maxSeconds });
    this.emit({ e: "start" });
  }
  private seed = () => Math.floor(this.rnd() * 2 ** 31);
  private lay(kind: string, at?: Spot) { if (!at) return; const i = new Item(); Object.assign(i, { kind, x: at[0], y: at[1], z: at[2] }); this.state.items.set(`i${this.nextItem++}`, i); }

  private reset() {
    const m = this.state;
    for (const [id, p] of [...m.players]) if (p.bot) { m.players.delete(id); this.seats.delete(id); }
    let n = 0; m.players.forEach((p, id) => { this.place(p, id, this.world.def.spawns[n++], false); p.ready = false; });
    m.terminals.clear(); m.items.clear(); this.shutAll();
    Object.assign(m, { phase: "lobby", done: 0, countdown: 0, exits: "shut", vault: "shut", vaultLeft: 0, lockLeft: 0, roundLeft: 0, monsterDead: false, resultsLeft: 0 });
  }

  // ---- what one player does in one tick

  private move(id: string, p: Player, seat: Seat, i: Input) {
    const m = this.state, pressed = i.buttons & ~seat.held; seat.held = i.buttons;
    if (m.phase === "results" || p.status !== "up") { p.yaw = i.yaw; p.pitch = i.pitch; return; }
    const x = p.x, z = p.z, leaping = p.lunge > 0;
    step(p, i, envFor(m, p));
    if (m.phase !== "play") return;

    // Footsteps carry: running is loud, crouching is silent
    if (!p.monster) { seat.strode += Math.hypot(p.x - x, p.z - z); if (seat.strode > SOUND.stride) { seat.strode = 0; if (!p.crouch) this.noise(p, p.sprint ? 15 : 7); } }

    if (p.using && (Math.hypot(i.mx, i.mz) > 0.3 || (p.using[0] === "t" && pressed & USE))) { this.stopUsing(p, id); if (pressed & USE) return; }
    if (p.monster) this.hunt(id, p, seat, i, pressed, leaping); else this.survive(id, p, seat, i, pressed);
  }

  private survive(id: string, p: Player, seat: Seat, i: Input, pressed: number) {
    const m = this.state;
    if (pressed & USE && !p.using) {
      const u = usable(m, p);
      if (u?.kind === "item") this.take(id, p, u.id);
      else if (u?.kind === "terminal") {
        const t = m.terminals[u.spot]; t.state = "busy"; t.user = id; p.using = `t${u.spot}`; seat.hackLeft = ROUND.hackSeconds; seat.hackTime = 0;
        this.emit({ e: "hack", id, spot: u.spot });
      }
    }
    if (!p.gun || p.using) return;
    if (pressed & RELOAD || (i.buttons & FIRE && !p.mag && pressed & FIRE)) {
      if (!seat.reload && p.mag < PISTOL.magazine && p.reserve) { seat.reload = PISTOL.reload; this.emit({ e: "reload", id }); return; }
      if (pressed & FIRE && !p.mag && !p.reserve) this.emit({ e: "dry", id });
    }
    if (i.buttons & FIRE && !seat.reload && seat.wait <= 0 && p.mag) { p.mag--; seat.wait = PISTOL.interval; this.shoot(id, p, i); }
  }

  private take(id: string, p: Player, key: string) {
    const item = this.state.items.get(key)!, { kind } = item, v = VALUABLES[kind];
    if (kind === "pistol") { if (p.gun) p.reserve = Math.min(PISTOL.reserveMax, p.reserve + PISTOL.magazine); else { p.gun = true; p.mag = PISTOL.magazine; p.reserve = Math.min(PISTOL.reserveMax, p.reserve + PISTOL.startReserve); } }
    else if (kind === "ammo") { if (p.reserve >= PISTOL.reserveMax) return; p.reserve = Math.min(PISTOL.reserveMax, p.reserve + PISTOL.ammoBox); }
    else { if (!hasRoom(p, kind)) return; p.bagSlots += v.slots; p.bagValue += v.value; p.bag = p.bag ? `${p.bag},${kind}` : kind; }
    this.state.items.delete(key);
    this.emit({ e: "take", id, kind, at: [item.x, item.y, item.z] });
  }

  private shoot(id: string, p: Player, i: Input) {
    const m = this.state, a = eyeOf(p), c = Math.cos(i.pitch), R = PISTOL.range;
    const b = { x: a.x - Math.sin(i.yaw) * c * R, y: a.y + Math.sin(i.pitch) * R, z: a.z - Math.cos(i.yaw) * c * R };
    let t = this.see(a, b), who = "", head = false;
    // Check against where everyone was on the shooter's screen, up to a third of a second ago
    const then = Math.max(m.tick - 20, Math.min(m.tick, i.at || m.tick));
    for (const [other, seat] of this.seats) {
      const q = m.players.get(other); if (!q || other === id || q.status !== "up") continue;
      const w = seat.past.reduce<Where | null>((best, x) => (!best || Math.abs(x.tick - then) < Math.abs(best.tick - then) ? x : best), null); if (!w) continue;
      const r = q.monster ? 0.42 : 0.32, box = { x0: w.x - r, x1: w.x + r, z0: w.z - r, z1: w.z + r, y0: w.y, y1: w.y + w.h };
      const at = enters(box, a, b);
      if (at >= 0 && at < t) { t = at; who = other; head = enters({ ...box, y0: w.y + w.h - 0.34 }, a, b) >= 0; }
    }
    this.emit({ e: "shot", id, to: [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t], hit: !!who });
    this.noise(p, 40);
    if (who) this.hurt(who, PISTOL.damage * (head ? PISTOL.headshot : 1) * (m.players.get(who)!.monster ? 1 : HUMAN.friendlyFire), id);
  }

  private hunt(id: string, p: Player, seat: Seat, i: Input, pressed: number, leaping: boolean) {
    const m = this.state;
    if (p.lunge > 0 && !leaping) { seat.leapHit = false; this.emit({ e: "lunge", id }); }
    if (p.lunge > 0 && !seat.leapHit) { const v = this.inFront(id, p, 1.7, 0.2); if (v) { seat.leapHit = true; this.hurt(v, MONSTER.lungeHit, id); } }
    if (pressed & SNEAK && !seat.sneakWait) { seat.sneak = MONSTER.stalkerSeconds; seat.sneakWait = MONSTER.stalkerCooldown; this.emit({ e: "sneak", id }); }
    if (i.buttons & FIRE && seat.wait <= 0 && !p.lunge) {
      const v = this.inFront(id, p, MONSTER.hitRange, MONSTER.hitCone);
      seat.wait = v ? MONSTER.hitCooldown : MONSTER.missCooldown; p.using = ""; seat.work = 0;
      this.emit({ e: "swing", id, hit: !!v });
      if (v) this.hurt(v, MONSTER.hit, id);
    }
    const u = i.buttons & USE ? usable(m, p) : null;
    if (u?.kind === "sabotage" && Math.hypot(i.mx, i.mz) < 0.3 && seat.wait <= 0) {
      if (p.using !== `g:${u.what}`) { p.using = `g:${u.what}`; seat.work = 0; this.emit({ e: "sabotage", what: u.what }); }
      const need = u.what === "exits" ? ROUND.breakExits : ROUND.breakVault;
      seat.work += DT; p.progress = Math.min(100, Math.floor((seat.work / need) * 100));
      if (seat.work >= need) { p.using = ""; p.progress = 0; seat.work = 0; if (u.what === "exits") this.seal(); else { m.vault = "closing"; this.vaultTime = ROUND.vaultEvacuation; this.emit({ e: "vaultCut" }); } }
    } else if (p.using) { p.using = ""; p.progress = 0; seat.work = 0; }
  }

  private inFront(id: string, p: Player, range: number, cone: number) {
    const m = this.state, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); let best = "", far = range;
    m.players.forEach((q, other) => {
      if (other === id || q.status !== "up") return;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d < far && Math.abs(q.y - p.y) < 1.8 && (d < 0.6 || (dx * fx + dz * fz) / d > cone) && this.see(eyeOf(p), { x: q.x, y: q.y + 0.9, z: q.z }) === 1) { far = d; best = other; }
    });
    return best;
  }

  private hurt(id: string, amount: number, by: string) {
    const p = this.state.players.get(id)!, seat = this.seats.get(id)!;
    seat.calm = 0;
    const soak = Math.min(seat.shield, amount); seat.shield -= soak; seat.hp -= amount - soak;
    if (p.monster) { seat.work = 0; p.progress = 0; p.using = ""; seat.bot?.hear(this.state.players.get(by)!, 1); } else this.stopUsing(p, id);
    this.emit({ e: "hurt", id, by });
    if (seat.hp <= 0) this.die(id, p);
  }

  private die(id: string, p: Player) {
    const m = this.state; this.seats.get(id)!.hp = 0; p.hp = 0; p.status = "dead"; this.stopUsing(p, id);
    if (p.monster) {
      m.monsterDead = true;
      if (m.exits === "sealed") { m.exits = "open"; this.lock = 0; m.lockLeft = 0; this.emit({ e: "exitsBack" }); }
    } else this.drop(p);
    this.emit({ e: "died", id });
  }
  /** Everything a fallen player carried ends up on the floor around them. */
  private drop(p: Player) {
    const things = [...(p.bag ? p.bag.split(",") : []), ...(p.gun ? ["pistol"] : [])];
    things.forEach((k, n) => {
      const a = n * 2.4, x = p.x + Math.sin(a) * 0.5, z = p.z + Math.cos(a) * 0.5;
      const clear = this.see({ x: p.x, y: p.y + 0.4, z: p.z }, { x, y: p.y + 0.4, z }) === 1;
      this.lay(k, [clear ? x : p.x, p.y, clear ? z : p.z]);
    });
    p.bag = ""; p.bagSlots = p.bagValue = 0; p.gun = false; p.mag = p.reserve = 0;
  }

  private stopUsing(p: Player, id: string) {
    if (p.using[0] === "t") { const t = this.state.terminals[Number(p.using.slice(1))]; if (t && t.user === id && t.state === "busy") { t.state = "locked"; t.user = ""; t.left = 0; } }
    p.using = "";
  }

  private timers(id: string, p: Player, seat: Seat) {
    if (this.state.phase !== "play" || p.status !== "up") return;
    seat.wait = Math.max(0, seat.wait - DT); seat.calm += DT;
    if (seat.reload) {
      seat.reload = Math.max(0, seat.reload - DT); p.reloading = seat.reload ? Math.max(1, Math.round((1 - seat.reload / PISTOL.reload) * 100)) : 0;
      if (!seat.reload) { const n = Math.min(PISTOL.magazine - p.mag, p.reserve); p.mag += n; p.reserve -= n; }
    }
    if (p.monster) {
      seat.sneak = Math.max(0, seat.sneak - DT); seat.sneakWait = Math.max(0, seat.sneakWait - DT);
      p.sneak = Math.ceil(seat.sneak); p.sneakWait = Math.ceil(seat.sneakWait); p.cooldown = Math.ceil(seat.wait * 10);
      // The shield shrinks with the number of humans left. Real health never comes back
      let left = 0; this.state.players.forEach((q) => { if (!q.monster && q.status === "up") left++; });
      p.maxShield = Math.min(p.maxShield, MONSTER.shield + MONSTER.shieldPerHuman * (Math.max(1, left) - 1));
      seat.shield = Math.min(p.maxShield, seat.calm > MONSTER.shieldDelay ? seat.shield + p.maxShield * MONSTER.shieldPerSecond * DT : seat.shield);
      p.shield = Math.ceil(seat.shield);
    }
    p.hp = Math.max(0, Math.ceil(seat.hp));
    if (p.using[0] === "t") {
      const spot = Number(p.using.slice(1)), t = this.state.terminals[spot];
      seat.hackTime += DT; seat.hackLeft -= DT; t.left = Math.max(0, Math.ceil(seat.hackLeft));
      if (seat.hackLeft <= 0) { p.using = ""; t.user = ""; t.state = "jammed"; t.left = ROUND.jam; t.seed = this.seed(); this.jams.set(spot, ROUND.jam); this.emit({ e: "fail", id, spot }); this.noise(p, 200); }
    }
  }
  private jams = new Map<number, number>();

  private play() {
    const m = this.state;
    for (const [spot, left] of this.jams) { const n = left - DT, t = m.terminals[spot]; if (n <= 0) { this.jams.delete(spot); if (t?.state === "jammed") { t.state = "locked"; t.left = 0; } } else { this.jams.set(spot, n); if (t) t.left = Math.ceil(n); } }
    if (m.vault === "closing") {
      this.vaultTime -= DT; m.vaultLeft = Math.max(0, Math.ceil(this.vaultTime));
      if (this.vaultTime <= 0) { m.vault = "sealed"; m.vaultLeft = 0; this.emit({ e: "vaultSealed" }); m.players.forEach((p, id) => { if (p.status === "up" && !p.monster && inside(this.world.def.vaultArea, p)) this.die(id, p); }); this.freeMonster(); }
    }
    if (this.round > 0) { this.round -= DT; m.roundLeft = Math.max(0, Math.ceil(this.round)); if (this.round <= 0 && m.exits !== "sealed" && !m.monsterDead) this.seal(); }
    if (this.lock > 0) { this.lock -= DT; m.lockLeft = Math.max(0, Math.ceil(this.lock)); if (this.lock <= 0) m.players.forEach((p, id) => { if (p.status === "up" && !p.monster) this.die(id, p); }); }
    let up = 0;
    m.players.forEach((p, id) => {
      if (p.monster || p.status !== "up") return;
      if (m.exits === "open" && this.world.def.exitAreas.some((a) => inside(a, p))) { p.status = "out"; p.banked = p.bagValue; this.stopUsing(p, id); this.emit({ e: "out", id }); } else up++;
    });
    if (!up) { m.phase = "results"; this.results = ROUND.results; m.resultsLeft = ROUND.results; m.lockLeft = 0; m.vaultLeft = 0; this.emit({ e: "results" }); }
  }
  private seal() { this.state.exits = "sealed"; this.lock = ROUND.lockdown; this.state.lockLeft = ROUND.lockdown; this.emit({ e: "exitsSealed" }); }
  /** The monster shut in the vault would end the round for everyone, so it gets out in front of the door. */
  private freeMonster() { this.state.players.forEach((p) => { if (p.monster && inside(this.world.def.vaultArea, p)) { const [x0, x1, z0, z1] = this.world.def.vaultArea, [gx, , gz] = this.world.def.gates.vault.c; p.x = gx + (gx - (x0 + x1) / 2 > 0 ? 1.4 : -1.4) * (this.world.def.gates.vault.s[0] < this.world.def.gates.vault.s[2] ? 1 : 0); p.z = gz + (gz - (z0 + z1) / 2 > 0 ? 1.4 : -1.4) * (this.world.def.gates.vault.s[0] < this.world.def.gates.vault.s[2] ? 0 : 1); p.vx = p.vz = 0; } }); }

  /** Lets the computer monster hear something. Player monsters use their own ears. */
  private noise(at: Point, radius: number) { for (const [id, s] of this.seats) if (s.bot) { const p = this.state.players.get(id)!; if (Math.hypot(at.x - p.x, at.z - p.z) < radius) s.bot.hear(at, 0.5); } }
}

