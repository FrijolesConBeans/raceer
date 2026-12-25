// The Houston career: parts change the driving, money can't be made from nothing, saves survive, and whole careers play through at the pace agreed in CAREER.md.
import assert from 'node:assert/strict';
import { createStreetCareer, createBounty, tuned, STARTERS } from '../career/street.js';
import { CAR_PRICES, CAR_LEVELS, PART_LIST, EVENTS } from '../career/street-catalog.js';
import { power, classOf } from '../career/index.js';
import { createCar, step } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { createRace, LEVELS } from '../race/ai.js';
import { racingLine, estimate } from '../race/line.js';
import { createEastEnd } from '../places/east-end-city.js';
import { STREET_RACES, DRIFTS } from '../../data/houston-races.js';
import { DEFAULT_LOOK, PLATE_PRICE } from '../cars/custom-options.js';

const DT = 1 / 60, KEYS = Object.keys(PART_LIST);
const box = (start = null) => { let s = JSON.stringify(start); return { get: () => JSON.parse(s), set: o => { s = JSON.stringify(o); }, raw: () => s }; };

// ---- every part and tier changes how the car really drives, in the feel Houston is driven in
const flat = { surfaceAt: () => 'tarmac', heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }), nearest: () => ({ i: 0 }), centerline: [{ x: 0, y: 0, z: 0, dirX: 0, dirZ: 1 }] };
const go = c => Math.hypot(c.vel.x, c.vel.z), drive = (c, inp) => step(c, { gamepad: true, feel: 'street', ...inp }, flat, DT);
function settle(spec, v = 0) {
  const c = createCar(spec, { pos: { x: 0, y: .63, z: 0 }, heading: 0 });
  for (let i = 0; i < 60; i++) drive(c, {});
  if (v) { c.vel.z = v; c._g = 3; for (const w of c.wheels) w.omega = v / spec.wheelRadius; }
  return c;
}
const sprint = spec => { const c = settle(spec); let t = 0; for (; go(c) < 40 && t < 40; t += DT) drive(c, { throttle: 1 }); return t; };
const stop = (spec, pedal) => { const c = settle(spec, 28), z = c.pos.z; for (let i = 0; i < 900 && go(c) > .5; i++) drive(c, { brake: pedal }); return c.pos.z - z; };
function corner(spec) {
  const c = settle(spec, 20); let g = 0, slip = 0, roll = 0;
  for (let i = 0; i < 240; i++) {
    drive(c, { steer: 1, throttle: Math.max(0, Math.min(1, .2 + (20 - go(c)) * .3)) });
    if (i > 150) { g += Math.abs(c.angVel.y) * go(c) / 9.81 / 89; roll += Math.abs(2 * (c.quat.x * c.quat.y + c.quat.w * c.quat.z)) / 89; slip = Math.max(slip, Math.abs(c.wheels[2].slipAngle)); }
  }
  return { g, slip, roll };
}
const ride = spec => { const c = settle(spec); return c.pos.y; };
const all = tier => Object.fromEntries(KEYS.map(k => [k, tier]));

