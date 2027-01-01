// The two 1v1 maps, each about as big as the waiting hall: no dead ends to speak of, short sight lines with one or two long ones, and somewhere to go round.
import { HALF, Kit, type Look, type R } from "./kit.ts";
import { THINGS } from "./things.ts";
import type { Box, MapDef } from "./types.ts";

const LOOKS: Record<string, Partial<Look>> = {
  all: { floor: "concrete", wall: "brick", ceil: "concrete", tint: "red" },
  tunnel: { floor: "wet", wall: "brick", light: "dark", cold: true, h: 2.8 }, boilers: { floor: "steel", wall: "brick", light: "red", h: 5 }, store: { wall: "brick", light: "dark" }, pump: { floor: "steel", wall: "brick", light: "dim" }, power: { floor: "steel", wall: "concrete", cold: true, light: "dim" },
  platform: { floor: "floortile", wall: "tile", tint: "teal", light: "dim", cold: true, h: 3.9 }, track: { floor: "concrete", wall: "brick", tint: "grey", light: "dark", cold: true, h: 3.9 }, concourse: { floor: "terrazzo", wall: "tile", tint: "teal", light: "dim", cold: true, h: 3.5 },
  office: { floor: "lino:brown", wall: "paint", tint: "yellow", light: "dim" }, washroom: { floor: "floortile", wall: "tile", tint: "teal", cold: true, light: "dark" },
};
const plain = (map: MapDef): MapDef => ({ ...map, loot: [], vaultLoot: [], hides: [], terminals: [], benches: [] });

/** Four boilers in a red hall, with pipe tunnels, a coal store, pumps and a control room round it. */
export function boiler(): MapDef {
  const k = new Kit(-16, -12, 31, LOOKS), O = { tint: "orange" }, Y = { tint: "yellow" };
  k.room("hall", 0, "Boiler hall", "boilers", [[3, 2, 8, 8]]); k.room("north", 0, "Pipe tunnel", "tunnel", [[0, 1, 16, 1]]); k.room("south", 0, "Ash tunnel", "tunnel", [[0, 10, 16, 2]]);
  k.room("coal", 0, "Coal store", "store", [[0, 2, 3, 8]], O); k.room("pump", 0, "Pump room", "pump", [[11, 2, 5, 4]], Y); k.room("control", 0, "Control room", "power", [[11, 6, 5, 4]], Y);
  const L = k.link.bind(k); L("north", "coal", "arch", 0.5); L("north", "hall", "arch", 0.15); L("north", "hall", "arch", 0.9); L("north", "pump", "door", 0.7); L("south", "coal", "door", 0.5); L("south", "hall", "wide", 0.5); L("south", "control", "door", 0.6);
  L("coal", "hall", "door", 0.55); L("hall", "pump", "wide", 0.5); L("hall", "control", "door", 0.8); L("hall", "control", "window", 0.3); L("pump", "control", "door", 0.8);
  return plain(k.finish("boiler", "Boiler room", { spawn: "south", marks: [], custom: (kit) => {
    const r = kit.get("hall"), x = kit.X(3), z = kit.Z(2); for (const [a, b, turn] of [[4, 5, 0], [4, 11, 0], [12, 5, Math.PI], [12, 11, Math.PI]] as const) { kit.put(r, "boiler", x + a, z + b, turn); kit.lamps.push({ at: [x + a, 1, z + b + (turn ? -1.75 : 1.75)], red: true, fire: true, flicker: b > 8, power: 0.9 }); } // fire in every one
    kit.put(r, "tank", x + 8, z + 8, 0); // no straight look from one side to the other
    for (const [a, b] of [[8, 2], [2, 8], [14, 8], [8, 14]] as const) kit.lamps.push({ at: [x + a, 4.4, z + b], cold: true, power: 0.9 }); for (const [a, b, y] of [[-3.2, 4, 2.9], [-3.2, 12, 2.9], [21, 4, 2.9], [21, 12, 2.9], [4, 17.6, 2.5], [16, 17.6, 2.5]] as const) kit.lamps.push({ at: [x + a, y, z + b], cold: b > 9, power: 0.7 });
    for (const [a, b] of [[8, 3.2], [8, 12.8]] as const) kit.put(r, "pump", x + a, z + b, 0);
  } }));
}

