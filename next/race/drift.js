// Score actual sideways travel, not steering input or wheelspin. Called at the fixed physics rate.
import { headingOf } from '../drive/contact.js';

const STEPS = [1, 2, 4, 6, 8, 10];
export function createDrift(best, onBank) {
  let seconds = 0, peak = 0, gap = 0, points = 0, farthest = 0, notice = 0;
  const score = { total: 0, best, initial: best, pending: 0, multiplier: 1, fill: 0, message: '', lost: false };
  function end(hit = false) {
    const n = score.pending;
    if (n) {
      score.lost = hit;
      score.message = hit ? 'Streak lost' : '+' + n.toLocaleString('en-US') + ' banked';
      notice = 1.5;
      if (!hit) {
        score.total += n;
        if (score.total > score.best) { score.best = score.total; onBank(score.best); }
      }
    }
    seconds = peak = gap = points = score.pending = score.fill = 0;
    score.multiplier = 1;
  }
  score.cancel = () => end(true);
  score.bank = () => end();
  score.update = (dt, car, hit, run) => {
    notice -= dt;
    if (notice <= 0) score.message = '';
    const forward = run.s > farthest;
    farthest = Math.max(farthest, run.s);
    if (hit > 0) return score.cancel();
    const { x, z } = car.vel, speed = Math.hypot(x, z), yaw = headingOf(car.quat);
    const angle = Math.atan2(Math.abs(x * Math.cos(yaw) - z * Math.sin(yaw)), x * Math.sin(yaw) + z * Math.cos(yaw)) * 180 / Math.PI;
    // A brief transition through straight ahead lets a driver link turns. No scoring in the gap.
    if (speed < 6) return score.bank();
    if (!forward || run.missed || run.wrongWay || car.airborne || car.gear < 0 ||
        angle < (seconds ? 9 : 13) || angle > 88 || speed < peak * .85) {
      if ((gap += dt) >= .2) score.bank();
      return;
    }
    gap = 0;
    peak = Math.max(peak, speed);
    seconds += dt;
    const tier = Math.min(STEPS.length - 1, Math.floor((seconds + 1e-8) / 2));
    score.multiplier = STEPS[tier];
    score.fill = tier === STEPS.length - 1 ? 1 : Math.max(0, seconds / 2 - tier);
    points += dt * speed * angle * score.multiplier;
    score.pending = Math.floor(points);
  };
  return score;
}
