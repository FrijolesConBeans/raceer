// The launcher: Free Roam or Rally. Each is its own page (/roam/, /rally/) on the same engine. Mouse, touch, keyboard or controller.
import { createInput } from '../core/input.js';
import { createSave } from '../core/save.js';
import { isPhone, MOBILE } from '../core/phone.js';

const install = document.getElementById('install'), help = document.getElementById('install-help');
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: standalone)');
let promptEvent = null, installed = false;
function refreshInstall() {
  install.hidden = installed || standalone.matches || navigator.standalone === true || !(isPhone() || ios || /Android/.test(navigator.userAgent));
}
addEventListener('beforeinstallprompt', event => {
  if (install.hidden) return;
  event.preventDefault();
  promptEvent = event;
});
addEventListener('appinstalled', () => {
  installed = true;
  promptEvent = null;
  help.close();
  refreshInstall();
});
standalone.addEventListener?.('change', refreshInstall);
addEventListener('pageshow', refreshInstall);
refreshInstall();
install.onclick = async () => {
  if (promptEvent) {
    const event = promptEvent;
    promptEvent = null;
    try { await event.prompt(); return; } catch { /* Fall back to browser instructions. */ }
  }
  document.getElementById('ios-steps').hidden = !ios;
  document.getElementById('android-steps').hidden = ios;
  if (!help.open) help.showModal();
};
for (const element of [install, help]) element.onkeydown = e => e.stopPropagation();

if (isPhone()) {
  const group = document.createElement('div');
  group.id = 'mobile-choice';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Mobile controls');
  group.textContent = 'Mobile';
  const buttons = MOBILE.map(([mode, label]) => {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => {
      createSave().set('mobile', mode);
      select(mode);
    };
    group.append(button);
    return button;
  });
  function select(mode) {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(MOBILE[i][0] === mode)));
  }
  group.onkeydown = e => { if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation(); };
  document.getElementById('launcher').append(group);
  select(createSave().settings.mobile);
  addEventListener('pageshow', () => select(createSave().settings.mobile));
}

const input = createInput(), games = [...document.querySelectorAll('#launcher a')]; let at = 0, last = performance.now(), gone = false;
const pick = i => { at = (i + games.length) % games.length; games.forEach((g, k) => g.classList.toggle('on', k === at)); games[at].focus({ preventScroll: true }); };
games.forEach((g, i) => { g.onpointerenter = () => pick(i); g.onfocus = () => { if (at !== i) pick(i); }; });
addEventListener('pageshow', () => { gone = false; pick(at); }); // also when you come back with the browser's Back button
addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'Space') e.preventDefault(); }); // input.js already hears these
(function frame(now) {
  requestAnimationFrame(frame); const { moves } = input.poll(Math.min(.1, (now - last) / 1000 || 0)); last = now;
  if (help.open) { if (moves.has('back')) help.close(); return; }
  if (moves.has('left') || moves.has('up')) pick(at - 1); if (moves.has('right') || moves.has('down')) pick(at + 1);
  if (moves.has('ok') && !gone) { gone = true; location.href = games[at].href; }
})(last);
