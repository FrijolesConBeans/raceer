// What a player is carrying, and the one way things get in and out of it. Guns, rounds and valuables.
import { AMMO, AMMO_KINDS, WEAPONS, type AmmoKind } from "./items.ts";
import type { Player } from "./state.ts";
import { HUMAN, VALUABLES } from "./tuning.ts";

/** n is loaded rounds for a gun, rounds for ammo, and a count for everything else. */
export type Thing = { kind: string; n: number };
/** What a fresh one holds when it is found lying around. */
export const fresh = (kind: string): number => WEAPONS[kind]?.magazine ?? (kind.startsWith("ammo:") ? AMMO[kind.slice(5) as AmmoKind].box : 1);
export const gunSlot = (slot: string) => (slot === "primary" ? 0 : 1);
export const hasRoom = (p: Player, kind: string) => !VALUABLES[kind] || p.bagSlots + VALUABLES[kind].slots <= HUMAN.bagSlots;

const list = (s: string) => (s ? s.split(",") : []);

/** Takes something in. null: refused. left: how much stays behind. swapped: what had to make way. */
export function add(p: Player, kind: string, n: number): { left: number; swapped?: Thing } | null {
  const w = WEAPONS[kind];
  if (w) {
    const old = p[w.slot], i = gunSlot(w.slot), swapped = old ? { kind: old, n: p.mags[i] } : undefined;
    p[w.slot] = kind; p.mags[i] = n;
    if (!p.hands) p.hands = w.slot;
    return { left: 0, swapped };
  }
  if (kind.startsWith("ammo:")) {
    const a = kind.slice(5) as AmmoKind, i = AMMO_KINDS.indexOf(a), take = Math.min(n, AMMO[a].most - p.ammo[i]);
    if (take <= 0) return null;
    p.ammo[i] += take; return { left: n - take };
  }
  const v = VALUABLES[kind];
  if (!v || !hasRoom(p, kind)) return null;
  p.bagSlots += v.slots; p.bagValue += v.value; p.bag = [...list(p.bag), kind].join();
  return { left: 0 };
}

/** Takes something out, by weapon slot, valuable or ammo kind. */
export function remove(p: Player, what: string): Thing | null {
  if (what === "primary" || what === "secondary") {
    const kind = p[what]; if (!kind) return null;
    const i = gunSlot(what), n = p.mags[i];
    p[what] = ""; p.mags[i] = 0; if (p.hands === what) p.hands = "";
    return { kind, n };
  }
  const i = AMMO_KINDS.indexOf(what as AmmoKind);
  if (i >= 0) { const n = p.ammo[i]; if (!n) return null; p.ammo[i] = 0; return { kind: `ammo:${what}`, n }; }
  const bag = list(p.bag), at = bag.indexOf(what);
  if (at < 0) return null;
  bag.splice(at, 1); p.bag = bag.join(); p.bagSlots -= VALUABLES[what].slots; p.bagValue -= VALUABLES[what].value;
  return { kind: what, n: 1 };
}

/** Empties someone, for the floor. */
export function everything(p: Player): Thing[] {
  const out: Thing[] = [];
  for (const what of ["primary", "secondary", ...AMMO_KINDS, ...list(p.bag)]) { const x = remove(p, what); if (x) out.push(x); }
  return out;
}
