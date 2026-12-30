// All the sound, made in code with Web Audio: no files to download. Call start() from the first click or button press
// (browsers insist), then update() every frame, also while paused. With no Web Audio, or before start(), every call does nothing.
import { ENGINES, wave } from './engines.js';
import { AMBIENCE } from './ambience.js';
import { loops as pulses, echo, LOW, HIGH } from './combustion.js';
import { spaceOf } from './space.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), VOLUMES = { master: .8, engine: .8, effects: .8, ambience: .7 };
// What the tyres sound like on each surface: roll = rolling noise level, at = its pitch (Hz), squeal = how much they sing when sliding, stones = grit thrown up,
// air = the high part of it [Hz, level]: spray on a wet road, the hiss of sand, the crunch of gravel.
const GROUND = { tarmac: { roll: .5, at: 420, squeal: 1, stones: 0, air: [2600, .05] }, wet: { roll: .8, at: 1300, squeal: .3, stones: 0, air: [4600, .42] }, packed: { roll: .9, at: 520, squeal: 0, stones: .35, air: [1900, .16] }, dirt: { roll: 1, at: 600, squeal: 0, stones: .8, air: [1700, .24] },
  sand: { roll: 1.1, at: 330, squeal: 0, stones: .1, air: [2900, .40] }, verge: { roll: .9, at: 300, squeal: 0, stones: .25, air: [2300, .22] }, gravel: { roll: 1.3, at: 750, squeal: 0, stones: 1, air: [2100, .46] } };

function noises(ctx) { // four seconds of white and of pink noise; the ends are blended so the loops have no seam
  const n = Math.round(ctx.sampleRate * 4), fade = Math.round(ctx.sampleRate * .1), make = next => { const b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), raw = Float32Array.from({ length: n + fade }, next); for (let i = 0; i < n; i++) { const k = Math.min(1, i / fade); d[i] = raw[i] * Math.sqrt(k) + (k < 1 ? raw[n + i] * Math.sqrt(1 - k) : 0); } return b; };
  let a = 0, b = 0, c = 0; const white = () => Math.random() * 2 - 1;
  return { white: make(white), pink: make(() => { const w = white(); a = .997 * a + .03 * w; b = .963 * b + .075 * w; c = .57 * c + .27 * w; return (a + b + c + w * .05) * .9; }) };
}

