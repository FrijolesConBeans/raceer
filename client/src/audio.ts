// Sound with a place in the world: left/right/behind, fading with distance, dulled by walls, echoing off concrete.
import { wallsBetween, type Point } from "../../shared/sim.ts";
import { SOUND } from "../../shared/tuning.ts";

type Bank = { boot: AudioBuffer[]; claw: AudioBuffer[]; hall: AudioBuffer; air: AudioBuffer; stalker?: AudioBuffer };
let ctx: AudioContext | null = null, bank: Bank, master: GainNode, echo: ConvolverNode, volume = 0.9, live = 0;

function render(c: BaseAudioContext, seconds: number, f: (t: number, i: number) => number) {
  const b = c.createBuffer(1, Math.ceil(seconds * c.sampleRate), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = f(i / c.sampleRate, i);
  return b;
}
/** A footstep: a low thump, then the scuff of the sole. Each variant is slightly different. */
function step(c: BaseAudioContext, n: number, low: number, weight: number, grit: number) {
  let lp = 0, hp = 0;
  return render(c, 0.32, (t) => {
    const noise = Math.random() * 2 - 1;
    lp += (noise - lp) * (0.16 + n * 0.015); hp = noise - lp;
    const scuffAt = 0.035 + n * 0.006, scuff = t > scuffAt ? Math.exp(-(t - scuffAt) * 34) : 0;
    return (Math.sin(2 * Math.PI * (low + n * 3) * t * (1 - t * 0.9)) * Math.exp(-t * 26) * weight + lp * Math.exp(-t * 48) * 1.3 + hp * scuff * grit) * Math.min(1, t * 900) * 0.8;
  });
}
export function makeBank(c: BaseAudioContext): Bank {
  let brown = 0;
  const hall = c.createBuffer(2, Math.ceil(c.sampleRate * SOUND.echoSeconds), c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = hall.getChannelData(ch); let s = 0; for (let i = 0; i < d.length; i++) { const k = i / d.length; s += (Math.random() * 2 - 1 - s) * (0.75 - k * 0.6); d[i] = s * (1 - k) ** 3.2; } }
  return {
    boot: [0, 1, 2, 3, 4].map((n) => step(c, n, 78, 0.55, 0.22)),
    claw: [0, 1, 2, 3].map((n) => step(c, n, 46, 1.1, 0.5)),
    hall,
    air: render(c, 6, (t) => { brown = brown * 0.996 + (Math.random() * 2 - 1) * 0.02; return brown * 1.6 * Math.min(1, t, 6 - t); }),
  };
}

/** The path from a sound to your ears. Takes any audio context, so the same path can be measured in a test. */
export function voice(c: BaseAudioContext, out: AudioNode, echoes: AudioNode | null, at: Point, ear: Point, range: number, gain: number) {
  // Several lines around the source: sound leaks past an edge, so muffling fades in instead of snapping
  const around = [[0, 0], [0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]];
  const walls = around.reduce((n, [x, z]) => n + Math.min(2, wallsBetween({ x: at.x + x, y: at.y, z: at.z + z }, ear)), 0) / around.length;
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
  if (ctx) { ctx.resume().catch(() => {}); return; }
  try { ctx = new AudioContext(); } catch { return; }
  const c = ctx; bank = makeBank(c);
  master = c.createGain(); master.gain.value = volume;
  const limit = c.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 8;
  echo = c.createConvolver(); echo.buffer = bank.hall; echo.connect(master);
  master.connect(limit); limit.connect(c.destination);
  const air = c.createBufferSource(), low = c.createBiquadFilter(), g = c.createGain();
  air.buffer = bank.air; air.loop = true; low.type = "lowpass"; low.frequency.value = 260; g.gain.value = SOUND.air;
  air.connect(low); low.connect(g); g.connect(master); air.start();
  fetch("./audio/stalker.mp3").then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then((b) => { bank.stalker = b; }).catch(() => {});
}
export const pause = (on: boolean) => { if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {}); };
export const setVolume = (v: number) => { volume = v; if (ctx) master.gain.setTargetAtTime(v, ctx.currentTime, 0.03); };

const ear: Point = { x: 0, y: 0, z: 0 };
export function listen(x: number, y: number, z: number, yaw: number, pitch: number) {
  ear.x = x; ear.y = y; ear.z = z;
  if (!ctx) return;
  const l = ctx.listener as AudioListener & { setPosition(x: number, y: number, z: number): void; setOrientation(...v: number[]): void };
  const f = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], u = [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)];
  if (l.positionX) {
    l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z;
    l.forwardX.value = f[0]; l.forwardY.value = f[1]; l.forwardZ.value = f[2]; l.upX.value = u[0]; l.upY.value = u[1]; l.upZ.value = u[2];
  } else { l.setPosition(x, y, z); l.setOrientation(...f, ...u); }
}

/** Plays a sound at a place. Returns a stop function, or null if it was too far or too busy. */
export function play(kind: "boot" | "claw" | "stalker", at: Point, gain: number, range: number) {
  if (!ctx || ctx.state !== "running" || live >= SOUND.maxVoices) return null;
  if (Math.hypot(at.x - ear.x, at.y - ear.y, at.z - ear.z) >= range) return null;
  const list = bank[kind], buffer = Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list;
  if (!buffer) return null;
  const v = voice(ctx, master, echo, at, ear, range, gain), s = ctx.createBufferSource();
  s.buffer = buffer; s.playbackRate.value = kind === "stalker" ? 1 : 0.94 + Math.random() * 0.12;
  s.connect(v.input); live++; s.onended = () => { live--; v.stop(); }; s.start();
  return () => { try { s.stop(); } catch {} };
}
/** Your own boots: no direction, just under everything else. */
export function ownStep(gain: number) {
  if (!ctx || ctx.state !== "running") return;
  const s = ctx.createBufferSource(), g = ctx.createGain(), wet = ctx.createGain();
  s.buffer = bank.boot[Math.floor(Math.random() * bank.boot.length)]; s.playbackRate.value = 0.94 + Math.random() * 0.12;
  g.gain.value = gain; wet.gain.value = SOUND.echo * 0.7; s.connect(g); g.connect(master); g.connect(wet); wet.connect(echo); s.start();
}