assert.deepEqual(KEYS, ['engine', 'turbo', 'gearbox', 'tyres', 'brakes', 'suspension', 'weight', 'nitrous']);
for (const id in CARS) {
  if (id === 'kaze') continue; // the same numbers as the 350Z
  const base = CARS[id], before = JSON.stringify(base), measure = { engine: sprint, turbo: sprint, gearbox: sprint, weight: sprint, tyres: s => -corner(s).g, brakes: s => stop(s, .5), suspension: s => corner(s).roll };
  const stock = tuned(id); assert(!stock.nitrous && stock.torque === base.torque && stock.id === id);
  for (const key in measure) {
    let last = measure[key](stock);
    for (let t = 1; t <= 3; t++) { const now = measure[key](tuned(id, { [key]: t })); assert(now < last, `${id} ${key} tier ${t}: ${last} -> ${now}`); last = now; }
  }
  const full = tuned(id, all(3)), a = corner(stock), b = corner(full);
  for (const key of KEYS) { // no single part makes it hard to drive
    const one = tuned(id, { [key]: 3 });
    assert(sprint(one) < sprint(stock) + .1 && stop(one, 1) < stop(stock, 1) + .5, `${id} ${key}: no slower and stops as well`);
    assert(corner(one).slip < .3 && corner(one).g > a.g * .97 && Math.abs(ride(one) - ride(stock)) < .012, `${id} ${key}: holds a corner and sits level`);
  }
  assert(sprint(full) < sprint(stock) * .9, id + ' fully built is quicker');
  assert(stop(full, 1) < stop(stock, 1) * .96, id + ' fully built stops shorter');
  assert(b.g > a.g * 1.04 && b.slip < .3, `${id} fully built corners: ${a.g} -> ${b.g}, slip ${b.slip}`);
  assert(Math.abs(ride(full) - ride(stock)) < .012, `${id} sits level: ${ride(full) - ride(stock)}`);
  assert(power(tuned(id, { turbo: 3 })) > power(stock) * 1.1);
  assert.equal(JSON.stringify(base), before, 'the stock car is untouched');
}
for (let t = 1; t <= 3; t++) {
  const n = tuned('gt', { nitrous: t }).nitrous, was = tuned('gt', { nitrous: t - 1 }).nitrous || { tank: 0, push: 0, refill: 1e9 };
  assert(n.tank > was.tank && n.push > was.push && n.refill < was.refill);
}
{ const s = tuned('svj', all(3)); assert(s.own.street.Iyy < CARS.svj.own.street.Iyy, 'the SVJ street numbers lose weight too'); }
console.log('parts passed');

// ---- the computer can race a fully built car round Houston
const city = createEastEnd();
{
  const R = createRace(city.route('congress'), { cars: [tuned('svj', all(3)), tuned('kaze', all(3))], level: 'hard' });
  let jumps = 0;
  while (R.rivals.some(r => !r.run.finished) && R.time < 160) {
    const was = R.rivals.map(r => ({ ...r.car.pos })); R.step(DT);
    R.rivals.forEach((r, i) => { if (Math.hypot(r.car.pos.x - was[i].x, r.car.pos.z - was[i].z) > 3) jumps++; });
  }
  assert(R.rivals.every(r => r.run.finished), 'both finish'); assert(jumps <= 1, 'resets ' + jumps);
  console.log('fully built race passed:', R.rivals.map(r => `${r.id} ${r.finish.toFixed(1)} s`).join(', '));
}

// ---- screen numbers
{
  const C = createStreetCareer({ store: box() });
  const s = C.stats(CARS.gt), big = C.stats(tuned('gt', all(3)));
  assert(s.zero60 > 3.5 && s.zero60 < 7 && s.topSpeed > 130 && s.topSpeed < 200 && s.power > 270 && s.power < 340 && s.weight > 2900 && s.weight < 3300, JSON.stringify(s));
  assert(big.zero60 < s.zero60 && big.topSpeed >= s.topSpeed && big.power > s.power && big.weight < s.weight && big.grip > s.grip && big.braking > s.braking && big.rating > s.rating);
  const svj = C.stats(CARS.svj); assert(svj.zero60 < 3.5 && svj.topSpeed > 180 && svj.cls === 'S', JSON.stringify(svj));
  let t = performance.now(); for (let i = 0; i < 100; i++) C.stats(tuned('gt', all(3))); const each = (performance.now() - t) / 100;
  assert(each < 2, 'cached stats ' + each);
  t = performance.now(); for (const id in CARS) C.stats(tuned(id, { engine: 1 })); const fresh = (performance.now() - t) / 8;
  console.log(`stats: 350Z ${s.zero60} s ${s.topSpeed} mph, SVJ ${svj.zero60} s ${svj.topSpeed} mph, first call ${fresh.toFixed(1)} ms`);
}

