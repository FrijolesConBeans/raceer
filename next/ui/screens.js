import { tour } from './tutorial.js';
// Every screen of both games: titles, free roam, street race, quick drive, career, garage, dealer, settings, pause, results. Each is a list of rows for ui/menu.js.
import { STREET_RACES, DRIFTS } from '../../data/houston-races.js';
import { MARK, streetLabel } from './street.js';
import { MOBILE } from '../core/phone.js';
import { clock } from './hud.js';
import { EVENTS, PARTS, CAR_PRICES, classOf, rating } from '../career/index.js';
import { medalTimes } from '../race/timing.js';
import { createCareerScreens } from './career.js';
import { unavailable } from '../cars/custom-options.js';
import { money } from './sheet.js';

export const CARS = [['kaze', 'Kaze'], ['suzume', 'Suzume'], ['tsubame', 'Tsubame'], ['gt', '350Z'], ['c5', 'Corvette C5'], ['mustang', 'Mustang'], ['a80', 'A80'], ['charger', 'Charger'], ['jeep', 'Jeep'], ['m4', 'M4 GTS'], ['svj', 'SVJ Roadster']], carName = id => CARS.find(c => c[0] === id)?.[1] || id;
const LEVEL = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], FEELS = [['rally', 'Rally'], ['street', 'Street'], ['arcade', 'Arcade'], ['drift', 'Drift'], ['driftold', 'Drift (old)']], ON = [[false, 'Off'], [true, 'On']], TIMES = [['night', 'Night'], ['sunset', 'Sunset']], VIEWS = [['chase', 'Chase'], ['cockpit', 'Cockpit']];
export const RACES = Object.entries(STREET_RACES).map(([id, r]) => [id, r.name.replace(/^(Market Square|Dallas Street) Circuit$/, '$1')]);
const RIVALS = ['c5', 'm4', 'gt', 'kaze', 'a80'], starsOf = n => '★'.repeat(n) + '☆'.repeat(3 - n), cap = s => s[0].toUpperCase() + s.slice(1);

