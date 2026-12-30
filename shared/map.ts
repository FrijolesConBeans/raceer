// The facility. The middle is the hall, blind corner, stairs, gallery and crawl space; three wings hang off it.
// Collision and rendering both read this list, so what you see is what you hit.
export type Box = { c: [number, number, number]; s: [number, number, number]; roof?: boolean };
type Hole = { from: number; to: number; bottom?: number; top: number };

export const boxes: Box[] = [];
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
  boxes.push({ c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], s: [x1 - x0, y1 - y0, z1 - z0] });

/** Ceilings are marked so fly mode can lift them off and look in from above. */
const roof = (...a: Parameters<typeof box>) => { box(...a); boxes[boxes.length - 1].roof = true; };

const TALL = 6, H = TALL; // middle of the building
const LOW = 4.4; // the wings
const T = 0.25; // half a wall's thickness

/** A wall along x or z with openings cut in it. Holes must be in order. */
function wall(axis: "x" | "z", at: number, from: number, to: number, holes: Hole[] = [], half = T, H = TALL) {
  const put = (a: number, b: number, y0: number, y1: number) => {
    if (b - a < 0.01 || y1 - y0 < 0.01) return;
    if (axis === "x") box(a, b, y0, y1, at - half, at + half);
    else box(at - half, at + half, y0, y1, a, b);
  };
  let a = from;
  for (const h of holes) {
    put(a, h.from, 0, H);
    put(h.from, h.to, 0, h.bottom ?? 0);
    put(h.from, h.to, h.top, H);
    a = h.to;
  }
  put(a, to, 0, H);
}

// Shell
box(-43, 39, -0.5, 0, -21, 31);
roof(-16.5, 16.5, H, H + 0.5, -20.5, 8.5);
wall("x", 8, -16, 16, [{ from: -7, to: -4.6, top: 2.5 }, { from: 7.8, to: 10.2, top: 2.5 }]);
wall("x", -20, -16, 16);
wall("z", -16, -20, 8, [{ from: -14, to: -12, top: 2.5 }, { from: 0, to: 2, top: 2.5 }]);
wall("z", 16, -20, 8, [{ from: -10, to: -8, top: 2.5 }, { from: -2, to: 0, top: 2.5 }]);

// Hall ceiling sits lower than the stairwell
roof(-15.75, 15.75, 4, 4.4, -5.75, 7.75);
roof(-9.2, 1.75, 3.2, 3.6, -10.4, -6.25);

// Hall to the back rooms: a doorway, and a crawl space you can only fit through crouched
wall("x", -6, -16, 16, [{ from: -5, to: -3, top: 2.4 }, { from: 9, to: 10.4, top: 1.2 }]);
box(8.6, 9, 0, 1.6, -8.6, -6.25);
box(10.4, 10.8, 0, 1.6, -8.6, -6.25);
box(8.6, 10.8, 1.2, 1.6, -8.6, -6.25);

// Blind corner, then the stairwell
wall("z", 2, -20, -6, [{ from: -19.2, to: -17, bottom: 3, top: 5.4 }]);
wall("x", -11, -9.6, 2, [], 0.6);

// Stairs up from the back of the stairwell to a landing
const STEPS = 16;
const flight = (put: (i: number, y: number) => void) => { for (let i = 0; i < STEPS; i++) put(i, (3 * (i + 1)) / STEPS); };
flight((i, y) => box(-8 + i * 0.375, -8 + (i + 1) * 0.375, 0, y, -19.75, -16.4));
box(-2, 1.75, 0, 3, -19.75, -16.4);
box(-2, 1.75, 3, 4, -16.6, -16.4); // landing rail

// Gallery over the far room, and stairs down
box(1.75, 9, 2.7, 3, -19.75, -16.4);
box(5.6, 9, 3, 4, -16.6, -16.4);
box(8.8, 9, 3, 4, -19.75, -16.6);
flight((i, y) => box(2.9, 5.6, 0, y, -10.4 - (i + 1) * 0.375, -10.4 - i * 0.375));
box(2.25, 2.9, 2.7, 4, -16.6, -16.4);

// Cover
box(-9, -7.6, 0, 1.1, 0.5, 3.4);
box(4.2, 6.6, 0, 1.3, -2.6, -1.4);
box(-1.2, -0.4, 0, 4, 2.6, 3.4);
box(11.5, 13.6, 0, 1.2, -14, -12);
box(-14.8, -13.4, 0, 1, -18.6, -16.6);

