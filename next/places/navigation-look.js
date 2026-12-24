// Draws the buildings and objects of navigation.js into the East End's tiles: the same merged triangles, no extra draws.
import { wallOf } from './navigation.js';
const num = c => typeof c === 'number' ? c : parseInt(c.slice(1), 16), each = (c, f) => [16, 8, 0].reduce((a, k) => a | f(num(c) >> k & 255) << k, 0);
const paint = c => { const m = Math.max(num(c) >> 16, num(c) >> 8 & 255, num(c) & 255); return m > 226 ? each(c, v => Math.round(v * 226 / m)) : num(c); }; // brighter than this and the city's shader takes it for a lamp
export const ground = c => c === 'grass' ? 0x42523a : c === 'paint' ? 0xb6b9b7 : each(c, v => Math.max(76, Math.min(150, v))); // darker is asphalt to the shader, brighter is road paint
export const signsOf = own => [...own.mine.map(b => b[4]), ...own.objects, ...own.rows].flatMap(t => t.parts || []).filter(p => p.sign);

export function ownLook({ box, wall, quad, fill, glow }, sign, mural) {
  function parts(list, F) { // F(face) = { a: left end, u: to the right, n: out of the wall }
    for (const p of list || []) { const f = F(p.face); if (!f) continue; const O = (x, d) => [f.a[0] + f.u[0] * x + f.n[0] * d, f.a[1] + f.u[1] * x + f.n[1] * d], V = (x, d, y) => { const o = O(x, d); return [o[0], y, o[1]]; }, ang = Math.atan2(f.u[1], f.u[0]), { x = 0, y = 0, w = 1, h = 1, at = 0 } = p;
      if (p.box) { const out = p.out ?? .15; box(...O(x + w / 2, at + out / 2), y, w, out, h, paint(p.box), ang); }
      else if (p.window) { const u = (p.seed || 0) * 7 / 16; wall(O(x, at + .04), O(x + w, at + .04), y, y + h, 0xffffff, 'glass', p.window / 16, (p.rows || 1) / 16, u, u); }
      else if (p.awning) { const n = p.stripe ? Math.max(2, Math.round(w / .8)) : 1, out = at + (p.out ?? 1.4), low = y - (p.drop ?? .5); for (let i = 0; i < n; i++) { const a = x + i * w / n, b = a + w / n; quad('solid', V(a, at + .03, y), V(b, at + .03, y), V(b, out, low), V(a, out, low), paint(i % 2 ? p.stripe : p.awning)); } }
      else if (p.sign) sign(O(x, at + .12), O(x + w, at + .12), y, h, p.sign, p.bg);
      else if (p.gable) { const D = -(p.depth ?? 6), m = x + w / 2, o = .35, r = p.rise, c = paint(p.roof || p.gable); for (const d of [.02, D]) quad('solid', V(x, d, y), V(x + w, d, y), V(m, d, y + r), V(m, d, y + r), paint(p.gable)); for (const e of [x - o, x + w + o]) quad('solid', V(e, o, y - o * r / w), V(m, o, y + r + .1), V(m, D - o, y + r + .1), V(e, D - o, y - o * r / w), c); }
      else if (p.umbrella) { const R = w / 2, c = paint(p.umbrella), rim = i => V(x + R * Math.cos(i * .7854), at + R * Math.sin(i * .7854), y - .45); for (let i = 0; i < 8; i += 2) quad('solid', V(x, at, y), rim(i), rim(i + 1), rim(i + 2), c); box(...O(x, at), .7, .06, .06, y - .75, 0x3a3c40, ang); }
      else if (p.diamond) quad('solid', V(x, at, y), V(x + w / 2, at, y + w / 2), V(x, at, y + w), V(x - w / 2, at, y + w / 2), paint(p.diamond));
      else if (p.fence) wall(O(x, at), O(x + w, at), y, y + h, num(p.fence), 'links', w / 2, 1);
      else if (p.art !== undefined) mural(O(x, at + .06), O(x + w, at + .06), y, y + h, p.art);
      else if (p.patch) { const l = p.lift ?? .09, o = at + (p.out ?? 1), k = p.skew || 0; quad('street', V(x, at, l), V(x + w, at, l), V(x + w + k, o, l), V(x + k, o, l), ground(p.patch)); }
      else if (p.lamp) { box(...O(x, at + .1), y - .08, .16, .16, .16, 0xffe2b0, ang); glow(...O(x, at + .3), y, num(p.color || '#ffc880'), p.lamp); } }
  }
  function face(a, c, L, y, to, color, kind, bay, floor) { // one wall from height y to height `to`
    if (kind === 'brick') { const n = Math.max(1, Math.round(L / 2)), P = k => [a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n]; for (let k = 0; k < n; k++) wall(P(k), P(k + 1), y, to, num(color), 'brick', .52 / 16, (to - y) / 2.1 / 16, 1.74 / 16, 0); } // the bit of the brick shader between two windows, again and again
    else if (kind === 'boards') wall(a, c, y, to, num(color), 'wood', 0, (to - y) / 2.4 / 16, 1.02 / 16, 0);
    else if (!kind || kind === 'flat') wall(a, c, y, to, paint(color));
    else wall(a, c, y, to, num(color), kind === 'brickwork' ? 'brick' : kind, Math.max(1, Math.round(L / bay)) / 16, Math.max(1, Math.round((to - y) / floor)) / 16, Math.floor(Math.abs(a[0] * 7 + a[1]) % 64) / 16, Math.floor(to) / 16);
  }
  function building([pts, h, , , t]) {
    const { a: A, c: C, n, L: W } = t.front, u = [(C[0] - A[0]) / W, (C[1] - A[1]) / W], faces = { front: { a: A, u, n } }, top = h + (t.parapet ?? .5), turn = Math.sign(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0));
    const F = (f = 'front') => faces[f] ||= (w => w && { a: w.a, u: [(w.c[0] - w.a[0]) / w.L, (w.c[1] - w.a[1]) / w.L], n: w.n })(wallOf(pts, f === 'left' ? [-u[0], -u[1]] : u));
    pts.forEach((a, i) => { const c = pts[(i + 1) % pts.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < .05) return; const isFront = a === A && c === C || a === C && c === A, e = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], out = [e[1] * turn, -e[0] * turn], f = out[0] * n[0] + out[1] * n[1], l = out[0] * u[0] + out[1] * u[1], side = isFront || f > .7 ? 'bands' : f < -.7 ? 'backBands' : l < 0 ? 'leftBands' : 'rightBands';
      let y = -.25; for (const [to, color, kind, bay = 3.2, floor = 3.1] of t[side] || t.bands || [[h, isFront ? t.wall : t.sides || t.wall, t.finish]]) { face(a, c, L, y, to, color, kind, bay, floor); y = to; } wall(a, c, h, top, paint(t.trim || t.wall)); });
    fill(pts, h, paint(t.roof || 0x36363e), 'solid'); parts(t.parts, F);
  }
  return { building, object: o => parts(o.parts, () => ({ a: o.at, n: o.out, u: [o.out[1], -o.out[0]] })) };
}

