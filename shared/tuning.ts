// Every balance number lives here. Speeds are metres per second, times are seconds.
export const TICK = 60;
export const DT = 1 / TICK;

export const NET = {
  port: 2567,
  maxPlayers: 8,
  patchMs: 50, // how often the server sends positions
  reconnectSeconds: 30,
  catchUpTicks: 15, // most movement a client can save up during a lag spike
  codeLength: 4,
};

export const HUMAN = {
  walk: 4.5,
  sprint: 7,
  crouchWalk: 2.2,
  sprintSeconds: 8,
  recoverSeconds: 10, // empty to full; not in the brief
  recoverDelay: 1, // rest before recovery starts; not in the brief
  tiredUntil: 1.6, // after running dry, stamina needed before the next sprint; not in the brief
  accel: 45,
  gravity: 18,
  radius: 0.3,
  standHeight: 1.8,
  crouchHeight: 1.0,
  standEye: 1.65,
  crouchEye: 0.85,
  stepHeight: 0.3,
  hp: 100,
  bagSlots: 10,
  friendlyFire: 0.5, // Gus: reduced, not off
  fly: 6, // look-around mode, solo only
  flyFast: 18,
};

/** How many of each a person can carry, and what they start with. */
export const CARRY = { gearSlots: 3, parts: 6, bandages: 5, medkits: 1, startBandages: 5, startMedkits: 1 };

/** Healing, going down and being saved. */
export const HEALTH = {
  bandage: 10, bandageTo: 75, bandageSeconds: 2, bandageSlow: 0.5,
  medkitSeconds: 6,
  badly: 40, // at or under this the heal button reaches for the medkit
  bleed: 45, crawl: 0.8, // metres a second while down
  saveSeconds: 6, saves: 2, bandagesToSave: 2, bandageSaved: 25, medkitSaved: 75,
};

/** Doors and hiding places. */
export const DOOR = { pick: 2, smash: 0.9, smashLocked: 2.5 };
/** A barricade soaks this much of the monster's swings; a jammer holds a door this many seconds. */
export const BARRIER = { strength: 120, jam: 20 };
export const HIDE = {
  seen: 3, // seconds: climb in this soon after it saw you and it knows where you are
  damage: 35,
  reach: 1.8,
};

/** Thrown and placed gear. */
export const THROW = {
  speed: 12, lift: 2.5, gravity: 14,
  fuse: 1.2, flashRange: 12, stun: 2.5, resist: 5,
  smoke: 12, smokeRadius: 4, closeSight: 1.2, // even in smoke it can make out someone this close
  sense: 6,
};

export const HUD = { sprintSegments: 20 };

export const MONSTER = {
  walk: 5,
  sprint: 8.2,
  sprintSeconds: 12,
  recoverSeconds: 14, // not in the brief
  recoverDelay: 1,
  tiredUntil: 2,
  accel: 40,
  sprintAccel: 15, // low on purpose: at full speed it swings wide, so a sharp turn saves you
  radius: 0.4,
  standHeight: 2.3,
  standEye: 2.05,
  hp: 100, hpPerHuman: 50, // per starting human after the first
  shield: 40, shieldPerHuman: 20,
  shieldDelay: 8,
  shieldPerSecond: 0.05, // share of the current maximum
  hit: 35,
  hitRange: 2.2,
  hitCone: 0.55, // cosine: how far off centre a swing still lands
  hitCooldown: 1.4,
  missCooldown: 1.8,
  lungeHit: 40,
  lungeSpeed: 13,
  lungeSeconds: 0.5,
  lungeRest: 0.7, // stuck landing
  lungeCooldown: 12,
  stalkerSeconds: 8, // how long Stalker silences it; the brief gives no length
  chargeAfter: 0.9, chargedHit: 55, // hold the swing this long, then let go
};

/** The powers to choose from, one of each group, and how long each takes to come back. */
export const POWERS = [
  { lunge: 12, charge: 30, ambush: 25 }, // the lunge button
  { echo: 30, mimic: 20, stalker: 35 }, // the sneak button
  { blackout: 45, roar: 40, static: 45 }, // the gear button
] as const;
export const POWER = {
  chargeSeconds: 3, chargeSpeed: 10, chargeSteer: 7, chargeDamage: 60, // damage: to a barricade
  vanish: 1, ambushRange: 9, ambushReach: 1.8, ambushDamage: 40,
  echoRange: 30, mimicNear: 8, mimicFar: 20,
  blackoutRange: 25, roarRange: 14, winded: 5, staticRange: 16, staticSeconds: 6,
};

