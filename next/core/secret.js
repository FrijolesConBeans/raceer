// Up, up, down, down, left. Arrow keys, the D-pad, or a mouse: two notches up, two notches down, left click. Only while a menu is open, so
// nobody finds it by driving.
const CODE = ['up', 'up', 'down', 'down', 'left'], TIME = 4000;

export function createSecret(done, now = () => performance.now()) {
  let keys = [];
  return {
    press(key) {
      const t = now();
      keys = [...keys, [key, t]].slice(-CODE.length);
      if (keys.length < CODE.length || t - keys[0][1] > TIME || keys.some(([k], i) => k !== CODE[i])) return false;
      keys = [];
      done();
      return true;
    },
  };
}

export function listen(secret, open, target = window) {
  const ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  target.addEventListener('keydown', e => { if (!e.repeat && open()) secret.press(ARROWS[e.code] || e.code); }, true);
  let notch = -1e9;
  target.addEventListener('wheel', e => { // a trackpad sends a stream of small ones: only what comes after a pause counts
    const t = performance.now(), fresh = t - notch > 90 || Math.abs(e.deltaY) >= 100; // a mouse's notch is a big step
    notch = t;
    if (fresh && open() && Math.abs(e.deltaY) > Math.abs(e.deltaX)) secret.press(e.deltaY < 0 ? 'up' : 'down');
  }, { capture: true, passive: true });
  let eat = false;
  target.addEventListener('pointerdown', e => { eat = e.pointerType === 'mouse' && e.button === 0 && open() && secret.press('left'); }, true);
  target.addEventListener('click', e => { if (eat) { e.stopPropagation(); e.preventDefault(); } eat = false; }, true); // the last click of the code presses no button
  let was = [];
  return { // the controller, once a frame
    poll(pad) { const now = [12, 13, 14, 15].map(i => !!pad?.buttons[i]?.pressed); now.forEach((on, i) => { if (on && !was[i] && open()) secret.press(['up', 'down', 'left', 'right'][i]); }); was = now; },
  };
}