const low = (axis: "x" | "z", at: number, from: number, to: number, holes: Hole[] = []) => wall(axis, at, from, to, holes, T, LOW);
const door = (from: number, to: number, top = 2.5): Hole => ({ from, to, top });

// West wing: offices, medical, corridor
low("z", -38, -20, 8, [door(-16, -13, 3)]);
low("x", -20, -38, -16);
low("x", -8, -38, -16, [door(-34, -32), door(-22, -20)]);
low("z", -28, -8, 8, [door(2, 4)]);
low("x", 8, -38, -16, [door(-22, -20)]);
roof(-38, -16.25, 4, LOW, -20, 8);
// East wing: servers, security, vault
low("z", 38, -20, 8);
low("x", -20, 16, 38);
low("x", -6, 16, 38, [door(20, 22)]);
low("z", 28, -6, 8, [door(0, 2.4, 2.6)]);
low("x", 8, 16, 38, [door(20, 22)]);
roof(16.25, 38, 4, LOW, -20, 8);
// South wing: vault generator, loading dock, exit generator
low("z", -30, 8, 22);
low("x", 22, -30, -12);
low("z", -12, 8, 26, [door(14, 16)]);
low("x", 26, -12, 12, [door(-2, 2, 3.2)]);
low("z", 12, 8, 26, [door(14, 16)]);
low("x", 22, 12, 28);
low("z", 28, 8, 22);
roof(-30, 28, 4, LOW, 8.25, 26);
// Ways out: short tunnels behind the two exit doors
low("z", -2.5, 26, 30); low("z", 2.5, 26, 30); low("x", 30, -2.5, 2.5); roof(-2.5, 2.5, 3.3, 3.7, 26.25, 30);
low("x", -16.5, -42, -38); low("x", -12.5, -42, -38); low("z", -42, -16.5, -12.5); roof(-42, -38.25, 3.1, 3.5, -16.5, -12.5);

// Furniture and cover
for (const x of [-35.5, -31, -24.5]) { box(x, x + 1.9, 0, 0.78, -18.6, -17.7); box(x, x + 1.9, 0, 0.78, -11.6, -10.7); } // desks
box(-23.4, -22.6, 0, 1.5, -16.6, -12.4); // office divider
for (const z of [-5.4, 5.2]) box(-37.7, -37, 0, 2, z, z + 2); // medical shelves
box(-35.6, -34.6, 0, 0.8, -2.6, -0.6); box(-31.4, -30.4, 0, 0.8, -3, -1); // beds
box(-26.6, -25.8, 0, 4, -3.4, -2.6); box(-18.6, -17.8, 0, 4, -3.4, -2.6); box(-24.6, -23.4, 0, 1.1, 5.2, 7); // corridor
for (const x of [24.6, 28.6, 32.6]) { box(x, x + 0.9, 0, 2.3, -18.4, -14.4); box(x, x + 0.9, 0, 2.3, -11.8, -8.6); } // server racks
box(23.6, 25.4, 0, 1, -4.6, -3.6); box(17, 18, 0, 2, 4.6, 7.6); box(23.4, 24.2, 0, 1.1, 3.4, 6); // security
box(31.6, 32.6, 0, 0.9, -4.4, -2); box(34.6, 35.6, 0, 0.9, 3.4, 5.8); box(36.6, 37.6, 0, 1.9, -5, -1.5); // vault plinths
box(-9.4, -7.2, 0, 1.6, 18.6, 21); box(5, 8, 0, 1.4, 18.4, 20.6); box(2, 3.4, 0, 1.1, 11, 13); box(8.6, 10.6, 0, 2.2, 22.6, 25); // dock crates
box(-28.8, -27.6, 0, 1.2, 9, 12); box(25.6, 27, 0, 1.4, 18.6, 21); // generator rooms

export type Spot = [number, number, number];
/** Both generators are solid. The monster stands next to one to wreck it. */
export const generators = { exits: { at: [20, 0, 16] as Spot }, vault: { at: [-21, 0, 16] as Spot } };
for (const g of Object.values(generators)) box(g.at[0] - 1.2, g.at[0] + 1.2, 0, 1.5, g.at[2] - 0.6, g.at[2] + 0.6);