export const SOUND = {
  farRange: 40, // distant activity
  stepRange: 25, // clear movement
  crouchRange: 7,
  openHz: 16000, // highest pitch heard with nothing in the way
  wallHz: 650, // and through one wall
  wallGain: 0.6,
  echo: 0.32,
  echoSeconds: 1.9,
  air: 0.5,
  maxVoices: 24,
  stride: 2.03, // metres between footsteps, matches the camera sway
  monsterStride: 1.7,
  testPace: 0.7, // the sound test walks a bit slower than the real monster
};

/** How guns behave. The numbers for each gun are in items.ts. */
export const GUN = {
  headshot: 1.25,
  aimSlow: 0.6, // walking speed while aiming
  reach: 0.9, // metres: how far from the eye a gun held in VR can be
  draw: 0.35, // seconds before a gun can fire after switching to it
  rewind: 20, // ticks: how far back a shot may look for what the shooter saw
};

export const ROUND = {
  countdown: 3,
  maxSeconds: 1500, // then the exits seal by themselves
  lockdown: 90, // Gus: trapped humans lose when this runs out. The length is Claude's pick
  vaultEvacuation: 10,
  breakExits: 12, breakVault: 8, // seconds of uninterrupted sabotage
  results: 25, botsOnly: 40, // seconds a round goes on once no real person is in it
  // Heist, by how many are playing, bots and a person as the monster too (Gus): any of the computers will do, 3 at first and 10 for eight players. extra: how many more there are than needed
  need: [3, 3, 4, 5, 7, 8, 9, 10], extra: 3, computers: 12,
  reach: 2.1, // how close you must be to use something
  grab: 2.9, // and to take something by hand in a headset
  hackSeconds: 45, // too slow counts as a mistake
  jam: 5,
  minHack: 2, // nobody honestly solves one faster
  firstComputer: 30, // metres: no required computer is nearer the start than this
};

export const VALUABLES: Record<string, { name: string; slots: number; value: number }> = {
  watch: { name: "Watch", slots: 1, value: 75 }, phone: { name: "Phone", slots: 1, value: 120 },
  chain: { name: "Gold chain", slots: 1, value: 250 }, ring: { name: "Diamond ring", slots: 1, value: 600 },
  laptop: { name: "Laptop", slots: 3, value: 850 }, bar: { name: "Gold bar", slots: 2, value: 1000 },
  papers: { name: "Documents", slots: 2, value: 1500 }, artifact: { name: "Rare artifact", slots: 4, value: 4500 },
  gem: { name: "Rare gem", slots: 1, value: 2500 }, intel: { name: "Military intelligence", slots: 2, value: 3000 },
  tech: { name: "Experimental technology", slots: 4, value: 4500 }, classified: { name: "Classified artifact", slots: 4, value: 7500 },
};
export const VAULT_LOOT = ["gem", "intel", "tech", "classified"];
/** Common things turn up more often. */
export const FLOOR_LOOT = Object.entries({ watch: 18, phone: 14, chain: 8, ring: 3, laptop: 2, bar: 1, papers: 1, artifact: 1 }).flatMap(([k, n]) => Array<string>(n).fill(k));

