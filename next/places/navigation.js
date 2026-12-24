// Navigation Boulevard by hand. The lines in navigation-west.js and navigation-east.js are turned into spots on the map here, and drawn by
// navigation-look.js. Plain JS: the physics uses the same outlines the look draws.
//
// Where: `cross` is the street at the corner, `east` or `west` the metres from that street's kerb, `side` north, south or middle (the green strip).
// `street` is Navigation Boulevard when left out. `node next/tools/nav.mjs list` prints every mapped building with these numbers.
// THINGS, a building:  { cross: 'North Delano Street', side: 'north', east: 12, height: 6, wall: '#a08878', parts: [...] }
//   No `depth`: it takes over the mapped building there, outline and all. With `width` and `depth` (and `back`, metres behind the kerb) it is a new box.
//   Instead of cross and side: near: [x, z], a point inside a mapped building, and facing: which way its front looks, degrees clockwise from north.
//   finish 'flat' | 'brick' | 'boards'; also sides (colour), roof (colour), parapet (metres), trim (its colour). as: 'house' = an ordinary house in this colour.
//   Tall blocks: bands: [[up to this height, colour, finish, window every .. m, floor height], ...] from the ground up, instead of wall and finish.
//   With 'stone' | 'glass' | 'brickwork' | 'shop' as finish the city's lit windows are in it. leftBands, rightBands, backBands for the other walls.
// THINGS, an object:   { cross, side, east, kerb: 1.2, solid: .3, parts: [...] }   kerb = metres from the kerb, solid = radius a car hits (leave out for none)
//   instead of parts also oak: size, wide or palm: height. Or near: [x, z] and facing instead of cross, side, east and kerb.
// Parts, seen from the street: x = metres from the left end of the front (for an object: from its middle), y = up, w, h. `face: 'left' | 'right'` puts it on that wall, `face: [x, z]` on the wall nearest to that point of the map.
//   { box: colour, x, y, w, h, out, at }          out = how thick, at = metres in front of the wall
//   { window: panes, x, y, w, h, rows, seed }     another seed lights other panes
//   { awning: colour, x, y, w, out, drop, stripe: colour }
//   { sign: 'TEXT', x, y, w, h, bg, fg, font, at }
//   { lamp: size, x, y, at, color }
//   { gable: colour, x, y, w, rise, depth, roof: colour }     a pointed front with the two slopes behind it
//   { umbrella: colour, x, y, w, at } | { diamond: colour, x, y, w, at } a warning sign | { fence: colour, x, y, w, h, at, bars: true } wire, or upright iron bars
//   { art: 0..7, x, y, w, h, at }        a mural: 0 suns, 1 waves, 2 leaves, 3 tiles, 4 flowers, 5 garden, 6 washing line, 7 ink
//   { patch: 'grass' | 'paint' or a paving colour, x, w, at, out, lift, skew }  flat on the ground
// STRETCHES: { from: 'North Delano Street', to: 'North Ennis Street' (one of them may be left out at the roundabout), strip, pavement, without: ['lamps', 'trees', 'trucks'], rows: [...] }
//   strip and pavement: 'grass' or a paving colour. without: which of the usual things go. rows: { on: side, every, start, end, kerb, and one of }
//   lamp: { height, arm, color } (arm 0 = lantern on top) | palm: height | oak: size, wide: 1.5 | parts: [...] with solid
const key = p => p.join(), len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], NAV = 'Navigation Boulevard';

// One side of a street from west to east: lines with metres along them, a new one where the street is broken (the roundabout). A divided street
// has its own lines on each side; `any` takes every piece.
export function linesOf(roads, side, street, any) {
  const from = new Map(), into = new Set(), lines = []; for (const [a, b, name, w, , one] of roads) { if (name !== street || (!any && one && b[0] > a[0] !== (side !== 'north'))) continue; const [p, q] = b[0] > a[0] ? [a, b] : [b, a]; (from.get(key(p)) || from.set(key(p), []).get(key(p))).push({ p, q, w, id: key(a) + ';' + key(b) }); into.add(key(q)); }
  for (const [k, list] of from) { if (into.has(k)) continue; const line = []; let at = list[0], s = 0; // where it forks, not into a dead end
     while (at) { const e = { ...at, s, L: len(at.p, at.q) }, turn = n => ((e.q[0] - e.p[0]) * (n.q[0] - n.p[0]) + (e.q[1] - e.p[1]) * (n.q[1] - n.p[1])) / e.L / len(n.p, n.q); line.push(e); s += e.L; at = (from.get(key(e.q)) || []).sort((a, b) => from.has(key(b.q)) - from.has(key(a.q)) || turn(b) - turn(a))[0]; } lines.push(line); }
  return lines.map(line => ({ line, end: line.at(-1).s + line.at(-1).L,
    at(s) { const e = line.findLast(e => e.s <= s) || line[0], u = s - e.s, dx = (e.q[0] - e.p[0]) / e.L, dz = (e.q[1] - e.p[1]) / e.L; return { x: e.p[0] + dx * u, z: e.p[1] + dz * u, dx, dz, half: e.w / 2 }; }, // (dz, -dx) is north of the way you walk
    near(x, z) { let out = { d: 1e9 }; for (const e of line) { const dx = (e.q[0] - e.p[0]) / e.L, dz = (e.q[1] - e.p[1]) / e.L, u = Math.max(0, Math.min(e.L, (x - e.p[0]) * dx + (z - e.p[1]) * dz)), d = Math.hypot(x - e.p[0] - dx * u, z - e.p[1] - dz * u); if (d < out.d) out = { s: e.s + u, d }; } return out; } }));
}

