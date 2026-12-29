// Houston's street furniture and what hangs on its walls: where everything stands. The models are in furniture.js, the drawing in light/props.js.
// Nothing here is solid: loose things fall over when you hit them, the rest is on walls you can't reach. So collisions, races and rivals are as they were.
import { createProps } from '../light/props.js';
import { createTurf } from '../light/turf.js';
import { cityKinds } from './furniture.js';
import { clearFrontage } from './commerce-layout.js';
import { dive } from './east-end-city.js';

const seeded = s => () => ((s = Math.imul(s, 1664525) + 1013904223 >>> 0) / 4294967296);
const NEWS = [0xb0483a, 0x4a78a8, 0xb89a40, 0x5a8a5c, 0xc0bcb4], POTS = [0xffffff, 0xd8c8b8, 0xb8c0c8];

export function streetLife(K, city, material) {
  const P = createProps(K, cityKinds(), material, { ground: (x, z) => city.heightAt(x, z) - .03 }), rnd = seeded(90210), pick = a => a[Math.floor(rnd() * a.length)], taken = new Map(), key = (x, z) => Math.floor(x / 4) * 8192 + Math.floor(z / 4);
  let solid = null; // the poles and trees the car can hit, in 4 m cells, so nothing is put inside one
  const near = (map, x, z, d) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [a, b] of map.get(key(x + i * 4, z + j * 4)) || []) if ((a - x) ** 2 + (b - z) ** 2 < d * d) return true; return false; };
  const stops = [...(city.spots || []), ...(city.shops || [])];
  function free(x, z, d = .9) {
    if (!solid) { solid = new Map(); for (const o of city.props) { const k = key(o[0], o[1]); (solid.get(k) || solid.set(k, []).get(k)).push(o); } }
    return city.nearest(x, z).edge > .3 && !near(taken, x, z, d) && !near(solid, x, z, d) && !city.wallAt(x, z) && !clearFrontage(x, z) && !dive(x, z) && !stops.some(s => Math.hypot(s.x - x, s.z - z) < 9) && !city.railCrossings.some(c => Math.hypot(c.mid[0] - x, c.mid[1] - z) < c.span / 2 + 12);
  }
  // A thing at s metres along road r and l metres past its right (+) or left (-) edge, its front turned to the road.
  const on = (r, side) => (kind, s, out, { color = 0xffffff, turn = 0, size = 1, room = .9 } = {}) => {
    const l = side * (r.w / 2 + out), x = r.a[0] + r.dx * s - r.dz * l, z = r.a[1] + r.dz * s + r.dx * l; if (!free(x, z, room)) return false;
    P.put(kind, x, city.heightAt(x, z) - .05, z, Math.atan2(side * r.dz, -side * r.dx) + turn, size, color); const k = key(x, z); (taken.get(k) || taken.set(k, []).get(k)).push([x, z]); return true;
  };
  function downtown(r) {
    if (r.len < 26) return; for (const side of [-1, 1]) {
      const put = on(r, side), shopping = rnd() < .5, from = 11, to = r.len - 11;
      if (rnd() < .75) put('hydrant', from + 2 + rnd() * 3, .75); if (rnd() < .5) put('cabinet', to - 1, 1.9, { room: 1.2 }); put('bin', to - 3 - rnd() * 2, .8, { color: pick([0xffffff, 0xc8c8d0]) });
      if (shopping) for (let s = from + 7; s < to - 5; s += 6.4) put('meter', s, .42);
      for (let s = from + 9 + rnd() * 6; s < to - 6; s += 9 + rnd() * 12) { const k = rnd(); if (k < .22) put('bench', s, 2.1, { room: 1.5 }); else if (k < .40) { const n = 2 + Math.floor(rnd() * 3); for (let i = 0; i < n; i++) put('news', s + i * .5, 2.25, { color: pick(NEWS), room: .44 }); } else if (k < .56) put('planter', s, 1.9, { size: .85 + rnd() * .35, color: pick(POTS), room: 1.2 }); else if (k < .66) put('rack', s, .85, { room: 1.1 }); else if (k < .73) put('mail', s, .85); else if (k < .82) put('parking', s, .5); else if (k < .90) { put('scooter', s, 1.2, { turn: rnd() * 6 }); put('scooter', s + 1.1, 1.3, { turn: rnd() * 6 }); } else put('bags', s, .7, { turn: rnd() * 6 }); }
      if (rnd() < .10) { const s = from + 8 + rnd() * Math.max(1, to - from - 24); for (let i = 0; i < 4; i++) put(i % 2 ? 'cone' : 'drum', s + i * 2.6, .35, { turn: rnd() * 6 }); put('barrier', s + 4, 1.4, { room: 1.3 }); } // somebody dug up the pavement
    }
  }
  function east(r) {
    if (r.len < 22) return; for (const side of [-1, 1]) { const put = on(r, side), to = r.len - 10; if (rnd() < .35) put('hydrant', 11 + rnd() * 3, .8); if (rnd() < .3) put('parking', 14 + rnd() * 8, .6);
      for (let s = 13 + rnd() * 12; s < to; s += 13 + rnd() * 22) { const k = rnd(); if (k < .34) { put('bin', s, 1.1, { color: 0xc8d0d8 }); if (rnd() < .5) put('bags', s + .9, 1.2, { turn: rnd() * 6 }); } else if (k < .46) put('mail', s, 1); else if (k < .56) put('bench', s, 1.9, { room: 1.5 }); else if (k < .66) put('drum', s, .8); else if (k < .76) put('cabinet', s, 1.9, { room: 1.2 }); else if (k < .84) put('planter', s, 1.8, { size: .8, room: 1.2 }); } }
  }
  // On a wall from a to b: n windows across, rows of `floor` metres from `base` up. (nx, nz) points away from the building.
  function facade({ a, b, L, nx, nz, base, h, rows, n, brick, shop, edge }) {
    if (edge > 16 || L < 5) return; const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, yaw = Math.atan2(nx, nz), at = (kind, s, y, color = 0xffffff, out = 0) => P.put(kind, a[0] + ux * s + nx * out, y, a[1] + uz * s + nz * out, yaw, 1, color), floor = (h - base) / rows;
    if (brick && h > 11 && h < 40 && L > 9 && rnd() < .42) { const s = 3 + rnd() * (L - 6); for (let j = 1; j < Math.min(rows, 6); j++) at('escape', s, base + j * floor); }
    if (brick || rnd() < .4) for (let j = 0; j < Math.min(rows, 7); j++) for (let i = 0; i < n; i++) if (rnd() < .10) at('cooler', (i + .5) * L / n, base + (j + .2) * floor + .12);
    if (shop && L > 8) { for (let i = 1; i < n; i += 3) at('sconce', i * L / n, 3.4); if (rnd() < .4 && edge > 2.2) P.put('planter', a[0] + ux * 1 + nx * .7, -.05, a[1] + uz * 1 + nz * .7, yaw, .8); }
    if (brick && rnd() < .6) for (let y = -.1; y < h - 6; y += 6) at('vent', .5, y);
    if (!shop && edge > 3.5 && rnd() < .3) { const s = 2 + rnd() * (L - 4), x = a[0] + ux * s + nx * .9, z = a[1] + uz * s + nz * .9; if (free(x, z, 1.4)) { P.put('dumpster', x, -.05, z, yaw, 1, pick([0xffffff, 0xa8b8d8, 0xd8b0a0])); P.put('bags', x + ux * 1.7, -.05, z + uz * 1.7, rnd() * 6); } }
  }
  // Close-up parts on poles that already stand: from far off the plain pole is enough.
  const lampPost = (at, head) => P.put('cobra', at[0], -.02, at[1], Math.atan2(head[0] - at[0], head[1] - at[1])), signal = (at, ang) => P.put('visor', at[0], 5.72, at[1], -ang + Math.PI / 2);
  function timber({ at, ang, metal, head }) { if (metal) { lampPost(at, head); return; } const nx = -Math.sin(ang), nz = Math.cos(ang), yaw = Math.atan2(nx, nz); P.put('timber', at[0], -.1, at[1], yaw); if (rnd() < .4) P.put('drum9', at[0] + nx * .42, 7.2, at[1] + nz * .42, yaw); }
  // Signs at the start of each street, and what stands about in the car parks.
  function signs(r) { if (r.len < 40) return; if (r.one) on(r, 1)('oneway', 12, .75, { turn: Math.PI / 2 }); else if (rnd() < .45) on(r, rnd() < .5 ? 1 : -1)('limit', 16 + rnd() * 6, .8, { turn: Math.PI / 2 * (rnd() < .5 ? 1 : -1) }); }
  function parking(x, z, ux, uz, s) { // one marked space: (ux, uz) along the row, s = which side the space lies
    const q = [x - s * uz * 1.0 + ux * 1.4, z + s * ux * 1.0 + uz * 1.4]; if (!free(...q, .8)) return; if (rnd() < .85) P.put('stop', q[0], -.2, q[1], Math.atan2(-s * uz, s * ux), [1, 1, 1], [0xffffff, 0xd8d8d8, 0xe8d8a0][Math.floor(rnd() * 3)]);
    const k = rnd(), a = [q[0] - s * uz * (2 + rnd() * 2), q[1] + s * ux * (2 + rnd() * 2)]; if (k < .05 && free(...a, 1)) P.put('cart', a[0], -.2, a[1], rnd() * 6); else if (k < .09 && free(...a, 1)) P.put('cone', a[0], -.2, a[1], rnd() * 6); else if (k < .11 && free(...a, 1)) P.put('bags', a[0], -.2, a[1], rnd() * 6);
  }
  // Grass on every lawn, park and empty lot the car comes near.
  function lawns(blades, inPark) {
    const tones = [0x4a5c38, 0x54683c, 0x5e6640, 0x425434]; return createTurf(K, K.carpet, blades, (x, z, dice) => {
      const a = dice(), b = dice(), c = dice(), n = city.nearest(x, z), park = inPark(x, z), wild = x > 866 && n.edge > 3.1; if (!park && !(wild && n.edge < 46) || n.edge < 2.9) return null; const patch = .5 + .5 * Math.sin(x * .21 + 2 * Math.sin(z * .13)) * Math.cos(z * .19); if (a > (park ? .97 : .55 + .5 * patch) || city.wallAt(x, z) || dive(x, z)) return null;
      const h = park ? .07 + .05 * b : .10 + .08 * b + (b > .75 ? .26 * patch : 0); return [(park ? -.165 : -.305), h, tones[Math.floor(c * 4)], 1 + .25 * b]; }, { cell: 4, per: 18, reach: 17 }); }
  return { P, downtown, east, facade, lampPost, signal, timber, signs, parking, lawns };
}
