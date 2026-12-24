// node next/tools/switch-lab.mjs [feel ...]   Going from a slide to one side straight into a slide to the other: how long, how hard it snaps, how far it swings past.
import { FEELS } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { run, entry } from './drift-lab.mjs';
const r = (x, n = 0) => +x.toFixed(n), mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// One switch. kmh, how far the stick was in (a), how far it goes the other way (b), gas. Returns numbers for the switch.
export function flick(id, feel, { kmh = 85, a = .5, b = -.6, gas = .75, lift = 0, hold = 1.6 } = {}) {
  const n0 = Math.round((entry[0][0] + hold) * 60), l = run(id, kmh, [...entry, [hold, { steer: a, throttle: gas }], ...(lift ? [[lift, { steer: b, throttle: 0 }]] : []), [3.2 - lift, { steer: b, throttle: gas }]], feel), s = l.slice(n0 - 1);
  const acc = s.slice(1).map((x, i) => (x.yaw - s[i].yaw) * 60), smooth = acc.map((_, i) => mean(acc.slice(Math.max(0, i - 2), i + 3))), jerk = smooth.slice(1).map((x, i) => (x - smooth[i]) * 60);
  const end = mean(s.slice(-40).map(x => x.b)), cross = s.findIndex(x => x.b < 0), there = s.findIndex(x => x.b < end * .85), low = Math.min(...s.map(x => x.b)), after = s.slice(there), wheel = s.slice(1).map((x, i) => Math.abs(x.st - s[i].st) * 60);
  let turns = 0, was = 0; for (const x of after) { const d = Math.sign(x.yaw - (after[after.indexOf(x) - 1]?.yaw ?? x.yaw)); if (d && d !== was) { turns++; was = d; } }
  return { from: r(s[0].b), to: r(end), cross: r(cross / 60, 2), there: r(there / 60, 2), yaw: r(Math.max(...s.map(x => Math.abs(x.yaw)))), acc: r(Math.max(...smooth.map(Math.abs))), jerk: r(Math.max(...jerk.slice(2).map(Math.abs)) / 1000, 1), past: r(end - low), wheel: r(Math.max(...wheel)), lost: r(s[0].v - Math.min(...s.map(x => x.v))), spun: s.some(x => Math.abs(x.b) > 100), log: s };
}
export const KINDS = { gentle: { a: .4, b: -.4, gas: .6 }, usual: {}, full: { a: .8, b: -1, gas: .9 }, lift: { a: .5, b: -.7, lift: .25 }, fast: { kmh: 120, a: .5, b: -.6 } };
if (process.argv[1]?.endsWith('switch-lab.mjs')) for (const f of process.argv.slice(2).length ? process.argv.slice(2) : ['drift']) for (const id of (process.env.CARS || 'gt,m4,suzume,kaze').split(',')) for (const [k, o] of Object.entries(KINDS)) { const { log, ...x } = flick(id, f, o); console.log(f.padEnd(7), id.padEnd(7), k.padEnd(7), Object.entries(x).map(([k, v]) => `${k} ${String(v).padStart(5)}`).join(' ')); if (process.env.LOG === id + k) for (let i = 0; i < 90; i += 3) console.log('   ', r(i / 60, 2), 'angle', r(log[i].b, 1), 'yaw', r(log[i].yaw), 'wheel', r(log[i].st, 1), 'kmh', r(log[i].v)); }
