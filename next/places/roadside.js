// What stands along the three rally roads: marker posts, chevrons and mirrors in the bends, tyre stacks, bales, ranch fence. Models in furniture.js.
// Only pictures: a car knocks the loose ones over and feels nothing, so times and driving are as they were.
import { createProps } from '../light/props.js';
import { roadKinds } from './furniture.js';
import { createTurf } from '../light/turf.js';
import * as T from 'three';

const seeded = s => () => ((s = Math.imul(s, 1664525) + 1013904223 >>> 0) / 4294967296), turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function roadside(K, layout, place, ground) { // ground: the height of the land where it isn't what the car drives on
  const loop = place === 'akagi', pts = layout.centerline, N = pts.length - 1, hw = layout.halfWidth || 7, H = layout.heightAt || (() => 0), rnd = seeded(place.length * 977), P = createProps(K, roadKinds(), K.dress('prop', K.lambert(), { sun: 'sunQuick', lift: '+vec3(0.,.12,0.)' }), { ground: H, most: { low: 90, medium: 220, high: 380 } });
  const at = i => pts[loop ? (i % N + N) % N : Math.max(0, Math.min(N, i))], head = p => Math.atan2(p.dirX, p.dirZ), bend = (i, k = 7) => turn(head(at(i - k)), head(at(i + k)));
  // l metres to the left (+) or right (-) of the middle, `yaw` 0 = its front to the traffic that comes towards it
  const put = (kind, i, l, { yaw = 0, size = 1, color = 0xffffff, clear = hw + .5, along = 0, lean = 0 } = {}) => { const p = at(i), x = p.x + p.dirZ * l + p.dirX * along, z = p.z - p.dirX * l + p.dirZ * along; if (layout.nearest(x, z).dist < clear || layout.obstacles?.some(o => Math.hypot(o.x - x, o.z - z) < o.r + .5)) return; P.put(kind, x, H(x, z) - .04, z, head(p) + Math.PI + yaw, size, color, lean); };
  if (loop) {
    let last = -99; for (let i = 0; i < N; i++) { const b = bend(i); if (Math.abs(b) < .16 || i - last < 6) continue; last = i; const out = b > 0 ? -1 : 1; for (let k = 0; k < 4; k++) put('tyres', i, out * 15.45, { along: k * .66, clear: 14.5 }); if (Math.abs(b) > .26) put(b > 0 ? 'bendLeft' : 'bend', i, out * 17.3, { yaw: out * .5, clear: 16.5, size: 1.15 }); }
    for (let i = 20; i < N; i += 46) for (const s of [-1, 1]) if (rnd() < .6) for (let k = 0; k < 3; k++) put('bale', i, s * 15.3, { along: k * 1.25, yaw: Math.PI / 2, clear: 14.4 });
    for (let i = 8; i < N; i += 9) for (const s of [-1, 1]) put('post', i, s * 9.9, { clear: 9.6 }); for (let i = 3; i < N; i += 4) for (const s of [-1, 1]) { const p = at(i), l = s * 15.96; P.put('reflector', p.x + p.dirZ * l, .82, p.z - p.dirX * l, head(p) + Math.PI); }
  } else if (place === 'momiji') {
    for (let i = 14; i < N - 14; i += 11) for (const s of [-1, 1]) put('post', i, s * (hw + 1.25), { clear: hw + 1 });
    for (const r of layout.rails) if (r.i % 4 === 1) { const c = at(r.i); P.put('reflector', r.x - c.dirZ * r.side * .03, H(r.x, r.z) + .79, r.z + c.dirX * r.side * .03, head(c) + Math.PI); }
    let last = -99; for (let i = 14; i < N - 14; i++) { const b = bend(i, 8); if (Math.abs(b) < .5 || i - last < 30) continue; last = i; const out = b > 0 ? -1 : 1; put('mirror', i, out * (hw + 2.1), { yaw: -out * .7 }); for (const k of [-9, 9]) put(b > 0 ? 'bendLeft' : 'bend', i + k, out * (hw + 2.2), { yaw: out * .35 }); }
    for (let i = 0; i < 260; i++) { const k = Math.floor(rnd() * N), s = rnd() < .5 ? -1 : 1; put('boulder', k, s * (hw + 2.6 + rnd() * 5), { size: .3 + rnd() * .55, yaw: rnd() * 6, color: [0xffffff, 0xc8d8b0, 0xd0d0d8][i % 3], clear: hw + 2.4 }); }
  } else {
    let last = -99; for (let i = 14; i < N - 14; i++) { const b = bend(i, 8); if (Math.abs(b) < .34 || i - last < 26) continue; last = i; const out = b > 0 ? -1 : 1; for (const k of [-8, 0, 8]) put(b > 0 ? 'bendLeft' : 'bend', i + k, out * (hw + 2.4), { yaw: out * .35 }); if (rnd() < .6) for (let k = 0; k < 3; k++) put('oil', i + 12, out * (hw + 2 + k * .65), { color: [0xffffff, 0xc8a890, 0x90a8a0][k], lean: k === 2 && rnd() < .5 ? .03 : 0 }); }
    for (let i = 10; i < N - 10; i++) if (at(i).surface === 'tarmac' ? i % 13 === 0 : i % 31 === 0) for (const s of [-1, 1]) put(at(i).surface === 'tarmac' ? 'post' : 'stake', i, s * (hw + 1.5));
    for (let from = 30; from < N - 60; from += 90 + Math.floor(rnd() * 90)) { const s = rnd() < .5 ? -1 : 1, n = 14 + Math.floor(rnd() * 18); for (let k = 0; k < n; k++) for (const half of [0, 1]) { const p = at(from + Math.round(k * 5 / 2)); if (half) continue; const a = at(from + Math.round(k * 5 / 2)), b = at(from + Math.round((k + 1) * 5 / 2)), l = s * (hw + 7.5), ax = a.x + a.dirZ * l, az = a.z - a.dirX * l, bx = b.x + b.dirZ * l, bz = b.z - b.dirX * l, d = Math.hypot(bx - ax, bz - az); if (d > 7 || d < 3 || layout.nearest(ax, az).dist < hw + 5 || layout.obstacles.some(o => Math.hypot(o.x - ax, o.z - az) < o.r + 1)) continue; P.put('wire', ax, H(ax, az) - .05, az, Math.atan2(-(bz - az), bx - ax), [d / 4.9, 1 + rnd() * .08, 1], 0xffffff, Math.atan2(H(bx, bz) - H(ax, az), d)); } }
    for (let i = 0; i < 200; i++) { const k = Math.floor(rnd() * N), s = rnd() < .5 ? -1 : 1; put('boulder', k, s * (hw + 2.4 + rnd() * 7), { size: .25 + rnd() * .5, yaw: rnd() * 6, color: [0xe0a080, 0xd09070, 0xf0b898][i % 3], clear: hw + 2.2 }); }
  }
  K.view.extras.push(P); carpets(K, layout, place, ground || H, hw); return P;
}