// ---- the events
{
  assert(EVENTS.length >= 30 && EVENTS.length <= 45, 'events ' + EVENTS.length);
  assert.equal(new Set(EVENTS.map(e => e.id)).size, EVENTS.length); assert.equal(new Set(EVENTS.map(e => e.name)).size, EVENTS.length);
  const used = new Set();
  for (const e of EVENTS) {
    assert(e.level >= 1 && e.level <= 20 && e.pay.cash.length && e.pay.rep.length, e.id);
    if (e.kind === 'race') { assert(STREET_RACES[e.route] && LEVELS[e.skill] && e.rivals.length >= 3, e.id); assert.equal(e.laps > 1, !STREET_RACES[e.route].open, e.id); for (const r of e.rivals) {
        assert(CARS[r.car] && Object.keys(r.parts).every(k => PART_LIST[k]));
        const rank = c => 'CBAS'.indexOf(c), mine = rank(classOf(tuned(r.car, r.parts))); // rivals keep to the event's own class rule
        assert(!(e.rules.most && mine > rank(e.rules.most)) && !(e.rules.least && mine < rank(e.rules.least)), e.id + ' rival class ' + r.car);
      }
      used.add(e.route); }
    else if (e.kind === 'drift') assert(DRIFTS[e.route] && e.target.bronze < e.target.silver && e.target.silver < e.target.gold, e.id);
    else assert(e.kind === 'pursuit' && e.target >= 1 && e.target <= 5, e.id);
  }
  assert.equal(used.size, Object.keys(STREET_RACES).length, 'every street race is used');
  assert(EVENTS.filter(e => e.level === 1).every(e => e.kind !== 'race' || e.rivals.every(r => STARTERS.includes(r.car))), 'the first races are starter cars');
}

// ---- the rules
{
  const disk = box(), C = createStreetCareer({ store: disk });
  assert(!C.started && C.car === null && C.cars.length === 0);
  for (const r of [C.buyCar('c5'), C.sellCar('gt'), C.choose('gt'), C.buyPart('engine', 1), C.fitPart('engine', 0), C.buyLook('paint', 'chalk'), C.canEnter(EVENTS[0].id), C.finish(EVENTS[0].id, { place: 1 }), C.begin('svj')]) assert(!r.ok && r.why, JSON.stringify(r));
  assert(C.begin('suzume').ok && !C.begin('gt').ok && C.car === 'suzume' && C.level === 1 && C.money > 0);
  assert.equal(C.stock().length, 8); assert.deepEqual(C.stock().map(c => c.price), C.stock().map(c => c.price).sort((a, b) => a - b));
  assert(!C.buyCar('svj').ok && !C.buyCar('suzume').ok && !C.buyCar('nope').ok && !C.sellCar('suzume').ok, 'not the last car');
  assert(!C.finish('nope', {}).ok && !C.canEnter('nope').ok && !C.buyPart('wings', 1).ok && !C.buyPart('engine', 4).ok && !C.fitPart('engine', 1).ok);
  assert(!C.buyPart('engine', 3).ok, 'race parts need a level');

  const first = EVENTS.find(e => e.level === 1 && e.kind === 'race'), money = C.money;
  const a = C.finish(first.id, { place: 1, clean: true }); assert(a.ok && a.better && a.total === a.lines.reduce((s, l) => s + l.amount, 0) && C.money === money + a.total && C.rep === a.rep && a.lines.length === 2);
  const again = C.finish(first.id, { place: 1, clean: true }); assert(again.total > 0 && again.total < a.total && !again.better, 'a repeat pays less');
  assert(C.finish(first.id, { place: first.rivals.length + 1 }).total > 0, 'last place pays a little');
  assert.equal(C.finish(first.id, {}).total, 0, 'not finishing pays nothing');
  const seen = C.events().find(e => e.id === first.id); assert(seen.done && seen.best === 1 && seen.open);

  assert(C.buyPart('engine', 1).ok); const after = C.money;
  assert(C.fitPart('engine', 0).ok && C.spec().torque === CARS.suzume.torque && C.buyPart('engine', 1).ok && C.money === after, 'refitting is free');
  const parts = C.parts('suzume'), eng = parts.find(p => p.key === 'engine');
  assert(parts.length === 8 && eng.tier === 1 && eng.owned.includes(1) && eng.tiers.length === 4 && eng.tiers[1].price === 0 && eng.tiers[2].spec.torque > eng.tiers[1].spec.torque && eng.name && eng.about);

  assert.deepEqual(C.look(), DEFAULT_LOOK); assert(C.lookPrice('paint', 'chalk') === 600 && !C.ownsLook('paint', 'chalk'));
  let was = C.money; assert(C.buyLook('paint', 'chalk').ok && C.money === was - 600 && C.look().paint === 'chalk' && C.lookPrice('paint', 'chalk') === 0);
  was = C.money; assert(C.buyLook('paint', 'stock').ok && C.buyLook('paint', 'chalk').ok && C.money === was);
  assert(!C.buyLook('paint', 'ice').ok && !C.buyLook('paint', 'nope').ok && !C.buyLook('wings', 'gt').ok && !C.buyLook('plate', 'NO<b>').ok && !C.buyLook('plate', 'TOOLONGPLATE').ok);
  assert(C.buyLook('plate', 'htx 713').ok && C.money === was - PLATE_PRICE && C.look().plate === 'HTX 713'); assert(C.buyLook('plate', 'HTX 713').ok && C.money === was - PLATE_PRICE, 'the same plate is free');
  assert(C.buyLook('plate', '').ok && C.money === was - PLATE_PRICE);

  // A save comes back as it was.
  const B = createStreetCareer({ store: disk });
  assert.deepEqual([B.money, B.rep, B.car, B.cars, B.look(), B.spec().torque], [C.money, C.rep, C.car, C.cars, C.look(), C.spec().torque]);
  C.reset(); assert(!C.started && createStreetCareer({ store: disk }).started === false);
}

