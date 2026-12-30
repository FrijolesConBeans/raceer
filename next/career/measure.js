// What a build does, measured by driving it: short runs on an empty lot with the game's own physics step (drive/index.js). The shop shows these, the tests check them.
// Same start and same inputs every time, so two builds can be compared. Nothing here runs while you drive.
import { createCar, step } from '../drive/index.js';
const DT = 1 / 60, MPH = .44704, G = 9.81, DEG = 180 / Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), HELP = { tcs: true, stability: false, abs: true }, NONE = { tcs: false, stability: false, abs: true };
const lot = (surface = 'tarmac', height = () => 0) => ({ surfaceAt: () => surface, heightAt: height, normalAt: (x, z) => { const e = .05, a = -(height(x + e, z) - height(x - e, z)) / (2 * e), b = -(height(x, z + e) - height(x, z - e)) / (2 * e), l = Math.hypot(a, 1, b); return { x: a / l, y: 1 / l, z: b / l }; }, nearest: () => ({ i: 0 }), centerline: [{ x: 0, y: 0, z: 0, dirX: 0, dirZ: 1 }] });
const FLAT = lot(), WAVES = lot('tarmac', (x, z) => .028 * Math.sin(z * 2.1) + .018 * Math.sin(z * 3.7 + x)), GRASS = lot('verge');
export const speed = c => Math.hypot(c.vel.x, c.vel.z), rollOf = c => 2 * (c.quat.x * c.quat.y + c.quat.w * c.quat.z) * DEG;
const slideOf = c => { const h = Math.atan2(2 * (c.quat.w * c.quat.y + c.quat.x * c.quat.z), 1 - 2 * (c.quat.x ** 2 + c.quat.y ** 2)), a = Math.atan2(c.vel.x, c.vel.z) - h; return Math.atan2(Math.sin(a), Math.cos(a)) * DEG; };
export function start(spec, mph = 0, place = FLAT, gear) {
  const c = createCar(spec, { pos: { x: 0, y: .63, z: 0 }, heading: 0 }), v = mph * MPH; for (let i = 0; i < 60; i++) step(c, {}, place, DT);
  c.vel.z = v; c.speedKmh = v * 3.6; for (const w of c.wheels) w.omega = v / spec.wheelRadius; while (v && c._g < spec.gears.length && v / spec.wheelRadius * spec.gears[c._g - 1] * spec.final * 30 / Math.PI > spec.redline * .8) c._g++; if (gear) c._g = gear; return c;
}
const go = (c, inp, place = FLAT) => step(c, { gamepad: true, assists: NONE, ...inp }, place, DT), hold = (c, v, most = 1) => clamp(.2 + (v - speed(c)) * .3, 0, most);
const until = (c, mph, inp, place) => { let t = 0; while (speed(c) < mph * MPH && t < 40) { const was = speed(c); go(c, inp, place); t += DT; if (speed(c) >= mph * MPH) t -= DT * (1 - (mph * MPH - was) / (speed(c) - was)); } return t; };

