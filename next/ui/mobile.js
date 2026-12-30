// One thumb per side. Keep each finger captured until release, even outside the button.
export function createMobile(input, useTouch, tilt, sensitivity = () => 50) {
  const root = document.createElement('div');
  root.id = 'touch';
  root.hidden = true;
  root.innerHTML = `
    <div class="connect" role="status"><span></span><button>Use touch</button></div>
    <div class="drive-tools">
      <button data-tap="center">Center</button>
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
      <button data-hold="boost" hidden>Nitrous</button>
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
  const press = key => key === 'center' ? tilt.center() : input.tap(key), note = root.querySelector('.connect span');
  addEventListener('click', e => { if (choice === 'tilt' && !e.target.closest?.('.connect button')) tilt.ask(); }, true); // any tap will do: iPhones have to ask
  const map = root.querySelector('.drive-tools [data-tap=map]'), join = root.querySelector('[data-tap=action]'), nitrous = root.querySelector('[data-hold=boost]');
  const fingers = new Map(); let gasAt = 0; // where the gas thumb rests: sliding down from there eases off, up to a thumb's width
  root.onpointermove = e => { if (fingers.get(e.pointerId)?.dataset.hold !== 'up') return; gasAt = Math.min(gasAt, e.clientY); input.gas(1 - .75 * (e.clientY - gasAt) / 60); };
  function release(e) {
    const button = fingers.get(e.pointerId);
    if (!button) return;
    fingers.delete(e.pointerId);
    if (button.dataset.tap) {
      // Secondary fingers don't always produce clicks while the throttle is held.
      if (e.type === 'pointerup') press(button.dataset.tap);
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
    if (button.dataset.hold === 'up') { gasAt = e.clientY; input.gas(1); }
    button.classList.add('held');
    input.touch(button.dataset.hold, true);
  };
  root.onpointerup = root.onpointercancel = root.onlostpointercapture = release;
  root.onclick = e => {
    const button = e.target.closest('[data-tap]');
    if (button && !root.hidden && e.detail === 0) press(button.dataset.tap); // keyboard or assistive activation
  };
  for (const event of ['blur', 'pagehide', 'orientationchange']) window.addEventListener(event, clear);
  document.addEventListener('visibilitychange', clear);

  let state = '', choice = '', waiting = 0, landscape = false;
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
      let next = ''; choice = mode;
      const tilting = mode === 'tilt', steer = tilting && game && !game.done && !game.chart?.open ? tilt.steer(sensitivity()) : null; input.tilt(steer);
      if (tilting && !landscape) { landscape = true; try { screen.orientation.lock('landscape').catch(() => {}); } catch {} } // where the browser allows it, so a big turn doesn't flip the picture
      if (!tilting && landscape) { landscape = false; try { screen.orientation.unlock(); } catch {} }
      if (game && !game.done) {
        if (mode === 'touch' || tilting) next = game.chart?.open ? 'map' : 'drive';
        if (mode === 'controller' && !input.connected) next = 'connect';
      }
      if (state !== next) {
        clear();
        state = next;
        lastLift = -Infinity;
        root.hidden = !state;
        root.dataset.mode = state;
        clearSelection();
        document.body.classList.toggle('mobile', (mode === 'touch' || tilting) && !!state);
      }
      // Until the phone shares its sensors the arrows stay, so nobody is left without steering.
      const how = tilting ? steer === null && state === 'drive' ? 'wait' : 'tilt' : 'arrows'; if (how !== 'wait') waiting = 0; else waiting ||= performance.now();
      const stuck = how === 'wait' && performance.now() - waiting > 1500; if (root.dataset.steer !== how) root.dataset.steer = how; if (root.dataset.stuck !== String(stuck)) root.dataset.stuck = stuck;
      const say = tilting ? tilt.denied ? 'Tilt is blocked. Close this tab, open the game again and tap Allow' : tilt.asks ? 'Tap here to allow tilt' : 'No tilt from this phone. Turn on motion sensors for this site' : 'Press a button on your controller'; if (note.textContent !== say) note.textContent = say;
      if (state !== 'drive') return;
      const hideMap = !game.course || !!game.route;
      if (map.hidden !== hideMap) map.hidden = hideMap;
      if (join.hidden !== !game.spot) join.hidden = !game.spot;
      const word = game.spot?.shop ? 'Enter' : 'Join'; if (join.textContent !== word) join.textContent = word;
      if (nitrous.hidden !== !game.nitrous) nitrous.hidden = !game.nitrous;
    }
  };
}
