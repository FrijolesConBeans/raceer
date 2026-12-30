// Houston's builds (Dec 29, 2026): one part, fitted alone on a stock car, changes the driving at once; parts add up without knowing each other; and taking one off takes
// away exactly what it gave. Everything is driven on the real physics step, through career/measure.js. Measured values are noted where a limit needs explaining.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build, AERO, FUNCTIONAL, PART_KEYS, TIRES, SPRINGS, DIFFS, atBoost } from '../career/build.js';
import { measure, loads, start, speed, MEASURES } from '../career/measure.js';
import { houstonCar } from '../drive/houston.js';
import { step, createCar } from '../drive/index.js';
import { createNitrous } from '../race/nitrous.js';
import { LOOKS_FOR_SALE, DEFAULT_LOOK } from '../cars/custom-options.js';
import { CARS } from '../drive/cars.js';
import { power } from '../career/index.js';

const with_ = (o, id = 'gt') => build(id, o), kind = (key, k, id) => with_({ kinds: { [key]: k } }, id), part = (key, t = 3, id) => with_({ parts: { [key]: t } }, id), stock = build('gt'), m = (s, k) => measure(s, k), IDS = Object.keys(CARS);
const same = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b)), more = (a, b, by, what) => assert(a > b + by, `${what}: ${a.toFixed(3)} against ${b.toFixed(3)}`);

test('nothing fitted is the factory car, and building twice gives the same car', () => {
  for (const id of IDS) { const a = build(id); for (const k in houstonCar(id)) if (!['aero'].includes(k)) assert.deepEqual(a[k], houstonCar(id)[k], id + ' ' + k); same(build(id), a); const full = { parts: Object.fromEntries(PART_KEYS.map(k => [k, 3])), kinds: { tires: 'grip', springs: 'drift', diff: 'rally' }, look: { spoiler: 'gt', ride: 'low' } }, once = JSON.stringify(build(id, full)); for (let i = 0; i < 5; i++) assert.equal(JSON.stringify(build(id, full)), once, 'opening the garage again adds nothing'); same(build(id), a); } });

test('a differential works with stock tires and stock springs', () => {
  more(m(stock, 'gap'), m(kind('diff', 'drift'), 'gap'), 8, 'the inside wheel no longer spins away'); // 17 mph to 2
  more(m(stock, 'lift'), m(kind('diff', 'rally'), 'lift'), 6, 'rally stays steady off the gas'); more(m(kind('diff', 'grip'), 'lift'), m(stock, 'lift'), 1.5, 'grip lets it tuck in'); // 16, 29 and 26 %
  more(m(kind('diff', 'drift'), 'tight'), m(stock, 'tight'), .25, 'and drift runs wider when parking'); // 16.3 and 15.8 ft
  for (const k in DIFFS) assert.equal(power(kind('diff', k)), power(stock), 'no differential adds power'); });

test('each kind of tire has its own grip, its own way of letting go and its own surface', () => {
  const [st, ra, dr, gr] = ['street', 'rally', 'drift', 'grip'].map(k => kind('tires', k)); more(m(gr, 'corner'), m(st, 'corner'), .02, 'grip corners hardest'); more(m(stock, 'corner'), m(ra, 'corner'), .01, 'rally gives up some'); more(m(ra, 'grass'), m(gr, 'grass'), .08, 'but not on grass');
  more(m(stock, 'slide'), m(dr, 'slide'), .3, 'drift lets go sooner'); more(m(gr, 'slide'), m(stock, 'slide'), 1, 'grip much later'); assert(gr.tail[1] > stock.tail[1] && dr.tail[1] < stock.tail[1] && dr.mu[1] / dr.mu[0] < stock.mu[1] / stock.mu[0]);
  more(m(part('tyres'), 'slide'), m(stock, 'slide'), 1, 'wider rear tires hold on longer'); const w = [1, 2, 3].map(t => part('tyres', t).mu[1]), d = [w[0] - stock.mu[1], w[1] - w[0], w[2] - w[1]]; assert(d[0] > d[1] && d[1] > d[2] && d[2] > 0, 'each step gives a bit less'); });

