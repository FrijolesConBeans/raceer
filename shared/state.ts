import { schema, t, type SchemaType } from "@colyseus/schema";

// float64 where the browser replays its own movement from these numbers, so both sides land on the same spot.
export const Player = schema({
  name: t.string(),
  x: t.float64(), y: t.float64(), z: t.float64(),
  vx: t.float64(), vy: t.float64(), vz: t.float64(),
  yaw: t.float64(), pitch: t.float32(),
  stamina: t.float64(), rest: t.float64(), tired: t.boolean(),
  crouch: t.boolean(), sprint: t.boolean(), light: t.boolean(),
  seq: t.uint32(), // last input the server has used
  connected: t.boolean(),
}, "Player");
export type Player = SchemaType<typeof Player>;

export const Match = schema({ players: t.map(Player) }, "Match");
export type Match = SchemaType<typeof Match>;
