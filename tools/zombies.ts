// Plays Zombies with ordinary inputs until everyone is down, to see how the rounds and prices feel.
// npx tsx tools/zombies.ts [people] [games] [level] [skill 0-1] [bots] ["rifle|;pistol|"] [-v]
import { price, type Stall } from "../shared/horde.ts";
import { WEAPONS } from "../shared/items.ts";
import { eyeOf, Game, shutDoors, usable } from "../shared/match.ts";
import { AIM, FIRE, LIGHT, RELOAD, SPRINT, USE, type Input } from "../shared/sim.ts";
import type { GameEvent } from "../shared/state.ts";
import { PAWNS, TICK } from "../shared/tuning.ts";
import type { Point } from "../shared/world.ts";

const flat = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
/** Shoots, gives ground, picks friends up, and spends on whatever helps next. */
export class Fighter {
  private seq = 0; private path: Point[] = []; private to = ""; private fire = 0; private stuck = 0; private was: Point = { x: 0, y: 0, z: 0 }; private skip = new Map<string, number>(); private seen = 0; private run = 0; private stand = 0; private last: Point = { x: 0, y: 0, z: 0 }; // cornered: it turns and shoots
  constructor(private g: Game, private id: string, private skill = 0.7) {}
  tick() {
    const { g, id } = this, m = g.state, w = g.world, h = w.def.horde!, p = m.players.get(id)!, t = m.tick; if (m.phase !== "play" || p.status !== "up") return;
    const i: Input = { seq: ++this.seq, mx: 0, mz: 0, yaw: p.yaw, pitch: 0, buttons: LIGHT, at: t }, shut = shutDoors(m), eye = eyeOf(p), send = () => g.input(id, [i]);
    const face = (q: Point) => { const yaw = Math.atan2(p.x - q.x, p.z - q.z), off = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)); i.yaw = p.yaw + Math.max(-0.05 - this.skill * 0.1, Math.min(0.05 + this.skill * 0.1, off)); return Math.abs(off); };
    const foes = [...m.pawns.values()].filter((q) => q.hp > 0).map((q) => ({ q: { x: q.x, y: q.y + PAWNS[q.kind as "runner"].height * 0.6, z: q.z }, d: flat(p, q) })); m.players.forEach((q) => { if (q.monster && q.status === "up") foes.push({ q: { x: q.x, y: q.y + 1.5, z: q.z }, d: flat(p, q) }); }); foes.sort((a, b) => a.d - b.d);
    const near = foes.filter((f) => f.d < 4.5).length, foe = foes.find((f) => f.d < 18 && w.firstHit(eye, f.q, shut) === 1), slot = p.hands === "secondary" ? 1 : 0, gun = p.hands && WEAPONS[p[p.hands as "primary"]], spare = gun ? p.ammo[["light", "magnum", "smg", "shell", "rifle"].indexOf(gun.ammo)] : 0;
    this.seen = foe ? this.seen + 1 : 0; if (t > this.stand && (near >= 2 || (p.hp < 45 && foe && foe.d < 7))) this.run = t + 35; if (t < this.run && t % 15 === 0) { if (flat(p, this.last) < 0.5) { this.run = 0; this.stand = t + 60; } this.last = { x: p.x, y: p.y, z: p.z }; } let down: Point | null = null; m.players.forEach((q) => { if (q.status === "down" && !q.monster) down = q; });
    if (p.using) { if (foe && foe.d < 5) i.mz = -1; else i.buttons |= USE; return send(); }
    if (gun && !p.mags[slot] && spare && !p.reloading) i.buttons |= RELOAD;
    if (t < this.run) { // away from the thick of it, round the room
      let best = -1e9, yaw = p.yaw; for (let a = 0; a < 16; a++) { const y = (a / 16) * Math.PI * 2, q = { x: eye.x - Math.sin(y) * 7, y: eye.y - 1, z: eye.z - Math.cos(y) * 7 }, r = w.firstHit({ ...eye, y: eye.y - 1 }, q, shut) * 7, e = { x: p.x - Math.sin(y) * r * 0.7, y: 0, z: p.z - Math.cos(y) * r * 0.7 }; let s = r * 0.6; for (const f of foes.slice(0, 8)) s += Math.min(6, flat(e, f.q)) * 0.5; s -= Math.abs(Math.atan2(Math.sin(y - p.yaw), Math.cos(y - p.yaw))) * 0.4; if (s > best) { best = s; yaw = y; } } i.yaw = yaw; i.mz = 1; if (p.stamina > 1) i.buttons |= SPRINT; return send();
    }
    if (foe && gun && (p.mags[slot] || p.reloading)) {
      const off = face(foe.q); i.pitch = Math.atan2(foe.q.y - eye.y, foe.d) + Math.sin(t / 23) * (0.02 + 0.08 * (1 - this.skill)); i.yaw += Math.sin(t / 31) * (0.02 + 0.08 * (1 - this.skill));
      if (off < 0.12 && this.seen > 12 + 30 * (1 - this.skill) && --this.fire <= 0) { i.buttons |= FIRE; this.fire = gun.auto ? 0 : 14; } if (foe.d > 6) i.buttons |= AIM; if (foe.d < 4) i.mz = -1; return send();
    }
    if (gun && p.mags[slot] < gun.magazine * 0.5 && spare && !p.reloading) i.buttons |= RELOAD;
    // What next
    const have = m.points.get(id)!, spots: { key: string; at: Point; use: string; worth: number }[] = [], off = (f: { at: readonly number[]; yaw: number }) => ({ x: f.at[0] + Math.sin(f.yaw) * 1.1, y: 0, z: f.at[2] + Math.cos(f.yaw) * 1.1 }), add = (s: Stall, f: { at: readonly number[]; yaw: number }, worth: number) => { const { cost, no } = price(m, p, s); if (!no && cost <= have) spots.push({ key: `${s.what}${s.n}`, at: off(f), use: "stall", worth }); };
    if (down) spots.push({ key: "save", at: { ...(down as Point) }, use: "save", worth: 99 });
    h.guns.forEach((f, n) => { const mine = p.primary === f.kind, rank = ["double", "compact", "smg", "rifle", "drum", "lmg"], better = rank.indexOf(f.kind) > rank.indexOf(p.primary) && f.kind !== "revolver"; if (better || (mine && spare < 40)) add({ kind: "stall", what: "gun", n }, f, 8); });
    if (!m.power) add({ kind: "stall", what: "power", n: 0 }, h.power, 9); else { h.perks.forEach((f, n) => add({ kind: "stall", what: "perk", n }, f, 7)); add({ kind: "stall", what: "forge", n: 0 }, h.forge, 9); }
    if (gun && gun.name !== WEAPONS.pistol.name && spare < 40) h.ammo.forEach((f, n) => add({ kind: "stall", what: "ammo", n }, f, 8));
    m.items.forEach((it, k) => { if (it.kind.startsWith("boost:")) spots.push({ key: k, at: { x: it.x, y: 0, z: it.z }, use: "", worth: 20 }); });
    w.def.doors.forEach((o, n) => { const d = m.doors[n], cost = Number(d.lock); if (cost > 0 && have >= cost + (p.primary ? 0 : 0)) for (const s of [-1.1, 1.1]) spots.push({ key: `d${n}`, at: { x: o.at[0] + (o.along === "z" ? s : 0), y: 0, z: o.at[2] + (o.along === "x" ? s : 0) }, use: "door", worth: 6 }); });
    if (m.stage === "break") h.holes.forEach((n) => { if (m.doors[n].bar < 60) { const o = w.def.doors[n]; for (const s of [-1, 1]) spots.push({ key: `w${n}`, at: { x: o.at[0] + (o.along === "z" ? s : 0), y: 0, z: o.at[2] + (o.along === "x" ? s : 0) }, use: "plank", worth: 3 }); } });
    if (t % 20 === 0 || (this.to && !spots.some((s) => s.key === this.to))) {
      const no = w.doors.filter((_, n) => m.doors[n].lock || h.holes.includes(n)), ok = (q: Point) => !no.some((s) => q.x > s.x0 - 0.5 && q.x < s.x1 + 0.5 && q.z > s.z0 - 0.5 && q.z < s.z1 + 0.5); this.path = []; this.to = "";
      for (const s of spots.filter((s) => (this.skip.get(s.key) ?? 0) < t).sort((a, b) => b.worth - flat(p, b.at) * 0.08 - (a.worth - flat(p, a.at) * 0.08)).slice(0, 6)) { const l = flat(p, s.at) < 0.8 ? [s.at] : w.path(p, s.at, ok); if (l.length) { this.path = l; this.to = s.key; break; } }
    }
    const goal = spots.find((s) => s.key === this.to), u = usable(m, p), target = goal && (goal.use === "save" ? goal.at : null);
    if (goal && u && u.kind === goal.use && flat(p, goal.at) < 2.4 && (u.kind !== "stall" || `${u.what}${u.n}` === goal.key) && (u.kind !== "door" || `d${u.door}` === goal.key) && (u.kind !== "plank" || `w${u.door}` === goal.key)) { if (t % 14 < 6) i.buttons |= USE; return send(); }
    while (this.path.length && flat(p, this.path[0]) < 0.45) this.path.shift(); const next = this.path[0];
    if (next) { face(next); i.yaw = Math.atan2(p.x - next.x, p.z - next.z); i.mz = 1; if (p.stamina > 2 && this.path.length > 6) i.buttons |= SPRINT; }
    else if (goal) { const f = goal.use === "stall" ? [...h.guns.map((f, n) => [`gun${n}`, f] as const), ...h.perks.map((f, n) => [`perk${n}`, f] as const), ...h.ammo.map((f, n) => [`ammo${n}`, f] as const), ["power0", h.power] as const, ["forge0", h.forge] as const].find(([k]) => k === goal.key)?.[1] : null, o = "dw".includes(goal.key[0]) && goal.use !== "stall" ? w.def.doors[Number(goal.key.slice(1))] : null, q = f ? { x: f.at[0], y: 0, z: f.at[2] } : o ? { x: o.at[0], y: 0, z: o.at[2] } : target ?? goal.at; face(q); if (flat(p, q) > 1) i.mz = 0.4; }
    if (t % 60 === 0) { if (goal && flat(p, this.was) < 0.5 && ++this.stuck > 2) { this.skip.set(goal.key, t + 600); this.stuck = 0; } this.was = { x: p.x, y: p.y, z: p.z }; }
    send();
  }
}
export function play(people: number, level: string, skill: number, bots: number, seed: number, log: (g: Game, e: GameEvent) => void = () => {}, minutes = 40, guns = "|;pistol|") {
  let g!: Game; g = new Game((e) => log(g, e), seed); for (let n = 0; n < people; n++) g.join(`p${n}`, ""); g.setMode("zombies"); g.setLevel(level); g.setBots(bots); for (let n = 0; n < people; n++) g.bring(`p${n}`, `${guns};;flash;${["wind", "blood", "hands", "trigger"][n % 4]}`); g.start();
  const l = Array.from({ length: people }, (_, n) => new Fighter(g, `p${n}`, skill)); let t = 0; for (; t < minutes * 60 * TICK && g.state.phase === "play"; t++) { for (const f of l) f.tick(); g.tick(); } return { g, minutes: t / TICK / 60, round: g.state.round };
}
if (process.argv[1]?.endsWith("zombies.ts")) {
  const [people = "1", games = "6", level = "normal", skill = "0.7", bots = "0", guns = "|;pistol|"] = process.argv.slice(2).filter((a) => a !== "-v"), v = process.argv.includes("-v"), out: number[] = [];
  for (let s = 1; s <= Number(games); s++) {
    let at = 0; const r = play(Number(people), level, Number(skill), Number(bots), s * 77, (g, e) => { if (!v) return; const T = (g.state.tick / TICK).toFixed(0); if (e.e === "round" && e.n) { console.log(`  ${T}s round ${e.n} ${e.kind} points ${[...g.state.points.values()].join("/")} perks ${[...g.state.perks.values()].join("/")} guns ${[...g.state.players.values()].map((p) => p.primary || p.secondary).join("/")} doors ${g.state.doors.filter((d) => Number(d.lock) > 0).length} left, took ${(Number(T) - at).toFixed(0)}s`); at = Number(T); } else if (e.e === "buy" && e.ok) console.log(`  ${T}s ${e.id} buys ${e.what}`); else if (e.e === "down" || e.e === "died" || e.e === "boost" || e.e === "saved") console.log(`  ${T}s ${e.e} ${"what" in e ? e.what : e.id}`); }, 40, guns);
    out.push(r.round); console.log(`game ${s}: round ${r.round}, ${r.minutes.toFixed(1)} min, kills ${[...r.g.state.kills.values()].join("/")}, ${r.g.state.phase}`);
  }
  console.log("rounds", out.sort((a, b) => a - b).join(" "));
}
