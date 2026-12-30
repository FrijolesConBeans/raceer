// Sound with a place in the world: left/right/behind, fading with distance, dulled by walls, echoing off concrete.
import type { Point, Solid, World } from "../../shared/world.ts";
import { SOUND } from "../../shared/tuning.ts";

type Sound = "bang" | "wood" | "crack" | "locked" | "sense" | "wrap" | "tock" | "magout" | "magin" | "rack" | "shell" | "latch" | "saved" | "ding" | `shot:${string}` | "drip" | "knock" | "relay" | "creak" | "splash" | "boot" | "claw" | "stalker" | "shot" | "dry" | "reload" | "take" | "beep" | "fail" | "solved" | "door" | "swing" | "hurt" | "growl" | "alarm" | "heart";
type Bank = Partial<Record<string, AudioBuffer | AudioBuffer[]>> & { boot: AudioBuffer[]; hall: AudioBuffer; air: AudioBuffer };
let ctx: AudioContext | null = null, bank: Bank, master: GainNode, echo: ConvolverNode, volume = 0.9, live = 0;

function render(c: BaseAudioContext, seconds: number, f: (t: number, i: number) => number) {
  const b = c.createBuffer(1, Math.ceil(seconds * c.sampleRate), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = f(i / c.sampleRate, i);
  return b;
}
/**
 * A footstep on concrete: thump, heel knock, then the scuff of the sole.
 * The knock and scuff sit between 400 and 3000 Hz because phone and laptop speakers can't play the thump.
 */
function step(c: BaseAudioContext, n: number, low: number, knock: number, weight: number, grit: number) {
  let lp = 0, band = 0, prev = 0; const f = knock * (1 + n * 0.07), at = 0.045 + n * 0.007;
  return render(c, 0.34, (t) => {
    const noise = Math.random() * 2 - 1;
    lp += (noise - lp) * 0.35; band = 0.86 * (band + lp - prev); prev = lp; // noise with the bottom taken off
    const tap = (Math.sin(6.283 * f * t) + 0.6 * Math.sin(6.283 * f * 1.71 * t)) * Math.exp(-t * 62) * 0.42;
    const scuff = t > at ? Math.exp(-(t - at) * 30) * grit : 0;
    return (Math.sin(6.283 * low * t * (1 - t * 0.9)) * Math.exp(-t * 24) * weight + tap + band * (Math.exp(-t * 70) * 1.5 + scuff)) * Math.min(1, t * 1200) * 0.8;
  });
}
export function makeBank(c: BaseAudioContext): Bank {
  let brown = 0;
  const S = (f: number, t: number) => Math.sin(6.2832 * f * t), N = () => Math.random() * 2 - 1, D = (t: number, r: number) => Math.exp(-t * r);
  const low = (k: number) => { let v = 0; return () => (v += (N() - v) * k); };
  const boom = low(0.22), grit = low(0.5), rasp = low(0.3), whoosh = low(0.12), slab = low(0.06);
  const tick = (t: number, at: number, f: number) => (t > at ? (S(f, t - at) * 0.5 + N() * 0.5) * D(t - at, 90) : 0);
  const hall = c.createBuffer(2, Math.ceil(c.sampleRate * SOUND.echoSeconds), c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = hall.getChannelData(ch); let s = 0; for (let i = 0; i < d.length; i++) { const k = i / d.length; s += (Math.random() * 2 - 1 - s) * (0.75 - k * 0.6); d[i] = s * (1 - k) ** 3.2; } }
  return {
    boot: [0, 1, 2, 3, 4].map((n) => step(c, n, 82, 430, 0.5, 0.75)),
    claw: [0, 1, 2, 3].map((n) => step(c, n, 50, 420, 0.8, 1.5)),
    // weight: low thump, crack: sharp edge, tail: how long it rolls on
    ...Object.fromEntries(Object.entries({ pistol: [0.7, 1, 16], heavy: [1, 1.1, 13], revolver: [1.35, 1.25, 9.5], smg: [0.6, 0.85, 20], pump: [1.7, 0.9, 7.5], double: [1.9, 1, 7], rifle: [1.05, 1.3, 11], hunting: [1.5, 1.6, 6] }).map(([k, [w, crack, tail]]) => {
      const body = low(0.2), roll = low(0.05), snap = low(0.75);
      return [`shot:${k}`, render(c, 1.1, (t) => Math.tanh((snap() * D(t, 75) * 1.7 * crack + body() * D(t, tail * 1.6) * 2.5 + roll() * D(t, tail * 0.55) * 2.6 * w + S(118 - 60 * Math.min(1, t * 9), t) * D(t, 19) * w * 0.8) * 1.15) * 0.85)];
    })),
    magout: render(c, 0.16, (t) => (tick(t, 0, 760) + grit() * D(t, 30) * 0.4) * 0.6), magin: render(c, 0.2, (t) => (tick(t, 0.01, 430) * 1.3 + tick(t, 0.05, 1050)) * 0.7), rack: render(c, 0.34, (t) => (tick(t, 0, 980) + rasp() * 1.2 * (t < 0.13 ? 1 : 0) + tick(t, 0.15, 640) * 1.4) * 0.65),
    shell: render(c, 0.18, (t) => (tick(t, 0, 620) * 0.8 + tick(t, 0.07, 1250) * 0.7) * 0.6), tock: render(c, 0.09, (t) => (S(1250, t) + S(2100, t) * 0.5) * D(t, 55) * 0.4), ding: render(c, 0.16, (t) => (S(1900, t) + S(2870, t) * 0.6) * D(t, 34) * 0.4),
    wood: render(c, 0.75, (t) => (S(310 + 90 * S(3.1, t) + t * 160, t) * 0.05 * (t < 0.5 ? 1 : 0) + rasp() * 0.4 * Math.sin(Math.min(1, t * 2) * 3.14) * (0.4 + 0.6 * Math.abs(S(13, t))) + tick(t, 0.5, 190) * 1.1) * 0.8), latch: render(c, 0.4, (t) => (tick(t, 0, 540) + tick(t, 0.16, 300) * 1.3 + slab() * D(t, 9)) * 0.7),
    crack: render(c, 0.8, (t) => Math.tanh((grit() * D(t, 9) * (0.5 + 0.5 * Math.random()) * 1.7 + boom() * D(t, 12) * 3 + S(95, t) * D(t, 16)) * 1.3) * 0.85), locked: render(c, 0.36, (t) => (tick(t, 0, 480) + tick(t, 0.09, 430) + tick(t, 0.2, 480)) * 0.6),
    bang: render(c, 2.2, (t) => Math.tanh((N() * D(t, 30) * 2 + boom() * D(t, 6) * 3) * 1.4) * 0.8 + S(3400, t) * 0.09 * D(t, 1.6)), sense: render(c, 0.3, (t) => (t % 0.15 < 0.07 ? S(1480, t) : 0) * 0.3), wrap: render(c, 1.6, (t) => rasp() * 0.8 * Math.max(0, S(2.1, t)) ** 2 * Math.min(1, (1.6 - t) * 5)), saved: render(c, 0.9, (t) => ((t < 0.2 ? S(440, t) : t < 0.4 ? S(554, t) : S(659, t)) * 0.26) * D(t, 2.4)),
    dry: render(c, 0.1, (t) => tick(t, 0, 1900) * 0.5), reload: render(c, 1.4, (t) => (tick(t, 0.08, 900) + tick(t, 0.2, 520) + tick(t, 0.86, 700) * 1.2 + tick(t, 1.18, 1300) + tick(t, 1.26, 800)) * 0.7),
    take: render(c, 0.22, (t) => (grit() * D(t, 22) + tick(t, 0.07, 1500) * 0.5) * 0.7), beep: render(c, 0.12, (t) => S(880, t) * D(t, 26) * 0.35),
    fail: render(c, 0.7, (t) => Math.sign(S(196, t)) * (t % 0.24 < 0.16 ? 0.28 : 0) * Math.min(1, (0.7 - t) * 9)), solved: render(c, 0.7, (t) => ((t < 0.16 ? S(587, t) : S(880, t)) * 0.3 + S(1760, t) * 0.05) * D(t, 4)),
    door: render(c, 2, (t) => (slab() * 3.4 * Math.min(1, t * 5) + rasp() * 0.35) * Math.min(1, (1.75 - t) * 6) * (t < 1.75 ? 1 : 0) + (t > 1.7 ? (S(62, t) + grit()) * D(t - 1.7, 14) : 0)),
    swing: render(c, 0.4, (t) => whoosh() * 3 * Math.sin(Math.min(1, t * 2.8) * 3.14)), hurt: render(c, 0.35, (t) => (S(120 - t * 120, t) * D(t, 15) + grit() * D(t, 30)) * 0.8),
    growl: render(c, 1.1, (t) => (rasp() * 1.6 * (0.55 + 0.45 * S(27, t)) + S(82 + 14 * S(5, t), t) * 0.4) * Math.sin(Math.min(1, t / 1.1) * 3.14)),
    alarm: render(c, 0.9, (t) => (S(t < 0.45 ? 660 : 495, t) + 0.3 * S(t < 0.45 ? 1320 : 990, t)) * 0.3 * Math.min(1, t * 30, (0.9 - t) * 30)), heart: render(c, 0.6, (t) => (S(68, t) + S(136, t) * 0.7 + S(204, t) * 0.4) * D(t, 17) * 0.8 + (t > 0.24 ? (S(60, t) + S(150, t) * 0.7) * D(t - 0.24, 19) * 0.55 : 0)),
    drip: render(c, 0.3, (t) => S(1150 + t * 2600, t) * D(t, 26) * 0.3 + S(620, t) * D(t, 60) * 0.12), knock: render(c, 0.9, (t) => (S(233, t) * D(t, 9) + S(541, t) * D(t, 14) * 0.6 + (t > 0.21 ? S(229, t - 0.21) * D(t - 0.21, 10) * 0.6 : 0)) * 0.3),
    relay: render(c, 0.2, (t) => (tick(t, 0, 2300) + tick(t, 0.06, 1700) * 0.6) * 0.3), creak: render(c, 1.3, (t) => Math.sign(S(74 + 22 * S(0.9, t), t)) * rasp() * 0.8 * Math.sin(Math.min(1, t / 1.3) * 3.14)), splash: render(c, 0.4, (t) => (grit() * D(t, 13) + S(300 + t * 900, t) * D(t, 20) * 0.3) * 0.7),
    // Beds that loop under each kind of room. Whole cycles only, so the loop has no click
    hum: render(c, 4, (t) => S(60, t) * 0.1 + S(120, t) * 0.13 + S(180, t) * 0.04 + S(240, t) * 0.035 * (1 + 0.5 * S(0.5, t))), fans: render(c, 4, (t) => (S(98, t) * 0.09 + S(196, t) * 0.05 + slab() * 0.9) * (0.85 + 0.15 * S(7, t))), engine: render(c, 4, (t) => (S(42, t) * 0.22 + S(84, t) * 0.16 + S(126, t) * 0.09 + boom() * 0.5) * (0.7 + 0.3 * S(10.5, t))), water: render(c, 4, (t) => (whoosh() * 0.9 + grit() * 0.05) * (0.8 + 0.2 * S(0.5, t))),
    hall,
    air: render(c, 6, (t) => { brown = brown * 0.996 + (Math.random() * 2 - 1) * 0.02; return brown * 1.6 * Math.min(1, t, 6 - t); }),
  };
}

/** The path from a sound to your ears. Takes any audio context, so the same path can be measured in a test. */
export function voice(w: World, c: BaseAudioContext, out: AudioNode, echoes: AudioNode | null, at: Point, ear: Point, range: number, gain: number, shut?: Solid[]) {
  // Several lines around the source: sound leaks past an edge, so muffling fades in instead of snapping
  const around = [[0, 0], [0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]];
  const walls = around.reduce((n, [x, z]) => n + Math.min(2, w.wallsBetween({ x: at.x + x, y: at.y, z: at.z + z }, ear, shut)), 0) / around.length;
  const dull = c.createBiquadFilter(); dull.type = "lowpass"; dull.frequency.value = SOUND.openHz * (SOUND.wallHz / SOUND.openHz) ** Math.min(1, walls) * 0.5 ** Math.max(0, walls - 1);
  const d = Math.hypot(at.x - ear.x, at.y - ear.y, at.z - ear.z);
  const loud = c.createGain(); loud.gain.value = gain * SOUND.wallGain ** walls * Math.max(0, 1 - d / range) ** 1.5;
  const pan = c.createPanner(); pan.panningModel = "HRTF"; pan.distanceModel = "linear"; pan.rolloffFactor = 0;
  pan.positionX.value = at.x; pan.positionY.value = at.y; pan.positionZ.value = at.z;
  dull.connect(loud); loud.connect(pan); pan.connect(out);
  if (echoes) { const wet = c.createGain(); wet.gain.value = SOUND.echo * (0.5 + Math.min(1, d / 14)); loud.connect(wet); wet.connect(echoes); }
  return { input: dull as AudioNode, walls, distance: d, stop() { dull.disconnect(); loud.disconnect(); pan.disconnect(); } };
}

/** Browsers only allow sound after a tap or key press, so this runs from the play buttons. */
export function start() {
  if (ctx) { if (ctx.state !== "running" && !document.hidden) ctx.resume().catch(() => {}); return; }
  // Tells an iPhone this is a game, not a notification, so the silent switch doesn't mute it
  try { const n = navigator as Navigator & { audioSession?: { type: string } }; if (n.audioSession) n.audioSession.type = "playback"; } catch {}
  try { ctx = new AudioContext(); } catch { return; }
  ctx.resume().catch(() => {});
  const c = ctx; bank = makeBank(c);
  master = c.createGain(); master.gain.value = volume;
  const limit = c.createDynamicsCompressor(); limit.threshold.value = -12; limit.ratio.value = 8; const boost = c.createGain(); boost.gain.value = 1.7;
  echo = c.createConvolver(); echo.buffer = bank.hall; echo.connect(master);
  master.connect(boost); boost.connect(limit); limit.connect(c.destination);
  const air = c.createBufferSource(), low = c.createBiquadFilter(), g = c.createGain();
  air.buffer = bank.air; air.loop = true; low.type = "lowpass"; low.frequency.value = 620; g.gain.value = SOUND.air;
  air.connect(low); low.connect(g); g.connect(master); air.start();
  fetch("./audio/stalker.mp3").then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then((b) => { bank.stalker = b; }).catch(() => {});
}
// Any real tap, click or key unlocks sound. A controller button doesn't count for browsers, and joining a room is too late.
for (const e of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) addEventListener(e, start, { capture: true, passive: true });
/** "off" until the first tap, "blocked" if the browser still refuses. */
export const status = () => (!ctx ? "off" : ctx.state === "running" ? "on" : "blocked");

export const pause = (on: boolean) => { if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {}); };
let sampled = 0;
/** Moving the slider plays a footstep, so you can hear what you're setting. */
export const setVolume = (v: number) => {
  volume = v; start(); if (!ctx) return;
  master.gain.setTargetAtTime(v, ctx.currentTime, 0.03);
  if (performance.now() - sampled > 220) { sampled = performance.now(); ownStep(0.6); }
};

