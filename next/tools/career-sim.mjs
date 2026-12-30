import assert from 'node:assert/strict';
import { createStreetCareer, tuned, STARTERS } from '../career/street.js';
import { CAR_PRICES, EVENTS } from '../career/street-catalog.js';
import { atBoost } from '../career/build.js';
import { LEVELS } from '../race/ai.js';
import { racingLine, estimate } from '../race/line.js';
import { createEastEnd } from '../places/east-end-city.js';
import { STREET_RACES } from '../../data/houston-races.js';

const city = createEastEnd();
const box = () => { let s = 'null'; return { get: () => JSON.parse(s), set: o => { s = JSON.stringify(o); } }; };
export const AVERAGE = [1, 2, 3].map(k => ({ skill: .69, drift: 24000, seed: k * 7717 }));

// Whole careers, played by the numbers. A race is the time the player's car needs on that road at their skill against the rivals' cars, with good days and bad ones.
const lines = {}; const line = id => lines[id] ||= racingLine(city.route(id), !STREET_RACES[id].open);
const times = new Map(), time = (route, spec, nerve, laps) => { const k = `${route}|${spec.id}|${spec.torque}|${spec.mass}|${spec.mu[0]}|${spec.eff}|${spec.turbo?.gain}|${spec.redline}|${spec.final}|${spec.front}|${nerve.toFixed(2)}|${laps}`; let t = times.get(k); if (!t) times.set(k, t = estimate(line(route), atBoost(spec), 'houston', nerve, laps)); return t; };
const rivals = new Map(), rival = r => { const k = r.car + JSON.stringify(r.parts); if (!rivals.has(k)) rivals.set(k, tuned(r.car, r.parts)); return rivals.get(k); };
export const LADDER = ['c5', 'a80', 'charger', 'm4', 'tsubame', 'svj'];

export function play({ skill, drift, seed, most = 320, onEnter }) { // onEnter(event, spec) the first time each event is tried
  let s = seed; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, bell = () => (rnd() + rnd() + rnd() - 1.5) / .75;
  const C = createStreetCareer({ store: box() }), at = {}, tries = {}; let n = 0, police = 0, fines = 0, chases = 0; C.begin(STARTERS[seed % 3]);
  // Parts to fit so the car gets into the event: all you own, then take off until the class fits.
  const ready = e => {
    for (const id of [...C.cars].sort((a, b) => CAR_PRICES[b] - CAR_PRICES[a])) {
      C.choose(id);
      for (const p of C.parts(id)) C.fitPart(p.key, Math.max(...p.owned), id);
      for (const key of ['turbo', 'blower', 'engine', 'weight', 'tyres']) for (let t = C.parts(id).find(p => p.key === key).tier - 1; t >= 0 && !C.canEnter(e.id).ok && e.rules.most; t--) C.fitPart(key, C.parts(id).find(p => p.key === key).owned.filter(x => x <= t).pop(), id);
      if (C.canEnter(e.id).ok) return true;
    }
    return false;
  };
  while (n < most) {
    const open = EVENTS.filter(e => e.level <= C.level && ready(e)); assert(open.length, 'always something to enter');
    // New events first, then the best paying ones not yet won, a few goes each.
    const worth = e => e.pay.cash[0], fresh = open.filter(e => !tries[e.id]), unwon = open.filter(e => !C.events().find(x => x.id === e.id).done && tries[e.id] < 3).sort((a, b) => worth(b) - worth(a)), rich = [...open].sort((a, b) => worth(b) - worth(a));
    const e = fresh[0] || unwon[0] || rich[rnd() * Math.min(6, rich.length) | 0]; ready(e); tries[e.id] = (tries[e.id] || 0) + 1; n++;
    const car = C.spec(), clean = rnd() < .4;
    if (tries[e.id] === 1) onEnter?.(e, car);
    if (e.kind === 'race') {
      const t = time(e.route, car, Math.round(Math.max(.35, skill + .05 * bell()) * 50) / 50, e.laps) * (1 + Math.abs(bell()) * .02);
      const place = 1 + e.rivals.filter(r => time(e.route, rival(r), LEVELS[e.skill].nerve, e.laps) * (1 + .015 * bell()) < t).length;
      C.finish(e.id, { place, clean });
    } else if (e.kind === 'drift') C.finish(e.id, { score: Math.max(500, drift * (1 + .5 * bell())), clean });
    else C.finish(e.id, { escaped: rnd() < skill + .25 - .1 * e.target ? e.target : 0 });
    if (rnd() < .18) { // a modest chase now and then
      const stars = 1 + (rnd() * 3 | 0), before = C.money, seconds = 30 + rnd() * 60;
      for (let t = 0; t < seconds; t += .25) C.bounty.update(.25, { level: Math.min(stars, 1 + (t / 20 | 0)), speed: 28, near: rnd() < .3 ? 20 : 60 });
      if (rnd() < .2) fines += C.bounty.busted().fine; else police += C.bounty.escaped().amount;
      assert(C.money >= 0 && C.money >= before - 5000); chases++;
    }
    // Buy the next car when there is money and level for it; spare cash goes into parts for the best car.
    for (const id of LADDER) if (!at[id] && C.buyCar(id).ok) at[id] = n;
    const next = LADDER.find(id => !at[id]), best = [...C.cars].sort((a, b) => CAR_PRICES[b] - CAR_PRICES[a])[0];
    if (C.setup(best).set !== 'street') C.buySet('street', best); // Street pieces for whatever they drive most, as soon as they can be had
    const offers = C.parts(best).flatMap(p => p.key === 'blower' ? [] : p.tiers.filter(t => t.ok && t.tier === Math.max(...p.owned) + 1).map(t => ({ ...t, key: p.key }))).sort((a, b) => a.price - b.price);
    if (offers[0] && offers[0].price <= C.money * (next ? .2 : 1)) C.buyPart(offers[0].key, offers[0].tier, best);
    if (at.svj && EVENTS.every(x => tries[x.id])) break;
  }
  const done = C.events().filter(e => e.done).length;
  return { n, ...at, level: C.level, done, police, fines, chases, left: C.money };
}
