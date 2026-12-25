// One thumb per side. Keep each finger captured until release, even outside the button.
export function createMobile(input, useTouch) {
  const root = document.createElement('div');
  root.id = 'touch';
  root.hidden = true;
  root.innerHTML = `
    <div class="connect" role="status">Press a button on your controller<button>Use touch</button></div>
    <div class="drive-tools">
      <button data-tap="map">Map</button>
      <button data-tap="reset">Reset</button>
      <button data-tap="camera" aria-label="Camera"><svg viewBox="0 0 24 24"><path d="M2 7h5l2-3h6l2 3h5v13H2Z"/><circle cx="12" cy="13" r="4"/></svg></button>
      <button data-tap="pause" aria-label="Pause"><svg viewBox="0 0 24 24"><path d="M8 4v16M16 4v16" stroke-width="5"/></svg></button>
    </div>
    <div class="steer">
      <button data-hold="left" aria-label="Steer left"><svg viewBox="0 0 24 24"><path d="M16 3l-9 9 9 9"/></svg></button>
      <button data-hold="right" aria-label="Steer right"><svg viewBox="0 0 24 24"><path d="M8 3l9 9-9 9"/></svg></button>
    </div>
    <div class="pedals">
      <button data-hold="hand">Handbrake</button>
      <button data-hold="down">Brake</button>
      <button data-hold="up">Gas</button>
    </div>
    <button data-tap="action">Join</button>
    <div class="map-tools">
      <button data-hold="far" aria-label="Zoom out">−</button>
      <button data-hold="near" aria-label="Zoom in">+</button>
      <button data-tap="undo">Undo</button>
      <button data-tap="camera">Clear</button>
      <button data-tap="map">Drive</button>
    </div>`;
  root.querySelector('.connect button').onclick = useTouch;
  document.body.append(root);
  const map = root.querySelector('.drive-tools [data-tap=map]'), join = root.querySelector('[data-tap=action]');
  const fingers = new Map();
  function release(e) {
    const button = fingers.get(e.pointerId);
    if (!button) return;
    fingers.delete(e.pointerId);
    if (button.dataset.tap) {
      // Secondary fingers don't always produce clicks while the throttle is held.
      if (e.type === 'pointerup') input.tap(button.dataset.tap);
      return;
    }
    if ([...fingers.values()].includes(button)) return;
    button.classList.remove('held');
    input.touch(button.dataset.hold, false);
  }
  function clear() {
    for (const button of fingers.values()) button.classList.remove('held');
    fingers.clear();
    input.clearTouch();
  }
  root.oncontextmenu = e => e.preventDefault();
  root.onpointerdown = e => {
    const button = e.target.closest('[data-hold],[data-tap]');
    if (!button || e.button !== 0) return;
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, button);
    if (button.dataset.tap) return;
    button.classList.add('held');
    input.touch(button.dataset.hold, true);
  };
  root.onpointerup = root.onpointercancel = root.onlostpointercapture = release;
  root.onclick = e => {
    const button = e.target.closest('[data-tap]');
    if (button && !root.hidden && e.detail === 0) input.tap(button.dataset.tap); // keyboard or assistive activation
  };
  for (const event of ['blur', 'pagehide', 'orientationchange']) window.addEventListener(event, clear);
  document.addEventListener('visibilitychange', clear);

  let state = '';
  const playing = () => state === 'drive' || state === 'map';
  // Safari may interpret two thumbs on separate buttons as a page gesture.
  // Drive and map actions use pointer events, so prevent only browser gestures.
  let lastLift = -Infinity;
  function blockZoom(e) {
    if (!playing() || !e.cancelable) return;
    if (e.type === 'touchmove' && e.touches.length < 2) return;
    if (e.type === 'touchend') {
      const elapsed = e.timeStamp - lastLift;
      lastLift = e.timeStamp;
      if (elapsed > 350) return;
    }
    e.preventDefault();
  }
  for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'touchmove', 'touchend']) {
    document.addEventListener(type, blockZoom, { passive: false });
  }

  function clearSelection() {
    if (!playing()) return;
    const selection = document.getSelection();
    if (selection && !selection.isCollapsed) selection.removeAllRanges();
  }
  document.addEventListener('selectstart', e => { if (playing()) e.preventDefault(); });
  document.addEventListener('selectionchange', clearSelection);
  document.addEventListener('contextmenu', e => { if (state === 'drive') e.preventDefault(); });

  return {
    get active() { return state === 'drive'; },
    update(mode, game) {
      let next = '';
      if (game && !game.done) {
        if (mode === 'touch') next = game.chart?.open ? 'map' : 'drive';
        if (mode === 'controller' && !input.connected) next = 'connect';
      }
      if (state !== next) {
        clear();
        state = next;
        lastLift = -Infinity;
        root.hidden = !state;
        root.dataset.mode = state;
        clearSelection();
        document.body.classList.toggle('mobile', mode === 'touch' && !!state);
      }
      if (state !== 'drive') return;
      const hideMap = !game.course || !!game.route;
      if (map.hidden !== hideMap) map.hidden = hideMap;
      if (join.hidden !== !game.spot) join.hidden = !game.spot;
    }
  };
}
