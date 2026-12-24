// Draws the buildings and objects of navigation.js into the East End's tiles: the same merged triangles, no extra draws.
import { wallOf } from './navigation.js';
const num = c => typeof c === 'number' ? c : parseInt(c.slice(1), 16), each = (c, f) => [16, 8, 0].reduce((a, k) => a | f(num(c) >> k & 255) << k, 0);
const paint = c => { const m = Math.max(num(c) >> 16, num(c) >> 8 & 255, num(c) & 255); return m > 185 ? each(c, v => Math.round(v * 185 / m)) : num(c); }; // brighter than this and the city's shader takes it for a lamp
export const ground = c => c === 'grass' ? 0x42523a : each(c, v => Math.max(76, Math.min(150, v))); // darker is asphalt to the shader, brighter is road paint
export const signsOf = own => [...own.mine.map(b => b[4]), ...own.objects, ...own.rows].flatMap(t => t.parts || []).filter(p => p.sign);

export function ownLook({ box, wall, quad, fill, glow }, sign) {
  function parts(list, F) { // F(face) = { a: left end, u: to the right, n: out of the wall }
    for (const p of list || []) { const f = F(p.face); if (!f) continue; const O = (x, d) => [f.a[0] + f.u[0] * x + f.n[0] * d, f.a[1] + f.u[1] * x + f.n[1] * d], V = (x, d, y) => { const o = O(x, d); return [o[0], y, o[1]]; }, ang = Math.atan2(f.u[1], f.u[0]), { x = 0, y = 0, w = 1, h = 1, at = 0 } = p;
      if (p.box) { const out = p.out ?? .15; box(...O(x + w / 2, at + out / 2), y, w, out, h, paint(p.box), ang); }
      else if (p.window) { const u = (p.seed || 0) * 7 / 16; wall(O(x, at + .04), O(x + w, at + .04), y, y + h, 0xffffff, 'glass', p.window / 16, (p.rows || 1) / 16, u, u); }
      else if (p.awning) { const n = p.stripe ? Math.max(2, Math.round(w / .8)) : 1, out = at + (p.out ?? 1.4), low = y - (p.drop ?? .5); for (let i = 0; i < n; i++) { const a = x + i * w / n, b = a + w / n; quad('solid', V(a, at + .03, y), V(b, at + .03, y), V(b, out, low), V(a, out, low), paint(i % 2 ? p.stripe : p.awning)); } }
      else if (p.sign) sign(O(x, at + .12), O(x + w, at + .12), y, h, p.sign, p.bg);
      else if (p.lamp) { box(...O(x, at + .1), y - .08, .16, .16, .16, 0xffe2b0, ang); glow(...O(x, at + .3), y, num(p.color || '#ffc880'), p.lamp); } }
  }
  function building([pts, h, , , t]) {
    const { a: A, c: C, n, L: W } = t.front, u = [(C[0] - A[0]) / W, (C[1] - A[1]) / W], faces = { front: { a: A, u, n } }, top = h + (t.parapet ?? .5);
    const F = (f = 'front') => faces[f] ||= (w => w && { a: w.a, u: [(w.c[0] - w.a[0]) / w.L, (w.c[1] - w.a[1]) / w.L], n: w.n })(wallOf(pts, f === 'left' ? [-u[0], -u[1]] : u));
    pts.forEach((a, i) => { const c = pts[(i + 1) % pts.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < .05) return; const color = paint(a === A && c === C || a === C && c === A ? t.wall : t.sides || t.wall);
      if (t.finish === 'brick') { const n = Math.max(1, Math.round(L / 2)), P = k => [a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n]; for (let k = 0; k < n; k++) wall(P(k), P(k + 1), -.25, h, color, 'brick', .52 / 16, h / 2.1 / 16, 1.74 / 16, 0); } // the bit of the brick shader between two windows, again and again
      else if (t.finish === 'boards') wall(a, c, -.25, h, color, 'wood', 0, h / 2.4 / 16, 1.02 / 16, 0); else wall(a, c, -.25, h, color); wall(a, c, h, top, paint(t.trim || t.wall)); });
    fill(pts, h, paint(t.roof || 0x36363e), 'solid'); parts(t.parts, F);
  }
  return { building, object: o => parts(o.parts, () => ({ a: o.at, n: o.out, u: [o.out[1], -o.out[0]] })) };
}
