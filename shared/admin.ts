// Gus's admin panel, the rules side: what each button does to a player or the round. Only ever called for someone who gave the secret code (server/room.ts checks it), and nobody else is told.
import { AMMO, AMMO_KINDS, CARDS, GEAR, VESTS, WEAPONS } from "./items.ts";
import { add, gunSlot, partsKey } from "./bag.ts";
import type { Game } from "./match.ts";
import type { Player } from "./state.ts";
import { ALPHA, CARRY, MONSTER, PAWNS, type PawnKind } from "./tuning.ts";
import type { Point } from "./world.ts";

export const SPOOKS = ["face", "flicker", "corner", "dark", "steps", "breath"] as const;
/** What he can turn into, and how that one differs: times the health, times the speed. The rest is the monster of Heist, whatever he looks like. */
export const FORMS: Record<string, { name: string; hp: number; speed: number }> = {
  alpha: { name: "The Alpha", hp: 1, speed: 1 }, him: { name: "The old Heist monster", hp: 1, speed: 1 }, runner: { name: "Runner", hp: 0.7, speed: 1.12 }, crawler: { name: "Crawler", hp: 0.6, speed: 1.15 }, stalker: { name: "Stalker", hp: 0.8, speed: 1.1 }, screamer: { name: "Screamer", hp: 0.8, speed: 1 }, brute: { name: "Brute", hp: 4, speed: 0.85 }, giant: { name: "The giant", hp: 10, speed: 0.75 },
};
/** What a person is carrying, to hand back once he stops being the monster. */
const THINGS = ["primary", "secondary", "hands", "parts1", "parts2", "spare", "vest", "vestMax", "gear", "chosen", "cards", "bandages", "medkits", "bag", "bagSlots", "bagValue", "hp", "maxHp"] as const;
const alive = (p: Player) => p.status === "up" || p.status === "down";
type Kept = { p: Record<string, unknown>; mags: number[]; ammo: number[]; hp: number; kit: string };

export class Admin {
  /** Nobody can kill these. "full": nothing touches them. "fake": hits look real and their health drops, but it stops short of nothing and comes back. */ safe = new Map<string, "full" | "fake">();
  /** People who are the monster for a while, and what they had. */ kept = new Map<string, Kept>();
  constructor(private g: Game) {}
  /** A new round or the hall: everyone is ordinary again. */
  reset() { this.safe.clear(); this.kept.clear(); this.g.state.free.clear(); this.g.state.forms.clear(); }
  tick(dt: number) { for (const [id, how] of this.safe) { const p = this.g.state.players.get(id), s = this.g.seats.get(id); if (how === "fake" && p && s && p.status === "up" && s.calm > 4) s.hp = Math.min(p.maxHp, s.hp + p.maxHp * 0.15 * dt); } }

  /** msg: { do, to, what }. to: "me", "all" or an id. Returns a few words for the one who pressed it. */
  act(by: string, msg: unknown): string {
    const { g } = this, m = g.state, { do: verb, to, what } = (msg && typeof msg === "object" ? msg : {}) as { do?: unknown; to?: unknown; what?: unknown };
    if (typeof verb !== "string" || typeof to !== "string" || (what !== undefined && typeof what !== "string") || !m.players.has(by)) return "That didn't work";
    if (m.phase !== "play") return "Start a round first";
    if (verb === "round") return this.round(by, what ?? "");
    const ids = to === "me" ? [by] : to === "all" ? [...m.players.keys()].filter((id) => id !== "computer") : m.players.has(to) ? [to] : []; if (!ids.length) return "They left";
    const done = ids.map((id) => this.one(by, id, m.players.get(id)!, verb, what ?? "")), ok = done.filter((t) => !t.startsWith("!")); return (ok[0] ?? done[0]).replace("!", "") + (ids.length > 1 && ok.length ? `, ${ok.length} of ${ids.length}` : "");
  }

