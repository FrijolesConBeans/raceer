// Everything the server tells the browsers. Playing alone uses the same objects without a server.
import { schema, t, type SchemaType } from "@colyseus/schema";

// float64 where the browser replays its own movement from these numbers, so both sides land on the same spot.
export const Player = schema({
  name: t.string(),
  x: t.float64(), y: t.float64(), z: t.float64(),
  vx: t.float64(), vy: t.float64(), vz: t.float64(),
  yaw: t.float64(), pitch: t.float32(),
  stamina: t.float64(), rest: t.float64(), tired: t.boolean(),
  crouch: t.boolean(), sprint: t.boolean(), light: t.boolean(),
  lunge: t.float64(), lungeWait: t.float64(),
  seq: t.uint32(), // last input the server has used
  connected: t.boolean(),
  bot: t.boolean(),
  ready: t.boolean(),
  monster: t.boolean(),
  status: t.string(), // "up", "dead", "out" (escaped)
  hp: t.uint16(), maxHp: t.uint16(), shield: t.uint16(), maxShield: t.uint16(),
  gun: t.boolean(), mag: t.uint8(), reserve: t.uint8(),
  reloading: t.uint8(), // percent done, 0 when not reloading
  cooldown: t.uint8(), // tenths of a second until the next swing
  sneak: t.uint8(), sneakWait: t.uint8(), // whole seconds
  bag: t.string(), bagSlots: t.uint8(), bagValue: t.uint32(), // bag is item kinds joined by commas
  banked: t.uint32(), // value carried out this round
  using: t.string(), // "t3" at computer 3, "g:exits" or "g:vault" wrecking a generator, or ""
  progress: t.uint8(), // percent, for generators
}, "Player");
export type Player = SchemaType<typeof Player>;

export const Terminal = schema({
  spot: t.uint8(), state: t.string(), // "locked", "busy", "jammed", "done"
  user: t.string(), seed: t.uint32(), left: t.uint8(), // seconds left while busy or jammed
}, "Terminal");
export type Terminal = SchemaType<typeof Terminal>;

export const Item = schema({ kind: t.string(), x: t.float32(), y: t.float32(), z: t.float32() }, "Item"); // a VALUABLES key, "pistol" or "ammo"
export type Item = SchemaType<typeof Item>;

export const Match = schema({
  players: t.map(Player),
  phase: t.string(), // "lobby", "play", "results"
  vsBot: t.boolean(), // the computer plays the monster
  tick: t.uint32(),
  countdown: t.uint8(), // seconds until the round starts, 0 when not counting
  terminals: t.array(Terminal),
  done: t.uint8(),
  items: t.map(Item),
  exits: t.string(), // "shut", "open", "sealed"
  vault: t.string(), // "shut", "open", "closing", "sealed"
  vaultLeft: t.uint8(), // seconds until the vault seals
  lockLeft: t.uint16(), // seconds until trapped humans lose, 0 when not running
  roundLeft: t.uint16(),
  monsterDead: t.boolean(),
  resultsLeft: t.uint8(),
}, "Match");
export type Match = SchemaType<typeof Match>;

/** One-off things to hear or see. */
export type GameEvent =
  | { e: "shot"; id: string; to: [number, number, number]; hit: boolean }
  | { e: "dry" | "reload" | "swing" | "lunge" | "hurt" | "died" | "out" | "sneak"; id: string; hit?: boolean; by?: string }
  | { e: "take"; id: string; kind: string; at: [number, number, number] }
  | { e: "hack" | "fail" | "solved"; id: string; spot: number }
  | { e: "allDone" | "vaultCut" | "vaultSealed" | "exitsSealed" | "exitsBack" | "start" | "results" }
  | { e: "sabotage"; what: "exits" | "vault" };