const ear: Point = { x: 0, y: 0, z: 0 };
let doors: Solid[] | undefined, place: World | null = null;
export function listen(w: World, x: number, y: number, z: number, yaw: number, pitch: number, shut?: Solid[]) {
  place = w; doors = shut; ear.x = x; ear.y = y; ear.z = z;
  if (!ctx) return;
  const l = ctx.listener as AudioListener & { setPosition(x: number, y: number, z: number): void; setOrientation(...v: number[]): void };
  const f = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], u = [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)];
  if (l.positionX) {
    l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z;
    l.forwardX.value = f[0]; l.forwardY.value = f[1]; l.forwardZ.value = f[2]; l.upX.value = u[0]; l.upY.value = u[1]; l.upZ.value = u[2];
  } else { l.setPosition(x, y, z); l.setOrientation(...f, ...u); }
}

/** What each kind of room sounds like: a bed under everything, and now and then something small from a spot nearby. */
const ROOMS: [RegExp, string, number, Sound[]][] = [
  [/generator|plant|boiler|power/, "engine", 0.5, ["knock", "creak"]], [/tunnel|cistern|pump|laundry|washroom|decon/, "water", 0.55, ["drip", "drip", "splash"]], [/armoury|magazine|workshop|garage|kitchen|vault|cold|ambulance|assembly|lifts|morgue/, "fans", 0.5, ["creak", "knock"]],
  [/office|infirmary|ward|lab|guard|theatre|reception|pharmacy|records|radio|war|xray|specimen|autopsy|consult|nurse|waiting|clean/, "hum", 0.6, ["relay", "relay", "creak"]], [/./, "hum", 0.22, ["drip", "knock", "creak"]],
];
let bed = "", bedGain: GainNode | null = null, bedNode: AudioBufferSourceNode | null = null, detail = 9;
/** Call every frame with the kind of room the listener is in. */
export function room(kind: string, dt: number) {
  if (!ctx || ctx.state !== "running" || !place) return;
  const [, name, loud, bits] = ROOMS.find(([r]) => r.test(kind))!, key = `${name}${loud}`;
  if (key !== bed) {
    bed = key; const t = ctx.currentTime; if (bedGain) { bedGain.gain.setTargetAtTime(0, t, 0.6); bedNode!.stop(t + 4); }
    bedNode = ctx.createBufferSource(); bedNode.buffer = bank[name as Sound] as unknown as AudioBuffer; bedNode.loop = true; bedGain = ctx.createGain(); bedGain.gain.value = 0; bedGain.gain.setTargetAtTime(loud * 0.4, t, 0.9); bedNode.connect(bedGain); bedGain.connect(master); bedNode.start();
  }
  if ((detail -= dt) < 0) { detail = 7 + Math.random() * 16; const a = Math.random() * 6.28, d = 6 + Math.random() * 9; play(bits[Math.floor(Math.random() * bits.length)], { x: ear.x + Math.cos(a) * d, y: ear.y + 0.8, z: ear.z + Math.sin(a) * d }, 0.7, 22); }
}

