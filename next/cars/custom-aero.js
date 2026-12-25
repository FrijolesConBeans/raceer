// Bolt-on body parts: spoiler, front splitter, side skirts, rear diffuser. They are swept along the car's own outline (custom-fit.js)
// and always reach a little way into the body, so there is no gap and nothing floats. All of them together are two draws: one in the
// car's paint, one in black and metal.
import * as T from 'three';
import { Solid, box, cut, loft, loose, partsOf, rod, shade } from './custom-parts.js';
import { FACTORY_PARTS, SHAPE, shape } from './custom-fit.js';
import { PAINT, bodyMaterial } from './custom-paint.js';

const SLOTS = ['spoiler', 'splitter', 'skirts', 'diffuser'];
const GLOSS = shade('#08090b', .16, .2), CARBON = shade('#15171b', .40, .25), METAL = shade('#aab0b7', .25, .9);
const mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);

// Factory wings, lips and flaps leave while a new part is in their place.
export function trim(S, style) {
  for (const slot of SLOTS) { const boxes = FACTORY_PARTS[S.id][slot]; if (!boxes) continue; const on = style[slot] !== 'none';
    for (const mesh of S.meshes()) { if (!on) { cut(mesh, slot, null); continue; } if (mesh.userData.cuts?.has(slot)) continue; let hit = null; for (const b of boxes) { const h = loose(mesh, b[6] || /./, b); if (h) { if (!hit) hit = h; else h.forEach((v, i) => { if (v) hit[i] = 1; }); } } if (hit) cut(mesh, slot, hit); } }
}

// The outline from the right wheel arch round the middle to the left one, with the way out at every point. s: 0 middle, 1 at the arch.
function around(half) {
  const all = [...half.slice(1).reverse().map(([x, z]) => [-x, z]), ...half], n = all.length;
  return all.map(([x, z], i) => { const a = all[Math.max(0, i - 1)], b = all[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; if (nx * x + nz * (z - half.at(-1)[1]) < 0) { nx = -nx; nz = -nz; } return { x, z, nx, nz, s: Math.abs(i - (n - 1) / 2) / ((n - 1) / 2) }; });
}
// Sweep a convex section, given as [out, y] corners, along an outline.
const sweep = (path, section) => { const rings = path.map(p => section(p.s, p).map(([o, y]) => [p.x + p.nx * o, y, p.z + p.nz * o])); const [a, b, c] = rings[rings.length >> 1], n = path[path.length >> 1], q = rings[(rings.length >> 1) + 1][0];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [q[0] - a[0], q[1] - a[1], q[2] - a[2]], f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], mid = rings[rings.length >> 1].reduce((s, r) => r.map((k, i) => s[i] + k / rings[0].length), [0, 0, 0]);
  const out = [(a[0] + b[0]) / 2 - mid[0], (a[1] + b[1]) / 2 - mid[1], (a[2] + b[2]) / 2 - mid[2]]; return loft(f[0] * out[0] + f[1] * out[1] + f[2] * out[2] > 0 ? rings : rings.map(r => [...r].reverse())); }; // faces must look outwards, whichever way the outline runs
const plank = (into, out, top, thick, nose = .4) => [[into, top], [into, top - thick], [out - thick * nose, top - thick], [out, top - thick * .62], [out, top - thick * .3], [out - thick * nose, top]];
const wall = (into, out, low, high) => [[into, high], [into, low], [out, low], [out, high]];
// A flat plate standing up: corners are [a, y] in its own plane, from .. to is its thickness.
const fin = (corners, x, thick, plane = 'x') => { const n = corners.length, at = e => corners.map(([z, y]) => plane === 'x' ? [x + e, y, z] : [z, y, x + e]), A = at(-thick / 2), B = at(thick / 2), out = []; const c2 = corners.map(p => new T.Vector2(...p)), faces = T.ShapeUtils.triangulateShape(c2, []), turn = T.ShapeUtils.area(c2) > 0 ? 1 : 0;
  for (const [i, j, k] of faces) out.push(...(turn ? [B[i], B[k], B[j], A[i], A[j], A[k]] : [B[i], B[j], B[k], A[i], A[k], A[j]])); for (let i = 0; i < n; i++) { const j = (i + 1) % n; out.push(...(turn ? [A[i], B[j], A[j], A[i], B[i], B[j]] : [A[i], A[j], B[j], A[i], B[j], B[i]])); } return out; };

