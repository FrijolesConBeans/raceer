// The rules of the Houston career: cash, reputation, cars, parts, looks, events and the police bounty. No screens: it reads and
// changes one plain object, saves it under its own key, and never touches Rally's career.
import { CARS } from '../drive/cars.js';
import { createCar, step } from '../drive/index.js';
import { rating, classOf, power } from './index.js';
import { CLASSES } from './catalog.js';
import { DEFAULT_LOOK, LOOKS_FOR_SALE, PLATE_PRICE, PLATE_MAX, lookOption } from '../cars/custom-options.js';
import * as K from './street-catalog.js';
import { disk as browser } from '../core/disk.js';
import { TRAPS, TRAP_PAY } from './traps.js';
import { PIECES, PIECE_FLAT, SETS, feelGrip, kindsOf, readSetup, streetSetup, result as setupResult, stockSetup, withSetup, withoutLoss } from './setup.js';

// Rivals drive the way you do, so a race is as fair in Rally as in Street. Not in Drift, where they would only slide about: Rally is about as quick.
export const rivalFeel = feel => /^drift/.test(feel) ? 'rally' : feel;
export const STARTERS = ['kaze', 'gt', 'suzume'];
const KEY = 'dusk.street', KEYS = Object.keys(K.PART_LIST), MPH = .44704, G = 9.81;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const isObject = o => !!o && typeof o === 'object' && !Array.isArray(o), count = (n, fallback) => Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
const round50 = n => Math.round(n / 50) * 50, dollars = n => '$' + n.toLocaleString('en-US'), no = why => ({ ok: false, why }), yes = () => ({ ok: true });
const levelOf = rep => clamp(K.LEVEL_REP.filter(need => rep >= need).length, 1, K.LEVEL_REP.length);

// ---- a car with parts fitted is an ordinary car spec, so the same physics drives it
export function tuned(car, parts = {}) {
  const spec = typeof car === 'string' ? CARS[car] : car, S = K.STEPS, tier = key => parts[key] || 0;
  const light = 1 - S.weight * tier('weight'), grip = 1 + S.tyres * tier('tyres'), stiff = 1 + S.arb * tier('suspension'), damp = 1 + S.damping * tier('suspension');
  const turbo = tier('turbo'), cam = tier('cam'), low = S.turboLow * turbo + S.camLow * cam, high = S.turboTop * turbo + S.camTop * cam, box = tier('gearbox'), times = (list, k) => list.map(x => x * k);
  const out = {
    ...spec,
    torque: spec.torque * (1 + S.engine * tier('engine')),
    // turbo and cam: a little less below about a third of the revs, rising to much more near the top
    tq: spec.tq.map((t, i) => t * (1 - low + (high + low) * clamp((spec.rpm[i] / spec.redline - .35) / .45, 0, 1))),
    // gearbox: the low gears move closer to the top one, which stays, so top speed is not lost
    gears: spec.gears.map((g, i) => g * (1 + S.gearShort * box * (1 - i / (spec.gears.length - 1)))),
    eff: spec.eff * (1 + S.gearEff * box),
    mu: times(spec.mu, grip),
    brake: spec.brake * (1 + S.brakes * tier('brakes')) * Math.sqrt(grip),
    // weight: springs follow it, so the car sits at the same height. Suspension stiffens only bars and dampers, for the same reason.
    mass: spec.mass * light, Ixx: spec.Ixx * light, Iyy: spec.Iyy * light, Izz: spec.Izz * light,
    k: times(spec.k, light), arb: times(spec.arb, light * stiff), bump: spec.bump * light * damp, rebound: spec.rebound * light * damp,
  };
  // numbers a car has for one feel replace the ones above, so they need the weight taken off too
  if (spec.own) out.own = Object.fromEntries(Object.entries(spec.own).map(([feel, o]) => [feel, o.Iyy ? { ...o, Iyy: o.Iyy * light } : o]));
  if (cam) out.cam = cam; // heard at idle: sound/index.js
  if (tier('nitrous')) out.nitrous = { ...K.NITROUS[tier('nitrous')] };
  return out;
}

