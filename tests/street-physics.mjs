// Houston street physics (js/street-physics.js): Realistic (Forza Horizon sim-ish) and Arcade (NFS Heat/Unbound).
import assert from 'node:assert/strict';
import * as sim from '../js/physics.js';

const DT = 1 / 60, IDS = ['gt', 'c5', 'm4', 'svj'], RWD = ['gt', 'c5', 'm4'];
const flat = (road = 'tarmac') => ({ heightAt: () => 0, surfaceAt: () => road, obstacles: [] });
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
const heading = q => Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y));
const slipDeg = c => wrap(Math.atan2(c.vel.x, c.vel.z) - heading(c.quat)) * 180 / Math.PI; // + = nose right of travel
const ON = { tcs: true, stability: true, abs: true }, OFF = { tcs: false, stability: false, abs: false };

function spawn(id, v = 0, road = 'tarmac', base = {}) {
  const track = flat(road), spec = sim.CARS[id], c = sim.createCar(spec, { pos: { x: 0, y: .6, z: 0 }, heading: 0 });
  for (let i = 0; i < 90; i++) sim.stepCar(c, { mode: 'houston', ...base }, track, DT);
  c.vel.z = v; for (const w of c.wheels) w.omega = v / spec.wheelRadius;
  c._g = spec.gears.findIndex(g => g * spec.final * v / spec.wheelRadius * 30 / Math.PI < spec.redline - 600) + 1 || 6;
  return { c, step: (inp) => sim.stepCar(c, { mode: 'houston', gamepad: true, ...base, ...inp }, track, DT) };
}
const ok = c => Number.isFinite(c.pos.x + c.pos.y + c.pos.z + c.vel.x + c.vel.y + c.vel.z + c.angVel.y + c.rpm);

function zeroTo100(id, style) {
  const { c, step } = spawn(id, 0, 'tarmac', { style });
  let t = 0; while (c.speedKmh < 100 && t < 20) { step({ throttle: 1 }); t += DT; assert(ok(c)); }
  return t;
}
function brake100(id, style, abs, steer = 0) {
  const { c, step } = spawn(id, 100 / 3.6, 'tarmac', { style, assists: { ...ON, abs } });
  const h0 = heading(c.quat); let n = 0;
  do step({ brake: 1, steer }); while (c.speedKmh > 1 && n++ < 900);
  return { d: Math.hypot(c.pos.x, c.pos.z), turn: Math.abs(wrap(heading(c.quat) - h0)) * 180 / Math.PI };
}
// steady cornering: hold speed with throttle, ramp in the steer, average lateral g over the last second
function skidpad(id, style, road = 'tarmac') {
  let best = 0;
  for (const v of [14, 20, 26]) for (const s of [.5, .75, 1]) {
    const { c, step } = spawn(id, v, road, { style });
    let lat = 0, prev = Math.atan2(c.vel.x, c.vel.z);
    for (let i = 0; i < 300; i++) {
      const sp = Math.hypot(c.vel.x, c.vel.z);
      step({ throttle: Math.max(0, Math.min(1, .25 + (v - sp) * .4)), steer: s * Math.min(1, i / 30) });
      const course = Math.atan2(c.vel.x, c.vel.z);
      if (i >= 240) lat += Math.abs(wrap(course - prev)) / DT * sp / 9.81 / 60;
      prev = course;
    }
    if (Math.abs(slipDeg(c)) < 12) best = Math.max(best, lat);
  }
  return best;
}

