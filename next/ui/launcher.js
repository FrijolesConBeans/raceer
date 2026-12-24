// The launcher: Free Roam or Rally. Each is its own page (/roam/, /rally/) on the same engine. Mouse, touch, keyboard or controller.
import { createInput } from '../core/input.js';

const input = createInput(), games = [...document.querySelectorAll('#launcher a')]; let at = 0, last = performance.now(), gone = false;
const pick = i => { at = (i + games.length) % games.length; games.forEach((g, k) => g.classList.toggle('on', k === at)); games[at].focus({ preventScroll: true }); };
games.forEach((g, i) => { g.onpointerenter = () => pick(i); g.onfocus = () => { if (at !== i) pick(i); }; });
addEventListener('pageshow', () => { gone = false; pick(at); }); // also when you come back with the browser's Back button
addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'Space') e.preventDefault(); }); // input.js already hears these
(function frame(now) {
  requestAnimationFrame(frame); const { moves } = input.poll(Math.min(.1, (now - last) / 1000 || 0)); last = now;
  if (moves.has('left') || moves.has('up')) pick(at - 1); if (moves.has('right') || moves.has('down')) pick(at + 1);
  if (moves.has('ok') && !gone) { gone = true; location.href = games[at].href; }
})(last);
