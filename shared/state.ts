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
  follow: t.string(), asks: t.string(), // for bots: who it follows, and who it is asking to come along with
  monster: t.boolean(),
  status: t.string(), // "up", "down" (can be rescued), "dead", "out" (escaped)
  bleed: t.uint8(), // seconds left while down
  hidden: t.int8(), // which hiding place they are in, or -1
  hp: t.uint16(), maxHp: t.uint16(), shield: t.uint16(), maxShield: t.uint16(),
  primary: t.string(), secondary: t.string(), // WEAPONS keys, or ""
  hands: t.string(), // "primary", "secondary" or "" for bare hands
  mags: t.array("uint8"), // rounds loaded: [primary, secondary]
  ammo: t.array("uint16"), // spare rounds in AMMO_KINDS order
  parts1: t.string(), parts2: t.string(), // parts on the primary and secondary: "optic,grip,barrel,muzzle" keys such as "dot,vertical,,", or ""
  spare: t.string(), // loose parts carried, joined by commas
  aiming: t.boolean(),
  reloading: t.uint8(), // percent done, 0 when not reloading
  vest: t.uint8(), vestMax: t.uint8(), // armour points left
  bandages: t.uint8(), medkits: t.uint8(),
  gear: t.string(), // up to three "kind:count" joined by commas, such as "flash:2,lockpick:1"
  chosen: t.string(), // which gear the throw button uses
  cards: t.string(), // colours held, joined by commas
  stunned: t.uint8(), // tenths of a second, for the monster
  cooldown: t.uint8(), // tenths of a second until the next swing
  kit: t.string(), // the monster powers picked: "movement,hunting,disruption"
  powers: t.array("uint8"), // seconds until each of those three is ready again
  vanished: t.boolean(), // the monster is up in the ceiling: don't draw it
  winded: t.uint8(), // tenths of a second a roar still stops stamina coming back
  zapped: t.uint8(), // tenths of a second static still keeps the flashlight out
  sneak: t.uint8(), sneakWait: t.uint8(), // whole seconds
  bag: t.string(), bagSlots: t.uint8(), bagValue: t.uint32(), // bag is item kinds joined by commas
  banked: t.uint32(), // value carried out this round
  using: t.string(), // "t3" at computer 3, "g:exits" or "g:vault" wrecking a generator, "h:bandage", "h:medkit", "r:<player id>" rescuing, "d5" working on door 5, or ""
  progress: t.uint8(), // percent, for everything above except computers
}, "Player");
export type Player = SchemaType<typeof Player>;

export const Terminal = schema({
  spot: t.uint8(), state: t.string(), // "locked", "busy", "jammed", "done"
  user: t.string(), seed: t.uint32(), left: t.uint8(), // seconds left while busy or jammed
  kind: t.string(), step: t.uint8(), // Hunted only. kind: "power" (a breaker) or "hack". step: pulses caught so far. More states: "off" (not its turn), "upload", "broken"
}, "Terminal");
export type Terminal = SchemaType<typeof Terminal>;

// kind: see ItemKind in items.ts. n: loaded rounds for a gun, rounds for ammo, armour left for a vest, otherwise a count
export const Item = schema({ kind: t.string(), x: t.float32(), y: t.float32(), z: t.float32(), n: t.uint16(), parts: t.string() }, "Item"); // parts: what is fitted to a dropped gun
export type Item = SchemaType<typeof Item>;

/** Something thrown or placed: smoke cloud, flashbang in flight, motion sensor. */
export const Device = schema({ kind: t.string(), owner: t.string(), x: t.float32(), y: t.float32(), z: t.float32(), on: t.boolean() }, "Device");
export type Device = SchemaType<typeof Device>;

// Same order as the map's doors. lock: card colour needed, "" once unlocked. broken: smashed open for good
// bar: what is left of a barricade. jam: seconds a jammer still holds it
export const Door = schema({ open: t.boolean(), lock: t.string(), broken: t.boolean(), bar: t.uint8(), jam: t.uint8() }, "Door");
export type Door = SchemaType<typeof Door>;

/** One of the small monsters in Hunted. hp 0: dead, and gone in a moment. */
export const Pawn = schema({ x: t.float32(), y: t.float32(), z: t.float32(), yaw: t.float32(), hp: t.uint8(), kind: t.string() }, "Pawn"); // kind: see PAWNS in tuning.ts
export type Pawn = SchemaType<typeof Pawn>;