/** Doors the round opens and shuts. */
export const gates = {
  vault: { c: [28, 1.3, 1.2], s: [0.36, 2.6, 2.4] } as Box,
  dock: { c: [0, 1.6, 26], s: [4, 3.2, 0.3] } as Box,
  office: { c: [-38, 1.5, -14.5], s: [0.3, 3, 3] } as Box,
};
type Area = [x0: number, x1: number, z0: number, z1: number];
export const vaultArea: Area = [28.1, 38, -6, 8];
export const exitAreas: Area[] = [[-2.5, 2.5, 27, 30], [-42, -39, -16.5, -12.5]];
export const inside = ([x0, x1, z0, z1]: Area, p: { x: number; z: number }) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1;
export const rooms: { name: string; area: Area }[] = [
  { name: "Hall", area: [-16, 16, -6, 8] }, { name: "Stairwell", area: [-16, 2, -20, -6] }, { name: "Gallery", area: [2, 16, -20, -6] },
  { name: "Offices", area: [-38, -16, -20, -8] }, { name: "Medical", area: [-38, -28, -8, 8] }, { name: "West corridor", area: [-28, -16, -8, 8] },
  { name: "Servers", area: [16, 38, -20, -6] }, { name: "Security", area: [16, 28, -6, 8] }, { name: "Vault", area: [28, 38, -6, 8] },
  { name: "Vault generator", area: [-30, -12, 8, 22] }, { name: "Loading dock", area: [-12, 12, 8, 26] }, { name: "Exit generator", area: [12, 28, 8, 22] },
];
export const roomAt = (p: { x: number; z: number }) => rooms.find((r) => inside(r.area, p))?.name ?? "";

/** Places a wall computer can hang: position of the screen and the way it faces. */
export const terminalSpots: { at: Spot; yaw: number }[] = [
  { at: [-10, 1.45, -5.75], yaw: 0 }, { at: [-12, 1.45, 7.75], yaw: Math.PI }, { at: [-15.75, 1.45, -9.6], yaw: Math.PI / 2 },
  { at: [13, 1.45, -19.75], yaw: 0 }, { at: [-28, 1.45, -19.75], yaw: 0 }, { at: [-27, 1.45, -8.25], yaw: Math.PI },
  { at: [-37.75, 1.45, 1.5], yaw: Math.PI / 2 }, { at: [-16.25, 1.45, 5], yaw: -Math.PI / 2 }, { at: [36, 1.45, -19.75], yaw: 0 },
  { at: [35.5, 1.45, -6.25], yaw: Math.PI }, { at: [27.75, 1.45, 5.5], yaw: -Math.PI / 2 }, { at: [-11.75, 1.45, 23.5], yaw: Math.PI / 2 },
  { at: [27.75, 1.45, 13], yaw: -Math.PI / 2 }, { at: [-29.75, 1.45, 17], yaw: Math.PI / 2 }, { at: [4.5, 1.45, 8.25], yaw: 0 },
];

/** Where loose things can lie: on desks, crates, shelves and the floor. */
export const lootSpots: Spot[] = [
  [-34.6, 0.78, -18.1], [-30, 0.78, -18.1], [-23.6, 0.78, -18.1], [-34.6, 0.78, -11.1], [-30, 0.78, -11.1], [-23.6, 0.78, -11.1],
  [-35.1, 0.8, -1.6], [-30.9, 0.8, -2], [-36.4, 0, 6.6], [-24, 1.1, 6.1], [-27, 0, -6.6], [-8.3, 1.1, 2],
  [5.4, 1.3, -2], [-14.1, 1, -17.6], [12.5, 1.2, -13], [7.6, 3, -18.2], [14.6, 0, 6.6], [24.5, 1, -4.1],
  [23.8, 1.1, 4.7], [26.9, 0, -5], [36.6, 0, -8], [27, 0, -18.6], [31.2, 0, -10], [-8.3, 1.6, 19.8],
  [6.5, 1.4, 19.5], [2.7, 1.1, 12], [11, 0, 25], [-28.2, 1.2, 10.5], [-13.5, 0, 20.8], [26.3, 1.4, 19.8], [13.6, 0, 9.6],
];
export const vaultSpots: Spot[] = [[32.1, 0.9, -3.2], [35.1, 0.9, 4.6], [36, 0, 0.6], [31, 0, 6.6]];

