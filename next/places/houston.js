// Houston at night, just after a storm, or at sunset (houston-times.js): downtown and the East End. Streets, walls, races and trains in houston-city.js and east-end-city.js,
// everything you see in houston-look.js and east-end-look.js. The game must call place.update(dt) every physics step: it is the trains' clock.
// Map data © OpenStreetMap contributors, ODbL 1.0.
import { createEastEnd } from './east-end-city.js';
import { places as shops } from './commerce-layout.js';

export function createPlace() {
  const city = createEastEnd(); let spots = null;
  return Object.assign(city, { night: true, daylight: '#8a7060', times: ['night', 'sunset'], credit: 'Map data © OpenStreetMap contributors',
    get spots() { return spots ||= city.routes.map(r => { const p = city.route(r.id).start.pos; return { id: r.id, name: r.name, x: p.x, z: p.z }; }); },
    get streets() { const [x0, z0, x1, z1] = city.data.box, inside = ([x, z]) => x >= x0 - 25 && x <= x1 + 25 && z >= z0 - 25 && z <= z1 + 5; return city.roads.filter(r => inside(r.a) && inside(r.b)); }, // the ones the map may send you down
    get landmarks() { const s = city.data.buildings.find(b => b.includes('East Early College High School'))?.[0], mid = k => s.reduce((a, p) => a + p[k], 0) / s.length; return [{ name: shops[0][2], x: shops[0][0], z: shops[0][1] }, { name: shops[1][2], x: shops[1][0], z: shops[1][1] }, ...(s ? [{ name: 'East Early College High School', x: mid(0), z: mid(1) }] : [])]; },
    async build({ scene, renderer, say, time }) { return (await import('./houston-look.js')).buildHouston(scene, renderer, city, say, time); } });
}