// Grass and loose stones close to the car, thick at the road's edge. Only on Medium and High.
function carpets(K, layout, place, H, hw) {
  const off = (x, z) => layout.nearest(x, z).dist, patch = (x, z) => .5 + .5 * Math.sin(x * .19 + 2 * Math.sin(z * .11)) * Math.cos(z * .17), { M } = K;
  const clear = (x, z) => !layout.obstacles?.some(o => Math.abs(o.x - x) < o.r && Math.abs(o.z - z) < o.r), stone = K.tint(new T.IcosahedronGeometry(.5, 0).scale(1, .6, .8), (x, y) => { const k = .72 + .5 * y; return [k, k, k]; });
  const grass = { // [how much of it stands here 0..1, height, colours]
    akagi: (x, z, a, b, c) => { const d = off(x, z); if (d > 8.15 && d < 9.8) return [.0, .055 + b * .05, [0x5c6c30, 0x50642c, 0x667034][c * 3 | 0], 1]; if (d < 16.9 || d > 60 || a > .5 + .6 * patch(x, z)) return null; const y = H(x, z); return y < -.6 ? null : [Math.max(y, -.02 + (d - 16.3) * -.04) - .05, .14 + b * b * .30, [0x747a3c, 0x647036, 0x8c8248, 0x58662e][c * 4 | 0], 1 + b * .3]; },
    momiji: (x, z, a, b, c) => { const d = off(x, z); if (d < hw + 1.2 || d > 46 || a > .12 + .85 * patch(x, z) * Math.exp(-(d - hw) * .05) || !clear(x, z)) return null; return [H(x, z) - .04, .10 + b * b * .24, [0x5c7038, 0x7a7c44, 0x94784a, 0x4c6430][c * 4 | 0], .7 + b * .5]; },
    desert: (x, z, a, b, c) => { const d = off(x, z); if (d < hw + 1.3 || d > 60 || a > .05 + .42 * patch(x, z) || !clear(x, z)) return null; return [H(x, z) - .04, .10 + b * .24, [0xc0a468, 0xa88c54, 0x948650][c * 3 | 0], .35 + b * .4]; } }[place];
  const rubble = { akagi: d => d > 10.3 && d < 16, momiji: d => d > hw * .72 && d < hw + 4, desert: d => d > hw * .8 && d < 34 }[place], shades = { akagi: [0x8a857c, 0xa09a90, 0x6e6a64], momiji: [0x9a9488, 0x7e7a72, 0xb0a898], desert: [0xb07a58, 0xc89470, 0x8e5c42] }[place];
  K.view.extras.push(createTurf(K, K.carpet, M.turf, (x, z, dice) => grass(x, z, dice(), dice(), dice()), { cell: 4, per: place === 'desert' ? 9 : 18, reach: place === 'desert' ? 24 : 17 }));
  K.view.extras.push(createTurf(K, stone, K.dress('pebble', K.lambert({ flatShading: true }), { sun: 'sunQuick', lift: '+vec3(0.,.1,0.)' }), (x, z, dice) => { const a = dice(), b = dice(), c = dice(); if (a > .72 || !rubble(off(x, z))) return null; const r = .03 + b * b * b * .17; return [(place === 'akagi' ? 0 : H(x, z)) + r * .1, r, shades[c * 3 | 0], r * (1 + a)]; }, { cell: 6, per: 13, reach: 22 }));
}
