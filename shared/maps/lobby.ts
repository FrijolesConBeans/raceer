// The preparation hall: where everyone waits. Guns to try, a workbench, a shooting range, and two boards the host uses.
import { Kit, STOREY, type Look } from "./kit.ts";
import { THINGS } from "./things.ts";
import type { MapDef, Spot } from "./types.ts";

const LOOKS: Record<string, Partial<Look>> = {
  prep: { floor: "lino:green", wall: "paint", tint: "green", light: "lit", h: 4.2 }, gunroom: { floor: "steel", wall: "paint", tint: "red", light: "lit", h: 3.4 }, range: { floor: "concrete", wall: "brick", tint: "yellow", light: "lit", h: 3.4 },
};
export function lobby(): MapDef {
  const k = new Kit(-11, -7, 11, LOOKS), guns: Spot[] = []; let wall: Spot = [0, 0, 0], glass: Spot = [0, 0, 0], table: Spot = [0, 0, 0];
  k.room("hall", 0, "Preparation hall", "prep", [[0, 0, 11, 7]]); k.room("guns", 0, "Gun room", "gunroom", [[11, 3, 5, 4]]); k.room("range", 0, "Shooting range", "range", [[16, -5, 5, 12]]);
  k.link("hall", "guns", "wide", 0.5); k.link("guns", "range", "wide", 0.5);
  const map = k.finish("lobby", "The hall", { spawn: "hall", marks: [], custom: (kit) => {
    const hall = kit.get("hall"), g = kit.get("guns"), [w, h, d] = THINGS.counter.s;
    // Boards on the wall people face when they arrive. Nothing else may hang or stand there
    wall = [kit.X(0) + 11, 0, kit.Z(0) + 0.17]; hall.taken.push({ x0: wall[0] - 4.8, x1: wall[0] + 4.8, z0: wall[2] - 0.3, z1: wall[2] + 2.2, soft: false, h: 3 });
    // A mirror on the left wall as you arrive, with the dressing table beside it and clear floor in front of both
    const x = kit.X(0) + 0.17, z1 = kit.Z(0) + 4.3; glass = [x, 1.28, z1]; table = [x + 0.02 + THINGS.desk.s[2] / 2, 0, z1 + 2.3];
    kit.put(hall, "desk", table[0], table[2], Math.PI / 2); hall.taken.push({ x0: x - 0.3, x1: x + 3.4, z0: z1 - 1.7, z1: table[2] + 1.1, soft: false, h: 3 });
    // Every gun lies on one long counter
    const n = Math.floor(8.6 / w), x0 = kit.X(11) + 5 - (n * w) / 2, z = kit.Z(3) + 0.16 + d / 2;
    for (let i = 0; i < n; i++) kit.put(g, "counter", x0 + (i + 0.5) * w, z, 0);
    for (let i = 0; i < 8; i++) guns.push([x0 + ((i + 0.5) * n * w) / 8, h, z]);
  } });
  return { ...map, hall: { guns, map: { at: [wall[0] - 3, 1.75, wall[2]], yaw: 0 }, level: { at: [wall[0] + 3, 1.75, wall[2]], yaw: 0 }, start: { at: [wall[0], 1.75, wall[2]], yaw: 0 }, mirror: { at: glass, yaw: Math.PI / 2 }, table: { at: table, yaw: Math.PI / 2 } } };
}
export { STOREY };