/** The computer monster. headStart: seconds it waits before it sets off. */
export const BOT = {
  see: 17, cone: 0.35, react: 0.5, forget: 3.5, aimSlop: 0.12,
  burst: 2.6, breather: 3.2, // it sprints in short bursts, so running and breaking line of sight works

  cell: 16, roam: 14, // how rough its idea of the busy part is, how far it wanders from it
  pathEvery: 0.4, // least seconds between working out a route
  blackoutEvery: 25, // on average, seconds it waits before using the dark once it could
  search: 0.5, searchNear: 6, // chance it opens a hiding place near where it lost someone
};
/** Computer-played looters, up to seven to fill a round. */
export const MATE = {
  names: ["Milo", "Dex", "Otis", "Jude", "Cole", "Vic", "Nash", "Ike"],
  sees: 18, hears: 20, // metres: the monster in the open, and a computer's chirp
  behind: 3.2, leash: 11, // how close it follows, and how far it strays from who it follows
  asks: 9, askGap: 60, quiet: 4, rest: [140, 110], // seconds: a question stands, between questions put to one person by any bot, between things said, before another puzzle (sharpest, and how much longer the clumsiest take)
};
/** agrees: chance it says yes when asked along. asks: seconds before it asks the same person again, 0 never. nerves: seconds it stays scared. saves, loots, shoots: metres. */
export const MATES = {
  helper: { talks: true, agrees: 1, asks: 300, saves: 30, loots: 6, shoots: 12, brave: false, nerves: 6, hides: 0.35 },
  follower: { talks: false, agrees: 1, asks: 200, saves: 20, loots: 5, shoots: 12, brave: false, nerves: 6, hides: 0.35 },
  loner: { talks: false, agrees: 0.25, asks: 0, saves: 3, loots: 9, shoots: 9, brave: false, nerves: 6, hides: 0.4 },
  fighter: { talks: false, agrees: 0.8, asks: 0, saves: 12, loots: 7, shoots: 17, brave: true, nerves: 4, hides: 0.1 },
  coward: { talks: false, agrees: 0.9, asks: 0, saves: 6, loots: 5, shoots: 0, brave: false, nerves: 10, hides: 0.85 },
} as const;
export type MateKind = keyof typeof MATES;
/** How each kind of hunter differs. One is picked at random every round. Numbers multiply BOT unless said otherwise. */
export const STYLES = {
  stalker: { forget: 1.3, burst: 1, search: 1, follow: 14, post: 0, guess: 0.4 }, // follow: seconds it trails someone who hasn't noticed before it strikes
  ambusher: { forget: 0.9, burst: 1, search: 0.8, follow: 0, post: 24, guess: 1 }, // post: seconds it waits in the dark by a computer or a way out
  chaser: { forget: 2.4, burst: 1.5, search: 0.7, follow: 0, post: 0, guess: 0.6 },
  prowler: { forget: 1.2, burst: 1, search: 1.7, follow: 0, post: 0, guess: 0.5 }, // goes through rooms and lockers
} as const;
export type Style = keyof typeof STYLES;
/** What the host's choice changes. hit: damage. wits: how often it notices a clue. district: seconds between rough ideas of where the busy part is. rest: seconds it leaves people alone after losing them, so a round has quiet parts. guess: how often it works out where you were heading. */
export const LEVELS = {
  easy: { name: "Easy", hit: 0.65, see: 0.7, react: 0.85, afterHit: 4.2, headStart: 60, burst: 0.8, breather: 1.35, wits: 0.12, rest: 75, district: 150, forget: 0.65, search: 0.7 },
  normal: { name: "Normal", hit: 0.9, see: 1, react: 0.5, afterHit: 3.8, headStart: 45, burst: 1, breather: 1, wits: 0.4, rest: 50, district: 100, forget: 0.9, search: 1 },
  hard: { name: "Hard", hit: 1.2, see: 1.25, react: 0.3, afterHit: 1.9, headStart: 30, burst: 1.35, breather: 0.75, wits: 0.8, rest: 24, district: 70, forget: 1.2, search: 1.3 },
} as const;
export type Level = keyof typeof LEVELS;


