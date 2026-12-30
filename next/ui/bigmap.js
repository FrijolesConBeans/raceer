// The big map of Free Roam: move the pointer, place stops, and the course is drawn along the streets. North is up.
// The game is paused while it is open. Controller: stick moves, triggers zoom. Mouse: click places a stop, drag moves, wheel zooms.
import { MARK } from './street.js';
export const far = (m, units) => units === 'mph' ? (m < 160 ? `${Math.max(50, Math.round(m * 3.281 / 50) * 50)} ft` : `${(m / 1609.3).toFixed(1)} mi`) : m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`;
const COL = { ground: '#161d25', park: '#24382f', water: '#1d3a4c', rail: '#5a4a42', street: '#4b5866', main: '#6b7988', name: '#aab4be', paper: '#f6ecd8', gold: '#ffb35c', red: '#d8381e', course: '#5fd4ea', ink: '#10151b' };
const short = n => n.replace(' Street', ' St').replace(' Avenue', ' Ave').replace(' Boulevard', ' Blvd').replace(' Drive', ' Dr');
export function pin(c, x, y, r, text) { c.fillStyle = COL.ink; c.beginPath(); c.arc(x, y, r + 2.5, 0, 7); c.fill(); c.fillStyle = COL.course; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = COL.ink; c.font = `700 ${r * 1.4}px Barlow,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y + r * .08); }

