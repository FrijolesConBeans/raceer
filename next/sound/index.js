// All the sound, made in code with Web Audio: no files to download. Call start() from the first click or button press
// (browsers insist), then update() every frame, also while paused. With no Web Audio, or before start(), every call does nothing.
import { ENGINES, wave } from './engines.js';
import { AMBIENCE } from './ambience.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), VOLUMES = { master: .8, engine: .8, effects: .8, ambience: .7 };
// What the tyres sound like on each surface: roll = rolling noise level, at = its pitch (Hz), squeal = how much they sing when sliding, stones = grit thrown up.
const GROUND = { tarmac: { roll: .5, at: 420, squeal: 1, stones: 0 }, wet: { roll: .8, at: 1300, squeal: .3, stones: 0 }, packed: { roll: .9, at: 520, squeal: 0, stones: .35 }, dirt: { roll: 1, at: 600, squeal: 0, stones: .8 },
  sand: { roll: 1.1, at: 330, squeal: 0, stones: .1 }, verge: { roll: .9, at: 300, squeal: 0, stones: .25 }, gravel: { roll: 1.3, at: 750, squeal: 0, stones: 1 } };

function noises(ctx) { // four seconds of white and of pink noise; the ends are blended so the loops have no seam
  const n = Math.round(ctx.sampleRate * 4), fade = Math.round(ctx.sampleRate * .1), make = next => { const b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), raw = Float32Array.from({ length: n + fade }, next); for (let i = 0; i < n; i++) { const k = Math.min(1, i / fade); d[i] = raw[i] * Math.sqrt(k) + (k < 1 ? raw[n + i] * Math.sqrt(1 - k) : 0); } return b; };
  let a = 0, b = 0, c = 0; const white = () => Math.random() * 2 - 1;
  return { white: make(white), pink: make(() => { const w = white(); a = .997 * a + .03 * w; b = .963 * b + .075 * w; c = .57 * c + .27 * w; return (a + b + c + w * .05) * .9; }) };
}