function splitter(kind, S, F, black) {
  const [low] = SHAPE[S.id].front, path = around(F.nose).filter(p => p.s < .985), race = kind === 'race', reach = race ? .085 : .034, thick = race ? .015 : .022, y = low + .004;
  black.add(sweep(path, s => plank(-.16, reach * (1 - .55 * ease(Math.max(0, (s - .72) / .28))), y, thick)), race ? CARBON : GLOSS);
  black.add(sweep(path, () => wall(-.035, -.012, y - .004, y + .062)), CARBON); // behind the bumper's edge: closes any gap above the plate
  if (!race) return;
  for (const e of [-1, 1]) { // two stays, and a fence at each end
    const chin = F.chin.reduce((b, p) => Math.abs(p[0] - .34) < Math.abs(b[0] - .34) ? p : b), foot = F.nose.reduce((b, p) => Math.abs(p[0] - .36) < Math.abs(b[0] - .36) ? p : b);
    black.add(rod([foot[0] * e, y - .004, foot[1] + reach * .72], [chin[0] * e, .325, chin[1] - .02], .0045, .0045, 8), METAL); black.add(rod([foot[0] * e, y - .002, foot[1] + reach * .72], [foot[0] * e, y + .006, foot[1] + reach * .72], .011, .009, 10), METAL);
    const side = path.filter(p => Math.sign(p.x) === e && p.s > .70 && p.s < .93).sort((a, b) => a.s - b.s), ring = side.map((p, i) => { const t = i / (side.length - 1), o = reach * (1 - .55 * ease(Math.max(0, (p.s - .72) / .28))) - .007, h = .050 * Math.sin(Math.PI * (.12 + .60 * t)); return [[o - .003, y - .004], [o + .003, y - .004], [o + .003, y + h], [o - .003, y + h]].map(([q, v]) => [p.x + p.nx * q, v, p.z + p.nz * q]); });
    black.add(loft(e > 0 ? ring : ring.map(r => [...r].reverse())), CARBON);
  }
}

