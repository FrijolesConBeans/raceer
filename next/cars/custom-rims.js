// Wheels: new rims in the car's own tyres. Sizes come from the model itself: where the tyre starts, how far out it sits, and how much
// room the brakes need. A rim is built once for the left side and mirrored for the right, so directional spokes both sweep back.
import * as T from 'three';
import { Solid, cut, loft, partMeshes, pick, recolor, shade } from './custom-parts.js';
import { lookOption } from './custom-options.js';

const TYRE = /rubber|tread|sport compound|P Zero/i,
  BRAKE = /rotor|steel|ceramic|carbon ceramic|satin black|deep recess/i;
const FACTORY = {
  // the coloured parts of each factory rim
  kaze: /\| copper$/,
  suzume: /\| copper$/,
  tsubame: /\| copper$/,
  charger: /Brightwork|Satin aluminium/,
  charger67: /Brightwork|Satin aluminium/,
  gt: /Titanium silver|Machined edge/,
  gtwide: /Pearl alloy/,
  c5: /Titanium silver|Machined edge/,
  a80: /forged spokes|Bronze machined rim/,
  mustang: /forged spokes/,
  jeep: /Titanium silver/,
  m4: /forged alloy|Deep bronze barrel|Diamond cut/,
  svj: /Forged graphite/,
};
const METAL = {
  silver: [0.3, 0.85],
  black: [0.32, 0.35],
  bronze: [0.34, 0.8],
  gold: [0.26, 0.9],
  white: [0.38, 0.05],
  red: [0.3, 0.35],
  chrome: [0.05, 1],
};
const metal = id => shade(lookOption('rimColor', id).color, ...METAL[id]);
const DARK = shade('#0e1013', 0.6, 0.4),
  POLISHED = shade('#dfe3e7', 0.12, 1),
  BOLT = shade('#aeb3b9', 0.25, 0.9);
const FIRST = { five: 'silver', mesh: 'silver', split: 'silver', turbine: 'silver', dish: 'silver', swanga: 'chrome', steel: 'silver', ten: 'bronze', cross: 'gold', aero: 'white' }; // when no colour is chosen

function measure(S, i) {
  // R = where the tyre starts, face = its outer side, room = the first free place outside the brakes
  const side = S.look.wheels[i].position.x < 0 ? -1 : 1,
    wheel = S.look.wheels[i],
    hub = S.look.hubs?.[i];
  let R = 9,
    face = 0,
    room = 0;
  for (const mesh of partMeshes([wheel], TYRE)) {
    const p = mesh.geometry.attributes.position;
    for (const [name, a, n] of mesh.userData.parts || [[mesh.name, 0, p.count]])
      if (TYRE.test(name))
        for (let k = a; k < a + n; k++) {
          R = Math.min(R, Math.hypot(p.getY(k), p.getZ(k)));
          face = Math.max(face, p.getX(k) * side);
        }
  }
  if (hub)
    for (const mesh of hub.children) {
      const p = mesh.geometry.attributes.position;
      for (let k = 0; k < p.count; k++) room = Math.max(room, p.getX(k) * side);
    }
  return { side, R, face, room: Math.min((room || face * 0.5) + 0.008, face - 0.022) };
}

// ---- One rim. t runs from the hub (0) to the lip (1); x is outwards.
const turned = (ring, sides) => {
  const out = [];
  for (let i = 0; i < ring.length - 1; i++)
    for (let j = 0; j < sides; j++) {
      const at = (k, q) => {
        const a = (q / sides) * Math.PI * 2;
        return [ring[k][1], Math.cos(a) * ring[k][0], Math.sin(a) * ring[k][0]];
      };
      const [a, b, c, d] = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
      if (ring[i][0] > 1e-5) out.push(a, b, c);
      if (ring[i + 1][0] > 1e-5) out.push(a, c, d);
    }
  return out;
};
// A spoke: at(t) gives { r, a (angle), w (width), x (front face), d (depth), lean (how much one edge sits further in) }.
function spoke(at, steps, soft = 0.3) {
  return loft(
    Array.from({ length: steps + 1 }, (_, i) => {
      const { r, a, w, x, d, lean = 0 } = at(i / steps),
        c = Math.cos(a),
        s = Math.sin(a),
        h = w / 2;
      return [
        [-h, x - d],
        [-h, x - d * soft],
        [-h * 0.62, x],
        [h * 0.62, x],
        [h, x - d * soft],
        [h, x - d],
      ].map(([q, y]) => [y - (lean * (q / h + 1)) / 2, c * r - s * q, s * r + c * q]);
    }),
  );
}
const mix = (a, b, t) => a + (b - a) * t;

