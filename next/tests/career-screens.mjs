// The career's menus, pressed at random thousands of times without a browser: no dead ends, no errors, no money out of nothing.
import assert from 'node:assert/strict';
const node = () => ({ classList: { add() {} }, style: {}, textContent: '', append(...n) { (this.kids ??= []).push(...n); } });
globalThis.document = { createElement: () => node() };
const { createCareerScreens } = await import('../ui/career.js');
const { createStreetCareer } = await import('../career/street.js');
const { createEvents } = await import('../core/events.js');

let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, pickOne = a => a[Math.floor(rnd() * a.length)];
function session(playing) {
  let screen = null, chased = false; const events = createEvents(), street = createStreetCareer({ events, store: { get: () => null, set() {} } }), seen = new Map(), entered = [];
  const show = (title, list, o = {}) => { assert(title && list.length, 'an empty screen'); if (title === 'Pick your first car') assert.equal(list[o.start]?.label, o.car.toUpperCase(), 'the car on show is the row you are on'); assert(!/undefined|NaN|null|\[object/.test([title, o.note, ...list.flatMap(r => [r.label, r.tag])].filter(x => x !== undefined && x !== '').join(' ')), 'bad text on ' + title + ': ' + JSON.stringify(list.map(r => [r.label, r.tag]))); screen = { title, list, ...o }; seen.set(title, (seen.get(title) || 0) + 1); };
  const root = () => show('Root', [{ label: 'In', go: () => screens.home() }]), app = { street, get game() { return playing ? { police: { heat: { level: chased ? 2 : 0 } } } : null; }, sound: { click() {} }, showcase() {}, menu: { side(e) { assert(e, 'no card'); } }, here: () => ({}), pause: () => show('Paused', [...screens.pauseRows(), { label: 'Resume', go: root }]),
    toStreet: root, resume: root, driveTo: root, enter(e) { entered.push(e.id); const r = e.kind === 'race' ? { place: 1 + Math.floor(rnd() * (e.rivals.length + 1)), clean: rnd() < .4 } : e.kind === 'drift' ? { score: rnd() * e.target.gold * 1.4 } : { escaped: Math.ceil(rnd() * 5) }; const pay = street.finish(e.id, r); assert(pay.ok); screens.results({ event: e, pay, table: r.place && [{ me: true, name: 'You', id: street.car, time: 61.2 }, { name: 'Rosa', id: 'kaze' }], place: r.place, drift: r.score && { total: Math.round(r.score) }, escaped: r.escaped }); } };
  const screens = createCareerScreens(app, { show, title: root, carName: id => id.toUpperCase(), feel: () => ({ label: 'Driving feel', value: 'street', options: [['street', 'Street']], set() {} }), without: () => ['gt'] });
  root(); return { street, seen, entered, screens, get screen() { return screen; }, press(limit = () => true) { chased = playing && rnd() < .1; const rows = screen.list.filter(limit), r = rnd() < .08 && screen.onBack ? { go: screen.onBack } : pickOne(rows.length ? rows : screen.list); r.see?.(); if (rnd() < .3) screen.list.forEach(x => x.see?.()); if (r.go) r.go(); else if (r.text) { r.set(pickOne(['gus', 'H-TOWN!!', '', '  a b  '])); r.enter?.(); } else r.set(pickOne(r.options)[0]); } };
}
for (const playing of [false, true]) {
  const g = session(playing); let top = 0;
  for (let i = 0; i < 60000; i++) { const before = g.street.money, where = g.screen.title; try { g.press(r => i % 900 > 880 || r.label !== 'Clear the career'); } catch (e) { e.message += `\n  after pressing on "${where}" (${i})`; throw e; } assert(g.street.money >= 0 && Number.isInteger(g.street.money), 'cash ' + g.street.money); assert(g.street.money <= before + 60000 || /^Sell the/.test(where)); /* a sale pays what the car is worth: street-career.mjs checks that */ top = Math.max(top, g.street.level); if (playing && g.screen.title === 'Root' && rnd() < .3) { const b = rnd() < .5 ? g.street.bounty.busted() : null; if (b && g.street.started) g.screens.busted(b); else pickOne([() => g.screens.enter(pickOne(['garage', 'dealer', 'parts'])), () => g.screens.events(pickOne(['congress', 'canal', 'switch']), g.screens.home)])(); if (!g.street.started) g.screens.home(); } }
  console.log(playing ? 'on the street' : 'from the title', `${g.seen.size} different screens, ${g.entered.length} events entered, reached level ${top}, owns ${g.street.cars.length} cars`);
  for (const t of ['Pick your first car', 'Career', 'Events', 'Dusk Motors', 'Dusk Performance', 'Garage', 'Plate', 'Fitted parts', 'Sell a car', 'Paint', 'Underglow', 'Nitrous', 'Wheels', 'Paint and panels', 'Lights and glass', 'Wheels and smoke', 'Wheels and stance', 'Body kit', 'Hood color', 'Ride height', 'Exhaust tips', 'Tire smoke', 'Start over?']) assert(playing && ['Start over?', 'Career'].includes(t) || g.seen.has(t), 'never saw ' + t); assert(g.entered.length > 60);
}
console.log('career screens passed');