// Trigger = acceleration (Gus): half trigger gives about half of the full-trigger pull, measured from lift-off, where tyres limit the car.
for (const style of ['realistic', 'arcade']) for (const id of IDS) {
  const pull = throttle => { // mean acceleration over 20 steps, leaving out gear-shift pauses
    const { c, step } = spawn(id, 11, 'tarmac', { style }); let sum = 0, n = 0, shifts = 0;
    for (let i = 0; i < 12; i++) step({ throttle });
    for (let i = 0; i < 20; i++) { const v = c.vel.z; step({ throttle }); if (c._shiftT > 0) { shifts++; continue; } sum += (c.vel.z - v) / DT; n++; }
    return { a: sum / n, shifts };
  };
  const off = pull(0).a, h = pull(.5), f = pull(1), half = (h.a - off) / (f.a - off);
  console.log(`trigger ${style} ${id}: half = ${(half * 100).toFixed(0)}% (shift steps skipped: ${h.shifts}/${f.shifts})`);
  assert(half > .35 && half < .72, `${style} ${id}: half trigger is about half the acceleration, got ${half}`);
}

const rows = [];
for (const style of ['realistic', 'arcade']) for (const id of IDS) {
  const r = { style, id, acc: zeroTo100(id, style), brk: brake100(id, style, true).d, lat: skidpad(id, style) };
  rows.push(r);
}
console.log('style     car  0-100 s  100-0 m  lat g');
for (const r of rows) console.log(`${r.style.padEnd(9)} ${r.id.padEnd(4)} ${r.acc.toFixed(2).padStart(7)} ${r.brk.toFixed(1).padStart(8)} ${r.lat.toFixed(2).padStart(6)}`);

// Realistic targets
const ACC = { gt: [5.5, 6.5], c5: [4.6, 5.4], m4: [3.6, 4.4], svj: [2.7, 3.3] };
for (const r of rows.filter(r => r.style === 'realistic')) {
  assert(r.acc >= ACC[r.id][0] && r.acc <= ACC[r.id][1], `${r.id} 0-100 ${r.acc.toFixed(2)} s`);
  assert(r.brk >= 33 && r.brk <= 40, `${r.id} 100-0 ${r.brk.toFixed(1)} m`);
  assert(r.lat >= .9 && r.lat <= (['m4', 'svj'].includes(r.id) ? 1.15 : 1.05), `${r.id} lateral ${r.lat.toFixed(2)} g`);
}
// Arcade: quicker, grippier
for (const id of IDS) {
  const real = rows.find(r => r.id === id && r.style === 'realistic'), arc = rows.find(r => r.id === id && r.style === 'arcade');
  assert(arc.acc < real.acc, `${id} arcade quicker`);
  assert(arc.lat >= 1.3 && arc.lat <= 1.5, `${id} arcade lateral ${arc.lat.toFixed(2)} g`);
}

// Realistic: locked brakes (ABS off) stop longer and lose steering
for (const id of IDS) {
  const abs = brake100(id, 'realistic', true, .5), lock = brake100(id, 'realistic', false, .5);
  const straight = brake100(id, 'realistic', true).d, locked = brake100(id, 'realistic', false).d;
  console.log(`brake ${id}: 100-0 ABS ${straight.toFixed(1)} m, locked ${locked.toFixed(1)} m | braking + steer .5 turns ${abs.turn.toFixed(0)} deg with ABS, ${lock.turn.toFixed(0)} deg locked`);
  assert(locked > straight + 2, `${id} locking is longer`);
  assert(lock.turn < abs.turn * .5, `${id} locked wheels lose steering`);
}

