// Playing with a friend: one room for two, race invites, a shared countdown and who won. It knows nothing about drawing or physics.
// createTogether({ connect, now, me, on }): connect as in link.js; me() -> { name, car }; on(what, data) tells the game what happened.
import { gridSlot } from '../race/ai.js';
import { createClock, packState, readState } from './wire.js';

export const VERSION = 7, WAIT = 30000, LEAD = 4000; // an invite lasts this long; the lights go out this long after both are ready (ms)
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', tidyName = s => String(s ?? '').replace(/[^\p{L}\p{N} '._-]/gu, '').trim().slice(0, 14);
export const tidy = tidyName;
export const cleanCode = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
export const newCode = (random = n => crypto.getRandomValues(new Uint8Array(n))) => [...random(5)].map(b => LETTERS[b % LETTERS.length]).join('');

export function createTogether({ connect, now = () => performance.now(), me, on = () => {}, cars = [], routes = [] }) {
  let link = null, code = '', turn = 0, note = '', friend = null, asked = null, asking = null, duel = null, nextPing = 0, pings = 0, lastSent = -99, number = 0; const clock = createClock(now, b => link?.fast(b));
  const say = m => link?.say(m), tell = (what, data) => on(what, data), hello = re => say({ k: 'hello', v: VERSION, re: !!re, ...me() }), id = () => Math.random().toString(36).slice(2, 10);
  const begin = (d, first) => { asked = asking = null; duel = { id: d.id, route: d.route, first, ready: false, theirs: false, at: null, time: null, their: null, gone: false }; tell('race', duel); }; // first: the one who asked. They stand on the second place of the grid and call the start
  const lights = () => { if (!duel || duel.at !== null || !duel.ready || !(duel.theirs || duel.gone)) return; if (duel.first || duel.gone) { duel.at = now() + LEAD; if (!duel.gone) say({ k: 'go', id: duel.id, at: duel.at }); } };
  const lost = () => { if (duel && duel.their === null) { duel.gone = true; lights(); } };
  const hear = {
    hello(m) { if (m.v !== VERSION) { note = 'One of you has an older game open. Reload both pages.'; return tell('change'); } const fresh = !friend; friend = { ...friend, name: tidy(m.name) || 'Friend', car: cars.includes(m.car) ? m.car : cars[0] }; note = ''; if (!m.re) hello(true); tell(fresh ? 'here' : 'friend', friend); },
    full() { note = 'That room already has two players.'; tell('change'); },
    invite(m) { if (!friend || !routes.includes(m.route) || typeof m.id !== 'string') return; if (asked && asked.route === m.route && now() < asked.until) { if (m.id < asked.id) return; say({ k: 'accept', id: m.id }); return begin(m, false); } asking = { id: m.id, route: m.route, until: now() + WAIT }; tell('asking', asking); }, // both asked for the same race at once: the higher number stands
    accept(m) { if (asked?.id === m.id) begin(asked, true); }, no(m) { if (asked?.id === m.id) { asked = null; tell('declined'); } }, cancel(m) { if (asking?.id === m.id) { asking = null; tell('change'); } },
    ready(m) { if (duel?.id === m.id) { duel.theirs = true; lights(); } }, go(m) { if (duel?.id === m.id && !duel.first && Number.isFinite(m.at)) duel.at = Math.min(now() + LEAD * 2, Math.max(now() + 500, clock.toMine(m.at))); },
    finish(m) { if (duel?.id === m.id && Number.isFinite(m.time) && m.time > 0) { duel.their = m.time; tell('finish', duel); } }, quit(m) { if (duel?.id === m.id) { lost(); tell('quit', duel); } },
    bump(m) { const v = [m.x, m.z, m.a]; if (v.every(Number.isFinite) && Math.hypot(m.x, m.z) < 25 && Math.abs(m.a) < 8) tell('bump', m); },
  };
  // Each room keeps its own attempts. Keep the duel itself so a late finish time can settle a close race.
  const attempts = new Map();
  const self = {
    streetStatus(route) {
      const d = attempts.get(route);
      if (!d) return;
      return d.time !== null && (d.their === null || d.time < d.their) ? 'done' : 'retry';
    },
    get open() { return !!link || !!code; }, get here() { return !!friend; }, get friend() { return friend; }, get code() { return code; }, get note() { return note; }, get asking() { return asking && now() < asking.until ? asking : asking = null; }, get asked() { return asked && now() < asked.until ? asked : asked = null; }, get duel() { return duel; }, get trip() { return clock.trip; }, get lanes() { return link?.lanes ?? 0; }, get now() { return now(); },
    async join(c) {
      self.leave(); const mine = ++turn; code = cleanCode(c); if (code.length < 4) { code = ''; note = 'That code is too short.'; tell('change'); return; } note = ''; tell('change');
      const guard = f => (...a) => { if (mine === turn) f(...a); };
      try { const l = await connect(code, { up: guard(() => { pings = 0; nextPing = 0; clock.clear(); hello(false); }), down: guard(() => { const was = friend; friend = asked = asking = null; clock.clear(); lost(); tell('left', was); }), message: guard(m => { if (Object.hasOwn(hear, m.k)) hear[m.k](m); }), packet: guard(b => { if (clock.take(b)) return; const s = readState(b); if (s && friend && clock.known) tell('state', { s, at: clock.toMine(s.t) }); }), trouble: guard(t => { note = t; tell('change'); }) }); if (mine === turn) link = l; else l.close(); }
      catch (e) { console.warn('no connection', e); if (mine === turn) { code = ''; note = 'Could not start the connection. Check the internet and try again.'; tell('change'); } }
    },
    leave() { attempts.clear(); turn++; const l = link, was = friend; if (duel) say({ k: 'quit', id: duel.id }); link = null; code = ''; note = ''; friend = asked = asking = duel = null; clock.clear(); l?.close(); if (was) tell('left', was); tell('change'); },
    hello() { if (friend) hello(true); }, // the name or the car changed
    invite(route) { if (!friend || !routes.includes(route)) return false; const a = self.asking; if (a?.route === route) { self.accept(); return true; } asked = { id: id(), route, until: now() + WAIT }; say({ k: 'invite', ...asked }); tell('asked', asked); return true; },
    accept() { const a = self.asking; if (!a) return; say({ k: 'accept', id: a.id }); begin(a, false); }, decline() { if (asking) say({ k: 'no', id: asking.id }); asking = null; tell('change'); }, cancel() { if (asked) say({ k: 'cancel', id: asked.id }); asked = null; tell('change'); },
    ready() { // loaded and on the grid
      if (!duel || duel.ready) return;
      if (self.streetStatus(duel.route) !== 'done') attempts.set(duel.route, duel);
      duel.ready = true; say({ k: 'ready', id: duel.id }); if (!friend) duel.gone = true; lights();
    },
    finish() { if (duel && duel.time === null && duel.at !== null) { duel.time = Math.max(.01, (now() - duel.at) / 1000); say({ k: 'finish', id: duel.id, time: duel.time }); } return duel?.time; }, // both are timed from the same green light, however fast each computer is
    quit() { if (duel) { if (duel.time === null) say({ k: 'quit', id: duel.id }); duel = null; } },
    bump(m) { say({ k: 'bump', ...m }); },
    // Call every frame while driving: tells the friend where our car is, at most 60 times a second.
    // when: the moment the car was exactly there. The physics runs in steps, so that is a little before now; a stamp that is off by a few ms makes the car shake on the other screen.
    beat(car, info, when = now()) { const t = now(); if (!friend || t - lastSent < 12) return; lastSent = t; link?.fast(packState(when, car, { ...info, number: number++ })); }, tick() { const t = now(); if (link && t > nextPing) { nextPing = t + (++pings < 12 ? 250 : 2000); clock.ping(); } },
  };
  return self;
}

// A race of two, with the same face as race/ai.js: grid, step, standings, rivals. Nobody here is a computer, and the cars pass through each other.
export function createDuel(place, route, together, me, theirCar) {
  const d = together.duel, them = { car: theirCar, get name() { return together.friend?.name || them.last; }, last: together.friend?.name || 'Friend', get id() { return theirCar.spec.id; }, get finish() { return d.their ?? undefined; }, progress: -99 };
  return { rivals: [them], grid: k => gridSlot(place, !!route.laps, k, 2), step: () => 0,
    standings: () => [{ name: 'You', me: true, id: me.car.spec.id, time: d.time ?? undefined, order: d.time !== null ? 1e9 - d.time : me.run.progress }, { name: them.name + (d.gone && d.their === null ? ' (left)' : ''), id: them.id, time: them.finish, order: d.their !== null ? 1e9 - d.their : d.gone ? -1e9 : them.progress }].sort((a, b) => b.order - a.order).map(({ order, ...r }, i) => ({ place: i + 1, ...r })) };
}