function skirts(kind, S, F, black) {
  const [low] = SHAPE[S.id].sill, n = F.sill.length, race = kind === 'race', y = low + .004, reach = race ? .062 : .030, thick = race ? .013 : .024, end = s => ease(Math.min(1, s / .10)) * ease(Math.min(1, (1 - s) / .06));
  const path = F.sill.map(([x, z], i) => { const a = F.sill[Math.max(0, i - 1)], b = F.sill[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { x, z, nx: (b[1] - a[1]) / l, nz: -(b[0] - a[0]) / l, s: 1 - i / (n - 1) }; }); // s: 0 at the front wheel
  black.add(sweep(path, s => plank(-.10, mix(-.004, reach, end(s)), y, thick)), race ? CARBON : GLOSS, { mirror: true }); black.add(sweep(path, () => wall(-.045, -.010, y - .004, y + .06)), CARBON, { mirror: true });
  if (!race) return;
  const back = path.filter(p => p.s > .74 && p.s < .985).reverse(); black.add(sweep(back.reverse(), s => { const t = (s - .74) / .25, o = reach * end(s) - .006, h = .088 * ease(Math.min(1, t * 1.15)) * (t > .93 ? .75 : 1); return wall(o - .006, o, y - .004, y + .004 + h); }), CARBON, { mirror: true }); // a fence that climbs towards the back wheel
  for (const s of [.24, .46]) { const p = path.reduce((b, q) => Math.abs(q.s - s) < Math.abs(b.s - s) ? q : b); black.add(rod([p.x + reach * .75, y - .002, p.z], [p.x - .015, y + .075, p.z], .004, .004, 8), METAL, { mirror: true }); }
}

function diffuser(kind, S, F, black) {
  const H = SHAPE[S.id], [half, y] = H.out, race = kind === 'race', reach = race ? .070 : .026, thick = .014, zf = H.rear[1] - .02, yf = Math.min(.150, y - .012), bottom = Math.max(race ? .098 : .112, y - (race ? .125 : .085)), wide = race ? half : half * .94;
  const back = x => { const t = F.tail, a = Math.abs(x); for (let i = 1; i < t.length; i++) if (t[i][0] >= a) { const f = (a - t[i - 1][0]) / (t[i][0] - t[i - 1][0] || 1); return mix(t[i - 1][1], t[i][1], f); } return t.at(-1)[1]; };
  const xs = Array.from({ length: 21 }, (_, i) => mix(-wide, wide, i / 20)), ends = x => reach * (1 - .5 * (Math.abs(x) / wide) ** 6), lip = x => back(x) - ends(x);
  black.add(loft(xs.map(x => { const z = lip(x); return [[x, yf, zf], [x, yf - thick, zf], [x, y - thick, z + .012], [x, y - thick * .4, z], [x, y, z + .004]]; })), CARBON); // the ramp
  black.add(loft(xs.map(x => { const z = back(x) + .014, h = Math.max(.05, H.rear[0] + .055 - y); return [[x, y + h, z + .03], [x, y - .006, z + .03], [x, y - .006, z], [x, y + h, z]]; })), CARBON); // closes the gap up to the bumper
  const fins = race ? [-.94, -.62, -.31, .31, .62, .94] : [-.82, -.30, .30, .82];
  for (const f of fins) { const x = f * wide, z = lip(x), tall = race && Math.abs(f) > .9, low = tall ? bottom - .004 : bottom, front = zf - (race ? .02 : .12), on = q => mix(y, yf, (q - z) / (zf - z)) - thick * .7;
    black.add(fin([[front, on(front)], [mix(front, z, .35), mix(on(mix(front, z, .35)), low, .8)], [z + .03, low], [z - (race ? .010 : 0), mix(low, y, .30)], [z + (race ? .002 : .006), y - thick * .5]], x, race ? .008 : .010), GLOSS); }
}

// ---- Spoilers
function lip(kind, S, F, paint) {
  const H = SHAPE[S.id], duck = kind === 'duck', span = H.deck, tall = (duck ? .078 : .032) * (H.edge ? .55 : 1), toe = duck ? .17 : .085, over = (duck ? .045 : .014) + (H.over || 0) * (duck ? 1.25 : .45), rings = [];
  const N = 20, T5 = [0, .25, .5, .75, 1], line = T5.map(t => F.even(x => F.top(x, F.edge(x) + toe * (1 - t)), span, N)); // the boot under it, from its front edge to its back
  for (let i = -N; i <= N; i++) { const j = Math.abs(i), x = i / N * span, k = j / N, fade = 1 - k ** 6, E = F.edge(x), h = tall * fade, o = over * (1 - .5 * k ** 4), y1 = line[4][j], rise = h * (1 + o / toe * .9);
    const up = T5.map((t, n) => [x, line[n][j] + h * t ** 1.7 - .006 * (1 - t) - (1 - fade) * .006, E + toe * (1 - t)]); // the top sweeps up from flush with the boot
    rings.push([[x, line[0][j] - .024, E + toe], ...up, [x, y1 + rise + .002, E - o], [x, y1 + rise - .011 * (.4 + .6 * fade), E - o + .002], [x, y1 + h * .25 - .016, E - o * .25 + .004], [x, y1 - .034, E + .022]]); }
  paint.add(loft(rings.reverse()), S.stockPaint, { crease: 40 });
}

function wing(kind, S, F, paint, black) {
  const H = SHAPE[S.id], big = kind === 'gt', E = F.edge(0), roof = !!H.edge, half = (big ? Math.min(.80, H.half * .88) : Math.min(.70, H.deck * .93)) * (roof ? .84 : 1), chord = big ? .265 : .205, fat = big ? .62 : .80, rise = big ? (roof ? .19 : .255) : (roof ? .105 : .15), pitch = (big ? 9 : 6) * Math.PI / 180;
  const sx = big ? half * .52 : half * .66, base = F.top(sx, E + .08), y0 = Math.max(base, F.top(0, E + .08)) + rise, zMid = E + (big ? .035 : .055) - (roof ? .045 : 0), droop = x => (big ? 0 : -.030 * (Math.abs(x) / half) ** 4);
  // The blade: upside-down aerofoil, back edge up. u runs from the front edge (0) to the back (1).
  const foil = (x, scale) => { const c = chord * scale, N = 9, up = [], low = []; for (let i = 0; i <= N; i++) { const u = i / N, th = 5 * .115 * c * fat / .62 * (.2969 * Math.sqrt(u) - .126 * u - .3516 * u * u + .2843 * u ** 3 - .1015 * u ** 4) * .62 + .0012, camber = -.055 * c * 4 * u * (1 - u); up.push([u, camber + th]); if (i && i < N) low.unshift([u, camber - th]); }
    return [...up, ...low].map(([u, y]) => { const z = (.5 - u) * c; return [x, y0 + droop(x) + y * Math.cos(pitch) + (u - .5) * c * Math.sin(pitch), zMid + z * Math.cos(pitch) - y * Math.sin(pitch)]; }); };
  const xs = big ? [-1, 1] : [-1, -.97, -.9, -.75, -.5, -.25, 0, .25, .5, .75, .9, .97, 1], blade = loft(xs.map(k => foil(k * half, big ? 1 : 1 - .30 * Math.abs(k) ** 9)).reverse());
  (big ? black : paint).add(blade, big ? CARBON : S.stockPaint, { crease: 40 });
  const under = z => y0 + (zMid - z) * Math.tan(pitch) - .010;
  for (const e of [-1, 1]) {
    const x = sx * e, t = big ? .009 : .016, e0 = Math.max(E, F.edge(x)), z1 = e0 + (big ? .165 : .140) - (roof ? .02 : 0), z0 = e0 + (big ? .050 : .055) - (roof ? .01 : 0), sit = z => F.top(x, z);
    const ring = (f, wide = t) => { const q = ease(f), a = mix(z1, zMid + chord * .20, q), b = mix(z0, zMid - chord * .16, q); return [[-wide / 2, a], [wide / 2, a], [wide / 2, b], [-wide / 2, b]].map(([d, z]) => [x + d, f < 1 ? mix(sit(z) - .014, under(z), f) : under(z) - (big ? 0 : .003), z]); };
    black.add(loft([0, .2, .4, .6, .8, 1].map(f => ring(f))), big ? CARBON : GLOSS);
    const pad = (z, d, h) => [x + d, sit(z) + h, z], P = [[-.024, z1 + .018], [.024, z1 + .018], [.024, z0 - .014], [-.024, z0 - .014]]; black.add(loft([P.map(([d, z]) => pad(z, d, -.014)), P.map(([d, z]) => pad(z, d * .92, .006))]), GLOSS); // the foot, bolted flat on the body
    if (big) for (const z of [z1 + .004, z0]) black.add(rod([x + .016 * e, sit(z) - .004, z], [x + .016 * e, sit(z) + .011, z], .0055, .0048, 8), METAL);
    if (!big) { const X = half * e, y = y0 + droop(half), c = chord * .74; black.add(fin([[zMid + c * .54, y - .026], [zMid + c * .56, y + .006], [zMid + c * .30, y + .022], [zMid - c * .50, y + .036], [zMid - c * .60, y + .030], [zMid - c * .58, y - .030]], X, .007), GLOSS); }
    if (big) { const X = half * e, c = chord; black.add(fin([[zMid + c * .58, y0 - .055], [zMid + c * .60, y0 + .012], [zMid + c * .42, y0 + .034], [zMid - c * .52, y0 + .060], [zMid - c * .60, y0 + .052], [zMid - c * .60, y0 - .062], [zMid - c * .20, y0 - .072]], X, .007), CARBON); }
  }
  if (big) { const z = zMid - chord * .485, y = under(z) + .020; black.add(box(half * 2 - .006, .017, .0035, [0, y, z]), GLOSS); } // a small upright strip along the back edge
}

export function aero(S, style) {
  trim(S, style); for (const m of S.aero || []) { m.removeFromParent(); m.geometry.dispose(); } S.aero = null; if (SLOTS.every(k => style[k] === 'none')) return;
  const F = shape(S), paint = new Solid(), black = new Solid(); S.stockPaint ||= stockPaint(S);
  if (style.splitter !== 'none') splitter(style.splitter, S, F, black); if (style.skirts !== 'none') skirts(style.skirts, S, F, black); if (style.diffuser !== 'none') diffuser(style.diffuser, S, F, black);
  if (style.spoiler === 'lip' || style.spoiler === 'duck') lip(style.spoiler, S, F, paint); else if (style.spoiler !== 'none') wing(style.spoiler, S, F, paint, black);
  S.aero = [[paint, bodyMaterial(S), 'custom panels'], [black, S.skin, 'custom aero']].filter(x => !x[0].empty).map(([solid, m, name]) => { const o = new T.Mesh(solid.geometry(), m); o.name = name; o.userData.custom = true; o.castShadow = o.receiveShadow = !S.lite; S.body.add(o); return o; });
}
export const repaintAero = S => { for (const m of S.aero || []) if (m.name === 'custom panels') m.material = bodyMaterial(S); };

// The factory paint as numbers, for panels that share the skin's material.
function stockPaint(S) {
  for (const m of S.shared) for (const [name, a] of partsOf(m)) if (PAINT[S.id].skin.test(name)) { const c = m.geometry.attributes.color, s = m.geometry.attributes.aSkin; return { color: new T.Color(c.getX(a), c.getY(a), c.getZ(a)), rough: s.getX(a), metal: s.getY(a) }; }
  return shade(PAINT[S.id].stock, .3, .3);
}