export function createNavigation(roads, buildings, things = [], stretches = []) {
  const made = {}, lines = (side, street = NAV, any = '') => made[side + street + any] ||= linesOf(roads, side === 'north' ? 'north' : 'south', street, any), k = side => side === 'north' ? 1 : -1;
  function corner({ side, street = NAV }, cross) { // where the cross street meets this side: { L, s, half its width }
    const ends = roads.filter(r => r[2] === cross).flatMap(r => [r[0], r[1]].map(p => [p, r])); for (const any of ['', 'any']) { const hit = lines(side, street, any).flatMap(L => ends.map(([p, r]) => ({ ...L.near(...p), r, L }))).sort((a, b) => a.d - b.d)[0]; if (!hit || hit.d > 30) continue;
      const { L, r: [a, b, , w] } = hit, c = L.at(hit.s), sin = Math.abs(((b[0] - a[0]) * c.dz - (b[1] - a[1]) * c.dx) / len(a, b)); return { L, s: hit.s, half: w / 2 / Math.max(.5, sin) }; }
    throw new Error(`${cross} does not meet ${street}`);
  }
  const dir = d => [Math.sin(d * Math.PI / 180), -Math.cos(d * Math.PI / 180)];
  const start = t => { const { L, s, half } = corner(t, t.cross); return [L, t.west !== undefined ? s - half - t.west : s + half + (t.east || 0)]; };
  const spot = (L, s, side, out) => { const c = L.at(s); return [c.x + c.dz * k(side) * (c.half + out), c.z - c.dx * k(side) * (c.half + out)]; }; // out = metres behind the kerb
  function strip(L, s) { // the two kerbs of the green strip, seen from the south lane
    const c = L.at(s), n = lines('north').map(M => ({ ...M.near(c.x, c.z), M })).sort((a, b) => a.d - b.d)[0], m = n.M.at(n.s), wide = n.d - c.half - m.half; if (wide < 1) return null; const t = m.half / n.d; return { A: [c.x + c.dz * c.half, c.z - c.dx * c.half], B: [m.x + (c.x - m.x) * t, m.z + (c.z - m.z) * t], wide }; }
  function object(t, L, s) { // a spot, and which way its front looks: at the road
    const c = L.at(s), q = k(t.side), out = [-c.dz * q, c.dx * q]; if (t.side !== 'middle') return { at: spot(L, s, t.side, t.kerb ?? 1.2), out };
    const g = strip(L, s); return g && { at: mix(g.A, g.B, t.kerb === undefined ? .5 : t.kerb / g.wide), out: [-c.dz, c.dx], room: g.wide };
  }
  const mapped = (t, L) => buildings.map(([pts, h, kind], i) => { // every building with a front on this side, measured the way an entry is
    const m = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]), c = L.near(...m); if (c.d > 70) return null; const at = L.at(c.s), out = [-at.dz * k(t.side), at.dx * k(t.side)]; if ((m[0] - at.x) * out[0] + (m[1] - at.z) * out[1] > 0) return null; const front = wallOf(pts, out); if (!front) return null;
    const S = pts.map(p => L.near(...p)), back = Math.min(...S.map(p => p.d)) - at.half; return back > 30 ? null : { i, s0: Math.min(...S.map(p => p.s)), s1: Math.max(...S.map(p => p.s)), back, front, h, kind, pts }; }).filter(Boolean);

  const mine = [], objects = [], taken = new Set();
  for (const t of things) {
    if (t.near) { const n = dir(t.facing || 0); if (!t.height) { objects.push({ ...t, at: t.near, out: n }); continue; } const b = buildings.find(b => inside(b[0], ...t.near)); if (!b) throw new Error('No mapped building at ' + t.near); taken.add(b[0]); mine.push([b[0], t.height, t.as || 'own', undefined, { ...t, front: wallOf(b[0], n) }]); continue; }
    const [L, s] = start(t), west = t.west !== undefined; if (!t.height) { const o = object(t, L, s); if (!o) throw new Error(`No green strip at ${t.cross}`); objects.push({ ...t, ...o }); continue; }
    if (t.depth) { const s0 = west ? s - t.width : s, side = t.side === 'south' ? 'south' : 'north', ends = [spot(L, s0, side, t.back ?? 2.5), spot(L, s0 + t.width, side, t.back ?? 2.5)], [a, c] = side === 'north' ? ends : ends.reverse(), l = len(a, c), n = [-(c[1] - a[1]) / l, (c[0] - a[0]) / l], far = p => [p[0] - n[0] * t.depth, p[1] - n[1] * t.depth]; mine.push([[a, c, far(c), far(a)], t.height, 'own', undefined, { ...t, front: { a, c, n, L: l } }]); continue; }
    const p = west ? s - .5 : s + .5, b = mapped(t, L).filter(b => b.s0 <= p && b.s1 >= p).sort((a, b) => a.back - b.back)[0]; if (!b) throw new Error(`No mapped building ${west ? t.west + ' m west' : t.east + ' m east'} of ${t.cross}, ${t.side} side: give it a width and depth`); taken.add(b.pts); mine.push([b.pts, t.height, 'own', undefined, { ...t, front: b.front }]);
  }
  function ends(t, side) { // of a stretch: two corners on one unbroken line. Without `from` or `to` it runs to where the line ends
    const q = { side, street: t.street }, a = t.from && corner(q, t.from), b = t.to && corner(q, t.to), L = (a || b).L; if (a && b && a.L !== b.L) throw new Error(`The street is broken between ${t.from} and ${t.to}: make it two stretches`); return [a || { L, s: 0, half: 0 }, b || { L, s: L.end, half: 0 }]; }
  const clear = (x, z) => roads.every(([a, b, , w]) => { const L = len(a, b), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, u = Math.max(0, Math.min(L, (x - a[0]) * dx + (z - a[1]) * dz)); return Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u) > w / 2 + .8; }); // rows skip the streets they come across
  const roadsOf = new Map(), rows = []; for (const t of stretches) {
    for (const side of ['north', 'south']) { const [a, b] = ends(t, side); for (const e of a.L.line) if (e.s + e.L / 2 > a.s && e.s + e.L / 2 < b.s) roadsOf.set(e.id, t); }
    for (const r of t.rows || []) { const q = { ...r, side: r.on, street: t.street }, [a, b] = ends(t, r.on); for (let s = a.s + a.half + (r.start ?? 4); s < Math.min(b.s - b.half - 2, a.s + a.half + (r.end ?? 1e9)); s += r.every) { const o = object(q, a.L, s); if (o && !(o.room < 2.6) && clear(...o.at)) rows.push({ ...q, ...o }); } }
  }
  const solid = [...objects, ...rows].map(o => [...o.at, o.solid ?? (o.lamp && !o.parts ? .2 : o.palm || o.oak ? .3 : 0)]).filter(o => o[2]);
  const kerbs = (x, z) => { const n = lines('south').map(L => ({ L, ...L.near(x, z) })).sort((a, b) => a.d - b.d)[0]; return strip(n.L, n.s); };
  return { mine, taken, objects, rows, solid, corner, mapped, kerbs, stretch: r => roadsOf.get(key(r.a) + ';' + key(r.b)) };
}
function inside(p, x, z) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }
// The walls of an outline: a is the left end as you stand in front of it, c the right, n points out of it.
const walls = pts => { const turn = Math.sign(pts.reduce((a, p, i) => { const n = pts[(i + 1) % pts.length]; return a + p[0] * n[1] - n[0] * p[1]; }, 0)); return pts.flatMap((a, i) => { const c = pts[(i + 1) % pts.length], L = len(a, c); return L < .5 ? [] : [{ a: turn > 0 ? c : a, c: turn > 0 ? a : c, n: [(c[1] - a[1]) / L * turn, -(c[0] - a[0]) / L * turn], L, m: mix(a, c, .5) }]; }); };
const best = (list, score) => list.reduce((b, w) => { const s = score(w); return s > b[0] ? [s, w] : b; }, [-1e9, null])[1];
export const wallOf = (pts, way) => best(walls(pts), ({ n, L, m }) => { const face = n[0] * way[0] + n[1] * way[1]; return face < .6 ? -Infinity : L * face + 1.5 * (m[0] * way[0] + m[1] * way[1]); }); // the long, forward one that looks along `way`
export const wallAt = (pts, p) => best(walls(pts).filter(w => w.L > 2), w => -len(w.m, p)); // the one whose middle is nearest to a point
