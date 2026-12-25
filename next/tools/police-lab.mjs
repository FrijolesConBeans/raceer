// Real chases without a browser: the real city, the real police and a computer-driven player on real street routes.
//   node next/tools/police-lab.mjs [runs|levels|parked|all] [seeds per cell]
// "In sight" = under 120 m and ahead of the player. A normal driver is the medium computer driver: it swerves round cars
// but does not plan an escape, so read the escape shares as a floor for what a person can do.
import { createPolice, touching } from '../race/police.js';
import { createPlace } from '../places/houston.js';
import { createCar, step, resetCar } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { headingOf } from '../drive/contact.js';
import { createDriver, followLine } from '../race/ai.js';
import { racingLine, speedPlan, locate } from '../race/line.js';
import { createCourse, coursePlace } from '../core/course.js';
import { tuned } from '../career/street.js';

const dt = 1 / 60, city = createPlace(), nav = createCourse(city.streets);
const MAX = { engine: 3, turbo: 3, gearbox: 3, tyres: 3, brakes: 3, suspension: 3, weight: 3 };
export const PLAYER_CARS = { kaze: CARS.kaze, svj: tuned('svj', MAX) };

// What the city did to each car, to count cops in walls.
const hits = new Map(), contain = city.contain;
city.contain = car => { const h = contain(car); hits.set(car, h); return h; };

const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const AREAS = { downtown: [-600, -550, 750, 600], east: [1150, -150, 2450, 900], all: [-600, -550, 2450, 900] };
function somewhere(rnd, [x0, z0, x1, z1]) {
  const s = nav.snap(x0 + rnd() * (x1 - x0), z0 + rnd() * (z1 - z0));
  return [s.x, s.z];
}
// A course through the given points, or random ones in an area. short = many close stops, so it turns all the time.
function course(from, { area = 'downtown', via, short }, rnd) {
  const points = [nav.snap(...from)];
  let length = 0;
  for (let i = 0; length < 2500 || (via && i < via.length); i++) {
    const last = points.at(-1);
    let goal = via ? via[i % via.length] : somewhere(rnd, AREAS[area]);
    if (short && !via) goal = somewhere(rnd, [last.x - short, last.z - short, last.x + short, last.z + short]);
    const to = nav.snap(...goal);
    for (const p of nav.way(nav.snap(last.x, last.z), to)) { length += dist(points.at(-1), p); points.push(p); }
    if (i > 200) break;
  }
  return coursePlace(points, city, 1e5).place;
}