// ---- numbers for the screen, worked out from the physics in the feel Houston is driven in, and remembered
const flat = { surfaceAt: () => 'tarmac', heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }), nearest: () => ({ i: 0 }), centerline: [{ x: 0, y: 0, z: 0, dirX: 0, dirZ: 1 }] };
const known = new Map(), STEP = 1 / 30; // coarse steps: within a few hundredths of the game's 60 Hz, at half the work
function zeroAndStop(spec) {
  const car = createCar(spec, { pos: { x: 0, y: .63, z: 0 }, heading: 0 }), drive = input => step(car, { feel: spec.setup?.feel || 'street', gamepad: true, ...input }, flat, STEP);
  const speed = () => Math.hypot(car.vel.x, car.vel.z), sixty = 60 * MPH;
  for (let i = 0; i < 15; i++) drive({});
  let time = 0, before = 0;
  while (speed() < sixty && time < 30) { before = speed(); drive({ throttle: 1 }); time += STEP; }
  time -= STEP * clamp((speed() - sixty) / (speed() - before || 1), 0, 1);
  const from = speed(), z = car.pos.z;
  for (let i = 0; i < 300 && speed() > .5; i++) drive({ brake: 1 });
  return { zero60: time, braking: from * from / (2 * G * Math.max(1, car.pos.z - z)) };
}
// The highest speed at which some gear still has more push than air and rolling drag.
function topSpeed(spec) {
  const R = spec.wheelRadius, torque = rpm => { let i = 0; while (i < spec.rpm.length - 2 && rpm > spec.rpm[i + 1]) i++; return spec.torque * (spec.tq[i] + (spec.tq[i + 1] - spec.tq[i]) * clamp((rpm - spec.rpm[i]) / (spec.rpm[i + 1] - spec.rpm[i]), 0, 1)); };
  let top = 0;
  for (const gear of spec.gears) for (let v = top; v < 140; v += .25) {
    const rpm = v / R * gear * spec.final * 30 / Math.PI;
    if (rpm > spec.redline || torque(rpm) * gear * spec.final * spec.eff / R < .6 * spec.cdA * v * v + .013 * spec.mass * G) continue;
    top = v;
  }
  return top / MPH;
}
function stats(spec) {
  const key = JSON.stringify(spec);
  let s = known.get(key);
  if (!s) {
    const run = zeroAndStop(spec), rated = withoutLoss(spec), two = n => Math.round(n * 100) / 100;
    known.set(key, s = {
      topSpeed: Math.round(topSpeed(spec)), zero60: two(run.zero60), power: Math.round(power(spec) * 1.341), weight: Math.round((spec.mass - 75) * 2.2046), // the mass in the spec includes a driver
      grip: two((spec.mu[0] + spec.mu[1]) / 2 * feelGrip(spec)), braking: two(run.braking), rating: rating(rated), cls: classOf(rated), // the setup never moves a car to another class
    });
  }
  return { ...s };
}

// ---- the police bounty: grows while you are chased, yours if you get away, gone with a fine if you are caught
export function createBounty({ cash = () => 0, settle } = {}) {
  const B = K.BOUNTY;
  let earned = 0, stars = 0, paid = 0, ramWait = 0; // stars = most reached this chase, paid = stars whose bonus is counted
  const clear = () => { earned = stars = paid = ramWait = 0; };
  const amount = () => Math.min(B.most, Math.floor(earned));
  return {
    get amount() { return amount(); },
    get rep() { return Math.floor(amount() / B.perRep); },
    // speed in m/s, near = metres to the closest patrol (or true when close)
    update(dt, { level = 0, hit = false, speed = 0, near = Infinity } = {}) {
      if (!(dt > 0)) return;
      ramWait -= dt;
      const now = clamp(Math.floor(level) || 0, 0, 5);
      if (!now) return;
      stars = Math.max(stars, now);
      if (!(speed >= B.moving)) return;
      while (paid < now) earned += B.newStar[++paid];
      const close = typeof near === 'number' ? near < B.close.metres : near === true;
      earned += B.perSecond[now] * dt * (close && speed >= B.close.speed ? B.close.times : 1);
      if (hit && ramWait <= 0) { earned += B.ram.amount; ramWait = B.ram.every; }
    },
    escaped() {
      let got = { amount: amount(), rep: Math.floor(amount() / B.perRep) };
      const extra = settle?.('escaped', got);
      if (extra === false) got = { amount: 0, rep: 0 };
      else if (extra) got = { ...got, ...extra };
      clear();
      return got;
    },
    busted() {
      const held = Math.max(0, cash()), fine = Math.min(held, B.fineMost[stars], Math.round(held * B.fineShare[stars]));
      const out = { lost: amount(), fine, rep: Math.floor(amount() / B.perRep) }; // rep here is what was lost with the bounty
      settle?.('busted', out);
      clear();
      return out;
    },
    clear,
  };
}

