// Every screen of both games: titles, free roam, street race, quick drive, career, garage, dealer, settings, pause, results. Each is a list of rows for ui/menu.js.
import { clock } from './hud.js';
import { EVENTS, PARTS, CAR_PRICES, classOf, rating } from '../career/index.js';
import { medalTimes } from '../race/timing.js';

export const CARS = [['kaze', 'Kaze'], ['suzume', 'Suzume'], ['tsubame', 'Tsubame'], ['gt', '350Z'], ['c5', 'Corvette C5'], ['m4', 'M4 GTS'], ['svj', 'SVJ Roadster']], carName = id => CARS.find(c => c[0] === id)?.[1] || id;
const LEVEL = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], FEELS = [['rally', 'Rally'], ['street', 'Street'], ['arcade', 'Arcade'], ['drift', 'Drift'], ['driftold', 'Drift (old)']], ON = [[false, 'Off'], [true, 'On']], VIEWS = [['chase', 'Chase'], ['cockpit', 'Cockpit']];
export const RACES = [['sprint', 'Houston Sprint'], ['market', 'Market Square'], ['circuit', 'Downtown Circuit'], ['dallas', 'Dallas Street'], ['eado', 'EaDo Circuit']];
const RIVALS = ['c5', 'm4', 'gt', 'kaze', 'c5'], money = n => '$' + Math.round(n).toLocaleString('en-US'), starsOf = n => '★'.repeat(n) + '☆'.repeat(3 - n), cap = s => s[0].toUpperCase() + s.slice(1);

