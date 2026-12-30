// Engine swaps and drivetrain conversions: what they do on the road, and that no money, part or save gets lost on the way.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build, PART_KEYS } from '../career/build.js';
import { ENGINES, DRIVES, enginesFor, drivesFor, whyNot, engineOf, partProblem } from '../career/swaps.js';
import { measure, start } from '../career/measure.js';
import { createStreetCareer, classed, rated, tuned } from '../career/street.js';
import { EVENTS } from '../career/street-catalog.js';
import { houstonCar } from '../drive/houston.js';
import { step } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { trigger, most, OFF } from '../tools/houston-lab.mjs';

const IDS = Object.keys(CARS), DT = 1 / 60, flat = { surfaceAt: () => 'tarmac', heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }) }, more = (a, b, by, what) => assert(a > b + by, `${what}: ${a.toFixed(3)} against ${b.toFixed(3)}`);
const box = s => { let t = JSON.stringify(s ?? null); return { get: () => JSON.parse(t), set: o => { t = JSON.stringify(o); }, raw: () => t }; };
const rich = (id, car = {}) => ({ v: 1, started: true, money: 500000, rep: 17800, car: id, order: [id, 'kaze'], cars: { [id]: { paid: 0, setup: {}, ...car }, kaze: { paid: 0, setup: {} } }, events: {} });
// Pinned from a standstill in a gentle corner: how hard each axle is driven.
const pinned = spec => { const c = start(spec), out = { front: 0, rear: 0 }; for (let i = 0; i < 90; i++) { step(c, { gamepad: true, throttle: 1, steer: .1, assists: OFF, feel: 'street' }, flat, DT); if (i > 5) { out.front = Math.max(out.front, c.wheels[0].slipRatio, c.wheels[1].slipRatio); out.rear = Math.max(out.rear, c.wheels[2].slipRatio, c.wheels[3].slipRatio); } } return out; };

test('every car has a swap that matters or a plain reason why not', () => {
  for (const id of IDS) for (const [what, list] of [['engine', enginesFor(id)], ['drive', drivesFor(id)]]) { if (!list.length) { assert(whyNot[what](id).length > 15, `${id} ${what}`); continue; } assert.equal(whyNot[what](id), '');
    for (const k of list) { const s = build(id, { [what]: k }), was = houstonCar(id); assert(s.id === id && s.dims === was.dims && s.wheelbase === was.wheelbase && s.wheelRadius === was.wheelRadius, 'still the same car underneath');
      if (what === 'engine') { const E = CARS[ENGINES[k].from]; assert(s.torque === E.torque && s.redline === E.redline && s.Ie === E.Ie && s.voice === E.id && s.mass !== was.mass && s.wf !== was.wf); more(measure(was, 'rolling'), measure(s, 'rolling'), .4, `${id} ${k} pulls harder`); const top = c => c.redline / c.gears.at(-1) / c.final; assert(Math.abs(top(s) / top(was) - 1) < 1e-9, 'geared to match'); }
      else assert(Math.sign(s.front) !== Math.sign(was.front) && s.mass !== was.mass && s.eff !== was.eff); assert(Math.abs(start(s).pos.y - start(was).pos.y) < .006, `${id} ${k} sits level`); } } });

test('the V8 350Z pulls harder in the middle, needs less trigger to let go, and shifts at the V8\'s own redline', () => {
  const s = build('gt', { engine: 'v8' }), was = build('gt'); more(measure(was, 'rolling'), measure(s, 'rolling'), .5, '40 to 80'); more(measure(was, 'trigger'), measure(s, 'trigger'), 6, 'trigger'); more(measure(was, 'slide'), measure(s, 'slide'), .4, 'sideways sooner'); // 5.04 to 4.37 s, 97 to 85 %, 1.6 to 0.9 s
  const up = spec => { const c = start(spec, 25); let g = c._g; for (let i = 0; i < 1200; i++) { const rpm = c.rpm; step(c, { gamepad: true, throttle: 1, assists: { tcs: true } }, flat, DT); if (c._g > g) return rpm; g = c._g; } }; assert(Math.abs(up(s) - 6200) < 220 && Math.abs(up(was) - 6600) < 220, `${up(s)} ${up(was)}`); });

