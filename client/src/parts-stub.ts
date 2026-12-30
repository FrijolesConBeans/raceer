// Temporary stand-in until items.ts has PARTS and fitted() and state.ts has the new fields. Swap: import those, delete this file.
import { WEAPONS, type Weapon } from "../../shared/items.ts";
import type { Player } from "../../shared/state.ts";

export type Slot = "optic" | "grip" | "barrel" | "muzzle";
export const SLOTS: Slot[] = ["optic", "grip", "barrel", "muzzle"];
type Stat = "hip" | "aim" | "near" | "far" | "kick" | "zoom" | "noise";
export const PARTS: Record<string, { name: string; slot: Slot; what: string; change: Partial<Record<Stat, number>> }> = {
  dot: { name: "Dot sight", slot: "optic", what: "Steadier aim", change: { aim: 0.7 } },
  holo: { name: "Holo sight", slot: "optic", what: "1.5 times zoom", change: { zoom: 1.5 } },
  scope: { name: "Scope", slot: "optic", what: "3 times zoom", change: { zoom: 3 } },
  vertical: { name: "Vertical grip", slot: "grip", what: "Less climb", change: { kick: 0.75 } },
  angled: { name: "Angled grip", slot: "grip", what: "Less sideways", change: { kick: 0.85 } },
  light: { name: "Light grip", slot: "grip", what: "Faster handling, more kick", change: { hip: 0.75, kick: 1.2 } },
  short: { name: "Short barrel", slot: "barrel", what: "Better from the hip, shorter range", change: { hip: 0.75, near: 0.75, far: 0.8 } },
  long: { name: "Long barrel", slot: "barrel", what: "Longer range, slower", change: { near: 1.3, far: 1.25, hip: 1.2 } },
  heavy: { name: "Heavy barrel", slot: "barrel", what: "Steadier long bursts, slower", change: { kick: 0.8, hip: 1.15 } },
  quiet: { name: "Quiet muzzle", slot: "muzzle", what: "Much less noise, a little less range", change: { noise: 0.45, far: 0.9 } },
  comp: { name: "Compensator", slot: "muzzle", what: "Less climb, louder", change: { kick: 0.75, noise: 1.15 } },
  brake: { name: "Brake", slot: "muzzle", what: "Less sideways, bigger flash", change: { kick: 0.85 } },
};
export function fitted(kind: string, parts = ""): Weapon {
  const g = { ...WEAPONS[kind] };
  for (const k of parts.split(",")) for (const [f, x] of Object.entries(PARTS[k]?.change ?? {})) g[f as Stat] = f === "zoom" ? x : g[f as Stat] * x;
  return g;
}
/** The fields the rules are adding to Player. */
export type Extra = Player & { parts1?: string; parts2?: string; spare?: string; kit?: string; powers?: string | ArrayLike<number> };
export const partsOn = (me: Player, i: number) => ((i ? (me as Extra).parts2 : (me as Extra).parts1) ?? "").split(",");
export const spares = (me: Player) => ((me as Extra).spare ?? "").split(",").filter(Boolean);
