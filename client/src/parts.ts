// Reading a gun's parts off a player, for the bag, the workbench and the corner of the screen.
import { fitted, PARTS, PART_SLOTS as SLOTS, type PartSlot as Slot } from "../../shared/items.ts";
import type { Player } from "../../shared/state.ts";
export { fitted, PARTS, SLOTS, type Slot };
export const partsOn = (me: Player, i: number) => (i ? me.parts2 : me.parts1).split(",");
export const spares = (me: Player) => me.spare.split(",").filter(Boolean);