/** Hunted: restore power, hack and defend four computers one after the other, then leave on the elevator before the bomb. Every number for that mode is here. */
export const HUNTED = {
  mission: 1200, quiet: 5, finale: 120, arrive: 30, board: 20, early: 5, // seconds. early: how soon the elevator goes once everyone alive is on it
  sites: [{ seconds: 45, pawns: 7, rise: 0.12 }, { seconds: 60, pawns: 11, rise: 0.18 }, { seconds: 75, pawns: 15, rise: 0.25 }, { seconds: 90, pawns: 20, rise: 0.32 }], // pawns: for seven or more people. rise: how many of the dead get up once more
  roomy: { area: 200, side: 12 }, // Gus: computers in large rooms, so nobody is boxed in. Square metres, and the shorter wall
  solo: 0.4, // share of those pawns one person faces
  cap: [4, 9], roamers: [1, 2], // most pawns alive at once, and how many wander between computers: alone, and in a full group
  waves: [{ at: 0.07, share: 0.24, gap: 0.8 }, { at: 0.38, share: 0.32, gap: 0.6 }, { at: 0.69, share: 0.44, gap: 0.4 }], hush: 3, // three waves at each computer, each worse. at: how far along the upload; share: of that computer's pawns; gap: seconds between them; hush: seconds of dark and a far scream before each
  ring: 2, // this many can be on one person at once, the rest circle
  repair: 5, repaired: 60, // seconds of holding, and how whole the panel is after
  locks: 6, slip: 1.2, slipNoise: 30, // pulses to catch in a hack; a miss costs this many seconds and is heard this far
  relayNoise: 45, callNoise: 90, rounds: 60, // metres; and the pistol rounds everyone starts with
  finaleGap: [8, 2.6], // seconds between pawns during the escape: alone, and in a full group
  levels: { easy: { pawns: 0.7, hit: 0.6, panel: 0.6, release: 9, rush: 0.6 }, normal: { pawns: 1, hit: 1, panel: 1, release: 4, rush: 1 }, hard: { pawns: 1.4, hit: 1.35, panel: 1.4, release: 4, rush: 1.25 } }, // how many pawns come and how hard they bite, seconds before the Alpha comes out, and how thick the escape gets, by the host's difficulty
} as const;
/** What every pawn shares. */
export const PAWN = {
  wander: 1.7, radius: 0.3, cue: 1.7, near: 13, far: 36, clear: 11, // a vent rattles this many seconds first; how many steps from the computer it comes out, and metres from any person
  gone: 4, up: [1.8, 3.2], stand: 0.9, half: 0.5, // seconds a dead one lies there; for one that gets up: seconds down, seconds standing up, and the share of its health it has left
};
/** The kinds. cost: how much of a wave one uses up. hit, panel, bar: damage to people, computers and barricades. windup, every: seconds before a bite lands, and between bites. see, bold: how far it spots someone, and how close someone must be to pull it off a computer. door: seconds to get through one. most: alive at once, alone and in a full group. */
export const PAWNS = {
  runner: { cost: 1, hp: 26, speed: 5.1, height: 2, wide: 0.36, hit: 9, windup: 0.38, every: 1.5, reach: 1.45, panel: 7, see: 13, bold: 3.5, door: 1.1, bar: 12, most: [8, 8] }, // Gus: a little bigger than a person (1.8), smaller than the Alpha
  crawler: { cost: 0.8, hp: 16, speed: 6, height: 0.9, wide: 0.45, hit: 7, windup: 0.3, every: 1.2, reach: 1.35, panel: 5, see: 12, bold: 4, door: 1.6, bar: 8, most: [3, 5] }, // low and quick, out of the vents
  stalker: { cost: 1.6, hp: 34, speed: 6.4, height: 2, wide: 0.34, hit: 17, windup: 0.34, every: 1.8, reach: 1.6, panel: 0, see: 20, bold: 99, door: 0.8, bar: 14, most: [1, 2] }, // follows whoever is alone, without a sound
  screamer: { cost: 1.6, hp: 22, speed: 4.6, height: 1.8, wide: 0.36, hit: 5, windup: 0.4, every: 1.8, reach: 1.4, panel: 0, see: 15, bold: 99, door: 1.2, bar: 6, most: [1, 1] }, // keeps its distance and calls the others
  brute: { cost: 4, hp: 130, speed: 2.9, height: 2.3, wide: 0.55, hit: 24, windup: 0.75, every: 2.3, reach: 1.9, panel: 20, see: 11, bold: 4, door: 0.35, bar: 60, most: [1, 2] }, // slow, and no door holds it
  // Gus: huge, slow, very hard to kill, never stops coming. hp is for one person: see GIANT
  giant: { cost: 99, hp: 560, speed: 2.7, height: 2.9, wide: 0.75, hit: 30, windup: 1, every: 3, reach: 2.3, panel: 0, see: 16, bold: 99, door: 0.3, bar: 100, most: [1, 1] },
} as const;
export type PawnKind = keyof typeof PAWNS;
/** The giant: on or off, the host's choice. waves: with him about, this share of the small ones come. comes: seconds into the round, anywhere between. each: more health per extra person. lose: seconds out of sight before he gives up on you. prowl: seconds between closing in on somebody when he has lost everyone. stagger: this share of his health in shots makes him stop for `reel` seconds. gloat: seconds he stands over a hit he landed, the moment to run. slink: each quarter of his health lost sends him off to lick his wounds for this many seconds, so it goes shoot, run, shoot again. */
export const GIANT = { waves: 0.65, comes: [90, 300], each: 0.45, level: { easy: 0.7, normal: 1, hard: 1.3 }, lose: 5, prowl: [30, 55], near: 18, stagger: 0.07, reel: 1.8, slink: 35, gloat: 1.4, gone: 14 } as const;
/** How a stalker and a screamer behave. */
export const STALK = { creep: 3, keep: 7.5, patience: [7, 14], stared: 1.4 }; // metres a second, metres it hangs back, seconds before it strikes anyway, seconds of being looked at before it charges
export const SCREAM = { windup: 1, every: 14, shy: 7, calls: 45, brings: [1, 2], most: 3 }; // seconds, seconds, metres it keeps away, metres the others hear it from, how many more come, screams each
/** Which kinds come at each computer, by weight. Its first wave is plain ones; `first` lists the special ones, one sure to lead the second wave and all of them the third. The last row is the escape. */
export const WAVES: { mix: Partial<Record<PawnKind, number>>; first: PawnKind[] }[] = [
  { mix: { runner: 1 }, first: [] },
  { mix: { runner: 3, crawler: 3 }, first: ["crawler", "crawler"] },
  { mix: { runner: 3, crawler: 2, stalker: 1, screamer: 1 }, first: ["stalker", "screamer"] },
  { mix: { runner: 3, crawler: 2, stalker: 1, screamer: 1, brute: 1 }, first: ["brute", "screamer"] },
  { mix: { runner: 4, crawler: 3, stalker: 1, screamer: 1, brute: 1 }, first: [] },
];
/** Zombies: rounds that never stop, in a closed-off piece of the hospital. Every number for that mode is here. */
export const ZOMBIES = {
  start: 500, hit: 10, kill: 60, head: 100, plank: 10, planks: 30, // points: to begin with, for a hit, a kill, a kill to the head and a board put back, and how many boards a round pay
  first: 6, rest: 11, // seconds before the first round, and between rounds
  count: [5, 2.2, 0.12], each: 0.4, most: 110, level: { easy: 0.75, normal: 1, hard: 1.25 }, // how many come: a + b x round + c x round squared, and more per extra person
  alive: [4, 0.55, 1.3, 14], gap: [2.6, 0.15, 0.4], // most alive at once: to begin with, per round, per extra person, and never more than. seconds between them: at first, less each round, and never less than
  hp: [0.5, 0.17, 1.1], pace: [0.36, 0.06, 1.05], bite: [0.6, 0.04, 1.8], ring: 3, // health: to begin with, per round up to nine, then times this each round. speed and bite: to begin with, per round, and never more than
  regen: [5, 14], down: 1.8, revive: 3, wind: 5, // seconds unhurt before health comes back, and how much a second. seconds to pick someone up, and until second wind picks you up
  refill: 500, catch: 14, // what an ammo box asks to fill the gun in your hand. rounds until a big starting gun makes no difference any more: see MIGHT
  board: 0.7, plankHp: 17, // seconds per board, and how much of the window it mends
  gun2: 0.5, ammo: 0.5, box: 950, boxPick: 4, boxWait: 9, boxStay: [4, 9], forge: 5000, stronger: 2.3, perks: 4, // cost of rounds for a gun you have, as a share of its price. seconds the box takes and waits. how many goes before it moves. how much harder an upgraded gun hits. most perks at once
  drop: 0.035, drops: 4, dropStay: 25, boost: 30, clear: 400, boards: 200, // chance a kill leaves a power-up, most a round, seconds it lies there and lasts, points for the two that pay
  boss: 1500, quiet: 100, // points for everyone when a big one dies. seconds of only bots standing before the game is over
} as const;
/** Hunted with a person as the Alpha. near: metres round him in which the small ones hear an order. gap: seconds between orders. post: metres round the place they were sent to that they then watch.
 * roam: seconds between small ones turning up on their own, pack: how many of those at once (alone, full group). waves: waves are this much smaller, since he is about all the time. fury: how much more shield he gets for the escape. tough: times the health and shield he has in Heist, because in Hunted everyone has free guns. Dead is dead (Gus), but his map keeps working, and then more small ones turn up (mourn). hears: quietest noise that shows on his map. */