test('a rear-drive SVJ sends nothing to the front, whatever feel is asked for', () => {
  const awd = pinned(build('svj')), rwd = build('svj', { drive: 'rwd' }), r = pinned(rwd); assert(!rwd.own && rwd.front === 0); more(awd.front, .04, 0, 'the factory car pulls with its front wheels'); assert(r.front < .004, 'converted: ' + r.front); more(r.rear, awd.rear, .03, 'and the rear has to do it all');
  more(measure(rwd, 'launch'), measure(build('svj'), 'launch'), .05, 'slower off the line'); more(measure(build('svj'), 'slide'), measure(rwd, 'slide'), 2, 'and it goes sideways on the gas'); // 3.14 and 3.01 s; 0.8 s and never
  const z = pinned(build('gt', { drive: 'awd' })); more(z.front, .01, 0, 'and the other way round: a 350Z that pulls at both ends'); more(measure(build('gt'), 'launch'), measure(build('gt', { drive: 'awd' }), 'launch'), .2, 'launches harder'); });

test('parts carry over to the new engine, and what has no place there comes off and is kept', () => {
  assert.equal(build('gt', { engine: 'v8', parts: { engine: 2 } }).torque, CARS.c5.torque * 1.1); assert(partProblem('gt', 'six', 'blower') && !partProblem('gt', 'v8', 'blower') && partProblem('jeep', 'stock', 'blower')); assert.equal(engineOf('svj', 'v8'), 'svj', 'an engine that does not fit is not there');
  const d = box(rich('gt')), C = createStreetCareer({ store: d }); assert(C.buyPart('blower', 2).ok); let six = C.swaps('engine').options.find(o => o.key === 'six'); assert.deepEqual(six.off, ['Supercharger']); const cash = C.money; assert(C.swap('engine', 'six').ok && C.money === cash - six.price); const blower = () => C.parts().find(p => p.key === 'blower'); assert(blower().tier === 0 && blower().owned.includes(2)); assert(!C.fitPart('blower', 2).ok && !C.spec().blown); assert(C.swap('engine', 'stock').ok && C.fitPart('blower', 2).ok && C.spec().blown && C.money === cash - six.price, 'back to stock and refitted, for nothing'); });

test('buy, fit, save, load, sell and restore', () => {
  const d = box(rich('gt')), C = createStreetCareer({ store: d }), plain = JSON.stringify(C.spec()), v8 = C.swaps('engine').options.find(o => o.key === 'v8'), awd = C.swaps('drive').options.find(o => o.key === 'awd'), start0 = C.money, worth0 = C.sellPrice('gt');
  assert(v8.price > 0 && !v8.owned && C.swap('engine', 'v8').ok && C.swap('drive', 'awd').ok && C.money === start0 - v8.price - awd.price); const built = JSON.stringify(C.spec()); assert.notEqual(built, plain); assert.equal(JSON.stringify(createStreetCareer({ store: d }).spec()), built, 'the same car after loading');
  assert(C.swap('engine', 'v8').ok && C.money === start0 - v8.price - awd.price, 'paid for once'); assert.equal(C.sellPrice('gt'), worth0 + Math.floor(.55 * (v8.price + awd.price)), 'and it counts when you sell'); const code = C.backup(), N = createStreetCareer({ store: box() }); assert(N.restore(code).ok && JSON.stringify(N.spec()) === built);
  assert(C.swap('engine', 'stock').ok && C.swap('drive', 'stock').ok && JSON.stringify(C.spec()) === plain, 'all the way back'); assert(C.sellCar('gt').ok && C.car === 'kaze'); assert(!C.swap('engine', 'v8', 'gt').ok);
  for (const [w, k] of [['engine', 'blown'], ['engine', 'nope'], ['wheels', 'v8'], ['drive', 'rwd']]) assert(!C.swap(w, k).ok && C.swap(w, k).why, `${w} ${k}`); });

