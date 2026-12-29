// The body of an engine's sound, worked out from what happens in it: cylinder after cylinder fires, each a little stronger or weaker and a little
// early or late, every one a push of gas and a short rush of noise, and all of it goes down a pipe that rings and sends echoes back.
// Two loops for each engine, one low and one high in the revs, dozens of turns long, so you never hear the same turn twice in a row.
const dice = s => () => (s = s * 16807 % 2147483647) / 2147483647;

// pipe = length of the exhaust (ms there and back), ring = where it rings [Hz, width, how much], bark = how hard it is driven, hiss = rushing gas
export const PIPES = {
  gt: { pipe: 7.4, ring: [[118, 3, 1], [310, 4, .7], [870, 4, .35]], bark: 1.5, hiss: .30 }, kaze: { pipe: 6.1, ring: [[150, 3, .9], [420, 4, .8], [1250, 4, .45]], bark: 1.7, hiss: .34 },
  c5: { pipe: 9.2, ring: [[74, 3, 1.1], [205, 4, .9], [560, 4, .4]], bark: 1.6, hiss: .24 }, charger: { pipe: 11, ring: [[58, 3, 1.3], [162, 4, 1], [430, 3, .5]], bark: 2.1, hiss: .34 },
  mustang: { pipe: 8.3, ring: [[88, 3, 1.1], [255, 4, 1], [720, 4, .6]], bark: 2.2, hiss: .30 }, jeep: { pipe: 12.5, ring: [[50, 3, 1.3], [140, 4, 1], [390, 3, .45]], bark: 1.6, hiss: .26 },
  m4: { pipe: 5.6, ring: [[132, 3, .8], [390, 5, 1], [1420, 5, .6]], bark: 2.0, hiss: .38 }, a80: { pipe: 7.9, ring: [[102, 3, 1], [330, 5, .9], [1020, 4, .5]], bark: 1.7, hiss: .36 },
  suzume: { pipe: 6.6, ring: [[128, 3, .9], [440, 4, 1], [1300, 4, .6]], bark: 2.3, hiss: .46 }, tsubame: { pipe: 4.8, ring: [[165, 3, .7], [560, 5, 1], [1750, 5, .6]], bark: 1.6, hiss: .40 },
  svj: { pipe: 4.1, ring: [[210, 3, .6], [690, 5, 1], [2100, 5, .7]], bark: 1.5, hiss: .34 },
};
export const LOW = 2300, HIGH = 5600; // the revs the two loops are made at

export function burn(rate, id, E, revs) {
  const P = PIPES[id] || PIPES.gt, r = dice(E.cyl * 9176 + revs + id.length * 77 + id.charCodeAt(0)), turn = 120 / revs, turns = Math.round(1.5 / turn), L = Math.round(turns * turn * rate), raw = new Float32Array(L), out = new Float32Array(L);
  const own = Array.from({ length: E.cyl }, () => [1 + (r() - .5) * E.rough * 3.2, (r() - .5) * E.rough * .22]), push = .30 * turn / E.cyl * rate, tail = Math.min(.007, .8 * turn / E.cyl) * rate;
  for (let k = 0; k < turns; k++) { const mood = 1 + (r() - .5) * .10; for (let j = 0; j < E.cyl; j++) {
    const [strong, late] = own[j], at = (k + (j + late + (r() - .5) * .022) / E.cyl) * turn * rate, a = mood * strong * (1 + (j % 2 ? -1 : 1) * E.bank * .34) * (1 + (r() - .5) * .20), n = Math.ceil(tail);
    for (let i = 0; i < n; i++) { const s = (Math.round(at) + i + L * 2) % L, u = i / push; raw[s] += a * ((u < 1 ? Math.sin(u * Math.PI) ** 2 : u < 2.2 ? -.42 * Math.sin((u - 1) / 1.2 * Math.PI) : 0) + P.hiss * (r() * 2 - 1) * Math.exp(-i / tail * 4)); }
  } }
  const d = Math.round(P.pipe / 1000 * rate), poles = P.ring.map(([f, q, g]) => { const w = 6.28318 * f / rate, k = Math.sin(w) / (2 * q), a0 = 1 + k; return { b: k / a0 * g * 2.4, a1: -2 * Math.cos(w) / a0, a2: (1 - k) / a0, x1: 0, x2: 0, y1: 0, y2: 0 }; }); let dc = 0;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < L; i++) { // twice round, so that the end runs into the beginning
    const x = raw[i] - .36 * out[(i - d + L) % L] + .13 * out[(i - Math.round(d * 1.62) + L) % L]; let y = x * .55; for (const p of poles) { const v = p.b * (x - p.x2) - p.a1 * p.y1 - p.a2 * p.y2; p.x2 = p.x1; p.x1 = x; p.y2 = p.y1; p.y1 = v; y += v; }
    dc += .004 * (y - dc); out[i] = Math.tanh((y - dc) * P.bark) / P.bark;
  }
  let e = 0; for (const x of out) e += x * x; e = .23 / Math.sqrt(e / L || 1); let peak = 0; for (let i = 0; i < L; i++) { out[i] *= e; peak = Math.max(peak, Math.abs(out[i])); } if (peak > .98) for (let i = 0; i < L; i++) out[i] = Math.tanh(out[i] * 1.1) / 1.1;
  return out;
}
const kept = new WeakMap(); // made once for each sound context
export function loops(ctx, id, E) {
  if (!kept.has(ctx)) kept.set(ctx, new Map()); const all = kept.get(ctx); if (!all.has(id)) { if (all.size > 3) all.delete(all.keys().next().value); all.set(id, [LOW, HIGH].map(revs => { const d = burn(ctx.sampleRate, id, E, revs), b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.getChannelData(0).set(d); return b; })); } return all.get(id);
}

// The room a car is in, as an echo: a dense tail that gets duller as it dies, with a few hard walls at the start.
export function echo(ctx, seconds = 1.5) { const n = Math.round(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate), r = dice(4711); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; y += (.75 - .6 * t) * ((r() * 2 - 1) - y); d[i] = y * Math.exp(-t * 5.2) * Math.min(1, i / (ctx.sampleRate * .012)); } for (const [ms, a] of [[17, .5], [29, -.42], [43, .34], [61, -.26]]) { const at = Math.round((ms + c * 3) / 1000 * ctx.sampleRate); for (let i = 0; i < 40; i++) d[at + i] += a * (1 - i / 40); } } return b; }