// Realistic slides: power oversteer with TCS off in a low gear, caught by stability or by countersteer
function slide(id, assists, driver) {
  const { c, step } = spawn(id, 11, 'tarmac', { style: 'realistic', assists });
  let peak = 0;
  for (let i = 0; i < 60; i++) { step({ throttle: 1, steer: .7 }); peak = Math.max(peak, Math.abs(slipDeg(c))); }
  for (let i = 0; i < 240; i++) { const s = slipDeg(c); step({ throttle: .4, steer: driver ? driver(s) : .7 }); peak = Math.max(peak, Math.abs(s)); assert(ok(c)); }
  return { peak, end: Math.abs(slipDeg(c)) };
}
const catcher = s => -Math.max(-1, Math.min(1, s / 18)); // opposite lock that unwinds as the slide closes
for (const id of RWD) {
  const tcs = slide(id, ON), stab = slide(id, { ...OFF, stability: true }), loose = slide(id, OFF, catcher), held = slide(id, OFF);
  console.log(`slide ${id}: TCS+STM peak ${tcs.peak.toFixed(1)} | TCS off STM on peak ${stab.peak.toFixed(1)} end ${stab.end.toFixed(1)} | all off + countersteer peak ${loose.peak.toFixed(1)} end ${loose.end.toFixed(1)} | all off no countersteer peak ${held.peak.toFixed(1)} deg`);
  assert(tcs.peak < 8, `${id} TCS keeps it tidy`);
  assert(loose.peak > 15, `${id} power oversteer with TCS off`);
  assert(stab.peak < loose.peak && stab.end < 6, `${id} stability catches and settles`);
  assert(loose.end < 8, `${id} catchable with countersteer`);
}
// Lift-off mid corner rotates the car a little (no spin)
for (const id of IDS) {
  const { c, step } = spawn(id, 20, 'tarmac', { style: 'realistic' });
  for (let i = 0; i < 150; i++) step({ throttle: .45, steer: .5 });
  const yaw0 = c.angVel.y, slip0 = slipDeg(c); let yawMax = 0, slipMax = 0;
  for (let i = 0; i < 45; i++) { step({ throttle: 0, steer: .5 }); yawMax = Math.max(yawMax, -c.angVel.y); slipMax = Math.max(slipMax, Math.abs(slipDeg(c))); }
  console.log(`lift-off ${id}: yaw ${(-yaw0 * 57.3).toFixed(1)} -> max ${(yawMax * 57.3).toFixed(1)} deg/s, slip ${slip0.toFixed(1)} -> max ${slipMax.toFixed(1)} deg`);
  assert(yawMax * 57.3 > -yaw0 * 57.3 + 1, `${id} lift-off rotates`);
  assert(slipMax < 12, `${id} lift-off no spin`);
}
// Turn in too hot: understeer, not a spin; stable straight at 250+ km/h
for (const id of IDS) {
  const { c, step } = spawn(id, 32, 'tarmac', { style: 'realistic' });
  let peak = 0, turned = 0;
  for (let i = 0; i < 120; i++) { step({ throttle: 0, steer: 1 }); peak = Math.max(peak, Math.abs(slipDeg(c))); }
  turned = wrap(heading(c.quat));
  assert(peak < 8 && turned < -.3, `${id} hot turn-in understeers (slip ${peak.toFixed(1)}, turned ${turned.toFixed(2)})`);
  const fast = spawn(id, 70, 'tarmac', { style: 'realistic' });
  for (let i = 0; i < 180; i++) fast.step({ throttle: 1 });
  assert(Math.abs(fast.c.angVel.y) < 1e-3 && Math.abs(slipDeg(fast.c)) < .05, `${id} straight at 250`);
  for (let i = 0; i < 20; i++) fast.step({ throttle: 1, steer: .15 });
  for (let i = 0; i < 120; i++) fast.step({ throttle: 1 });
  assert(Math.abs(fast.c.angVel.y) < .01 && Math.abs(slipDeg(fast.c)) < 1, `${id} settles after a lane change at 250`);
}

