// Where the shop's camera goes for each thing you can change: close to it, from the side that shows it best.
// viewOf(what, car) gives { at: [x, y, z], yaw, pitch, far } in the car's own space (yaw in degrees: 0 looks at the nose, 90 at its left
// side, 180 at the tail), or null for the whole car. For a part hidden inside, `part` is where its model floats.
import { SHAPE, PLATES } from '../cars/custom-fit.js';
import { PIPES } from '../cars/custom-kit.js';
import { ZONES } from '../cars/custom-zones.js';

export function viewOf(what, look) {
  const S = SHAPE[look.id], Z = ZONES[look.id], [front, , rear] = look.wheels.map(w => w.position), nose = S.front0, tail = S.back0, { headAt: H, tailAt: L } = look.lamps;
  const hood = Z.scoop ? (Z.scoop[0] + Z.scoop[1]) / 2 : 1.55, view = (yaw, pitch, far, at, part) => ({ yaw, pitch, far, at, part });
  const wheel = far => view(76, 4, far, [front.x, .37, front.z]), over = view(26, 17, 3.7, [0, 1.12, hood - .1], [0, 1.02, hood]), beside = view(66, 9, 3.7, [1.1, .62, .15], [1.5, .3, .2]);
  const list = {
    paint: () => view(36, 9, 7.4, [0, .6, 0]), finish: () => view(36, 9, 7.4, [0, .6, 0]),
    hood: () => view(24, 30, 4, [0, .78, hood]), scoop: () => view(24, 26, 3.1, [0, .85, hood]), roof: () => view(48, 30, 4.8, [0, 1.05, -.2]), fenders: () => view(58, 11, 3.4, [.75, .6, front.z - .05]), kit: () => view(38, 7, 6.2, [0, .5, .1]),
    rims: () => wheel(2), rimColor: () => wheel(2), tires: () => wheel(1.9), caliper: () => wheel(1.6), ride: () => view(86, 3, 6.4, [0, .55, 0]), stance: () => view(14, 3, 4.2, [.2, .5, front.z]),
    tint: () => view(70, 11, 4, [.4, .95, -.1]), glow: () => view(46, 6, 7.2, [0, .35, 0]), headlights: () => view(20, 6, 3.4, [H.x * .5, H.y, nose - .3]), taillights: () => view(168, 7, 3.9, [0, L.y, tail + .2]),
    smoke: () => view(132, 7, 6.2, [.2, .6, rear.z - .3]), plate: () => { const p = PLATES[look.id][0].at; return view(170, 5, 1.9, p); },
    spoiler: () => view(146, 13, 4.6, [0, .95, tail + .35]), diffuser: () => view(160, 2, 3.6, [0, .36, tail + .1]), exhaust: () => { const [x, y, z] = PIPES[look.id].at; return view(x > .3 ? 166 : 164, 4, 2.8, [x * .3, y + .04, z]); },
    splitter: () => view(26, 5, 3.6, [.15, .32, nose - .3]), canards: () => view(40, 6, 2.8, [.55, .36, nose - .35]), skirts: () => view(62, 6, 4.4, [.75, .32, 0]), flares: () => view(62, 9, 3.3, [front.x, .5, front.z]),
    engine: () => over, turbo: () => over, cam: () => over, blower: () => view(28, 15, 4.2, [0, 1.05, hood]), nitrous: () => view(150, 14, 3.8, [0, 1.15, tail + .6], [0, 1.12, tail + .65]),
    gearbox: () => beside, weight: () => beside, brakes: () => view(62, 6, 2.8, [front.x + .25, .42, front.z + .1], [front.x + .62, .14, front.z + .12]), tyres: () => wheel(1.9),
    suspension: () => view(60, 6, 2.9, [front.x + .2, .5, front.z], [front.x + .55, .18, front.z]), diff: () => view(158, 9, 3.6, [0, .55, tail - .1], [0, .42, tail - .62]),
  };
  return list[what]?.() || null;
}