export const ALPHA = { near: 60, gap: 0.4, post: 7, roam: [9, 12], pack: [3, 6], waves: 0.65, fury: 1.6, hears: 14, tough: 3, mourn: 2 } as const;
/** 1v1. kills: what wins. back: seconds dead. calm: seconds without a death before something comes; more: then one more this often, up to most at once. harm: how hard people hit each other, next to what monsters take.
 * heal: seconds without being hurt, then health a second. sees: metres the computer opponent sees. skill, for easy, normal and hard: seconds to react, how far off it aims at first (radians), how fast it turns. */
export const DUEL = { kills: 10, back: 3, calm: 90, more: 22, most: 4, harm: 2.3, heal: [5, 12], sees: 30, skill: { easy: [0.8, 0.24, 3.2], normal: [0.5, 0.16, 5], hard: [0.26, 0.08, 8] } } as const;
/** Late rounds of Zombies: they stop queueing up. wild: from this round, fully by that one. every: ticks between working out one way round. from: where the ways round lead, turned from where the person looks, or runs. spot: metres from them, and ahead: the same when they are running, to cut them off. turn: seconds before one changes its mind, walkers and crawlers; long: seconds it gives a way round; round: chance it takes one.
 * close: metres at which it stops going round. ring: metres it circles at, some a little further out. lunge: metres from which it comes straight. wide: how far to the side it swings, radians, alone and in a crowd. crowd: metres, and apart: radians between two of them, within which they push each other round. slack: how much longer they wait between bites, since there is no backing away from all sides. off: chance it breaks away after a bite and lets another in. front: chance one climbs out ahead of someone running. lead: seconds ahead of someone moving it aims. rush: how much faster it runs while going round. */