// ---- the save. Every field is checked on its own, so one bad value costs only itself.
const fresh = () => ({ v: 1, started: false, money: K.START_MONEY, rep: 0, car: null, order: [], cars: {}, events: {}, traps: {} });
const newCar = paid => ({ paid, parts: Object.fromEntries(KEYS.map(k => [k, { fitted: 0, owned: {} }])), setup: stockSetup(), looks: { ...DEFAULT_LOOK }, lookOwned: {} });
const plateText = value => { const text = typeof value === 'string' ? value.toUpperCase().trim() : null; return text !== null && text.length <= PLATE_MAX && /^[A-Z0-9 ]*$/.test(text) ? text : null; };
const lookValue = (slot, value) => slot === 'plate' ? plateText(value) : has(LOOKS_FOR_SALE, slot) && lookOption(slot, value) ? value : null;

function readCar(old) {
  const car = newCar(count(old.paid, 0));
  for (const key of KEYS) {
    const part = old.parts?.[key];
    if (!isObject(part)) continue;
    for (const t of [1, 2, 3]) if (isObject(part.owned) && Number.isFinite(part.owned[t])) car.parts[key].owned[t] = count(part.owned[t], 0);
    if (has(car.parts[key].owned, String(part.fitted))) car.parts[key].fitted = Number(part.fitted);
  }
  car.setup = readSetup(old.setup);
  for (const slot in DEFAULT_LOOK) {
    const value = lookValue(slot, old.looks?.[slot]);
    if (value !== null) car.looks[slot] = value;
    const owned = old.lookOwned?.[slot];
    if (Array.isArray(owned)) car.lookOwned[slot] = owned.filter(v => lookValue(slot, v) !== null);
  }
  return car;
}
function read(old) {
  const S = fresh();
  if (!isObject(old) || old.v !== 1) return S;
  S.money = count(old.money, S.money);
  S.rep = count(old.rep, 0);
  const now = id => id === 'bayou' ? 'charger' : id; // the Charger went by that name for its first hours
  const cars = isObject(old.cars) ? Object.fromEntries(Object.entries(old.cars).map(([id, c]) => [now(id), c])) : {}, listed = Array.isArray(old.order) ? old.order.map(now) : [];
  S.order = [...new Set([...listed, ...Object.keys(cars)])].filter(id => has(CARS, id) && isObject(cars[id]));
  for (const id of S.order) S.cars[id] = readCar(cars[id]);
  S.started = S.order.length > 0;
  S.car = S.order.includes(now(old.car)) ? now(old.car) : S.order[0] || null;
  for (const t of TRAPS) if (old.traps?.[t.id] > 0 && Number.isFinite(old.traps[t.id])) S.traps[t.id] = old.traps[t.id];
  for (const e of K.EVENTS) {
    const r = old.events?.[e.id];
    if (isObject(r)) S.events[e.id] = { best: Number.isFinite(r.best) ? r.best : null, done: r.done === true };
  }
  return S;
}

const starsAt = (trap, mph) => trap.mph.filter(need => mph >= need).length;

