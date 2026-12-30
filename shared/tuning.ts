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
  fly: 6, // look-around mode, solo only
  flyFast: 18,
};

export const HUD = { sprintSegments: 20 };

export const MONSTER = {
  walk: 5,
  stalkerCooldown: 35,
  stalkerSeconds: 8, // how long Stalker silences it; the brief gives no length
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