export function createSound(events, save, makeContext = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)({ latencyHint: 'interactive' })) {
  let ctx = null, N, out, world, clicks, bus, body, motor, boom, room, back, space = 0, spaceT = 0, squealT = 0, loops, engine = null, idling = null, ambience = null, stoneT = 0, popT = 0, gasHeld = 0, volumes = { ...VOLUMES, ...save?.settings?.volumes }, dead = false, light = false; // light: a phone gets a shorter echo and fewer passing cars
  const off = [], doc = globalThis.document;
  // ---- small building blocks
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; to && g.connect(to); return g; };
  const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; to && b.connect(to); return b; };
  const noise = (kind, to, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = N[kind]; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * 3); return s; };
  const set = (param, v, tau = .04) => { if (Number.isFinite(v) && (Math.abs((param._to ?? 1e9) - v) > 1e-4 * Math.abs(v) + 1e-6)) { param._to = v; param.setTargetAtTime(v, ctx.currentTime, tau); } }; // everything glides, nothing jumps
  const envelope = (level, attack, length, to, when) => { const g = gain(0, to), t = ctx.currentTime + when; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.exponentialRampToValueAtTime(level * .001, t + attack + length); g.gain.linearRampToValueAtTime(0, t + attack + length + .01); return g; };
  const play = (src, g, length, when, extra) => { const t = ctx.currentTime + when; src.start(t, ...extra); src.stop(t + length + .1); src.onended = () => { try { g.disconnect(); src.disconnect(); } catch {} }; };
  function burst(to, { kind = 'white', type = 'bandpass', f, q = 1, level, attack = .003, length, when = 0 }) { const g = envelope(level, attack, length, to, when), b = filter(type, f, q, g), s = ctx.createBufferSource(); s.buffer = N[kind]; s.loop = true; s.connect(b); play(s, g, attack + length, when, [Math.random() * 3]); }
  function tone(to, { from, to: end = from, level, attack = .003, length, when = 0, type = 'sine' }) { const g = envelope(level, attack, length, to, when), o = ctx.createOscillator(), t = ctx.currentTime + when; o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(end, t + attack + length); o.connect(g); play(o, g, attack + length, when, []); }
  const kit = () => ({ ctx, gain, filter, noise, set, burst, tone });

  function build() {
    N = noises(ctx);
    // master -> limiter -> a last soft ceiling that can never reach full scale
    const ceiling = ctx.createWaveShaper(); ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = i / 1024 - 1, a = Math.abs(x); return Math.sign(x) * (a < .6 ? a : .6 + .32 * Math.tanh((a - .6) / .32)); }); ceiling.connect(ctx.destination);
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -12; limit.knee.value = 8; limit.ratio.value = 14; limit.attack.value = .003; limit.release.value = .18; limit.connect(gain(.5, ceiling)); // the browser's compressor adds its own boost, this takes it back
    out = gain(volumes.master, limit); world = gain(0, out); clicks = gain(volumes.effects, out);
    bus = { engine: gain(volumes.engine, world), effects: gain(volumes.effects, world), ambience: gain(volumes.ambience, world) }; body = filter('lowpass', 15000, .4, bus.effects);
    // From the seat the engine comes through the bulkhead: less top, and the cabin booms along at its own pitch.
    motor = filter('lowpass', 17000, .3, bus.engine); boom = filter('peaking', 118, 1.1, motor); boom.gain.value = 0;
    // What comes back from walls: the underpass, a street between tall buildings, a little from a wood. It hangs on the same switch as the rest, so a pause is silent.
    room = null; if (ctx.createConvolver) { room = ctx.createConvolver(); room.normalize = true; room.buffer = echo(ctx, light ? .7 : 1.5); room.connect(back = gain(0, world)); for (const b of [bus.engine, bus.effects]) b.connect(room); } space = 0; spaceT = 0; // body = the car's cabin shutting sound out
    const roll = gain(0, body), rollF = filter('bandpass', 420, .5, roll), rumble = gain(0, body), wind = gain(0, body), windF = filter('bandpass', 500, .5, wind), sing = gain(0, body), a = filter('bandpass', 800, 13, sing), b = filter('bandpass', 1500, 16, gain(.45, sing)), scrub = gain(0, body), scrubF = filter('bandpass', 320, .8, scrub);
    const c = filter('bandpass', 2300, 20, gain(.22, sing)), hiss = gain(0, body), hissF = filter('bandpass', 2600, .6, hiss), gust = gain(0, body), gustF = filter('bandpass', 1500, 1.6, gust), flutter = gain(0); noise('white', c, .8); noise('white', hissF, .9); noise('white', gustF, .7);
    noise('pink', filter('lowpass', 11, .5, flutter), .7); for (const q of [a, b, c]) if (q.detune) flutter.connect(q.detune); // rubber sticks and slips: the note is never still
    noise('pink', rollF); noise('pink', filter('lowpass', 95, .5, rumble), .8); noise('pink', windF); noise('white', a); noise('white', b, .9); noise('pink', scrubF, .7);
    loops = { roll, rollF, rumble, wind, windF, sing, a, b, c, scrub, hiss, hissF, gust, gustF, flutter };
  }

  // The blow-off valve: a rush that falls in pitch, and at half boost the flutter of air chopped by the wheel.
  function sigh(to, k) { const t = ctx.currentTime, g = envelope(.17 * k, .012, .34, to, 0), f = filter('bandpass', 4200, .8, g), s = ctx.createBufferSource(); s.buffer = N.white; s.loop = true; f.frequency.setValueAtTime(4600, t); f.frequency.exponentialRampToValueAtTime(1500, t + .34); s.connect(f); play(s, g, .35, 0, [Math.random() * 3]); if (k < .85) for (let i = 0; i < 5; i++) burst(to, { f: 1500 - i * 120, q: 1.6, level: .10 * k * (1 - i * .16), attack: .004, length: .03, when: .03 + i * (.044 + i * .004) }); }
  // Every engine sits at the same loudness: trim = dB at idle, and at .3, .6 and .92 of the redline (tests/sound.mjs measures them).
  const evened = (t, r, rest) => { const i = r < .6 ? 0 : 1, k = clamp((r - [.3, .6][i]) / [.3, .32][i], 0, 1), driven = t[i + 1] + (t[i + 2] - t[i + 1]) * k; return 10 ** ((driven + (t[0] - driven) * rest) / 20); };
  // Which engine a car has in it: after a swap that is another car's, and a turbo or supercharger from the shop whistles too.
  const motorOf = spec => (spec.voice || spec.id) + (spec.turbo ? '+turbo' : spec.blown ? '+blower' : '');
  function createEngine(id, to = boom) {
    const [voice, extra] = id.split('+'), base = ENGINES[voice] || ENGINES.gt, E = extra ? { ...base, turbo: true, belt: extra === 'blower' } : base, mix = gain(0, to), tone1 = filter('lowpass', 1200, .5, mix), parts = [mix, tone1]; let last = tone1;
    const box = (type, f, q, db) => { const p = filter(type, f, q); p.gain.value = db; p.connect(last); parts.push(p); return last = p; }; for (const [f, q, db] of E.body) box('peaking', f, q, db); // the exhaust and body ring at fixed pitches while the note climbs through them
    const chop = gain(1, last), pre = gain(1, chop), soft = gain(0, pre), loud = gain(0, pre), [low, high] = [[1.05, soft], [0, loud]].map(([dull, to]) => { const o = ctx.createOscillator(); o.setPeriodicWave(wave(ctx, E, dull)); o.connect(to); return o; });
    // The engine itself: two loops made cylinder by cylinder, faded over as the revs climb. The waves under them keep the note firm.
    const fire = pulses(ctx, voice, E).map(b => { const g = gain(0, pre), q = ctx.createBufferSource(); q.buffer = b; q.loop = true; q.connect(g); q.start(0, Math.random() * b.duration); return { q, g }; });
    const note = ctx.createOscillator(), firm = gain(0, pre); note.connect(firm); note.frequency.value = 8 * E.cyl; note.start(); // the beat of the cylinders itself, so the pitch you follow is always the engine's
    const drift = gain(14); low.detune && [low, high, note].forEach(o => drift.connect(o.detune)); const wander = noise('pink', filter('lowpass', 9, .5, drift), .5); // no engine holds a perfectly steady note
    const breath = gain(0, pre), pulse = gain(0); high.connect(pulse); pulse.connect(breath.gain); const air = noise('pink', filter('bandpass', E.breath, .6, breath)); // air rushing in time with the cylinders
    // The lope of a big cam at idle: the cylinders fire unevenly, so the sound and a little of the pitch come and go twice for every four turns, and never quite the same.
    const beat = ctx.createOscillator(), depth = gain(0, chop.gain), sag = gain(0); beat.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0, 1, .15, .5, .1, .3]), new Float32Array([0, .2, .7, -.3, .35, 0]))); beat.connect(depth); beat.connect(sag);
    low.detune && [low, high].forEach(o => sag.connect(o.detune)); const uneven = gain(0, chop.gain), stumble = noise('pink', filter('lowpass', 5, .5, uneven), .6);
    const src = [low, high, note, wander, air, beat, stumble, ...fire.map(x => x.q)]; let whistle = null, hiss = null, spool = 0;
    if (E.turbo) { hiss = gain(0, mix); whistle = ctx.createOscillator(); whistle.frequency.value = 2000; whistle.connect(hiss); const w = noise('white', filter('bandpass', 5200, 1.2, gain(.5, hiss))); src.push(whistle, w); whistle.start(); }
    low.frequency.value = high.frequency.value = 8; low.start(); high.start(); beat.frequency.value = 3.7; beat.start();
    return { id, E, out: mix,
      update(car, gas, inside, dt, blown = true) { blown ||= !!extra; // blown: false on a Charger without its supercharger, which has nothing to whistle
        const red = car.spec.redline, r = clamp(car.rpm / red, .05, 1.1), rest = clamp((1900 - car.rpm) / 1000, 0, 1), hz = Math.max(5, (car.rpm + (E.idle.rpm - 900) * rest) / 120), tone = 1 + (E.idle.tone - 1) * rest * (1 - gas), load = car.gear < 0 ? .5 : gas;
        set(low.frequency, hz, .018); set(high.frequency, hz, .018); set(note.frequency, hz * E.cyl, .018); set(firm.gain, (E.firm || 1) * (.10 + .26 * load) * (1 - .35 * r), .05); const up = clamp((hz * 120 - 2700) / 2300, 0, 1); fire.forEach(({ q, g }, i) => { set(q.playbackRate, hz * 120 / (i ? HIGH : LOW), .018); set(g.gain, (i ? Math.sin(up * 1.571) : Math.cos(up * 1.571)) * (.44 + .42 * load) * (.72 + .28 * r), .05); });
        set(soft.gain, .30 - .17 * load, .05); set(loud.gain, (.06 * tone + .34 * load) * (.55 + .45 * r), .05); set(pulse.gain, (.1 + .5 * load) * r, .06);
        set(tone1.frequency, (inside ? .72 : 1) * tone * (560 + E.bright * 1.25 * r * (.30 + .70 * load)), .06); set(mix.gain, E.level * (.3 + .32 * r + .38 * load * (.5 + .5 * r)) * (inside ? .70 : 1) * evened(E.trim, r, rest), .05);
        const cam = car.spec.cam || 0, idle = clamp(1 - (car.rpm - 1000) / (1300 + 500 * cam), 0, 1) * (1 - .85 * gas), lope = Math.min(1, E.idle.lope + (cam && .06 + .15 * cam)) * idle;
        set(beat.frequency, hz * E.idle.beat, .05); set(depth.gain, lope, .08); set(sag.gain, 55 * lope, .08); set(uneven.gain, .5 * lope, .08);
        if (E.turbo) { spool += ((car.spec.turbo ? car._boost || 0 : gas * clamp(r * 1.5 - .3, 0, 1)) - spool) * Math.min(1, dt * (gas > .3 ? 2.6 : 6)); set(whistle.frequency, 1700 + 4200 * spool, .05); set(hiss.gain, .018 * spool * spool * blown, .05); if (blown && !E.belt && gasHeld > .7 && gas < .15 && spool > .45) { sigh(mix, spool); spool *= .3; } }
      },
      cut(gas = 0) { if (gas > .75 && E.pops > .25 && Math.random() < .5) burst(mix, { kind: 'pink', type: 'lowpass', f: 900, q: 1.4, level: E.pops * .9, attack: .002, length: .05, when: .03 }); set(pre.gain, .22, .008); pre.gain.setTargetAtTime(pre.gain._to = 1, ctx.currentTime + .07, .03); },
      // Fuel that burns in the exhaust: mostly a mutter, now and then a crack.
      pop() { const n = 1 + Math.floor(Math.random() * 3), crack = Math.random() < .16; for (let i = 0; i < n; i++) burst(mix, { kind: 'pink', type: 'lowpass', f: 420 + Math.random() * 900, q: 1.5, level: E.pops * (.4 + Math.random() * .6), attack: .002, length: .035 + Math.random() * .05, when: i * (.03 + Math.random() * .035) }); if (crack) { burst(mix, { kind: 'white', type: 'bandpass', f: 1300 + Math.random() * 900, q: .8, level: E.pops * 1.1, attack: .001, length: .045 }); tone(mix, { from: 190, to: 70, level: E.pops * .8, attack: .001, length: .07 }); } },
      stop() { set(mix.gain, 0, .05); for (const s of src) s.stop(ctx.currentTime + .4); high.onended = () => parts.forEach(p => p.disconnect()); } };
  }

  function update(dt, car, { inside = false, paused = false, place, throttle = 0, siren = Infinity, boost = false, blown = true } = {}) {
    if (!ctx || dead) return; if (car && !paused) keepAlive(dt); const t = ctx.currentTime, live = car && !paused, id = place?.id || place;
    world.gain.cancelScheduledValues(t); world.gain.setTargetAtTime(live ? 1 : 0, t, live ? .08 : .03); if (!live) return;
    world.gain.setTargetAtTime(0, t + .6, .08); // if the game stops calling, the sound fades by itself
    if (boost && !loops.jet) { loops.jet = gain(0, body); noise('white', filter('bandpass', 2600, .7, loops.jet)); noise('pink', filter('lowpass', 260, .7, loops.jet), .7); } // nitrous, made the first time it is used
    if (loops.jet) set(loops.jet.gain, boost ? .16 : 0, boost ? .05 : .12);
    // One distance-attenuated wail for the nearest pursuing car, on the existing effects bus.
    if (siren < 180 && !loops.wail) {
      const amp = gain(0, body), osc = ctx.createOscillator(), sweep = ctx.createOscillator();
      osc.type = 'triangle'; osc.frequency.value = 870;
      sweep.frequency.value = .72; sweep.connect(gain(285, osc.frequency));
      osc.connect(amp); osc.start(); sweep.start(); loops.wail = amp;
    }
    if (loops.wail) set(loops.wail.gain, .075 * Math.max(0, 1 - siren / 180), .12);
    if ((spaceT -= dt) < 0) { spaceT = .2; space = spaceOf(place, car.pos); if (back) set(back.gain, space * (inside ? .55 : .95), .25); }
    set(motor.frequency, inside ? 2600 : 17000, .1); set(boom.gain, inside ? 5 : 0, .1);
    if (engine?.id !== motorOf(car.spec)) { engine?.stop(); engine = createEngine(motorOf(car.spec)); }
    if (ambience?.id !== id) { ambience?.stop(); ambience = id ? { id, ...(AMBIENCE[id] || AMBIENCE.desert)(kit(), bus.ambience, place) } : null; }
    ambience?.update(dt); const gas = clamp(throttle || 0, 0, 1), v = car.speedKmh / 3.6, L = loops, red = car.spec.redline;
    engine.update(car, gas, inside, dt, blown); gasHeld = Math.max(gas, gasHeld - dt * 1.6);
    if (car.spec.cam > 1 && gas < .05 && car.rpm < 1400 && (popT -= dt) < 0) { popT = .35 + Math.random() * 1.3; burst(engine.out, { kind: 'pink', type: 'lowpass', f: 420, q: 1.2, level: .1 * car.spec.cam, attack: .003, length: .07 }); } // the big cams spit at idle
    if (gas < .1 && gasHeld > .35 && car.rpm > red * .55 && (popT -= dt) < 0) { popT = .05 + Math.random() * .16; if (engine.E.pops) engine.pop(); }

    let roll = 0, at = 0, airF = 0, air = 0, stones = 0, sing = 0, scrub = 0, n = 0;
    for (const w of car.wheels) { if (!w.grounded) continue; const wet = place?.wet && w.surface === 'tarmac', G = GROUND[wet ? 'wet' : w.surface] || GROUND.tarmac, over = Math.hypot(w.slipAngle / .16, w.slipRatio / .13), slide = clamp((over - .85) / 1.6, 0, 1) * clamp(Math.max(v, Math.abs(w.slipRatio) * 4) / 7, 0, 1); n++; roll += G.roll; at += G.at; airF += G.air[0]; air += G.air[1] * (1 + slide); stones += G.stones * (.25 + slide); sing = Math.max(sing, slide * G.squeal); scrub = Math.max(scrub, slide * (1.2 - .7 * G.squeal)); }
    if (n) { roll /= 4; at /= n; airF /= n; air /= 4; stones /= 4; } const pace = clamp(v / 45, 0, 1.4);
    set(L.roll.gain, .42 * roll * pace ** .8 * (n ? 1 : 0)); if (n) set(L.rollF.frequency, at * (.7 + .6 * pace), .1); set(L.rumble.gain, 1.1 * roll * pace * (inside ? 1.5 : 1) + railway(dt, car.pos || { x: 1e9, z: 0 }, place)); set(L.wind.gain, .3 * pace * pace, .1); set(L.windF.frequency, 260 + 620 * pace, .1); set(L.gust.gain, (inside ? .05 : .15) * Math.max(0, pace - .45) ** 2 * 4, .15); set(L.gustF.frequency, 1100 + 900 * pace, .15);
    set(L.hiss.gain, .5 * air * pace * (n ? 1 : 0), .06); if (n) set(L.hissF.frequency, airF * (.8 + .4 * pace), .1);
    set(L.sing.gain, 1.4 * sing ** 1.4, .05); if ((squealT -= dt) < 0) { squealT = .08 + Math.random() * .16; L.wobble = Math.random(); } const pitch = (610 + 250 * sing + 3 * v) * (.965 + .07 * (L.wobble || .5)); set(L.a.frequency, pitch, .05); set(L.b.frequency, pitch * 1.93, .05); set(L.c.frequency, pitch * 3.12, .05); set(L.flutter.gain, 260 * Math.min(1, sing * 2), .1); set(L.scrub.gain, .55 * scrub, .05); set(body.frequency, inside ? 1100 : 15000, .1);
    if (stones && v > 3 && (stoneT -= dt * stones * pace * 40) < 0) { stoneT = .5 + Math.random(); burst(body, { f: 1400 + Math.random() * 2600, q: 5, level: .05 + .1 * Math.random() * Math.min(1, stones * 2), attack: .001, length: .02 + Math.random() * .03 }); }
  }

  // The friend's engine: quieter with distance, from the side they are on.
  let other = null; function friend(dt, car, { throttle = 0, away = 1e9, side = 0 } = {}) {
    if (!ctx || dead) return; if (!car || away > 160) { if (other) { other.motor.stop(); const o = other; other = null; setTimeout(() => { o.near.disconnect(); o.pan.disconnect(); }, 600); } return; }
    if (other?.motor.id !== motorOf(car.spec)) { other?.motor.stop(); const pan = ctx.createStereoPanner(), near = gain(0, pan); pan.connect(boom); other = { pan, near, motor: createEngine(motorOf(car.spec), near) }; }
    set(other.near.gain, .8 / (1 + (away / 9) ** 1.6), .08); set(other.pan.pan, side * Math.min(1, away / 12) * .8, .08); const held = gasHeld, gap = dt > 0 && other.away < 160 ? clamp((away - other.away) / dt, -90, 90) : 0; other.away = away; other.going = (other.going || 0) + (gap - (other.going || 0)) * Math.min(1, dt * 8);
    other.motor.update({ ...car, rpm: car.rpm * 343 / (343 + other.going) }, throttle, false, dt); gasHeld = held; // coming nearer it sounds higher, going away lower
  }
  // Other cars going by: the two nearest get an engine and tyres of their own, off to their side, and the pitch drops as they pass.
  // others: [{ pos, vel, rpm }]; a car in traffic has no engine, so its revs follow its speed. ears: { pos, vel, yaw }. The speed of sound does the rest.
  const lanes = []; function voice() {
    const pan = ctx.createStereoPanner(), near = gain(0, pan), dull = filter('lowpass', 6000, .4, near), [b] = pulses(ctx, 'kaze', ENGINES.kaze), q = ctx.createBufferSource(), hum = gain(.55, dull), tyres = filter('bandpass', 900, .5, gain(.5, dull)); pan.connect(bus.effects); q.buffer = b; q.loop = true; q.connect(hum); q.start(0, Math.random()); const t = noise('pink', tyres); return { pan, near, dull, q, hum, tyres, t, of: null };
  }
  function passing(dt, others, ears) {
    if (!ctx || dead || !ears) return; const close = (others || []).map(o => ({ o, x: o.pos.x - ears.pos.x, z: o.pos.z - ears.pos.z })).map(c => ({ ...c, d: Math.hypot(c.x, c.z) })).filter(c => c.d < 75).sort((a, b) => a.d - b.d).slice(0, light ? 1 : 2); while (lanes.length < close.length) lanes.push(voice());
    for (const v of lanes) if (!close.some(c => c.o === v.of)) { set(v.near.gain, 0, .08); v.of = null; }
    for (const c of close) { const v = lanes.find(v => v.of === c.o) || lanes.find(v => !v.of); if (!v) continue; const fresh = v.of !== c.o; v.of = c.o; const d = Math.max(1.5, c.d), nx = c.x / d, nz = c.z / d, V = c.o.vel || { x: 0, z: 0 }, E = ears.vel || { x: 0, z: 0 }, speed = Math.hypot(V.x, V.z), away = V.x * nx + V.z * nz, mine = E.x * nx + E.z * nz, shift = clamp((343 + mine) / (343 + away), .75, 1.35), rate = clamp((c.o.rpm > 1150 ? c.o.rpm : 1000 + speed * 105) / LOW, .35, 2.6) * shift, glide = fresh ? .001 : .05;
      set(v.q.playbackRate, rate, glide); set(v.tyres.frequency, 700 * shift + speed * 14, glide); set(v.hum.gain, .30 + Math.min(.4, speed / 60), .1); set(v.near.gain, clamp(speed / 5, .25, 1) * .75 / (1 + (d / 6) ** 1.7), .05); set(v.dull.frequency, 7500 / (1 + d / 22), .08); const side = Math.cos(ears.yaw) * nx - Math.sin(ears.yaw) * nz; set(v.pan.pan, -side * Math.min(1, d / 5) * .85, .05); }
  }
  // Something light by the road goes over the bonnet: a clack for a cone, a clang for a hydrant.
  function knock(speed, heavy) { if (!ctx || dead) return; const k = clamp(speed / 25, .15, 1), m = clamp(heavy / 120, 0, 1); burst(bus.effects, { kind: 'pink', type: 'lowpass', f: 1900 - 900 * m, level: .40 * k, length: .06 + .08 * m }); tone(bus.effects, { from: 210 - 90 * m, to: 70, level: .28 * k, attack: .001, length: .08 }); if (heavy > 15) for (const f of [520, 1240, 2130]) tone(bus.effects, { from: f * (.9 + Math.random() * .2), level: .035 * k * (1 + m), attack: .001, length: .22 + .2 * m }); }
  // A level crossing nearby: a quiet bell, three strokes a second, and the weight of the train itself.
  let bellT = 0; function railway(dt, p, place) {
    const down = place?.crossingBells?.(), near = down?.length ? Math.min(...down.map(c => Math.hypot(c.x - p.x, c.z - p.z))) : 1e9, k = clamp(1 - near / 150, 0, 1); bellT -= dt; if (k > .02 && bellT < 0) { bellT = .33; for (const [f, v] of [[1310, 1], [1962, .5], [3240, .22]]) tone(bus.ambience, { from: f * .998, to: f * .99, level: .09 * k ** 1.5 * v, attack: .002, length: .26 }); }
    let train = 1e9; if (near < 400) for (const w of place.trainsNow?.() || []) train = Math.min(train, Math.hypot(w.x - p.x, w.z - p.z)); return .5 * clamp(1 - train / 120, 0, 1) ** 2;
  }

  const on = (name, fn) => events && off.push(events.on(name, d => { if (ctx && !dead) try { fn(d || {}); } catch {} }));
  on('shift', () => { engine?.cut(gasHeld); tone(bus.effects, { from: 130, to: 62, level: .2, length: .07 }); burst(bus.effects, { f: 2100, q: 1.4, level: .1, length: .03 }); });
  on('land', d => { const k = clamp((d.air || .3) / .9, .25, 1); tone(bus.effects, { from: 88, to: 38, level: .6 * k, length: .2 }); burst(bus.effects, { kind: 'pink', type: 'lowpass', f: 420, level: .7 * k, length: .16 }); });
  on('hit', d => { const k = clamp((d.strength ?? d.speed ?? 5) / 12, .08, 1); tone(bus.effects, { from: 150, to: 46, level: .55 * k, length: .16 }); burst(bus.effects, { kind: 'pink', type: 'lowpass', f: 700 + 1800 * k, level: .9 * k, length: .14 + .16 * k }); if (k > .3) for (const f of [410, 655, 1130]) tone(bus.effects, { from: f * (.96 + Math.random() * .08), level: .05 * k, length: .3 }); });
  on('finish', () => [523, 659, 784].forEach((f, i) => tone(clicks, { from: f, level: .12, attack: .01, length: .5, when: i * .11, type: 'triangle' })));
  on('money', () => [988, 1319].forEach((f, i) => tone(clicks, { from: f, level: .08, length: .22, when: i * .07, type: 'triangle' })));
  on('unlock', () => [392, 523, 659].forEach((f, i) => tone(clicks, { from: f, level: .1, attack: .01, length: .6, when: i * .09, type: 'triangle' })));
  const wake = () => { if (ctx?.close && ctx.state !== 'running' && !doc?.hidden) ctx.resume?.()?.catch?.(() => {}); }; // 'suspended', and what phones call 'interrupted'
  // Browsers stop the sound by themselves: another tab, a locked screen, headphones pulled out. Ask for it back while driving, and if the
  // clock of a running context stands still for two seconds, that output is gone: start again with a new one.
  let quiet = 0, stuck = 0, clock = -1;
  function keepAlive(dt) {
    if (!ctx.close || doc?.hidden) return;
    if (ctx.state !== 'running') { if ((quiet += dt) > .5) { quiet = 0; wake(); } stuck = 0; return; }
    stuck = ctx.currentTime === clock ? stuck + dt : 0; clock = ctx.currentTime;
    if (stuck > 2) { const old = ctx; stuck = 0; engine = ambience = other = idling = null; lanes.length = 0; ctx = null; old.close()?.catch?.(() => {}); start(); }
  }
  let failed = 0;
  function start() {
    if (!ctx) try { ctx = makeContext(); build(); } catch { ctx = null; if (++failed > 3) dead = true; return; }
    wake();
  }
  const hidden = () => { if (!ctx || dead) return; if (doc.hidden) ctx.suspend()?.catch?.(() => {}); else wake(); }; doc?.addEventListener?.('visibilitychange', hidden);

  const safe = fn => (...a) => { if (!dead) try { return fn(...a); } catch (e) { console.warn('sound', e); } };
  return {
    start: safe(start), get silent() { return !dead && ctx?.state !== 'running'; }, // the browser is still waiting for a key, a click or a tap
    update: safe(update), friend: safe(friend), passing: safe(passing), knock: safe(knock), set light(v) { light = v; },
    ready: safe(id => { if (ctx) for (const k of ['kaze', id]) pulses(ctx, k, ENGINES[k] || ENGINES.gt); }), // work the engine out while the loading screen is up
    // A few seconds of this car idling, over the menu: how a camshaft sounds before you pay for it.
    idle: safe(spec => {
      clearTimeout(idling?.timer); idling?.engine.stop(); idling = null; if (!ctx || !spec) return;
      const run = createEngine(motorOf(spec), gain(volumes.engine * 1.3, out)); run.update({ spec, rpm: 900, gear: 1 }, 0, false, .016);
      idling = { engine: run, timer: setTimeout(() => { run.stop(); idling = null; }, 5000) };
    }),
    click: safe((kind = 'move') => { if (!ctx) return; const f = { move: 620, go: 880, back: 440, deny: 200, count: 520 }[kind] || 620; tone(clicks, { from: f, to: f * .92, level: kind === 'move' ? .06 : .12, length: kind === 'count' ? .16 : .06, type: 'triangle' }); if (kind === 'go') tone(clicks, { from: f * 1.5, level: .07, length: .1, when: .05, type: 'triangle' }); }),
    setVolumes: safe(v => { Object.assign(volumes, v); if (!ctx) return; set(out.gain, volumes.master); set(clicks.gain, volumes.effects); for (const k in bus) set(bus[k].gain, volumes[k]); }),
    dispose: safe(() => { dead = true; off.forEach(f => f()); doc?.removeEventListener?.('visibilitychange', hidden); ctx?.close?.()?.catch?.(() => {}); }),
  };
}
