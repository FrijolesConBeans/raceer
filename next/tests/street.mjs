import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPlace } from '../places/houston.js';
import { DRIFTS, RACES, STREET_RACES } from '../../data/houston-races.js';
import { createDrift } from '../race/drift.js';
import { createSave } from '../core/save.js';
import { createTiming } from '../race/timing.js';
import { at, DT, flat } from '../tools/drift-lab.mjs';
import { step } from '../drive/index.js';

test('five new sprints, five circuits, three solo drift routes, all wide and accessible', () => {
  let online = false;
  const city = createPlace({ online: () => online, streetStatus: () => online ? 'retry' : 'done' });
  const added = Object.entries(STREET_RACES).filter(([id]) => !RACES[id]);
  assert.equal(added.filter(([, r]) => r.open).length, 5);
  assert.equal(added.filter(([, r]) => !r.open && r.laps === 3).length, 5);
  assert.equal(Object.keys(DRIFTS).length, 3);
  assert.equal(city.spots.length, 18);
  for (const s of city.spots) {
    for (const t of city.spots) if (s !== t) assert(Math.hypot(t.x - s.x, t.z - s.z) > 60, s.name);
    if (RACES[s.id]) continue;
    for (const t of city.landmarks) assert(Math.hypot(t.x - s.x, t.z - s.z) > 60, s.name);
    const p = city.route(s.id);
    assert(p.centerline.every(k => k.halfWidth * 2 >= (s.drift ? 13.9 : 10.65)), s.name);
    if (!s.drift) continue;
    const run = createTiming(p);
    for (const k of p.centerline) run.update(DT, { pos: k, vel: { x: k.dirX * 20, z: k.dirZ * 20 } });
    assert(run.finished && run.sector === 2, s.name);
  }
  assert.match(city.spots[0].label, /Done/);
  online = true;
  assert.match(city.spots[0].label, /Retry/);
  assert.deepEqual(city.spots.filter(s => !s.hidden).map(s => s.id), Object.keys(STREET_RACES));
});

test('two-second tiers, cap, bank on exit, stop or slowdown, lose only live points on contact', () => {
  let data;
  const disk = { getItem: () => data, setItem: (_, s) => { data = s; } };
  const save = createSave(disk), d = createDrift(0, n => save.setDriftBest('slide', n));
  let s = 0;
  const drive = (frames, x = 12, z = 16, hit = 0) => {
    while (frames--) d.update(DT, { vel: { x, z }, quat: { x: 0, y: 0, z: 0, w: 1 }, gear: 2 }, hit, { s: ++s });
  };
  for (const tier of [1, 2, 4, 6, 8, 10, 10]) {
    assert.equal(d.multiplier, tier);
    drive(120);
  }
  const first = d.pending;
  assert(first > 0 && !d.total);
  drive(20, 0, 20);
  assert.equal(d.total, first);
  assert.equal(createSave(disk).driftBest('slide'), first);
  drive(180);
  assert.equal(d.multiplier, 2);
  drive(1, 12, 16, .01);
  assert(d.lost && !d.pending && d.total === first && d.multiplier === 1);
  drive(60);
  drive(1, 0, 0);
  const second = d.total;
  assert(second > first);
  drive(60);
  drive(15, 9, 12);
  assert(d.total > second);
  save.resetStreets();
  assert.equal(createSave(disk).driftBest('slide'), d.total);
  assert.equal(createSave(disk).driftBest('switch'), 0);
});

test('a handbrake slide in the real car earns points, driving straight does not', () => {
  const p = flat(), c = at('gt', 75, p), d = createDrift(0, () => {});
  for (let i = 0; i < 240; i++) {
    const input = i < 60 ? { throttle: .45 } : i < 93 ? { steer: .9, handbrake: true } : { steer: .5, throttle: .75 };
    step(c, { ...input, feel: 'drift', gamepad: true }, p, DT);
    d.update(DT, c, 0, { s: i });
    if (i === 59) assert.equal(d.total + d.pending, 0);
  }
  d.bank();
  assert(d.total > 100);
});
