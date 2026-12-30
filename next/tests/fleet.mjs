// The whole fleet and the same six comparisons, measured: tools/build-lab.mjs. Same street, same inputs, same assists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { houstonCar } from '../drive/houston.js';
import { build } from '../career/build.js';
import { loads, measure } from '../career/measure.js';
import { FLEET, character, out, bumpy } from '../tools/build-lab.mjs';
import { houstonRun, HOUSTON_DRIVERS } from '../tools/drift-score.mjs';
import { EVENTS } from '../career/street-catalog.js';
const cars = Object.fromEntries(FLEET.map(id => [id, character(houstonCar(id))])), all = k => ({ tires: k, springs: k, diff: k });

test('every car corners the same left and right, and a slide can be caught in all of them', () => {
  for (const id of FLEET) { const r = cars[id]; assert(Math.abs(r.left - r.right) < .01, `${id} left ${r.left.toFixed(3)} right ${r.right.toFixed(3)}`); assert(r.peak < 90 && r.back < 5, `${id} ${r.peak.toFixed(0)} degrees, back after ${r.back.toFixed(1)} s`); assert(r.nose < 25, `${id} stays in line braking in a corner: ${r.nose.toFixed(1)}`); }
});

test('no two cars are the same to drive', () => {
  const scale = { flip: .02, lean: .4, launch: .3, stop: 4, trigger: 8, nose: 2, back: .5, left: .03, floored: .4 };
  for (let i = 0; i < FLEET.length; i++) for (let k = 0; k < i; k++) { const a = cars[FLEET[i]], b = cars[FLEET[k]], n = Object.keys(scale).filter(m => Math.abs(a[m] - b[m]) > scale[m]).length; assert(n >= 2, `${FLEET[k]} and ${FLEET[i]} differ in ${n}`); }
  assert(cars.charger.lean > cars.svj.lean * 2 && cars.charger.flip > cars.suzume.flip * 1.5, 'the Charger leans and takes its time');
  assert(cars.jeep.lean > cars.gt.lean * 1.5 && cars.jeep.launch < cars.gt.launch - 1.5, 'the Jeep leans, and leaves everyone at the lights');
  assert(cars.mustang.lean > cars.gt.lean + .3 && cars.mustang.flip > cars.gt.flip + .03 && cars.mustang.trigger < cars.gt.trigger - 8, 'the Mustang is softer and needs a lighter foot than the 350Z');
  assert(cars.c5.launch < cars.gt.launch - .6 && cars.c5.trigger < cars.gt.trigger - 6 && cars.c5.nose < cars.gt.nose / 1.5, 'the C5: quicker, breaks loose sooner, steadier on the brakes');
});

test('one part at a time on the same street with the same assists', () => {
  const stock = out(build('gt')), diff = out(build('gt', { kinds: { diff: 'drift' } })), both = out(build('gt', { kinds: { tires: 'grip', diff: 'drift' } })), v8 = out(build('gt', { engine: 'v8' }));
  assert(diff.gap < stock.gap / 3, `inside wheel ${stock.gap.toFixed(1)} to ${diff.gap.toFixed(1)} mph`); assert(diff.loose < stock.loose - .1 && diff.slide > stock.slide + 5, 'the tail comes round sooner on the way out');
  assert(both.gap < stock.gap / 3 && both.slide < stock.slide / 2, 'grip tires hold, and the differential still drives both wheels');
  assert(v8.loose < stock.loose - .3, `V8 sideways after ${v8.loose.toFixed(2)} s, stock ${stock.loose.toFixed(2)}`);
  const awd = out(build('svj')), rwd = out(build('svj', { drive: 'rwd' })); assert(awd.loose === null && rwd.loose < 1.2 && rwd.gain < awd.gain - 2, 'rear drive turns the SVJ into a slider');
});

test('wings press at 100 mph and hardly at 30, for drag; a low car keeps its wheels on a bumpy road', () => {
  const plain = build('gt'), wing = build('gt', { look: { spoiler: 'gt', splitter: 'street' } }), more = v => { const a = loads(plain, v), b = loads(wing, v); return [b.front - a.front, b.rear - a.rear, b.drag / a.drag]; }, slow = more(30), fast = more(100);
  assert(fast[1] > 1200 && fast[0] > 80 && slow[1] < fast[1] * .15, `rear ${slow[1].toFixed(0)} N at 30, ${fast[1].toFixed(0)} N at 100`); assert(fast[2] > 1.05);
  const [n, low, high] = [undefined, 'slam', 'lift'].map(ride => bumpy(build('gt', { look: ride ? { ride } : {} }))); assert(low.low < n.low - .03 && high.low > n.low + .03, 'low, stock and lifted really sit there'); assert(low.air < n.air + .05);
});

test('drift trials: stock can take bronze, a drift build beats a grip build and can reach gold, and everyone finishes', () => {
  const e = EVENTS.find(e => e.id === 'switch-1'), styles = HOUSTON_DRIVERS.good, go = spec => styles.map(o => houstonRun(e.route, spec, o)), mid = r => r.map(x => x.score).sort((a, b) => a - b)[r.length >> 1];
  const stock = go(build('gt')), grip = go(build('gt', { kinds: all('grip') })), drift = go(build('gt', { kinds: all('drift') })); assert([...stock, ...grip, ...drift].every(r => r.done));
  assert(mid(stock) > e.target.bronze, 'stock ' + mid(stock)); assert(mid(drift) > e.target.silver && mid(drift) > mid(grip) * 1.4 && mid(drift) > mid(stock) * 1.2, `drift ${mid(drift)}, stock ${mid(stock)}, grip ${mid(grip)}`);
  assert(Math.max(...drift.map(r => r.score)) > e.target.gold, 'gold is in reach: ' + Math.max(...drift.map(r => r.score)));
});