const active = new Set<AudioBufferSourceNode>();
/** Cuts everything short, for leaving a round. */
export const hush = () => { for (const s of active) try { s.stop(); } catch {} };

/** Plays a sound at a place. Returns a stop function, or null if it was too far or too busy. */
export function play(kind: Sound, at: Point, gain: number, range: number) {
  if (!ctx || ctx.state !== "running" || live >= SOUND.maxVoices) return null;
  if (Math.hypot(at.x - ear.x, at.y - ear.y, at.z - ear.z) >= range) return null;
  const list = bank[kind], buffer = Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list;
  if (!buffer) return null;
  if (!place) return null;
  const v = voice(place, ctx, master, echo, at, ear, range, gain, doors), s = ctx.createBufferSource();
  s.buffer = buffer; s.playbackRate.value = kind === "stalker" ? 1 : 0.94 + Math.random() * 0.12;
  s.connect(v.input); live++; active.add(s); s.onended = () => { live--; active.delete(s); v.stop(); }; s.start();
  return () => { try { s.stop(); } catch {} };
}
export const ownStep = (gain: number) => own("boot", gain);
/** Sounds you make yourself: no direction, just under everything else. */
export function own(kind: Sound, gain: number) {
  if (!ctx || ctx.state !== "running") return;
  const s = ctx.createBufferSource(), g = ctx.createGain(), wet = ctx.createGain();
  const list = bank[kind]; if (!list) return;
  s.buffer = Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list; s.playbackRate.value = 0.94 + Math.random() * 0.12;
  g.gain.value = gain; wet.gain.value = SOUND.echo * 0.7; s.connect(g); g.connect(master); g.connect(wet); wet.connect(echo); s.start();
}
