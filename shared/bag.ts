// What a player is carrying, and the one way things get in and out of it.
import { AMMO, AMMO_KINDS, CARDS, GEAR, PARTS, VESTS, WEAPONS, type AmmoKind } from "./items.ts";
import type { Player } from "./state.ts";
import { CARRY, HUMAN, VALUABLES } from "./tuning.ts";

/** n is loaded rounds for a gun, rounds for ammo, and a count for everything else. */
export type Thing = { kind: string; n: number; parts?: string };
/** What a fresh one holds when it is found lying around. */
export const fresh = (kind: string): number => WEAPONS[kind]?.magazine ?? VESTS[kind]?.armor ?? (kind.startsWith("ammo:") ? AMMO[kind.slice(5) as AmmoKind].box : 1);
export const gunSlot = (slot: string) => (slot === "primary" ? 0 : 1);
export const hasRoom = (p: Player, kind: string) => !VALUABLES[kind] || p.bagSlots + VALUABLES[kind].slots <= HUMAN.bagSlots;

export const partsKey = (slot: string) => (slot === "primary" ? "parts1" : "parts2");
export const list = (s: string) => (s ? s.split(",") : []);
export const gear = (p: Player) => new Map(list(p.gear).map((g) => { const [k, n] = g.split(":"); return [k, Number(n)] as const; }));
export function setGear(p: Player, g: Map<string, number>) {
  p.gear = [...g].filter(([, n]) => n > 0).map(([k, n]) => `${k}:${n}`).join();
  if (!(g.get(p.chosen)! > 0)) p.chosen = [...g].find(([, n]) => n > 0)?.[0] ?? "";
}

/** Takes something in. null: refused. left: how much stays behind. swapped: what had to make way. */
export function add(p: Player, kind: string, n: number, parts = ""): { left: number; swapped?: Thing } | null {
  const w = WEAPONS[kind];
  if (w) {
    const old = p[w.slot], i = gunSlot(w.slot), swapped = old ? { kind: old, n: p.mags[i], parts: p[partsKey(w.slot)] } : undefined;
    p[w.slot] = kind; p.mags[i] = n; p[partsKey(w.slot)] = parts;
    if (!p.hands) p.hands = w.slot;
    return { left: 0, swapped };
  }
  if (kind.startsWith("ammo:")) {
    const a = kind.slice(5) as AmmoKind, i = AMMO_KINDS.indexOf(a), take = Math.min(n, AMMO[a].most - p.ammo[i]);
    if (take <= 0) return null;
    p.ammo[i] += take; return { left: n - take };
  }
  if (GEAR[kind]) {
    const g = gear(p), have = g.get(kind) ?? 0, take = Math.min(n, GEAR[kind].most - have);
    if (take <= 0 || (!have && g.size >= CARRY.gearSlots)) return null;
    setGear(p, g.set(kind, have + take)); return { left: n - take };
  }
  if (VESTS[kind]) {
    const old = Object.keys(VESTS).find((k) => VESTS[k].armor === p.vestMax), swapped = old && p.vest ? { kind: old, n: p.vest } : undefined;
    p.vestMax = VESTS[kind].armor; p.vest = n; return { left: 0, swapped };
  }
  if (kind.startsWith("part:")) {
    const part = kind.slice(5), spare = list(p.spare);
    if (!Object.hasOwn(PARTS, part) || spare.length >= CARRY.parts) return null;
    p.spare = [...spare, part].join(); return { left: n - 1 };
  }
  if (kind.startsWith("card:")) {
    const colour = kind.slice(5), cards = list(p.cards);
    if (!CARDS[colour] || cards.includes(colour)) return null;
    p.cards = [...cards, colour].join(); return { left: n - 1 };
  }
  if (kind === "bandage" || kind === "medkit") {
    const k = kind === "bandage" ? "bandages" : "medkits", take = Math.min(n, CARRY[k] - p[k]);
    if (take <= 0) return null;
    p[k] += take; return { left: n - take };
  }
  const v = VALUABLES[kind];
  if (!v || !hasRoom(p, kind)) return null;
  p.bagSlots += v.slots; p.bagValue += v.value; p.bag = [...list(p.bag), kind].join();
  return { left: 0 };
}

/** Takes something out, by weapon slot, valuable, gear, "vest", ammo kind, "bandage", "medkit" or "card:<colour>". */
export function remove(p: Player, what: string): Thing | null {
  if (what === "primary" || what === "secondary") {
    const kind = p[what]; if (!kind) return null;
    const i = gunSlot(what), n = p.mags[i], parts = p[partsKey(what)];
    p[what] = ""; p.mags[i] = 0; p[partsKey(what)] = ""; if (p.hands === what) p.hands = "";
    return { kind, n, parts };
  }
  const i = AMMO_KINDS.indexOf(what as AmmoKind);
  if (i >= 0) { const n = p.ammo[i]; if (!n) return null; p.ammo[i] = 0; return { kind: `ammo:${what}`, n }; }
  const g = gear(p), held = g.get(what);
  if (held) { g.delete(what); setGear(p, g); return { kind: what, n: held }; }
  const vest = Object.keys(VESTS).find((k) => VESTS[k].armor === p.vestMax);
  if (vest && (what === "vest" || what === vest)) { const n = p.vest; p.vest = p.vestMax = 0; return n ? { kind: vest, n } : null; }
  if (what === "bandage" || what === "medkit") { const k = what === "bandage" ? "bandages" : "medkits"; if (!p[k]) return null; p[k]--; return { kind: what, n: 1 }; }
  const cards = list(p.cards), card = cards.indexOf(what.startsWith("card:") ? what.slice(5) : "");
  if (card >= 0) { cards.splice(card, 1); p.cards = cards.join(); return { kind: what, n: 1 }; }
  const spare = list(p.spare), part = spare.indexOf(what.startsWith("part:") ? what.slice(5) : "");
  if (part >= 0) { spare.splice(part, 1); p.spare = spare.join(); return { kind: what, n: 1 }; }
  const bag = list(p.bag), at = bag.indexOf(what);
  if (at < 0) return null;
  bag.splice(at, 1); p.bag = bag.join(); p.bagSlots -= VALUABLES[what].slots; p.bagValue -= VALUABLES[what].value;
  return { kind: what, n: 1 };
}

/** Empties someone, for the floor. */
export function everything(p: Player): Thing[] {
  const out: Thing[] = [];
  const stacks = (kind: "bandage" | "medkit", n: number) => { if (n) out.push({ kind, n }); };
  for (const what of ["primary", "secondary", "vest", ...AMMO_KINDS, ...gear(p).keys(), ...list(p.cards).map((c) => `card:${c}`), ...list(p.spare).map((x) => `part:${x}`), ...list(p.bag)]) { const x = remove(p, what); if (x) out.push(x); }
  stacks("bandage", p.bandages); stacks("medkit", p.medkits); p.bandages = p.medkits = 0;
  return out;
}
