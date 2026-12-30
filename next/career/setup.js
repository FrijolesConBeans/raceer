// Houston career: tires, suspension and differential each come in four kinds. Every one works by itself, from the moment it is fitted, on any car and in any mix.
// Three of a kind have no bonus: they go well together because of what each one does. What they do is in build.js (TIRES, SPRINGS, DIFFS); here is what they are called and cost.
export const PIECES = { tires: 'Tire type', springs: 'Suspension type', diff: 'Differential' };
// cost: one piece, as a share of the car's price on top of the flat part.
export const SETS = {
  street: { name: 'Street', level: 1, cost: .01, about: 'A little better everywhere, with nothing to get used to.' },
  rally: { name: 'Rally', level: 2, cost: .02, about: 'Soft and easy to catch, and at home off the road. Gives up some grip on the street.' },
  drift: { name: 'Drift', level: 2, cost: .02, about: 'The tail moves early, slides stay held on the gas, and it comes back slowly. Slower in races.' },
  grip: { name: 'Grip', level: 4, cost: .04, about: 'The fastest way round a corner. Past the limit it lets go sooner and harder.' },
};
// What one piece does, and what it costs you: shown in the shop next to the measured numbers.
export const PIECE_NOTES = {
  tires: {
    stock: ['Factory tires', ''], street: ['A bit more grip at both ends', ''], rally: ['Lets go gently, and grips on grass and dirt', 'Less grip on the street'],
    drift: ['Front bites, rear slides early and comes back slowly', 'Less grip from the rear, so slower launches'], grip: ['Much more grip, most of it at the rear', 'Lets go suddenly, and poor on grass'],
  },
  springs: {
    stock: ['Factory springs and bars', ''], street: ['Rolls less and settles sooner', 'Rides a little harder'], rally: ['Soft. Soaks up curbs and bumps', 'Leans more, and answers slower'],
    drift: ['More steering lock to catch big slides, and a stiff rear bar', 'Loose at speed'], grip: ['Flat and quick to turn', 'Rides hard, and skips a little over bumps'],
  },
  diff: {
    stock: ['Factory differential', ''], street: ['Puts more of the gas down out of corners', ''], rally: ['Pulls with both wheels, steady when you lift', 'Pushes wide in tight turns'],
    drift: ['Locks both driven wheels together on the gas', 'Fights tight turns at low speed'], grip: ['Locks on the gas, free when you lift', 'The rear steps out if you are clumsy with the gas'],
  },
};
export const PIECE_FLAT = 200;
export const CHARGER_ENGINE = 'Comes with the supercharger, up through the hood';
const KEYS = Object.keys(PIECES), isKind = k => k === 'stock' || Object.hasOwn(SETS, k);

export const stockSetup = () => Object.fromEntries(KEYS.map(k => [k, { fitted: 'stock', owned: {} }]));
// Cars from before setups existed got the Street pieces, and keep them for nothing.
export const streetSetup = () => Object.fromEntries(KEYS.map(k => [k, { fitted: 'street', owned: { street: 0 } }]));
export function readSetup(old) {
  if (!old || typeof old !== 'object') return streetSetup();
  const out = stockSetup();
  for (const key of KEYS) {
    for (const kind in SETS) if (Number.isFinite(old[key]?.owned?.[kind])) out[key].owned[kind] = Math.max(0, Math.floor(old[key].owned[kind]));
    if (Object.hasOwn(out[key].owned, String(old[key]?.fitted))) out[key].fitted = old[key].fitted;
  }
  return out;
}
export const kindsOf = setup => Object.fromEntries(KEYS.map(k => [k, setup[k].fitted]));
// What three pieces are called together: { set, best, count }. best = the kind there is most of, count = how many. Only a name: nothing here changes the car.
export function result(kinds) {
  const list = KEYS.map(k => kinds[k]).filter(k => k !== 'stock' && isKind(k)), many = kind => list.filter(k => k === kind).length;
  const best = list.reduce((a, b) => many(b) > many(a) ? b : a, list[0] || null), count = best ? many(best) : 0;
  return { set: count === KEYS.length ? best : null, best, count };
}
