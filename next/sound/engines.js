// What each engine sounds like. The note is one full engine cycle (two turns of the crank) as a set of harmonics: number
// `cyl` is the cylinders firing, half of that is one bank against the other, and the rest is roughness.
// fall = how fast harmonics fade (low = bright and hard), bank = V-engine beat, rough = unevenness, body = [Hz, width, dB] where the car rings.
const v6 = { cyl: 6, fall: 1.15, bank: .26, rough: .09, body: [[170, 1.1, 3.5], [430, 1.6, 5], [1150, 1.4, 4]], bright: 4600, breath: 900, level: .62, pops: .22 };
export const ENGINES = {
  gt: { ...v6 }, kaze: { ...v6, fall: 1.05, bank: .2, body: [[205, 1.2, 4], [540, 1.6, 6], [1500, 1.2, 4]], bright: 5600, breath: 1300, pops: .16 },
  c5: { cyl: 8, firm: 1.8, fall: 1.3, bank: .5, rough: .14, body: [[92, 1.1, 5], [250, 1.4, 6], [680, 1.4, 3]], bright: 3600, breath: 520, level: .68, pops: .3 }, // cross-plane V8: the uneven banks make the burble
  charger: { cyl: 8, firm: 2.2, fall: 1.18, bank: .68, rough: .2, body: [[74, 1.1, 7], [205, 1.4, 7], [560, 1.5, 4]], bright: 3300, breath: 700, level: .63, pops: .4, turbo: true, belt: true }, // big V8 with a lumpy idle; the whistle on top is the supercharger, which runs off a belt and never sighs like a turbo
  mustang: { cyl: 8, firm: 1.6, fall: 1.12, bank: .6, rough: .15, body: [[104, 1.1, 5], [290, 1.4, 7], [820, 1.5, 5]], bright: 4300, breath: 620, level: .65, pops: .42 }, // V8 with more bark than the C5: higher, harder, and it pops
  jeep: { cyl: 8, firm: 2.2, fall: 1.24, bank: .55, rough: .16, body: [[66, 1.1, 8], [180, 1.4, 7], [500, 1.5, 4]], bright: 3100, breath: 800, level: .55, pops: .34, turbo: true, belt: true }, // the deepest V8, with a supercharger on its belt
  m4: { cyl: 6, fall: 1, bank: .12, rough: .06, body: [[140, 1.2, 5], [480, 1.8, 6], [1650, 1.3, 5]], bright: 5000, breath: 1500, level: .6, pops: .3, turbo: true }, // straight six: smooth, then raspy
  a80: { cyl: 6, fall: 1.1, bank: .1, rough: .07, body: [[120, 1.2, 6], [390, 1.7, 6], [1250, 1.3, 5]], bright: 4700, breath: 1700, level: .55, pops: .36, turbo: true }, // big straight six, deeper than the M4, with a lot of turbo
  suzume: { cyl: 4, firm: 2.4, fall: 1.05, bank: .3, rough: .13, body: [[160, 1.2, 5], [520, 1.7, 6], [1500, 1.3, 5]], bright: 4800, breath: 1500, level: .78, pops: .42, turbo: true }, // small turbo four: gruff, and it spits on the overrun
  tsubame: { cyl: 6, fall: .95, bank: .16, rough: .08, body: [[190, 1.2, 4], [680, 1.6, 7], [2000, 1.2, 5]], bright: 6800, breath: 1700, level: .58, pops: .24 }, // flat six behind your head
  svj: { cyl: 12, fall: .9, bank: .2, rough: .05, body: [[240, 1.2, 2], [820, 1.5, 6], [2300, 1.2, 5]], bright: 7600, breath: 1900, level: .56, pops: .34 },
};
// How each one idles. rpm = how fast it sounds at rest, lope = how much it comes and goes (a camshaft from the career adds to it), beat = how
// often, per turn of the engine cycle, tone = 1 is plain, less is a deep rumble, more is a bright rasp.
const IDLE = {
  gt: { rpm: 780, lope: .18, beat: .5, tone: 1 }, // an even V6 hum with a slight roll
  kaze: { rpm: 880, lope: .09, beat: 1, tone: 1.3 }, // the same engine, quicker and lighter
  c5: { rpm: 680, lope: .36, beat: .5, tone: .9 }, // slow V8 burble
  charger: { rpm: 620, lope: .5, beat: .5, tone: .8 }, // the slowest and lumpiest
  mustang: { rpm: 720, lope: .42, beat: .5, tone: 1.05 }, // lumpy and a bit angry
  jeep: { rpm: 640, lope: .28, beat: .5, tone: .72 }, // a low, heavy rumble
  m4: { rpm: 850, lope: .05, beat: 1, tone: 1.45 }, // steady, hard and raspy
  a80: { rpm: 740, lope: .16, beat: .25, tone: .8 }, // deep, with a long slow swell
  suzume: { rpm: 980, lope: .3, beat: 1, tone: 1.1 }, // a busy little putter
  tsubame: { rpm: 920, lope: .22, beat: 1.5, tone: 1.35 }, // flat six chatter
  svj: { rpm: 1060, lope: .04, beat: 1, tone: 1.7 }, // high and smooth, twelve cylinders
};
const TRIM = { gt: [6.1, -1.6, -3.8, -1.4], kaze: [1.4, 2.2, 2.9, -1.6], c5: [0.9, -8.4, -8.0, -2.4], m4: [-0.9, -2.8, 0.0, -2.8], svj: [0.7, 0.5, 2.0, 1.9], a80: [-0.8, -3.7, 3.5, -2.5], suzume: [0.7, -2.0, -2.5, -3.9], tsubame: [-2.0, 0.0, 0.4, 3.7], charger: [0.2, -7.7, -7.4, 0.0], mustang: [-2.2, -6.1, -5.5, 1.0], jeep: [0.0, -6.8, -5.5, 1.6] }; // see evened() in index.js
for (const id in IDLE) { ENGINES[id].idle = IDLE[id]; ENGINES[id].trim = TRIM[id] || [0, 0, 0, 0]; }
export function wave(ctx, E, dull) { // the browser keeps it band-limited at every pitch
  const n = E.cyl * 10, re = new Float32Array(n + 1), im = new Float32Array(n + 1); let seed = E.cyl * 7 + 3; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 1; k <= n; k++) { const o = k / E.cyl, level = Number.isInteger(o) ? 1 : k % (E.cyl / 2) === 0 ? E.bank : E.rough * (.4 + rnd()), a = level / Math.max(o, .5) ** (E.fall + dull), phase = rnd() * 6.283; re[k] = a * Math.cos(phase); im[k] = a * Math.sin(phase); }
  return ctx.createPeriodicWave(re, im);
}
