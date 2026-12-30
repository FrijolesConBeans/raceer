// The air of each place, kept low under the car. Each entry builds its loops and returns update(dt) for the odd bird or drip, and stop().
const rnd = (a, b) => a + Math.random() * (b - a);
function bed(k, to, layers) { // layers: [noise, filter type, Hz, Q, level, how much gusts move it 0..1]; gusts are slow, never the same twice
  const all = k.gain(0, to), src = [], gusts = layers.map(([kind, type, f, q, level, gust]) => { const g = k.gain(level, all), b = k.filter(type, f, q, g); src.push(k.noise(kind, b, rnd(.85, 1))); return { g, b, f, level, gust, t: 0 }; }); k.set(all.gain, 1, .8);
  return { all, src, update(dt) { for (const l of gusts) if (l.gust && (l.t -= dt) < 0) { l.t = rnd(1.5, 4); const w = rnd(-1, 1); k.set(l.g.gain, l.level * (1 + l.gust * w), l.t * .5); k.set(l.b.frequency, l.f * (1 + .35 * l.gust * w), l.t * .5); } },
    stop() { k.set(all.gain, 0, .15); for (const s of src) s.stop(k.ctx.currentTime + 1); src[0].onended = () => all.disconnect(); } };
}
const now = (layers, extra, wet) => (k, to, place) => { const b = bed(k, to, place?.wet && wet ? [...layers, ...wet] : layers), calls = extra?.map(([a, z, fn]) => ({ a, z, fn, t: rnd(0, z) })) || []; return { update(dt) { b.update(dt); for (const c of calls) if ((c.t -= dt) < 0) { c.t = rnd(c.a, c.z); c.fn(k, b.all, b); } }, stop() { b.stop(); } }; };
const drip = (k, to) => { const f = rnd(900, 2300); k.tone(to, { from: f, to: f * 1.35, level: rnd(.01, .035), length: rnd(.04, .09) }); };
const bird = (k, to) => { const f = rnd(2600, 4200), n = 2 + Math.floor(rnd(0, 4)), far = rnd(.008, .022), up = rnd(.82, 1.2); for (let i = 0; i < n; i++) k.tone(to, { from: f * rnd(.97, 1.03), to: f * up, level: far, attack: .015, length: rnd(.05, .11), when: i * rnd(.11, .16) }); };
// Far across town: a horn, a siren that never comes nearer, a freight train, crickets in the grass.
const horn = (k, to) => { const f = rnd(310, 420), n = Math.random() < .3 ? 2 : 1; for (let i = 0; i < n; i++) for (const m of [1, 1.26]) k.tone(to, { from: f * m, level: .012, attack: .03, length: rnd(.25, .6), when: i * .45, type: 'triangle' }); };
const faraway = (k, to) => { const f = rnd(520, 640); for (let i = 0; i < 5; i++) { k.tone(to, { from: f, to: f * 1.55, level: .007, attack: .5, length: 1.1, when: i * 3.2 }); k.tone(to, { from: f * 1.55, to: f, level: .007, attack: .5, length: 1.1, when: i * 3.2 + 1.6 }); } };
const freight = (k, to) => { for (const [f, w] of [[277, 0], [329, 0], [415, 0], [277, 2.6], [329, 2.6], [415, 2.6]]) k.tone(to, { from: f * .995, to: f, level: .010, attack: .25, length: 1.7, when: w, type: 'triangle' }); };
const cricket = (k, to) => { const f = rnd(4100, 4700), n = 3 + Math.floor(rnd(0, 3)); for (let i = 0; i < n; i++) k.tone(to, { from: f, level: .0045, attack: .008, length: .022, when: i * .055 }); };
const crow = (k, to) => { for (let i = 0; i < 3; i++) k.burst(to, { kind: 'pink', f: rnd(1050, 1250), q: 5, level: .035, attack: .03, length: .14, when: i * .34 }); };
const creak = (k, to) => k.burst(to, { kind: 'pink', f: rnd(260, 420), q: 14, level: .06, attack: .25, length: rnd(.3, .7) });
const bubble = (k, to) => { const f = rnd(420, 900); k.tone(to, { from: f, to: f * 1.5, level: rnd(.008, .02), attack: .006, length: rnd(.03, .06) }); };
export const AMBIENCE = {
  akagi: now([['white', 'bandpass', 3400, .5, .02, .3], ['pink', 'lowpass', 700, .5, .05, .5]], [[.05, .3, drip], [4, 13, bird], [18, 50, crow]], [['white', 'highpass', 5200, .4, .006, .4]]),                                            // rain dripping off the trees, a bird now and then
  momiji: now([['pink', 'bandpass', 420, .6, .11, .7], ['pink', 'bandpass', 1900, .8, .05, .8], ['white', 'bandpass', 1150, .9, .014, .15]], [[.05, .25, bubble], [7, 20, bird], [22, 60, crow], [9, 26, creak]]), // wind in the maples, a stream
  desert: now([['pink', 'bandpass', 300, .7, .16, .8], ['pink', 'bandpass', 760, 7, .05, .9]]),                                                                                 // dry wind with a thin whistle in it
  houston: now([['pink', 'lowpass', 170, .6, .11, .25], ['pink', 'bandpass', 640, .6, .035, .5]], [[6, 18, (k, to) => k.burst(to, { kind: 'pink', f: rnd(300, 600), q: .8, level: .07, attack: rnd(.9, 1.6), length: rnd(1.5, 3) })], [14, 45, horn], [50, 140, faraway], [70, 200, freight], [.5, 2.2, cricket], [.09, .5, drip]],
    [['white', 'bandpass', 5200, .35, .020, .35], ['pink', 'bandpass', 1500, .5, .018, .4]]), // the city far off, a car passing somewhere, and on a wet night the last of the rain
};
