// From hands on a wheel to what the car is told, for the headset. No three.js here, so tools/vr-lab.mjs can drive with it.
// Real: calmer when slow, quicker at speed, with traction and stability control on. Measured with tools/vr-lab.mjs: 44 spins in ten minutes of Houston before, none now. A wheel as slow as
// in a real road car was tried and is worse: hands in the air are too slow for it on dirt.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const LOCK = { quick: () => 2.6, real: kmh => 2.9 - .5 * clamp((kmh - 15) / 75, 0, 1) }; // wheel turn for full steering (rad, each way)
export const END = { quick: 2.6, real: 2.9 }; // where the wheel stops turning
export const HELP = { tcs: true, stability: true, abs: true };
export const mode = S => S.vrDrive === 'game' ? 'quick' : 'real';
// Hands shake a little and the headset sees them shake: a dead spot of about one degree, and a filter of a twentieth of a second.
export function steer(turn, kmh, kind, was = 0, dt = 1 / 60) {
  const full = LOCK[kind](kmh); if (kind === 'quick') return clamp(turn / full, -1, 1);
  const t = Math.sign(turn) * Math.max(0, Math.abs(turn) - .02), to = clamp(t / full, -1, 1); return was + (to - was) * (1 - Math.exp(-dt / .045));
}
export const gas = (v, kind) => kind === 'quick' ? v : clamp((v - .03) / .94, 0, 1) ** 1.6; // a trigger is short and light: the first half of it is for careful driving
