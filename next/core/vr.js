// VR on a headset, made for the Quest browser on its own. You sit in the car's own cockpit.
// Steering: hold the wheel with the grip buttons and turn it, or the left stick (VR menu, or Settings > VR).
// Right trigger gas, left trigger brake, A handbrake, B nitrous, X the same as Enter (join a race, go into a shop), Y the VR menu.
// The seat moves in cm (vrUp, vrForward, vrSide in the save), and the cockpit moves round you while you change it.
import * as T from 'three';

const LOCK = 2.6, REACH = .34; // wheel turn for full steering (rad, about 150 degrees each way); how near the middle of the wheel a hand closes on it (m)
const Y = new T.Vector3(0, 1, 0), FLIP = new T.Quaternion().setFromAxisAngle(Y, Math.PI), clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export async function startVR(session, { game: g, S, save, input, tick, recover, click, alive, done }) {
  const xr = g.renderer.xr, cam = g.camera, seat = new T.Group(), center = new T.Group(); seat.add(center); // seat: the driver's eye in the car. center: where the headset started, so you look straight ahead
  // Three moves the grips. They have to exist before the session starts, or the controllers never connect to them.
  const hands = [0, 1].map(i => { const grip = xr.getControllerGrip(i); if (!grip.userData.glove) { grip.add(grip.userData.glove = new T.Mesh(new T.BoxGeometry(.035, .09, .11), new T.MeshStandardMaterial({ color: 0x23262c, roughness: .8, emissive: 0x0c0d10 }))); grip.addEventListener('connected', e => { grip.userData.src = e.data; }); grip.addEventListener('disconnected', () => { grip.userData.src = null; }); } center.add(grip); return grip; });
  g.quality.choose('low'); // a headset draws everything twice: Low also leaves out the extra passes after the picture, which can't work in VR
  xr.enabled = true; xr.setReferenceSpaceType('local'); xr.setFramebufferScaleFactor(.8); await xr.setSession(session); xr.setFoveation(1);
  g.scene.add(seat); center.add(cam);

  // Two flat cards in front of you: the VR menu, and what the HUD says (count-down, position, directions)
  const card = (w, h, cw, ch) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); m.renderOrder = 20; m.frustumCulled = false; seat.add(m); return { m, x: c.getContext('2d'), map }; };
  const panel = card(.5, .5, 600, 600), news = card(.9, .225, 1024, 256); panel.m.position.set(0, -.1, -.6); news.m.position.set(0, .04, -1.3); panel.m.visible = false;
  const cm = (key, label) => ({ label, value: () => `${S[key] > 0 ? '+' : ''}${S[key]} cm`, change: d => save.set(key, clamp(S[key] + d * 2, -30, 30)) });
  const rows = [
    { label: 'Resume', go: () => show(false) },
    { label: 'Steering', value: () => S.vrSteer === 'stick' ? 'Left stick' : 'Grab the wheel', change: () => save.set('vrSteer', S.vrSteer === 'stick' ? 'wheel' : 'stick') },
    cm('vrUp', 'Seat height'), cm('vrForward', 'Seat forward'), cm('vrSide', 'Seat to the right'),
    { label: 'Center my view', go: () => { recenter(); show(false); } },
    { label: 'Reset the car', go: () => { recover(); show(false); } },
    { label: 'Exit VR', value: () => 'Pause menu', go: () => stop() },
  ];
  let at = 0, open = false, drawn = '';
  const font = (w, px) => `${w} ${px}px Barlow, "Arial Narrow", sans-serif`;
  function paint() {
    const key = at + rows.map(w => w.value?.() || '').join(); if (key === drawn) return; drawn = key; const { x } = panel;
    x.clearRect(0, 0, 600, 600); x.fillStyle = '#10151bf0'; x.beginPath(); x.roundRect(0, 0, 600, 600, 24); x.fill(); x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillStyle = '#ffb35c'; x.font = font('italic 700', 54); x.fillText('VR', 32, 52);
    rows.forEach((w, i) => { const y = 120 + i * 54, on = i === at; if (on) { x.fillStyle = '#f6ecd8'; x.fillRect(20, y - 25, 560, 50); } x.textAlign = 'left'; x.fillStyle = on ? '#10151b' : '#f6ecd8'; x.font = font(600, 32); x.fillText(w.label, 36, y); if (w.value) { x.textAlign = 'right'; x.fillStyle = on ? '#d8381e' : '#ffb35c'; x.fillText(w.change ? `‹ ${w.value()} ›` : w.value(), 564, y); } });
    x.textAlign = 'left'; x.fillStyle = '#f6ecd8aa'; x.font = font(600, 24); x.fillText('Stick: pick and change    A: choose    B: back', 32, 572); panel.map.needsUpdate = true;
  }
  const H = document.getElementById('hud'), q = k => H.querySelector(`[data-k=${k}]`)?.textContent.trim() || ''; let said = null, tip = 8, every = 0;
  function tell() {
    const lines = [tip > 0 && 'Y: VR menu', ...q('call').split('\n'), [q('place'), q('lap')].filter(Boolean).join('    '), q('turn'), q('hint')].filter(Boolean).slice(0, 3), key = lines.join('\n'); if (key === said) return; said = key; const { x } = news;
    x.clearRect(0, 0, 1024, 256); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    lines.forEach((l, i) => { const y = 128 + (i - (lines.length - 1) / 2) * 76; x.font = font(i ? 600 : 'italic 700', i ? 54 : 68); x.lineWidth = 10; x.strokeStyle = '#10151bcc'; x.strokeText(l, 512, y, 1000); x.fillStyle = '#f6ecd8'; x.fillText(l, 512, y, 1000); }); news.map.needsUpdate = true;
  }
  function show(on) { if (open === on) return; open = on; panel.m.visible = on; if (!g.duel) g.paused = on; if (on) { at = 0; held.clear(); } click(on ? 'go' : 'back'); } // a race against a friend doesn't wait

  // Straight ahead is wherever you look now: the headset's turn and position are taken out, so your eyes land on the driver's eye
  const e = new T.Euler();
  function recenter() { e.setFromQuaternion(cam.quaternion, 'YXZ'); center.quaternion.setFromAxisAngle(Y, -e.y); center.position.copy(cam.position).applyQuaternion(center.quaternion).negate(); center.updateMatrix(); }

  // The wheel, in the car's own space: the cockpit's own steering wheel if it can be found, else where one usually is
  const W = { c: new T.Vector3(), u: new T.Vector3(), v: new T.Vector3(), a: new T.Vector3(), r: .18 }; let look = null;
  const seen = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  function findWheel() {
    look = g.car3d; let node = null; look.group.traverse(o => { if (!node && /^(Steering$|16[ _]\|)/.test(o.name) && seen(o)) node = o; }); look.holder.updateMatrixWorld(true);
    const box = node ? new T.Box3().setFromObject(node) : null, tall = box ? box.max.y - box.min.y : 0; // up and down: the same whichever way the car points
    if (tall > .2 && tall < .5) { look.holder.worldToLocal(box.getCenter(W.c)); W.r = tall / 2; } else { W.c.copy(look.eye).add(new T.Vector3(0, -.3, .42)); W.r = .18; }
    W.a.copy(look.eye).sub(W.c).normalize(); W.u.crossVectors(Y, W.a).normalize(); W.v.crossVectors(W.a, W.u); // a toward you, u to your right, v up the wheel
  }

  // Hands, from the headset's space into the car's: the seat (eye + your adjustment), turned to face forward, and the centring
  const toCar = new T.Matrix4(), turnY = new T.Matrix4().makeRotationY(Math.PI), adj = new T.Vector3(), d = new T.Vector3(), was = {}, held = new Set();
  const handAt = (grip, to = new T.Vector3()) => to.setFromMatrixPosition(grip.matrix).applyMatrix4(toCar);
  const pads = () => { const out = {}; for (const h of hands) { const s = h.userData.src; if (s?.gamepad && s.handedness) out[s.handedness] = { grip: h, pad: s.gamepad }; } return out; };
  const b = (p, i) => !!p?.pad.buttons[i]?.pressed, v = (p, i) => p?.pad.buttons[i]?.value || 0, ax = (p, i) => p?.pad.axes[i] || 0; // xr-standard: 0 trigger, 1 grip, 4 A or X, 5 B or Y, axes 2 and 3 the stick
  const edge = (k, on) => { const now = on && !was[k]; was[k] = on; return now; };
  let turn = 0, before = null, grip = '', ctl = null, boost = false, dir = '', wait = 0, n = 0;
  function wheel(P, dt) { // turn: how far the wheel is turned, + = anticlockwise as you see it
    for (const side of ['left', 'right']) { const p = P[side], down = b(p, 1), fresh = edge('grip' + side, down); if (!down) held.delete(side); else if (fresh && handAt(p.grip, d).sub(W.c).length() < REACH) held.add(side); }
    const on = [...held].sort(), spots = on.map(s => handAt(P[s].grip).sub(W.c)), k = on.join(); let ang = null; // two hands: the line from the left one to the right one. One hand: where it is round the middle
    if (spots.length === 2) { d.subVectors(spots[1], spots[0]); ang = Math.atan2(d.dot(W.v), d.dot(W.u)); } else if (spots.length === 1) ang = Math.atan2(spots[0].dot(W.v), spots[0].dot(W.u));
    if (ang === null) { turn *= Math.exp(-5 * dt); before = null; } else { if (k === grip && before !== null) turn = clamp(turn + wrap(ang - before), -LOCK, LOCK); before = ang; } grip = k; // let go and it comes back to the middle
    return clamp(-turn / LOCK, -1, 1);
  }
  function pick(P, dt) { // moving through the VR menu: either stick, held for a repeat
    const x = ax(P.left, 2) || ax(P.right, 2), y = ax(P.left, 3) || ax(P.right, 3), now = y < -.6 ? 'up' : y > .6 ? 'down' : x < -.6 ? 'left' : x > .6 ? 'right' : '';
    let go = false; if (now !== dir) { go = !!now; wait = 0; } else if (now && (wait += dt) > .4) { go = true; wait -= .12; } dir = now; if (!go) return;
    if (now === 'up' || now === 'down') at = (at + (now === 'up' ? -1 : 1) + rows.length) % rows.length; else rows[at].change?.(now === 'left' ? -1 : 1); click('move');
  }

  let ended = false;
  function stop() { input.vr = null; session.end().catch(() => {}); }
  session.addEventListener('end', () => {
    if (ended) return; ended = true; input.vr = null; xr.setAnimationLoop(null); xr.enabled = false; center.remove(cam); seat.removeFromParent(); for (const h of hands) h.removeFromParent();
    for (const c of [panel, news]) { c.map.dispose(); c.m.geometry.dispose(); c.m.material.dispose(); }
    if (alive()) g.quality.choose(S.quality); done(open && alive()); // left from the menu: the pause menu takes over
  });

  const vr = {
    W, stop, get open() { return open; },
    get wheel() { return S.vrSteer === 'stick' || open ? undefined : -turn; }, // for the cockpit's wheel, in its own units: + = clockwise
    drive() { return open || !ctl ? null : ctl; }, boost: () => !open && boost,
    toRef(p) { return p.clone().applyMatrix4(new T.Matrix4().copy(toCar).invert()); }, // a point in the car, in the headset's space (for tests)
    frame(dt) { // once a frame, before drawing
      if (look !== g.car3d) findWheel(); if (++n === 4) recenter(); // the first frames have no headset pose yet
      const P = pads(), eye = g.car3d.eye; adj.set(-S.vrSide / 100, S.vrUp / 100, S.vrForward / 100); toCar.makeTranslation(eye.x + adj.x, eye.y + adj.y, eye.z + adj.z).multiply(turnY).multiply(center.matrix);
      const yb = edge('y', b(P.left, 5)), xb = edge('x', b(P.left, 4)), ab = edge('a', b(P.right, 4)), bb = edge('b', b(P.right, 5)), tb = edge('t', v(P.right, 0) > .6);
      if (open) { pick(P, dt); if (ab || tb) { const w = rows[at]; if (w.go) w.go(); else { w.change(1); click('move'); } } else if (bb || yb) show(false); if (open) paint(); }
      else { if (yb) show(true); if (xb) input.tap('action'); }
      if (!open) {
        const x = ax(P.left, 2), t = Math.max(0, (Math.abs(x) - input.dead) / (1 - input.dead)), stick = Math.sign(x) * t ** (1.95 - input.steering * .0095), turned = wheel(P, dt); // the stick has the same curve as a controller's
        ctl = { gamepad: true, steer: S.vrSteer === 'stick' ? stick : turned, throttle: v(P.right, 0), brake: v(P.left, 0), handbrake: b(P.right, 4) }; boost = b(P.right, 5);
      }
      seat.position.copy(eye).add(adj).applyQuaternion(g.pose.quat).add(g.pose.pos); seat.quaternion.copy(g.pose.quat).multiply(FLIP);
      tip -= dt; if (++every % 6 === 0) tell();
    },
  };
  input.vr = vr; xr.setAnimationLoop(t => tick(t));
  return vr;
}