test('old and broken saves lose nothing', () => {
  const old = { v: 1, started: true, money: 12345, rep: 5000, car: 'gt', order: ['gt', 'm4'], cars: { gt: { paid: 0, parts: { turbo: { fitted: 2, owned: { 1: 1880, 2: 3030 } }, engine: { fitted: 1, owned: { 1: 1880 } } }, setup: { tires: { fitted: 'drift', owned: { drift: 660 } }, springs: { fitted: 'drift', owned: { drift: 660 } }, diff: { fitted: 'grip', owned: { grip: 1120 } } }, looks: { spoiler: 'gt', ride: 'slam' }, lookOwned: { spoiler: ['gt'], ride: ['slam'] } }, m4: { paid: 52000 } }, events: { 'congress-1': { best: 1, done: true } }, traps: {} };
  const d = box(old), C = createStreetCareer({ store: d }), p = k => C.parts('gt').find(x => x.key === k); assert(C.money === 12345 && C.rep === 5000 && C.cars.join() === 'gt,m4' && p('turbo').tier === 2 && p('turbo').owned.join() === '0,1,2' && p('engine').tier === 1 && C.setup('gt').pieces.map(x => x.kind).join() === 'drift,drift,grip' && C.look('gt').spoiler === 'gt' && C.ownsLook('ride', 'slam', 'gt') && C.events().find(e => e.id === 'congress-1').done && C.setup('m4').set === 'street');
  assert(C.swaps('engine', 'gt').now.key === 'stock' && C.sellPrice('gt') === Math.floor(.55 * (1880 + 3030 + 1880 + 660 + 660 + 1120))); C.choose('m4'); const again = createStreetCareer({ store: d }); assert(again.money === 12345 && again.cars.join() === 'gt,m4' && JSON.stringify(again.spec('gt')) === JSON.stringify(C.spec('gt')));
  const bad = rich('gt', { engine: { fitted: 'blown', owned: { blown: 5, v8: 'x', nope: 3 } }, drive: 7 }), B = createStreetCareer({ store: box(bad) }); assert(B.swaps('engine', 'gt').now.key === 'stock' && B.swaps('drive', 'gt').now.key === 'stock' && B.money === 500000);
  // From before the supercharger was sold apart: nobody can have one fitted where it has no place.
  const J = createStreetCareer({ store: box(rich('jeep', { parts: { turbo: { fitted: 3, owned: { 3: 0 } }, blower: { fitted: 1, owned: { 1: 0 } } } })) }); assert(J.spec('jeep').turbo && !J.spec('jeep').blown); });

test('a swap can not slip under a class limit, and nobody gets stuck', () => {
  const awd = build('gt', { drive: 'awd' }), base = build('gt'); assert(rated(awd) > rated(base) && rated(build('gt', { engine: 'v8' })) > rated(base));
  const limit = EVENTS.find(e => e.rules.most === 'C'), full = Object.fromEntries(PART_KEYS.filter(k => k !== 'blower').map(k => [k, { fitted: 3, owned: { 3: 0 } }])), C = createStreetCareer({ store: box(rich('mustang', { parts: full, engine: { fitted: 'blown', owned: { blown: 0 } }, drive: { fitted: 'awd', owned: { awd: 0 } } })) });
  assert(['A', 'S'].includes(classed(C.spec())) && !C.canEnter(limit.id).ok && C.stats(C.spec()).cls === classed(C.spec()), 'the class on the screen is the one at the start'); const cash = C.money; C.swap('engine', 'stock'); C.swap('drive', 'stock'); for (const k in full) C.fitPart(k, 0); assert(C.canEnter(limit.id).ok && C.money === cash, 'everything comes off for nothing, so any car gets back to its own class');
  const poor = createStreetCareer({ store: box({ ...rich('gt'), rep: 0 }) }); assert(/level/.test(poor.swap('engine', 'v8').why) && poor.money === 500000); });

test('on the street: the V8 car needs a lighter foot than the stock one in the same bend', () => { const a = trigger(build('gt'), 'pin'), b = trigger(build('gt', { engine: 'v8' }), 'pin'), when = l => { const i = l.findIndex(x => x.gas === 1), j = l.findIndex((x, k) => k > i && Math.abs(x.beta) > 30); return j < 0 ? 9 : (j - i) * DT; }; more(when(a), when(b), .15, 'time to 30 degrees'); assert(most(b, x => Math.max(x.slipL, x.slipR)) > .3); });
