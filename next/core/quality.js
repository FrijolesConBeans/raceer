// Low / Medium / High, and Auto, which moves along the ladder until the frame rate holds.
// res = most pixels per screen pixel, shadow = car shadow size, grass = how far grass is drawn (m).
export const LEVELS = { low: { res: 1, shadow: 512, grass: 45 }, medium: { res: 1.25, shadow: 1024, grass: 130 }, high: { res: 1.5, shadow: 2048, grass: 400 } };
const LADDER = [['low', .6], ['low', .75], ['low', 1], ['medium', .85], ['medium', 1], ['high', .85], ['high', 1]], START = 4;

export function createQuality(apply, screenRes = 1) {
  let choice = 'auto', rung = START, times = [], good = 0, wait = 6, sinceUp = 99, warm = 0;
  const now = () => { const [level, share] = choice === 'auto' ? LADDER[rung] : [choice, 1], q = LEVELS[level]; return { ...q, level, res: Math.min(screenRes, q.res) * share }; };
  const set = () => apply(now());
  return {
    get now() { return now(); },
    choose(c) { choice = LEVELS[c] ? c : 'auto'; times = []; good = 0; set(); },
    settle() { times = []; warm = 60; }, // skip the first second after loading: shaders are still compiling
    // Feed every driven frame's milliseconds. 45 frames decide; the slowest 5 are hitches, not load.
    frame(ms) {
      if (choice !== 'auto' || (warm && warm--) || times.push(ms) < 45) return;
      times.sort((a, b) => a - b); const avg = times.slice(0, 40).reduce((a, b) => a + b) / 40, was = rung; times = []; sinceUp++;
      if (avg > 19) { good = 0; if (rung) rung--; if (sinceUp < 3) wait = Math.min(wait * 2, 120); } // a step up that failed waits longer next time
      else if (avg > 17.6) good = 0;
      else if (rung < LADDER.length - 1 && ++good >= wait) { good = 0; sinceUp = 0; rung++; }
      if (rung !== was) set();
    },
  };
}
