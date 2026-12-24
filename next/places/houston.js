// Downtown Houston at night, just after a storm. Streets, walls and races in houston-city.js, everything you see in houston-look.js.
// Map data © OpenStreetMap contributors, ODbL 1.0.
import { createCity } from './houston-city.js';

export function createPlace() {
  const city = createCity(); let spots = null;
  return Object.assign(city, { night: true, daylight: '#8a7060', credit: 'Map data © OpenStreetMap contributors',
    get spots() { return spots ||= city.routes.map(r => { const p = city.route(r.id).start.pos; return { id: r.id, name: r.name, x: p.x, z: p.z }; }); },
    async build({ scene, renderer, say }) { return (await import('./houston-look.js')).buildHouston(scene, renderer, city, say); } });
}