export const MEASURES = {
  launch: { name: '0 to 60 mph', unit: 's', better: -1, digits: 2, run: s => until(start(s), 60, { throttle: 1, assists: HELP }) },
  rolling: { name: '40 to 80 mph', unit: 's', better: -1, digits: 2, run: s => until(start(s, 40), 80, { throttle: 1, assists: HELP }) },
  highway: { name: '100 to 120 mph', unit: 's', better: -1, digits: 2, run: s => until(start(s, 100), 120, { throttle: 1, assists: HELP }) },
  // Full stop from 60, and one with the trigger at half.
  stop: { name: '60 to 0', unit: 'ft', better: -1, digits: 0, run: s => { const c = start(s, 60), z = c.pos.z; for (let i = 0; i < 900 && speed(c) > .3; i++) go(c, { brake: 1 }); return (c.pos.z - z) * 3.281; } },
  half: { name: '60 to 0, half trigger', unit: 'ft', better: -1, digits: 0, run: s => { const c = start(s, 60), z = c.pos.z; for (let i = 0; i < 1500 && speed(c) > .3; i++) go(c, { brake: .5 }); return (c.pos.z - z) * 3.281; } },
  // Full stick at 45 mph: how hard it corners, and how far it leans.
  corner: { name: 'Corner grip', unit: 'g', better: 1, digits: 2, run: s => steady(s).g },
  lean: { name: 'Lean in a corner', unit: '°', better: -1, digits: 1, run: s => steady(s).roll },
  grass: { name: 'Corner grip on grass', unit: 'g', better: 1, digits: 2, run: s => steady(s, GRASS, 30).g },
  bumps: { name: 'Corner grip over bumps', unit: 'g', better: 1, digits: 2, run: s => steady(s, WAVES).g },
  // Flooring it out of a corner in second: how much faster the inside wheel spins than the outside one, and how soon the tail is 20 degrees out.
  gap: { name: 'Inside wheel spinning away', unit: 'mph', better: -1, digits: 0, run: s => exit(s).gap },
  slide: { name: 'Floored in a corner, sideways after', unit: 's', better: 0, digits: 1, run: s => exit(s).slide, most: 4 },
  // Left, right, let go at 58 mph: until it has stopped leaning and turning.
  settle: { name: 'Settles after a lane change', unit: 's', better: -1, digits: 2, run: s => { const c = start(s, 58); let last = 0; for (let i = 0; i < 240; i++) { go(c, { steer: i < 24 ? .7 : i < 48 ? -.7 : 0, throttle: .25 }); if (i >= 48 && (Math.abs(rollOf(c)) > .15 || Math.abs(c.angVel.y) > .04)) last = i - 47; } return last * DT; } },
  // Off the gas in the middle of a corner: how much more it turns in.
  lift: { name: 'Tucks in when you lift', unit: '%', better: 0, digits: 0, run: s => { const c = start(s, 54), u = g => go(c, { steer: .85, throttle: g }); for (let i = 0; i < 90; i++) u(.45); const was = Math.abs(c.angVel.y); let most = 0; for (let i = 0; i < 40; i++) { u(0); most = Math.max(most, Math.abs(c.angVel.y)); } return (most / was - 1) * 100; } },
  tight: { name: 'Tightest turn at 11 mph', unit: 'ft', better: -1, digits: 1, run: s => { const c = start(s, 11); let r = 0; for (let i = 0; i < 240; i++) { go(c, { steer: 1, throttle: hold(c, 5) }); if (i >= 180) r += speed(c) / Math.abs(c.angVel.y) / 60; } return r * 3.281; } },
  // Coming out of a corner in second at 35 mph: the trigger you can use before a driven tire lets go.
  trigger: { name: 'Trigger out of a corner before a tire spins', unit: '%', better: 0, digits: 0, run: s => { const holds = g => { const c = start(s, 35, FLAT, 2); for (let i = 0; i < 45; i++) go(c, { steer: .8, throttle: hold(c, 15.6, .4) }); for (let i = 0; i < 45; i++) { c._g = Math.min(c._g, 2); go(c, { steer: .8, throttle: g }); if (Math.max(c.wheels[2].slipRatio, c.wheels[3].slipRatio, s.front ? Math.max(c.wheels[0].slipRatio, c.wheels[1].slipRatio) : 0) > s.kp * 1.5) return false; } return true; };
    if (holds(1)) return 100; let lo = .1, hi = 1; for (let i = 0; i < 6; i++) { const g = (lo + hi) / 2; if (holds(g)) lo = g; else hi = g; } return Math.round(lo * 100); } },
  // From cruising at 35 in third to nine tenths of full boost.
  boost: { name: 'Waits for boost', unit: 's', better: -1, digits: 1, run: s => { if (!s.turbo) return 0; const c = start(s, 45, FLAT, 3); let t = 0; while ((c._boost || 0) < .9 && t < 8) { go(c, { throttle: 1, assists: HELP }); t += DT; } return t; } },
  front: { name: 'Weight on the nose at 100 mph', unit: 'lb', better: 1, digits: 0, run: s => loads(s, 100).front / 4.448 },
  rear: { name: 'Weight on the tail at 100 mph', unit: 'lb', better: 1, digits: 0, run: s => loads(s, 100).rear / 4.448 },
  shifts: { name: 'Gear change', unit: 's', better: -1, digits: 2, run: s => s.shift },
};
function steady(s, place = FLAT, mph = 45) { const v = mph * MPH, c = start(s, mph, place); let g = 0, roll = 0; for (let i = 0; i < 300; i++) { go(c, { steer: 1, throttle: hold(c, v) }, place); if (i >= 180) { g += Math.abs(c.angVel.y) * speed(c) / G / 120; roll += Math.abs(rollOf(c)) / 120; } } return { g, roll }; }
function exit(s) { const c = start(s, 34, FLAT, 2); let gap = 0, slide = 4; for (let i = 0; i < 70; i++) go(c, { steer: .8, throttle: hold(c, 15.2, .5) }); for (let i = 0; i < 240; i++) { if (i < 60) c._g = Math.min(c._g, 2); go(c, { steer: .8, throttle: 1 }); if (i < 60) gap = Math.max(gap, Math.abs(c.wheels[2].omega - c.wheels[3].omega) * s.wheelRadius / MPH); if (Math.abs(slideOf(c)) > 20) { slide = i * DT; break; } } return { gap, slide }; }
// Load on each axle and the drag at a speed, from the car really rolling there. Newtons.
export function loads(spec, mph) { const c = start(spec, mph); for (let i = 0; i < 40; i++) { go(c, { throttle: hold(c, mph * MPH) }); } const sum = [0, 0]; for (let i = 0; i < 40; i++) { go(c, { throttle: hold(c, mph * MPH) }); c.wheels.forEach((w, k) => { sum[k >> 1] += w.load / 40; }); } return { front: sum[0], rear: sum[1], drag: .6 * spec.cdA * (mph * MPH) ** 2 }; }

