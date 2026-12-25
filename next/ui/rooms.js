// The rooms behind the career's menus: the showroom at Dusk Motors and the shop floor at Dusk Performance.
// Each returns { group, lights, sky, floor } for ui/showroom.js, which puts the car in the middle and mirrors the room in the floor.
import * as T from 'three';

const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
const lit = (color, roughness = .8, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness });
const glow = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });
const kit = () => {
  const group = new T.Group(), add = (geometry, material, x, y, z) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); group.add(m); return m; };
  return { group, add, box: (w, h, d, x, y, z, material) => add(new T.BoxGeometry(w, h, d), material, x, y, z), panel: (w, h, x, y, z, map, tint = 1) => add(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, color: new T.Color(tint, tint, tint) }), x, y, z) };
};
const lettering = (text, back, front) => paint(1024, 160, (c, w, h) => { c.fillStyle = back; c.fillRect(0, 0, w, h); c.fillStyle = front; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'italic 700 142px Barlow,"Arial Narrow",sans-serif'; c.fillText(text, w / 2, h * .55, w * .95); });

// The street outside at night, seen through the showroom's glass.
const street = () => paint(2048, 512, (c, w, h) => {
  const sky = c.createLinearGradient(0, 0, 0, h); for (const [at, color] of [[0, '#0b1018'], [.55, '#2b2a33'], [.74, '#7a4a2c'], [.75, '#14161a'], [1, '#0b0c0f']]) sky.addColorStop(at, color); c.fillStyle = sky; c.fillRect(0, 0, w, h);
  let s = 41; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 44; i++) { const bw = 34 + rnd() * 62, bh = 70 + rnd() * 270 * Math.exp(-(((i - 20) / 13) ** 2)) + rnd() * 60, x = i * 48 - 20, y = h * .75 - bh; c.fillStyle = `rgb(${18 + rnd() * 14 | 0},${21 + rnd() * 12 | 0},${29 + rnd() * 14 | 0})`; c.fillRect(x, y, bw, bh); for (let k = 0; k < bw * bh / 210; k++) { c.fillStyle = rnd() > .3 ? '#ffcf86' : '#cfe0ee'; c.globalAlpha = .25 + rnd() * .6; c.fillRect(x + 3 + rnd() * (bw - 8), y + 4 + rnd() * (bh - 9), 3, 3); } c.globalAlpha = 1; }
  for (let i = 0; i < 9; i++) { const x = 120 + i * 230, g = c.createRadialGradient(x, h * .56, 0, x, h * .56, 46); g.addColorStop(0, '#ffc98a'); g.addColorStop(1, '#ffb05a00'); c.fillStyle = g; c.fillRect(x - 46, h * .56 - 46, 92, 92); c.fillStyle = '#ffa24a33'; c.fillRect(x - 9, h * .77, 18, h * .2); }
});

export function dealerRoom() {
  const { group, box, panel, add } = kit(), white = lit(0xcfc9bd, .7), steel = lit(0x2a3036, .4, .7), dark = lit(0x15181c, .6), top = 4.9;
  box(19, top, .3, 0, top / 2, -5.6, white); box(.3, top, 14, -9, top / 2, 1, lit(0x23292f, .8)); box(19, .3, 14, 0, top + .15, 1, dark);
  // the name on a dark band across the back wall, a warm slot of light over and under it
  box(12.4, 1.75, .12, 1.8, 3.05, -5.42, dark); panel(9.6, 1.5, 1.8, 3.05, -5.34, lettering('DUSK MOTORS', '#15181c', '#f6ecd8'), 1.35);
  for (const y of [2.1, 4.0]) box(12.4, .05, .1, 1.8, y, -5.36, glow(6, 4.1, 2.2));
  // glass to the street on the right
  const view = panel(16, 4, 9.6, 2.1, .6, street(), 1.15); view.rotation.y = -Math.PI / 2;
  for (const z of [-5.2, -2.4, .4, 3.2, 6]) box(.16, top, .12, 9.2, top / 2, z, steel); for (const y of [.25, 3.6]) box(.16, .12, 14, 9.2, y, 1, steel);
  // a round stage with a lit edge under the car
  add(new T.CylinderGeometry(3.35, 3.4, .06, 72), lit(0x30363d, .35, .3), 0, -.034, 0); const ring = add(new T.TorusGeometry(3.42, .02, 8, 96), glow(5, 3.1, 1.4), 0, .012, 0); ring.rotation.x = Math.PI / 2;
  // a desk, and a tall panel each side
  box(2.6, 1.02, .8, -5.7, .51, -3.9, lit(0x5a3b26, .6)); box(2.7, .06, .9, -5.7, 1.05, -3.9, white); box(.5, .32, .04, -5.4, 1.27, -3.9, glow(.9, 1.3, 1.7));
  for (const x of [-7.6, 8.2]) box(.5, top, .3, x, top / 2, -5.3, steel);
  for (const x of [-4.4, -1.5, 1.5, 4.4]) { box(.14, .05, 8, x, top - .3, .8, glow(10, 9.7, 9.2)); box(.3, .07, 8.1, x, top - .25, .8, dark); }
  return { group, sky: 0x0b0d10, exposure: 1.18, floor: 'rgba(52,54,58,.80)', lights: [[-3, 4.2, 2, 0xfff1dc, 30, 13], [3.4, 4.2, 2, 0xfff1dc, 30, 13], [1.8, 3, -4.2, 0xffd2a0, 9, 7], [7.6, 2.4, 0, 0xffa35a, 12, 9]] };
}