export const Match = schema({
  mode: t.string(), // "heist", "hunted", "zombies" or "duel"
  map: t.string(),
  level: t.string(), // "easy", "normal" or "hard", for the computer monster
  host: t.string(), // who starts the round and picks the map
  players: t.map(Player), // a player record is full at 63 fields, so anything new about people goes in a list of its own, like the next one
  looks: t.map("string"), // what each person picked to wear, by id: see look.ts
  doors: t.array(Door),
  phase: t.string(), // "lobby", "play", "results"
  giant: t.boolean(), // Hunted: the giant is about in this round
  vsBot: t.boolean(), // the computer plays the monster
  hostHunts: t.boolean(), // the host plays the monster
  bots: t.uint8(), // how many computer-played looters the host wants
  tick: t.uint32(),
  countdown: t.uint8(), // seconds until the round starts, 0 when not counting
  terminals: t.array(Terminal),
  done: t.uint8(), need: t.uint8(), // computers on, and how many it takes in Heist. There are a few more than that
  items: t.map(Item),
  devices: t.map(Device),
  exits: t.string(), // "shut", "open", "sealed"
  vault: t.string(), // "shut", "open", "closing", "sealed"
  vaultLeft: t.uint8(), // seconds until the vault seals
  lockLeft: t.uint16(), // seconds until trapped humans lose, 0 when not running
  roundLeft: t.uint16(),
  monsterDead: t.boolean(),
  resultsLeft: t.uint8(),
  // Hunted. stage: "power", "hack", "upload", "repair", "quiet", "escape". done counts the computers finished, 0 to 4
  stage: t.string(), upload: t.uint8(), panel: t.uint8(), // percent sent, and how whole the computer is
  wave: t.uint8(), hush: t.boolean(), // which of the three waves at this computer, and the dark moment before one
  clock: t.uint16(), // seconds left: for the mission, then until the bomb
  lift: t.string(), liftLeft: t.uint8(), exit: t.uint8(), // "", "called", "here", "gone"; seconds until it comes or goes; which way out it is
  pawns: t.map(Pawn),
  // Zombies. stage: "fight" or "break". The lists are by player id
  round: t.uint8(), power: t.boolean(), togo: t.uint8(), // togo: how many of this round are left
  points: t.map("uint32"), kills: t.map("uint16"), perks: t.map("string"), forged: t.map("string"), // perks, and guns made stronger at the bench, joined by commas
  box: t.string(), // "where|who|gun": where the mystery box is, who paid, and what came out ("" while it is still picking)
  forms: t.map("string"), // who is which monster for a while, by id (the admin panel)
  free: t.map("uint8"), // who may fly through walls right now, by id (the admin panel)
  boost: t.string(), // what is running, "double:12,one:8" with seconds left
}, "Match");
export type Match = SchemaType<typeof Match>;

/** One-off things to hear or see. */
export type GameEvent =
  | { e: "shot"; id: string; weapon: string; to: [number, number, number][]; hit: boolean } // one end point per pellet
  | { e: "bang"; kind: string; at: [number, number, number] } // a flashbang or smoke going off
  | { e: "door"; door: number; open: boolean; how: "hand" | "break" | "card" | "pick" | "locked" | "barricade" | "jam" }
  | { e: "sense"; at: [number, number, number] } // a motion sensor noticed something
  | { e: "echo"; id: string; at: [number, number, number][] } // for the monster alone: who was moving
  | { e: "noise"; kind: "steps" | "reload" | "door"; at: [number, number, number] } // a false sound made by the monster
  | { e: "power"; id: string; kind: "charge" | "ambush" | "blackout" | "roar" | "static"; at?: [number, number, number] }
  | { e: "healed" | "down" | "saved" | "hide" | "unhide"; id: string }
  | { e: "dry" | "reload" | "swing" | "lunge" | "hurt" | "died" | "out" | "sneak"; id: string; hit?: boolean; by?: string }
  | { e: "take"; id: string; kind: string; at: [number, number, number] }
  | { e: "hack" | "fail" | "solved"; id: string; spot: number }
  | { e: "allDone" | "vaultCut" | "vaultSealed" | "exitsSealed" | "exitsBack" | "start" | "results" }
  | { e: "say"; id: string; text: string } // a helpful bot, for the humans only
  | { e: "answer"; id: string; to: string; yes: boolean; off: boolean } // a bot answering someone who asked it along, or sent it off
  | { e: "sabotage"; what: "exits" | "vault" }
  // Hunted
  | { e: "vent"; at: [number, number, number] } // something is about to come out here
  | { e: "bite" | "squeal" | "splat" | "scream" | "rise"; pawn: string } // a pawn goes for something, is hit, dies, calls the others, gets up again
  | { e: "wave"; n: number; at: [number, number, number] } // the next wave howls from where it will come
  | { e: "round"; n: number; kind: string } // Zombies: a round starts, "" or the one kind that comes. n 0: it is over
  | { e: "buy"; id: string; what: string; ok: boolean } | { e: "boost"; id: string; what: string } | { e: "plank"; door: number }
  | { e: "slip"; id: string; spot: number } // missed a pulse
  | { e: "hunted"; what: "power" | "upload" | "broken" | "repaired" | "sent" | "last" | "alarm" | "alpha" | "called" | "here" | "gone" | "boom" | "giant" | "giantHurt" | "giantDead" | "soon" | "loose" }
  | { e: "spook"; id: string; what: string } // for one person alone: a scare from the admin panel
  | { e: "ping"; id: string; at: [number, number, number] } // for the Alpha alone: a loud noise, only roughly where
  | { e: "order"; id: string; n: number } // for the Alpha alone: how many heard his order
  | { e: "kill"; id: string; by: string }; // 1v1: who died, and who did it ("": a monster)