export const SWARM = { wild: [3, 10], every: 8, from: [0, Math.PI, 1.4, -1.4, 0.7, -0.7], spot: [5, 10], ahead: [9, 18], turn: [[1.6, 4], [0.5, 1.1]], long: 9, round: 0.7, close: 5, ring: 3.2, lunge: 2.6, wide: [0.3, 1.1], crowd: 10, apart: 1.3, slack: 0.7, off: 0.6, front: 0.6, lead: 0.5, rush: 0.6 } as const;
/** Rounds ahead the monsters play in round 1 when someone brings this gun from the lobby (Gus: any gun, and tougher monsters for it). */
export const MIGHT: Record<string, number> = { compact: 2, smg: 2.5, double: 2.5, rifle: 3.5, drum: 3.5, lmg: 4.5 };
/** Perks, bought at the machines once the power is on. Everyone starts with one of their choice. */
export const PERKS: Record<string, { name: string; what: string; cost: number; tint: string }> = {
  blood: { name: "Iron blood", what: "Half as much health again", cost: 2500, tint: "#b8413a" }, hands: { name: "Quick hands", what: "Reload much faster", cost: 3000, tint: "#4f9a5c" }, feet: { name: "Fast feet", what: "Walk and run faster", cost: 2000, tint: "#d2a53c" },
  wind: { name: "Second wind", what: "Get yourself up once", cost: 1500, tint: "#4a86b8" }, trigger: { name: "Heavy trigger", what: "Every shot hits a third harder", cost: 2000, tint: "#c0763a" },
};
export const BOOSTS: Record<string, { name: string; tint: string }> = { ammo: { name: "Full ammo", tint: "#5fae6a" }, double: { name: "Double points", tint: "#e0b84a" }, one: { name: "One hit kills", tint: "#c8463c" }, clear: { name: "Clear out", tint: "#e08a3c" }, boards: { name: "All boarded up", tint: "#6d9ac0" } };
/** Bots in Hunted. patience: seconds they leave a job to the people before doing it themselves. guard: metres round the computer. shoots: metres. */
export const CREW = { guns: ["smg", "compact", "double"], patience: 9, polite: 30, // polite: the same when a person stands right there without doing it
  near: 9, guard: [2, 5], shoots: 14, strength: 0.75 }; // near: a person this close is doing it. strength: how much of a person one counts for when waves are sized