export function chaseRun({ seed = 1, car = 'kaze', level = 'medium', seconds = 240, stars = 0, stopAt = Infinity, ...plot } = {}) {
  const rnd = random(seed * 977 + 5), spec = PLAYER_CARS[car];
  city.time = seed * 37;
  // Start a short way up the road from one of the patrols, so that speeding off starts a chase.
  const dummy = createCar(spec, city.start), patrols = createPolice(city, dummy).units;
  const pick = patrols[plot.area === 'east' ? 4 + seed % 2 : seed % 4].car;
  const h0 = headingOf(pick.quat);
  const from = plot.from || [pick.pos.x + 55 * Math.sin(h0), pick.pos.z + 55 * Math.cos(h0)];
  let place = course(from, plot, rnd), line, driver, memo;
  function follow(p) {
    place = p;
    line = racingLine(p, false);
    driver = createDriver(player, followLine(line, speedPlan(line, spec, 'street', level === 'hard' ? .88 : level === 'easy' ? .56 : .72)), { level, feel: 'street', seed });
    memo = null;
  }
  const [a, b] = [place.centerline[0], place.centerline[3]];
  const player = createCar(spec, { pos: { x: a.x, y: city.heightAt(a.x, a.z) + .63, z: a.z }, heading: Math.atan2(b.x - a.x, b.z - a.z) });
  const cops = createPolice(city, player);
  follow(place);

  const r = {
    stars, outcome: 'free', end: seconds, first: null, max: 0, chase: 0, pack: 0, near: [], ahead: 0, close: 0, threat: 0,
    stuck: 0, resets: 0, seen: 0, walls: 0, bumps: 0, off: 0, offTime: 0, spawns: 0, spawnSeen: 0, spawnClose: Infinity, near2: 0, turning: 0,
    costs: [], playerResets: 0, rams: 0, topMph: 0,
  };
  const was = new Map(), touches = new Set(), stuckFor = new Map(), rammed = new Set();
  let forced = false;
  for (let i = 0; i < seconds * 60; i++) {
    const t = i * dt;
    city.update(dt);
    // the player
    let input = { handbrake: false, throttle: 0, brake: 1, steer: 0, feel: 'street' };
    if (t < stopAt) {
      memo = driver.target.locate(player);
      if (memo.s > line.length - 30) { follow(course([player.pos.x, player.pos.z], plot, rnd)); memo = driver.target.locate(player); }
      const others = [];
      for (const u of cops.units) {
        if (u.dist > 60) continue;
        const o = locate(line, u.car.pos, memo), gap = o.s - memo.s;
        if (Math.abs(o.lat) < 9 && Math.abs(gap) < 60) others.push({ gap, lat: o.lat, V: Math.max(0, u.car.vel.x * line.dx[o.i] + u.car.vel.z * line.dz[o.i]) });
      }
      input = driver.drive(place, dt, others);
    } else if (Math.hypot(player.vel.x, player.vel.z) < 1) input = { handbrake: true, feel: 'street' };
    step(player, input, city, dt);
    city.contain(player);
    if (driver.lost) { resetCar(player, city); driver.recovered(); r.playerResets++; follow(course([player.pos.x, player.pos.z], plot, rnd)); }

    // the police
    was.clear();
    for (const u of cops.units) was.set(u.id, { x: u.car.pos.x, z: u.car.pos.z, dist: u.dist });
    const count = cops.units.length;
    const t0 = performance.now();
    cops.step(dt);
    r.costs.push(performance.now() - t0);

    const h = headingOf(player.quat), fx = Math.sin(h), fz = Math.cos(h);
    const front = p => (p.x - player.pos.x) * fx + (p.z - player.pos.z) * fz;
    const V = Math.hypot(player.vel.x, player.vel.z);
    r.topMph = Math.max(r.topMph, V / .44704);
    // If speeding has not been seen by now, call the chase in anyway so every run measures one.
    if (!forced && (cops.heat.level || t >= 4)) { cops.heat.level = Math.max(stars, 1); forced = true; r.first = t; }
    const heat = cops.heat.level;
    r.max = Math.max(r.max, cops.heat.level);
    for (const u of cops.units) {
      const p = u.car.pos, old = was.get(u.id), ahead = front(p), d = dist(p, player.pos);
      if (!old) { r.spawns++; r.spawnClose = Math.min(r.spawnClose, d); if (d < 120 && ahead > 0) r.spawnSeen++; continue; }
      if (Math.hypot(p.x - old.x, p.z - old.z) > 4) { r.resets++; if ((old.dist < 120 && front(old) > 0) || (d < 120 && ahead > 0)) r.seen++; continue; }
      const speed = Math.hypot(u.car.vel.x, u.car.vel.z);
      if ((hits.get(u.car) || 0) > 3) r.walls++;
      if (heat) { r.offTime += dt; if (city.nearest(p.x, p.z).edge > .8) r.off += dt; }
      const s = u.pursuing && speed < 1 && u.dist > 12 ? (stuckFor.get(u.id) || 0) + dt : 0;
      if (s >= 3 && s - dt < 3) r.stuck++;
      stuckFor.set(u.id, s);
      // turning round: a nearby pursuer pointing away from the player
      if (u.pursuing && u.dist < 150) {
        const yaw = headingOf(u.car.quat);
        r.near2 += dt;
        if ((player.pos.x - p.x) * Math.sin(yaw) + (player.pos.z - p.z) * Math.cos(yaw) < -.6 * d) r.turning += dt;
      }
      const contact = touching(u.car, player);
      if (contact && !rammed.has(u.id) && heat) r.rams++;
      contact ? rammed.add(u.id) : rammed.delete(u.id);
    }
    for (const u of cops.units) for (const v of cops.units) if (u.id < v.id) {
      const k = u.id + '-' + v.id, on = touching(u.car, v.car);
      if (on && !touches.has(k)) r.bumps++;
      on ? touches.add(k) : touches.delete(k);
    }
    if (heat) {
      r.chase += dt;
      if (i % 30 === 0) r.near.push(cops.nearest);
      if (heat >= 3 && V > 8) {
        r.threat += dt;
        r.pack += dt * cops.units.filter(u => u.pursuing && u.dist < 200).length;
        const pack = cops.units.filter(u => u.pursuing && u.dist < 100);
        if (pack.some(u => front(u.car.pos) > 8)) r.ahead += dt;
        if (pack.filter(u => u.dist < 60).length >= 2) r.close += dt;
      }
    }
    if (cops.heat.busted) { r.outcome = 'busted'; r.end = t; break; }
    if (cops.message === 'Escaped') { r.outcome = 'escaped'; r.end = t; break; }
  }
  if (r.outcome === 'free' && cops.heat.level) r.outcome = 'chasing';
  return r;
}

