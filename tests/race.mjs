import assert from 'node:assert/strict';
import { createHouston } from '../js/houston.js';
import { createCityRace, createAI, RACES } from '../js/race.js';

// Every Houston race: the AI field of five finishes cleanly, stays on the road and keeps a car's width apart.
const base = createHouston(), stub = () => ({ wheels: [0, 1, 2, 3].map(() => ({ rotation: {} })), restY: .5 });
for (const kind of Object.keys(RACES)) {
  const t = createCityRace(base, kind), ai = createAI(t, ['m4', 'c5', 'gt', 'm4', 'c5'], stub), dt = 1 / 60;
  assert(t.progressAt(t.start.pos.x, t.start.pos.z) < 0 || t.open, kind + ' grid is behind the line');
  for (let i = 0; i < 200; i++) ai.step(dt, 'count', { lat: 0, v: 0 }, -60, 0);
  let T = 0, off = 0, overlap = 0, worst = -99;
  while (ai.ais.some(a => a.fin == null) && T < 600) {
    T += dt; const mid = ai.ais.reduce((t, a) => t + a.s, 0) / 5; ai.step(dt, 'race', { lat: 9, v: 0 }, mid, T); // player level with the pack: no rubber band
    for (const a of ai.ais) { const N = t.centerline.length, i = Math.floor((((a.s / 2) % N) + N) % N), c = t.centerline[i], l = t.line[i];
      const edge = base.nearest(l.x + c.dirZ * a.lat, l.z - c.dirX * a.lat, true).edge; worst = Math.max(worst, edge); if (edge > -.6) off++; assert(Number.isFinite(a.s + a.lat + a.v)); }
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) { const A = ai.ais[i], B = ai.ais[j]; if (Math.abs(A.s - B.s) < 4 && Math.abs(A.lat - B.lat) < 1.6) overlap++; }
  }
  const times = ai.ais.map(a => a.fin).sort((a, b) => a - b);
  console.log(kind, (t.finishS / 1000).toFixed(2) + ' km', 'AI finish times', times.map(x => x.toFixed(1)).join(' '), 's  closest to kerb', worst.toFixed(2), 'm  off-road steps', off, ' overlap steps', overlap);
  assert(times.every(x => x != null), kind + ': every AI finishes');
  assert(times[0] > t.finishS / 70 && times[4] < t.finishS / 12, kind + ': plausible race pace');
  assert.equal(off, 0, kind + ': AI stays on the road');
  assert(overlap < 30, kind + ': AI cars do not drive through each other');
}