export function createStreetCareer({ events, store } = {}) { // store: { get() -> object or null, set(object) }. Without one it uses the browser's storage
  const disk = store || { get: () => JSON.parse(browser.getItem(KEY)), set: s => browser.setItem(KEY, JSON.stringify(s)) };
  let S = fresh(), locked = false; // locked: there may be a good save we can't read, so leave it alone
  try {
    const old = disk.get();
    if (old?.v > 1) locked = true; else S = read(old);
  } catch (error) { locked = !(error instanceof SyntaxError); } // broken text is lost anyway; a blocked read is not
  let real = null; // the career put aside while playing around: see unlockAll()
  const save = () => { if (!locked && !real) try { disk.set(S); } catch {} }, tell = (name, data) => events?.emit(name, data);
  const pay = (amount, why) => { if (!amount) return; S.money += amount; tell('money', { amount, total: S.money, why }); };
  const notStarted = 'Pick a starter car first';
  const owns = id => has(S.cars, id), level = () => levelOf(S.rep), find = id => K.EVENTS.find(e => e.id === id);
  const short = price => `${dollars(price - S.money)} short`;
  const fitted = id => owns(id) ? Object.fromEntries(KEYS.map(k => [k, S.cars[id].parts[k].fitted])) : {};

  // What reaching the levels above `from` opens, as the screen shows it.
  function unlocks(from, to) {
    const out = [], reached = n => n > from && n <= to, suffix = { paint: ' paint', finish: ' finish', rims: ' wheels', rimColor: ' wheel color', tint: ' tint', glow: ' underglow' };
    for (const id in K.CAR_LEVELS) if (reached(K.CAR_LEVELS[id])) out.push(`Dealer: ${CARS[id].name}`);
    K.TIER_LEVELS.forEach((n, t) => { if (t && reached(n)) out.push(`${K.TIER_NAMES[t]} parts`); });
    for (const kind in SETS) if (reached(SETS[kind].level)) out.push(`${SETS[kind].name} driving setup`);
    for (const slot in LOOKS_FOR_SALE) for (const o of LOOKS_FOR_SALE[slot].options) if (reached(o.level)) out.push(o.name + (suffix[slot] && o.id !== 'swanga' ? suffix[slot] : ''));
    for (const e of K.EVENTS) if (reached(e.level)) out.push(`Event: ${e.name}`);
    return out;
  }
  function gain(rep) {
    const from = level();
    S.rep += rep;
    const to = level();
    if (to === from) return null;
    const up = { level: to, unlocks: unlocks(from, to) };
    tell('unlock', { kind: 'level', level: to, list: up.unlocks }); // once, however much it opens: the sound plays for each
    return up;
  }

  const bountyFor = () => createBounty({
    cash: () => S.started ? S.money : 0,
    settle(how, result) {
      if (!S.started) return false;
      let levelUp = null;
      if (how === 'escaped') { pay(result.amount, 'Police bounty'); levelUp = gain(result.rep); } else pay(-result.fine, 'Police fine');
      save();
      return how === 'escaped' ? { levelUp } : null;
    },
  });
  const bounty = bountyFor();

  function canEnter(eventId, carId = S.car) {
    const e = find(eventId);
    if (!S.started) return no(notStarted);
    if (!e) return no('No such event');
    if (level() < e.level) return no(`Needs level ${e.level}`);
    if (!owns(carId)) return no('You don\'t own that car');
    const rank = cls => CLASSES.findIndex(c => c[0] === cls), mine = rank(classOf(tuned(carId, fitted(carId)))), { most, least } = e.rules;
    if (most && mine > rank(most)) return no(`Class ${most} or lower: take some parts off`);
    if (least && mine < rank(least)) return no(`Class ${least} or higher`);
    return yes();
  }

  const partPrice = (id, key, tier) => tier ? round50(K.CAR_PRICES[id] * K.PART_LIST[key].cost[tier - 1] + K.PART_FLAT) : 0;
  const ownsTier = (id, key, tier) => tier === 0 || (owns(id) && has(S.cars[id].parts[key].owned, String(tier)));
  // Why a part can't be worked on at all, or null.
  const partProblem = (id, key, tier) => !S.started ? notStarted : !owns(id) ? 'You don\'t own that car' : !has(K.PART_LIST, key) || ![0, 1, 2, 3].includes(tier) ? 'No such part' : null;
  function canBuyPart(key, tier, id) {
    const problem = partProblem(id, key, tier);
    if (problem) return no(problem);
    if (ownsTier(id, key, tier)) return yes();
    if (level() < K.TIER_LEVELS[tier]) return no(`Needs level ${K.TIER_LEVELS[tier]}`);
    const price = partPrice(id, key, tier);
    return S.money < price ? no(short(price)) : yes();
  }
  function fitPart(key, tier, id = S.car) {
    const problem = partProblem(id, key, tier);
    if (problem) return no(problem);
    if (!ownsTier(id, key, tier)) return no('You don\'t have that part');
    S.cars[id].parts[key].fitted = tier;
    save();
    return yes();
  }

  // ---- the setup: which driving feel the car has
  const kinds = id => owns(id) ? kindsOf(S.cars[id].setup) : kindsOf(stockSetup()), built = (id, parts = fitted(id), k = kinds(id)) => withSetup(tuned(id, parts), k);
  const piecePrice = (id, kind) => round50(K.CAR_PRICES[id] * SETS[kind].cost + PIECE_FLAT), ownsPiece = (id, key, kind) => kind === 'stock' || has(S.cars[id].setup[key].owned, kind);
  // Buys what is missing out of these pieces and fits them all, or does nothing.
  function takePieces(id, keys, kind) {
    if (!S.started) return no(notStarted);
    if (!owns(id)) return no('You don\'t own that car');
    if (!keys.every(k => has(PIECES, k)) || (kind !== 'stock' && !has(SETS, kind))) return no('No such part');
    const missing = keys.filter(k => !ownsPiece(id, k, kind)), price = missing.length ? piecePrice(id, kind) : 0, total = price * missing.length;
    if (missing.length && level() < SETS[kind].level) return no(`Needs level ${SETS[kind].level}`);
    if (S.money < total) return no(short(total));
    pay(-total, `${SETS[kind]?.name} setup`);
    for (const k of missing) S.cars[id].setup[k].owned[kind] = price;
    for (const k of keys) S.cars[id].setup[k].fitted = kind;
    save();
    return yes();
  }
  // Everything the setup screens show.
  function setup(id = S.car) {
    const now = kinds(id), all = Object.keys(PIECES), mine = setupResult(now);
    const offer = (keys, kind) => {
      const missing = keys.filter(k => !(owns(id) && ownsPiece(id, k, kind))).length, price = missing ? missing * piecePrice(id, kind) : 0, need = SETS[kind]?.level || 1;
      const why = missing && level() < need ? `Needs level ${need}` : S.money < price ? short(price) : '';
      return { kind, name: SETS[kind]?.name || 'Stock', about: SETS[kind]?.about || 'As it left the factory. A little less grip.', price, level: need, missing, ok: !why, why, fitted: keys.every(k => now[k] === kind), spec: built(id, undefined, { ...now, ...Object.fromEntries(keys.map(k => [k, kind])) }) };
    };
    const name = mine.set ? SETS[mine.set].name : mine.count ? 'Mixed' : 'Stock';
    const lacks = mine.best && !mine.set ? all.filter(k => now[k] !== mine.best).map(k => PIECES[k].toLowerCase()).join(' and ') : '';
    return {
      ...mine, name,
      text: mine.set ? `Full ${name} set` : mine.count ? `${SETS[mine.best].name} set ${mine.count} of 3. Still needs ${lacks}` : 'Stock setup: a little less grip',
      sets: Object.keys(SETS).map(kind => ({ ...offer(all, kind), count: all.filter(k => now[k] === kind).length })),
      pieces: all.map(key => ({ key, name: PIECES[key], kind: now[key], options: ['stock', ...Object.keys(SETS)].map(kind => offer([key], kind)) })),
    };
  }

  function canBuyCar(id) {
    if (!S.started) return no(notStarted);
    if (!has(CARS, id)) return no('Not for sale');
    if (owns(id)) return no('You own it');
    if (level() < K.CAR_LEVELS[id]) return no(`Needs level ${K.CAR_LEVELS[id]}`);
    return S.money < K.CAR_PRICES[id] ? no(short(K.CAR_PRICES[id])) : yes();
  }
  // Share of what was really paid, so the free starter is worth only the parts put into it.
  const sellPrice = id => !owns(id) ? 0 : Math.floor(K.SELL_SHARE * KEYS.reduce((sum, k) => sum + Object.values(S.cars[id].parts[k].owned).reduce((a, b) => a + b, 0), S.cars[id].paid + Object.values(S.cars[id].setup).reduce((sum, p) => sum + Object.values(p.owned).reduce((a, b) => a + b, 0), 0)));

  const ownsLook = (slot, value, id = S.car) => {
    const v = lookValue(slot, value);
    if (v === null || !owns(id)) return false;
    return v === DEFAULT_LOOK[slot] || (slot === 'plate' ? S.cars[id].looks.plate === v : !!S.cars[id].lookOwned[slot]?.includes(v));
  };
  const lookPrice = (slot, value, id = S.car) => {
    const v = lookValue(slot, value);
    if (v === null || !owns(id)) return null;
    return ownsLook(slot, v, id) ? 0 : slot === 'plate' ? PLATE_PRICE : lookOption(slot, v).flat;
  };

  // How a result counts. rank: 0 is the best pay. best: what to remember. null = nothing to pay.
  function judge(e, old, { place, score, escaped }) {
    if (e.kind === 'race') {
      if (!Number.isInteger(place) || place < 1 || place > e.rivals.length + 1) return null;
      const better = old.best === null || place < old.best;
      return { rank: place - 1, shares: K.PLACE_SHARE, better, improved: better, best: better ? place : old.best, done: place === 1, label: `Finished ${['1st', '2nd', '3rd'][place - 1] || place + 'th'}` };
    }
    if (e.kind === 'drift') {
      if (!(score > 0) || !Number.isFinite(score)) return null;
      const medals = ['gold', 'silver', 'bronze'], rankOf = n => { const i = medals.findIndex(m => n >= e.target[m]); return i < 0 ? 3 : i; }, rank = rankOf(score);
      // full pay only for a better medal, not for one point more
      return { rank, shares: K.MEDAL_SHARE, better: old.best === null || score > old.best, improved: old.best === null || rank < rankOf(old.best), best: Math.max(old.best || 0, Math.floor(score)), done: rank === 0, label: rank < 3 ? `${medals[rank][0].toUpperCase()}${medals[rank].slice(1)} medal` : 'Finished' };
    }
    const stars = Number(escaped) || 0;
    if (stars < e.target) return null;
    return { rank: 0, shares: [1], better: old.best === null || stars > old.best, improved: !old.done, best: Math.max(old.best || 0, stars), done: true, label: `Escaped ${e.target} star${e.target > 1 ? 's' : ''}` };
  }

  const C = {
    get state() { return S; }, get started() { return S.started; }, get money() { return S.money; }, get rep() { return S.rep; }, get level() { return level(); },
    get progress() {
      const n = level(), from = K.LEVEL_REP[n - 1], to = K.LEVEL_REP[n] ?? from;
      return { from, to, share: to > from ? clamp((S.rep - from) / (to - from), 0, 1) : 1 };
    },
    get car() { return S.car; }, get cars() { return [...S.order]; }, bounty, owns, canEnter, fitPart, sellPrice, ownsLook, lookPrice,
    begin(starter) {
      if (S.started) return no('Your career has already started');
      if (!STARTERS.includes(starter)) return no('Not a starter car');
      S.started = true; S.car = starter; S.order = [starter]; S.cars = { [starter]: newCar(0) };
      save();
      return yes();
    },
    // ---- cars
    stock: () => Object.keys(K.CAR_PRICES).sort((a, b) => K.CAR_PRICES[a] - K.CAR_PRICES[b]).map(id => {
      const can = canBuyCar(id);
      return { id, price: K.CAR_PRICES[id], level: K.CAR_LEVELS[id], owned: owns(id), ok: can.ok, why: can.why || '' };
    }),
    buyCar(id) {
      const can = canBuyCar(id);
      if (!can.ok) return can;
      pay(-K.CAR_PRICES[id], CARS[id].name);
      S.cars[id] = newCar(K.CAR_PRICES[id]); S.order.push(id); S.car = id;
      tell('unlock', { kind: 'car', id, name: CARS[id].name });
      save();
      return can;
    },
    sellCar(id) {
      if (!S.started) return no(notStarted);
      if (!owns(id)) return no('You don\'t own it');
      if (S.order.length < 2) return no('You can\'t sell your only car');
      const price = sellPrice(id);
      delete S.cars[id];
      S.order = S.order.filter(x => x !== id);
      if (S.car === id) S.car = S.order.at(-1);
      pay(price, `Sold ${CARS[id].name}`);
      save();
      return yes();
    },
    choose(id) {
      if (!S.started) return no(notStarted);
      if (!owns(id)) return no('You don\'t own it');
      S.car = id;
      save();
      return yes();
    },
    spec: (id = S.car) => has(CARS, id) ? built(id) : null,
    stats, setup, feel: (id = S.car) => setupResult(kinds(id)).feel,
    buyPiece: (key, kind, id = S.car) => takePieces(id, [key], kind), buySet: (kind, id = S.car) => takePieces(id, Object.keys(PIECES), kind),
    // ---- parts: buying fits. Owned tiers can be swapped for free.
    parts(id = S.car) {
      if (!has(CARS, id)) return [];
      const mine = fitted(id);
      return KEYS.map(key => {
        const owned = [0, 1, 2, 3].filter(t => ownsTier(id, key, t));
        const tiers = [0, 1, 2, 3].map(tier => {
          const can = canBuyPart(key, tier, id);
          return { tier, name: K.TIER_NAMES[tier], price: ownsTier(id, key, tier) ? 0 : partPrice(id, key, tier), level: K.TIER_LEVELS[tier], ok: can.ok, why: can.why || '', spec: built(id, { ...mine, [key]: tier }) };
        });
        return { key, name: K.PART_LIST[key].name, about: K.PART_LIST[key].about, tier: mine[key] || 0, owned, tiers };
      });
    },
    buyPart(key, tier, id = S.car) {
      const can = canBuyPart(key, tier, id);
      if (!can.ok) return can;
      if (!ownsTier(id, key, tier)) {
        const price = partPrice(id, key, tier);
        pay(-price, K.PART_LIST[key].name);
        S.cars[id].parts[key].owned[tier] = price;
      }
      return fitPart(key, tier, id);
    },
    // ---- looks
    // blower: the Charger's supercharger comes through the hood with the last engine, and not before. Never saved, always worked out.
    look: (id = S.car) => ({ ...DEFAULT_LOOK, ...(owns(id) ? S.cars[id].looks : {}), ...(id === 'charger' && { blower: fitted(id).engine === 3 }) }),
    buyLook(slot, value, id = S.car) {
      if (!S.started) return no(notStarted);
      if (!owns(id)) return no('You don\'t own that car');
      const v = lookValue(slot, value);
      if (v === null) return no(slot === 'plate' ? `Up to ${PLATE_MAX} letters, numbers and spaces` : 'Not for sale');
      const price = lookPrice(slot, v, id), car = S.cars[id];
      if (price) {
        const need = slot === 'plate' ? 1 : lookOption(slot, v).level;
        if (level() < need) return no(`Needs level ${need}`);
        if (S.money < price) return no(short(price));
        pay(-price, slot === 'plate' ? 'Plate' : LOOKS_FOR_SALE[slot].name);
        if (slot !== 'plate') (car.lookOwned[slot] ||= []).push(v);
      }
      car.looks[slot] = v;
      save();
      return yes();
    },
    // ---- events
    routeStatus(id) {
      const ready = K.EVENTS.filter(e => e.route === id && e.level <= level());
      if (!ready.length) return 'locked';
      const cleared = ready.filter(e => S.events[e.id]?.done);
      if (cleared.length === ready.length) return 'done';
      if (cleared.some(won => ready.some(e => e.level > won.level && !S.events[e.id]?.done))) return 'next';
      return ready.some(e => S.events[e.id]?.best != null && !S.events[e.id]?.done) ? 'retry' : undefined;
    },
    events: () => K.EVENTS.map(e => {
      const can = canEnter(e.id), r = S.events[e.id];
      return { ...e, open: can.ok, why: can.why || '', best: r?.best ?? null, done: r?.done ?? false };
    }),
    // After a race, drift trial or pursuit job. Returns what was paid, line by line.
    finish(eventId, result = {}) {
      const e = find(eventId);
      if (!S.started) return no(notStarted);
      if (!e) return no('No such event');
      if (level() < e.level) return no(`Needs level ${e.level}`);
      const old = S.events[eventId] || { best: null, done: false }, r = judge(e, old, result), lines = [];
      if (!r) return { ok: true, lines, total: 0, rep: 0, levelUp: null, better: false };
      const share = r.improved ? 1 : K.REPEAT_SHARE, at = Math.min(r.rank, r.shares.length - 1);
      const line = (label, amount, rep) => { lines.push({ label, amount, rep }); pay(amount, label); };
      line(r.label, round50(e.pay.cash[at] * share), Math.max(1, Math.round(e.pay.rep[at] * share)));
      if (result.clean && e.kind !== 'pursuit') line('Clean driving', round50(lines[0].amount * K.CLEAN_SHARE), 0);
      S.events[eventId] = { best: r.best, done: old.done || r.done };
      const rep = lines.reduce((sum, l) => sum + l.rep, 0), levelUp = gain(rep);
      save();
      return { ok: true, lines, total: lines.reduce((sum, l) => sum + l.amount, 0), rep, levelUp, better: r.better };
    },
    // ---- speed traps: { id: best mph }. Each new star pays once.
    traps: () => TRAPS.map(t => ({ ...t, best: S.traps[t.id] || 0, stars: starsAt(t, S.traps[t.id] || 0) })),
    passTrap(id, mph) {
      const t = TRAPS.find(x => x.id === id);
      if (!S.started) return no(notStarted);
      if (!t || !Number.isFinite(mph)) return no('No such speed trap');
      const best = S.traps[id] || 0, had = starsAt(t, best), stars = starsAt(t, mph), fresh = TRAP_PAY.slice(had, Math.max(had, stars));
      if (mph <= best) return { ok: true, stars, best, better: false, amount: 0, rep: 0, levelUp: null };
      S.traps[id] = Math.round(mph * 10) / 10;
      const amount = fresh.reduce((sum, p) => sum + p[0], 0), rep = fresh.reduce((sum, p) => sum + p[1], 0);
      pay(amount, 'Speed trap');
      const levelUp = rep ? gain(rep) : null;
      save();
      return { ok: true, stars, best: S.traps[id], better: true, amount, rep, levelUp };
    },
    // ---- moving the career to another browser: a line of text that holds all of it
    backup: () => (real || S).started ? 'DUSK1.' + btoa(JSON.stringify(real || S)) : '',
    restore(text) {
      if (real) return no('Load the page again first');
      let next = null;
      try { const [, code] = String(text).replace(/\s+/g, '').match(/^DUSK1\.([A-Za-z0-9+/=]+)$/); next = read(JSON.parse(atob(code))); } catch {}
      if (!next?.started) return no('That is not a save code');
      S = next; locked = false; bounty.clear(); save();
      return yes();
    },
    reset() { S = fresh(); if (real) S.rep = K.LEVEL_REP.at(-1); else locked = false; bounty.clear(); save(); },
    // ---- the cheat Gus asked for: all the money, every level, car and part, on a copy of the career. Nothing done on the copy is ever saved.
    get unlocked() { return !!real; },
    unlockAll() {
      if (real) return;
      real = S; S = read(JSON.parse(JSON.stringify(S)));
      S.money = 999999999; S.rep = Math.max(S.rep, K.LEVEL_REP.at(-1));
      for (const id in CARS) {
        const mine = owns(id), c = S.cars[id] ??= newCar(0);
        if (!mine) { S.order.push(id); c.setup = streetSetup(); }
        for (const key of KEYS) for (const t of [1, 2, 3]) c.parts[key].owned[t] ??= 0;
        for (const key in PIECES) for (const kind in SETS) c.setup[key].owned[kind] ??= 0;
        for (const slot in LOOKS_FOR_SALE) c.lookOwned[slot] = LOOKS_FOR_SALE[slot].options.map(o => o.id);
      }
      S.started = true; S.car ??= S.order[0];
      bounty.clear();
    },
  };
  return C;
}