test('springs and dampers change how it leans and settles, not how high it sits', () => {
  more(m(kind('springs', 'rally'), 'lean'), m(stock, 'lean'), .4, 'rally leans'); more(m(stock, 'lean'), m(kind('springs', 'grip'), 'lean'), .6, 'grip stays flat'); more(m(stock, 'settle'), m(kind('springs', 'grip'), 'settle'), .05, 'and settles sooner'); more(m(kind('springs', 'drift'), 'gap'), m(stock, 'gap'), 6, 'the stiff rear bar unloads the inside wheel'); more(m(stock, 'lean'), m(part('suspension'), 'lean'), .2, 'better dampers lean less');
  for (const id of IDS) for (const o of [...Object.keys(SPRINGS).map(k => ({ kinds: { springs: k } })), ...PART_KEYS.map(k => ({ parts: { [k]: 3 } }))]) assert(Math.abs(start(build(id, o)).pos.y - start(build(id)).pos.y) < .006, `${id} ${JSON.stringify(o)} sits level`); });

test('a big turbo makes you wait, a supercharger does not, a camshaft gives up the bottom for the top', () => {
  const t1 = part('turbo', 1), t3 = part('turbo'), b3 = part('blower'), c3 = part('cam'); more(m(t3, 'boost'), m(t1, 'boost'), .4, 'bigger waits longer'); assert.equal(m(b3, 'boost'), 0);
  const pull = (s, rpm) => { const P = houstonCar('gt'), c = start(s, rpm / 30 * Math.PI / s.gears[2] / s.final * s.wheelRadius / .44704, undefined, 3), v = speed(c); for (let i = 0; i < 25; i++) { c._g = 3; step(c, { gamepad: true, throttle: 1 }, { surfaceAt: () => 'tarmac', heightAt: () => 0 }, 1 / 60); } return speed(c) - v; };
  more(pull(b3, 2300), pull(t3, 2300), .05, 'at 2,300 rpm the supercharger is already there'); more(pull(stock, 2300), pull(t3, 2300), .01, 'and the big turbo is behind stock'); more(pull(stock, 2000), pull(c3, 2000), .02, 'the cam is weaker down low'); more(m(stock, 'rolling'), m(c3, 'rolling'), .2, 'and quicker overall');
  assert(power(atBoost(t3)) > power(stock) * 1.15 && power(t3) <= power(stock), 'boost is in one place only: not in the torque curve as well'); assert(c3.redline > stock.redline); same(build('gt', { parts: { turbo: 2, blower: 2 } }), build('gt', { parts: { turbo: 2 } })); });

test('a gearbox shifts faster and pulls harder, and pays for it on the highway', () => {
  const g = part('gearbox'); more(m(stock, 'shifts'), m(g, 'shifts'), .1, 'shift'); more(m(stock, 'rolling'), m(g, 'rolling'), .1, 'rolling'); more(m(g, 'highway'), m(stock, 'highway'), .2, 'an extra gear change up there'); const top = s => s.redline / s.gears.at(-1) / s.final * s.wheelRadius; assert(top(g) < top(stock) * .9); });

test('brakes bite sooner and stop shorter, and a light press stays light', () => {
  const b = part('brakes'); more(m(stock, 'stop'), m(b, 'stop'), 4, 'full'); more(m(stock, 'half'), m(b, 'half'), 12, 'half'); // 119 to 112 and 256 to 235 ft
  const light = s => { const c = start(s, 60), v = speed(c); for (let i = 0; i < 60; i++) step(c, { gamepad: true, brake: .12 }, { surfaceAt: () => 'tarmac', heightAt: () => 0 }, 1 / 60); return (v - speed(c)) / 9.81; }; assert(light(b) < light(stock) * 1.12, `${light(b).toFixed(3)} against ${light(stock).toFixed(3)}`); more(m(b, 'stop'), m(with_({ parts: { brakes: 3 }, kinds: { tires: 'grip' } }), 'stop'), 2, 'the tires still set the limit'); });

test('taking weight out makes everything about it lighter, and nitrous goes through the tires', () => {
  const w = part('weight'); assert(Math.abs(w.mass / stock.mass - w.Iyy / stock.Iyy) < 1e-9 && Math.abs(w.k[0] / stock.k[0] - w.mass / stock.mass) < 1e-9); more(m(stock, 'rolling'), m(w, 'rolling'), .2, 'quicker');
  const spin = press => { const c = start(part('nitrous', 3), 30, undefined, 2), n = createNitrous(c); let k = 0; for (let i = 0; i < 60; i++) { c._g = 2; n.update(1 / 60, press, 1); step(c, { gamepad: true, steer: .5, throttle: 1 }, { surfaceAt: () => 'tarmac', heightAt: () => 0 }, 1 / 60); k = Math.max(k, c.wheels[2].slipRatio, c.wheels[3].slipRatio); } return k; }; more(spin(true), spin(false), .15, 'it can light them up'); });

