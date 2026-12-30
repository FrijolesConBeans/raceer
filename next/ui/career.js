import { tour } from './tutorial.js';
// The Houston career's screens: start, home, events, dealership, parts shop, garage, results and the police. Every rule and price comes from
// career/street.js; this file only shows them. `show`, `app` and `money` are the same ones the other screens use (ui/screens.js).
import { STREET_RACES, DRIFTS } from '../../data/houston-races.js';
import { STARTERS } from '../career/street.js';
import { LOOKS_FOR_SALE, PLATE_MAX, lookOption } from '../cars/custom-options.js';
import { CHARGER_ENGINE } from '../career/setup.js';
import { compare, measure, STORY } from '../career/measure.js';
import { clock } from './hud.js';
import { money, sheet } from './sheet.js';

const SWAP = { engine: 'Engine swap', drive: 'Drivetrain' }, TIER = ['Stock', 'Street', 'Sport', 'Race'], place = n => ['1st', '2nd', '3rd'][n - 1] || n + 'th';
// The looks, by screen: the garage does colors and lights, the parts shop bolts things on.
const COLORS = { 'Paint and panels': ['paint', 'finish', 'hood', 'roof', 'fenders', 'kit'], 'Lights and glass': ['headlights', 'taillights', 'glow', 'tint'], 'Wheels and smoke': ['rimColor', 'caliper', 'smoke'] };
// What changes how the car drives is apart from what is only for looks.
const BOLTED = { 'Ride height and aero': ['ride', 'spoiler', 'splitter', 'diffuser', 'canards'], 'Wheels and stance': ['rims', 'tires', 'stance'], 'Body kit': ['skirts', 'flares', 'scoop', 'exhaust'] }, LOOKS_ONLY = { 'Wheels and stance': 'Looks only', 'Body kit': 'Looks only' }, KIT = ['spoiler', 'splitter', 'skirts', 'diffuser', 'flares', 'canards'];
const KIND = { stock: 0, street: 1, rally: 2, drift: 2, grip: 3 }; // which model of a setup piece the shop shows
const WARN = { note: 'This clears your cash, level, cars, parts and wins in the Houston career. Free drive, street race results, drift scores and the Rally career stay.' };

// The body pieces that do something, in words: [what you notice, what it costs].
const EFFECT = {
  ride: { low: ['Sits lower: leans less and turns in flatter', 'A little less spring travel'], lower: ['Low: leans less and turns in flatter', 'Less spring travel, so it can bottom out on ramps'], slam: ['As low as it goes: the flattest in corners', 'Little spring travel. It bottoms out on curbs and ramps, and the rear spins more off the line'], lift: ['Rides over curbs and off the road', 'Leans more in corners'] },
  spoiler: { lip: ['A touch of downforce on the rear at highway speed'], duck: ['A little downforce on the rear at highway speed'], street: ['Steadier rear at highway speed', 'Some drag'], gt: ['Presses the rear down hard at highway speed', 'Real drag: lower top speed. The nose feels lighter without a splitter'] },
  splitter: { street: ['A little more bite at the front at highway speed'], race: ['Much more bite at the front at highway speed', 'Loosens the rear unless there is a wing'] },
  canards: { street: ['A touch more front bite at speed', 'A little drag'], race: ['More front bite at speed', 'Drag'] },
  diffuser: { street: ['A touch of rear downforce, with no drag'], race: ['Rear downforce, with no drag'] },
};

