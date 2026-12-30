// The Houston career: parts change the driving, money can't be made from nothing, saves survive, and whole careers play through at the pace agreed in CAREER.md.
import assert from 'node:assert/strict';
import { createStreetCareer, createBounty, tuned, STARTERS } from '../career/street.js';
import { CAR_PRICES, CAR_LEVELS, PART_LIST, EVENTS } from '../career/street-catalog.js';
import { power, classOf } from '../career/index.js';
import { createCar, step } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { houstonCar } from '../drive/houston.js';
import { atBoost } from '../career/build.js';
import { partProblem } from '../career/swaps.js';
import { createRace, LEVELS } from '../race/ai.js';
import { play, AVERAGE, LADDER } from '../tools/career-sim.mjs';
import { createEastEnd } from '../places/east-end-city.js';
import { STREET_RACES, DRIFTS } from '../../data/houston-races.js';
import { DEFAULT_LOOK, LOOKS_FOR_SALE, PLATE_PRICE } from '../cars/custom-options.js';

const DT = 1 / 60, KEYS = Object.keys(PART_LIST);
const box = (start = null) => { let s = JSON.stringify(start); return { get: () => JSON.parse(s), set: o => { s = JSON.stringify(o); }, raw: () => s }; };

// ---- every part and tier changes how the car really drives, in the feel Houston is driven in
const flat = { surfaceAt: () => 'tarmac', heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }), nearest: () => ({ i: 0 }), centerline: [{ x: 0, y: 0, z: 0, dirX: 0, dirZ: 1 }] };
const go = c => Math.hypot(c.vel.x, c.vel.z), drive = (c, inp) => step(c, { gamepad: true, feel: 'houston', assists: { tcs: true, abs: true }, ...inp }, flat, DT);
function settle(spec, v = 0) {
  const c = createCar(spec, { pos: { x: 0, y: .63, z: 0 }, heading: 0 });
  for (let i = 0; i < 60; i++) drive(c, {});
  if (v) { c.vel.z = v; c._g = 3; for (const w of c.wheels) w.omega = v / spec.wheelRadius; }
  return c;
}
const sprint = spec => { const c = settle(spec); let t = 0; for (; go(c) < 40 && t < 40; t += DT) drive(c, { throttle: 1 }); return t; };
const roll = (spec, a = 16, b = 38) => { const c = settle(spec); c.vel.z = a; for (const w of c.wheels) w.omega = a / spec.wheelRadius; let t = 0; for (; go(c) < b && t < 40; t += DT) drive(c, { throttle: 1 }); return t; };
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

assert.deepEqual(KEYS, ['engine', 'turbo', 'blower', 'cam', 'gearbox', 'tyres', 'brakes', 'suspension', 'weight', 'nitrous']);
for (const id in CARS) {
  if (id === 'kaze') continue; // the same numbers as the 350Z
  const base = houstonCar(id), before = JSON.stringify(base), measure = { engine: sprint, turbo: sprint, blower: roll, gearbox: roll, weight: sprint, tyres: s => -corner(s).g, brakes: s => stop(s, .5), suspension: s => corner(s).roll };
  const stock = tuned(id); assert(!stock.nitrous && stock.torque === base.torque && stock.id === id);
  for (const key in measure) {
    if (partProblem(id, 'stock', key)) { assert.equal(JSON.stringify(tuned(id, { [key]: 3 })), JSON.stringify(stock), `${id} has no place for ${key}`); continue; }
    let last = measure[key](stock);
    for (let t = 1; t <= 3; t++) { const now = measure[key](tuned(id, { [key]: t })); assert(now < last || (key === 'gearbox' && now === last && t < 3), `${id} ${key} tier ${t}: ${last} -> ${now}`); last = now; } // a gear change can land on the same moment
  }
  const full = tuned(id, all(3)), a = corner(stock), b = corner(full);
  for (const key of KEYS) { // no single part makes it hard to drive
    const one = tuned(id, { [key]: 3 });
    assert(sprint(one) < sprint(stock) + .15 && stop(one, 1) < stop(stock, 1) + .7, `${id} ${key}: no slower and stops as well`);
    assert(corner(one).slip < .3 && corner(one).g > a.g * .97 && Math.abs(ride(one) - ride(stock)) < .012, `${id} ${key}: holds a corner and sits level`);
  }
  assert(sprint(full) < sprint(stock) * .9, id + ' fully built is quicker');
  assert(stop(full, 1) < stop(stock, 1) * .96, id + ' fully built stops shorter');
  assert(b.g > a.g * 1.04 && b.slip < .3, `${id} fully built corners: ${a.g} -> ${b.g}, slip ${b.slip}`);
  assert(Math.abs(ride(full) - ride(stock)) < .012, `${id} sits level: ${ride(full) - ride(stock)}`);
  assert(power(atBoost(tuned(id, { turbo: 3 }))) > power(stock) * 1.1);
  assert.equal(JSON.stringify(base), before, 'the stock car is untouched');
}
for (let t = 1; t <= 3; t++) {
  const n = tuned('gt', { nitrous: t }).nitrous, was = tuned('gt', { nitrous: t - 1 }).nitrous || { tank: 0, push: 0, refill: 1e9 };
  assert(n.tank > was.tank && n.push > was.push && n.refill < was.refill);
}
{ const s = tuned('svj', all(3)); assert(!s.own && s.front === CARS.svj.front && s.Iyy < CARS.svj.Iyy, 'the SVJ really drives its front wheels here, and loses weight all over'); }
console.log('parts passed');

