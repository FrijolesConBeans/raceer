// Dusk Motors and Dusk Performance, drawn with the city's own brushes (see houston-look.js), so they share its light, mist and tiles.
import { dealer, parts } from './shops-layout.js';

const canvasText = (c, w, h, back, front, text, font) => {
  c.fillStyle = back; c.fillRect(0, 0, w, h);
  c.fillStyle = front; c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, w / 2, h * .54, w * .94);
};

// The big signs, and what you see through the glass.
export function shopMaterials({ canvas, texture, basic, add }) {
  const name = (key, back, front, text) => { const c = canvas(1024, 128); canvasText(c, 1024, 128, back, front, text, 'italic 700 118px Barlow,"Arial Narrow",sans-serif'); add(key, basic(texture(c))); };
  name('dealerSign', '#0d1218', '#f6ecd8', 'DUSK MOTORS');
  name('partsSign', '#a8200f', '#fff3df', 'DUSK PERFORMANCE');

  // A lit showroom: pale back wall, ceiling strips, and two cars under covers so no real design is drawn.
  const room = canvas(1024, 256), x = room;
  const wash = x.createLinearGradient(0, 0, 0, 256); wash.addColorStop(0, '#fff4dc'); wash.addColorStop(.55, '#d9c8a8'); wash.addColorStop(.72, '#8d8070'); wash.addColorStop(1, '#5b534b');
  x.fillStyle = wash; x.fillRect(0, 0, 1024, 256);
  x.fillStyle = '#fffdf6'; for (let i = 0; i < 8; i++) x.fillRect(30 + i * 126, 18, 88, 9);
  x.fillStyle = '#b8a88c'; for (let i = 0; i < 5; i++) x.fillRect(100 + i * 205, 40, 3, 140);
  for (const [cx, tint] of [[210, '#a92a1a'], [520, '#2c3540'], [830, '#c98a2a']]) {
    x.fillStyle = '#3a342e66'; x.beginPath(); x.ellipse(cx, 217, 118, 12, 0, 0, 7); x.fill();
    x.fillStyle = tint; x.beginPath(); x.moveTo(cx - 112, 212); x.quadraticCurveTo(cx - 112, 176, cx - 72, 172);
    x.quadraticCurveTo(cx - 40, 134, cx + 4, 134); x.quadraticCurveTo(cx + 50, 134, cx + 72, 170); x.quadraticCurveTo(cx + 112, 176, cx + 110, 212); x.fill();
    x.fillStyle = '#ffffff30'; x.beginPath(); x.moveTo(cx - 66, 172); x.quadraticCurveTo(cx - 36, 139, cx + 4, 139); x.lineTo(cx + 4, 146); x.quadraticCurveTo(cx - 28, 148, cx - 52, 174); x.fill();
  }
  x.fillStyle = '#20262d'; for (let i = 0; i <= 10; i++) x.fillRect(i * 102 - 2, 0, 5, 256); x.fillRect(0, 60, 1024, 3);
  add('showroomGlass', basic(texture(room)));

  // The parts counter: shelves of boxes, wheels on the wall.
  const shelf = canvas(512, 256), s = shelf; s.fillStyle = '#c9b892'; s.fillRect(0, 0, 512, 256);
  s.fillStyle = '#fff6de'; for (let i = 0; i < 4; i++) s.fillRect(20 + i * 126, 12, 90, 8);
  const tones = ['#a8200f', '#29333d', '#e0a23a', '#e9dfc8', '#53616d', '#7a1c12'];
  for (let row = 0; row < 3; row++) { s.fillStyle = '#3c342b'; s.fillRect(0, 96 + row * 48, 512, 5); for (let i = 0; i < 26; i++) { const n = (i * 7 + row * 11) % 13, w = 11 + n % 5 * 2; s.fillStyle = tones[(i * 5 + row * 3) % 6]; s.fillRect(8 + i * 19.6, 96 + row * 48 - 14 - n * 1.6, w, 14 + n * 1.6); } }
  for (let i = 0; i < 6; i++) { s.strokeStyle = '#23272c'; s.lineWidth = 9; s.beginPath(); s.arc(50 + i * 83, 46, 17, 0, 7); s.stroke(); s.lineWidth = 3; for (let k = 0; k < 5; k++) { s.beginPath(); s.moveTo(50 + i * 83, 46); s.lineTo(50 + i * 83 + 14 * Math.cos(k * 1.257), 46 + 14 * Math.sin(k * 1.257)); s.stroke(); } }
  s.fillStyle = '#1b1e22'; for (let i = 0; i <= 4; i++) s.fillRect(i * 128 - 3, 0, 6, 256);
  add('partsGlass', basic(texture(shelf)));
}