const median = list => list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : NaN;
const n = (v, d = 0) => v === null || !Number.isFinite(v) ? '-' : v.toFixed(d);

export const RUNS = [
  ['downtown hard', { level: 'hard' }],
  ['downtown medium', {}],
  ['downtown easy', { level: 'easy' }],
  ['weaving', { short: 180 }],
  ['stops at 12 s', { stopAt: 12 }],
  ['east end', { area: 'east' }],
  ['underpass', { from: [560, 90], via: [[1100, -124], [560, 90]] }],
  ['rail crossings', { from: [1182, 94], via: [[600, 60], [1500, 310], [932, -288]] }],
  ['svj maxed', { car: 'svj', level: 'hard', area: 'all' }],
  ['kaze all map', { level: 'hard', area: 'all' }],
];

function runs(all) {
  console.log('run             | end      s | stars | 1st s | near med m | ahead% | boxed% | stuck | resets(seen) | walls | cop bumps | off road% | rams | spawns(seen,min m) | top mph | faces away%');
  for (const [name, o] of RUNS) {
    const r = chaseRun({ seed: 3, stars: 3, ...o });
    all.push(...r.costs);
    console.log([name.padEnd(15), (r.outcome.padEnd(7) + n(r.end).padStart(4)), String(r.max).padStart(5), n(r.first, 1).padStart(5), n(median(r.near)).padStart(10),
      n(100 * r.ahead / r.threat).padStart(6), n(100 * r.close / r.threat).padStart(6), String(r.stuck).padStart(5), `${r.resets}(${r.seen})`.padStart(12), String(r.walls).padStart(5),
      String(r.bumps).padStart(9), n(100 * r.off / r.offTime, 1).padStart(9), String(r.rams).padStart(4), `${r.spawns}(${r.spawnSeen},${n(r.spawnClose)})`.padStart(18), n(r.topMph).padStart(7), n(100 * r.turning / r.near2).padStart(5)].join(' | '));
  }
}

