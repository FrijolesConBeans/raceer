// Houston at night, just after a storm, or at sunset (houston-times.js): downtown and the East End. Streets, walls, races and trains in houston-city.js and east-end-city.js,
// everything you see in houston-look.js and east-end-look.js. The game must call place.update(dt) every physics step: it is the trains' clock.
// Map data © OpenStreetMap contributors, ODbL 1.0.
import { DRIFTS } from '../../data/houston-races.js';
import { streetLabel } from '../ui/street.js';
import { createEastEnd } from './east-end-city.js';
import { places as shops, gus } from './commerce-layout.js';
import { shopSpots } from './shops-layout.js';
import { TRAPS } from '../career/traps.js';

export function createPlace({ streetStatus = () => undefined, online = () => false, career = () => false } = {}) {
  const city = createEastEnd();
  const spots = [...city.routes, ...Object.entries(DRIFTS).map(([id, r]) => ({ id, name: r.name }))].map(({ id, name }) => {
    const drift = !!DRIFTS[id], { x, z } = city.route(id, DRIFTS[id]).start.pos;
    return { id, name, x, z, drift,
      get hidden() { return drift && online(); },
      get status() { const s = streetStatus(id, drift); return drift ? (s === 'locked' ? s : 'drift') : s; },
      get label() { const s = this.status; return s === 'drift' ? name : streetLabel(name, s); } };
  });
  return Object.assign(city, { night: true, daylight: '#8a7060', times: ['night', 'sunset'], credit: 'Map data © OpenStreetMap contributors',
    spots, shops: shopSpots(gus).map(s => Object.defineProperty(s, 'hidden', { get: () => !career() })),
    traps: TRAPS.map(t => Object.defineProperty({ ...t, trap: true, label: 'Speed trap', color: '#5fd4ea' }, 'hidden', { get: () => !career() })), // shops: the career's buildings, see shops-layout.js
    get streets() { const [x0, z0, x1, z1] = city.data.box, inside = ([x, z]) => x >= x0 - 25 && x <= x1 + 25 && z >= z0 - 25 && z <= z1 + 5; return city.roads.filter(r => inside(r.a) && inside(r.b)); }, // the ones the map may send you down
    get landmarks() { const s = city.data.buildings.find(b => b.includes('East Early College High School'))?.[0], mid = k => s.reduce((a, p) => a + p[k], 0) / s.length; return [{ name: shops[0][2], x: shops[0][0], z: shops[0][1] }, { name: shops[1][2], x: shops[1][0], z: shops[1][1] }, ...(s ? [{ name: 'East Early College High School', x: mid(0), z: mid(1) }] : [])]; },
    async build({ scene, renderer, say, time }) { return (await import('./houston-look.js')).buildHouston(scene, renderer, city, say, time); } });
}