export function partsRoom() {
  const { group, box, panel, add } = kit(), wall = lit(0x5e2a22, .9), steel = lit(0x2a2f35, .5, .6), dark = lit(0x131518, .7), chrome = lit(0xb9bec4, .25, 1), rubber = lit(0x101114, .9), top = 4.7;
  box(18, top, .3, 0, top / 2, -5.3, wall); box(.3, top, 12, -8.6, top / 2, .8, wall); box(18, .3, 12, 0, top + .15, .8, dark); box(.3, top, 12, 9, top / 2, .8, lit(0x3a3f45, .8));
  panel(6.6, 1.03, 2.2, 3.95, -5.1, lettering('DUSK PERFORMANCE', '#a8200f', '#fff3df'), 1.3); box(6.8, 1.2, .08, 2.2, 3.95, -5.13, dark);
  // shelves full of boxes
  let s = 19; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, tones = [0xa8200f, 0x2d6b74, 0xd98a1c, 0xe4dac2, 0x3c4650, 0x7a1c12].map(c => lit(c, .75));
  for (let row = 0; row < 3; row++) { box(7.4, .06, .62, 2.4, .72 + row * .88, -4.8, steel); for (let x = -1.1; x < 5.9;) { const w = .26 + rnd() * .5, h = .24 + rnd() * .42; box(w, h, .44, x + w / 2, .75 + row * .88 + h / 2, -4.8, tones[rnd() * 6 | 0]); x += w + .03 + (rnd() > .85 ? .35 : 0); } }
  for (const x of [-1.3, 2.4, 6.1]) box(.07, 3.1, .62, x, 1.55, -4.8, steel);
  // wheels on the left wall, a stack of tyres, an engine on a stand
  for (let i = 0; i < 6; i++) { const g = new T.Group(); g.position.set(-8.35, 3.45 - (i / 3 | 0) * 1.05, -3.4 + i % 3 * 1.15); g.rotation.y = Math.PI / 2; const tyre = new T.Mesh(new T.TorusGeometry(.36, .1, 10, 30), rubber); g.add(tyre); for (let k = 0; k < 5 + i % 3; k++) { const spoke = new T.Mesh(new T.BoxGeometry(.07, .3, .05), i % 2 ? chrome : lit(0x8a5a2b, .35, .9)); spoke.position.set(.15 * Math.sin(k * 6.283 / (5 + i % 3)), .15 * Math.cos(k * 6.283 / (5 + i % 3)), 0); spoke.rotation.z = -k * 6.283 / (5 + i % 3); g.add(spoke); } group.add(g); }
  for (let i = 0; i < 5; i++) { const t = add(new T.TorusGeometry(.27, .11, 10, 28), rubber, -6.6, .12 + i * .225, -4.4); t.rotation.x = Math.PI / 2; }
  box(.7, .08, .9, -4.2, .5, -4.5, steel); for (const x of [-4.45, -3.95]) box(.07, .5, .8, x, .25, -4.5, steel); box(.56, .5, .72, -4.2, .82, -4.5, lit(0x73787e, .4, .8)); for (const x of [-.18, .18]) box(.18, .2, .74, -4.2 + x, 1.16, -4.5, lit(0xa8200f, .4)); for (let i = 0; i < 4; i++) add(new T.CylinderGeometry(.045, .045, .3, 10), chrome, -4.2 + .33, .86, -4.76 + i * .17).rotation.z = Math.PI / 2;
  // a red tool chest and the lamps
  box(1.5, 1.1, .6, -2.4, .6, -4.75, lit(0x8e2417, .35, .3)); for (let i = 0; i < 5; i++) box(1.36, .02, .02, -2.4, .25 + i * .2, -4.44, chrome);
  for (const x of [-3.6, 0, 3.6]) { box(.16, .05, 6, x, top - .42, .6, glow(11, 10, 8.4)); box(.34, .07, 6.1, x, top - .37, .6, dark); }
  return { group, sky: 0x0b0d10, exposure: 1.25, floor: 'rgba(40,40,42,.88)', lights: [[-3, 3.9, 1, 0xffe6c4, 27, 12], [3, 3.9, 1, 0xffe6c4, 27, 12], [2.2, 3.2, -3.6, 0xff8a6a, 10, 7], [7, 2.6, 0, 0xffb070, 10, 9]] };
}
