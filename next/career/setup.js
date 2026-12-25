// Houston career: the car's setup decides how it drives. Tires, suspension and differential each come in four kinds. Three of the same
// kind are a full set, and a full set gives that driving feel. Anything else drives like Street with a little less grip.
import { FEELS } from '../drive/index.js';

export const PIECES = { tires: 'Tire type', springs: 'Suspension type', diff: 'Differential' };
// cost: one piece, as a share of the car's price on top of the flat part. feel: which one of FEELS the full set gives.
export const SETS = {
  street: { name: 'Street', feel: 'street', level: 1, cost: .01, about: 'Planted and easy to trust. Quick off the line, and it only slides if you ask.' },
  rally: { name: 'Rally', feel: 'rally', level: 2, cost: .02, about: 'Loose and honest. Steer it with the gas, and catch the slides yourself.' },
  drift: { name: 'Drift', feel: 'drift', level: 2, cost: .02, about: 'Kicks out easily and holds long slides. Best for drift trials, slower in races.' },
  grip: { name: 'Grip', feel: 'arcade', level: 4, cost: .04, about: 'Sticks like glue and launches hard. The fastest way round a corner.' },
};
export const PIECE_FLAT = 200;
export const CHARGER_ENGINE = 'Comes with the supercharger, up through the hood';
const KEYS = Object.keys(PIECES), LOSS = .06, BACK = .015; // grip a stock car gives up, and what each piece that isn't stock gives back
const isKind = k => k === 'stock' || Object.hasOwn(SETS, k);

export const stockSetup = () => Object.fromEntries(KEYS.map(k => [k, { fitted: 'stock', owned: {} }]));
// Cars from before setups existed drove as Street, so they keep that for nothing.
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
// What three kinds add up to: { set, feel, grip, best, count }. best = the kind there is most of, count = how many.
export function result(kinds) {
  const list = KEYS.map(k => kinds[k]).filter(k => k !== 'stock' && isKind(k)), many = kind => list.filter(k => k === kind).length;
  const best = list.reduce((a, b) => many(b) > many(a) ? b : a, list[0] || null), count = best ? many(best) : 0, set = count === KEYS.length ? best : null;
  return { set, best, count, feel: set ? SETS[set].feel : 'street', grip: set ? 1 : 1 - LOSS + BACK * list.length };
}
// The car as its setup makes it. setup.feel is what the game drives it in; setup.grip is kept so the class can ignore it.
export function withSetup(spec, kinds) {
  const { feel, grip } = result(kinds);
  return { ...spec, mu: spec.mu.map(m => m * grip), setup: { feel, grip } };
}
export const withoutLoss = spec => spec.setup ? { ...spec, mu: spec.mu.map(m => m / spec.setup.grip) } : spec;
// Grip on the screen: a feel has tires of its own, measured against Street.
const mean = a => (a[0] + a[1]) / 2;
export const feelGrip = spec => mean(FEELS[spec.setup?.feel || 'street'].grip) / mean(FEELS.street.grip);