/** Points the computer-played monster walks between. Every link is walked by a test. */
export const nav: Record<string, Spot> = {
  hN: [-4, 0, -4.4], hC: [-4, 0, -0.5], hX: [-12, 0, -1.6], hW: [-14.4, 0, 1], hS: [-5.8, 0, 6.2], hE: [9, 0, 1], hSE: [9, 0, 6.2], hEd: [14.4, 0, -1],
  sA: [-4, 0, -8.4], sB: [-12.5, 0, -8.5], sC: [-12, 0, -13], sD: [-14.4, 0, -13], sE: [-12, 0, -15], st0: [-9.6, 0, -18], st1: [-1, 3, -18],
  g1: [4.25, 3, -18], g2: [4.25, 0, -9.5], g3: [12, 0, -9.6], g4: [14.4, 0, -9],
  oE: [-17.6, 0, -13], oN: [-21, 0, -15], oB: [-22, 0, -17.6], oC: [-28, 0, -14.5], oW: [-35.5, 0, -14.5], oS: [-21, 0, -9.6], oS2: [-33, 0, -9.6], oM: [-32.6, 0, -14.5],
  cN: [-21, 0, -6.4], cC: [-21, 0, 1], cE: [-17.6, 0, 1], cS: [-21, 0, 6.4], cM: [-26.4, 0, 3], mE: [-29.6, 0, 3], mC: [-33, 0, 1.6], mN: [-33, 0, -6.4],
  vW: [17.6, 0, -9], vS: [21, 0, -7.6], vC: [21, 0, -13.1], vE: [36, 0, -13.1], kW: [17.6, 0, -1], kC: [21, 0, 1], kN: [21, 0, -4.4], kS: [21, 0, 6.4], kV: [26.6, 0, 1.2], vI: [30.5, 0, 1.2],
  bN: [-21, 0, 9.6], bE: [-13.6, 0, 15], bG: [-21, 0, 13.9], aN: [21, 0, 9.6], aW: [13.6, 0, 15], aG: [20, 0, 13.9],
  dN: [-5.8, 0, 9.8], dW: [-10.4, 0, 15], dC: [0, 0, 16.6], dNE: [9, 0, 9.8], dE: [10.4, 0, 15], dX: [0, 0, 24.6],
};
export const links: [string, string][] = ([
  "hN hC", "hC hX", "hX hW", "hC hS", "hC hE", "hE hSE", "hE hEd", "hN sA", "sA sB", "sB sC", "sC sD", "sC sE", "sE st0", "st0 st1", "st1 g1", "g1 g2", "g2 g3", "g3 g4",
  "sD oE", "oE oN", "oN oB", "oB oC", "oE oS", "oC oM", "oM oW", "oM oS2", "oS cN", "oS2 mN", "mN mC", "mC mE", "mE cM", "cM cC", "cN cC", "cC cE", "cE hW", "cC cS", "cS bN",
  "g4 vW", "vW vC", "vW vS", "vS vC", "vC vE", "vS kN", "kN kC", "kW kC", "kW hEd", "kC kS", "kC kV", "kV vI", "kS aN", "aN aG", "aG aW", "aW dE", "dE dC", "dE dNE", "dNE hSE",
  "bN bG", "bG bE", "bE dW", "dW dC", "dN dC", "dN hS", "dC dX",
]).map((l) => l.split(" ") as [string, string]);
export const monsterSpawn: Spot = [36, 0, -13.1];

/** Warm bulbs, and cold tubes where the machines are. Their light is worked out once at build time. */
export const lamps: { at: Spot; cold?: boolean; power?: number }[] = [
  { at: [-4, 3.5, 0.5] }, { at: [9.7, 3.5, 1.5] }, { at: [-12.5, 3.2, -13.5] }, { at: [-0.6, 5.4, -18] }, { at: [10.5, 2.4, -17.6] },
  { at: [-21, 3.6, -13.4] }, { at: [-33, 3.6, -14.6] }, { at: [-33, 3.6, 2], cold: true }, { at: [-21, 3.6, 2.4] },
  { at: [21, 3.6, -13], cold: true }, { at: [31, 3.6, -13], cold: true, power: 0.8 }, { at: [21.5, 3.6, 1.5] }, { at: [33.5, 3.6, 1.2], cold: true, power: 1.2 },
  { at: [-21, 3.6, 13] }, { at: [0, 3.6, 13] }, { at: [0, 3.6, 22.5], power: 0.8 }, { at: [20, 3.6, 13] }, { at: [0, 3, 28.6], cold: true, power: 0.7 }, { at: [-40.4, 2.8, -14.5], cold: true, power: 0.7 },
];

export const spawns: Spot[] = [
  [-2, 0, 6], [0.8, 0, 6], [-4, 0, 5], [3.4, 0, 6],
  [-2, 0, 4.4], [1.4, 0, 4.4], [5.4, 0, 4.4], [3.4, 0, 4.4],
];