test('wings and splitters press on their own axle with the square of the speed, and cost drag', () => {
  for (const [look, end] of [[{ spoiler: 'gt' }, 'rear'], [{ splitter: 'race' }, 'front']]) { const s = with_({ look }), slow = loads(s, 30)[end] - loads(stock, 30)[end], fast = loads(s, 100)[end] - loads(stock, 100)[end]; assert(slow < 200 && fast > 550 && fast / slow > 7 && fast / slow < 15, `${end}: ${slow.toFixed(0)} N at 30, ${fast.toFixed(0)} N at 100`); assert(loads(s, 100).drag > loads(stock, 100).drag); } // 11 times at 3.3 times the speed
  more(m(with_({ look: { spoiler: 'gt' } }), 'highway'), m(stock, 'highway'), .1, 'the wing slows it at the top'); });

test('ride height is real: the body, the weight and the room before the bump stops all move', () => {
  const low = with_({ look: { ride: 'slam' } }), high = with_({ look: { ride: 'lift' } }), y = s => start(s).pos.y; assert(Math.abs(y(stock) - y(low) - .056) < .004 && Math.abs(y(high) - y(stock) - .05) < .004); more(m(stock, 'lean'), m(low, 'lean'), .1, 'low leans less'); more(m(high, 'lean'), m(stock, 'lean'), .1, 'high leans more');
  // Curbs and ramps at speed: every height on every car keeps its wheels, stays above the road and comes back level.
  const h = (x, z) => .09 * Math.max(0, Math.sin(z / 3)) ** 8 + (z > 90 && z < 104 ? (z - 90) * .06 : 0), place = { surfaceAt: () => 'tarmac', heightAt: h, normalAt: (x, z) => { const e = .05, b = -(h(x, z + e) - h(x, z - e)) / (2 * e), l = Math.hypot(1, b); return { x: 0, y: 1 / l, z: b / l }; } };
  for (const id of IDS) for (const ride of ['slam', 'stock', 'lift']) { const c = start(build(id, { look: { ride } }), 45, place); let lowest = 9; for (let i = 0; i < 480; i++) { step(c, { gamepad: true, throttle: .3 }, place, 1 / 60); lowest = Math.min(lowest, c.pos.y - h(c.pos.x, c.pos.z)); } assert(Number.isFinite(c.pos.y) && !c.airborne && lowest > .15 && Math.abs(c.quat.z) < .05, `${id} ${ride} ${lowest.toFixed(2)}`); } });

test('what is only for looks changes nothing, and everything else does something', () => {
  const free = JSON.stringify(stock); for (const slot in LOOKS_FOR_SALE) for (const o of LOOKS_FOR_SALE[slot].options) { const s = JSON.stringify(with_({ look: { ...DEFAULT_LOOK, [slot]: o.id } })); if (!FUNCTIONAL.includes(slot) || o.id === DEFAULT_LOOK[slot]) assert.equal(s, free, `${slot} ${o.id} is only a look`); else assert.notEqual(s, free, `${slot} ${o.id} is sold as working`); } for (const slot in AERO) assert.deepEqual(Object.keys(AERO[slot]).sort(), LOOKS_FOR_SALE[slot].options.map(o => o.id).filter(x => x !== 'none').sort());
  for (const key of PART_KEYS) { let last = free; for (const t of [1, 2, 3]) { const s = JSON.stringify(part(key, t)); assert.notEqual(s, last); last = s; } } for (const [key, T] of [['tires', TIRES], ['springs', SPRINGS], ['diff', DIFFS]]) assert.equal(new Set(Object.keys(T).map(k => JSON.stringify(kind(key, k)))).size, 5); });

test('two parts keep both their effects, and taking one off takes only that', () => {
  const both = with_({ kinds: { tires: 'grip', diff: 'drift' } }), tires = kind('tires', 'grip'), diff = kind('diff', 'drift'); assert.deepEqual(both.mu, tires.mu); assert.deepEqual(both.diff, diff.diff); assert.deepEqual(both.tail, tires.tail);
  more(m(both, 'corner'), m(diff, 'corner'), .03, 'the tires still grip'); more(m(stock, 'lift'), m(both, 'lift'), 5, 'the differential still holds it steady'); more(m(both, 'tight'), m(tires, 'tight'), .25, 'and still pushes when parking'); });

test('the shop\'s measurements are quick and always the same', () => { for (const k in MEASURES) assert.equal(MEASURES[k].run(stock), MEASURES[k].run(build('gt')), k); const t = performance.now(); for (const k in MEASURES) m(build('c5', { parts: { engine: 2 } }), k); assert(performance.now() - t < 3000); });
