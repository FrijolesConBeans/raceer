// node next/tools/drift-score.mjs [houston | event id ...]   What the career's drift trials can score. A computer that tries to slide drives each route in the
// drift feel, scored by race/drift.js exactly as the game does it: it throws the car in with the handbrake, countersteers like a person
// (0.15 s late, thumb speed, some shake) and weaves on the straights to keep the chain going. Many styles; the spread stands for the players.
import { fileURLToPath } from 'node:url';
import { createCar, step, resetCar } from '../drive/index.js';
import { createTiming } from '../race/timing.js';
import { createDrift } from '../race/drift.js';
import { createEastEnd } from '../places/east-end-city.js';
import { DRIFTS } from '../../data/houston-races.js';
import { EVENTS } from '../career/street-catalog.js';
import { build } from '../career/build.js';
import { garages } from './event-lab.mjs';

const DT = 1 / 60, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), city = createEastEnd();
// weave: how far the stick swings on a straight, every: seconds for a left and a right, top: m/s it cruises at, counter: countersteer
export function driftRun(route, spec, { weave = 0, every = 4, top = 22, counter = .9, seed = 1 } = {}) {
  const place = city.route(route, DRIFTS[route]), r = place.routes[0], run = createTiming(place, { route: { ...r, laps: false }, car: spec.id, feel: 'drift' }), score = createDrift(0, () => {});
  let s = seed * 7919; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, L = place.centerline, c = createCar(spec, place.start), hist = []; let st = 0, th = 0, hb = 0, wob = 0, turnT = 9, stuck = 0, t = 0, hits = 0, resets = 0;
  for (; t < 400 && !run.finished; t += DT) {
    const near = place.nearest(c.pos.x, c.pos.z, c.s), i = near.i ?? 0, p = L[i], v = Math.hypot(c.vel.x, c.vel.z), h = wrap(2 * Math.atan2(c.quat.y, c.quat.w)), go = Math.atan2(c.vel.x, c.vel.z), b = v > 3 ? wrap(go - h) : 0;
    const at = d => L[Math.min(L.length - 1, i + Math.round(d / 2))], seen = at(8 + v * .75), far = at(12 + v * 1.7), want = wrap(Math.atan2(seen.x - c.pos.x, seen.z - c.pos.z) - (v > 4 ? go : h)), bend = Math.abs(wrap(Math.atan2(far.dirX, far.dirZ) - Math.atan2(p.dirX, p.dirZ)));
    hist.push({ want, b, bend, v }); const e = hist[Math.max(0, hist.length - 10)];
    const swing = e.bend < .3 && e.v > 9 ? weave * Math.sign(Math.sin(t * 2 * Math.PI / every)) : 0;
    wob += (-wob * 3 + (rnd() - .5) * 9) * DT; const target = clamp(-e.want * 2.6 - e.b * counter + swing + wob * .25, -1, 1), limit = Math.max(11, top - e.bend * 13);
    turnT += DT; if (e.bend > .45 && e.v > 13 && turnT > 3.5 && Math.abs(e.b) < .15 && Math.sign(-e.want) === Math.sign(target)) { hb = .4; turnT = 0; } hb -= DT;
    const gas = hb > 0 ? 0 : e.v > limit + 2 ? 0 : clamp(.45 + (limit - e.v) * .12 + Math.abs(e.b) * .5, 0, 1), foot = e.v > limit + 5 ? .6 : 0;
    st += clamp(target - st, -.12, .12); th += clamp(gas - th, -.15, .15);
    step(c, { gamepad: true, steer: st, throttle: th, brake: foot, handbrake: hb > 0, feel: 'drift', assists: { abs: true } }, place, DT);
    const hit = place.contain(c) || 0; c.s = near.s; if (hit > 1) { run.hit(hit); hits++; }
    run.update(DT, c); score.update(DT, c, hit > 1 ? hit : 0, run);
    stuck = v < 2 && t > 4 ? stuck + DT : 0; if (stuck > 1.5 || near.dist > 28) { score.cancel(); resetCar(c, place); resets++; stuck = 0; }
  }
  score.bank();
  return { score: score.total, done: run.finished, secs: t, hits, resets };
}
// The same for the Houston cars, which need a different hand: this one picks an angle and holds it. It steers against the slide and against how fast
// the slide grows (0.15 s late, thumb speed, some shake), feeds the gas while the angle is short, eases off when it is not, and never helps the car.
// aim: the slide it wants (rad), calm: how much it minds a slide that grows fast, gas and more: throttle in a held slide and per rad short of it
export function houstonRun(route, spec, { aim = .45, weave = 0, every = 3, top = 18, calm = .9, gas0 = .4, more = 1.6, seed = 1 } = {}) {
  const place = city.route(route, DRIFTS[route]), r = place.routes[0], run = createTiming(place, { route: { ...r, laps: false }, car: spec.id, feel: 'houston' }), score = createDrift(0, () => {});
  let s = seed * 7919; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, L = place.centerline, c = createCar(spec, place.start), hist = []; let st = 0, th = 0, hb = 0, wob = 0, turnT = 9, stuck = 0, t = 0, hits = 0, resets = 0;
  for (; t < 400 && !run.finished; t += DT) {
    const near = place.nearest(c.pos.x, c.pos.z, c.s), i = near.i ?? 0, p = L[i], v = Math.hypot(c.vel.x, c.vel.z), h = wrap(2 * Math.atan2(c.quat.y, c.quat.w)), go = Math.atan2(c.vel.x, c.vel.z), b = v > 3 ? wrap(go - h) : 0;
    const at = d => L[Math.min(L.length - 1, i + Math.round(d / 2))], seen = at(8 + v * .75), far = at(12 + v * 1.7), want = wrap(Math.atan2(seen.x - c.pos.x, seen.z - c.pos.z) - (v > 4 ? go : h)), bend = Math.abs(wrap(Math.atan2(far.dirX, far.dirZ) - Math.atan2(p.dirX, p.dirZ)));
    hist.push({ want, b, bend, v }); const n = hist.length - 1, e = hist[Math.max(0, n - 9)], grows = wrap(e.b - hist[Math.max(0, n - 13)].b) / (4 * DT);
    const swing = e.bend < .3 && e.v > 9 ? weave * Math.sign(Math.sin(t * 2 * Math.PI / every)) : 0, goal = clamp(aim * (swing - e.want * 5), -aim, aim), short = Math.abs(goal) - Math.abs(e.b);
    wob += (-wob * 3 + (rnd() - .5) * 9) * DT; const target = clamp((goal - e.b) * 1.4 - grows * calm - e.want * 1.2 + wob * .2, -1, 1), limit = Math.max(10, top - e.bend * 11);
    turnT += DT; if (e.bend > .45 && e.v > 11 && turnT > 3 && Math.abs(e.b) < .15 && Math.abs(e.want) > .12) { hb = .3; turnT = 0; } hb -= DT;
    const spun = Math.abs(e.b) > 1.1, spin = Math.max(c.wheels[2].slipRatio, c.wheels[3].slipRatio), gas = hb > 0 || spun ? 0 : Math.abs(e.want) > 1 || e.v < 5 ? clamp(1 - spin * 2, 0, .35) : e.v > limit + 2 ? 0 : clamp(gas0 + (limit - e.v) * .08 + short * more, 0, 1), foot = e.v > limit + 4 ? .5 : 0;
    st += clamp(target - st, -.12, .12); th += clamp(gas - th, -.15, .15);
    step(c, { gamepad: true, steer: st, throttle: th, brake: foot, handbrake: hb > 0, assists: { abs: true } }, place, DT);
    const hit = place.contain(c) || 0; c.s = near.s; if (hit > 1) { run.hit(hit); hits++; }
    run.update(DT, c); score.update(DT, c, hit > 1 ? hit : 0, run);
    stuck = v < 2 && t > 4 ? stuck + DT : 0; if (stuck > 1.5 || near.dist > 28) { score.cancel(); resetCar(c, place); resets++; stuck = 0; }
  }
  score.bank();
  return { score: score.total, done: run.finished, secs: t, hits, resets };
}
export const HOUSTON_DRIVERS = {
  average: [.3, .45].flatMap(aim => [0, .7, 1].flatMap(weave => [14, 18].map(top => ({ aim, weave, top, calm: .6 })))),
  good: [.45, .6, .75].flatMap(aim => [.8, 1].flatMap(weave => [2.4, 3].flatMap(every => [18, 22].map(top => ({ aim, weave, every, top }))))),
};
// Three kinds of player, each a handful of styles.
export const DRIVERS = {
  beginner: [1, 2, 3].map(seed => ({ weave: 0, top: 18, counter: .9, seed })),
  average: [.3, .55, .8].flatMap(weave => [3, 4.5].map((every, k) => ({ weave, every, top: 22, counter: .9, seed: k + 1 }))),
  good: [.45, .65, .85, 1].flatMap(weave => [2.5, 3.5, 5].flatMap(every => [20, 26].map(top => ({ weave, every, top, counter: .9, seed: 1 })))),
};
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === 'houston') {
  const all = k => ({ tires: k, springs: k, diff: k }), mid = a => [...a].sort((x, y) => x - y)[a.length >> 1], cars = { 'stock 350Z': build('gt'), 'grip 350Z': build('gt', { kinds: all('grip') }), 'drift 350Z': build('gt', { kinds: all('drift') }), 'V8 drift 350Z': build('gt', { engine: 'v8', kinds: all('drift') }) };
  for (const e of EVENTS.filter(e => e.kind === 'drift' && !e.id.endsWith('2'))) { console.log(e.id, JSON.stringify(e.target)); for (const [name, car] of Object.entries(cars)) console.log('  ' + name.padEnd(14), Object.entries(HOUSTON_DRIVERS).map(([who, styles]) => { const runs = styles.map(o => houstonRun(e.route, car, o)); return `${who} median ${mid(runs.map(r => r.score))} best ${Math.max(...runs.map(r => r.score))}, unfinished ${runs.filter(r => !r.done).length}, hits ${mid(runs.map(r => r.hits))}`; }).join('  |  ')); }
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ids = process.argv.slice(2), own = garages(), mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const e of EVENTS.filter(e => e.kind === 'drift' && (!ids.length || ids.includes(e.id)))) {
    const car = own[e.id][0], out = [];
    for (const [who, styles] of Object.entries(DRIVERS)) {
      const runs = styles.map(o => driftRun(e.route, car, o)), scores = runs.map(r => r.score);
      out.push(`${who} median ${mid(scores)} best ${Math.max(...scores)} (${Math.round(mid(runs.map(r => r.secs)))} s, unfinished ${runs.filter(r => !r.done).length})`);
    }
    console.log(e.id.padEnd(9), car.id, JSON.stringify(e.target), '\n  ' + out.join('\n  '));
  }
}
