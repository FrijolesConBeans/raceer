// The sound, rendered in headless Chrome without speakers: level, pitch, silence. It cannot say whether it is nice to listen to.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createEvents } from '../core/events.js';
import { createSound } from '../sound/index.js';
import { CARS } from '../drive/cars.js';

{ const e = createEvents(), s = createSound(e, {}), car = { spec: CARS.gt, rpm: 3000, wheels: [] }; s.start(); s.start(); s.update(.016, car, {}); s.click('go'); s.setVolumes({ master: .5 }); e.emit('hit', { strength: 5 }); s.dispose(); s.update(.016, car, {}); } // no Web Audio here: nothing throws
let chromium; try { chromium = createRequire(new URL('../tools/x.js', import.meta.url))('playwright').chromium; } catch {}
const chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome';
if (!chromium || !existsSync(chrome)) console.log('sound: no browser here, only the silent path was checked');
else {
  const browser = await chromium.launch({ executablePath: chrome }), page = await browser.newPage(), problems = []; page.on('console', m => m.type() !== 'log' && problems.push(m.text())); page.on('pageerror', e => problems.push(String(e)));
  await page.route('**/*', r => { const p = new URL(r.request().url()).pathname; r.fulfill(p === '/' ? { contentType: 'text/html', body: '<title>x</title>' } : { contentType: 'text/javascript', body: readFileSync(new URL('../..' + p, import.meta.url)) }); }); await page.goto('http://127.0.0.1/');
  const results = await page.evaluate(async CARS => {
    { let seed = 20261224; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647; } // the same noise every time, so the levels are too
    const { createSound } = await import('/next/sound/index.js'), { createEvents } = await import('/next/core/events.js'), RATE = 44100;
    const wheel = (surface, slipAngle, slipRatio) => ({ grounded: true, surface, slipAngle, slipRatio });
    // play(t) returns what the car is doing at time t; from..to is the part measured.
    async function render(id, seconds, play, { volumes, happen = {}, others } = {}) {
      const ctx = new OfflineAudioContext(1, RATE * seconds, RATE), events = createEvents(), s = createSound(events, { settings: { volumes } }, () => ctx); s.start(); const todo = Object.entries(happen).map(([t, f]) => [+t, f]);
      for (let k = 0; k < seconds * 60 - 1; k++) { const t = k / 60; ctx.suspend(t).then(() => { const p = play(t), w = wheel(p.surface || 'tarmac', p.slide || 0, p.spin || 0); s.update(1 / 60, { spec: p.cam ? { ...CARS[id], cam: p.cam } : CARS[id], rpm: p.rpm, gear: 3, speedKmh: p.kmh ?? 80, pos: { x: p.x || 0, y: 0, z: 0 }, wheels: [w, w, w, w] }, { throttle: p.gas, siren: p.siren, paused: p.paused, inside: p.inside, place: p.place || { id: 'akagi', wet: true } }); if (others) s.passing(1 / 60, others(t), { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, z: 0 }, yaw: 0 }); while (todo.length && todo[0][0] <= t) todo.shift()[1](events, s); ctx.resume(); }); }
      return (await ctx.startRendering()).getChannelData(0);
    }
    const part = (d, a, b) => d.subarray(Math.round(a * RATE), Math.round(b * RATE)), rms = d => Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length), db = x => +(20 * Math.log10(Math.max(x, 1e-9))).toFixed(1), peak = d => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    // The BS.1770 loudness filter (what LUFS uses): less weight on the lowest bass, more above 2 kHz.
    const heard = async d => { const c = new OfflineAudioContext(1, d.length, RATE), b = c.createBuffer(1, d.length, RATE), q = c.createBufferSource(), h = c.createBiquadFilter(), l = c.createBiquadFilter(); b.copyToChannel(d, 0); q.buffer = b; h.type = 'highshelf'; h.frequency.value = 1500; h.gain.value = 4; l.type = 'highpass'; l.frequency.value = 38; l.Q.value = -6; q.connect(h).connect(l).connect(c.destination); q.start(); return (await c.startRendering()).getChannelData(0); };
    const power = (d, f) => { let c = 0, s = 0; for (let i = 0; i < d.length; i++) { const w = .5 - .5 * Math.cos(6.28318 * i / d.length), a = 6.28318530718 * f * i / RATE; c += d[i] * w * Math.cos(a); s += d[i] * w * Math.sin(a); } return Math.hypot(c, s) / d.length; };
    const high = d => { let y = 0, a = 0, b = 0; for (const x of d) { y += .43 * (x - y); a += (x - y) ** 2; b += x * x; } return a / b; }; // share of the energy above about 4 kHz
    const loudest = (d, lo, hi) => { let best = 0, at = 0; for (let f = lo; f < hi; f += 3) { const p = power(d, f); if (p > best) { best = p; at = f; } } return at; };
    const only = k => ({ engine: 0, effects: 0, ambience: 0, [k]: .8 }), out = { cars: {}, levels: {} };
    for (const id in CARS) {
      const red = CARS[id].redline, revs = [.3, .6, .92].map(k => k * red), d = await render(id, 3, t => ({ rpm: revs[Math.min(2, Math.floor(t))], gas: .9 }), { volumes: only('engine') });
      out.cars[id] = { red, revs, loud: revs.map((r, i) => loudest(part(d, i + .55, i + .8), 30, 1900)), harsh: +(high(part(d, 2.5, 2.9)) * 100).toFixed(1), level: revs.map((r, i) => db(rms(part(d, i + .4, i + .9)))) };
      const idle = await heard(await render(id, 2, () => ({ rpm: 900, gas: 0, kmh: 0 }), { volumes: only('engine') })), e = await heard(d); out.cars[id].heard = [db(rms(part(idle, 1, 1.9))), ...revs.map((r, i) => db(rms(part(e, i + .4, i + .9))))]; // idle, then the three revs above
    }
    // How much the idle comes and goes: loudness in slices of 40 ms, spread over average.
    const choppy = async (id, cam, rpm = 900) => { let seed = 20261224; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647; /* every camshaft gets the same noise, however many cars came before */ const d = await render(id, 4, () => ({ rpm, gas: 0, kmh: 0, cam }), { volumes: only('engine') }), s = Array.from({ length: 70 }, (_, i) => rms(part(d, 1 + i * .04, 1.04 + i * .04))), mean = s.reduce((a, b) => a + b) / s.length; return +(Math.sqrt(s.reduce((a, x) => a + (x - mean) ** 2, 0) / s.length) / mean).toFixed(3); };
    out.chop = { gt: await choppy('gt', 0), charger: [await choppy('charger', 0), await choppy('charger', 1), await choppy('charger', 2), await choppy('charger', 3)], revving: await choppy('charger', 3, 4500) };
    out.idles = {}; for (const id in CARS) { const d = part(await render(id, 3, () => ({ rpm: 900, gas: 0, kmh: 0 }), { volumes: only('engine') }), 1, 2.8); out.idles[id] = { note: loudest(d, 20, 260), bright: +(high(d) * 1000).toFixed(2), chop: await choppy(id, 0) }; }
    const full = t => ({ rpm: 3000 + 3400 * (t % 1), gas: 1, kmh: 170, slide: .5, spin: .4, place: { id: 'desert' } }), crash = (e, s) => { e.emit('hit', { strength: 20 }); e.emit('land', { air: 1.5 }); e.emit('shift', {}); s.click('go'); };
    const worst = await render('c5', 2, full, { volumes: { master: 1, engine: 1, effects: 1, ambience: 1 }, happen: { 1: crash, 1.02: crash, 1.5: crash } }); out.peak = peak(worst); out.bad = worst.some(x => !Number.isFinite(x));
    const stop = await render('gt', 3, t => ({ rpm: 5000, gas: 1, slide: .4, paused: t > 1.5 })); out.before = db(rms(part(stop, 1, 1.4))); out.after = db(peak(part(stop, 2, 3)));
    const steps = d => { let m = 0; for (let i = 1; i < d.length; i++) m = Math.max(m, Math.abs(d[i] - d[i - 1])); return m; }; out.edge = steps(part(stop, 1.45, 1.8)) / steps(part(stop, 1, 1.4));
    const L = out.levels, m = async (name, k, play, place) => L[name] = db(rms(part(await render('gt', 1.6, t => ({ rpm: 900, gas: 0, kmh: 0, place, ...play }), { volumes: only(k) }), 1, 1.5)));
    await m('siren close', 'effects', { siren: 5 });
    await m('siren distant', 'effects', { siren: 150 });
    await m('siren off', 'effects', { siren: 190 });
    await m('engine idle', 'engine', {}); await m('engine flat out', 'engine', { rpm: 6000, gas: 1 }); await m('engine flat out, cockpit', 'engine', { rpm: 6000, gas: 1, inside: true }); await m('engine off the gas', 'engine', { rpm: 4000 });
    await m('road at 60', 'effects', { kmh: 60 }, { id: 'desert' }); await m('road at 180', 'effects', { kmh: 180 }, { id: 'desert' }); await m('gravel at 80', 'effects', { kmh: 80, surface: 'dirt' }); await m('squeal', 'effects', { kmh: 80, slide: .4 }, { id: 'desert' }); await m('slide in the wet', 'effects', { kmh: 80, slide: .4 });
    for (const id of ['akagi', 'momiji', 'desert', 'houston']) await m(id, 'ambience', {}, { id });
    const rails = { id: 'east-end', crossingBells: () => [{ x: 0, z: 0 }], trainsNow: () => [] }; for (const x of [10, 75, 200]) await m(`crossing bell at ${x} m`, 'ambience', { x }, rails); await m('no bell', 'ambience', { x: 10 }, { id: 'east-end' });
    // A car that comes past at 35 m/s, 4 m away: its note is higher on the way in than on the way out, and it is loudest next to you.
    { const one = { pos: { x: 4, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 35 }, rpm: 4000 }, d = await render('gt', 4, () => ({ rpm: 900, gas: 0, kmh: 0, place: { id: 'desert' } }), { volumes: only('effects'), others: t => { one.pos.z = (t - 2) * 35; return [one]; } }), note = 4000 / 120 * 6;
      out.passing = { coming: loudest(part(d, 1.1, 1.6), note * .8, note * 1.25), going: loudest(part(d, 2.4, 2.9), note * .8, note * 1.25), near: db(rms(part(d, 1.9, 2.1))), far: db(rms(part(d, .3, .6))), note }; }
    // The underpass answers back: after the gas is let go and the engine is quiet, the walls still ring.
    { const deep = { id: 'houston', underpass: true, heightAt: () => -5 }, open = { id: 'desert' }, tail = async place => { const d = await render('charger', 3, t => ({ rpm: t < 1.5 ? 5500 : 700, gas: t < 1.5 ? 1 : 0, kmh: 0, place }), { volumes: only('engine') }); return [db(rms(part(d, 1, 1.4))), db(rms(part(d, 1.6, 1.8)))]; }; out.echo = { deep: await tail(deep), open: await tail(open) }; }
    out.gas = await (async () => { const d = await render('m4', 4, t => ({ rpm: 4500, gas: t < 2 ? 1 : 0, kmh: 0 }), { volumes: only('engine') }); return { on: +(high(part(d, 1, 1.9)) * 1000).toFixed(2), off: +(high(part(d, 3, 3.9)) * 1000).toFixed(2), gap: +(db(rms(part(d, 1, 1.9))) - db(rms(part(d, 3, 3.9)))).toFixed(1) }; })();
    { let seed = 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647; } // from here on whatever came before does not change the birds
    out.ring = []; for (const place of [rails, { id: 'east-end' }]) for (const x of [10, 75, 200]) out.ring.push(db(power(part(await render('gt', 3, () => ({ rpm: 900, gas: 0, kmh: 0, x, place }), { volumes: only('ambience') }), 1, 2.9), 1303))); // the bell's own note, since birds and traffic come and go
    return out;
  }, CARS);
  { // The browser takes the sound away, and it comes back by itself
    const live = await chromium.launch({ executablePath: chrome, args: ['--autoplay-policy=no-user-gesture-required'] }), p = await live.newPage();
    await p.route('**/*', r => { const path = new URL(r.request().url()).pathname; r.fulfill(path === '/' ? { contentType: 'text/html', body: '<title>x</title>' } : { contentType: 'text/javascript', body: readFileSync(new URL('../..' + path, import.meta.url)) }); }); await p.goto('http://127.0.0.1/');
    const back = await p.evaluate(async spec => {
      const { createSound } = await import('/next/sound/index.js'), { createEvents } = await import('/next/core/events.js'), made = [], wait = ms => new Promise(r => setTimeout(r, ms));
      const s = createSound(createEvents(), {}, () => { const c = new AudioContext(); made.push(c); return c; }), w = { grounded: true, surface: 'tarmac', slipAngle: 0, slipRatio: 0 }, drive = async (sec, rpm = 2000) => { for (let t = 0; t < sec; t += .05) { s.update(.05, { spec, rpm, gear: 2, speedKmh: 40, pos: { x: 0, y: 0, z: 0 }, wheels: [w, w, w, w] }, { throttle: .5, place: { id: 'houston' } }); await wait(50); } };
      const before = s.silent; s.start(); await drive(.5); const on = !s.silent; await made[0].suspend(); const off = s.silent; await drive(1.2); const again = !s.silent; await drive(.2, NaN); await drive(.2);
      Object.defineProperty(made[0], 'currentTime', { value: 5 }); await drive(2.6); return { before, on, off, again, contexts: made.length, end: !s.silent, old: made[0].state };
    }, CARS.charger); await live.close(); assert.deepEqual(back, { before: true, on: true, off: true, again: true, contexts: 2, end: true, old: 'closed' });
  }
  await browser.close(); console.log(JSON.stringify(results, null, 1).replace(/\n\s+(-?[\d.]+,?)(?=\n)/g, ' $1'));
  assert(results.levels['siren close'] > results.levels['siren distant'] + 6 && results.levels['siren distant'] > results.levels['siren off'] + 6);
  assert.deepEqual(problems, []); assert(!results.bad, 'no broken samples'); assert(results.peak < 1, 'peak ' + results.peak); assert(results.after < -80, 'silent when paused ' + results.after); assert(results.before > -35, 'audible before'); assert(results.edge < 1.5, 'no click on pause');
  { const { coming, going, near, far, note } = results.passing; assert(coming > note * 1.05 && going < note * .95, `a passing car drops in pitch: ${coming} then ${going}`); assert(near > far + 10, 'and is loudest next to you'); }
  { const { deep, open } = results.echo; assert(deep[1] - deep[0] > open[1] - open[0] + 2, `the underpass rings on: ${deep} against ${open}`); }
  assert(results.gas.on > results.gas.off * 1.5 && results.gas.gap > 4 && results.gas.gap < 14, 'on the gas is brighter and louder than off it: ' + JSON.stringify(results.gas));
  { const [near, mid, far, ...none] = results.ring, quiet = Math.max(...none); assert(near > mid + 3 && mid > quiet + 6, 'the crossing bell is heard, louder when closer: ' + results.ring); assert(far < quiet + 6, 'and not far away'); assert(results.levels['crossing bell at 10 m'] < results.levels['engine idle'], 'and stays under the engine'); }
  { const all = Object.entries(results.idles); for (const [i, [a, x]] of all.entries()) for (const [b, y] of all.slice(i + 1)) assert(Math.abs(x.note / y.note - 1) > .04 || Math.abs(x.chop - y.chop) > .03 || Math.abs(Math.log(x.bright / y.bright)) > .2, `${a} and ${b} idle alike`); }
  { const { gt, charger, revving } = results.chop; assert(charger[0] > gt * 1.5, 'the Charger lopes by itself'); assert(charger.every((c, i) => !i || c > charger[i - 1] * 1.08), 'each camshaft is choppier: ' + charger); assert(revving < charger[0], 'and it clears up with revs: ' + revving); }
  for (const [i, most] of [5, 3.5, 1.5, 1.5].entries()) { const l = Object.values(results.cars).map(c => c.heard[i]), gap = Math.max(...l) - Math.min(...l); assert(gap <= most, `the engines are ${gap.toFixed(1)} dB apart at ${['idle', 'low', 'middle', 'high'][i]} revs: ${l}`); }
  for (const id in results.cars) { const { revs, loud } = results.cars[id], cyl = { c5: 8, charger: 8, mustang: 8, jeep: 8, svj: 12, suzume: 4 }[id] || 6; assert(loud[0] < loud[1] && loud[1] < loud[2], `${id} pitch climbs: ${loud}`); assert(results.cars[id].harsh < 25, id + ' is harsh'); loud.forEach((f, i) => { const order = f / (revs[i] / 120) / (cyl / 2); assert(Math.abs(order - Math.round(order)) < .12, `${id} at ${revs[i]} rpm rings at ${f} Hz, not a note of the engine`); }); }
}
