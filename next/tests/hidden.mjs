// Leaving out what stands behind buildings must never leave out something you can see. Checked with rays, in random towns, from random places.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHidden } from '../light/hidden.js';
let seed = 99; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, span = (a, b) => a + (b - a) * rnd();
const town = n => Array.from({ length: n }, () => { const x = span(-300, 300), z = span(-300, 300), a = span(0, 3), w = span(4, 25), d = span(4, 25), c = Math.cos(a), s = Math.sin(a), L = rnd() < .4; return { top: span(3, 60), pts: (L ? [[-w, -d], [w, -d], [w, 0], [0, 0], [0, d], [-w, d]] : [[-w, -d], [w, -d], [w, d], [-w, d]]).map(([u, v]) => [x + u * c - v * s, z + u * s + v * c]) }; });
const inside = (p, x, z) => { let o = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) o = !o; return o; };
// Does a straight look from e to t meet a wall on the way?
const blocked = (list, e, t) => list.some(b => b.pts.some((p, i) => { const q = b.pts[(i + 1) % b.pts.length], ex = q[0] - p[0], ez = q[1] - p[1], dx = t[0] - e[0], dz = t[2] - e[2], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-12) return false; const u = ((p[0] - e[0]) * ez - (p[1] - e[2]) * ex) / den, v = ((p[0] - e[0]) * dz - (p[1] - e[2]) * dx) / den; return u > 0 && u < 1 && v >= 0 && v <= 1 && e[1] + (t[1] - e[1]) * u <= b.top; }));

test('nothing that can be seen is ever called hidden', () => {
  let hid = 0, asked = 0;
  for (let k = 0; k < 40; k++) {
    const list = town(90), H = createHidden(); for (const b of list) H.block(b.pts, b.top); let e; do e = [span(-250, 250), span(1, 4), span(-250, 250)]; while (list.some(b => inside(b.pts, e[0], e[2])));
    const a = span(0, 6.283), narrow = k % 2; H.look({ x: e[0], y: e[1], z: e[2] }, 420, narrow ? Math.sin(a) : 0, narrow ? Math.cos(a) : 0, narrow ? Math.cos(1) : -2);
    for (let n = 0; n < 120; n++) { const x = span(-320, 320), z = span(-320, 320), w = span(.5, 20), d = span(.5, 20), y = span(.3, 25); asked++; if (!H.box(x - w, z - d, x + w, z + d, y)) continue; hid++;
      for (let i = 0; i < 60; i++) { const t = [x + span(-w, w), span(0, y), z + span(-d, d)]; if (i < 8) { t[0] = x + (i & 1 ? w : -w); t[2] = z + (i & 2 ? d : -d); t[1] = i & 4 ? y : .01; } assert(blocked(list, e, t), `seen from ${e.map(v => v.toFixed(1))} at ${t.map(v => v.toFixed(1))}`); } }
  }
  assert(hid > asked * .1, `and it finds plenty: ${hid} of ${asked}`);
});

test('a tower behind a low house shows, a house behind a tower does not, and underground nothing is left out', () => {
  const H = createHidden(); H.block([[-20, 30], [20, 30], [20, 50], [-20, 50]], 10); H.look({ x: 0, y: 2, z: 0 });
  assert(H.box(-5, 80, 5, 90, 8)); assert(!H.box(-5, 80, 5, 90, 60)); assert(!H.box(-5, 80, 90, 90, 8), 'it sticks out at the side'); assert(!H.box(-5, 10, 5, 20, 8), 'in front of it'); H.look({ x: 0, y: -3, z: 0 }); assert(!H.box(-5, 80, 5, 90, 8));
  H.look({ x: 0, y: 2, z: 0 }); H.on = false; assert(!H.box(-5, 80, 5, 90, 8), 'switched off');
});

test('a building only counts while it is drawn', () => { let there = false; const H = createHidden(); H.block([[-20, 30], [20, 30], [20, 50], [-20, 50]], 10, () => there); H.look({ x: 0, y: 2, z: 0 }); assert(!H.box(-5, 80, 5, 90, 8)); there = true; H.look({ x: 0, y: 2, z: .1 }); assert(H.box(-5, 80, 5, 90, 8)); });
