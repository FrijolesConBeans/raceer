// node next/tools/medals.mjs   Works out the medal times: the computer driver runs every route alone, in every car and feel, at its three levels.
// Gold = its hard run, silver = medium, bronze = easy, each with 1% to spare. On a loop it is the best of two laps. Run it again after changing the cars, the driving or a road.
import { writeFileSync } from 'node:fs';
import { createCity } from '../places/houston-city.js';
import { createAkagiLayout } from '../places/akagi-layout.js';
import { createMomijiLayout } from '../places/momiji-layout.js';
import { createDesertLayout } from '../places/desert-layout.js';
import { createRace, LEVELS } from '../race/ai.js';
import { FEELS } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
const city = createCity(), out = {}, stage = (id, p) => ({ ...p, id, routes: [{ id: 'stage', laps: false }] });
export const PLACES = [{ ...createAkagiLayout(), id: 'akagi', routes: [{ id: 'lap', laps: true }] }, stage('momiji', createMomijiLayout()), stage('desert', createDesertLayout()), ...city.routes.map(r => city.route(r.id))];
export function time(place, car, feel, level) { const route = place.routes[0], R = createRace(place, { cars: [car], feel, level, laps: route.laps === 1 ? 1 : route.laps ? 2 : false }), r = R.rivals[0]; while (!r.run.finished && R.time < 900) R.step(1 / 60); return r.run.best?.t; }
const round = x => +x.toFixed(1);
function medals(place, car, feel) { // the drift feel makes the driver slide about, so there gold and bronze are 5% under and 11% over its medium run
  const run = l => round(time(place, car, feel, l) * 1.01), s = run('medium'); if (feel === 'drift') return [round(s * .95), s, round(s * 1.11)]; const m = [run('hard'), s, run('easy')]; if (m[0] >= m[1] || m[1] >= m[2]) throw new Error(`${place.id} ${car} ${feel}: levels out of order ${m}`); return m;
}
if (process.argv[1].endsWith('medals.mjs')) {
  for (const place of PLACES) { const key = `${place.id}/${place.routes[0].id}`; out[key] = {}; for (const feel of Object.keys(FEELS)) { if (feel === 'driftold') continue; /* shares the medals of drift, see race/timing.js */ out[key][feel] = {}; for (const car of Object.keys(CARS)) if (car !== 'kaze') out[key][feel][car] = medals(place, car, feel); out[key][feel].kaze = out[key][feel].gt; } console.log(key, JSON.stringify(out[key].rally)); }
  writeFileSync(new URL('../race/medals.js', import.meta.url), `// Medal times in seconds: [gold, silver, bronze] for each route, feel and car. Made by next/tools/medals.mjs, don't edit by hand.\nexport const MEDALS = {\n${Object.entries(out).map(([k, f]) => `  '${k}': {\n${Object.entries(f).map(([n, c]) => `    ${n}: ${JSON.stringify(c).replace(/"/g, '')},`).join('\n')}\n  },`).join('\n')}\n};\n`);
}
