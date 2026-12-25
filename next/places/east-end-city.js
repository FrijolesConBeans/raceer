// Downtown plus the East End, as one place without a look: Navigation and Canal out to North Milby, the dive under the railway, the
// crossings and the trains. Same contract as houston-city.js. Map data © OpenStreetMap contributors, ODbL 1.0.
import downtown from '../../data/houston-data.js';
import { STREET_RACES } from '../../data/houston-races.js';
import east, { DROPPED, OLD } from './east-end-data.js';
import { createCity, createRoute } from './houston-city.js';
import { createTrains } from './trains.js';
import { createNavigation } from './navigation.js';
import * as WEST from './navigation-west.js';
import * as EAST from './navigation-east.js';
import { props as cornerProps } from './franklin-corner.js';
import { corners, push, touch } from '../drive/contact.js';
const UP = { x: 0, y: 1, z: 0 }, smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The underpass: the middle of Navigation from Saint Emanuel to Bastrop. Commerce Street and the tracks cross on a deck at street level.
const DIVE = [[684, 72.7], [696, 71.3], [709, 68.4], [721, 64.9], [732.5, 61], [741.5, 57.6], [749.2, 54.2], [808.4, 29.1], [890.9, -13.4]], HALF = 6.8, MID = .32, DEEP = 5.2, sum = [0]; for (let i = 1; i < DIVE.length; i++) sum[i] = sum[i - 1] + Math.hypot(DIVE[i][0] - DIVE[i - 1][0], DIVE[i][1] - DIVE[i - 1][1]);
const DECK = [sum[6], sum[7]], END = sum.at(-1), depth = s => DEEP * smooth(0, DECK[0] + 22, s) * (1 - smooth(DECK[1] - 18, END, s));
export const underpass = { line: DIVE, half: HALF, mid: MID, deck: DECK, length: END, depth, clearance: DEEP - .7 };
export function dive(x, z) { // { s, l (+ = left), deep, dx, dz } inside the cutting, else null
  if (x < 676 || x > 899 || z < -24 || z > 82) return null; let best = 1e9, out = null;
  for (let i = 1; i < DIVE.length; i++) { const [ax, az] = DIVE[i - 1], L = sum[i] - sum[i - 1], dx = (DIVE[i][0] - ax) / L, dz = (DIVE[i][1] - az) / L, u = Math.max(0, Math.min(L, (x - ax) * dx + (z - az) * dz)), ex = x - ax - dx * u, ez = z - az - dz * u, d = Math.hypot(ex, ez); if (d < best) { best = d; out = { s: sum[i - 1] + u, l: ex * dz - ez * dx, d, dx, dz }; } }
  if (best > HALF + 1.2 || out.s <= 0 || out.s >= END) return null; out.deep = depth(out.s); return out;
}
const onDeck = (d, y) => d.s > DECK[0] - 2 && d.s < DECK[1] + 2 && y !== undefined && y > .55 - d.deep / 2; // without a height you get the lower road

