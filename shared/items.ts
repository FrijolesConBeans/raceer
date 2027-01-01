// Every gun, box and thing in the game. Plain tables, so they can be copied straight into Roblox later.
export type AmmoKind = "light" | "magnum" | "smg" | "shell" | "rifle";
export type Weapon = {
  name: string; slot: "primary" | "secondary"; ammo: AmmoKind; rarity: 1 | 2 | 3 | 4; // 1 common to 4 very rare
  damage: number; pellets: number; // damage is per pellet
  magazine: number; interval: number; auto: boolean; reload: number; each?: boolean; // each: loads one shell at a time, reload is per shell
  hip: number; aim: number; // spread in radians from the hip and when aiming
  near: number; far: number; least: number; // full damage up to near metres, falling to this share at far
  kick: number; zoom: number; noise: number; // recoil in radians, aiming zoom, how far the shot is heard in metres
  side: number; draw: number; flash: number; // sideways recoil in radians, how slow it is to bring up (1 normal), muzzle flash size (1 normal)
};
const w = (name: string, slot: Weapon["slot"], ammo: AmmoKind, rarity: Weapon["rarity"], o: Omit<Weapon, "name" | "slot" | "ammo" | "rarity" | "pellets" | "side" | "draw" | "flash"> & { pellets?: number; draw?: number }): Weapon => ({ name, slot, ammo, rarity, pellets: 1, side: o.kick * 0.4, draw: 1, flash: 1, ...o });
// The guns are Gus's own models. 1911, revolver, SMG, double-barrel and battle rifle keep the damage, magazines and rarity of his plan; the compact and the two LMGs are Claude's numbers. The heavy pistol, pump, assault and hunting rifle were taken out on Dec 30, 2026 (last in commit 321abed). Fire rates, spread, falloff and recoil are Claude's first picks.
export const WEAPONS: Record<string, Weapon> = {
  pistol: w("1911", "secondary", "light", 1, { damage: 5, magazine: 12, interval: 0.18, auto: false, reload: 1.4, hip: 0.03, aim: 0.006, near: 14, far: 40, least: 0.6, kick: 0.018, zoom: 1.15, noise: 38 }),
  revolver: w("Revolver", "secondary", "magnum", 3, { damage: 15, magazine: 6, interval: 0.5, auto: false, reload: 2.6, hip: 0.03, aim: 0.004, near: 20, far: 55, least: 0.65, kick: 0.06, zoom: 1.25, noise: 52 }),
  smg: w("Submachine gun", "primary", "smg", 2, { damage: 3, magazine: 25, interval: 0.075, auto: true, reload: 2, hip: 0.05, aim: 0.018, near: 10, far: 30, least: 0.45, kick: 0.01, zoom: 1.2, noise: 42 }),
  compact: w("Compact SMG", "primary", "smg", 2, { damage: 3, magazine: 20, interval: 0.065, auto: true, reload: 1.7, hip: 0.042, aim: 0.02, near: 8, far: 26, least: 0.4, kick: 0.011, zoom: 1.15, noise: 40, draw: 0.75 }),
  double: w("Double-barrel", "primary", "shell", 3, { damage: 4, pellets: 8, magazine: 2, interval: 0.3, auto: false, reload: 2.3, hip: 0.095, aim: 0.075, near: 5, far: 16, least: 0.12, kick: 0.1, zoom: 1.1, noise: 58 }),
  rifle: w("Battle rifle", "primary", "rifle", 3, { damage: 6, magazine: 20, interval: 0.11, auto: true, reload: 2.2, hip: 0.045, aim: 0.008, near: 25, far: 70, least: 0.7, kick: 0.017, zoom: 1.35, noise: 54 }),
  drum: w("Drum LMG", "primary", "rifle", 4, { damage: 5, magazine: 50, interval: 0.09, auto: true, reload: 3.6, hip: 0.065, aim: 0.013, near: 22, far: 65, least: 0.65, kick: 0.016, zoom: 1.3, noise: 58, draw: 1.5 }),
  lmg: w("Heavy LMG", "primary", "rifle", 4, { damage: 6, magazine: 75, interval: 0.105, auto: true, reload: 5, hip: 0.08, aim: 0.015, near: 25, far: 70, least: 0.7, kick: 0.019, zoom: 1.25, noise: 62, draw: 1.8 }),
};
export const AMMO: Record<AmmoKind, { name: string; most: number; box: number }> = {
  light: { name: "Pistol rounds", most: 94, box: 24 }, magnum: { name: "Magnum rounds", most: 31, box: 6 }, smg: { name: "SMG rounds", most: 130, box: 40 },
  shell: { name: "Shells", most: 31, box: 6 }, rifle: { name: "Rifle rounds", most: 150, box: 30 },
};
/** The order ammo is stored in Player.ammo. */
export const AMMO_KINDS = Object.keys(AMMO) as AmmoKind[];

