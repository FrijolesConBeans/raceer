// The free shop in the hall, for Hunted. What someone picked travels as one line: "gun|parts;gun|parts;vest;gadget,gadget,gadget;perk". Zombies looks at the guns without their parts, the first gadget and the perk.
import { GEAR, PART_SLOTS, PARTS, VESTS, WEAPONS } from "./items.ts";
import { CARRY, PERKS } from "./tuning.ts";

export type Loadout = { primary: string; parts1: string; secondary: string; parts2: string; vest: string; gear: string[]; perk: string };
export const PLAIN = "|;pistol|;;";
const fits = (parts: string) => { const on = parts.split(","); return !parts || (on.length === PART_SLOTS.length && on.every((x, i) => !x || (Object.hasOwn(PARTS, x) && PARTS[x].slot === PART_SLOTS[i]))); };
/** Reads that line, which comes off the network. Anything made up is simply left out. */
export function readShop(line: unknown): Loadout {
  const out: Loadout = { primary: "", parts1: "", secondary: "pistol", parts2: "", vest: "", gear: [], perk: "" }; if (typeof line !== "string" || line.length > 200) return out;
  const [a = "", b = "", vest = "", gear = "", perk = ""] = line.split(";");
  for (const gun of [a, b]) { const [kind, parts = ""] = gun.split("|"); if (!Object.hasOwn(WEAPONS, kind) || !fits(parts)) continue; if (WEAPONS[kind].slot === "primary") { out.primary = kind; out.parts1 = parts; } else { out.secondary = kind; out.parts2 = parts; } }
  if (Object.hasOwn(VESTS, vest)) out.vest = vest;
  out.gear = [...new Set(gear.split(","))].filter((k) => Object.hasOwn(GEAR, k)).slice(0, CARRY.gearSlots); if (Object.hasOwn(PERKS, perk)) out.perk = perk; return out;
}
export const writeShop = (l: Loadout) => `${l.primary}|${l.parts1};${l.secondary}|${l.parts2};${l.vest};${l.gear.join()}${l.perk && `;${l.perk}`}`;
