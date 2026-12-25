// node next/tools/event-lab.mjs [event id ...]   Races every career race for real: the game's createRace, its rivals, skill and laps, and a computer
// standing in for the player at three abilities, from the back of the grid, in the car a simulated career owns when the event opens.
// SEEDS=3 ABILITY=beginner,average,good FEEL=street JOBS=2 OUT=file.json
import { fork } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRace, createDriver, followLine, LEVELS } from '../race/ai.js';
import { speedPlan, locate } from '../race/line.js';
import { createTiming } from '../race/timing.js';
import { createNitrous } from '../race/nitrous.js';
import { createCar, step, resetCar } from '../drive/index.js';
import { createEastEnd } from '../places/east-end-city.js';
import { EVENTS } from '../career/street-catalog.js';
import { rivalFeel, tuned } from '../career/street.js';
import { play, AVERAGE } from './career-sim.mjs';

// The stand-ins. nerve = share of the grip used in corners, slip = seconds between mistakes (braking late, running wide, which puts it into walls).
// Rivals are easy .56, medium .72, hard .88. Nobody lifts on the straights. A person also slides and brakes early, so these nerves are
// the pace left over after that: beginner a little under an easy rival, average between easy and medium, good close to hard.
export const PLAYERS = { beginner: { nerve: .52, slip: 14, gap: 0, top: 1 }, average: { nerve: .66, slip: 28, gap: 0, top: 1 }, good: { nerve: .83, slip: 60, gap: 0, top: 1 } };
for (const [k, v] of Object.entries(PLAYERS)) LEVELS['player-' + k] = v;
const DT = 1 / 60, city = createEastEnd();

export function runRace(e, spec, ability, seed, feel = 'street', onStep) {
  const place = city.route(e.route), route = place.routes[0], loop = !!route.laps, laps = e.laps > 1 ? e.laps : null, P = PLAYERS[ability];
  const run = createTiming(place, { route: { ...route, laps: loop ? laps || route.laps : false }, car: spec.id, feel }), player = { car: createCar(spec, place.start), run };
  // as core/main.js begin(): the race is built round the player, who then takes the last slot
  const race = createRace(place, { route, cars: e.rivals.map(r => tuned(r.car, r.parts)), level: e.skill, feel: rivalFeel(feel), seed, player, laps: loop ? laps || route.laps : false });
  const slot = race.grid(e.rivals.length), car = createCar(spec, slot), L = race.line; player.car = car; car.s = slot.s;
  const target = followLine(L, speedPlan(L, spec, feel, P.nerve)), driver = createDriver(car, target, { level: 'player-' + ability, feel, seed: seed * 53 + 7 }), nitrous = createNitrous(car);
  const nitro = i => { for (let j = 0; j < 40; j += 4) if (Math.abs(L.k[L.w(i + j)]) > .006) return false; return true; }; // a long enough straight ahead
  let memo = null, resets = 0, mine = 0, t = 0; const limit = 900;
  for (let i = 0; i < 180; i++) { step(car, { handbrake: true, feel }, place, DT); race.step(DT, false); }
  while (t < limit && (!run.finished || race.rivals.some(r => !r.run.finished))) {
    const at = target.locate(car); memo = locate(L, car.pos, memo);
    const others = run.finished ? [] : race.rivals.filter(r => loop || !r.finish).map(r => { const a = r.driver.target.at || r.driver.target.locate(r.car); let gap = a.s - at.s; if (loop) gap -= Math.round(gap / L.length) * L.length; return { gap, lat: a.lat, V: Math.hypot(r.car.vel.x, r.car.vel.z), away: r.driver.away }; }).filter(o => Math.abs(o.gap) < 14); // a person doesn't queue politely
    const input = driver.drive(place, DT, others, run.finished ? .55 : 1);
    nitrous?.update(DT, !run.finished && input.throttle > .9 && nitro(at.i), input.throttle);
    step(car, input, place, DT); place.contain(car);
    if (driver.lost || !Number.isFinite(car.pos.x + car.vel.x + car.angVel.y)) { resetCar(car, place); driver.recovered(); mine++; }
    onStep?.(t, car, race, run, at);
    const was = race.rivals.map(r => [r.car.pos.x, r.car.pos.z]), done = run.finished; t += DT;
    if (!done) run.update(DT, car);
    race.step(DT, true);
    race.rivals.forEach((r, k) => { if (Math.hypot(r.car.pos.x - was[k][0], r.car.pos.z - was[k][1]) > 3) resets++; });
    if (loop && run.finished && race.rivals.every(r => r.run.finished)) break;
  }
  const times = race.rivals.map(r => r.finish ?? Infinity), me = run.finished ? run.total : Infinity, all = [...times, me].sort((a, b) => a - b);
  return { place: 1 + times.filter(x => x < me).length, me, best: Math.min(...times), margin: all[1] - all[0], resets, mine, never: times.filter(x => x === Infinity).length, minutes: all[0] / 60 };
}

