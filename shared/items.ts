// Every gun, box and thing in the game. Plain tables, so they can be copied straight into Roblox later.
export type AmmoKind = "light" | "heavy" | "magnum" | "smg" | "shell" | "rifle" | "long";
export type Weapon = {
  name: string; slot: "primary" | "secondary"; ammo: AmmoKind; rarity: 1 | 2 | 3 | 4; // 1 common to 4 very rare
  damage: number; pellets: number; // damage is per pellet
  magazine: number; interval: number; auto: boolean; reload: number; each?: boolean; // each: loads one shell at a time, reload is per shell
  hip: number; aim: number; // spread in radians from the hip and when aiming
  near: number; far: number; least: number; // full damage up to near metres, falling to this share at far
  kick: number; zoom: number; noise: number; // recoil in radians, aiming zoom, how far the shot is heard in metres
};
const w = (name: string, slot: Weapon["slot"], ammo: AmmoKind, rarity: Weapon["rarity"], o: Omit<Weapon, "name" | "slot" | "ammo" | "rarity" | "pellets"> & { pellets?: number }): Weapon => ({ name, slot, ammo, rarity, pellets: 1, ...o });
// Damage, magazines and rarity come from Gus's plan. Fire rates, spread, falloff and recoil are Claude's first picks.
export const WEAPONS: Record<string, Weapon> = {
  pistol: w("Small pistol", "secondary", "light", 1, { damage: 5, magazine: 12, interval: 0.18, auto: false, reload: 1.4, hip: 0.03, aim: 0.006, near: 14, far: 40, least: 0.6, kick: 0.018, zoom: 1.15, noise: 38 }),
  heavy: w("Heavy pistol", "secondary", "heavy", 2, { damage: 9, magazine: 8, interval: 0.26, auto: false, reload: 1.6, hip: 0.035, aim: 0.006, near: 16, far: 45, least: 0.6, kick: 0.034, zoom: 1.2, noise: 44 }),
  revolver: w("Revolver", "secondary", "magnum", 3, { damage: 15, magazine: 6, interval: 0.5, auto: false, reload: 2.6, hip: 0.03, aim: 0.004, near: 20, far: 55, least: 0.65, kick: 0.06, zoom: 1.25, noise: 52 }),
  smg: w("Submachine gun", "primary", "smg", 2, { damage: 3, magazine: 25, interval: 0.075, auto: true, reload: 2, hip: 0.05, aim: 0.018, near: 10, far: 30, least: 0.45, kick: 0.01, zoom: 1.2, noise: 42 }),
  pump: w("Pump shotgun", "primary", "shell", 3, { damage: 3, pellets: 8, magazine: 5, interval: 0.85, auto: false, reload: 0.55, each: true, hip: 0.075, aim: 0.055, near: 6, far: 20, least: 0.15, kick: 0.075, zoom: 1.1, noise: 56 }),
  double: w("Double-barrel", "primary", "shell", 3, { damage: 4, pellets: 8, magazine: 2, interval: 0.3, auto: false, reload: 2.3, hip: 0.095, aim: 0.075, near: 5, far: 16, least: 0.12, kick: 0.1, zoom: 1.1, noise: 58 }),
  rifle: w("Assault rifle", "primary", "rifle", 3, { damage: 6, magazine: 20, interval: 0.11, auto: true, reload: 2.2, hip: 0.045, aim: 0.008, near: 25, far: 70, least: 0.7, kick: 0.017, zoom: 1.35, noise: 54 }),
  hunting: w("Hunting rifle", "primary", "long", 4, { damage: 22, magazine: 5, interval: 1.2, auto: false, reload: 2.8, hip: 0.06, aim: 0.0015, near: 60, far: 120, least: 0.9, kick: 0.08, zoom: 2.2, noise: 62 }),
};
export const AMMO: Record<AmmoKind, { name: string; most: number; box: number }> = {
  light: { name: "Pistol rounds", most: 94, box: 24 }, heavy: { name: "Heavy rounds", most: 47, box: 12 }, magnum: { name: "Magnum rounds", most: 31, box: 6 }, smg: { name: "SMG rounds", most: 130, box: 40 },
  shell: { name: "Shells", most: 31, box: 6 }, rifle: { name: "Rifle rounds", most: 104, box: 25 }, long: { name: "Hunting rounds", most: 26, box: 5 },
};
/** The order ammo is stored in Player.ammo. */
export const AMMO_KINDS = Object.keys(AMMO) as AmmoKind[];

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
export const CARDS: Record<string, { name: string; colour: string }> = { green: { name: "Green card", colour: "#4fa35a" }, blue: { name: "Blue card", colour: "#4a7fc4" }, yellow: { name: "Yellow card", colour: "#d2ad3c" }, red: { name: "Red card", colour: "#c0463a" }, black: { name: "Black card", colour: "#3a3a3e" } };

/** What an Item.kind can be: a WEAPONS, VALUABLES, GEAR or VESTS key, "bandage", "medkit", "ammo:<kind>" or "card:<colour>". */
export type ItemKind = string;
