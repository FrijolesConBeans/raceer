// The clock and the rules of a run: laps or point to point, sectors, wrong way, missed sectors, clean driving, medals.
// It follows place.advance, which only moves along the road, so cutting across never counts.
import { MEDALS } from './medals.js';
const RANK = { bronze: 1, silver: 2, gold: 3 };

export const medalTimes = (route, car, feel = 'rally') => { const t = MEDALS[route]?.[feel === 'driftold' ? 'drift' : feel]?.[car]; return t ? { gold: t[0], silver: t[1], bronze: t[2] } : null; }; // route: 'momiji/stage'. null = no medals there yet
export function medalFor(route, car, t, feel) { const m = medalTimes(route, car, feel); return !m ? null : t <= m.gold ? 'gold' : t <= m.silver ? 'silver' : t <= m.bronze ? 'bronze' : null; }

// route = { id, laps }: laps true = lap after lap until the player stops, a number = a race of that many, false = start to finish.
// best = { t, sectors } to compare with. Emits sector, lap, finish (with the best medal of the race), wrongway { on } and missed { on }.
export function createTiming(place, { route = place.routes[0], car, feel, events, best = null } = {}) {
  const loop = !!route.laps, laps = route.laps === true ? Infinity : route.laps || 1, key = `${place.id}/${route.id}`, L = place.finishS;
  const run = { t: 0, total: 0, s: 0, lap: 1, laps, sector: 0, splits: [], best, last: null, wrongWay: false, missed: false, finished: false, hits: 0, off: 0, clean: true, medal: null, get progress() { return (run.lap - 1) * L + run.s; } };
  let started = false, back = 0, lost = 0; const flag = (name, k, on) => { if (run[k] !== on) { run[k] = on; events?.emit(name, { on }); } };
  run.hit = strength => { if (strength > 2.5) { run.hits++; run.clean = false; } };
  run.update = (dt, c) => { // every physics step, once the lights are out
    if (run.finished) return run; const n = place.nearest(c.pos.x, c.pos.z), p = place.centerline[n.i];
    if (!started) { started = true; run.s = loop && n.s > L / 2 ? n.s - L : n.s; } // a grid behind the line counts as below zero
    const s = place.advance(run.s, n), stuck = s === run.s && Math.abs(n.s - run.s) > 1; run.s = c.s = s; run.t += dt; run.total += dt; if (n.dist > (p.halfWidth || place.halfWidth) + 1) { run.off += dt; if (run.off > 3) run.clean = false; }
    const v = c.vel.x * p.dirX + c.vel.z * p.dirZ, speed = Math.hypot(c.vel.x, c.vel.z); back = v < -3 && v < -.5 * speed ? back + dt : v > 2 ? 0 : back; flag('wrongway', 'wrongWay', back > .8);
    lost = stuck && speed > 2 ? lost + dt : stuck ? lost : 0; flag('missed', 'missed', lost > .7); // driving, but not from where the run left the road
    const cp = place.checkpoints[run.sector]; if (run.s < cp.s) return run;
    if (!cp.finish) { run.splits.push(run.t); events?.emit('sector', { n: run.sector + 1, t: run.t, delta: run.best?.sectors?.[run.sector] ? run.t - run.best.sectors[run.sector] : null }); run.sector++; return run; }
    const t = run.t, old = run.best?.t, isBest = !(old <= t), medal = medalFor(key, car, t, feel), lap = { n: run.lap, t, sectors: run.splits, best: isBest, old, medal, clean: run.clean }; if (isBest) run.best = { t, sectors: run.splits }; run.last = t; if (medal && (!run.medal || RANK[medal] > RANK[run.medal])) run.medal = medal; run.finished = run.lap >= laps;
    if (loop) events?.emit('lap', lap); if (run.finished) { events?.emit('finish', { ...lap, medal: run.medal, total: run.total, laps, hits: run.hits, off: run.off }); return run; }
    run.lap++; run.s -= L; c.s = run.s; run.t = 0; run.sector = 0; run.splits = []; if (laps === Infinity) { run.hits = run.off = 0; run.clean = true; } return run;
  };
  return run;
}
