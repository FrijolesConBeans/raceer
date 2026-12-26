// The career's rules: money, cars, parts, events and what they need. No screens here: it reads and changes one plain object and tells the
// rest of the game through events (money, unlock). Nothing costs real money, and no event costs anything to enter, so you can always earn.
import { disk as browser } from '../core/disk.js';
import { CARS } from '../drive/cars.js';
import { START, CAR_PRICES, SHOWROOM, PARTS, CLASSES, EVENTS } from './catalog.js';
export { CAR_PRICES, PARTS, EVENTS };
const stock = () => ({ engine: 0, tyres: 0, brakes: 0, weight: 0 }), fresh = () => ({ v: 1, money: START.money, car: START.car, cars: { [START.car]: { owned: stock(), fitted: stock() } }, stars: {}, races: 0, earned: 0 }), tidy = x => Math.round(x / 50) * 50;

// A car's numbers with its parts fitted. The result is an ordinary car spec, so the same physics drives it.
export function tuned(spec, parts = stock()) {
  const up = k => 1 + PARTS[k].step * (parts[k] || 0), light = 1 - PARTS.weight.step * (parts.weight || 0), all = (a, k) => a.map(x => x * k);
  return { ...spec, torque: spec.torque * up('engine'), mu: all(spec.mu, up('tyres')), brake: spec.brake * up('brakes') * Math.sqrt(up('tyres')), mass: spec.mass * light, Ixx: spec.Ixx * light, Iyy: spec.Iyy * light, Izz: spec.Izz * light, k: all(spec.k, light), arb: all(spec.arb, light), bump: spec.bump * light, rebound: spec.rebound * light }; // springs follow the weight, so it sits the same
}
export const power = spec => Math.max(...spec.rpm.map((r, i) => spec.torque * spec.tq[i] * r * Math.PI / 30)) / 1000; // kW
export function rating(spec) { return Math.round(300 * ((spec.mu[0] + spec.mu[1]) / 2.105) * (power(spec) / spec.mass * 1000 / 150) ** .3); } // a stock 350Z is about 300
export const classOf = spec => CLASSES.filter(c => rating(spec) >= c[1]).at(-1)[0];

export function createCareer({ events, store } = {}) { // store: { get() -> object or null, set(object) }. Without one it uses the browser's storage
  const KEY = 'dusk.career', disk = store || { get: () => JSON.parse(browser.getItem(KEY)), set: s => browser.setItem(KEY, JSON.stringify(s)) };
  let play = false; // play: everything unlocked for this visit, nothing kept
  let S = fresh(); try { const old = disk.get(); if (old?.v === 1 && old.cars?.[old.car] && Number.isFinite(old.money)) S = { ...S, ...old }; } catch {}
  const save = () => { if (!play) try { disk.set(S); } catch {} }, tell = (n, d) => events?.emit(n, d), rank = c => CLASSES.findIndex(k => k[0] === c), no = why => ({ ok: false, why }), yes = { ok: true };
  const pay = (amount, why) => { S.money += amount; if (amount > 0) S.earned += amount; tell('money', { amount, total: S.money, why }); };
  const C = {
    get state() { return S; }, get money() { return S.money; }, get stars() { return Object.values(S.stars).reduce((a, b) => a + b, 0); }, owns: id => !!S.cars[id],
    spec: (id = S.car) => tuned(CARS[id], S.cars[id]?.fitted), // hand this to createCar
    // ---- the dealer
    canBuyCar(id) { const need = SHOWROOM[id] || 0; return C.owns(id) ? no('You own it') : !CAR_PRICES[id] ? no('Not for sale') : C.stars < need ? no(`Needs ${need} stars`) : S.money < CAR_PRICES[id] ? no(`$${(CAR_PRICES[id] - S.money).toLocaleString('en-US')} short`) : yes; },
    buyCar(id) { const r = C.canBuyCar(id); if (r.ok) { pay(-CAR_PRICES[id], CARS[id].name); S.cars[id] = { owned: stock(), fitted: stock() }; S.car = id; tell('unlock', { kind: 'car', id, name: CARS[id].name }); save(); } return r; },
    choose(id) { if (!C.owns(id)) return no('You don\'t own it'); S.car = id; save(); return yes; },
    // ---- parts: buying one fits it. fit() takes it off or puts it back for free, to get under an event's class limit
    partPrice(part, id = S.car) { const level = S.cars[id]?.owned[part]; return level >= 3 || level === undefined ? null : tidy(400 + CAR_PRICES[id] * PARTS[part].cost[level]); },
    buyPart(part, id = S.car) { const price = C.partPrice(part, id); if (price === null) return no('Nothing better to fit'); if (S.money < price) return no(`$${(price - S.money).toLocaleString('en-US')} short`); pay(-price, PARTS[part].name); const c = S.cars[id]; c.fitted[part] = ++c.owned[part]; save(); return yes; },
    fit(part, level, id = S.car) { const c = S.cars[id]; if (!c || !(level >= 0 && level <= c.owned[part])) return no('You don\'t have that part'); c.fitted[part] = level; save(); return yes; },
    // ---- events
    canEnter(event, id = S.car) {
      const e = EVENTS.find(x => x.id === event), k = rank(classOf(C.spec(id))), { most, least, cars } = e?.rules || {}; if (!e) return no('No such event'); if (C.stars < e.stars) return no(`Needs ${e.stars} stars`); if (!C.owns(id)) return no('You don\'t own that car');
      if (cars && !cars.includes(id)) return no(`Only for ${cars.map(c => CARS[c].name).join(', ')}`); if (most && k > rank(most)) return no(`Class ${most} or lower: take some parts off`); if (least && k < rank(least)) return no(`Class ${least} or higher`); return yes;
    },
    // After a race or run. result: { place } or { medal }, and clean (from the timing). Returns what was paid, line by line.
    finish(event, { place = 99, medal = null, clean = false } = {}) {
      const e = EVENTS.find(x => x.id === event), at = e.kind === 'race' ? place - 1 : { gold: 0, silver: 1, bronze: 2 }[medal] ?? 3, won = Math.max(0, 3 - at), before = S.stars[event] || 0, had = C.stars, lines = [], line = (label, amount) => { amount = tidy(amount); if (amount) { lines.push({ label, amount }); pay(amount, label); } };
      const prize = e.pay[Math.min(at, e.pay.length - 1)]; line(e.kind === 'race' ? `Finished ${['1st', '2nd', '3rd'][place - 1] || place + 'th'}` : medal ? `${medal[0].toUpperCase()}${medal.slice(1)} medal` : 'Finished', prize * (won > before || !before ? 1 : .75)); // a result you already had pays three quarters
      if (clean) line('Clean driving', prize * .1); S.stars[event] = Math.max(before, won); S.races++; const stars = C.stars, open = n => had < n && stars >= n;
      for (const x of EVENTS) if (open(x.stars)) tell('unlock', { kind: 'event', id: x.id, name: x.name }); for (const id in SHOWROOM) if (open(SHOWROOM[id])) tell('unlock', { kind: 'dealer', id, name: CARS[id].name }); save();
      return { lines, total: lines.reduce((s, l) => s + l.amount, 0), stars: won, better: won > before };
    },
    reset() { S = fresh(); save(); },
    unlockAll() { play = true; const all = () => Object.fromEntries(Object.keys(PARTS).map(k => [k, 3])); S = JSON.parse(JSON.stringify(S)); S.money = 999999999; for (const id in CAR_PRICES) S.cars[id] = { owned: all(), fitted: S.cars[id]?.fitted || stock() }; },
  };
  return C;
}