// ---- the computer can race a fully built car round Houston
const city = createEastEnd();
{
  const R = createRace(city.route('congress'), { cars: [tuned('svj', all(3)), tuned('kaze', all(3))], level: 'hard', feel: 'houston' });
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
  const s = C.stats(houstonCar('gt')), big = C.stats(tuned('gt', all(3)));
  assert(s.zero60 > 3.5 && s.zero60 < 7 && s.topSpeed > 130 && s.topSpeed < 200 && s.power > 270 && s.power < 340 && s.weight > 2900 && s.weight < 3300, JSON.stringify(s));
  assert(big.zero60 < s.zero60 && big.power > s.power && big.weight < s.weight && big.grip > s.grip && big.braking > s.braking && big.rating > s.rating);
  const svj = C.stats(houstonCar('svj')); assert(svj.zero60 < 3.5 && svj.topSpeed > 180 && svj.cls === 'S', JSON.stringify(svj));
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
        const rank = c => 'CBAS'.indexOf(c), mine = rank(classOf(atBoost(tuned(r.car, r.parts)))); // rivals keep to the event's own class rule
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
  assert.equal(C.stock().length, 11); assert.deepEqual(C.stock().map(c => c.price), C.stock().map(c => c.price).sort((a, b) => a - b));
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
  assert(parts.length === 10 && eng.tier === 1 && eng.owned.includes(1) && eng.tiers.length === 4 && eng.tiers[1].price === 0 && eng.tiers[2].spec.torque > eng.tiers[1].spec.torque && eng.name && eng.about);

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

// ---- tires, suspension and differential: each works the moment it is fitted, in any mix (tests/builds.mjs drives them)
{
  const rich = { v: 1, started: true, money: 2e6, rep: 1e7, car: 'gt', order: ['gt'], cars: { gt: { paid: 0 } }, events: {} };
  const old = createStreetCareer({ store: box(rich) }); assert(old.setup().set === 'street' && old.sellPrice('gt') === 0, 'a car from an older save keeps its Street pieces, and they are worth nothing');
  const C = createStreetCareer({ store: box() }); C.begin('kaze'); const plain = JSON.stringify(C.spec());
  assert.equal(plain, JSON.stringify(tuned('kaze')), 'a stock car is just the car: nothing is held back for a missing set');
  assert(C.setup().sets[0].price <= C.money && C.buySet('street').ok && C.setup().set === 'street' && C.spec().mu[0] > CARS.kaze.mu[0], 'three pieces can be had from the start');
  assert(!C.buySet('grip').ok && !C.buySet('nope').ok && !C.buyPiece('wings', 'street').ok && !C.buyPiece('tires', 'drift').ok, 'levels and nonsense');
  const S = createStreetCareer({ store: box({ ...rich, cars: { gt: { paid: 0, setup: {} } } }) }), stock = JSON.stringify(S.spec());
  assert(S.setup().name === 'Stock' && S.feel() === 'houston');
  for (const kind of ['street', 'rally', 'drift', 'grip']) {
    const before = S.money, price = S.setup().sets.find(s => s.kind === kind).price; assert(S.buySet('stock').ok && JSON.stringify(S.spec()) === stock, 'back to stock is really stock'); let last = stock;
    for (const [i, key] of ['tires', 'springs', 'diff'].entries()) { assert(S.buyPiece(key, kind).ok); const now = JSON.stringify(S.spec()); assert(now !== last, `${kind} ${key} changes the car at once`); last = now; assert.equal(S.setup().set, i === 2 ? kind : null); assert.equal(S.feel(), 'houston'); }
    assert(S.money === before - price && S.buySet(kind).ok && S.money === before - price, 'a piece is paid for once');
  }
  assert(S.buySet('drift').ok && S.buyPiece('diff', 'stock').ok && S.setup().count === 2 && /Differential: stock/.test(S.setup().text));
  const again = createStreetCareer({ store: box() }); assert(again.restore(S.backup()).ok && JSON.stringify(again.setup()) === JSON.stringify(S.setup()) && JSON.stringify(again.spec()) === JSON.stringify(S.spec()), 'a save code carries it');
  // Turbo or supercharger: fitting one puts the other away, and it stays yours.
  const paid = S.money; assert(S.buyPart('turbo', 2).ok && S.buyPart('blower', 1).ok && S.money < paid); let p = k => S.parts().find(x => x.key === k); assert(p('turbo').tier === 0 && p('turbo').owned.includes(2) && !S.spec().turbo && S.spec().blown); const left = S.money; assert(S.buyPart('turbo', 2).ok && S.money === left && p('blower').tier === 0 && S.spec().turbo && !S.spec().blown);
}

// ---- the Charger's blower comes with the last engine, and goes with it
{
  const C = createStreetCareer({ store: box({ v: 1, started: true, money: 2e6, rep: 1e7, car: 'charger', order: ['charger'], cars: { charger: { paid: 0 } }, events: {} }) });
  assert(!C.look().blower && C.buyPart('engine', 2).ok && !C.look().blower, 'a clean hood until then');
  assert(C.buyPart('engine', 3).ok && C.look().blower, 'it comes with the last engine'); assert(C.fitPart('engine', 2).ok && !C.look().blower, 'and goes with it');
  assert(!('blower' in C.look('gt')));
}

// ---- the secret code: a copy to play with, never the real career
{
  const disk = box(), C = createStreetCareer({ store: disk }); C.begin('gt'); const saved = JSON.stringify(disk.get()), code = C.backup();
  C.unlockAll(); C.unlockAll();
  assert(C.level === 20 && C.money > 9e8 && C.cars.length === Object.keys(CARS).length && !C.restore(code).ok);
  for (const id of C.cars) { assert(C.parts(id).every(p => p.owned.length === 4) && C.setup(id).sets.every(s => !s.missing)); for (const slot in LOOKS_FOR_SALE) for (const o of LOOKS_FOR_SALE[slot].options) assert(C.ownsLook(slot, o.id, id)); }
  assert(C.choose('svj').ok && C.buyPart('engine', 3).ok && C.buySet('grip').ok && C.sellCar('gt').ok);
  assert(C.parts('svj').find(p => p.key === 'blower').owned.length === 4);
  C.finish(EVENTS[0].id, { place: 1 }); C.reset(); assert(C.begin('kaze').ok);
  assert(JSON.stringify(disk.get()) === saved && C.backup() === code, 'the save is untouched');
  const none = box(null), N = createStreetCareer({ store: none }); N.unlockAll(); assert(N.started && N.car && N.buyPart('engine', 1).ok && !none.get(), 'also before a career has begun');
}

// ---- no money from nothing: whatever you buy, sell and refit, cash plus what your cars would sell for never goes up
{
  let n = 7; const rnd = () => (n = n * 16807 % 2147483647) / 2147483647, pick = a => a[rnd() * a.length | 0];
  for (let run = 0; run < 30; run++) {
    const C = createStreetCareer({ store: box({ v: 1, started: true, money: 2e6, rep: 1e7, car: 'gt', order: ['gt'], cars: { gt: { paid: 0 } }, events: {} }) });
    const worth = () => C.money + C.cars.reduce((s, id) => s + C.sellPrice(id), 0); let top = worth();
    for (let i = 0; i < 300; i++) {
      const id = pick(Object.keys(CARS)), key = pick(KEYS), tier = rnd() * 4 | 0;
      pick([() => C.buyCar(id), () => C.sellCar(id), () => C.choose(id), () => C.buyPart(key, tier, id), () => C.fitPart(key, tier, id), () => C.buySet(pick(['street', 'grip', 'drift']), id), () => C.buyPiece('diff', pick(['stock', 'rally']), id), () => C.swap('engine', pick(['stock', 'v8', 'six', 'blown']), id), () => C.swap('drive', pick(['stock', 'awd', 'rwd']), id), () => C.buyLook('paint', pick(['stock', 'chalk', 'ice']), id), () => C.buyLook('plate', pick(['', 'A', 'B']), id), () => { C.bounty.update(1, { level: 0, speed: 30 }); C.bounty.escaped(); }])();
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

// ---- whole careers (tools/career-sim.mjs plays them; tools/event-lab.mjs uses the same ones to know what a player drives)
const show = (who, r) => console.log(who.padEnd(10), JSON.stringify(r)), mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const average = AVERAGE.map(play); average.forEach((r, i) => show('average ' + (i + 1), r));
const good = play({ skill: .86, drift: 60000, seed: 99 }), beginner = play({ skill: .52, drift: 9000, seed: 5 }); show('good', good); show('beginner', beginner);
for (const r of average) {
  const second = Math.min(...LADDER.map(id => r[id] || Infinity)); assert(second >= 10 && second <= 13, 'second car after ' + second);
  assert(r.svj && LADDER.every(id => r[id] <= r.svj), 'the SVJ comes last'); assert(r.n >= 90 && r.n <= 140, 'the ladder is ' + r.n + ' events');
  assert(r.done >= EVENTS.length * .6 && r.police > 0, `won ${r.done}, police ${r.police}`);
}
assert(good.svj && good.n < mid(average.map(r => r.n)), 'a good player is quicker');
assert(beginner.svj && beginner.level >= CAR_LEVELS.svj && beginner.n < 300, 'a beginner also gets through: ' + beginner.n);
console.log(`street career passed: second car after ${mid(average.map(r => r.c5))} events, ladder ${mid(average.map(r => r.n))}, good ${good.n}, beginner ${beginner.n}`);
