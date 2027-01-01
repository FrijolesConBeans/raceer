// What a map is. Plain data only: the same numbers can later place Parts in Roblox Studio (1 metre here is about 3.6 studs).
export type Spot = [x: number, y: number, z: number];
export type Area = [x0: number, x1: number, z0: number, z1: number];
/** A solid block. c is its centre, s its size. Everything you can bump into is one of these. */
export type Box = { c: Spot; s: Spot; roof?: boolean; mat?: string; unseen?: boolean }; // unseen: collides, but a prop draws it
export type Clearance = "green" | "blue" | "yellow" | "red" | "black";
/** A door people open and shut. `at` is the middle of its bottom edge; `along` is the axis the doorway runs along. */
export type DoorDef = { at: Spot; along: "x" | "z"; w: number; h: number; lock?: string }; // lock: a card colour; in Zombies a price, or "boards" for a doorway only monsters use
export type Room = { name: string; kind: string; area: Area; y: number; h: number }; // y: floor height, h: ceiling height above it
export type Lamp = { at: Spot; cold?: boolean; power?: number };
export type Prop = { kind: string; at: Spot; yaw: number }; // looks only; its solid parts are in boxes with unseen: true
export type Facing = { at: Spot; yaw: number }; // yaw: the way it faces, 0 is +z
/** Zombies: where things are bought, and the doorways monsters break in through. holes: numbers in doors; pens: the middle of the dark room behind each. */
export type Horde = { guns: (Facing & { kind: string; cost: number })[]; perks: (Facing & { kind: string })[]; boxes: Facing[]; ammo: Facing[]; power: Facing; forge: Facing; holes: number[]; pens: Spot[] };
export type MapDef = {
  id: string; name: string;
  boxes: Box[]; rooms: Room[]; props: Prop[]; lamps: Lamp[]; doors: DoorDef[];
  gates: { vault: Box; exits: Box[] };
  vaultArea: Area; exitAreas: Area[];
  generators: { exits: { at: Spot }; vault: { at: Spot } };
  horde?: Horde;
  hall?: { guns: Spot[]; map: Facing; start: Facing; level: Facing; mirror: Facing; table: Facing; shop: Facing; pad: Facing }; // the waiting hall only: gun counter and the three boards
  benches: Facing[]; // workbenches: where to stand and which way to look
  terminals: Facing[]; loot: Spot[]; vaultLoot: Spot[]; hides: Facing[]; // hides: lockers a human can climb into
  spawns: Spot[]; monsterSpawn: Spot;
  signs: { exits: Facing[]; vault: Facing };
};
export const inside = ([x0, x1, z0, z1]: Area, p: { x: number; z: number }) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1;