// Parked off the street behind something, where a cop may not reach: does the chase ever end?
function parked(seeds) {
  const rnd = random(99), tally = {};
  for (let k = 0; k < seeds; k++) {
    let p;
    do { p = somewhere(rnd, AREAS.downtown); p = [p[0] + 40 * rnd() - 20, p[1] + 40 * rnd() - 20]; } while (city.nearest(...p).edge < 3);
    const player = createCar(CARS.kaze, { pos: { x: p[0], y: city.heightAt(...p) + .63, z: p[1] }, heading: rnd() * 6 });
    city.contain(player); // out of any building, as the game would
    const cops = createPolice(city, player);
    cops.heat.level = 1;
    let end = 'still chasing at 180 s';
    for (let i = 0; i < 180 * 60; i++) {
      city.update(dt); step(player, { handbrake: true, feel: 'street' }, city, dt); city.contain(player); cops.step(dt);
      if (cops.heat.busted) { end = 'busted'; break; }
      if (!cops.heat.level) { end = 'escaped'; break; }
    }
    tally[end] = (tally[end] || 0) + 1;
  }
  console.log('\nparked off the street:', JSON.stringify(tally));
}

// Step cost with all eight cars on the chase.
function cost() {
  const list = [];
  for (let s = 1; s <= 6; s++) list.push(...chaseRun({ seed: s, stars: 5, level: 'hard', area: 'all', seconds: 120 }).costs.slice(120));
  list.sort((a, b) => a - b);
  const at = q => list[Math.floor(q * (list.length - 1))].toFixed(2);
  console.log(`\n5 stars, 8 cars, ms a step: mean ${(list.reduce((a, b) => a + b, 0) / list.length).toFixed(2)}, 99% ${at(.99)}, 99.9% ${at(.999)}, worst ${at(1)} (${list.length} steps)`);
}

function levels(seeds, all) {
  console.log('\ndriver       | stars | escaped | busted | chasing at 150 s | median escape s | ahead% | boxed% | cops in 200 m | rams/min | reached 5 | stuck | seen resets | seen spawns | walls/min');
  for (const [name, o] of [['normal kaze', {}], ['good kaze', { level: 'hard' }], ['good svj max', { level: 'hard', car: 'svj' }], ['weaving kaze', { level: 'hard', short: 180 }]]) {
    for (let stars = 1; stars <= 5; stars++) {
      const list = [];
      for (let s = 1; s <= seeds; s++) list.push(chaseRun({ ...o, seed: s, stars, seconds: 150, area: 'all' }));
      for (const r of list) all.push(...r.costs);
      const share = k => list.filter(r => r.outcome === k).length, sum = k => list.reduce((a, r) => a + r[k], 0);
      console.log([name.padEnd(12), String(stars).padStart(5), String(share('escaped')).padStart(7), String(share('busted')).padStart(6), String(share('chasing')).padStart(16),
        n(median(list.filter(r => r.outcome === 'escaped').map(r => r.end))).padStart(15), n(100 * sum('ahead') / sum('threat')).padStart(6), n(100 * sum('close') / sum('threat')).padStart(6),
        n(sum('pack') / sum('threat'), 1).padStart(13), n(60 * sum('rams') / sum('chase'), 1).padStart(8), String(list.filter(r => r.max === 5).length).padStart(9), String(sum('stuck')).padStart(5),
        String(sum('seen')).padStart(11), String(sum('spawnSeen')).padStart(11), n(60 * sum('walls') / sum('chase'), 2).padStart(9)].join(' | '));
    }
  }
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const what = process.argv[2] || 'all', seeds = +process.argv[3] || 8, costs = [];
  if (what === 'all' || what === 'runs') runs(costs);
  if (what === 'all' || what === 'levels') levels(seeds, costs);
  if (what === 'all' || what === 'parked') { parked(30); cost(); }
  if (!costs.length) process.exit();
  costs.sort((a, b) => a - b);
  const at = q => costs[Math.floor(q * (costs.length - 1))].toFixed(2);
  console.log(`\npolice step ms: p99.99 ${at(.9999)}, mean ${(costs.reduce((a, b) => a + b, 0) / costs.length).toFixed(2)}, 99.9% ${at(.999)}, worst ${at(1)} (${costs.length} steps)`);
}