function build(kind, colour, { R, face, room }, lite) {
  const s = new Solid(),
    round = lite ? 26 : 56,
    X = face - 0.006,
    main = metal(colour),
    put = (tris, look = main, crease) => s.add(tris, look, { crease });
  const barrel = (from, look = DARK) =>
    put(
      turned(
        [
          [R * 0.985, -face * 0.96],
          [R * 0.94, -face * 0.6],
          [R * 0.925, from],
        ],
        round,
      ).reverse(),
      look,
    );
  const lip = (r, x, look, out = 0) =>
    put(
      turned(
        [
          [R * r, x],
          [R * 0.955, X - 0.012 + out],
          [R * 0.975, X + out],
          [R * 1.012, X + 0.004 + out],
          [R * 1.035, X + out],
          [R * 1.035, X - 0.012],
        ],
        round,
      ),
      look,
    );
  const every = (n, f) => {
    for (let k = 0; k < n; k++) f((k / n) * Math.PI * 2);
  };
  const hub = (r, x, cap = DARK, nuts = true) => {
    put(
      turned(
        [
          [R * r, room - 0.004],
          [R * r, x - 0.006],
          [R * r * 0.92, x],
          [0, x],
        ],
        lite ? 14 : 28,
      ),
    );
    put(
      turned(
        [
          [R * r * 0.42, x],
          [R * r * 0.42, x + 0.006],
          [R * r * 0.34, x + 0.009],
          [0, x + 0.009],
        ],
        lite ? 10 : 22,
      ),
      cap,
    );
    if (nuts && !lite)
      every(5, a =>
        put(
          turned(
            [
              [0.0075, 0],
              [0.0075, 0.009],
              [0, 0.009],
            ],
            6,
          ).map(([q, y, z]) => [q + x - 0.002, y + Math.cos(a) * R * r * 0.69, z + Math.sin(a) * R * r * 0.69]),
          BOLT,
        ),
      );
  };
  const middle = Math.min(room + 0.024, X - 0.014); // the front of the hub
  if (kind === 'five') {
    barrel(X - 0.03);
    lip(0.925, X - 0.03, main);
    hub(0.24, middle);
    every(5, a => {
      put(
        spoke(
          t => ({
            r: R * mix(0.18, 0.945, t),
            a,
            w: R * (0.4 - 0.16 * Math.sin(t * Math.PI * 0.62)),
            x: mix(middle - 0.001, X - 0.006, t ** 1.6),
            d: mix(0.026, 0.034, t),
          }),
          lite ? 3 : 7,
        ),
      );
      if (!lite)
        put(
          spoke(
            t => ({
              r: R * mix(0.34, 0.86, t),
              a,
              w: R * mix(0.1, 0.055, t),
              x: mix(middle - 0.001, X - 0.006, (0.21 + 0.68 * t) ** 1.6) + 0.0012,
              d: 0.004,
            }),
            6,
          ),
          DARK,
        );
    }); // a groove down the middle
  } else if (kind === 'mesh') {
    barrel(X - 0.034);
    lip(0.9, X - 0.034, POLISHED);
    hub(0.21, middle);
    const n = lite ? 9 : 14;
    every(n, a => {
      for (const e of [-1, 1])
        put(
          spoke(
            t => ({
              r: R * mix(0.18, 0.93, t),
              a: a + e * mix(0, (1.5 * Math.PI) / n, t),
              w: R * mix(0.066, 0.052, t),
              x: mix(middle - 0.002, X - 0.02, t ** 1.4) - (e > 0 ? 0.0025 : 0),
              d: 0.017,
            }),
            lite ? 2 : 5,
          ),
        );
    });
    if (!lite)
      every(28, a =>
        put(
          turned(
            [
              [0.0046, 0],
              [0.0046, 0.005],
              [0, 0.006],
            ],
            6,
          ).map(([q, y, z]) => [q + X - 0.028, y + Math.cos(a) * R * 0.918, z + Math.sin(a) * R * 0.918]),
          BOLT,
        ),
      );
  } else if (kind === 'split') {
    barrel(X - 0.026);
    lip(0.92, X - 0.026, main);
    hub(0.23, middle);
    every(6, a => {
      for (const e of [-1, 1])
        put(
          spoke(
            t => ({
              r: R * mix(0.17, 0.945, t),
              a: a + e * mix(0.1, 0.235, t ** 0.9),
              w: R * mix(0.115, 0.1, t),
              x: mix(middle - 0.001, X - 0.005, t ** 1.8),
              d: mix(0.024, 0.03, t),
            }),
            lite ? 3 : 6,
          ),
        );
    });
  } else if (kind === 'turbine') {
    barrel(X - 0.024);
    lip(0.92, X - 0.024, main);
    hub(0.27, middle, DARK, false);
    every(lite ? 12 : 18, a =>
      put(
        spoke(
          t => ({
            r: R * mix(0.23, 0.945, t),
            a: a - 0.62 * t ** 1.25,
            w: R * mix(0.1, 0.2, t),
            x: mix(middle - 0.002, X - 0.003, t ** 1.2),
            d: 0.011,
            lean: mix(0.008, 0.026, t),
          }),
          lite ? 4 : 8,
        ),
      ),
    );
  } else if (kind === 'dish') {
    // the middle sits right against the brakes, and the polished lip steps out past the tyre
    const out = 0.014,
      deep = room + 0.012;
    barrel(room);
    put(
      turned(
        [
          [R * 0.665, deep - 0.01],
          [R * 0.665, deep + 0.002],
          [R * 0.69, deep + 0.003],
          [R * 0.72, deep - 0.004],
          [R * 0.9, deep + 0.004],
          [R * 0.925, X - 0.016],
          [R * 0.955, X + out - 0.006],
          [R * 0.975, X + out],
          [R * 1.01, X + out + 0.003],
          [R * 1.035, X + out - 0.003],
          [R * 1.035, X - 0.012],
        ],
        round,
      ),
      POLISHED,
      24,
    );
    hub(0.25, deep);
    every(5, a => put(spoke(t => ({ r: R * mix(0.18, 0.675, t), a, w: R * mix(0.3, 0.25, t), x: deep - 0.001, d: 0.02 }), 2)));
    if (!lite)
      every(20, a =>
        put(
          turned(
            [
              [0.0048, 0],
              [0.0048, 0.005],
              [0, 0.006],
            ],
            6,
          ).map(([q, y, z]) => [q + deep - 0.002, y + Math.cos(a) * R * 0.785, z + Math.sin(a) * R * 0.785]),
          BOLT,
        ),
      );
  } else if (kind === 'steel') {
    // a pressed steel wheel: a domed plate with ten holes and a small cap
    barrel(X - 0.05);
    lip(0.93, X - 0.045, main);
    put(turned([[R * 0.95, X - 0.05], [R * 0.8, X - 0.034], [R * 0.62, X - 0.018], [R * 0.44, X - 0.03], [R * 0.3, middle - 0.002], [0, middle - 0.002]], round));
    hub(0.2, middle + 0.012, BOLT);
    every(10, a => put(turned([[R * 0.098, 0], [R * 0.098, 0.0035], [0, 0.0035]], lite ? 8 : 16).map(([q, y, z]) => [q + X - 0.027 + (Math.hypot(y, z) ? 0 : 0.0035), y * 0.8 + Math.cos(a) * R * 0.735, z + Math.sin(a) * R * 0.735]), DARK));
  } else if (kind === 'ten') {
    barrel(X - 0.03);
    lip(0.93, X - 0.028, main);
    hub(0.22, middle);
    every(10, a => put(spoke(t => ({ r: R * mix(0.17, 0.95, t), a, w: R * mix(0.13, 0.088, t), x: mix(middle - 0.001, X - 0.006, t ** 1.9), d: mix(0.022, 0.03, t) }), lite ? 3 : 6)));
  } else if (kind === 'cross') {
    // every spoke forks twice, so they cross near the lip
    barrel(X - 0.032);
    lip(0.9, X - 0.032, POLISHED);
    hub(0.24, middle);
    const n = lite ? 8 : 10;
    every(n, a => {
      put(spoke(t => ({ r: R * mix(0.2, 0.56, t), a, w: R * mix(0.12, 0.1, t), x: mix(middle, X - 0.022, t ** 1.5 * 0.55), d: 0.02 }), lite ? 2 : 4));
      for (const e of [-1, 1]) put(spoke(t => ({ r: R * mix(0.5, 0.925, t), a: a + e * mix(0, Math.PI / n, t), w: R * mix(0.085, 0.07, t), x: mix(mix(middle, X - 0.022, 0.46), X - 0.017, t) - (e > 0 ? 0.002 : 0), d: 0.018 }), lite ? 2 : 5));
    });
  } else if (kind === 'aero') {
    // a flat disc that smooths the air, with five slots to cool the brakes
    barrel(X - 0.03);
    lip(0.92, X - 0.012, main);
    put(turned([[R * 0.94, X - 0.012], [R * 0.9, X - 0.006], [R * 0.55, X - 0.002], [R * 0.3, X - 0.004], [0, X - 0.004]], round));
    put(turned([[R * 0.2, X - 0.005], [R * 0.2, X + 0.004], [R * 0.17, X + 0.006], [0, X + 0.006]], lite ? 12 : 26), DARK);
    every(5, a => put(spoke(t => ({ r: R * mix(0.44, 0.84, t), a: a + 0.34 * t, w: R * mix(0.07, 0.15, t), x: X - 0.0005 - 0.003 * t, d: 0.006 }), lite ? 2 : 5), DARK));
    if (!lite) every(20, a => put(turned([[0.004, 0], [0.004, 0.003], [0, 0.0035]], 6).map(([q, y, z]) => [q + X - 0.0065, y + Math.cos(a) * R * 0.905, z + Math.sin(a) * R * 0.905]), BOLT));
  } else swanga();
  function swanga() {
    // Houston's: a cone of wire spokes that pokes out of the wheel to a drum with a knock-off cap
    const poke = R * 0.58,
      end = X + poke,
      drum = R * 0.3,
      n = lite ? 15 : 30;
    barrel(X - 0.03);
    lip(0.9, X - 0.034, main, 0.004);
    put(
      turned(
        [
          [drum * 0.92, room],
          [drum * 0.92, end - 0.03],
          [drum * 1.16, end - 0.024],
          [drum * 1.16, end - 0.006],
          [drum * 1.02, end],
        ],
        lite ? 16 : 32,
      ),
    );
    put(
      turned(
        [
          [drum * 1.02, end],
          [drum * 0.62, end + 0.003],
          [drum * 0.58, end + 0.02],
          [drum * 0.4, end + 0.03],
          [0, end + 0.032],
        ],
        lite ? 16 : 32,
      ),
    );
    const wire = (a0, r0, x0, a1, r1, x1, w) =>
        spoke(t => ({ r: mix(r0, r1, t), a: mix(a0, a1, t), w, x: mix(x0, x1, t) + w / 2, d: w }), 1, 0.5),
      step = (Math.PI * 2) / n;
    for (let k = 0; k < n; k++) {
      const a = k * step; // thick outer spokes from the lip to the end of the drum, thin ones behind them down to its root
      put(
        spoke(
          t => ({
            r: mix(R * 0.925, drum * 1.08, t),
            a: a,
            w: mix(0.015, 0.0098, t),
            x: mix(X - 0.012, end - 0.006, t ** 0.82) + Math.sin(t * Math.PI) * R * 0.045,
            d: 0.0095,
          }),
          lite ? 2 : 3,
          0.5,
        ),
      );
      if (!lite) put(wire(a + step / 2, R * 0.92, X - 0.03, a + step * 1.5, drum * 0.9, X + poke * 0.3, 0.0055));
    }
    put(
      turned(
        [
          [0, room + 0.004],
          [R * 0.93, room + 0.004],
        ].reverse(),
        round,
      ),
      DARK,
    );
  }
  return s;
}