export function createCareerScreens(app, { show: draw, title, carName, without: missing = () => [] }) {
  // redo: draws the screen you are on again, for when the money changes under it
  let redo = null, again = null; const show = (...a) => { again = redo; redo = null; draw(...a); };
  const without = (id, slot) => [...missing(id, slot), ...(slot === 'scoop' && C.look(id).blower ? ['street', 'cowl', 'ram'] : [])]; // no room next to the supercharger
  const C = app.street, deny = () => app.sound.click('deny'), buySound = r => app.sound.click(r.ok ? 'go' : 'deny');
  const stats = id => C.stats(C.spec(id)), factory = id => C.stats(C.factory(id)), // as fitted, and as it leaves the dealer
    routeName = id => (STREET_RACES[id] || DRIFTS[id])?.name;
  const feelName = () => { const s = C.setup(); return s.name; };
  const ready = app.phone ? 'Tap again to fit it' : 'Ready to fit'; // one tap looks, the next one buys (ui/menu.js)
  // The car driven before and after, on the measurements that fit the part. A phone has room for these or for the bars, not both.
  const proof = (story, after, id = C.car) => ({ facts: compare(C.spec(id), after, STORY[story] || [], app.measure || measure), bars: !app.phone || !(STORY[story] || []).length }), brief = lines => app.phone ? lines.filter(Boolean).slice(-1) : lines.filter(Boolean);
  let message = ''; const say = text => { const t = message; message = ''; return [t, text].filter(Boolean).join('\n'); }; // said once, on the next screen

  // Leaving a building: home on the title side, or back to the street in the car you now have.
  const outside = () => app.game ? app.resume() : home();
  const inRoom = (room, o) => ({ kind: 'shop', deck: true, room, car: o.car, style: o.style, ...o });

  // ---- starting out
  function home() {
    redo = () => home();
    if (!C.started) return starter();
    if (app.S && !app.S.houstonTour) return tour(app, show, home);
    const done = C.events().filter(e => e.done).length;
    show('Career', [
      { label: 'Drive', tag: 'Houston', go: () => app.toStreet() }, { label: 'Events', tag: `${done}/${C.events().length} won`, go: () => events() },
      { label: 'Garage', tag: carName(C.car), go: () => garage() }, { label: 'Dealership', go: () => dealer() }, { label: 'Parts shop', go: () => parts() },
      { icon: 'Settings', label: 'Driving setup', tag: feelName(), go: () => setup(home) }, { label: 'Back up or move', tag: 'Laptop, phone', go: () => backup() }, { label: 'Start over', go: startOver }, { label: 'Back', go: title },
    ], inRoom('garage', { note: say(''), onBack: title, car: C.car, style: C.look(), side: sheet(C) }));
  }
  function starter(at = 0) {
    const list = STARTERS, card = id => sheet(C, { title: carName(id), cls: factory(id).cls, stats: factory(id) });
    const again = id => () => starter(list.indexOf(id)), pick = id => show(`Start with the ${carName(id)}?`, [{ label: 'Take it', go: () => { const r = C.begin(id); buySound(r); message = r.ok ? '' : r.why; home(); } }, { label: 'Look again', go: again(id) }], inRoom('dealer', { onBack: again(id), car: id, side: card(id), start: 0 }));
    show('Pick your first car', [...list.map(id => ({ vehicle: id, label: carName(id), go: () => pick(id), see: () => { app.showcase(id, { middle: true, room: 'dealer' }); app.menu.side(card(id)); } })), { label: 'I have a save code', go: () => backup(() => starter()) }, { label: 'Back', go: title }],
      inRoom('dealer', { onBack: title, start: at, car: list[at], side: card(list[at]) }));
  }
  // The career is kept in this browser only. The code carries it to another one.
  let code = '';
  function backup(from = home) {
    const copy = async () => { try { await navigator.clipboard.writeText(C.backup()); message = 'Copied. Paste it here on the other device, or keep it somewhere safe.'; app.sound.click('go'); } catch { message = 'This browser would not copy it.'; deny(); } backup(from); };
    const load = () => { const r = C.restore(code); buySound(r); if (!r.ok) { message = r.why; return backup(from); } code = ''; message = `Loaded: level ${C.level}, ${money(C.money)}.`; home(); };
    show('Back up or move', [...(C.started ? [{ label: 'Copy save code', go: copy }] : []), { label: 'Save code', text: true, max: 60000, value: code, hint: 'Paste here', set: v => { code = v; }, enter: load }, { label: 'Load this code', tag: C.started ? 'Replaces this career' : '', go: load }, { label: 'Back', go: from }],
      { note: say('Your career is kept in this browser. Copy the code here and load it on your phone or another computer.'), onBack: from, start: 0 });
  }
  const startOver = () => show('Start over?', [{ label: 'Cancel', go: home }, { label: 'Clear the career', go: () => { C.reset(); home(); } }], { ...WARN, onBack: home, start: 0 });

  // ---- events
  const targets = e => `Gold ${e.target.gold.toLocaleString('en-US')}, silver ${e.target.silver.toLocaleString('en-US')}, bronze ${e.target.bronze.toLocaleString('en-US')} points`;
  const kindOf = e => e.kind === 'race' ? (e.laps > 1 ? `${e.laps} laps` : 'Sprint') : e.kind === 'drift' ? 'Drift' : 'Pursuit';
  const row = (e, back) => ({ label: e.name, status: e.done ? 'done' : undefined, dim: !e.open, tag: e.done ? '✓ Won' : e.open ? kindOf(e) : C.level < e.level ? `Level ${e.level}` : 'Class limit', go: () => event(e, back), see: () => app.menu.side(eventSheet(e)) });
  function eventSheet(e) {
    const rules = [e.rules?.least && `Class ${e.rules.least} or higher`, e.rules?.most && `Class ${e.rules.most} or lower`].filter(Boolean).join(', '), me = stats(C.car), lines = [];
    if (e.route) lines.push(`${routeName(e.route)}, ${kindOf(e).toLowerCase()}`);
    if (e.kind === 'race') lines.push(`Against ${[...new Set(e.rivals.map(r => carName(r.car)))].join(', ')}`);
    if (e.kind === 'drift') lines.push(`${targets(e)}`, `Tires, suspension and differential: ${feelName().toLowerCase()}. A drift differential and drift tires make slides easier to hold`);
    if (e.kind === 'pursuit') lines.push(`Reach ${e.target} stars of heat, then get away`);
    if (rules) lines.push(`${rules}. Your ${carName(C.car)} is class ${me.cls}`);
    if (e.best) lines.push(e.kind === 'race' ? `Your best: ${place(e.best)}` : e.kind === 'drift' ? `Your best: ${e.best.toLocaleString('en-US')} points` : 'Done before. It pays less now');
    return sheet(C, { title: e.name, cls: e.rules?.most || e.rules?.least || '', lines, price: money(e.pay.cash[0]), status: e.open ? `${e.pay.rep[0]} rep for ${e.kind === 'race' ? 'the win' : e.kind === 'drift' ? 'gold' : 'getting away'}` : e.why, good: e.open });
  }
  function events(only, back = home, at) { // only: the events at one starting line. at: the one you just looked at
    redo = () => events(only, back, at);
    if (!C.started) return home();
    const all = C.events().filter(e => !only || e.route === only), first = at ? all.findIndex(e => e.id === at) : Math.max(0, all.findIndex(e => !e.done && C.level >= e.level)); // the next one, even if this car can't enter it
    show(only ? routeName(only) : 'Events', [...all.map(e => row(e, () => events(only, back, e.id))), { label: only ? 'Keep driving' : 'Back', go: back }],
      inRoom('garage', { note: say(''), onBack: back, start: first, side: all[first] ? eventSheet(all[first]) : sheet(C), ...(app.game ? { car: null } : { car: C.car, style: C.look() }) }));
  }
  function event(e, back) {
    const r = C.canEnter(e.id), others = C.cars.filter(id => id !== C.car && C.canEnter(e.id, id).ok);
    const list = [r.ok ? { label: e.kind === 'pursuit' ? 'Start the job' : 'Race', tag: carName(C.car), go: () => app.enter(e) } : { label: r.why, dim: true, go: deny },
      ...(e.route && r.ok && !(app.game && app.game.route) ? [{ label: 'Drive there', tag: 'On the map', go: () => app.driveTo(e.route) }] : []), ...others.map(id => ({ label: `Take the ${carName(id)}`, go: () => { C.choose(id); event(e, back); } }))];
    show(e.name, [...list, { label: 'Back', go: back }], inRoom('garage', { onBack: back, start: 0, side: eventSheet(e), ...(app.game ? { car: null } : { car: C.car, style: C.look() }) }));
  }

  // ---- Dusk Motors
  function dealer(at) {
    redo = () => dealer(at);
    const stock = C.stock(), card = s => sheet(C, { title: carName(s.id), cls: factory(s.id).cls, stats: factory(s.id), against: stats(C.car), versus: s.id === C.car ? '' : `Compared with your ${carName(C.car)} as it stands`, price: s.owned ? '' : money(s.price), status: s.owned ? 'In your garage' : s.ok ? 'You can afford it' : s.why, good: s.owned || s.ok });
    const first = at ?? Math.max(0, stock.findIndex(s => !s.owned));
    show('Dusk Motors', [...stock.map((s, i) => ({ vehicle: s.id, label: carName(s.id), dim: !s.owned && !s.ok, tag: s.owned ? 'Owned' : C.level < s.level ? `Level ${s.level}` : money(s.price), see: () => { app.showcase(s.id, { middle: true, room: 'dealer' }); app.menu.side(card(s)); }, go: () => s.owned ? deny() : s.ok ? buy(s, i) : deny() })),
      { label: 'Sell a car', dim: C.cars.length < 2, go: () => C.cars.length < 2 ? deny() : sell() }, { label: app.game ? 'Back to the street' : 'Back', go: outside }],
    inRoom('dealer', { note: say(''), onBack: outside, start: first, car: stock[first]?.id, side: card(stock[first] || stock[0]) }));
  }
  const buy = (s, i) => show(`Buy the ${carName(s.id)}?`, [{ label: 'Buy it', tag: money(s.price), go: () => { const r = C.buyCar(s.id); buySound(r); message = r.ok ? `The ${carName(s.id)} is yours, and you are driving it.` : r.why; r.ok ? garage() : dealer(i); } }, { label: 'Not yet', go: () => dealer(i) }],
    inRoom('dealer', { note: `Leaves you ${money(C.money - s.price)}.`, onBack: () => dealer(i), start: 0, car: s.id, side: sheet(C, { title: carName(s.id), cls: factory(s.id).cls, stats: factory(s.id), against: stats(C.car) }) }));
  function sell() {
    const card = id => sheet(C, { title: carName(id), cls: stats(id).cls, stats: stats(id), price: money(C.sellPrice(id)), status: 'Parts included. Paint is not' });
    const sure = id => show(`Sell the ${carName(id)}?`, [{ label: 'Keep it', go: sell }, { label: 'Sell it', tag: money(C.sellPrice(id)), go: () => { const r = C.sellCar(id); buySound(r); message = r.ok ? `Sold the ${carName(id)}.` : r.why; dealer(); } }], inRoom('dealer', { onBack: sell, start: 0, car: id, style: C.look(id), side: card(id) }));
    show('Sell a car', [...C.cars.map(id => ({ vehicle: id, label: carName(id), tag: money(C.sellPrice(id)), go: () => sure(id), see: () => { app.showcase(id, { middle: true, room: 'dealer', style: C.look(id) }); app.menu.side(card(id)); } })), { label: 'Back', go: () => dealer() }], inRoom('dealer', { onBack: () => dealer(), car: C.cars[0], style: C.look(C.cars[0]), side: card(C.cars[0]), start: 0 }));
  }

  // ---- Dusk Performance: parts that change the driving, and pieces that bolt on
  function parts(at = 0) {
    redo = () => parts(at);
    const id = C.car, list = C.parts(id), now = stats(id), plain = () => sheet(C, { title: carName(id), cls: now.cls, stats: now });
    show('Dusk Performance', [{ icon: 'Settings', label: 'Driving setup', tag: feelName(), see: () => { app.showcase(id, { middle: true, room: 'parts', style: C.look(id) }); app.menu.side(setupCard()); }, go: () => setup(() => parts(0)) }, ...list.map((p, i) => ({ label: p.name, tag: p.tier ? TIER[p.tier] : 'Stock', see: () => { app.showcase(id, partView(id, p.key, p.tier)); app.menu.side(sheet(C, { title: p.name, cls: TIER[p.tier], stats: now, lines: [p.about, p.but].filter(Boolean) })); }, go: () => part(p.key, i + 1) })),
      ...['engine', 'drive'].map((what, i) => { const s = C.swaps(what, id); return { label: SWAP[what], icon: what === 'engine' ? 'Engine' : 'Gearbox', dim: !!s.none, tag: s.none ? 'Not on this car' : s.now.key === 'stock' ? 'Factory' : s.now.name, see: () => { app.showcase(id, { middle: true, room: 'parts', style: C.look(id), focus: { on: what === 'engine' ? 'engine' : 'diff', tier: s.now.key === 'stock' ? 0 : 3 } }); app.menu.side(sheet(C, { title: SWAP[what], stats: now, lines: [s.none || s.now.about] })); }, go: () => s.none ? deny() : swaps(what, list.length + 1 + i) }; }),
      ...groupRows(BOLTED, 'parts', list.length + 3, parts, plain), ...slots(['dash']).map(slot => slotRow(slot, 'parts', () => parts(list.length + 6), plain)),
      { label: app.game ? 'Back to the street' : 'Back', go: outside }],
    inRoom('parts', { note: say(''), onBack: outside, start: at, car: id, style: C.look(id), side: plain() }));
  }
  // What the room shows for a part: the car, and the part's own model where it goes. The Charger's last engine is on the car itself.
  const partView = (id, key, tier) => { const blown = id === 'charger' && key === 'engine'; return { middle: true, room: 'parts', style: blown ? { ...C.look(id), blower: tier === 3 } : C.look(id), focus: blown && tier === 3 ? { on: 'blower' } : { on: key === 'blower' ? 'turbo' : key, tier } }; };
  function part(key, i) {
    redo = () => part(key, i);
    const id = C.car, p = C.parts(id).find(x => x.key === key), now = stats(id), owns = t => p.owned.includes(t);
    const card = t => sheet(C, { title: t.name || `${TIER[t.tier]} ${p.name.toLowerCase()}`, cls: C.stats(t.spec).cls, stats: C.stats(t.spec), against: now, ...(t.tier === p.tier ? {} : proof(key, t.spec, id)), lines: id === 'charger' && key === 'engine' && t.tier === 3 ? [CHARGER_ENGINE] : key === 'nitrous' && t.spec.nitrous ? [`${t.spec.nitrous.tank.toFixed(1)} s in the tank, ${Math.round(t.spec.nitrous.push * 100)}% more push. RB or Shift`, p.but] : t.tier && p.but ? [p.but] : [], price: owns(t.tier) ? '' : money(t.price), status: t.tier === p.tier ? 'Fitted' : owns(t.tier) ? 'You own it' : t.ok ? ready : t.why, good: owns(t.tier) || t.ok });
    const go = t => { app.sound.idle?.(null); if (t.tier === p.tier) return deny(); const r = owns(t.tier) ? C.fitPart(key, t.tier, id) : C.buyPart(key, t.tier, id); buySound(r); if (r.ok) part(key, i); };
    show(p.name, [...p.tiers.map(t => ({ icon: p.name, label: TIER[t.tier], dim: !owns(t.tier) && !t.ok, tag: t.tier === p.tier ? 'Fitted' : owns(t.tier) ? 'Owned' : C.level < t.level ? `Level ${t.level}` : money(t.price), buys: true, see: () => { app.menu.side(card(t)); if (key === 'cam') app.sound.idle?.(t.spec); app.showcase(id, partView(id, key, t.tier)); }, go: () => go(t) })), { label: 'Back', go: () => { app.sound.idle?.(null); parts(i); } }],
      inRoom('parts', { note: p.about, onBack: () => { app.sound.idle?.(null); parts(i); }, start: Math.min(p.tier + 1, p.tiers.length - 1), car: id, ...partView(id, key, Math.min(p.tier + 1, p.tiers.length - 1)), side: card(p.tiers[Math.min(p.tier + 1, p.tiers.length - 1)]) }));
  }

  // ---- another engine, or other driven wheels. One look at the price and at what comes off, then the press that buys it.
  function swaps(what, i) {
    redo = () => swaps(what, i);
    const id = C.car, s = C.swaps(what, id), now = stats(id), at = Math.max(0, s.options.findIndex(o => o.fitted));
    const card = o => sheet(C, { title: o.name, cls: C.stats(o.spec).cls, stats: C.stats(o.spec), against: now, ...(o.fitted ? {} : proof(what === 'engine' ? 'swapEngine' : 'drive', o.spec, id)), lines: [o.but || o.about, !o.fitted && o.off.length ? `${o.off.join(' and ')} comes off and stays in your garage` : ''].filter(Boolean), price: o.owned ? '' : money(o.price), status: o.fitted ? 'Fitted' : o.owned ? 'You own it' : o.ok ? ready : o.why, good: o.owned || o.ok });
    const go = o => { app.sound.idle?.(null); if (o.fitted) return deny(); const r = C.swap(what, o.key, id); buySound(r); if (r.ok) swaps(what, i); }, view = o => ({ middle: true, room: 'parts', style: C.look(id), focus: { on: what === 'engine' ? 'engine' : 'diff', tier: o.key === 'stock' ? 0 : 3 } }), out = () => { app.sound.idle?.(null); parts(i); };
    show(SWAP[what], [...s.options.map(o => ({ icon: what === 'engine' ? 'Engine' : 'Gearbox', label: o.name, dim: !o.ok, tag: o.fitted ? 'Fitted' : o.owned ? 'Owned' : C.level < o.level ? `Level ${o.level}` : money(o.price), buys: true, see: () => { app.showcase(id, view(o)); app.menu.side(card(o)); if (what === 'engine') app.sound.idle?.(o.spec); }, go: () => go(o) })), { label: 'Back', go: out }],
      inRoom('parts', { note: what === 'engine' ? 'Your other parts carry over where they fit' : 'Which wheels do the pushing', onBack: out, start: at, car: id, ...view(s.options[at]), side: card(s.options[at]) }));
  }

  // ---- the driving setup: tires, suspension and differential. Each piece works by itself; a set is only a quick way to buy three.
  const setupCard = (s = C.setup()) => sheet(C, { title: 'Driving setup', cls: s.set ? s.name : '', stats: stats(C.car), lines: [s.text, 'Every piece changes the car by itself. Mix them as you like'] });
  function setup(back = () => parts(0), at) {
    redo = () => setup(back, at);
    const id = C.car, s = C.setup(id), now = stats(id), first = at ?? Math.max(0, s.sets.findIndex(o => o.kind === s.best));
    const card = o => sheet(C, { title: `All ${o.name.toLowerCase()}`, cls: o.fitted ? 'Fitted' : `${o.count} of 3`, ...(app.phone ? {} : { stats: C.stats(o.spec), against: now }), ...(o.fitted ? {} : proof('set', o.spec, id)), lines: [o.about], price: o.price ? money(o.price) : '', status: o.fitted ? 'All three are on the car' : o.missing ? (o.ok ? (o.missing < 3 ? `Buys the ${o.missing} you don't have` : ready) : o.why) : 'You own all three', good: o.ok });
    const go = (o, i) => { if (o.fitted) return deny(); const r = C.buySet(o.kind, id); buySound(r); if (r.ok) { message = `${o.name} tires, suspension and differential fitted.`; setup(back, i); } };
    show('Driving setup', [...s.sets.map((o, i) => ({ icon: o.kind === 'drift' ? 'Drift' : 'Wheel', label: `All ${o.name.toLowerCase()}`, dim: !o.ok, tag: o.fitted ? 'Fitted' : !o.missing ? 'Owned' : C.level < o.level ? `Level ${o.level}` : money(o.price), buys: true, see: () => { app.showcase(id, { middle: true, room: 'parts', style: C.look(id) }); app.menu.side(card(o)); }, go: () => go(o, i) })),
      ...s.pieces.map((p, i) => ({ icon: ['Wheel', 'Suspension', 'Gearbox'][i], label: p.name, tag: p.options.find(o => o.kind === p.kind).name, see: () => { app.showcase(id, pieceView(id, p.key, p.kind)); app.menu.side(setupCard(s)); }, go: () => piece(p.key, () => setup(back, s.sets.length + i)) })), { label: 'Back', go: back }],
      inRoom('parts', { note: say(`${s.text}`), onBack: back, start: first, car: id, style: C.look(id), side: card(s.sets[first] || s.sets[0]) }));
  }
  const pieceView = (id, key, kind) => ({ middle: true, room: 'parts', style: C.look(id), focus: { on: { tires: 'tyres', springs: 'suspension', diff: 'diff' }[key], tier: KIND[kind] } });
  function piece(key, back) { // one piece at a time
    redo = () => piece(key, back);
    const id = C.car, p = C.setup(id).pieces.find(x => x.key === key), at = Math.max(0, p.options.findIndex(o => o.kind === p.kind));
    const card = o => sheet(C, { title: `${o.name} ${p.name.replace(' type', '').toLowerCase()}`, ...(app.phone ? {} : { stats: C.stats(o.spec), against: stats(id) }), ...(o.fitted ? {} : proof(key, o.spec, id)), lines: brief(o.note), price: o.price ? money(o.price) : '', status: o.fitted ? 'Fitted' : !o.missing ? 'You own it' : o.ok ? ready : o.why, good: o.ok });
    const go = o => { if (o.fitted) return deny(); const r = C.buyPiece(key, o.kind, id); buySound(r); if (r.ok) piece(key, back); };
    show(p.name, [...p.options.map(o => ({ icon: { tires: 'Wheel', springs: 'Suspension', diff: 'Gearbox' }[key], label: o.name, dim: !o.ok, tag: o.fitted ? 'Fitted' : !o.missing ? 'Owned' : C.level < o.level ? `Level ${o.level}` : money(o.price), buys: true, see: () => { app.showcase(id, pieceView(id, key, o.kind)); app.menu.side(card(o)); }, go: () => go(o) })), { label: 'Back', go: back }],
      inRoom('parts', { note: C.setup(id).text, onBack: back, start: at, car: id, ...pieceView(id, key, p.options[at].kind), side: card(p.options[at]) }));
  }

  // ---- one kind of look: scroll and the car in the room wears it, press to buy or fit
  const slots = list => list.filter(s => LOOKS_FOR_SALE[s].options.some(o => o.id !== 'none' && o.id !== 'stock' && !without(C.car, s).includes(o.id)));
  const slotRow = (slot, room, back, side) => { const id = C.car, now = lookOption(slot, C.look(id)[slot]); return { label: LOOKS_FOR_SALE[slot].name, icon: LOOKS_FOR_SALE[slot].name, swatch: now?.color, tag: now?.name, see: () => { app.showcase(id, { middle: true, room, style: C.look(id), focus: slot === 'dash' ? null : { on: slot } }); app.menu.side(side()); }, go: () => looks(slot, room, back) }; };
  const groupRows = (groups, room, from, home, side) => Object.entries(groups).map(([name, list], i) => ({ label: name, icon: name, tag: LOOKS_ONLY[name] || `${slots(list).length} to change`, see: () => { app.showcase(C.car, { middle: true, room, style: C.look() }); app.menu.side(side()); }, go: () => group(name, list, room, () => home(from + i)) }));
  function group(name, list, room, back, at = 0) {
    redo = () => group(name, list, room, back, at);
    const rows = slots(list), id = C.car;
    show(name, [...rows.map((slot, i) => slotRow(slot, room, () => group(name, list, room, back, i), () => sheet(C))), { label: 'Back', go: back }], inRoom(room, { onBack: back, start: at, car: id, style: C.look(id), focus: rows[at] ? { on: rows[at] } : null, side: sheet(C) }));
  }
  const about = (slot, o) => slot === 'dash' ? [o.id === 'walnut' ? 'Wood, black wheel and a boost gauge for the supercharger' : 'Four chrome gauges and a wood wheel'] : slot === 'stance' ? ['Looks only. It drives the same'] : EFFECT[slot]?.[o.id] ? EFFECT[slot][o.id] : slot === 'kit' && KIT.every(k => C.look()[k] === 'none') ? ['Colors the body kit. This car has none yet'] : slot === 'smoke' ? ['Shows when the tires slide'] : [];
  function looks(slot, room, back) {
    redo = () => looks(slot, room, back);
    const inside = slot === 'dash', focus = inside ? null : { on: slot }, id = C.car, fitted = C.look(id), group = LOOKS_FOR_SALE[slot], options = group.options.filter(o => !without(id, slot).includes(o.id)), owns = o => C.ownsLook(slot, o.id, id), price = o => C.lookPrice(slot, o.id, id), locked = o => !owns(o) && C.level < o.level;
    const works = C.works(slot), now = works && stats(id), card = o => sheet(C, { title: o.name, ...(works && { stats: C.stats(C.lookSpec(slot, o.id, id)), against: now, ...(fitted[slot] === o.id ? {} : proof(slot, C.lookSpec(slot, o.id, id), id)) }), price: owns(o) ? '' : money(price(o)), lines: brief(about(slot, o)), status: fitted[slot] === o.id ? 'On the car' : owns(o) ? 'You own it' : locked(o) ? `Opens at level ${o.level}` : C.money < price(o) ? `${money(price(o) - C.money)} short` : ready, good: owns(o) || (!locked(o) && C.money >= price(o)) });
    const go = o => { if (fitted[slot] === o.id) return deny(); const r = C.buyLook(slot, o.id, id); buySound(r); if (r.ok) looks(slot, room, back); }, at = Math.max(0, options.findIndex(o => o.id === fitted[slot]));
    show(group.name, [...options.map(o => ({ icon: group.name, label: o.name, swatch: o.color, dim: locked(o) || (!owns(o) && C.money < price(o)), tag: fitted[slot] === o.id ? 'Fitted' : owns(o) ? 'Owned' : locked(o) ? `Level ${o.level}` : money(price(o)), see: () => { app.showcase(id, { middle: true, room, inside, focus, style: { ...fitted, [slot]: o.id } }); app.menu.side(card(o)); }, buys: true, go: () => go(o) })), { label: 'Back', go: back, see: () => { app.showcase(id, { middle: true, room, inside, focus, style: fitted }); app.menu.side(sheet(C)); } }],
      inRoom(room, { onBack: back, start: at, car: id, style: fitted, inside, focus, side: card(options[at]) }));
  }

  // ---- the garage at Gus the Barber: which car, and how it looks
  let plate = '';
  function garage(at = 0) {
    redo = () => garage(at);
    const id = C.car, now = stats(id), style = C.look(id), back = i => () => garage(i), card = () => sheet(C, { title: carName(id), cls: now.cls, stats: now }), whole = () => { app.showcase(id, { middle: true, room: 'garage', style }); app.menu.side(card()); };
    show('Garage', [{ label: 'Car', value: id, options: C.cars.map(c => [c, carName(c)]), set: v => { C.choose(v); garage(0); }, see: whole },
      ...groupRows(COLORS, 'garage', 1, garage, card),
      { label: 'Plate', tag: style.plate || 'Factory', see: () => { app.showcase(id, { middle: true, room: 'garage', style, focus: { on: 'plate' } }); app.menu.side(card()); }, go: () => { plate = style.plate; plates(back(4)); } }, { icon: 'Settings', label: 'Driving setup', tag: feelName(), see: whole, go: () => setup(back(5)) }, { label: 'Fitted parts', see: whole, go: () => fit(back(6)) },
      { label: app.game ? 'Back to the street' : 'Back', go: outside }], inRoom('garage', { note: say(''), onBack: outside, start: at, car: id, style, focus: at === 4 ? { on: 'plate' } : null, side: card() }));
  }
  function plates(back) {
    const id = C.car, clean = s => s.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, PLATE_MAX), on = C.look(id).plate, cost = () => plate.trim() === on ? '' : money(C.lookPrice('plate', plate.trim(), id));
    const go = () => { const r = C.buyLook('plate', plate.trim(), id); buySound(r); if (r.ok) { message = plate.trim() ? `${plate.trim()} is on the car.` : 'Factory plate back on.'; back(); } else { message = r.why; plates(back); } };
    show('Plate', [{ label: 'Text', text: true, max: PLATE_MAX, value: plate, hint: 'DUSK 01', set: v => { plate = clean(v); app.showcase(id, { middle: true, room: 'garage', focus: { on: 'plate' }, style: { ...C.look(id), plate: plate.trim() } }); }, enter: go }, { label: 'Fit this plate', tag: cost(), go }, { label: 'Back', go: back }],
      inRoom('garage', { note: say(`Up to ${PLATE_MAX} letters and numbers. Each new plate is ${money(C.lookPrice('plate', 'NEW', id))}.`), onBack: back, start: 0, car: id, style: C.look(id), focus: { on: 'plate' }, side: sheet(C) }));
  }
  function fit(back, at = 0) { // free: to get under an event's class limit
    const id = C.car, list = C.parts(id).filter(p => p.owned.length > 1), now = stats(id);
    show('Fitted parts', [...list.map((p, i) => ({ label: p.name, value: p.tier, options: p.owned.map(t => [t, TIER[t]]), set: v => { C.fitPart(p.key, v, id); fit(back, i); } })), { label: 'Back', go: back }],
      inRoom('garage', { note: list.length ? '' : 'Nothing bought for this car yet. Parts come from Dusk Performance.', onBack: back, start: at, car: id, style: C.look(id), side: sheet(C, { title: carName(id), cls: now.cls, stats: now }) }));
  }

  // ---- on the street
  const enter = id => !C.started ? home() : ({ garage: () => garage(), dealer: () => dealer(), parts: () => parts() })[id]();
  const chased = () => !!app.game?.police?.heat.level;
  const pauseRows = () => chased() ? [{ label: 'Garage and shops', dim: true, tag: 'Lose the cops first', go: deny }] : [{ label: 'Events', go: () => events(null, app.pause) }, { label: 'Garage', tag: carName(C.car), go: () => garage() }, { label: 'Dealership', go: () => dealer() }, { label: 'Parts shop', go: () => parts() }];
  const opened = list => list.length ? 'Now open: ' + list.slice(0, 5).join(', ') + (list.length > 5 ? ` and ${list.length - 5} more` : '') : '';
  const earned = pay => [...pay.lines.map(l => `${l.label}   ${[l.amount && money(l.amount), l.rep && `${l.rep} rep`].filter(Boolean).join('   ')}`), pay.levelUp && `Level ${pay.levelUp.level}. ${opened(pay.levelUp.unlocks)}`].filter(Boolean).join('\n');
  function results({ event: e, pay, table, place: at, drift, escaped }) {
    const heading = table ? place(at) : drift ? `${drift.total.toLocaleString('en-US')} pts` : escaped ? 'Got away' : 'Busted';
    const lines = [table && table.map((r, i) => `${i + 1}   ${r.me ? 'You' : r.name}, ${carName(r.id)}${r.time ? '   ' + clock(r.time) : ''}`).join('\n'), drift && targets(e), earned(pay)].filter(Boolean).join('\n\n');
    show(heading, [{ label: 'Back to the street', go: () => app.toStreet({ at: app.here() }) }, { label: 'Go again', go: () => app.enter(e) }, { label: 'Events', go: () => events(null, () => app.toStreet({ at: app.here() })) }], { kind: 'shop', note: lines, onBack: () => app.toStreet({ at: app.here() }), start: 0, side: sheet(C) });
  }
  const busted = b => show('Busted', [{ label: 'Pay up and drive on', go: () => app.toStreet({ at: app.here() }) }], { kind: 'shop', note: [b.lost ? `Bounty lost   ${money(b.lost)}` : '', `Fine   ${money(b.fine)}`, 'Next time break contact, or get back over 10 mph before the five seconds run out.'].filter(Boolean).join('\n'), onBack: () => app.toStreet({ at: app.here() }), start: 0, side: sheet(C) });
  const refresh = () => { if (!again || !app.menu.open) return; const i = app.menu.at; again(); app.menu.pick(i); };
  return { refresh, home, events, enter, pauseRows, results, busted, chased };
}