const PIT = 0.96;
/** A dead station: ticket hall, platform, and a train standing in it that you can walk through, with a pit behind it. */
export function subway(): MapDef {
  const k = new Kit(-18, -12, 17, LOOKS);
  k.room("platform", 0, "Platform", "platform", [[0, 5, 18, 4]]); k.room("track", 0, "Track", "track", [[0, 9, 18, 2]]); k.room("hall", 0, "Ticket hall", "concourse", [[4, 0, 9, 5]]); k.room("staff", 0, "Staff only", "office", [[13, 1, 5, 4]]); k.room("wash", 0, "Washroom", "washroom", [[0, 1, 4, 4]]);
  const L = k.link.bind(k); L("platform", "track", "open"); L("hall", "platform", "wide", 0.1); L("hall", "platform", "wide", 0.95); L("hall", "staff", "door", 0.5); L("hall", "wash", "arch", 0.5); L("wash", "platform", "door", 0.3); L("staff", "platform", "door", 0.7); L("staff", "platform", "window", 0.2);
  const map = plain(k.finish("subway", "Subway platform", { spawn: "platform", marks: [], custom: (kit) => {
    const P = kit.get("platform"), T = kit.get("track"), H = kit.get("hall"), x0 = kit.X(0), x1 = kit.X(18), E = kit.Z(9), far = kit.Z(11), steel = "steel:teal|steel:teal", grime = "concrete";
    const post = (r: R, x: number, z: number, half: number, top: number, mat: string, high = 3) => { kit.box(x - half, x + half, 0, top, z - half, z + half, mat); r.taken.push({ x0: x - half, x1: x + half, z0: z - half, z1: z + half, soft: false, h: high }); };
    for (let x = x0 + 4; x < x1 - 2; x += 5.6) post(P, x, kit.Z(7), 0.3, 3.9, "tile:teal|tile:teal");
    // Ticket gates across the hall, with gaps to walk through and the booth between them
    const gz = kit.Z(0) + 5.2; for (const x of [1.2, 2.8, 4.4, 13.6, 15.2, 16.8]) { const X = kit.X(4) + x; kit.box(X - 0.14, X + 0.14, 0, 1.02, gz - 0.7, gz + 0.7, steel); H.taken.push({ x0: X - 0.14, x1: X + 0.14, z0: gz - 0.7, z1: gz + 0.7, soft: false, h: 1 }); }
    kit.put(H, "front", kit.X(4) + 9, gz, 0); H.taken.push({ x0: kit.X(4), x1: kit.X(13), z0: gz - 2, z1: gz + 2, soft: true, h: 0 });
    // The pit: the track's own floor goes down in `sink`, here are its sides and steps out at both ends
    kit.box(x0, x1, -PIT, -0.3, E - 0.3, E, grime); kit.box(x0, x1, -PIT, 0, far - HALF, far + HALF, grime); for (const x of [x0, x1]) kit.box(x - HALF, x + HALF, -PIT, 0, E, far, grime);
    for (const x of [x0 + 1.2, x1 - 2.8]) for (let i = 0; i < 3; i++) kit.box(x, x + 1.6, -PIT, -PIT * (i + 1) / 4, E + i * 0.55, E + (i + 1) * 0.55, grime);
    for (const z of [E + 1, E + 2.45]) kit.box(x0 + HALF, x1 - HALF, -PIT, -PIT + 0.12, z - 0.04, z + 0.04, "steel");
    // The train: two carriages, doors open on the platform side, every window gone
    const z0 = E + 0.1, z1 = E + 2.5, W = 0.09, long = 11.1; // doors and gaps sit where the 1 m walking grid runs, so the computer can use them too
    T.taken.push({ x0, x1, z0: E, z1: far, soft: false, h: 3 });
    for (let n = 0; n < 2; n++) {
      const a = x0 + 5.95 + n * (long + 0.9), b = a + long, wall = (p: number, q: number, y0: number, y1: number, z: number) => kit.box(p, q, y0, y1, z, z + W, steel);
      kit.box(a, b, -0.32, 0.02, z0, z1, "lino:green"); kit.box(a + 0.3, b - 0.3, -PIT, -0.32, z0 + 0.35, z1 - 0.35, "steel"); kit.box(a, b, 2.4, 2.5, z0, z1, steel, { roof: true });
      const doors = [1.3, 4.3, 8.3].map((d) => [a + d, a + d + 1.5]); let p = a; for (const [q, r] of [...doors, [b, b]]) { wall(p, q, 0.02, 0.95, z0); wall(p, q, 1.8, 2.4, z0); wall(p, Math.min(q, p + 0.16), 0.95, 1.8, z0); wall(Math.max(p, q - 0.16), q, 0.95, 1.8, z0); wall(q, r, 2.15, 2.4, z0); p = r; }
      wall(a, b, 0.02, 0.95, z1 - W); wall(a, b, 1.8, 2.4, z1 - W); for (let x = a; x < b - 0.1; x += (long - 0.16) / 4) wall(x, x + 0.16, 0.95, 1.8, z1 - W);
      const mid = E + 1.08; for (const [x, open] of [[a, n === 1], [b - W, n === 0]] as const) { if (open) { kit.box(x, x + W, 0.02, 2.4, z0 + W, mid - 0.58, steel); kit.box(x, x + W, 0.02, 2.4, mid + 0.58, z1 - W, steel); } else { kit.box(x, x + W, 0.02, 1, z0 + W, z1 - W, steel); kit.box(x, x + W, 1.8, 2.4, z0 + W, z1 - W, steel); } }
      if (!n) kit.box(b, b + 0.9, -0.32, 0.02, mid - 0.75, mid + 0.75, "steel");
      const d = THINGS.seats.s[2]; for (const x of [2.1, 5.6, 9.1]) kit.put(T, "seats", a + x, z1 - W - d / 2 - 0.02, Math.PI, 0.02);
      kit.lamps.push({ at: [a + long / 2, 2.25, mid], cold: true, power: 0.55, flicker: n === 1 });
    }
  } }));
  // Lower the track's floor into the pit, and the room with it
  const z0 = k.Z(9), z1 = k.Z(11), slab = map.boxes.find((b: Box) => Math.abs(b.c[1] + 0.15) < 0.01 && Math.abs(b.c[2] - (z0 + z1) / 2) < 0.1 && b.s[0] > 30)!; slab.c[1] -= PIT; for (const r of map.rooms) if (r.kind === "track") { r.y -= PIT; r.h += PIT; }
  return map;
}