export function shopArt({ box, quad, glow, pool, fill, strip }) {
  function tools({ at, a }) {
    const V = (u, v, h) => { const [x, z] = at(u, v); return [x, h, z]; };
    return {
      at, V,
      block: (u, v, y, w, d, h, color) => box(...at(u, v), y, w, d, h, color, a),
      face: (u0, u1, v, y0, y1, key, color = 0xffffff) => quad(key, V(u0, v, y0), V(u1, v, y0), V(u1, v, y1), V(u0, v, y1), color, 1, 1, 0, 0),
    };
  }
  // What both have: concrete out to the street, painted bays, a roof with a parapet, and light on the ground.
  function lot(b, t, wall) {
    const { block, at } = t, W = b.w / 2;
    fill([at(-W, -b.front), at(W, -b.front), at(W, .2), at(-W, .2)], -.10, 0x5d5c5c, 'street');
    for (let u = -W + 3; u <= W - 2.9; u += (b.w - 6) / Math.round((b.w - 6) / 3.4)) if (Math.abs(u) > 3.2) strip(at(u, -5.6), at(u, -1.1), .11, -.075, 0xd8d2c0);
    block(0, b.d / 2 + .3, 0, b.w - .02, b.d - .6, b.h - .5, wall);
    block(0, b.d / 2, b.h - .5, b.w + .5, b.d + .5, .5, 0x23282e);
    for (const u of [-W / 2, W / 2]) { block(u, b.d * .55, b.h, 2.2, 1.7, 1.1, 0x59616a); block(u, b.d * .55, b.h + 1.1, 1.5, 1.1, .12, 0x2a2f35); }
    for (const u of [-W * .7, 0, W * .7]) pool(...at(u, -4), 13, false, .5);
  }
  {
    const b = dealer, t = tools(b), { block, face, at } = t, W = b.w / 2;
    lot(b, t, 0x39424c);
    face(-W + 1, W - 1, .24, .35, 4.7, 'showroomGlass'); block(0, .18, 0, b.w - 1.6, .4, .36, 0x20262c);
    for (const u of [-W + .5, W - .5]) block(u, .1, 0, 1, .9, b.h - .5, 0xc9c2b2);
    block(0, -.9, 4.75, b.w, 2.6, .34, 0xd9d2c2); block(0, -2.18, 4.75, b.w, .08, .34, 0xffd9a0); // the canopy, its edge lit
    face(-7.6, 7.6, .02, 5.35, 7.1, 'dealerSign');
    for (let u = -W + 3; u < W; u += 4) glow(...at(u, -1.2), 4.6, 0xfff0d0, 3);
    // a pole sign at the street
    block(W - 1.2, -7.6, 0, .34, .34, 6.2, 0x2b3138); block(W - 1.2, -7.6, 6.2, 3.6, .5, 1.5, 0x0d1218); face(W - 2.9, W + .5, -7.87, 6.35, 7.55, 'dealerSign');
    glow(...at(W - 1.2, -7.9), 7, 0x8fd2ff, 6);
  }
  {
    const b = parts, t = tools(b), { block, face, at } = t, W = b.w / 2;
    lot(b, t, 0x6d3a30);
    face(-W + 1, -1.2, .24, .5, 3.6, 'partsGlass'); block(-W / 2 - .1, .16, 0, W - 1.6, .4, .52, 0x2a2f35);
    // two bay doors, one open with the light on
    for (const [u, open] of [[3.2, true], [8.6, false]]) {
      block(u, .22, 0, 4.5, .3, 4.1, open ? 0xffdca0 : 0x8d949b); block(u, .08, 4.1, 4.9, .34, .3, 0x23282e);
      if (!open) for (let y = .5; y < 4; y += .5) block(u, .04, y, 4.4, .06, .05, 0x565d64);
      else { block(u, .0, 3.3, 4.5, .1, .8, 0x8d949b); block(u - .2, -.02, 0, 1.2, .12, 1.5, 0x8e2417); block(u + 1.3, -.02, 0, .5, .12, 2.1, 0x2c3540); pool(...at(u, -2.5), 9, true, .7); }
    }
    block(0, -.1, 4.55, b.w, .5, .16, 0xffc070);
    face(-6.6, 6.6, -.04, 4.85, 6.05, 'partsSign'); glow(...at(-W / 2, -1), 4.4, 0xffd9a0, 4); glow(...at(3.2, -1), 4.4, 0xffb060, 5);
    for (let i = 0; i < 4; i++) block(-W + 1.6, -1.2, i * .26, .72, .72, .24, 0x14161a); // tyres by the door
  }
}
