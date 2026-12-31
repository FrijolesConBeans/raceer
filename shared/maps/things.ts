// Every piece of furniture and dressing the maps use: how big it is, what you bump into, where loot can lie on it.
// client/src/propmesh.ts draws each one under the same name. Local axes: origin on the floor in the middle, front is +z, x is to the side.
import type { Spot } from "./types.ts";

/** s: width, height, depth of the footprint. solid: blocks to bump into as [x, y, z, w, h, d]; left out means the whole footprint. */
export type Thing = { s: Spot; solid?: number[][]; tops?: Spot[]; hide?: true };
const none: number[][] = [];
const t = (w: number, h: number, d: number, tops: Spot[] = [], solid?: number[][]): Thing => ({ s: [w, h, d], tops, solid });
const low = (w: number, h: number, d: number, high: number, tops: Spot[] = []): Thing => t(w, h, d, tops, [[0, high / 2, 0, w, high, d]]); // only the lower part is solid
const thin = (w: number, h: number, d: number): Thing => t(w, h, d, [], none);

export const THINGS: Record<string, Thing> = {
  // sleeping and storage
  bunk: low(1, 1.75, 2.05, 1.5, [[0, 0.62, 0.4]]), bed: low(1, 1, 2.1, 0.7, [[0, 0.72, 0.4]]), gurney: low(0.75, 0.95, 2, 0.88, [[0, 0.9, 0.3]]), cot: low(0.75, 1, 1.2, 0.95, [[0, 0.68, 0.2]]),
  footlocker: t(0.9, 0.45, 0.45, [[0, 0.46, 0]]), bedside: t(0.45, 0.62, 0.45, [[0, 0.63, 0]]), locker: t(0.9, 1.95, 0.5), cabinet: t(0.5, 1.35, 0.62, [[0, 1.36, 0.05]]),
  hidelocker: { ...t(1, 2.05, 0.65), hide: true }, wardrobe: { ...t(1.1, 2.05, 0.65), hide: true }, drawers: { ...t(2.4, 2.1, 0.9), hide: true },
  shelf: t(1.6, 2, 0.5, [[-0.4, 1.06, 0.1], [0.4, 0.56, 0.1]]), rack: t(2, 2.3, 0.7, [[-0.5, 1.09, 0.15], [0.5, 0.29, 0.15]]), bookcase: t(1.2, 2.1, 0.4, [[0, 1.13, 0.1]]),
  // sitting and working
  desk: t(1.5, 0.77, 0.75, [[0.5, 0.78, 0.1], [-0.45, 0.78, 0.15]]), chair: low(0.46, 0.9, 0.48, 0.46), table: t(2.2, 0.76, 0.85, [[0.6, 0.77, 0], [-0.5, 0.77, 0.1]]), bench: t(2.2, 0.46, 0.35, [[0.5, 0.47, 0]]),
  sofa: t(1.9, 0.8, 0.85, [[0.4, 0.47, 0.1]]), seats: low(2.2, 0.85, 0.6, 0.5, [[0.55, 0.47, 0.05]]), pew: t(2.2, 0.95, 0.6, [[-0.5, 0.47, 0.1]]), front: t(3.6, 1.1, 0.9, [[-1, 1.12, 0], [1.1, 1.12, 0.1]]),
  altar: t(2, 1, 0.9, [[0.5, 1.02, 0]]), statue: t(0.9, 2.4, 0.9), pooltable: t(1.5, 0.86, 2.7, [[0.2, 0.84, 0.6]]), wartable: t(3.2, 0.88, 1.9, [[1.1, 0.89, 0.5], [-1.1, 0.89, -0.4]]), plinth: t(0.7, 1, 0.7, [[0, 1.02, 0]]),
  // kitchen and washing
  counter: t(1.6, 0.92, 0.7, [[0.3, 0.94, 0.1]]), stove: t(1, 0.95, 0.75), ksink: t(1.6, 0.92, 0.7, [[0.6, 0.94, 0]]), fridge: t(0.85, 1.9, 0.75), basins: low(1.8, 1.95, 0.5, 0.88, [[0, 0.9, 0.05]]),
  stall: t(1, 2, 1.5), shower: thin(1, 2.2, 0.9), washer: t(0.8, 0.95, 0.8, [[0, 0.97, 0]]), cart: low(1, 0.95, 0.7, 0.8, [[0, 0.8, 0]]),
  // medical and labs
  ivstand: thin(0.5, 1.9, 0.5), wheelchair: low(0.65, 0.95, 1, 0.6, [[0, 0.52, 0.05]]), optable: low(0.75, 1, 2, 0.95, [[0, 0.97, 0.5]]), trolley: t(0.8, 0.9, 0.5, [[0, 0.9, 0]]), medcab: t(1, 1.9, 0.45, [[0.2, 0.98, 0.1]]),
  xray: t(2.4, 2.2, 1.3, [[0.3, 0.85, 0.4]], [[0, 0.41, 0.2, 2.4, 0.82, 0.8], [-0.95, 1.1, -0.4, 0.5, 2.2, 0.5]]), scanner: t(2.3, 2.1, 1.2), partition: t(1.8, 1.8, 0.3), curtain: t(2, 2.3, 0.16), screenwall: t(2, 2.3, 0.12),
  labbench: t(2.2, 0.93, 0.8, [[0.7, 0.95, 0.1], [-0.7, 0.95, 0.1]]), fumehood: t(1.6, 2.3, 0.9, [[0, 0.95, 0.2]]), specimen: t(1.1, 2.4, 1.1),
  // machines
  console: t(1.6, 1.3, 0.8, [[0.5, 0.88, 0.25]]), radio: t(0.7, 1.9, 0.6), switchgear: t(1, 2.1, 0.6), pump: t(1.5, 1.1, 0.9, [[0.5, 0.82, 0]]), tank: t(2, 2.6, 2), boiler: t(2.2, 2.7, 3), turbine: t(5, 2.5, 2.2),
  workbench: t(2, 0.93, 0.8, [[0.6, 0.94, 0.1], [-0.6, 0.94, 0.15]]), lathe: t(2, 1.3, 0.9, [[0.6, 0.75, 0.3]]), drill: t(0.6, 1.9, 0.7), press: t(1.4, 2.2, 1),
  truck: t(2.4, 2.7, 6.2, [[0.4, 1.22, -2.3]], [[0, 1.3, 1.9, 2.3, 2.2, 2.4], [0, 0.65, -1.2, 2.4, 1.1, 3.8]]),
  // armoury: gunbench is the one you fit gun parts at (vice, lamp, tools on a board behind it)
  gunbench: low(2.6, 2.2, 0.95, 0.95), gunrack: t(1.8, 1.9, 0.45), guncab: t(1.1, 2, 0.5, [[0.1, 1.02, 0.1]]), vest: t(0.6, 1.7, 0.5), mesh: t(2, 2.5, 0.1), ammocrates: t(1.3, 0.8, 0.8, [[-0.2, 0.82, 0]]),
  // stores
  zbox: t(1.7, 0.95, 0.85), zperk: t(1, 2.05, 0.8), zammo: t(1.05, 0.8, 0.65), zforge: t(2, 1.5, 1), crate: t(1, 1, 1, [[0, 1.02, 0]]), crates: t(2.1, 1.9, 1.1, [[0.55, 1.02, 0.1]], [[0.55, 0.5, 0, 1, 1, 1.05], [-0.5, 0.95, 0, 1.1, 1.9, 1.1]]), barrel: t(0.6, 0.9, 0.6, [[0, 0.92, 0]]), barrels: t(1.35, 0.9, 1.3, [[0.3, 0.92, 0.3]]), sandbags: t(1.8, 0.95, 0.6, [[0, 0.95, 0]]),
  gas: t(1.2, 1.6, 0.45), safe: t(1.6, 2, 0.6, [[-0.4, 1.05, 0.12], [0.4, 0.55, 0.12]]), vending: t(0.9, 1.9, 0.8), liftcar: t(1.5, 2.3, 1.4), bars: t(2, 2.6, 0.12),
  // thin things that never block: on walls and floors
  target: thin(0.5, 1.8, 0.2), radiator: thin(1.2, 0.75, 0.14), extinguisher: thin(0.2, 1.2, 0.2), clock: thin(0.34, 0.34, 0.08), board: thin(1.4, 1, 0.06), firebox: thin(0.6, 0.7, 0.18), valve: thin(0.6, 1.6, 0.25), fan: thin(1.1, 1.1, 0.2),
  screen: thin(2.8, 1.9, 0.06), cross: thin(0.9, 1.5, 0.1), liftdoor: thin(1.5, 2.3, 0.1), switch: thin(0.4, 0.6, 0.14), map: thin(2.4, 1.4, 0.05), flag: thin(1.2, 1.9, 0.05), lightbox: thin(1.2, 0.7, 0.08),
  papers: thin(1, 0.01, 1), tiles: thin(1.2, 0.1, 1.2), rubble: thin(1, 0.2, 1), bottles: thin(0.5, 0.2, 0.5), cloth: thin(0.9, 0.1, 0.9), cables: thin(1.2, 0.05, 1.2), toppled: thin(0.9, 0.4, 0.9), shells: thin(0.6, 0.03, 0.6),
};