// ---- bad and old saves
{
  const good = () => { const d = box(), C = createStreetCareer({ store: d }); C.begin('gt'); C.buyLook('plate', 'GUS'); return d.get(); };
  for (const junk of [null, 5, 'x', [], {}, { v: 1 }, { v: 1, cars: 5 }, { v: 1, cars: { ufo: {} }, car: 'ufo' }]) { const C = createStreetCareer({ store: box(junk) }); assert(!C.started && C.begin('kaze').ok, JSON.stringify(junk)); }
  const s = good(); s.money = 'lots'; s.car = 'ufo'; s.rep = -4; s.events = { nope: 3, [EVENTS[0].id]: null }; s.cars.gt.parts = { engine: 'x', tyres: { fitted: 9, owned: null } }; s.cars.gt.looks = { paint: 'nope', plate: 7 };
  const C = createStreetCareer({ store: box(s) });
  assert(C.started && C.car === 'gt' && Number.isFinite(C.money) && C.rep === 0 && C.look().paint === 'stock' && C.spec().torque === CARS.gt.torque && C.events().length === EVENTS.length);
  const half = good(); delete half.cars.gt.looks; delete half.events; assert(createStreetCareer({ store: box(half) }).money === half.money);
  // Storage that fails to read must not be written over, and storage that fails to write must not crash.
  let writes = 0; const locked = createStreetCareer({ store: { get() { throw new Error('blocked'); }, set() { writes++; } } }); assert(locked.begin('gt').ok && writes === 0);
  const full = createStreetCareer({ store: { get: () => null, set() { throw new Error('full'); } } }); assert(full.begin('gt').ok && full.buyLook('plate', 'A').ok);
  const newer = box({ v: 9, money: 5e6 }), N = createStreetCareer({ store: newer }); N.begin('gt'); assert.equal(newer.get().money, 5e6, 'a newer save is left alone');
  const rally = new Map([['dusk.career', 'keep']]); globalThis.localStorage = { getItem: k => rally.get(k) ?? null, setItem: (k, v) => rally.set(k, v) };
  const L = createStreetCareer(); L.begin('kaze'); assert(rally.has('dusk.street') && rally.get('dusk.career') === 'keep'); assert(createStreetCareer().started); delete globalThis.localStorage;
}

// ---- no money from nothing: whatever you buy, sell and refit, cash plus what your cars would sell for never goes up
{
  let n = 7; const rnd = () => (n = n * 16807 % 2147483647) / 2147483647, pick = a => a[rnd() * a.length | 0];
  for (let run = 0; run < 30; run++) {
    const C = createStreetCareer({ store: box({ v: 1, started: true, money: 2e6, rep: 1e7, car: 'gt', order: ['gt'], cars: { gt: { paid: 0 } }, events: {} }) });
    const worth = () => C.money + C.cars.reduce((s, id) => s + C.sellPrice(id), 0); let top = worth();
    for (let i = 0; i < 300; i++) {
      const id = pick(Object.keys(CARS)), key = pick(KEYS), tier = rnd() * 4 | 0;
      pick([() => C.buyCar(id), () => C.sellCar(id), () => C.choose(id), () => C.buyPart(key, tier, id), () => C.fitPart(key, tier, id), () => C.buyLook('paint', pick(['stock', 'chalk', 'ice']), id), () => C.buyLook('plate', pick(['', 'A', 'B']), id), () => { C.bounty.update(1, { level: 0, speed: 30 }); C.bounty.escaped(); }])();
      assert(worth() <= top && C.money >= 0 && C.cars.length >= 1 && C.cars.includes(C.car), `run ${run} step ${i}`); top = worth();
    }
  }
}

