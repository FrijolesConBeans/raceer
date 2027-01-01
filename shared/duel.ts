// 1v1 (Gus, Dec 31): first to ten kills in a small dark place, back a few seconds after each death. If nobody has died for a while
// something comes in to force the fight. With one person in the room the computer plays the other side. Runs wherever match.ts runs.
import { AMMO, AMMO_KINDS, WEAPONS, fitted } from "./items.ts";
import { gunSlot, partsKey } from "./bag.ts";
import { Hunted } from "./hunted.ts";
import { eyeOf, shutDoors, smoky, type Game } from "./match.ts";
import { AIM, FIRE, LIGHT, RELOAD, SPRINT, SWAP, USE, type Input } from "./sim.ts";
import type { Player } from "./state.ts";
import { DT, DUEL as D, TICK, type Level, type PawnKind } from "./tuning.ts";
import type { Point } from "./world.ts";

const flat = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
// Made on first use, for the same reason as in horde.ts
const rules = () => class Duel extends Hunted {
  private quiet: number = D.calm; private more = 0; private back = new Map<string, number>(); private warned = false; private rivals = new Map<string, Rival>(); ended = false;

  override begin() { const m = this.g.state; Object.assign(m, { stage: "duel", clock: D.calm, lift: "", exit: 0 }); m.players.forEach((_, id) => m.kills.set(id, 0)); }
  override start(p: Player, id: string) { this.away(p, id); }
  override get front(): Point { return this.point(this.g.world.def.spawns[0]); }
  /** Somewhere far from everyone else and out of their sight. */
  private away(p: Player, id: string) {
    const { g } = this, w = g.world, { p: grid } = w.nav(), shut = shutDoors(g.state), others: Player[] = []; g.state.players.forEach((q, k) => { if (k !== id && q.status === "up") others.push(q); });
    const near = others.length ? this.steps(others.map((q) => w.beside(q))) : null, l = grid.map((q, i) => ({ q, d: near ? near[i] : g.rnd() * 99 })).filter(({ q, d }) => d > 0 && w.fits({ x: q.x, y: q.y + 0.01, z: q.z }, shut) && others.every((o) => flat(o, q) > 6 && w.firstHit(eyeOf(o), { x: q.x, y: q.y + 1.5, z: q.z }, shut) < 1)).sort((a, b) => b.d - a.d);
    const at = l[Math.floor(g.rnd() * Math.max(1, l.length * 0.25))]?.q; if (!at) return; Object.assign(p, { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0 });
    // Facing the longest open look, never a wall
    let far = 0; for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, e = eyeOf(p), t = w.firstHit(e, { x: e.x - Math.sin(a) * 20, y: e.y, z: e.z - Math.cos(a) * 20 }, shut); if (t > far) { far = t; p.yaw = a; } }
  }
  override get harm() { return D.harm; }
  /** Someone is dead. Whoever did it scores, and whatever was hunting them goes. */
  override fell(id: string, by: string) {
    const { g } = this, m = g.state; this.back.set(id, D.back); this.quiet = D.calm; this.warned = false; m.stage = "duel"; for (const [k, c] of this.minds) if (c.hp > 0) this.hurt(`pawn:${k}`, 1e6, ""); this.coming.length = 0;
    const p = m.players.get(by), ok = !!p && by !== id; if (ok) { const n = (m.kills.get(by) ?? 0) + 1; m.kills.set(by, n); if (p.status === "up") this.fill(p); if (n >= D.kills) this.ended = true; } g.emit({ e: "kill", id, by: ok ? by : "" });
  }
  private fill(p: Player) { for (const s of ["primary", "secondary"] as const) if (p[s]) { const w = fitted(p[s], p[partsKey(s)]); p.mags[gunSlot(s)] = w.magazine; p.ammo[AMMO_KINDS.indexOf(w.ammo)] = AMMO[w.ammo].most; } }

  override skip() { return "Nothing to skip in a 1v1"; }
  override tick() {
    const { g } = this, m = g.state, dt = DT * g.fast; if (this.ended) return; if (m.players.size < 2) { this.ended = true; return; } // the other one left
    for (const [id, n] of this.back) { const p = m.players.get(id); if (!p) this.back.delete(id); else if (n > dt) this.back.set(id, n - dt); else { this.back.delete(id); const s = g.seats.get(id)!; g.place(p, id, g.world.def.spawns[0], false); g.outfit(p, s); this.away(p, id); } }
    m.players.forEach((p, id) => { const s = g.seats.get(id)!; if (p.status === "up" && s.calm > D.heal[0] && s.hp < p.maxHp) s.hp = Math.min(p.maxHp, s.hp + D.heal[1] * DT); });
    this.quiet -= dt; m.clock = Math.max(0, Math.ceil(this.quiet));
    if (this.quiet < 10 && !this.warned) { this.warned = true; this.tell("soon"); }
    if (this.quiet <= 0 && m.stage !== "hunt") { m.stage = "hunt"; this.more = 0; this.tell("loose"); }
    if (m.stage === "hunt" && (this.more -= dt) <= 0) { const n = this.living, kind: PawnKind = n ? (["runner", "crawler", "screamer"] as const)[Math.floor(g.rnd() * 3)] : "stalker", at = n < D.most ? this.hole(6, 90, 5, this.steps(this.people().filter(([, p]) => p.status === "up").map(([, p]) => this.by(p)))) : null; this.more = at || n >= D.most ? D.more : 1; if (at) this.add(at, "hunt", kind); }
    this.creatures();
  }
  /** What the computer does when it plays the other side. */
  drive(id: string, p: Player): Input { let r = this.rivals.get(id); if (!r) this.rivals.set(id, (r = new Rival(this.g.rnd))); return r.think(this.g, id, p); }
};
let made: ReturnType<typeof rules> | null = null;
export const newDuel = (g: Game) => new (made ??= rules())(g);
export type Duel = ReturnType<typeof newDuel>;