export function createSound(events, save, makeContext = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)({ latencyHint: 'interactive' })) {
  let ctx = null, N, out, world, clicks, bus, body, loops, engine = null, idling = null, ambience = null, stoneT = 0, popT = 0, gasHeld = 0, volumes = { ...VOLUMES, ...save?.settings?.volumes }, dead = false;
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
    bus = { engine: gain(volumes.engine, world), effects: gain(volumes.effects, world), ambience: gain(volumes.ambience, world) }; body = filter('lowpass', 15000, .4, bus.effects); // body = the car's cabin shutting sound out
    const roll = gain(0, body), rollF = filter('bandpass', 420, .5, roll), rumble = gain(0, body), wind = gain(0, body), windF = filter('bandpass', 500, .5, wind), sing = gain(0, body), a = filter('bandpass', 800, 13, sing), b = filter('bandpass', 1500, 16, gain(.45, sing)), scrub = gain(0, body), scrubF = filter('bandpass', 320, .8, scrub);
    noise('pink', rollF); noise('pink', filter('lowpass', 95, .5, rumble), .8); noise('pink', windF); noise('white', a); noise('white', b, .9); noise('pink', scrubF, .7);
    loops = { roll, rollF, rumble, wind, windF, sing, a, b, scrub };
  }

  function createEngine(id, to = bus.engine) {
    const E = ENGINES[id] || ENGINES.gt, mix = gain(0, to), tone1 = filter('lowpass', 1200, .5, mix), parts = [mix, tone1]; let last = tone1;
    const box = (type, f, q, db) => { const p = filter(type, f, q); p.gain.value = db; p.connect(last); parts.push(p); return last = p; }; for (const [f, q, db] of E.body) box('peaking', f, q, db); // the exhaust and body ring at fixed pitches while the note climbs through them
    const chop = gain(1, last), pre = gain(1, chop), soft = gain(0, pre), loud = gain(0, pre), [low, high] = [[1.05, soft], [0, loud]].map(([dull, to]) => { const o = ctx.createOscillator(); o.setPeriodicWave(wave(ctx, E, dull)); o.connect(to); return o; });
    const drift = gain(14); low.detune && [low, high].forEach(o => drift.connect(o.detune)); const wander = noise('pink', filter('lowpass', 9, .5, drift), .5); // no engine holds a perfectly steady note
    const breath = gain(0, pre), pulse = gain(0); high.connect(pulse); pulse.connect(breath.gain); const air = noise('pink', filter('bandpass', E.breath, .6, breath)); // air rushing in time with the cylinders
    // Bring out combustion pulses above the bass that small speakers lose.
    // This branch follows the same crank and gear cuts as the main exhaust.
    const exhaust = gain(0, pre), pipe = filter('bandpass', E.body[1][0], .85, exhaust);
    high.connect(pipe);
    // Airbox noise swells on throttle opening, then settles as the intake fills.
    const intake = gain(0, pre), throat = filter('bandpass', E.breath, 1.2, intake);
    air.connect(throat);
    let manifold = 0;
    // The lope of a big cam at idle: the cylinders fire unevenly, so the sound and a little of the pitch come and go twice for every four turns, and never quite the same.
    const beat = ctx.createOscillator(), depth = gain(0, chop.gain), sag = gain(0); beat.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0, 1, .15, .5, .1, .3]), new Float32Array([0, .2, .7, -.3, .35, 0]))); beat.connect(depth); beat.connect(sag);
    low.detune && [low, high].forEach(o => sag.connect(o.detune)); const uneven = gain(0, chop.gain), stumble = noise('pink', filter('lowpass', 5, .5, uneven), .6);
    const src = [low, high, wander, air, beat, stumble]; let whistle = null, hiss = null, spool = 0;
    if (E.turbo) { hiss = gain(0, mix); whistle = ctx.createOscillator(); whistle.frequency.value = 2000; whistle.connect(hiss); const w = noise('white', filter('bandpass', 5200, 1.2, gain(.5, hiss))); src.push(whistle, w); whistle.start(); }
    low.frequency.value = high.frequency.value = 8; low.start(); high.start(); beat.frequency.value = 3.7; beat.start();
    return { id, E, out: mix,
      update(car, gas, inside, dt, blown = true) { // blown: false on a Charger without its supercharger, which has nothing to whistle
        const red = car.spec.redline, r = clamp(car.rpm / red, .05, 1.1), rest = clamp((1900 - car.rpm) / 1000, 0, 1), hz = Math.max(5, (car.rpm + (E.idle.rpm - 900) * rest) / 120), tone = 1 + (E.idle.tone - 1) * rest * (1 - gas), load = car.gear < 0 ? .5 : gas;
        set(low.frequency, hz, .018); set(high.frequency, hz, .018);
        const cam = car.spec.cam || 0, settle = rest * rest * (3 - 2 * rest) * (1 - gas);
        const opening = Math.max(0, gas - manifold), lift = Math.max(0, manifold - gas);
        manifold += (gas - manifold) * (1 - Math.exp(-dt / .16));
        set(drift.gain, 14 + 55 * settle, .09);
        set(pipe.frequency, E.body[1][0] * (.9 + .45 * r), .06);
        set(exhaust.gain, .34 * settle + .17 * lift + .08 * load, .04);
        set(throat.frequency, E.breath * (.55 + r * .85), .045);
        set(intake.gain, (.04 + .14 * r) * manifold + .32 * opening, .025);
        set(soft.gain, .5 - .28 * load, .05); set(loud.gain, (.1 * tone + .17 * settle + .62 * load) * (.55 + .45 * r), .05); set(pulse.gain, (.1 + .5 * load) * r + .075 * settle, .06);
        // Leave headroom for big cams so the limiter does not flatten their louder beats.
        set(tone1.frequency, (inside ? .5 : 1) * tone * (500 + 290 * settle + E.bright * r * (.35 + .65 * load)), .06); set(mix.gain, E.level * (.3 + (.20 - .04 * cam) * settle + .32 * r + .38 * load * (.5 + .5 * r)) * (inside ? .85 : 1), .05);
        const idle = clamp(1 - (car.rpm - 1000) / (1300 + 500 * cam), 0, 1) * (1 - .85 * gas), lope = Math.min(1, E.idle.lope + (cam && .06 + .15 * cam)) * idle;
        set(beat.frequency, hz * E.idle.beat, .05); set(depth.gain, lope, .08); set(sag.gain, 55 * lope, .08); set(uneven.gain, .5 * lope, .08);
        if (E.turbo) { spool += (gas * clamp(r * 1.5 - .3, 0, 1) - spool) * Math.min(1, dt * (gas > .3 ? 2.6 : 6)); set(whistle.frequency, E.belt ? hz * 84 : 1700 + 4200 * spool, E.belt ? .018 : .05); set(hiss.gain, .018 * (E.belt ? r * (.12 + .88 * gas) : spool * spool) * blown, .05); if (blown && !E.belt && gasHeld > .7 && gas < .15 && spool > .45) { burst(mix, { f: 3200, q: .7, level: .13 * spool, attack: .02, length: .22 }); spool *= .3; } }
      },
      cut() { set(pre.gain, .25, .008); pre.gain.setTargetAtTime(pre.gain._to = 1, ctx.currentTime + .07, .03); },
      pop: () => burst(mix, { kind: 'pink', type: 'lowpass', f: 700 + Math.random() * 900, q: 1.5, level: E.pops * (.5 + Math.random() * .6), attack: .002, length: .05 + Math.random() * .05 }),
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
    if (engine?.id !== car.spec.id) { engine?.stop(); engine = createEngine(car.spec.id); }
    if (ambience?.id !== id) { ambience?.stop(); ambience = id ? { id, ...(AMBIENCE[id] || AMBIENCE.desert)(kit(), bus.ambience) } : null; }
    ambience?.update(dt); const gas = clamp(throttle || 0, 0, 1), v = car.speedKmh / 3.6, L = loops, red = car.spec.redline;
    engine.update(car, gas, inside, dt, blown); gasHeld = Math.max(gas, gasHeld - dt * 1.6);
    if (car.spec.cam > 1 && gas < .05 && car.rpm < 1400 && (popT -= dt) < 0) { popT = .35 + Math.random() * 1.3; burst(engine.out, { kind: 'pink', type: 'lowpass', f: 420, q: 1.2, level: .1 * car.spec.cam, attack: .003, length: .07 }); } // the big cams spit at idle
    if (gas < .1 && gasHeld > .35 && car.rpm > red * .55 && (popT -= dt) < 0) { popT = .05 + Math.random() * .16; if (engine.E.pops) engine.pop(); }

    let roll = 0, at = 0, stones = 0, sing = 0, scrub = 0, n = 0;
    for (const w of car.wheels) { if (!w.grounded) continue; const wet = place?.wet && w.surface === 'tarmac', G = GROUND[wet ? 'wet' : w.surface] || GROUND.tarmac, over = Math.hypot(w.slipAngle / .16, w.slipRatio / .13), slide = clamp((over - .85) / 1.6, 0, 1) * clamp(Math.max(v, Math.abs(w.slipRatio) * 4) / 7, 0, 1); n++; roll += G.roll; at += G.at; stones += G.stones * (.25 + slide); sing = Math.max(sing, slide * G.squeal); scrub = Math.max(scrub, slide * (1.2 - .7 * G.squeal)); }
    if (n) { roll /= 4; at /= n; stones /= 4; } const pace = clamp(v / 45, 0, 1.4);
    set(L.roll.gain, .42 * roll * pace ** .8 * (n ? 1 : 0)); if (n) set(L.rollF.frequency, at * (.7 + .6 * pace), .1); set(L.rumble.gain, 1.1 * roll * pace * (inside ? 1.5 : 1) + railway(dt, car.pos || { x: 1e9, z: 0 }, place)); set(L.wind.gain, .3 * pace * pace, .1); set(L.windF.frequency, 260 + 620 * pace, .1);
    set(L.sing.gain, 1.4 * sing ** 1.4, .05); const pitch = 640 + 240 * sing + 3 * v; set(L.a.frequency, pitch, .08); set(L.b.frequency, pitch * 1.93, .08); set(L.scrub.gain, .55 * scrub, .05); set(body.frequency, inside ? 1100 : 15000, .1);
    if (stones && v > 3 && (stoneT -= dt * stones * pace * 40) < 0) { stoneT = .5 + Math.random(); burst(body, { f: 1400 + Math.random() * 2600, q: 5, level: .05 + .1 * Math.random() * Math.min(1, stones * 2), attack: .001, length: .02 + Math.random() * .03 }); }
  }

  // The friend's engine: quieter with distance, from the side they are on.
  let other = null; function friend(dt, car, { throttle = 0, away = 1e9, side = 0 } = {}) {
    if (!ctx || dead) return; if (!car || away > 160) { if (other) { other.motor.stop(); const o = other; other = null; setTimeout(() => { o.near.disconnect(); o.pan.disconnect(); }, 600); } return; }
    if (other?.motor.id !== car.spec.id) { other?.motor.stop(); const pan = ctx.createStereoPanner(), near = gain(0, pan); pan.connect(bus.engine); other = { pan, near, motor: createEngine(car.spec.id, near) }; }
    set(other.near.gain, .8 / (1 + (away / 9) ** 1.6), .08); set(other.pan.pan, side * Math.min(1, away / 12) * .8, .08); const held = gasHeld; other.motor.update(car, throttle, false, dt); gasHeld = held;
  }
  // A level crossing nearby: a quiet bell, three strokes a second, and the weight of the train itself.
  let bellT = 0; function railway(dt, p, place) {
    const down = place?.crossingBells?.(), near = down?.length ? Math.min(...down.map(c => Math.hypot(c.x - p.x, c.z - p.z))) : 1e9, k = clamp(1 - near / 150, 0, 1); bellT -= dt; if (k > .02 && bellT < 0) { bellT = .33; for (const [f, v] of [[1310, 1], [1962, .5], [3240, .22]]) tone(bus.ambience, { from: f * .998, to: f * .99, level: .09 * k ** 1.5 * v, attack: .002, length: .26 }); }
    let train = 1e9; if (near < 400) for (const w of place.trainsNow?.() || []) train = Math.min(train, Math.hypot(w.x - p.x, w.z - p.z)); return .5 * clamp(1 - train / 120, 0, 1) ** 2;
  }

  const on = (name, fn) => events && off.push(events.on(name, d => { if (ctx && !dead) try { fn(d || {}); } catch {} }));
  on('shift', () => { engine?.cut(); tone(bus.effects, { from: 130, to: 62, level: .2, length: .07 }); burst(bus.effects, { f: 2100, q: 1.4, level: .1, length: .03 }); });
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
    if (stuck > 2) { const old = ctx; stuck = 0; engine = ambience = other = idling = null; ctx = null; old.close()?.catch?.(() => {}); start(); }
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
    update: safe(update), friend: safe(friend),
    // A few seconds of this car idling, over the menu: how a camshaft sounds before you pay for it.
    idle: safe(spec => {
      clearTimeout(idling?.timer); idling?.engine.stop(); idling = null; if (!ctx || !spec) return;
      const run = createEngine(spec.id, gain(volumes.engine * 1.3, out)); run.update({ spec, rpm: 900, gear: 1 }, 0, false, .016);
      idling = { engine: run, timer: setTimeout(() => { run.stop(); idling = null; }, 5000) };
    }),
    click: safe((kind = 'move') => { if (!ctx) return; const f = { move: 620, go: 880, back: 440, deny: 200, count: 520 }[kind] || 620; tone(clicks, { from: f, to: f * .92, level: kind === 'move' ? .06 : .12, length: kind === 'count' ? .16 : .06, type: 'triangle' }); if (kind === 'go') tone(clicks, { from: f * 1.5, level: .07, length: .1, when: .05, type: 'triangle' }); }),
    setVolumes: safe(v => { Object.assign(volumes, v); if (!ctx) return; set(out.gain, volumes.master); set(clicks.gain, volumes.effects); for (const k in bus) set(bus[k].gain, volumes[k]); }),
    dispose: safe(() => { dead = true; off.forEach(f => f()); doc?.removeEventListener?.('visibilitychange', hidden); ctx?.close?.()?.catch?.(() => {}); }),
  };
}