// ---- the police bounty
{
  const b = createBounty({ cash: () => 100000 }), run = (s, o) => { for (let i = 0; i < s * 60; i++) b.update(DT, o); };
  run(60, { level: 0, speed: 40 }); assert.equal(b.amount, 0, 'no chase, no bounty');
  run(60, { level: 3, speed: 0, near: 5 }); run(60, { level: 3, speed: 5, near: 5 }); assert.equal(b.amount, 0, 'standing or crawling earns nothing');
  run(10, { level: 1, speed: 25, near: 80 }); const one = b.amount; assert(one > 0); b.clear(); assert.equal(b.amount, 0);
  run(10, { level: 3, speed: 25, near: 80 }); const three = b.amount; assert(three > one * 2); b.clear(); run(10, { level: 3, speed: 25, near: 10 }); assert(b.amount > three, 'close calls pay more');
  const got = b.escaped(); assert(got.amount > 0 && got.rep > 0 && b.amount === 0);
  run(10, { level: 5, speed: 30, near: 10 }); run(1, { level: 0, speed: 0 }); const lost = b.amount, bust = b.busted(); assert(bust.lost === lost && bust.fine > 0 && bust.fine <= 5000 && b.amount === 0);
  const poor = createBounty({ cash: () => 0 }); poor.update(1, { level: 5, speed: 30 }); assert.equal(poor.busted().fine, 0);
  const C = createStreetCareer({ store: box() }); C.begin('gt'); const cash = C.money;
  for (let i = 0; i < 600; i++) C.bounty.update(DT, { level: 2, speed: 30, near: 20 }); const paid = C.bounty.escaped(); assert(C.money === cash + paid.amount && C.rep === paid.rep);
  for (let i = 0; i < 6000; i++) C.bounty.update(DT, { level: 5, speed: 30, near: 20 }); const fine = C.bounty.busted().fine; assert(C.money === cash + paid.amount - fine && C.money >= 0);
}
console.log('rules passed');

// ---- whole careers. A race is the time the player's car needs on that road at their skill against the rivals' cars, with good days and bad ones.
const lines = {}; const line = id => lines[id] ||= racingLine(city.route(id), !STREET_RACES[id].open);
const times = new Map(), time = (route, spec, nerve, laps) => { const k = `${route}|${spec.id}|${spec.torque}|${spec.mass}|${spec.mu[0]}|${spec.eff}|${nerve.toFixed(2)}|${laps}`; let t = times.get(k); if (!t) times.set(k, t = estimate(line(route), spec, 'street', nerve, laps)); return t; };
const rivals = new Map(), rival = r => { const k = r.car + JSON.stringify(r.parts); if (!rivals.has(k)) rivals.set(k, tuned(r.car, r.parts)); return rivals.get(k); };
const LADDER = ['c5', 'a80', 'm4', 'tsubame', 'svj'];