export type PartSlot = "optic" | "grip" | "barrel" | "muzzle";
/** The order parts are written in Player.parts1, parts2 and Item.parts. */
export const PART_SLOTS: PartSlot[] = ["optic", "grip", "barrel", "muzzle"];
type Change = Partial<Record<"aim" | "hip" | "near" | "far" | "kick" | "side" | "draw" | "reload" | "interval" | "noise" | "flash", number>> & { zoom?: number };
/** zoom is set outright; every other number is multiplied. */
export const PARTS: Record<string, { name: string; slot: PartSlot; what: string; change: Change }> = {
  dot: { name: "Red dot", slot: "optic", what: "Steadier aim, no zoom", change: { zoom: 1, aim: 0.7 } },
  holo: { name: "Holo sight", slot: "optic", what: "A little zoom", change: { zoom: 1.5, aim: 0.8 } },
  scope: { name: "Scope", slot: "optic", what: "Long range zoom, poor from the hip", change: { zoom: 3, aim: 0.55, hip: 1.25 } },
  vertical: { name: "Vertical grip", slot: "grip", what: "Less climb", change: { kick: 0.7 } },
  angled: { name: "Angled grip", slot: "grip", what: "Less sideways pull", change: { side: 0.6 } },
  light: { name: "Light grip", slot: "grip", what: "Quicker to handle, kicks more", change: { draw: 0.6, reload: 0.85, kick: 1.25 } },
  short: { name: "Short barrel", slot: "barrel", what: "Better from the hip, shorter range", change: { hip: 0.75, near: 0.75, far: 0.75 } },
  long: { name: "Long barrel", slot: "barrel", what: "Longer range, slower to handle", change: { near: 1.3, far: 1.3, draw: 1.35 } },
  heavy: { name: "Heavy barrel", slot: "barrel", what: "Steadier long bursts, slower", change: { kick: 0.8, side: 0.8, interval: 1.12, draw: 1.25 } },
  quiet: { name: "Silencer", slot: "muzzle", what: "Much less noise, a little less range", change: { noise: 0.4, near: 0.9, far: 0.9, flash: 0.4 } },
  comp: { name: "Compensator", slot: "muzzle", what: "Less climb, louder", change: { kick: 0.75, noise: 1.15 } },
  brake: { name: "Muzzle brake", slot: "muzzle", what: "Less sideways pull, bigger flash", change: { side: 0.5, flash: 1.7 } },
};
const made = new Map<string, Weapon>();
/** A gun with its parts on. The only place these numbers are worked out, for the rules and for every preview. */
export function fitted(kind: string, parts: string): Weapon {
  const key = `${kind}|${parts}`; let out = made.get(key);
  if (out) return out;
  out = { ...WEAPONS[kind] };
  for (const part of parts.split(",")) {
    if (!Object.hasOwn(PARTS, part)) continue;
    for (const [stat, v] of Object.entries(PARTS[part].change) as [keyof Change, number][]) out[stat] = stat === "zoom" ? v : out[stat] * v;
  }
  made.set(key, out); return out;
}

/** Useful things that go in the three gear slots. `most` is how many stack in one slot. */
export const GEAR: Record<string, { name: string; most: number; what: string }> = {
  flash: { name: "Flashbang", most: 2, what: "Blinds and stuns the monster for a moment" },
  smoke: { name: "Smoke grenade", most: 2, what: "Fills a corridor so nothing can see through it" },
  lockpick: { name: "Lockpick", most: 3, what: "Opens one locked door without its card" },
  sensor: { name: "Motion sensor", most: 1, what: "Beeps when something moves near it" },
  barricade: { name: "Barricade kit", most: 1, what: "Boards up a doorway until the monster breaks it down" },
  jammer: { name: "Door jammer", most: 2, what: "Holds one door shut for a while" },
};
export const VESTS: Record<string, { name: string; armor: number }> = { vest1: { name: "Light vest", armor: 15 }, vest2: { name: "Vest", armor: 30 }, vest3: { name: "Heavy vest", armor: 50 } };
export const CARDS: Record<string, { name: string; colour: string }> = { green: { name: "Green card", colour: "#4fa35a" }, yellow: { name: "Yellow card", colour: "#d2ad3c" }, blue: { name: "Blue card", colour: "#4a7fc4" }, red: { name: "Red card", colour: "#c0463a" }, black: { name: "Black card", colour: "#3a3a3e" } };
/** Cards have ranks, in the order above: black opens everything, red everything but black, and so on down to green (Gus). This gives the lowest one held that opens a lock, or "". */
export const keyFor = (cards: string, lock: string) => { const all = Object.keys(CARDS), held = cards.split(","); return all.slice(all.indexOf(lock)).find((c) => all.includes(lock) && held.includes(c)) ?? ""; };
/** What a door asks for, in words. */
export const needsCard = (lock: string) => { const name = CARDS[lock]?.name.toLowerCase() ?? "card"; return lock === Object.keys(CARDS).at(-1) ? name : `${name} or higher`; };

/** What an Item.kind can be: a WEAPONS, VALUABLES, GEAR or VESTS key, "bandage", "medkit", "ammo:<kind>", "card:<colour>" or "part:<key>". */
export type ItemKind = string;