// What a normal player owns when each event opens: one car from each of the three average careers.
export function garages() {
  const out = {};
  for (const [k, who] of AVERAGE.entries()) play({ ...who, onEnter: (e, spec) => { (out[e.id] ||= [])[k] = spec; } });
  return out;
}
const num = x => Number.isFinite(x) ? +x.toFixed(1) : null;
export function summary(e, runs) {
  const by = {};
  for (const r of runs) (by[r.ability] ||= []).push(r);
  const out = { id: e.id, minutes: num(runs.reduce((s, r) => s + r.minutes, 0) / runs.length), never: runs.reduce((s, r) => s + r.never, 0), resets: runs.reduce((s, r) => s + r.resets, 0) };
  for (const [a, list] of Object.entries(by)) out[a] = { places: list.map(r => r.place).join(''), behind: num(list.reduce((s, r) => s + r.me - r.best, 0) / list.length), margin: num(Math.max(...list.map(r => r.margin))) };
  return out;
}
const line = s => `${s.id.padEnd(12)} ${String(s.minutes).padStart(4)} min  ` + ['beginner', 'average', 'good'].filter(a => s[a]).map(a => `${a[0]} ${s[a].places.padEnd(5)} ${String(s[a].behind).padStart(6)}s m${String(s[a].margin).padEnd(5)}`).join(' ') + `  never ${s.never} resets ${s.resets}`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = process.env, seeds = +(env.SEEDS || 3), abilities = (env.ABILITY || 'beginner,average,good').split(','), jobs = +(env.JOBS || 2), ids = process.argv.slice(2);
  const events = EVENTS.filter(e => e.kind === 'race' && (!ids.length || ids.includes(e.id)));
  if (env.PART === undefined && jobs > 1 && events.length > 1) {
    const rows = [], parts = Array.from({ length: jobs }, (_, i) => new Promise(done => fork(fileURLToPath(import.meta.url), ids, { env: { ...env, PART: String(i), JOBS: String(jobs) } }).on('message', m => { rows.push(m); console.log(line(m)); }).on('exit', done)));
    await Promise.all(parts);
    if (env.OUT) writeFileSync(env.OUT, JSON.stringify(events.map(e => rows.find(r => r.id === e.id))));
  } else {
    const own = garages(), rows = [];
    for (const [i, e] of events.entries()) {
      if (env.PART !== undefined && i % jobs !== +env.PART) continue;
      const runs = [];
      for (const ability of abilities) for (let k = 0; k < seeds; k++) runs.push({ ability, ...runRace(e, own[e.id][k % own[e.id].length], ability, k * 7 + 1, env.FEEL || 'street') });
      const s = summary(e, runs); rows.push(s);
      if (process.send) process.send(s); else console.log(line(s));
    }
    if (env.OUT && !process.send) writeFileSync(env.OUT, JSON.stringify(rows));
  }
}