function play({ skill, drift, seed, most = 320 }) {
  let s = seed; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, bell = () => (rnd() + rnd() + rnd() - 1.5) / .75;
  const C = createStreetCareer({ store: box() }), at = {}, tries = {}; let n = 0, police = 0, fines = 0, chases = 0; C.begin(STARTERS[seed % 3]);
  // Parts to fit so the car gets into the event: all you own, then take off until the class fits.
  const ready = e => {
    for (const id of [...C.cars].sort((a, b) => CAR_PRICES[b] - CAR_PRICES[a])) {
      C.choose(id);
      for (const p of C.parts(id)) C.fitPart(p.key, Math.max(...p.owned), id);
      for (const key of ['turbo', 'engine', 'weight', 'tyres']) for (let t = C.parts(id).find(p => p.key === key).tier - 1; t >= 0 && !C.canEnter(e.id).ok && e.rules.most; t--) C.fitPart(key, C.parts(id).find(p => p.key === key).owned.filter(x => x <= t).pop(), id);
      if (C.canEnter(e.id).ok) return true;
    }
    return false;
  };
  while (n < most) {
    const open = EVENTS.filter(e => e.level <= C.level && ready(e)); assert(open.length, 'always something to enter');
    // New events first, then the best paying ones not yet won, a few goes each.
    const worth = e => e.pay.cash[0], fresh = open.filter(e => !tries[e.id]), unwon = open.filter(e => !C.events().find(x => x.id === e.id).done && tries[e.id] < 3).sort((a, b) => worth(b) - worth(a)), rich = [...open].sort((a, b) => worth(b) - worth(a));
    const e = fresh[0] || unwon[0] || rich[rnd() * Math.min(6, rich.length) | 0]; ready(e); tries[e.id] = (tries[e.id] || 0) + 1; n++;
    const car = C.spec(), clean = rnd() < .4;
    if (e.kind === 'race') {
      const t = time(e.route, car, Math.round(Math.max(.35, skill + .05 * bell()) * 50) / 50, e.laps) * (1 + Math.abs(bell()) * .02);
      const place = 1 + e.rivals.filter(r => time(e.route, rival(r), LEVELS[e.skill].nerve, e.laps) * (1 + .015 * bell()) < t).length;
      C.finish(e.id, { place, clean });
    } else if (e.kind === 'drift') C.finish(e.id, { score: Math.max(500, drift * (1 + .5 * bell())), clean });
    else C.finish(e.id, { escaped: rnd() < skill + .25 - .1 * e.target ? e.target : 0 });
    if (rnd() < .18) { // a modest chase now and then
      const stars = 1 + (rnd() * 3 | 0), before = C.money, seconds = 30 + rnd() * 60;
      for (let t = 0; t < seconds; t += .25) C.bounty.update(.25, { level: Math.min(stars, 1 + (t / 20 | 0)), speed: 28, near: rnd() < .3 ? 20 : 60 });
      if (rnd() < .2) fines += C.bounty.busted().fine; else police += C.bounty.escaped().amount;
      assert(C.money >= 0 && C.money >= before - 5000); chases++;
    }
    // Buy the next car when there is money and level for it; spare cash goes into parts for the best car.
    for (const id of LADDER) if (!at[id] && C.buyCar(id).ok) at[id] = n;
    const next = LADDER.find(id => !at[id]), best = [...C.cars].sort((a, b) => CAR_PRICES[b] - CAR_PRICES[a])[0];
    const offers = C.parts(best).flatMap(p => p.tiers.filter(t => t.ok && t.tier === Math.max(...p.owned) + 1).map(t => ({ ...t, key: p.key }))).sort((a, b) => a.price - b.price);
    if (offers[0] && offers[0].price <= C.money * (next ? .2 : 1)) C.buyPart(offers[0].key, offers[0].tier, best);
    if (at.svj && EVENTS.every(x => tries[x.id])) break;
  }
  const done = C.events().filter(e => e.done).length;
  return { n, ...at, level: C.level, done, police, fines, chases, left: C.money };
}
const show = (who, r) => console.log(who.padEnd(10), JSON.stringify(r)), mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const average = [1, 2, 3].map(k => play({ skill: .69, drift: 24000, seed: k * 7717 })); average.forEach((r, i) => show('average ' + (i + 1), r));
const good = play({ skill: .86, drift: 60000, seed: 99 }), beginner = play({ skill: .52, drift: 9000, seed: 5 }); show('good', good); show('beginner', beginner);
for (const r of average) {
  const second = Math.min(...LADDER.map(id => r[id] || Infinity)); assert(second >= 10 && second <= 13, 'second car after ' + second);
  assert(r.svj && LADDER.every(id => r[id] <= r.svj), 'the SVJ comes last'); assert(r.n >= 90 && r.n <= 140, 'the ladder is ' + r.n + ' events');
  assert(r.done >= EVENTS.length * .6 && r.police > 0, `won ${r.done}, police ${r.police}`);
}
assert(good.svj && good.n < mid(average.map(r => r.n)), 'a good player is quicker');
assert(beginner.svj && beginner.level >= CAR_LEVELS.svj && beginner.n < 300, 'a beginner also gets through: ' + beginner.n);
console.log(`street career passed: second car after ${mid(average.map(r => r.c5))} events, ladder ${mid(average.map(r => r.n))}, good ${good.n}, beginner ${beginner.n}`);
