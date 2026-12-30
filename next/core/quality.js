// Performance / Balanced / High / Ultra (in the code low, medium, high, ultra: the names in old saves), and Automatic, which moves along the ladder until the frame rate holds.
// Ultra is High with more dots and a finer car shadow; everything that asks for a level hears 'high'.
// res = most pixels per screen pixel, shadow = car shadow size, grass = how far grass is drawn (m).
export const LEVELS = { low: { res: 1, shadow: 512, grass: 45 }, medium: { res: 1.25, shadow: 1024, grass: 130 }, high: { res: 1.5, shadow: 2048, grass: 400 }, ultra: { res: 2, shadow: 4096, grass: 400 } };
export const NAMES = { auto: 'Automatic', low: 'Performance', medium: 'Balanced', high: 'High', ultra: 'Ultra' };
const LADDER = [['low', .6], ['low', .75], ['low', 1], ['medium', .85], ['medium', 1], ['high', .85], ['high', 1]], START = 4;

// memory: where Automatic ended last time on this computer, so the next drive starts there and not with a stutter. { get(): step or undefined, set(step) }
export function createQuality(apply, screenRes = 1, memory = null) {
  const first = () => { const r = memory?.get(); return Number.isInteger(r) && r >= 0 && r < LADDER.length ? r : START; };
  let choice = 'auto', rung = first(), times = [], good = 0, wait = 6, sinceUp = 99, warm = 0, failed = {}, roof = LADDER.length - 1;
  const now = () => { const [level, share] = choice === 'auto' ? LADDER[rung] : [choice, 1], q = LEVELS[level]; return { ...q, level: level === 'ultra' ? 'high' : level, name: NAMES[level], res: (level === 'ultra' ? Math.min(2, Math.max(1, screenRes) * 1.25) : Math.min(screenRes, q.res)) * share }; };
  const set = () => apply(now());
  return {
    get now() { return now(); },
    choose(c) { choice = LEVELS[c] ? c : 'auto'; times = []; good = 0; wait = 6; failed = {}; roof = LADDER.length - 1; set(); },
    settle() { times = []; warm = 60; }, // skip the first second after loading: shaders are still compiling
    // Feed every driven frame's milliseconds. 45 frames decide; the slowest 5 are hitches, not load.
    frame(ms) {
      if (choice !== 'auto' || (warm && warm--) || times.push(ms) < 45) return;
      times.sort((a, b) => a - b); const avg = times.slice(0, 40).reduce((a, b) => a + b) / 40, was = rung; times = []; sinceUp++;
      if (avg > 19) { // too slow: one step down, two if it is really bad. Every fall makes the next climb wait longer
        good = 0; if (!rung) return; // already at the bottom: says nothing about the steps above
        failed[rung] = (failed[rung] || 0) + (sinceUp < 4 ? 1 : .5); if (failed[rung] >= 1.5) roof = Math.min(roof, rung - 1); // too much at once twice, or again and again: that is this computer's limit
        rung = Math.max(0, rung - (avg > 28 ? 2 : 1)); wait = Math.min(wait * 2, 160);
      } else if (avg > 17.6) good = 0;
      else if (rung < roof && ++good >= wait) { good = 0; sinceUp = 0; rung++; }
      if (rung !== was) { set(); memory?.set(rung); }
    },
  };
}