// Murals 4 to 7, our own drawings, 512 x 256: big flowers on black, a garden, a washing line, ink shapes.
const blob = (g, c, x, y, a, b = a, r = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); }, wash = (g, c) => { g.fillStyle = c; g.fillRect(0, 0, 512, 256); }, shape = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y]) => g.lineTo(x, y)); g.fill(); };
export const paintings = [
  g => { wash(g, '#15171a'); for (let i = 0; i < 26; i++) blob(g, '#2f6a4a', i * 83 % 512, 90 + i * 47 % 170, 26, 9, i); for (let i = 0; i < 15; i++) { const x = 20 + i * 131 % 480, y = 95 + i * 59 % 150, c = ['#d8584a', '#e89aa8', '#4a8ab8', '#e8b878'][i % 4]; for (let k = 0; k < 7; k++) blob(g, c, x + 19 * Math.cos(k * .9), y + 19 * Math.sin(k * .9), 16, 12, k * .9); blob(g, '#f4e0b0', x, y, 8); } },
  g => { wash(g, '#5aa0c4'); blob(g, '#f0b060', 120, 50, 26); for (let i = 0; i < 16; i++) blob(g, ['#2a6a58', '#3f8a5a', '#1f4a5a'][i % 3], i * 37, 235 - i * 29 % 60, 44, 60); for (let i = 0; i < 5; i++) { shape(g, '#5a3a34', [50 + i * 105, 256], [58 + i * 105, 110], [66 + i * 105, 110], [78 + i * 105, 256]); for (let k = 0; k < 6; k++) blob(g, ['#7ab060', '#c86a58', '#e0a858'][(i + k) % 3], 62 + i * 105 + 34 * Math.cos(k * 1.05), 100 + 26 * Math.sin(k * 1.05), 20, 10, k); } for (let i = 0; i < 12; i++) blob(g, ['#e86a70', '#f0d890', '#7a5aa0'][i % 3], 20 + i * 43, 215 + i * 31 % 34, 9); },
  g => { wash(g, '#e08a90'); g.strokeStyle = '#6a2a30'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 34); g.quadraticCurveTo(256, 64, 512, 30); g.stroke(); shape(g, '#c89a30', [96, 50], [150, 52], [144, 110], [182, 190], [66, 188], [104, 110]); shape(g, '#2f5a8a', [220, 56], [300, 56], [318, 92], [292, 98], [292, 170], [228, 170], [228, 98], [204, 92]); for (const x of [340, 372]) shape(g, '#f0e4d0', [x, 54], [x + 20, 54], [x + 20, 118], [x + 36, 132], [x + 2, 132]); shape(g, '#7a4a80', [418, 50], [476, 48], [490, 150], [404, 152]); for (let i = 0; i < 9; i++) { const x = 14 + i * 60; for (const s of [-1, 1]) blob(g, '#3f8a5a', x + s * 12, 226, 30, 8, s * -.9); blob(g, '#e8c040', x, 218, 6, 17); } },
  g => { wash(g, '#17181b'); for (let i = 0; i < 22; i++) { const x = i * 97 % 512, y = i * 61 % 256; blob(g, ['#c8c8c4', '#6a6c70', '#3a3c40', '#e8e6de'][i % 4], x, y, 16 + i * 13 % 40, 7 + i * 7 % 16, i * .8); } blob(g, '#f0e8dc', 300, 120, 82, 58); blob(g, '#b8322c', 300, 120, 72, 48); blob(g, '#e8b030', 455, 128, 18, 62, .1); for (let i = 0; i < 5; i++) blob(g, '#f0e8dc', 262 + i * 19, 120 + (i % 2) * 10, 9, 15); },
];