  private one(by: string, id: string, p: Player, verb: string, what: string): string {
    const { g } = this, m = g.state, me = m.players.get(by)!, seat = g.seats.get(id)!;
    if (verb === "scare") { if (!SPOOKS.includes(what as "face")) return "!No such scare"; if (p.bot) return "!Bots don't scare"; if (p.monster || p.status !== "up") return "!Not right now"; g.emit({ e: "spook", id, what }); return "Sent"; }
    if (verb === "give") { if (p.monster || p.status !== "up") return "!They can't carry anything now"; return this.give(id, p, what); }
    if (verb === "monster") { const k = Object.hasOwn(FORMS, what) ? what : "alpha"; if (!p.monster) return this.become(id, k); if (!what || !this.kept.has(id) || m.forms.get(id) === k) return this.back(id); this.shape(id, p, k); return `Now ${FORMS[k].name}`; }
    if (verb === "safe") { const how = what === "fake" ? "fake" : "full"; if (this.safe.get(id) === how) { this.safe.delete(id); return "Can die again"; } this.safe.set(id, how); return how === "fake" ? "Looks hurt, can't die" : "Nothing can hurt them"; }
    if (verb === "fly") { if (p.bot) return "!Bots can't fly"; if (m.free.has(id)) { m.free.delete(id); this.land(p); return "Flying off"; } if (!alive(p)) return "!Not right now"; m.free.set(id, 1); return "Flying on"; }
    if (verb === "heal") {
      if (!alive(p)) { if (p.monster) return "!The monster stays dead"; const { x, y, z } = me; g.place(p, id, [x, y, z], false); if (m.mode !== "heist") g.outfit(p, seat); this.land(p); return "Brought back"; }
      p.status = "up"; seat.bleed = p.bleed = 0; seat.hp = p.hp = p.maxHp; if (p.monster) seat.shield = p.shield = p.maxShield; return "Healed";
    }
    if (verb === "goto" || verb === "bring") {
      if (id === by) return "!Pick someone else first"; const [a, b] = verb === "goto" ? [me, p] : [p, me]; if (!alive(a) || a.hidden >= 0) return "!Not right now"; if (verb === "goto" && !alive(b)) return "!They are out of the round";
      this.put(a, b); return verb === "goto" ? "You're there" : "They're here";
    }
    return "!That didn't work";
  }

  private give(id: string, p: Player, what: string): string {
    const m = this.g.state, fill = (kind: string) => { const { slot, magazine, ammo } = WEAPONS[kind]; p.mags[gunSlot(slot)] = Math.max(p.mags[gunSlot(slot)], magazine); p.ammo[AMMO_KINDS.indexOf(ammo)] = AMMO[ammo].most; };
    if (Object.hasOwn(WEAPONS, what)) { const { slot } = WEAPONS[what]; if (p[slot] !== what) { p[slot] = what; p[partsKey(slot)] = ""; p.mags[gunSlot(slot)] = 0; } const seat = this.g.seats.get(id)!; seat.reload = 0; p.reloading = 0; p.hands = slot; fill(what); return `${WEAPONS[what].name} given`; }
    if (Object.hasOwn(GEAR, what)) return add(p, what, GEAR[what].most) ? `${GEAR[what].name} given` : "!No room for it";
    if (what === "ammo") { for (const k of [p.primary, p.secondary]) if (k) fill(k); AMMO_KINDS.forEach((k, i) => { p.ammo[i] = AMMO[k].most; }); return "Ammo full"; }
    if (what === "armor") { p.vest = p.vestMax = Math.max(...Object.values(VESTS).map((v) => v.armor)); return "Best armor on"; }
    if (what === "heals") { p.bandages = CARRY.bandages; p.medkits = CARRY.medkits; return "Bandages and medkits full"; }
    if (what === "cards") { p.cards = Object.keys(CARDS).join(); return "All the cards given"; }
    if (what === "money") { if (m.mode !== "zombies") return "!Money is only for Zombies"; m.points.set(id, (m.points.get(id) ?? 0) + 5000); return "$5,000 given"; }
    return "!No such thing";
  }