export function createScreens(app) {
  const { menu, save, S, career } = app, show = (title, list, o = {}) => { up = ''; redraw = null; menu.show({ title, list, cover: !app.game, ...o }); app.showcase(o.car || null); }; // car: the one to show in the garage behind the menu
  const pick = (label, key, options, after) => ({ label, value: options.some(o => o[0] === S[key]) ? S[key] : options[0][0], options, set: v => { save.set(key, v); after?.(v); } }), slide = (label, key, after, step = 10) => ({ label, value: S[key], min: 0, max: 100, step, set: v => { save.set(key, v); after?.(v); } });
  const has = place => app.places().some(p => p[0] === place);

  // Two games, one engine. Each has its own title; the launcher is another page.
  const launcher = { label: 'Change game', go: () => { location.href = '/'; } }, options = { label: 'Settings', go: () => settings(title) };
  const title = () => app.which === 'roam' ? show('Free Roam', [{ label: 'Drive', tag: 'Houston', go: () => roam() }, { label: 'Play with a friend', tag: app.pals?.open ? 'Room ' + app.pals.code : 'Online', go: () => friend() }, { label: 'Street race', tag: app.pals?.here ? 'You two' : '', go: () => app.pals?.here ? races(title) : app.pals?.open ? friend() : street() }, options, launcher]) : show('Dusk Rally', [{ label: 'Career', tag: money(career.money), go: home }, { label: 'Quick drive', go: () => quick() }, options, launcher]);
  // ---- free roam: the city, and its races
  let ways = null; // the screen this drive was started from, to come back to
  const setup = (self, name, rows, session, at = 0) => { ways = self; const car = CARS.some(c => c[0] === S.car) ? S.car : 'kaze';
    show(name, [{ label: 'Go', go: () => app.start({ place: 'houston', car, ...session }) }, ...rows, pick('Car', 'car', CARS, () => self(rows.length + 1)), pick('Driving feel', 'feel', FEELS), { label: 'Back', go: title }], { onBack: title, start: at, car }); };
  const roam = at => setup(roam, 'Drive', [], { route: null, race: null }, at);
  const street = at => setup(street, 'Street race', [pick('Race', 'street', RACES, () => street(1)), pick('Rivals', 'level', LEVEL, () => street(2))], { route: S.street, race: { cars: RIVALS, level: S.level, laps: null } }, at);
  // ---- free roam with a friend: a room for two, opened with a code or a link
  let redraw = null, up = ''; // up: which of these screens is showing, redraw: draws it again when something changes in the room
  const part = (name, again, ...a) => { show(...a); up = name; redraw = again; };
  const link = () => `${location.origin}/roam/?join=${app.pals.code}`, who = () => app.pals.friend.name, own = () => CARS.some(c => c[0] === S.car) ? S.car : 'kaze', myName = { label: 'Your name', text: true, value: S.name || '', hint: 'Player', set: v => { save.set('name', v.trim()); app.pals?.hello(); } };
  const copy = async () => { try { await navigator.clipboard.writeText(link()); copied = true; } catch { copied = null; } friend(); }; let copied = false, typed = '', guest = false; // guest: came in with somebody else's code
  function friend(join) {
    if (typeof join === 'string' && join) typed = join.toUpperCase().slice(0, 8); const g = app.game, P = app.pals, back = g ? pause : title;
    if (!P?.open) { const go = async code => { copied = false; guest = !!code; menu.show({ title: 'Play with a friend', note: 'Opening the room…', list: [{ label: 'Back', go: back }], cover: !g, onBack: back }); const p = await app.together(); const { newCode } = await import('../net/together.js'); await p.join(code || newCode()); friend(); };
      const enter = () => typed.trim() ? go(typed) : null;
      return part('friend', () => friend(join), 'Play with a friend', [...(join ? [{ label: 'Join', tag: typed, go: enter }] : [{ label: 'Make a room', go: () => go() }]), { ...myName, value: S.name || '' }, ...(join ? [] : [{ label: 'Code', text: true, max: 8, value: typed, hint: 'ABC23', set: v => { typed = v; }, enter }, { label: 'Join with the code', go: enter }]), { label: 'Back', go: () => { if (join) history.replaceState(null, '', location.pathname); back(); } }],
        { note: P?.note || (join ? 'Somebody wants to drive Houston with you.' : 'Houston for the two of you, each on your own computer. Races are just you two, no computer drivers.\nMake a room and send the link, or type the code you were given.'), onBack: back, start: 0, car: g ? null : own() }); }
    const note = P.note || (P.here ? `${who()} is here, in the ${carName(P.friend.car)}.` : guest ? `Looking for your friend in room ${P.code}. This takes a few seconds, and their game has to be open with the same code. You can start driving meanwhile.` : `Room ${P.code}. ${copied ? 'Link copied. Send it to your friend' : copied === null ? 'Send this link: ' + link() : 'Send your friend the link'}, or tell them the code. You can start driving, they will turn up next to you.`), drive = g ? { label: 'Keep driving', go: app.resume } : { label: 'Drive', go: () => app.start({ place: 'houston', car: own(), route: null, race: null }) };
    part('friend', () => friend(), P.here ? who() : 'Room ' + P.code, [drive, ...(P.here ? [{ label: 'Race', tag: 'You two', go: () => races(friend) }] : []), ...(P.here && g && !g.route && app.beside() ? [{ label: `Go to ${who()}`, go: () => app.start({ place: 'houston', car: g.session.car, route: null, race: null, at: app.beside() }) }] : []), ...(P.here ? [] : [{ label: 'Copy the link', tag: copied ? 'Copied' : P.code, go: copy }]), { ...myName, value: S.name || '' }, ...(g ? [] : [pick('Car', 'car', CARS, () => { P.hello(); friend(); }), pick('Driving feel', 'feel', FEELS)]), { label: 'Close the room', go: () => { P.leave(); typed = ''; history.replaceState(null, '', location.pathname); friend(); } }, { label: 'Back', go: back }], { note, onBack: back, car: g ? null : own() });
  }
  const race = id => { if (!app.pals.invite(id)) return friend(); if (app.game && !app.game.done && !app.game.outcome) app.resume(); else waiting(id); };
  const races = back => { part('races', () => app.pals.here ? races(back) : friend(), 'Race ' + who(), [...RACES.map(([id, name]) => ({ label: name, go: () => race(id) })), { label: 'Back', go: back }], { onBack: back, note: 'Your friend gets a message and joins with one button. No computer drivers.' }); };
  const waiting = id => { const back = () => { app.pals.cancel(); app.game ? app.resume() : friend(); }; part('waiting', null, who(), [{ label: 'Cancel', go: back }], { note: `Asked for the ${RACES.find(r => r[0] === id)[1]}. Waiting for an answer.`, onBack: back }); };
  const asked = () => { const a = app.pals.asking, no = () => { app.pals.decline(); app.game ? app.resume() : friend(); }; if (!a) return; part('asked', null, `${who()} wants to race`, [{ label: 'Race', tag: RACES.find(r => r[0] === a.route)[1], go: () => app.pals.accept() }, { label: 'Not now', go: no }], { onBack: no, start: 0 }); };
  // Something happened in the room. Only the menu cares here: while driving, the message is on the road (core/main.js).
  function friendly(what) {
    if (!menu.open || menu.loads) return; const g = app.game; if (g?.outcome && up === 'results') return results(g.outcome); if (what === 'asking') return asked(); if (up === 'asked' && !app.pals.asking) return g ? app.resume() : friend();
    if (up === 'waiting' && (what === 'declined' || what === 'left')) return friend(); if (redraw && !(document.activeElement instanceof HTMLInputElement && what === 'friend')) redraw();
  }
  // ---- rally, quick drive: any road, any car
  const kinds = place => place === 'akagi' ? [['time', 'Time trial'], ['race', '3-lap race']] : [['time', 'Time trial']];
  function quick(at = 0) {
    ways = quick; const roads = app.places().filter(p => p[0] !== 'houston'), place = roads.some(p => p[0] === S.place) ? S.place : 'akagi', list = kinds(place), kind = list.some(k => k[0] === S.kind) ? S.kind : list[0][0], racing = kind !== 'time';
    show('Quick drive', [{ ...pick('Place', 'place', roads, () => quick(0)), value: place }, { ...pick('Event', 'kind', list, () => quick(1)), value: kind }, pick('Car', 'car', CARS, app.showcase), ...(racing ? [pick('Rivals', 'level', LEVEL)] : []), pick('Driving feel', 'feel', FEELS),
      { label: 'Go', go: () => app.start({ place, route: null, car: S.car, race: racing ? { cars: RIVALS, level: S.level, laps: 3 } : null }) }, { label: 'Back', go: title }], { onBack: title, start: typeof at === 'number' ? at : 0, car: CARS.some(c => c[0] === S.car) ? S.car : 'kaze' });
  }
  // ---- career
  const purse = () => `${money(career.money)}, ${career.stars} of ${EVENTS.length * 3} stars`;
  const home = () => show('Career', [{ label: 'Events', go: () => list() }, { label: 'Garage', tag: carName(career.state.car), go: garage }, { label: 'Dealer', go: dealer }, { label: 'Back', go: title }], { note: purse(), onBack: title, car: career.state.car });
  const open = EVENTS.filter(e => true);
  function list(at = 0) { show('Events', [...open.map((e, i) => ({ label: e.name, dim: !has(e.place) || career.stars < e.stars, tag: !has(e.place) ? 'Coming soon' : career.stars < e.stars ? `${e.stars} stars` : starsOf(career.state.stars[e.id] || 0), go: () => event(e, i) })), { label: 'Back', go: home }], { note: purse(), onBack: home, start: at, car: career.state.car }); }
  function event(e, i) {
    const car = career.state.car, ok = has(e.place) ? career.canEnter(e.id) : { ok: false, why: 'This place is still being built' }, r = e.rules, t = e.kind === 'time' && medalTimes(`${e.place}/${e.route}`, car, S.feel);
    const rules = [e.kind === 'race' ? `Race against ${e.rivals.length}${e.laps ? `, ${e.laps} laps` : ''}` : 'Against the clock', r.most && `class ${r.most} or lower`, r.least && `class ${r.least} or higher`].filter(Boolean).join(', ');
    show(e.name, [ok.ok ? { label: 'Drive', tag: carName(car), go: () => app.start({ place: e.place, route: e.place === 'houston' ? e.route : null, car, event: e.id, race: e.kind === 'race' ? { cars: e.rivals, level: e.level, laps: e.laps || null } : null }) } : { label: ok.why, dim: true, go() {} }, { label: 'Garage', go: garage }, { label: 'Back', go: () => list(i) }],
      { note: `${rules}. Pays up to ${money(e.pay[0])}.${t ? ` Gold ${clock(t.gold)}, silver ${clock(t.silver)}, bronze ${clock(t.bronze)}.` : ''}`, onBack: () => list(i), car });
  }
  const about = id => { const s = career.spec(id); return `Class ${classOf(s)}, rating ${rating(s)}`; };
  function garage(at = 0) {
    const id = career.state.car, mine = CARS.filter(c => career.owns(c[0])), c = career.state.cars[id];
    show(carName(id), [{ label: 'Car', value: id, options: mine, set: v => { career.choose(v); garage(0); } },
      ...Object.entries(PARTS).map(([k, p], i) => { const price = career.partPrice(k, id); return { label: `${p.name} ${c.fitted[k]} of 3`, tag: price === null ? 'Best fitted' : money(price), dim: price !== null && price > career.money, go: () => { const r = career.buyPart(k); app.sound.click(r.ok ? 'go' : 'deny'); garage(i + 1); } }; }),
      ...(Object.keys(PARTS).some(k => c.owned[k]) ? [{ label: Object.keys(PARTS).some(k => c.fitted[k] < c.owned[k]) ? 'Put all parts back' : 'Take all parts off', tag: 'Free', go: () => { const off = Object.keys(PARTS).some(k => c.fitted[k] < c.owned[k]); for (const k in PARTS) career.fit(k, off ? c.owned[k] : 0); garage(5); } }] : []), { label: 'Back', go: home }], { note: `${about(id)}. ${money(career.money)} to spend.`, onBack: home, start: typeof at === 'number' ? at : 0, car: id });
  }
  const dealer = () => show('Dealer', [...CARS.filter(c => !career.owns(c[0])).map(([id, name]) => { const r = career.canBuyCar(id); return { label: name, tag: r.ok ? money(CAR_PRICES[id]) : r.why, dim: !r.ok, see: () => app.showcase(id), go: () => { const b = career.buyCar(id); app.sound.click(b.ok ? 'go' : 'deny'); if (b.ok) garage(); } }; }), { label: 'Back', go: home }], { note: `${money(career.money)} to spend.`, onBack: home, car: CARS.find(c => !career.owns(c[0]))?.[0] });

  // ---- settings, pause, results
  const settings = back => show('Settings', [pick('Graphics', 'quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], v => app.game?.quality.choose(v)), pick('FPS readout', 'fps', ON, app.setFps), pick('Speed', 'units', [['mph', 'mph'], ['km/h', 'km/h']]), pick('Best-lap ghost', 'ghost', ON), pick('Racing line', 'line', [['full', 'Full'], ['brake', 'Braking only'], ['off', 'Off']], v => app.game?.line.mode(v)),
    { label: 'Driving help', go: () => help(() => settings(back)) }, { label: 'Sound', go: () => volume(() => settings(back)) }, { label: 'Back', go: back }], { onBack: back });
  const help = back => show('Driving help', [pick('Traction control', 'traction', ON), pick('Stability control', 'stability', ON), pick('ABS', 'abs', ON), slide('Stick response', 'steering', v => { app.input.steering = v; }, 5), slide('Brake response', 'brakes', null, 5), { label: 'Back', go: back }], { onBack: back });
  const volume = back => show('Sound', [slide('Volume', 'volume', app.volumes), slide('Engine', 'engine', app.volumes), slide('Tyres and hits', 'effects', app.volumes), slide('Surroundings', 'ambience', app.volumes), { label: 'Back', go: back }], { onBack: back });
  function pause() {
    const g = app.game, roam = g.base.roam && g.route && !g.session.event;
    show('Paused', [{ label: 'Resume', go: app.resume }, ...(g.course && !g.route ? [{ label: 'Map', tag: 'Plot a course', go: app.openMap }] : []), ...(app.which === 'roam' ? [{ label: app.pals?.here ? who() : 'Play with a friend', tag: app.pals?.here ? 'Race, or go to them' : app.pals?.open ? 'Room ' + app.pals.code : 'Online', go: () => friend() }] : []), ...(g.route && !g.duel ? [{ label: 'Restart', go: app.again }] : []), ...(roam ? [{ label: 'Free roam', tag: g.duel ? 'Leave the race' : '', go: () => app.start({ place: g.placeId, route: null, car: g.session.car, at: g.duel ? app.here() : null }) }] : []), { label: 'Save my drive', tag: 'For Claude', go: app.saveDrive }, { label: 'Camera', value: S.view, options: VIEWS, set: app.setView }, { label: 'Settings', go: () => settings(pause) }, { label: g.session.event ? 'Leave the event' : 'Leave', go: out }],
      { note: 'Controller: triggers for gas and brake, A handbrake, Y camera, right stick looks around, View resets, D-pad up map. Keyboard: WASD or arrows, Space, C, R, M map. F3 shows FPS.' + (g.base.credit ? '\n' + g.base.credit + ', ODbL.' : ''), onBack: app.resume, start: 0 });
  }
  const out = () => { const e = app.game?.session.event; app.leave(); e ? list(EVENTS.findIndex(x => x.id === e)) : (ways || title)(); };
  function results(o) {
    if (app.game.duel) return versus(o);
    const { session, place, pay, medal, table } = o, medals = session.race ? null : medalTimes(`${app.game.placeId}/${app.game.route.id}`, session.car, app.game.feel), old = app.game.outcomeOld;
    const lines = [table ? table.map((r, i) => `${i + 1}  ${r.me ? 'You' : r.name}, ${carName(r.id)}${r.time ? '  ' + clock(r.time) : ''}`).join('\n') : medal ? `${cap(medal)} medal.` : medals ? `Bronze is ${clock(medals.bronze)}.` : '', !table && (!old ? 'Your first time here. That is the one to beat.' : o.t < old ? `A new best, ${(old - o.t).toFixed(2)} s faster.` : `${(o.t - old).toFixed(2)} s off your best of ${clock(old)}.`), o.clean && 'Clean driving.', pay && pay.lines.map(l => `${l.label}  ${money(l.amount)}`).join('\n')].filter(Boolean).join('\n');
    show(table ? ['1st', '2nd', '3rd'][place - 1] || place + 'th' : clock(o.t), [{ label: 'Go again', go: app.again }, { label: session.event ? 'Back to events' : app.game.base.roam ? 'Free roam' : 'Change car or place', go: () => !session.event && app.game.base.roam ? app.start({ place: app.game.placeId, route: null, car: session.car, at: app.game.place.recovery?.(app.game.car) && null }) : out() }], { note: lines, start: 0 });
  }
  function versus(o) { // you two. The one still driving fills in when they arrive
    const g = app.game, table = g.race.standings(), place = table.findIndex(r => r.me) + 1, P = app.pals, again = P?.asking, them = table.find(r => !r.me), both = them.time && o.t;
    part('results', () => versus(o), place === 1 ? 'You won' : `${them.name} won`, [...(P?.here ? [{ label: again ? `Race: ${RACES.find(r => r[0] === again.route)[1]}` : 'Race again', tag: again ? `${who()} is ready` : P.asked ? 'Asked' : '', go: () => again ? P.accept() : app.again() }, { label: 'Another race', go: () => races(() => versus(o)) }] : []), { label: 'Free roam', go: () => app.start({ place: g.placeId, route: null, car: o.session.car, at: app.here() }) }],
      { note: table.map((r, i) => `${i + 1}  ${r.name}, ${carName(r.id)}  ${r.time ? clock(r.time) : /left/.test(r.name) ? '' : 'still driving'}`).join('\n') + (both ? `\n${Math.abs(table[0].time - table[1].time).toFixed(2)} s apart.` : ''), start: 0 });
  }
  const spot = s => { app.game.paused = true; if (app.pals?.open) { const P = app.pals; return show(s.name, [{ label: P.here ? `Race ${who()}` : 'Your friend is not here yet', dim: !P.here, go: () => P.here ? race(s.id) : app.resume() }, { label: 'Keep driving', go: app.resume }], { onBack: app.resume, start: 0 }); } show(s.name, [{ label: 'Race', go: () => app.start({ place: app.game.placeId, route: s.id, car: app.game.session.car, race: { cars: RIVALS, level: S.level, laps: null } }) }, pick('Rivals', 'level', LEVEL), { label: 'Keep driving', go: app.resume }], { onBack: app.resume, start: 0 }); };
  const failed = session => show('Could not load', [{ label: 'Try again', go: () => app.start(session) }, { label: 'Back', go: title }], { note: 'Check the connection and try again.', cover: true });
  return { title, quick, home, pause, results, spot, failed, friend, friendly };
}