// The career's buildings: a square with G, D or P, kept upright (turn = how far the small map is turned).
export function shopPin(c, { x, z, y = z, id, color }, r, turn = null) {
  c.save(); c.translate(x, y); if (turn !== null) c.rotate(-Math.PI - turn);
  c.fillStyle = COL.ink; c.fillRect(-r - 3, -r - 3, 2 * r + 6, 2 * r + 6); c.fillStyle = color; c.fillRect(-r, -r, 2 * r, 2 * r);
  c.fillStyle = COL.ink; c.font = `700 ${r * 1.7}px Barlow,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText({ garage: 'G', dealer: 'D', parts: 'P' }[id], 0, r * .1); c.restore();
}

export function patrolPin(c, x, y, r, active) {
  c.save(); c.translate(x, y); c.rotate(Math.PI / 4);
  c.strokeStyle = '#10151b'; c.lineWidth = r * .5;
  c.strokeRect(-r, -r, 2 * r, 2 * r);
  c.fillStyle = '#488eff'; c.fillRect(-r, -r, 2 * r, 2 * r);
  c.fillStyle = active ? '#ff453d' : '#f4faff'; c.fillRect(0, -r, r, 2 * r);
  c.restore();
}

export function createBigMap(root, place, course, { units, sound, close, patrols }) {
  root.innerHTML = '<canvas aria-label="Map of Houston"></canvas><div class="bar"><b></b><span></span></div><div class="keys"></div>'; const cv = root.firstChild, c = cv.getContext('2d'), [title, note] = root.querySelectorAll('.bar *'), keys = root.querySelector('.keys');
  const D = place.data, streets = place.streets, [x0, z0, x1, z1] = D.box, marks = [...place.spots, ...(place.shops || []).map(s => Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(s), label: { value: s.name } })), ...(place.traps || []), ...(place.landmarks || []).map(s => ({ ...s, color: COL.paper, get hidden() { return !!place.shops?.some(b => !b.hidden && Math.hypot(b.x - s.x, b.z - s.z) < 45); } }))];
  const names = [...Map.groupBy(streets.filter(r => r.name && r.name !== 'Link'), r => r.name)].flatMap(([name, list]) => { const pick = []; for (const r of list.sort((a, b) => b.len - a.len)) { const x = (r.a[0] + r.b[0]) / 2, z = (r.a[1] + r.b[1]) / 2; if (r.len > 40 && pick.every(p => Math.hypot(p.x - x, p.z - z) > 520)) { const a = Math.atan2(r.dz, r.dx); pick.push({ name: short(name), x, z, len: r.len, a: Math.abs(a) > Math.PI / 2 ? a + Math.PI : a }); } } return pick; }).sort((a, b) => b.len - a.len);
  const poly = (list, color) => { c.fillStyle = color; c.beginPath(); for (const p of list) { const q = Array.isArray(p[0][0]) ? p[0] : p; q.forEach((v, i) => i ? c.lineTo(...v) : c.moveTo(...v)); c.closePath(); } c.fill(); }, lines = (list, w, color) => { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); for (const l of list) l.forEach((v, i) => i ? c.lineTo(...v) : c.moveTo(...v)); c.stroke(); };
  let car = { x: 0, z: 0, h: 0 }, at = { x: 0, z: 0 }, zoom = 1, W = 1, H = 1, dpr = 1, dirty = true, drag = null, device = 'keyboard', hot = null, open = false;
  const toMap = e => ({ x: at.x + (e.clientX - W / 2) / zoom, z: at.z + (e.clientY - H / 2) / zoom }), hold = () => { at.x = Math.min(x1, Math.max(x0, at.x)); at.z = Math.min(z1, Math.max(z0, at.z)); zoom = Math.min(3.2, Math.max(Math.min(W / (x1 - x0), H / (z1 - z0)), zoom)); dirty = true; };
  const near = p => marks.filter(m => !m.hidden && Math.hypot(m.x - p.x, m.z - p.z) * zoom < 22).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  const add = p => { if (course.stops.length >= 9) { sound('deny'); return; } const m = near(p) || p; course.add(m.x, m.z); sound('go'); dirty = true; }, undo = () => { if (course.stops.length) sound('back'); course.undo(); dirty = true; }, clear = () => { course.clear(); sound('back'); dirty = true; };
  cv.onpointerdown = e => { device = 'mouse'; cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, far: false }; }; cv.onpointermove = e => { device = 'mouse'; if (drag) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) drag.far = true; if (drag.far) { at.x -= e.movementX / zoom; at.z -= e.movementY / zoom; hold(); } } hot = toMap(e); dirty = true; };
  cv.onpointerup = e => { if (drag && !drag.far && e.button === 0) add(toMap(e)); drag = null; }; cv.oncontextmenu = e => { e.preventDefault(); undo(); }; cv.onwheel = e => { e.preventDefault(); const p = toMap(e); zoom *= Math.exp(-e.deltaY * .0015); hold(); const q = toMap(e); at.x += p.x - q.x; at.z += p.z - q.z; hold(); };
  let revision = 0;
  function draw() {
    revision++;
    const P = v => [(v.x - at.x) * zoom + W / 2, (v.z - at.z) * zoom + H / 2], big = Math.max(1, zoom), touch = device === 'mouse' ? hot || at : at, over = near(touch), street = course.snap(touch.x, touch.z);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = COL.ground; c.fillRect(0, 0, W, H); c.save(); c.translate(W / 2, H / 2); c.scale(zoom, zoom); c.translate(-at.x, -at.z); c.lineCap = c.lineJoin = 'round';
    poly(D.parks, COL.park); poly(D.water, COL.water); c.setLineDash([9, 7]); c.lineCap = 'butt'; lines([...D.rail.map(r => Array.isArray(r[0][0]) ? r[0] : r)], 2.4 / big, COL.rail); c.setLineDash([]); c.lineCap = 'round';
    lines(streets.filter(r => r.w < 10).map(r => [r.a, r.b]), Math.max(7, 1.7 / zoom), COL.street); lines(streets.filter(r => r.w >= 10).map(r => [r.a, r.b]), Math.max(11, 2.6 / zoom), COL.main);
    c.restore();
    // names, the long streets first, never on top of each other
    const used = []; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 14px Barlow,sans-serif'; c.lineJoin = 'round'; for (const n of names) { const [x, y] = P(n), w = c.measureText(n.name).width; if (x < 0 || y < 0 || x > W || y > H || w > n.len * zoom * 1.9 + 14 || used.some(u => Math.abs(u[0] - x) < (u[2] + w) / 2 + 6 && Math.abs(u[1] - y) < 26)) continue; used.push([x, y, w]); c.save(); c.translate(x, y); c.rotate(n.a); c.strokeStyle = COL.ground; c.lineWidth = 4; c.strokeText(n.name, 0, 0); c.fillStyle = COL.name; c.fillText(n.name, 0, 0); c.restore(); }
    c.save(); c.translate(W / 2, H / 2); c.scale(zoom, zoom); c.translate(-at.x, -at.z); c.lineCap = c.lineJoin = 'round'; if (course.line.length) { const l = [course.line.map(p => [p.x, p.z])]; lines(l, Math.max(20, 9 / zoom), COL.ink); lines(l, Math.max(12, 5 / zoom), COL.course); } c.restore(); // over the names, so it reads as one line
    for (const m of marks) { if (m.hidden) continue; const [x, y] = P(m), color = MARK[m.status]?.color || m.color || COL.gold, label = m.label || m.name; if (m.shop) shopPin(c, { x, y, id: m.id, color }, 8); else { c.fillStyle = COL.ink; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); c.fillStyle = color; c.beginPath(); c.arc(x, y, 6.5, 0, 7); c.fill(); } if (m === over || (zoom > .5 && !m.trap)) { c.font = '700 16px Barlow,sans-serif'; c.textAlign = 'left'; c.strokeStyle = COL.ink; c.lineWidth = 5; c.strokeText(label, x + 14, y); c.fillStyle = color; c.fillText(label, x + 14, y); } }
    for (const u of patrols?.() || []) patrolPin(c, ...P(u.car.pos), 6, u.pursuing);
    course.stops.forEach((s, i) => pin(c, ...P(s), 12, String(i + 1)));
    { const [x, y] = P(car); c.save(); c.translate(x, y); c.rotate(Math.PI - car.h); c.fillStyle = '#fff'; c.strokeStyle = COL.ink; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -14); c.lineTo(9, 10); c.lineTo(0, 5); c.lineTo(-9, 10); c.closePath(); c.stroke(); c.fill(); c.restore(); }
    if (device !== 'mouse') { c.strokeStyle = COL.ink; for (const [w, col] of [[6, COL.ink], [2.5, COL.paper]]) { c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.arc(W / 2, H / 2, 13, 0, 7); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(W / 2 + a * 13, H / 2 + b * 13); c.lineTo(W / 2 + a * 24, H / 2 + b * 24); } c.stroke(); } }
    title.textContent = over?.label || over?.name || short(street?.r.name || 'Houston').replace(/^Link$/, 'Houston'); note.textContent = course.stops.length ? `${course.stops.length} ${course.stops.length === 1 ? 'stop' : 'stops'}, ${far(course.length, units())}` : 'No course yet';
    keys.textContent = document.body.classList.contains('mobile') ? 'Tap to add a stop · Drag to move' : device === 'gamepad' ? 'A  add stop      X  undo      Y  clear      Triggers  zoom      B  drive' : device === 'mouse' ? 'Click  add stop      Right-click  undo      Wheel  zoom      Drag  move      M  drive' : 'Arrows  move      Enter  add stop      Backspace  undo      C  clear      + −  zoom      M  drive'; dirty = false;
  }
  const size = () => { dpr = Math.min(2, devicePixelRatio); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; hold(); };
  return {
    get revision() { return revision; },
    get open() { return open; },
    show(x, z, h) { open = true; root.hidden = false; car = { x, z, h }; at = { x, z }; hot = null; course.from(x, z); zoom = .75; size(); addEventListener('resize', size); draw(); },
    hide() { open = false; root.hidden = true; removeEventListener('resize', size); },
    // stick: { x, y, zoom, gamepad } held now; taps and moves as the menus get them
    update(dt, { taps, moves }, stick) {
      if (stick.gamepad) device = 'gamepad'; else if (stick.x || stick.y || stick.zoom) device = 'keyboard'; if (moves.has('ok') && device === 'mouse') device = 'keyboard';
      if (stick.x || stick.y || stick.zoom) { const v = Math.min(W, H) * .95 * dt / zoom; at.x += stick.x * v; at.z += stick.y * v; zoom *= Math.exp(stick.zoom * 1.9 * dt); hold(); }
      if (moves.has('ok')) add(at); else if (taps.has('action') || taps.has('undo')) undo(); if (taps.has('camera')) clear();
      if (moves.has('back') || taps.has('pause') || taps.has('map')) { close(); return; } if (dirty) draw();
    },
  };
}