  /** Somebody turns into the monster where he stands. Everything he had waits for him. */
  /** One kind of monster or another, with a fresh body. */
  private shape(id: string, p: Player, kind: string) {
    const { g } = this, m = g.state, seat = g.seats.get(id)!, f = FORMS[kind]; m.forms.set(id, kind); let humans = 0; m.players.forEach((q) => { if (!q.monster && alive(q)) humans++; }); const k = Math.max(0, humans - 1), tough = f.hp * (m.mode === "hunted" ? ALPHA.tough : 1);
    p.maxHp = p.hp = seat.hp = Math.round((MONSTER.hp + MONSTER.hpPerHuman * k) * tough); p.maxShield = p.shield = seat.shield = Math.round((MONSTER.shield + MONSTER.shieldPerHuman * k) * (m.mode === "hunted" ? ALPHA.tough : 1));
  }
  private become(id: string, kind: string): string {
    const { g } = this, m = g.state, p = m.players.get(id)!, seat = g.seats.get(id)!;
    if (m.mode !== "heist" && m.mode !== "hunted") return "!Only in Heist and Hunted"; if (p.status !== "up" || p.bot) return "!Not right now"; if (p.hidden >= 0) return "!Come out of hiding first";
    const keep: Kept = { p: Object.fromEntries(THINGS.map((k) => [k, p[k]])), mags: [...p.mags], ammo: [...p.ammo], hp: seat.hp, kit: p.kit }, { yaw, pitch } = p; g.place(p, id, [p.x, p.y, p.z], true); this.kept.set(id, keep); p.yaw = yaw; p.pitch = pitch;
    if (g.hunted && !g.hunted.led) g.hunted.lead(id);
    this.shape(id, p, kind); this.land(p, MONSTER.standHeight, MONSTER.radius); return `Turned into ${FORMS[kind].name.replace(/^The/, "the")}`;
  }
  /** And back, as he was, where he stands. Dying as the monster does the same. */
  back(id: string): string {
    const { g } = this, p = g.state.players.get(id)!, keep = this.kept.get(id); if (!keep) return "!They started as the monster"; this.kept.delete(id); g.state.forms.delete(id);
    const { x, y, z, yaw, pitch } = p; g.place(p, id, [x, y, z], false); Object.assign(p, keep.p, { yaw, pitch, kit: keep.kit }); keep.mags.forEach((n, i) => { p.mags[i] = n; }); keep.ammo.forEach((n, i) => { p.ammo[i] = n; }); g.seats.get(id)!.hp = keep.hp; if (g.hunted?.led === id) g.hunted.lead(""); this.land(p); return "Back to normal";
  }

  private put(p: Player, to: Point) { p.x = to.x; p.y = to.y; p.z = to.z; p.vx = p.vy = p.vz = 0; this.land(p); }
  /** Out of a wall or the air, onto the nearest place someone can stand. */
  private land(p: Player, tall = 1.8, wide = 0.3) { const w = this.g.world, shut = this.g.shutNow(); if (this.g.state.free.size && [...this.g.state.players].some(([id, q]) => q === p && this.g.state.free.has(id))) return; if (w.roomAt(p) && !w.touching(p.x, p.y + 0.02, p.z, tall, wide, shut).length && p.y - w.floor(p.x, p.y + 0.1, p.z, wide) < 3) return; const q = w.nav().p[w.nearest(p)]; Object.assign(p, { x: q.x, y: q.y, z: q.z, vx: 0, vy: 0, vz: 0 }); }

  private round(by: string, what: string): string {
    const { g } = this, m = g.state, me = m.players.get(by)!;
    if (Object.hasOwn(PAWNS, what)) {
      if (!g.hunted || m.mode === "duel") return "Small monsters are only in Hunted and Zombies"; const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), { p } = g.world.nav(), off = (q: Point) => Math.hypot(q.x - me.x, q.z - me.z), l = p.filter((q) => Math.abs(q.y - me.y) < 0.8 && off(q) > 5 && off(q) < 12).sort((a, b) => ((b.x - me.x) * fx + (b.z - me.z) * fz) / off(b) - ((a.x - me.x) * fx + (a.z - me.z) * fz) / off(a));
      const at = l[Math.floor(g.rnd() * Math.min(12, l.length))]; if (!at) return "No room here"; if (m.pawns.size >= 40) return "There are too many already"; g.hunted.add(at, "hunt", what as PawnKind); return "It's in front of you";
    }
    if (what === "clear") { if (!g.hunted) return "There are none"; g.hunted.clear(); return "All gone"; }
    if (what === "doors") { let n = 0; m.doors.forEach((d) => { if (Number(d.lock) > 0 || d.lock === "boards" || d.open) return; d.lock = ""; d.bar = d.jam = 0; d.open = true; n++; }); return `${n} doors opened`; }
    if (what === "skip") { if (!g.hunted) { if (m.exits === "open") return "The exits are open already"; g.unlockAll(); return "Computers done. The exits are open"; } return g.hunted.skip(); }
    if (what === "end") { g.finishRound(); return "Round over"; }
    return "That didn't work";
  }
}