const known = new Map();
export function measure(spec, key) { const id = key + JSON.stringify(spec); if (!known.has(id)) { if (known.size > 500) known.delete(known.keys().next().value); known.set(id, MEASURES[key].run(spec)); } return known.get(id); }

// Which measurements tell the story of a part: what it is for first, then what it costs.
export const STORY = {
  engine: ['rolling', 'trigger'], turbo: ['rolling', 'boost'], blower: ['rolling', 'trigger'], cam: ['rolling', 'highway'], gearbox: ['shifts', 'rolling', 'highway'], tyres: ['corner', 'trigger'], brakes: ['stop', 'half'], suspension: ['lean', 'settle'], weight: ['rolling', 'launch'], nitrous: [],
  tires: ['corner', 'slide', 'grass'], springs: ['lean', 'settle'], diff: ['gap', 'lift', 'tight'], set: ['corner', 'slide', 'lift'],
  swapEngine: ['rolling', 'trigger'], drive: ['launch', 'slide'], ride: ['lean', 'corner'], spoiler: ['rear', 'highway'], splitter: ['front', 'highway'], canards: ['front', 'highway'], diffuser: ['rear', 'highway'],
};
// Rows for the shop: [{ name, was, now, turn }], as text. turn: 1 better, -1 worse, 0 the same or just different.
export function compare(before, after, keys, run = measure) {
  return keys.map(key => { const M = MEASURES[key], a = run(before, key), b = run(after, key), say = v => M.most && v >= M.most ? 'holds' : key === 'boost' && !v ? 'none' : v.toFixed(M.digits) + (M.unit === '%' || M.unit === '°' ? M.unit : ' ' + M.unit), was = say(a), now = say(b); return { name: M.name, was, now, turn: was === now ? 0 : Math.sign(b - a) * M.better }; });
}