export function rims(S, style) {
  const own = style.rims !== 'stock',
    wheels = S.look.wheels,
    color = style.rimColor !== 'stock' ? style.rimColor : null;
  if (S.rims) {
    for (const m of S.rims) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    S.rims = null;
  }
  const stock = partMeshes(wheels, FACTORY[S.id]);
  recolor(stock, FACTORY[S.id], color && !own ? metal(color) : null);
  const made = {};
  S.rims = own ? [] : null;
  wheels.forEach((wheel, i) => {
    const size = own ? measure(S, i) : null;
    for (const mesh of wheel.children) {
      if (!mesh.isMesh || mesh.userData.custom) continue;
      if (!own) {
        cut(mesh, 'rims', null);
        continue;
      } // keep the tyre and the brakes
      const p = mesh.geometry.attributes.position,
        all = pick(mesh, /./),
        tyre = pick(mesh, TYRE),
        near = k => p.getX(k) * size.side < size.room - 0.002 && Math.hypot(p.getY(k), p.getZ(k)) < size.R * 0.9,
        brake = pick(mesh, BRAKE, (a, b, c) => near(a) && near(b) && near(c));
      cut(
        mesh,
        'rims',
        all.map((_, t) => (tyre[t] || brake[t] ? 0 : 1)),
      );
    }
    if (!own) return;
    const key = [size.side, size.R, size.face, size.room].map(x => x.toFixed(4)).join();
    const g = (made[key] ||= (() => {
      const s = build(style.rims, color || FIRST[style.rims], size, S.lite);
      return s;
    })());
    const solid = size.side > 0 ? g : flip(g),
      mesh = new T.Mesh(solid.geometry(), S.skin);
    mesh.name = 'custom rim';
    mesh.userData.custom = true;
    mesh.castShadow = mesh.receiveShadow = !S.lite;
    wheel.add(mesh);
    S.rims.push(mesh);
  });
}
function flip(g) {
  const f = new Solid();
  for (const [k, n] of [
    ['pos', 3],
    ['nor', 3],
    ['col', 3],
    ['skin', 2],
    ['uv', 2],
  ])
    for (let i = 0; i < g[k].length; i += n * 3)
      for (const c of [0, 2, 1])
        for (let j = 0; j < n; j++) f[k].push((n === 3 && j === 0 && k !== 'col' ? -1 : 1) * g[k][i + c * n + j]);
  return f;
}