/** The computer as an opponent. It only knows what it has seen, heard or been hit by, needs a moment to react, and misses like a person does. */
class Rival {
  private path: Point[] = []; private goal: Point | null = null; private seen = -1; private lost = -1e9; private asked = 0; private last: Point | null = null; private err = { x: 0, y: 0 }; private side = 1; private turn = 0; private held = 0; private was: Point = { x: 0, y: 0, z: 0 }; private stuck = 0; private hp = 100; private clear = false;
  constructor(private rnd: () => number) {}
  think(g: Game, id: string, p: Player): Input {
    const m = g.state, w = g.world, t = m.tick, { rnd } = this, [react, spread, aimTurn] = D.skill[m.level as Level], i: Input = { seq: 0, mx: 0, mz: 0, yaw: p.yaw, pitch: p.pitch * 0.9, buttons: LIGHT, at: t }, press = (b: number) => { if (t - this.held >= 14) { i.buttons |= b; this.held = t; } };
    if (p.status !== "up") { this.path = []; this.goal = this.last = null; this.seen = -1; return i; }
    // Who to fight: the person, unless something is nearly on it
    let foe: { x: number; y: number; z: number; h: number } | null = null, far = Infinity, person: Player | null = null; m.players.forEach((q, k) => { if (k !== id && q.status === "up" && flat(p, q) < far) { far = flat(p, q); person = q; } }); const q = person as Player | null;
    m.pawns.forEach((a) => { if (a.hp && flat(p, a) < 5 && flat(p, a) < far) { far = flat(p, a); foe = { x: a.x, y: a.y, z: a.z, h: 0.9 }; } }); if (!foe && q) foe = { x: q.x, y: q.y, z: q.z, h: q.crouch ? 0.7 : 1.15 }; const f = foe as { x: number; y: number; z: number; h: number } | null;
    if (p.hp < this.hp && q) this.last = { x: q.x + (rnd() - 0.5) * 4, y: q.y, z: q.z + (rnd() - 0.5) * 4 }; this.hp = p.hp;
    if (f && t % 3 === 0) { const e = eyeOf(p), to = { x: f.x, y: f.y + f.h, z: f.z }, a = Math.abs(wrap(Math.atan2(p.x - f.x, p.z - f.z) - p.yaw)), d = flat(p, f); this.clear = d < D.sees && (a < 1.05 || d < 2.5) && w.firstHit(e, to, shutDoors(m)) === 1 && !smoky(m, e, to); }
    const sees = !!f && this.clear; if (sees) { if (this.seen < 0) this.seen = t; this.lost = t; this.last = { x: f.x, y: f.y, z: f.z }; } else if (t - this.lost > TICK * 0.5) this.seen = -1;
    // Hears running and shooting close by, roughly
    if (!sees && q && t % TICK === 0 && flat(p, q) < 14 && Math.hypot(q.vx, q.vz) > 3.4) this.last = { x: q.x + (rnd() - 0.5) * 5, y: q.y, z: q.z + (rnd() - 0.5) * 5 };
    // A long quiet makes it go and look roughly where the other one is, so nobody waits in a corner for ever
    if (!sees && q && !this.last && t - Math.max(this.lost, this.asked) > TICK * 12) { this.asked = t; this.last = { x: q.x + (rnd() - 0.5) * 8, y: q.y, z: q.z + (rnd() - 0.5) * 8 }; }
    const slot = p.hands === "primary" ? 0 : 1, gun = p.hands ? WEAPONS[p[p.hands as "primary"]] : null, spare = gun ? p.ammo[AMMO_KINDS.indexOf(gun.ammo)] : 0;
    if (!p.hands && (p.primary || p.secondary)) press(SWAP); else if (gun && !p.reloading && (!p.mags[slot] || (!sees && p.mags[slot] < gun.magazine * 0.4))) press(spare ? RELOAD : SWAP);
    const look = (to: Point, h: number, rate: number) => { const yaw = Math.atan2(p.x - to.x, p.z - to.z) + this.err.x, pitch = Math.atan2(to.y + h - eyeOf(p).y, Math.max(2, flat(p, to))) + this.err.y, most = rate * DT, d = wrap(yaw - p.yaw); i.yaw = p.yaw + Math.max(-most, Math.min(most, d)); i.pitch = p.pitch + Math.max(-most, Math.min(most, pitch - p.pitch)); return Math.abs(d); };
    if (t % 8 === 0) { const k = spread * (sees ? Math.max(0.55, 1 - (t - this.seen) / (TICK * 2)) : 0.3); this.err = { x: (rnd() - 0.5) * 2 * k, y: (rnd() - 0.5) * k }; }
    if (sees && f) {
      const off = look(f, f.h, aimTurn), d = flat(p, f); if (--this.turn <= 0) { this.turn = TICK * (0.4 + rnd() * 0.9); if (rnd() < 0.7) this.side = -this.side; } i.mx = this.side; i.mz = d > 9 ? 0.6 : d < 4 ? -0.8 : 0; if (d > 5) i.buttons |= AIM;
      if (gun && p.mags[slot] && t - this.seen > react * TICK && off < 0.16 && (gun.auto ? t % 24 < 15 : t % Math.max(5, Math.round(gun.interval * TICK) + 2) < 2)) i.buttons |= FIRE; this.path = []; return i;
    }
    // Goes to where it last knew them to be, otherwise round the place
    if (this.last && (!this.goal || flat(this.goal, this.last) > 3)) { this.goal = this.last; this.path = w.path(p, this.last); } if (this.goal && (!this.path.length || flat(p, this.goal) < 1)) { this.goal = this.last = null; this.path = []; }
    if (!this.goal) { const { p: grid } = w.nav(); let at = grid[0]; for (let n = 0; n < 12; n++) { at = grid[Math.floor(rnd() * grid.length)]; if (flat(at, p) > 9) break; } this.goal = at; this.path = w.path(p, at); }
    while (this.path.length && flat(p, this.path[0]) < 0.5) this.path.shift();
    const next = this.path[0]; if (!next) return i; const ahead = this.path[Math.min(3, this.path.length - 1)]; look(ahead, 1.3, 5); const a = Math.atan2(p.x - next.x, p.z - next.z) - i.yaw; i.mz = Math.cos(a); i.mx = -Math.sin(a); if (!this.last && flat(p, this.goal) > 8 && this.path.length > 6 && t % 400 < 120) i.buttons |= SPRINT;
    m.doors.forEach((o, n) => { const s = w.doors[n]; if (!o.open && !o.broken && Math.hypot((s.x0 + s.x1) / 2 - p.x, (s.z0 + s.z1) / 2 - p.z) < 1.7) press(USE); });
    if (t % TICK === 0) { this.stuck = flat(p, this.was) < 0.4 ? this.stuck + 1 : 0; this.was = { x: p.x, y: p.y, z: p.z }; if (this.stuck > 2) { this.goal = this.last = null; this.path = []; this.stuck = 0; } }
    return i;
  }
}