export function createScreens(app) {
  const { menu, save, S, career } = app, show = (title, list, o = {}) => { up = ''; redraw = null; menu.show({ title, list, cover: !app.game, deck: app.which === 'roam' && !!o.car && !title.endsWith('?'), ...o }); app.showcase(o.car || null, { room: o.room, style: o.style, middle: o.kind === 'shop', inside: o.inside, focus: o.focus }); }; // car: the one to show in the garage behind the menu
  const pick = (label, key, options, after) => ({ label, value: options.some(o => o[0] === S[key]) ? S[key] : options[0][0], options, set: v => { save.set(key, v); after?.(v); } }), slide = (label, key, after, step = 10) => ({ label, value: S[key], min: 0, max: 100, step, set: v => { save.set(key, v); after?.(v); } });
  const has = place => app.places().some(p => p[0] === place);

  // Two games, one engine. Each has its own title; the launcher is another page.
  const launcher = { label: 'Change game', go: () => { location.href = '/'; } }, options = { label: 'Settings', go: () => settings(title) };
  const mobile = () => app.phone ? [pick('Mobile', 'mobile', MOBILE, v => v === 'tilt' && app.tilt.ask())] : [];
  const title = () => app.which === 'roam' ? (app.scan(), show('Free Roam', [{ label: 'Career', tag: app.street.started ? `Level ${app.street.level}, ${money(app.street.money)}` : 'New', go: () => { ways = city.home; city.home(); } }, { label: 'Drive', tag: 'Alone or together', go: () => servers() }, { label: 'Street race', tag: `${wins(save.streetStatus)}/${RACES.length} done`, go: () => street() }, { label: 'Drift trials', tag: 'Solo', go: trials }, ...mobile(), options, launcher], { deck: true, kind: 'city' })) : show('Dusk Rally', [{ label: 'Career', tag: money(career.money), go: home }, { label: 'Quick drive', go: () => quick() }, ...mobile(), options, launcher]);
  // ---- free roam: the city, and its races
  let ways = null; // the screen this drive was started from, to come back to
  const HOUSTON = [['houston', 'Houston'], ...FEELS], TRIAL = [['houston', 'Houston'], ['drift', 'Drift']];
  // Your own career car, parts and all, or the one from the factory. Only the Houston feel drives on parts.
  const build = (car, feel) => S[feel] === 'houston' && app.street.owns(car) ? [pick('Car build', 'build', [['stock', 'Stock'], ['mine', 'My career car']])] : [];
  const setup = (self, name, rows, session, at = 0) => { ways = self; const car = CARS.some(c => c[0] === S.car) ? S.car : 'kaze';
    show(name, [{ label: 'Go', go: () => app.start({ place: 'houston', car, ...session }) }, ...rows, pick('Car', 'car', CARS, () => self(rows.length + 1)), pick('Driving feel', 'soloFeel', HOUSTON, () => self(rows.length + 2)), ...build(car, 'soloFeel'), pick('Time of day', 'time', TIMES),
      { label: 'Reset solo progress', go: resetSolo }, { label: 'Back', go: title }], { onBack: title, start: at, car }); };
  const wins = status => RACES.filter(([id]) => status(id) === 'done').length;
  const raceRows = (status, select) => RACES.map(([id, name]) => {
    const r = STREET_RACES[id], result = status(id);
    return { label: name, status: result, tag: MARK[result]?.tag || (r.open ? 'Sprint' : r.laps + ' laps'), go: () => select(id) };
  });
  const selectRace = () => show('Choose race', [
    ...raceRows(save.streetStatus, id => { save.set('street', id); street(1); }),
    { label: 'Back', go: () => street(1) },
  ], { onBack: () => street(1), start: Math.max(0, RACES.findIndex(([id]) => id === S.street)), car: S.car });
  const resetSolo = () => {
    const back = () => street(6);
    show('Reset solo progress?', [{ label: 'Cancel', go: back }, { label: 'Reset solo races', go: () => { save.resetStreets(); street(1); } }],
      { note: 'Clear all solo wins and attempts in Houston? Drift scores, best times, cars and Rally career stay saved.', onBack: back, start: 0, car: S.car });
  };
  const street = at => setup(street, 'Street race', [
    { label: 'Race', tag: streetLabel(RACES.find(([id]) => id === S.street)?.[1], save.streetStatus(S.street)), status: save.streetStatus(S.street), go: selectRace },
    pick('Rivals', 'level', LEVEL, () => street(2))], { route: S.street, race: { cars: RIVALS, level: S.level, laps: null } }, at);
  const solo = at => setup(solo, 'Drive alone', [], { route: null, race: null }, at);
  const points = n => n.toLocaleString('en-US') + ' pts';
  const trials = () => show('Drift trials', [
    ...Object.entries(DRIFTS).map(([id, r]) => ({ label: r.name, tag: points(save.driftBest(id)), go: () => trial(id, trials) })),
    { label: 'Back', go: title },
  ], { note: 'Solo high scores  ·  No rivals or time limit', onBack: title, car: own() });
  function trial(id, back) {
    const start = () => {
      if (!app.game) ways = trials;
      app.start({ place: 'houston', car: app.game?.carId || own(), route: id, drift: true, race: null });
    };
    show(DRIFTS[id].name, [
      { label: 'Start drift', tag: 'Best ' + points(save.driftBest(id)), go: start },
      ...(!app.game ? [pick('Car', 'car', CARS, () => trial(id, back)), pick('Driving feel', 'trialFeel', TRIAL, () => trial(id, back)), ...build(own(), 'trialFeel'), pick('Time of day', 'time', TIMES)] : []),
      { label: 'Back', go: back },
    ], { note: 'Hold a slide to build up to 10×. Straighten out or slow down to bank points. A hit wipes the current streak.', onBack: back, car: app.game ? null : own() });
  }
  // ---- free roam with a friend: a room for two, opened with a code or a link
  let redraw = null, up = ''; // up: which of these screens is showing, redraw: draws it again when something changes in the room
  const part = (name, again, ...a) => { show(...a); up = name; redraw = again; };
  const link = () => `${location.origin}/roam/?join=${app.pals.code}`, who = () => app.pals.friend.name, own = () => CARS.some(c => c[0] === S.car) ? S.car : 'kaze', myName = { label: 'Your name', text: true, value: S.name || '', hint: 'Player', set: v => { save.set('name', v.trim()); app.pals?.hello(); } };
  const copy = async () => { try { await navigator.clipboard.writeText(link()); copied = true; } catch { copied = null; } friend(); };
  // ---- the list of open rooms: what you see when you start the map. Join and you are on the road next to whoever is in it. A room stays open until both have left.
  const drive = o => app.start({ place: 'houston', car: own(), route: null, race: null, ...o }), enter = async (code, look = false) => { const p = await app.together(); await p.join(code); app.lobby.look(look); }, busyNote = (title, note, back) => { up = ''; redraw = null; menu.show({ title, note, list: [{ label: 'Back', go: back }], cover: !app.game, onBack: back }); };
  const go = async code => { busyNote('Houston', code ? 'Joining…' : 'Opening the room…', title); const { newCode } = await import('../net/together.js'); try { await enter(code || newCode()); } catch (e) { console.warn(e); } drive(); };
  let since = 0, count = 0, typed = '', copied = false;
  function servers() {
    ways = servers;
    if (up !== 'servers') { app.fetchHouston(); since = performance.now(); count = 0; app.together().then(() => { if (up === 'servers' && menu.open && !menu.loads) app.lobby.look(true).then(() => { if (up === 'servers' && menu.open && !menu.loads) servers(); }); }).catch(() => {}); setTimeout(() => { if (up === 'servers' && menu.open && !menu.loads) servers(); }, 9000); }
    const rooms = app.lobby?.rooms || [], first = up !== 'servers' || (rooms.length && !count) ? 0 : undefined; count = rooms.length; const away = f => () => { app.lobby?.look(false); f(); };
    part('servers', servers, 'Houston', [...rooms.map(r => ({ label: `${r.name}'s Houston`, tag: r.old ? 'Older version, reload' : r.players > 1 ? 'Full, 2 of 2' : r.racing ? 'Racing, 1 of 2' : 'Join, 1 of 2', dim: r.old || r.players > 1, go: () => { if (!r.old && r.players < 2) go(r.code); else app.sound.click('deny'); } })),
      { label: 'Open a room', tag: 'For you and a friend', go: () => go() }, { label: 'Drive alone', tag: 'Police patrols · 60 mph', go: away(() => solo()) }, pick('Car', 'car', CARS, () => servers()), pick('Driving feel', 'feel', FEELS), pick('Time of day', 'time', TIMES), { ...myName, value: S.name || '' }, { label: 'Room code', text: true, max: 8, value: typed, hint: 'ABC23', set: v => { typed = v; }, enter: () => typed.trim() && go(typed) }, ...(typed.trim() ? [{ label: 'Join with the code', go: () => go(typed) }] : []), { label: 'Back', go: away(title) }],
      { note: rooms.length ? 'Open rooms:' : performance.now() - since < 8500 ? 'Looking for open rooms…' : 'No rooms open right now. Open one and your friend sees it here.', onBack: away(title), start: first, car: own() });
  }
  // A link somebody sent (join = its code), or, while driving, everything about the room.
  function friend(join) {
    const g = app.game, P = app.pals; if (!g) { if (typeof join !== 'string') return servers(); const back = () => { history.replaceState(null, '', location.pathname); title(); };
      return part('friend', () => friend(join), 'Play with a friend', [{ label: 'Join', tag: cap(join.toUpperCase().slice(0, 8)), go: () => { history.replaceState(null, '', location.pathname); go(join); } }, { ...myName, value: S.name || '' }, pick('Car', 'car', CARS, () => friend(join)), pick('Driving feel', 'feel', FEELS), pick('Time of day', 'time', TIMES), { label: 'Back', go: back }], { note: 'Somebody wants to drive Houston with you.', onBack: back, car: own() }); }
    if (!P?.open) { const open = async code => { busyNote('Play with a friend', code ? 'Joining…' : 'Opening the room…', pause); const { newCode } = await import('../net/together.js'); try { await enter(code || newCode()); } catch (e) { console.warn(e); } copied = false; friend(); };
      return part('friend', () => friend(), 'Play with a friend', [{ label: 'Open this map to a friend', go: () => open() }, { ...myName, value: S.name || '' }, { label: 'Room code', text: true, max: 8, value: typed, hint: 'ABC23', set: v => { typed = v; }, enter: () => typed.trim() && open(typed) }, { label: 'Join with the code', go: () => typed.trim() && open(typed) }, { label: 'Back', go: pause }], { note: P?.note || 'Races are just the two of you, no computer drivers.', onBack: pause }); }
    const note = P.note || (P.here ? `${who()} is here, in the ${carName(P.friend.car)}. The room stays open until both of you have left.` : `Your room is open${S.listed ? ' and on the list under Drive' : ''}. Code ${P.code}. ${copied ? 'Link copied.' : copied === null ? 'Link: ' + link() : ''}`), solo = !g.route;
    part('friend', () => friend(), P.here ? who() : 'Your room', [{ label: 'Keep driving', go: app.resume }, ...(P.here ? [{ label: 'Race', tag: 'You two', go: () => races(friend) }] : []), ...(P.here && solo && app.beside() ? [{ label: `Go to ${who()}`, go: () => app.start({ place: 'houston', car: g.session.car, route: null, race: null, at: app.beside() }) }] : []), { label: 'Copy the link', tag: copied ? 'Copied' : P.code, go: copy }, { ...myName, value: S.name || '' }, { ...pick('On the room list', 'listed', ON, () => { app.listed(); friend(); }) }, { label: 'Leave the room', tag: P.here ? 'Drive on alone' : 'Closes it', go: () => { P.leave(); friend(); } }, { label: 'Back', go: pause }], { note, onBack: pause });
  }
  const race = id => { if (!app.pals.invite(id)) return friend(); if (app.game && !app.game.done && !app.game.outcome) app.resume(); else waiting(id); };
  const races = back => { part('races', () => app.pals.here ? races(back) : friend(), 'Race ' + who(), [...raceRows(app.pals.streetStatus, race), { label: 'Back', go: back }], { onBack: back, note: `${wins(app.pals.streetStatus)}/${RACES.length} done in this room. Pick a race to invite your friend.` }); };
  const waiting = id => { const back = () => { app.pals.cancel(); app.game ? app.resume() : friend(); }; part('waiting', null, who(), [{ label: 'Cancel', go: back }], { note: `Asked for the ${RACES.find(r => r[0] === id)[1]}. Waiting for an answer.`, onBack: back }); };
  const asked = () => { const a = app.pals.asking, no = () => { app.pals.decline(); app.game ? app.resume() : friend(); }; if (!a) return; part('asked', null, `${who()} wants to race`, [{ label: 'Race', tag: RACES.find(r => r[0] === a.route)[1], go: () => app.pals.accept() }, { label: 'Not now', go: no }], { onBack: no, start: 0 }); };
  // Something happened in the room. Only the menu cares here: while driving, the message is on the road (core/main.js).
  function friendly(what) {
    if (!menu.open || menu.loads) return; const g = app.game; if (g?.outcome && up === 'results') return results(g.outcome); if (what === 'asking') return asked(); if (up === 'asked' && !app.pals.asking) return g ? app.resume() : friend();
    if (what === 'rooms' && up !== 'servers') return; if (up === 'waiting' && (what === 'declined' || what === 'left')) return friend(); if (redraw && !(document.activeElement instanceof HTMLInputElement && what === 'friend')) redraw();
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
  const settings = back => show('Settings', [...mobile(), ...(app.phone ? [slide('Tilt sensitivity', 'tilt', null, 10)] : []), pick('Graphics', 'quality', [['auto', 'Automatic'], ['low', 'Performance'], ['medium', 'Balanced'], ['high', 'High'], ...(app.phone || navigator.deviceMemory <= 4 ? [] : [['ultra', 'Ultra']])], v => !app.vr && app.game?.quality.choose(v)), pick('FPS readout', 'fps', ON, app.setFps), pick('Speed', 'units', [['mph', 'mph'], ['km/h', 'km/h']]), pick('Best-lap ghost', 'ghost', ON), pick('Racing line', 'line', [['full', 'Full'], ['brake', 'Braking only'], ['off', 'Off']], v => app.game?.line.mode(v)),
    ...(app.which === 'roam' ? [
      pick('Traffic', 'traffic', [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], () => app.setTraffic()),
      { label: 'Tutorial', go: () => tour(app, show, () => settings(back)) },
    ] : []),
    ...(app.vrOK ? [{ label: 'VR', go: () => vr(() => settings(back)) }] : []),
    { label: 'Driving help', go: () => help(() => settings(back)) }, { label: 'Sound', go: () => volume(() => settings(back)) }, { label: 'Back', go: back }], { onBack: back });
  // VR: the seat in cm. In the headset the same rows are in the VR menu (Y), where the cockpit moves round you while you change them.
  const seat = (label, key) => ({ label, value: S[key], min: -30, max: 30, step: 2, set: v => save.set(key, v) });
  const vr = back => show('VR', [pick('Steering', 'vrSteer', [['wheel', 'Grab the wheel'], ['stick', 'Left stick']]), pick('Driving', 'vrDrive', [['real', 'Realistic'], ['game', 'Like on screen']]), pick('Gloves', 'vrGloves', [['fixed', 'Stay put'], ['slide', 'Slide on the wheel']]), seat('Seat height (cm)', 'vrUp'), seat('Seat forward (cm)', 'vrForward'), seat('Seat to the right (cm)', 'vrSide'), ...(app.game?.cabin && !app.vr ? [{ label: 'Enter VR', go: () => { app.resume(); app.enterVR(); } }] : []), { label: 'Back', go: back }],
    { onBack: back, note: app.game ? 'Grip buttons hold the wheel. Right trigger gas, left trigger brake, A handbrake, B nitrous, X joins a race, Y opens the VR menu.' : 'Start driving, then press Enter VR.' });
  const help = back => show('Driving help', [pick('Traction control', 'traction', ON), pick('Stability control', 'stability', ON), pick('ABS', 'abs', ON), slide('Stick response', 'steering', v => { app.input.steering = v; }, 5), { label: 'Stick deadzone', value: S.deadzone, options: [[3, '3%'], [5, '5%'], [7, '7%'], [10, '10%'], [15, '15%']], set: v => { save.set('deadzone', v); app.input.dead = v / 100; } }, slide('Brake response', 'brakes', null, 5), { label: 'Back', go: back }], { onBack: back });
  const volume = back => show('Sound', [slide('Volume', 'volume', app.volumes), slide('Engine', 'engine', app.volumes), slide('Tires and hits', 'effects', app.volumes), slide('Surroundings', 'ambience', app.volumes), { label: 'Back', go: back }], { onBack: back });
  function pause() {
    const g = app.game, own = !!g.session.career, roam = g.base.roam && g.route && !g.session.event && !own;
    show('Paused', [{ label: 'Resume', go: app.resume }, ...(own && !g.route && !g.job ? city.pauseRows() : []), ...(own && (g.route || g.job) ? [{ label: 'Leave the event', tag: city.chased() ? 'Counts as busted' : 'No pay', go: () => app.toStreet({ at: g.route ? null : app.here() }) }] : []), ...(g.course && !g.route ? [{ label: 'Map', tag: 'Plot a course', go: app.openMap }] : []), ...(app.which === 'roam' && !g.drift && !own ? [{ label: app.pals?.here ? who() : 'Play with a friend', tag: app.pals?.here ? 'Race, or go to them' : app.pals?.open ? 'Room ' + app.pals.code : 'Online', go: () => friend() }] : []), ...(g.route && !g.duel ? [{ label: 'Restart', go: app.again }] : []), ...(roam ? [{ label: 'Free roam', tag: g.duel ? 'Leave the race' : '', go: () => app.start({ place: g.placeId, route: null, car: g.session.car, at: g.duel ? app.here() : null }) }] : []), ...((roam || app.which === 'roam' && !g.route) && !(own && (g.job || city.chased())) ? [{ label: 'Time of day', tag: S.time === 'sunset' ? 'Change to night' : 'Change to sunset', go: () => { save.set('time', S.time === 'sunset' ? 'night' : 'sunset'); app.start({ ...g.session, at: g.route ? null : app.here() }); } }] : []), { label: 'Save my drive', tag: 'For Claude', go: app.saveDrive }, { label: 'Camera', value: S.view, options: VIEWS, set: app.setView }, { label: 'Settings', go: () => settings(pause) }, { label: g.session.event ? 'Leave the event' : own ? 'Quit to the menu' : 'Leave', tag: own && city.chased() ? 'Counts as busted' : '', go: out }],
      { note: (app.vr ? 'Y opens VR settings. Grip the wheel or use stick steering. Right trigger for gas, left for brake. A handbrake, B nitrous, X interact.' : app.phone && S.mobile === 'tilt' ? 'Turn the phone like a steering wheel. Gas on the right, brake on the left. Center makes the way you hold it now straight ahead. Hold Brake to reverse.' : app.phone && S.mobile === 'touch' ? 'Hold the arrows to steer. Hold Brake to reverse. Use the handbrake to slide.' : 'Controller: triggers for gas and brake, A handbrake, RB nitrous, Y camera, right stick looks around, View resets, D-pad up map. Keyboard: WASD or arrows, Space, Shift nitrous, C, R, M map. F3 shows FPS.') + (g.base.credit ? '\n' + g.base.credit + ', ODbL.' : ''), onBack: app.resume, start: 0 });
  }
  const out = () => { const e = app.game?.session.event; app.leave(); e ? list(EVENTS.findIndex(x => x.id === e)) : (ways || title)(); };
  function results(o) {
    if (o.event) return city.results(o);
    if (app.game.duel) return versus(o);
    const d = app.game.drift;
    if (d) return show(d.total > d.initial ? 'New best!' : 'Drift score', [
      { label: 'Go again', go: app.again }, { label: 'Drift trials', go: () => { app.leave(); trials(); } },
      { label: 'Free roam', go: () => drive({ car: o.session.car }) },
    ], { note: DRIFTS[o.session.route].name + '\n' + points(d.total) + '  ·  Best ' + points(d.best), start: 0 });
    const { session, place, pay, medal, table } = o, medals = session.race ? null : medalTimes(`${app.game.placeId}/${app.game.route.id}`, session.car, app.game.feel), old = app.game.outcomeOld;
    const lines = [table ? table.map((r, i) => `${i + 1}  ${r.me ? 'You' : r.name}, ${carName(r.id)}${r.time ? '  ' + clock(r.time) : ''}`).join('\n') : medal ? `${cap(medal)} medal.` : medals ? `Bronze is ${clock(medals.bronze)}.` : '', !table && (!old ? 'Your first time here. That is the one to beat.' : o.t < old ? `A new best, ${(old - o.t).toFixed(2)} s faster.` : `${(o.t - old).toFixed(2)} s off your best of ${clock(old)}.`), o.clean && 'Clean driving.', pay && pay.lines.map(l => `${l.label}  ${money(l.amount)}`).join('\n')].filter(Boolean).join('\n');
    show(table ? ['1st', '2nd', '3rd'][place - 1] || place + 'th' : clock(o.t), [{ label: 'Go again', go: app.again }, { label: session.event ? 'Back to events' : app.game.base.roam ? 'Free roam' : 'Change car or place', go: () => !session.event && app.game.base.roam ? app.start({ place: app.game.placeId, route: null, car: session.car, at: app.game.place.recovery?.(app.game.car) && null }) : out() }], { note: lines, start: 0 });
  }
  function versus(o) { // you two. The one still driving fills in when they arrive
    const g = app.game, table = g.race.standings(), place = table.findIndex(r => r.me) + 1, P = app.pals, again = P?.asking, them = table.find(r => !r.me), both = them.time && o.t;
    part('results', () => versus(o), place === 1 ? 'You won' : `${them.name} won`, [...(P?.here ? [{ label: again ? `Race: ${RACES.find(r => r[0] === again.route)[1]}` : 'Race again', tag: again ? `${who()} is ready` : P.asked ? 'Asked' : '', go: () => again ? P.accept() : app.again() }, { label: 'Another race', go: () => races(() => versus(o)) }] : []), { label: 'Free roam', go: () => app.start({ place: g.placeId, route: null, car: o.session.car, at: app.here() }) }],
      { note: table.map((r, i) => `${i + 1}  ${r.name}, ${carName(r.id)}  ${r.time ? clock(r.time) : /left/.test(r.name) ? '' : 'still driving'}`).join('\n') + (both ? `\n${Math.abs(table[0].time - table[1].time).toFixed(2)} s apart.` : ''), start: 0 });
  }
  const spot = s => { app.game.paused = true; if (s.shop) return city.enter(s.id); if (app.game.session.career) return city.events(s.id, app.resume); if (s.drift) return trial(s.id, app.resume); if (app.pals?.open) { const P = app.pals; return show(s.name, [{ status: s.status, tag: MARK[s.status]?.tag, label: P.here ? `Race ${who()}` : 'Your friend is not here yet', dim: !P.here, go: () => P.here ? race(s.id) : app.resume() }, { label: 'Keep driving', go: app.resume }], { onBack: app.resume, start: 0 }); } show(s.name, [{ status: s.status, tag: MARK[s.status]?.tag, label: 'Race', go: () => app.start({ place: app.game.placeId, route: s.id, car: app.game.session.car, race: { cars: RIVALS, level: S.level, laps: null } }) }, pick('Rivals', 'level', LEVEL), { label: 'Keep driving', go: app.resume }], { onBack: app.resume, start: 0 }); };
  const failed = session => show('Could not load', [{ label: 'Try again', go: () => app.start(session) }, { label: 'Back', go: title }], { note: 'Check the connection and try again.', cover: true });
  const city = createCareerScreens(app, { show, title, carName, without: (car, slot) => unavailable(car)[slot] || [] });
  const busted = bounty => bounty ? city.busted(bounty) : show('Busted', [{ label: 'Continue nearby', go: app.continueNearby }], {
    note: 'Heat cleared. Reach 10 mph or break contact before the five-second countdown ends to escape a pin.',
    onBack: app.continueNearby, start: 0,
  });
  return { refresh: city.refresh, busted, title, quick, home, pause, results, spot, failed, friend, friendly };
}
