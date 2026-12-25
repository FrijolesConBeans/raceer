import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMap } from '../ui/map.js';

test('pursuit centers the minimap and shows one player range ring until heat clears', () => {
  const arcs = [], shifts = [], classes = new Set();
  const ctx = new Proxy({
    arc: (...a) => arcs.push(a), translate: (...a) => shifts.push(a),
  }, { get: (obj, key) => obj[key] ?? (() => {}) });
  const map = createMap({ getContext: () => ctx, classList: {
    toggle: (name, on) => on ? classes.add(name) : classes.delete(name),
    remove: name => classes.delete(name),
  } });
  const police = { range: 100, heat: { level: 0, away: 0 }, units: [] };
  const g = { police, pose: { pos: { x: 47, z: -36 }, quat: { x: 0, y: 0, z: 0, w: 1 } }, rivals: [] };
  map.set({ roads: [] }, null);
  function check(expanded) {
    arcs.length = shifts.length = 0;
    map.update(g);
    assert.equal(classes.has('pursuit'), expanded);
    assert.equal(shifts[0][0] === shifts[0][1], expanded);
    assert.deepEqual(arcs.slice(1).map(a => a.slice(0, 3)), expanded ? [[47, -36, police.range]] : []);
  }
  check(false);
  police.heat.level = 1;
  check(true);
  police.heat.away = 9.9;
  check(true);
  police.heat.level = 0;
  check(false);
  g.police = null;
  check(false);
});
