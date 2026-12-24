// Houston at night, just after a storm: downtown and the East End. Streets, walls, races and trains in houston-city.js and east-end-city.js,
// everything you see in houston-look.js and east-end-look.js. The game must call place.update(dt) every physics step: it is the trains' clock.
// Map data © OpenStreetMap contributors, ODbL 1.0.
import { createEastEnd } from './east-end-city.js';

export function createPlace() {
  const city = createEastEnd(); let spots = null;
  return Object.assign(city, { night: true, daylight: '#8a7060', credit: 'Map data © OpenStreetMap contributors',
    get spots() { return spots ||= city.routes.map(r => { const p = city.route(r.id).start.pos; return { id: r.id, name: r.name, x: p.x, z: p.z }; }); },
    async build({ scene, renderer, say }) { return (await import('./houston-look.js')).buildHouston(scene, renderer, city, say); } });
}