// Arcade: brake tap (or handbrake) while steering enters a drift that holds 20-40 deg on throttle, exits within ~1 s
for (const id of IDS) for (const entry of ['brake', 'handbrake']) {
  const { c, step } = spawn(id, 25, 'tarmac', { style: 'arcade' });
  for (let i = 0; i < 20; i++) step({ throttle: 1, steer: .7 });
  for (let i = 0; i < 9; i++) step({ throttle: 1, steer: .7, brake: entry === 'brake' ? 1 : 0, handbrake: entry === 'handbrake' });
  const v0 = Math.hypot(c.vel.x, c.vel.z); let lo = 99, hi = 0;
  for (let i = 0; i < 240; i++) { step({ throttle: .8, steer: .7 }); if (i >= 60) { const s = slipDeg(c); lo = Math.min(lo, s); hi = Math.max(hi, s); } assert(ok(c)); }
  const v1 = Math.hypot(c.vel.x, c.vel.z);
  let back = 99; for (let i = 0; i < 90; i++) { step({ throttle: 0, steer: 0 }); if (back === 99 && Math.abs(slipDeg(c)) < 5) back = (i + 1) * DT; }
  console.log(`arcade drift ${id} ${entry}: ${lo.toFixed(1)}-${hi.toFixed(1)} deg for 3 s, speed ${(v0 * 3.6).toFixed(0)} -> ${(v1 * 3.6).toFixed(0)} km/h, grip back in ${back.toFixed(2)} s`);
  assert(lo >= 20 && hi <= 40, `${id} ${entry} drift angle held`);
  assert(v1 > v0 * .8, `${id} speed kept through the drift`);
  assert(back <= 1.05, `${id} exits to grip`);
  // plain steering (no tap) stays in grip
  const g = spawn(id, 25, 'tarmac', { style: 'arcade' }); let p = 0;
  for (let i = 0; i < 180; i++) { g.step({ throttle: 1, steer: .7 }); p = Math.max(p, Math.abs(slipDeg(g.c))); }
  assert(p < 8, `${id} arcade grips without a tap (${p.toFixed(1)})`);
  // full lock + full throttle: hard to spin
  const s = spawn(id, 30, 'tarmac', { style: 'arcade' }); p = 0;
  for (let i = 0; i < 10; i++) s.step({ throttle: 1, steer: 1, handbrake: true });
  for (let i = 0; i < 240; i++) { s.step({ throttle: 1, steer: 1 }); p = Math.max(p, Math.abs(slipDeg(s.c))); }
  assert(p < 50, `${id} arcade no spin (${p.toFixed(1)})`);
}

// Both styles: rest without jitter, reverse, handbrake, surfaces, keyboard, defaults
for (const style of ['realistic', 'arcade']) for (const id of IDS) {
  const r = spawn(id, 0, 'tarmac', { style }); const p0 = { ...r.c.pos };
  for (let i = 0; i < 300; i++) r.step({});
  assert(Math.hypot(r.c.vel.x, r.c.vel.y, r.c.vel.z) < .01 && Math.hypot(r.c.pos.x - p0.x, r.c.pos.z - p0.z) < .01, `${style} ${id} still at rest`);
  for (let i = 0; i < 120; i++) r.step({ brake: 1 });
  const back = r.c.vel.x * Math.sin(heading(r.c.quat)) + r.c.vel.z * Math.cos(heading(r.c.quat));
  assert(back < -1 && r.c.gear === -1, `${style} ${id} reverses (${back.toFixed(2)})`);
  const h = spawn(id, 15, 'tarmac', { style }); let p = 0;
  for (let i = 0; i < 40; i++) { h.step({ handbrake: true, steer: .6 }); p = Math.max(p, Math.abs(slipDeg(h.c))); }
  assert(p > 12, `${style} ${id} handbrake swings the rear (${p.toFixed(1)})`);
  if (style === 'realistic') assert(skidpad(id, style, 'verge') < skidpad(id, style) - .1, `${id} verge grips less`);
  const k = spawn(id, 25, 'tarmac', { style, gamepad: false, keyboard: true }); p = 0;
  for (let i = 0; i < 180; i++) { k.step({ gamepad: false, keyboard: true, throttle: .6, steer: 1 }); p = Math.max(p, Math.abs(slipDeg(k.c))); assert(ok(k.c)); }
  assert(p < 10 && k.c.angVel.y < -.3, `${style} ${id} keyboard full lock turns cleanly (${p.toFixed(1)})`);
}
{ // default = realistic with every assist on
  const a = spawn('m4', 20), b = spawn('m4', 20, 'tarmac', { style: 'realistic', assists: ON });
  for (let i = 0; i < 200; i++) { const inp = { throttle: 1, steer: Math.sin(i / 20) }; a.step(inp); b.step(inp); }
  assert.deepStrictEqual(a.c.pos, b.c.pos);
}
console.log('street physics passed');