export function createEastEnd(things = [...WEST.THINGS, ...EAST.THINGS], stretches = [...WEST.STRETCHES, ...EAST.STRETCHES]) {
  const gone = new Set(DROPPED), id = r => r[0].join() + ';' + r[1].join(), trains = createTrains(east.rail);
  const roads = [...downtown.roads.filter(r => !gone.has(id(r))), ...east.roads], standing = downtown.buildings.filter((b, i) => !OLD.includes(i)), own = createNavigation(roads, [...standing, ...east.buildings], things, stretches); // own: what is built by hand
  const city = createCity({ box: [downtown.box[0], downtown.box[1], 2560, 1000], roads, buildings: [...standing, ...east.buildings, ...own.mine], signals: [...downtown.signals, ...east.signals], trees: [...downtown.trees, ...east.trees], parks: [...downtown.parks, ...east.parks], water: [...downtown.water, ...east.water], rails: east.rail }, STREET_RACES);
  city.props.push(...cornerProps, ...own.solid);
  const heightAt = (x, z, y) => { const d = dive(x, z); return !d || onDeck(d, y) ? 0 : -d.deep * (1 - smooth(HALF + .3, HALF + 1.2, d.d)); };
  const normalAt = (x, z, y) => { const d = dive(x, z); if (!d || d.d > HALF + .3 || onDeck(d, y)) return UP; const g = (depth(d.s + .5) - depth(d.s - .5)), l = Math.hypot(g, 1); return { x: d.dx * g / l, y: 1 / l, z: d.dz * g / l }; };
  // The cutting's walls hold a car in below and out above; a parapet stops it driving off the deck into the ramp.
  function walls(car) {
    const mid = dive(car.pos.x, car.pos.z), t = touch(); if (!mid && !(car.pos.x > 676 && car.pos.x < 899 && car.pos.z > -24 && car.pos.z < 82)) return 0; const low = mid && mid.deep > .1 && car.pos.y < .55 - mid.deep / 2;
    for (const [x, z] of corners(car)) { const d = dive(x, z); if (!d) { if (low) { const s = Math.sign(mid.l || 1); t.add(x, z, .3, -s * mid.dz, s * mid.dx); } continue; } if (d.deep < .4) continue; const s = Math.sign(d.l || 1), nx = d.dz * s, nz = -d.dx * s;
      if (low) { if (d.d > HALF) t.add(x, z, d.d - HALF, -nx, -nz); } else if (d.s < DECK[0] || d.s > DECK[1]) { const side = HALF + .4 - d.d, end = d.s < DECK[0] ? DECK[0] - d.s : d.s - DECK[1], back = d.s < DECK[0] ? 1 : -1; if (side <= 0) continue; if (end < side && end < 3) t.add(x, z, end, d.dx * back, d.dz * back); else t.add(x, z, Math.min(side, 1.5), nx, nz); } }
    if (low && Math.abs(mid.l) < 3) for (const [x, z] of [...corners(car), ...corners({ ...car, spec: { dims: [car.spec.dims[0], car.spec.dims[1] / 2] } })]) { // the wall between the two lanes under the deck, and its blunt end
      const d = dive(x, z); if (!d || d.d >= MID || d.s <= DECK[0] || d.s >= DECK[1]) continue; const s = Math.sign(mid.l || 1), end = Math.min(d.s - DECK[0], DECK[1] - d.s), back = d.s - DECK[0] < DECK[1] - d.s ? -1 : 1; if (end < 1.5 && (mid.s < DECK[0] || mid.s > DECK[1])) t.add(x, z, end, d.dx * back, d.dz * back); else t.add(x, z, MID - d.l * s, d.dz * s, -d.dx * s); }
    return t.push(car);
  }
  const crossings = []; // where a street meets both tracks at street level
  for (const r of city.roads) if (Math.max(r.a[0], r.b[0]) > 780 && Math.min(r.a[0], r.b[0]) < 1350) for (const line of east.rail) for (let i = 1; i < line.length; i++) { if (Math.max(r.a[1], r.b[1]) < line[i - 1][1] - 1 || Math.min(r.a[1], r.b[1]) > line[i][1] + 1) continue; const [ax, az] = line[i - 1], bx = line[i][0] - ax, bz = line[i][1] - az, cx = r.b[0] - r.a[0], cz = r.b[1] - r.a[1], k = bx * cz - bz * cx; if (Math.abs(k) < 1e-9) continue; const u = ((r.a[0] - ax) * cz - (r.a[1] - az) * cx) / k, v = ((r.a[0] - ax) * bz - (r.a[1] - az) * bx) / k; if (u < 0 || u > 1 || v < 0 || v > 1) continue; const x = ax + bx * u, z = az + bz * u; if (/^Navigation/.test(r.name) && dive(x, z)?.deep > 3) continue; const twin = crossings.find(c => c.street === r.name && Math.hypot(c.x - x, c.z - z) < 22); if (twin) { twin.span = Math.max(twin.span, Math.hypot(twin.x - x, twin.z - z)); twin.mid = [(twin.x + x) / 2, (twin.z + z) / 2]; } else crossings.push({ ...trains.crossing(x, z, r.name), mid: [x, z], span: 0, dx: r.dx, dz: r.dz, w: r.w }); }
  for (const [x, z] of east.idle) { const { r } = city.nearest(x, z); crossings.push({ x, z, mid: [x, z], span: 0, dx: r.dx, dz: r.dz, w: r.w, street: 'Canal Street', idle: true, down: () => false }); } // tracks in the road, no train any more

  const edges = city.ends.filter(e => e.p[0] > 822);
  const here = { ...city, id: 'houston', name: 'Houston and the East End', heightAt, normalAt, underpass, trains, railCrossings: crossings, eastRoads: east.roads.length, eastBuildings: east.buildings.length + own.mine.length, own, trainsNow: () => trains.wagonsAt(here.time), crossingBells: () => crossings.filter(c => c.down(here.time)), time: 0,
    update(dt) { here.time += dt; }, // the one clock the trains run on
    roadHeight: (r, x, z) => /^Navigation/.test(r.name) ? heightAt(x, z) : 0,
    contain(car) {
      let hit = Math.max(walls(car), city.contain(car)); if (car.pos.x > 690 && car.pos.y > -1.5) hit = Math.max(hit, trains.contain(car, here.time));
      if (car.pos.x > 817 && car.pos.x < 835 && (car.pos.z > 215 || car.pos.z < -500)) hit = Math.max(hit, push(car, car.pos.x, car.pos.z, -1, 0, car.pos.x - 817)); // downtown's edge, where no street goes on
      for (const e of edges) { const x = car.pos.x - e.p[0], z = car.pos.z - e.p[1], d = x * e.dx + z * e.dz + 2.2; if (d > 0 && d < 5 && Math.abs(x * e.dz - z * e.dx) < e.r.w / 2 + 3) hit = Math.max(hit, push(car, car.pos.x, car.pos.z, -e.dx, -e.dz, d)); } // barriers where a street is cut off
      if (car.pos.x > 815) { const n = city.nearest(car.pos.x, car.pos.z); if (n.edge > 45) { const k = n.edge - 45, nx = (n.sx - car.pos.x) / n.dist, nz = (n.sz - car.pos.z) / n.dist, out = car.vel.x * nx + car.vel.z * nz; car.pos.x += nx * k; car.pos.z += nz * k; if (out < 0) { car.vel.x -= out * nx; car.vel.z -= out * nz; } } } return hit; // the map ends a little way past the last street
    },
    recovery(car) { // never back onto the rails
      const c = spot(car); if (c.x < 700 || c.y < -1) return c; const safe = (x, z) => !crossings.some(k => !k.idle && Math.hypot(k.mid[0] - x, k.mid[1] - z) < k.span / 2 + 9) && !trains.wagonsAt(here.time).some(w => Math.hypot(w.x - x, w.z - z) < 13); for (const d of [0, -12, 12, -24, 24, -36, 36]) { const x = c.x + c.dirX * d, z = c.z + c.dirZ * d; if (safe(x, z) && city.nearest(x, z).edge < 0) return { ...c, x, z }; } return c; } };
  function spot(car) { const p = car.pos, d = dive(p.x, p.z); if (!d || onDeck(d, p.y) || d.deep < .4) return city.recovery(car); const q = car.quat, way = 2 * (q.x * q.z + q.w * q.y) * d.dx + (1 - 2 * (q.x * q.x + q.y * q.y)) * d.dz < 0 ? -1 : 1; return { x: p.x - d.dz * (d.l + 3.2 * way), y: -d.deep, z: p.z + d.dx * (d.l + 3.2 * way), dirX: d.dx * way, dirZ: d.dz * way }; } // on the right-hand side, down where it was
  const made = {}; here.route = (id, custom) => made[id] ||= createRoute(here, id, custom); return here;
}
