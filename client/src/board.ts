// The tag board. The page's real buttons decide where things hang; this paints them as metal on a steel board and lights it.
// Drawn only when something changed, so an open menu costs a weak laptop nothing while nobody touches it.
import { WEAPONS } from "../../shared/items.ts";
import { picked } from "./shop.ts";
import { readShop } from "../../shared/shop.ts";
import { stash } from "./stash.ts";
import * as THREE from "three";
import type { Match, Player } from "../../shared/state.ts";
import { DUELS, MAPS } from "../../shared/maps/index.ts";
import { computerHunts, nextLevel } from "../../shared/match.ts";
import { LEVELS, NET, PERKS } from "../../shared/tuning.ts";
import { TICK, VALUABLES } from "../../shared/tuning.ts";
import { fit, measure, write } from "./letters.ts";
import { openSettings } from "./settings.ts";
import { openKit, sendKit } from "./kit.ts";

type Rect = { x: number; y: number; w: number; h: number };
type Tag = { el: HTMLElement; key: string; group: THREE.Group; shade: THREE.Mesh[]; pin: { x: number; y: number }; rest: number; turn: number; spin: number; r: Rect };

const INK = "#120d06", WHITE = "#e8e6d6";
const METAL: Record<string, string> = { brass: "#bd9854", zinc: "#949c9a", red: "#7d2618" };

const vertex = `varying vec2 vUv, p; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); p = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }`;
const fragment = `
uniform sampler2D map, relief, grit; uniform vec2 texel; uniform vec3 lamp, hand, beam; uniform float reach, line, seed; varying vec2 vUv, p;
float at(vec2 o) { return texture2D(relief, vUv + o * texel).r; }
void main() {
  vec4 c = texture2D(map, vUv); if (c.a < .02) discard;
  vec4 m = texture2D(relief, vUv); vec2 q = p + seed;
  vec3 a = texture2D(grit, q / 620.).rgb, b = texture2D(grit, q / 173. + .37).rgb; float drip = texture2D(grit, vec2(q.x / 150., q.y / 1900.)).g;
  vec3 n = vec3(at(vec2(-1, 0)) - at(vec2(1, 0)), at(vec2(0, -1)) - at(vec2(0, 1)), .34);
  vec3 col = pow(c.rgb, vec3(2.2)), shine; float gloss;
  // Paint: thick, streaked, and flaked down to rusty steel where it gets knocked
  float edge = a.r * .55 + b.g * .33 + b.b * .12 + m.b * .34, flake = smoothstep(.76, .785, edge) * (1. - m.g) * step(.05, m.b), halo = smoothstep(.69, .77, edge) * (1. - flake) * (1. - m.g) * step(.05, m.b);
  n.xy += vec2(dFdx(flake), -dFdy(flake)) * .25;
  vec3 paint = col * (.72 + .5 * a.g) * (1. - .16 * smoothstep(.5, .8, drip) * step(.05, m.b));
  paint = mix(paint, vec3(.16, .06, .02), halo * .5);
  vec3 rust = mix(vec3(.035, .018, .011), vec3(.17, .065, .024), b.g);
  // Bare metal: handled bright on the high spots, brown in the low ones, with fine scratches
  float wear = .62 + .5 * a.g + .16 * (texture2D(grit, vec2(q.x / 900. + q.y / 60., q.y / 700. - q.x / 60.)).b - .5);
  vec3 bare = col * mix(vec3(.5, .37, .25), vec3(1.1), smoothstep(.55, 1.08, wear + (m.r - .39) * 1.3));
  col = mix(mix(paint, rust, flake), bare, m.g); shine = mix(vec3(.01), col * .8, m.g); gloss = mix(12., 26., m.g);
  n = normalize(n); vec3 at3 = vec3(p, 0.), v = vec3(0., 0., 1.);
  vec3 l = lamp - at3; float d = length(l); l /= d; float dusk = smoothstep(line - 10., line + reach * .62, p.y), fall = (1. - .85 * dusk) / (1. + pow(d / reach, 2.6)); // the lamp's shade cuts it off at the paint line
  vec3 lit = vec3(1., .84, .62) * 1.4 * fall * (col * max(dot(n, l), 0.) + shine * pow(max(dot(n, normalize(l + v)), 0.), gloss) * 1.1);
  lit += col * mix(vec3(.25, .27, .27) * (1. - .7 * dusk), vec3(.39, .38, .36) + .22 * dusk, m.g); // enough to read every tag with the beam elsewhere
  lit += col * .4 * dusk * (1. - step(.05, m.b)) * (1. - m.g); // the printed card is white enough to read down there too
  float r = length((p - beam.xy) * vec2(1., 1.08)) / beam.z, spot = (smoothstep(1., .55, r) * .75 + smoothstep(.62, .0, r) * .55 + smoothstep(.1, .0, abs(r - .74)) * .1);
  l = normalize(hand - at3);
  lit += vec3(.93, .97, 1.) * spot * (col * max(dot(n, l), 0.) * 1.15 + shine * pow(max(dot(n, normalize(l + v)), 0.), gloss) * 1.1);
  lit = lit * (2.51 * lit + .03) / (lit * (2.43 * lit + .59) + .14);
  gl_FragColor = vec4(pow(lit, vec3(1. / 2.2)), 1.) * c.a;
}`;

/** Tileable stains, grime and specks in the three colour channels. */
function grit() {
  const N = 256, c = document.createElement("canvas"); c.width = c.height = N;
  const g = c.getContext("2d")!, img = g.createImageData(N, N); let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const layer = (n: number) => { const a = Array.from({ length: n * n }, rnd); return (x: number, y: number) => {
    const u = (x / N) * n, v = (y / N) * n, i = Math.floor(u), j = Math.floor(v), s = (t: number) => t * t * (3 - 2 * t), at = (p: number, q: number) => a[(q % n) * n + (p % n)];
    return (at(i, j) * (1 - s(u - i)) + at(i + 1, j) * s(u - i)) * (1 - s(v - j)) + (at(i, j + 1) * (1 - s(u - i)) + at(i + 1, j + 1) * s(u - i)) * s(v - j); }; };
  const L = [5, 11, 23, 47, 96, 7, 17, 41].map(layer);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4, f = L.map((l) => l(x, y));
    img.data[k] = 255 * (f[0] * 0.42 + f[1] * 0.27 + f[2] * 0.16 + f[3] * 0.1 + f[4] * 0.05);
    img.data[k + 1] = 255 * (f[5] * 0.45 + f[6] * 0.33 + f[7] * 0.22); img.data[k + 2] = 255 * (f[4] * 0.4 + rnd() * 0.6); img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

type Pen = CanvasRenderingContext2D;
/** Two drawings of the same thing: its colours, and its relief (red = height, green = bare metal, blue = how easily it wears). */
function sheet(w: number, h: number, k: number, draw: (ink: Pen, cut: Pen) => void) {
  const pens = [0, 1].map(() => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext("2d")!; g.scale(k, k); g.lineCap = g.lineJoin = "round"; return g; });
  draw(pens[0], pens[1]);
  return pens.map((g) => { const t = new THREE.CanvasTexture(g.canvas); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; });
}

/** Real pit checks came round, oval, square, six and eight sided, so you could tell them apart by feel. */
function outline(shape: string, x: number, y: number, w: number, h: number) {
  const p = new Path2D(), cut = (c: number) => { p.moveTo(x + c, y); p.lineTo(x + w - c, y); p.lineTo(x + w, y + c); p.lineTo(x + w, y + h - c); p.lineTo(x + w - c, y + h); p.lineTo(x + c, y + h); p.lineTo(x, y + h - c); p.lineTo(x, y + c); p.closePath(); };
  if (shape === "round") p.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7);
  else if (shape === "eight") cut(Math.min(w, h) * 0.27);
  else if (shape === "six") { const c = Math.min(w * 0.2, h / 2); p.moveTo(x + c, y); p.lineTo(x + w - c, y); p.lineTo(x + w, y + h / 2); p.lineTo(x + w - c, y + h); p.lineTo(x + c, y + h); p.lineTo(x, y + h / 2); p.closePath(); }
  else if (shape === "arch") { const c = Math.min(w / 2, h * 0.5); p.moveTo(x, y + h - 5); p.lineTo(x, y + c); p.ellipse(x + w / 2, y + c, w / 2, c, 0, Math.PI, 0); p.lineTo(x + w, y + h - 5); p.lineTo(x + w - 5, y + h); p.lineTo(x + 5, y + h); p.closePath(); }
  else cut(7);
  return p;
}

const grey = (v: number, metal: number, wear = 0) => `rgb(${v},${metal * 255},${wear * 255})`;
/** Letters struck into metal: a raised lip, then the groove, filled with years of dirt. */
function strike(ink: Pen, cut: Pen, s: string, x: number, y: number, size: number, colour = INK) {
  const w = Math.max(1.8, size * 0.13);
  for (const [extra, v] of [[1.6, 116], [0, 62]] as const) { cut.strokeStyle = grey(v, colour === INK ? 1 : 0.25); write(cut, s, x, y, size, w + extra, 1); }
  ink.strokeStyle = colour; write(ink, s, x, y, size, w, 1);
}
function slab(ink: Pen, cut: Pen, p: Path2D, metal: string) {
  const m = metal === "red" ? 0.15 : 1;
  cut.fillStyle = grey(100, m, 0.1); cut.fill(p);
  cut.save(); cut.clip(p); for (const [w, v] of [[9, 122], [7, 112], [5, 88], [2.5, 50]] as const) { cut.strokeStyle = grey(v, m, 0.35); cut.lineWidth = w; cut.stroke(p); } cut.restore();
  ink.fillStyle = METAL[metal]; ink.fill(p);
}
const dot = (g: Pen, x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
function screw(ink: Pen, cut: Pen, x: number, y: number, r: number, turn: number) {
  dot(ink, x, y, r, "#8d8f88"); for (let i = 0; i < 4; i++) dot(cut, x, y, r * (1 - i * 0.2), grey(150 + i * 22, 0.8, 0.5));
  for (const [g, c] of [[ink, "#1a1510"], [cut, grey(90, 0.4)]] as const) { g.strokeStyle = c; g.lineWidth = r * 0.36; g.beginPath(); g.moveTo(x - Math.cos(turn) * r * 0.8, y - Math.sin(turn) * r * 0.8); g.lineTo(x + Math.cos(turn) * r * 0.8, y + Math.sin(turn) * r * 0.8); g.stroke(); }
}

const HOLE = 13; // from the top edge of a tag down to the hole it hangs by
export function board(canvas: HTMLCanvasElement, menu: HTMLElement) {
  const gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); gl.setClearColor(0, 0);
  const wrap = canvas.parentElement!, scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, 1, 0, 1, -100, 100), quad = new THREE.PlaneGeometry(1, 1);
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), dirt = { value: grit() };
  const shared = { grit: dirt, lamp: { value: new THREE.Vector3() }, hand: { value: new THREE.Vector3() }, beam: { value: new THREE.Vector3(0, 0, 150) }, reach: { value: 500 }, line: { value: 0 } };
  const goal = { x: 0, y: 0 }, slab0 = new THREE.Group(), tags: Tag[] = [], kept = new Map<string, THREE.Texture[]>();
  let W = 0, H = 0, K = 1, stale = true, moving = false, under: HTMLElement | null = null;
  scene.add(slab0);

  const metalMesh = ([map, relief]: THREE.Texture[], w: number, h: number, seed: number) => {
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, side: THREE.DoubleSide, transparent: true, premultipliedAlpha: true, depthTest: false,
      uniforms: { ...shared, map: { value: map }, relief: { value: relief }, texel: { value: new THREE.Vector2(1 / (w * K), 1 / (h * K)) }, seed: { value: seed } } }));
    m.scale.set(w, h, 1); return m;
  };
  const shadowMesh = (t: THREE.Texture, w: number, h: number) => { const m = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, side: THREE.DoubleSide, color: 0 })); m.scale.set(w, h, 1); return m; };
  const keep = (key: string, make: () => THREE.Texture[]) => { let t = kept.get(key); if (!t) kept.set(key, (t = make())); used.add(key); return t; };
  const used = new Set<string>();
  const rect = (el: Element): Rect => { const o = wrap.getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; };
  const shown = (s: string) => [...wrap.querySelectorAll<HTMLElement>(s)].filter((e) => e.offsetParent);

  const blur = (w: number, h: number, soft: number, draw: (g: Pen) => void) => sheet(w + soft * 4, h + soft * 4, 0.5, (g) => {
    g.shadowColor = "#000"; g.shadowBlur = soft; g.shadowOffsetX = 5000; g.translate(soft * 2 - 10000, soft * 2); g.fillStyle = g.strokeStyle = "#000"; draw(g); })[0];

  function tag(el: HTMLElement, i: number, old?: Tag) {
    const r = rect(el), shape = el.dataset.shape ?? "oblong", metal = el.dataset.metal ?? "brass", text = el.dataset.stamp ?? el.textContent!.trim();
    const w = Math.round(r.w), h = Math.round(r.h), small = h < 100, plate = el.dataset.wells !== undefined, key = [shape, metal, text, w, h, K].join("|"), P = 4;
    const maps = keep(key, () => sheet(w + P * 2, h + P * 2, K, (ink, cut) => {
      ink.translate(P, P); cut.translate(P, P); const face = outline(shape, 1, 1, w - 2, h - 2); slab(ink, cut, face, metal);
      if (plate) {
        // Four squares to strike the room's letters into
        const c = Math.min((w - 34) / 4, h - 30), x0 = (w - c * 4) / 2, y0 = (h - c) / 2;
        for (let n = 0; n < 4; n++) { const x = x0 + n * c, s = Math.min(c * 0.56, 58); for (const [d, v] of [[2, 84], [3.5, 74]] as const) { cut.fillStyle = grey(v, 1); cut.fillRect(x + d, y0 + d, c - d * 2, c - d * 2); } ink.fillStyle = "#0000001c"; ink.fillRect(x + 3, y0 + 3, c - 6, c - 6);
          if (text[n]) strike(ink, cut, text[n], x + c / 2 - measure(text[n], s) / 2, y0 + (c - s) / 2, s); }
        for (const [x, y] of [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]]) screw(ink, cut, x, y, 4.5, x + y);
        return;
      }
      // The hole, then the words in what's left under it
      ink.globalCompositeOperation = "destination-out"; dot(ink, w / 2, HOLE, 5, "#000"); ink.globalCompositeOperation = "source-over";
      for (const [d, v] of [[9, 118], [7.5, 128], [6, 60]] as const) dot(cut, w / 2, HOLE, d, grey(v, metal === "red" ? 0.4 : 1));
      const [head, sub] = text.split("|"), side = shape === "round" ? 0.72 : shape === "eight" ? 0.84 : shape === "six" ? 0.74 : 0.86, top = HOLE + 9, room = h - top - (shape === "round" ? h * 0.13 : 9);
      const f = fit(head, w * side, sub ? room * 0.5 : room, small ? 17 : 21), g = sub ? fit(sub, w * (shape === "round" ? 0.74 : 0.88), room * 0.44, 13) : null, tall = (f.lines.length - 1) * f.step + f.size, all = tall + (g ? 7 + (g.lines.length - 1) * g.step + g.size : 0);
      let y = top + Math.max(0, (room - all) / 2); const ink2 = metal === "red" ? "#f6eedd" : INK;
      for (const l of f.lines) { strike(ink, cut, l, w / 2 - measure(l, f.size) / 2, y, f.size, ink2); y += f.step; }
      if (g) { y += 7 + f.size - f.step; for (const l of g.lines) { strike(ink, cut, l, w / 2 - measure(l, g.size) / 2, y, g.size, ink2); y += g.step; } }
    }));
    const group = new THREE.Group(), pin = { x: r.x + r.w / 2, y: r.y + (plate ? r.h / 2 : HOLE) }, soft = 9, seed = (el.id || text).length * 137 + i * 61, shade: THREE.Mesh[] = [];
    const sh = keep(`s${shape}${w}x${h}`, () => [blur(w, h, soft, (g) => g.fill(outline(shape, 0, 0, w, h)))])[0], dy = plate ? 0 : h / 2 - HOLE;
    for (let n = 0; n < 2; n++) { const m = shadowMesh(sh, w + soft * 4, h + soft * 4); m.userData.dy = dy; shade.push(m); group.add(m); }
    const m = metalMesh(maps, w + P * 2, h + P * 2, seed); m.position.y = dy; m.renderOrder = 2; group.add(m); group.position.set(pin.x, pin.y, 0); scene.add(group);
    if (!plate) hook(pin.x, pin.y);
    const rest = plate ? 0 : Math.sin(seed) * 0.022 + (metal === "red" ? 0.13 : 0);
    tags.push({ el, key, group, shade, pin, rest, r, turn: old?.turn ?? rest, spin: old?.spin ?? 0 });
  }
  const extras = new THREE.Group(); scene.add(extras);
  function hook(x: number, y: number) {
    const w = 30, h = 44, bend = (g: Pen, l: number) => { g.lineWidth = l; g.beginPath(); g.moveTo(15, 9); g.lineTo(15, 24); g.bezierCurveTo(15, 35, 26, 35, 26, 25); g.stroke(); };
    const t = keep(`hook${K}`, () => sheet(w, h, K, (ink, cut) => { screw(ink, cut, 15, 9, 7.5, 0.7); ink.strokeStyle = "#a9aca4"; bend(ink, 5); for (const [l, v] of [[5, 120], [3.4, 165], [1.8, 200]] as const) { cut.strokeStyle = grey(v, 1); bend(cut, l); } }));
    const s = keep("hookshade", () => [blur(w, h, 4, (g) => { bend(g, 5); dot(g, 15, 9, 7, "#000"); })])[0];
    const a = shadowMesh(s, w + 16, h + 16); a.position.set(x + 3, y - 18 + 5, 0); a.renderOrder = -1; const m = metalMesh(t, w, h, x); m.position.set(x, y - 6, 0); m.renderOrder = 3; extras.add(a, m);
  }

  const wipe = (g: THREE.Group) => { for (const m of g.children as THREE.Mesh[]) (m.material as THREE.Material).dispose(); g.clear(); };
  /** The steel sheet itself: pale paint for up top, dark below, and everything lettered on by brush. */
  function back() {
    const down = rect(document.getElementById("down")!), t = rect(document.getElementById("title")!), signs = shown(".sign"), card = rect(document.getElementById("card")!), pegs = shown("#menu nav button, .hang li").map(rect), full = W >= innerWidth - 2;
    const line = down.y, spots = [t, card, ...signs.map(rect), ...pegs].map((r) => Object.values(r).map(Math.round)).join();
    const maps = keep(["back", W, H, K, line, spots, signs.map((s) => s.textContent)].join("|"), () => sheet(W, H, K, (ink, cut) => {
      const all = new Path2D(); all.rect(0, 0, W, H);
      ink.fillStyle = "#b9bfa6"; ink.fill(all); cut.fillStyle = grey(100, 0, 0.12); cut.fill(all);
      // The join, cut in by hand
      const cutIn = new Path2D(); cutIn.moveTo(0, H); cutIn.lineTo(0, line); for (let x = 0; x <= W + 20; x += 20) cutIn.lineTo(x, line + Math.sin(x * 0.011) * 1.6 + Math.sin(x * 0.053) * 0.9); cutIn.lineTo(W, H);
      ink.fillStyle = "#1f4a41"; ink.fill(cutIn); cut.fillStyle = grey(106, 0, 0.16); cut.fill(cutIn);
      const size = t.h, x = t.x, weight = size * 0.17;
      ink.lineCap = cut.lineCap = "butt"; ink.lineJoin = cut.lineJoin = "miter"; ink.miterLimit = cut.miterLimit = 2; ink.strokeStyle = WHITE; write(ink, "Below", x + weight / 2, t.y, size, weight); cut.strokeStyle = grey(112, 0, 0.2); write(cut, "Below", x + weight / 2, t.y, size, weight); ink.lineCap = cut.lineCap = ink.lineJoin = cut.lineJoin = "round";
      ink.strokeStyle = "#0b211c"; for (const s of signs) { const u = rect(s), z = u.h * 0.7; write(ink, s.textContent!, u.x + 1, u.y + (u.h - z) / 2, z, z * 0.15); }
      // Years of tags swinging have worn a crescent under every hook, and each screw has wept a little rust
      for (const o of pegs) { const x = o.x + o.w / 2, y = o.y + HOLE, d = o.h - HOLE;
        for (let i = 0; i < 9; i++) { const n = Math.sin(x * 3.1 + i * 7.7), at = Math.PI / 2 + n * 0.1; cut.strokeStyle = grey(103, 0, 0.56); cut.lineWidth = 2.5; cut.beginPath(); cut.arc(x, y, d + 7 - i * 1.7, at - 0.42 + i * 0.03, at + 0.42 - i * 0.03); cut.stroke(); }
        const run = ink.createLinearGradient(0, y, 0, y + d * 0.8); run.addColorStop(0, "#4a210db0"); run.addColorStop(1, "#4a210d00"); ink.fillStyle = run; ink.fillRect(x - 3.5, y, 5, d * 0.8); }
      // Printed card, held by two pins
      ink.fillStyle = "#d8d3bf"; ink.fillRect(card.x, card.y, card.w, card.h); cut.fillStyle = grey(116, 0); cut.fillRect(card.x, card.y, card.w, card.h);
      for (const x of [card.x + 12, card.x + card.w - 12]) screw(ink, cut, x, card.y + 11, 4, x);
      if (!full) { for (const [w, v] of [[16, 125], [12, 140], [8, 128], [4, 90]] as const) { cut.strokeStyle = grey(v, 0, 0.42); cut.lineWidth = w; cut.strokeRect(0, 0, W, H); }
        for (const x of [22, W - 22]) for (const y of [22, H - 22]) screw(ink, cut, x, y, 8, x * y); }
    }));
    const m = metalMesh(maps, W, H, 0); m.position.set(W / 2, H / 2, 0); m.renderOrder = -2; slab0.add(m);
  }

  /** Measures the page and hangs everything again. Call when a label, a player or the window changes. */
  function refresh() {
    if (getComputedStyle(menu).display === "none" || !wrap.offsetWidth) return; // the settings card covers the board
    W = wrap.clientWidth; H = wrap.clientHeight; const k = Math.min(devicePixelRatio, 2); used.clear();
    if (gl.getPixelRatio() !== k || canvas.width !== Math.floor(W * k) || canvas.height !== Math.floor(H * k)) { K = k; gl.setPixelRatio(k); gl.setSize(W, H, false); }
    cam.right = W; cam.bottom = H; cam.updateProjectionMatrix();
    const old = new Map(tags.map((t) => [t.el, t])); for (const t of tags) { wipe(t.group); scene.remove(t.group); } tags.length = 0; wipe(extras); wipe(slab0);
    back(); shown("button, [data-wells], .hang li").forEach((el, i) => { if (el.classList.contains("free")) { const r = rect(el); hook(r.x + r.w / 2, r.y + HOLE); } else tag(el, i, old.get(el)); });
    for (const [key, t] of kept) if (!used.has(key)) { for (const x of t) x.dispose(); kept.delete(key); }
    const line = rect(document.getElementById("down")!).y;
    shared.lamp.value.set(W * 0.52, Math.min(line * 0.25, 90), Math.max(170, Math.min(W, H) * 0.3)); shared.hand.value.set(W * 0.62, H * 1.05, 520); shared.line.value = line; shared.reach.value = Math.max(300, Math.min(480, Math.hypot(W, H) * 0.42)); shared.beam.value.z = Math.max(105, Math.min(170, W * 0.16));
    stale = true;
  }

  /** Points the flashlight. Whatever it lands on swings a little on its hook. */
  function aim(x: number, y: number) { goal.x = x; goal.y = y; moving = true; }
  function aimAt(el: Element | null) { if (!el) return; const r = rect(el), first = !shared.beam.value.x; aim(r.x + r.w / 2, r.y + r.h / 2); if (first) shared.beam.value.set(goal.x, goal.y, shared.beam.value.z); }
  const spot = () => { if (!wrap.offsetWidth) return null; const b = goal; let best: Tag | null = null, far = 90; for (const t of tags) { if (t.el.tagName !== "BUTTON") continue; const d = Math.hypot(Math.max(t.r.x - b.x, 0, b.x - t.r.x - t.r.w), Math.max(t.r.y - b.y, 0, b.y - t.r.y - t.r.h)); if (d < far) { far = d; best = t; } } return best?.el ?? null; };
  const push = (el: HTMLElement | null) => { if (el === under) return; under = el; const t = tags.find((t) => t.el === el); if (t && !calm.matches) t.spin += (shared.beam.value.x < t.pin.x ? -1 : 1) * 0.9; };

  function frame(dt: number) {
    const b = shared.beam.value;
    if (moving) {
      const e = calm.matches ? 1 : Math.min(1, dt * 16); b.x += (goal.x - b.x) * e; b.y += (goal.y - b.y) * e; stale = true;
      if (Math.hypot(goal.x - b.x, goal.y - b.y) < 0.3) moving = false;
      push(tags.find((t) => goal.x > t.r.x && goal.x < t.r.x + t.r.w && goal.y > t.r.y && goal.y < t.r.y + t.r.h)?.el ?? null);
    }
    for (const t of tags) if (Math.abs(t.spin) > 0.002 || Math.abs(t.turn - t.rest) > 0.0005) { t.spin += ((t.rest - t.turn) * 95 - t.spin * 3.4) * Math.min(dt, 0.03); t.turn += t.spin * Math.min(dt, 0.03); stale = true; }
    if (!stale) return; stale = false;
    for (const t of tags) {
      t.group.rotation.z = t.turn;
      const cx = t.pin.x, cy = t.r.y + t.r.h / 2, near = Math.max(0, 1 - Math.hypot(b.x - cx, b.y - cy) / (b.z * 1.5));
      [[shared.lamp.value, 0.62, 11], [shared.hand.value, near * 0.6, 13]].forEach((s, i) => { const [l, a, lift] = s as [THREE.Vector3, number, number], m = t.shade[i]; m.position.set(((cx - l.x) / l.z) * lift, m.userData.dy + ((cy - l.y) / l.z) * lift + 2, 0); (m.material as THREE.MeshBasicMaterial).opacity = a; });
    }
    gl.render(scene, cam);
  }
  repaint = refresh;
  return { refresh, aim, aimAt, spot, frame, get at() { return goal; }, rect };
}

// ---- What the board says about a round. Safe to call every frame: nothing is touched until something it shows has changed.

let repaint = () => {}, said = "";
const $ = (id: string) => document.getElementById(id)!;
const put = (id: string, text: string) => { const e = $(id); e.hidden = !text; if (e.textContent !== text) e.textContent = text; };
type Hung = { name: string; sub?: string; metal?: "brass" | "zinc" | "red" } | null; // null is an empty hook
function hang(ul: string, list: Hung[]) {
  $(ul).hidden = !list.length;
  $(ul).replaceChildren(...list.map((t) => {
    const li = document.createElement("li"); if (!t) { li.className = "free"; li.ariaHidden = "true"; return li; }
    li.textContent = t.sub ? `${t.name}, ${t.sub.toLowerCase()}` : t.name; li.dataset.stamp = t.sub ? `${t.name}|${t.sub}` : t.name; li.dataset.shape = "round"; li.dataset.metal = t.metal ?? "brass"; return li;
  }));
}
const changed = (key: string) => { const e = $("crew").firstElementChild as HTMLElement | null; if (said === key && e?.dataset.key === key) return false; said = key; return true; };
const settle = (phase: string, key: string) => { $("menu").dataset.phase = phase; ($("crew").firstElementChild as HTMLElement).dataset.key = key; repaint(); };
const eight = (list: Hung[]) => [...list, ...Array<null>(Math.max(0, 8 - list.length)).fill(null)];
const money = (n: number) => `$${n.toLocaleString("en-US")}`;
/** Everyone in the match with you first and called "You". */
const everyone = (m: Match, id: string) => [...m.players.entries()].map(([k, p]) => ({ p: p as Player, me: k === id, name: k === id ? "You" : p.name })).sort((a, b) => Number(b.me) - Number(a.me));
/** Who the lobby is still waiting for, as a sentence. The HUD shows the same one. */
export function waiting(m: Match, id: string) {
  if (m.countdown) return `Starting in ${m.countdown}`;
  return m.host === id ? "Start the round when everyone is in" : `Waiting for ${m.players.get(m.host)?.name ?? "the host"} to start`;
}

// ---- Which map. Before a round it is this browser's choice; in a lobby it is the room's.
const KEYD = "below.duel"; let duelMap = (() => { try { const d = localStorage.getItem(KEYD); return DUELS.some((x) => x.id === d) ? d! : DUELS[0].id; } catch { return DUELS[0].id; } })();
let chosen = MAPS[0].id, inRoom = "", sendMap = (_id: string) => {};
/** The map to use when starting alone. */
export const chosenMap = () => (mode === "duel" ? duelMap : chosen);
/** Called with the new map id each time the map tag is pressed. */
export const onMapPick = (fn: (id: string) => void) => { sendMap = fn; };
const labelMap = (id: string) => { $("mapbtn").textContent = `Map: ${[...MAPS, ...DUELS].find((x) => x.id === id)?.name ?? id}`; };
$("mapbtn").onclick = () => {
  const duel = (inRoom ? roomNow!.m.mode : mode) === "duel", l = duel ? DUELS : MAPS, next = l[(l.findIndex((x) => x.id === (inRoom || chosenMap())) + 1) % l.length].id;
  if (duel) { duelMap = next; try { localStorage.setItem(KEYD, next); } catch {} } else if (!inRoom) chosen = next; if (!inRoom) { labelMap(next); repaint(); }
  sendMap(next);
};
// ---- Heist or Hunted. Kept in this browser, and the room's once you are in one.
const KEYG = "below.giant"; let giant = (() => { try { return localStorage.getItem(KEYG) !== "off"; } catch { return true; } })(), sendGiant = (_on: boolean) => {};
const KEYM = "below.mode"; let mode = (() => { try { const m = localStorage.getItem(KEYM); return m === "hunted" || m === "zombies" || m === "duel" ? m : "heist"; } catch { return "heist"; } })(), sendMode = (_m: string) => {}, openIt = () => {};
export const chosenMode = () => mode;
export const onModePick = (fn: (m: string) => void) => { sendMode = fn; };
export const onShop = (fn: () => void) => { openIt = fn; };
/** Something else was picked in the shop. */
export const labelShop = () => { labelMode(inRoom ? roomNow!.m.mode : mode); repaint(); };
const cash = (n: number) => `$${n.toLocaleString("en-US")}`;
const WHAT: Record<string, string> = { hunted: "Power up four computers, defend them, then escape", zombies: "Hold the hospital. Kills earn money, money buys guns, doors and perks", duel: "First to ten kills. Alone, you play the computer" };
/** What Hunted adds to the signs. The ones that mean nothing there are hidden by style.css. */
function labelMode(m: string) {
  $("menu").dataset.mode = m; $("modebtn").textContent = { hunted: "Mode: Hunted (test)", zombies: "Mode: Zombies (test)", duel: "Mode: 1v1 (test)" }[m] ?? "Mode: Heist"; $("modebtn").dataset.metal = m === "heist" ? "brass" : "red";
  const [main, side] = picked("hunted").split(";").map((g) => g.split("|")[0]); $("bringbtn").hidden = m === "heist"; $("bringbtn").textContent = m === "zombies" ? `Loadout: ${PERKS[readShop(picked("zombies")).perk]?.name ?? "no perk"}` : `Shop: ${WEAPONS[main || side].name}`; $("bringbtn").dataset.metal = "brass";
  const big = inRoom && roomNow ? roomNow.m.giant : giant; $("giantbtn").hidden = m !== "hunted"; $("giantbtn").textContent = `Giant: ${big ? "on" : "off"}`; $("giantbtn").dataset.metal = big ? "red" : "zinc";
}
export const savings = () => (stash.cash ? `Saved: ${cash(stash.cash)}` : "");
$("modebtn").onclick = () => { const all = ["heist", "hunted", "zombies", "duel"], next = all[(all.indexOf(inRoom ? roomNow!.m.mode : mode) + 1) % all.length]; mode = next; try { localStorage.setItem(KEYM, next); } catch {} if (!inRoom) { idleBots(); labelMap(chosenMap()); repaint(); } sendMode(next); if (next === "duel") sendMap(duelMap); };
$("bringbtn").onclick = () => openIt();
// ---- The giant in Hunted, on unless switched off. Kept in this browser, and the room's once you are in one.
export const chosenGiant = () => giant;
export const onGiantPick = (fn: (on: boolean) => void) => { sendGiant = fn; };
$("giantbtn").onclick = () => { giant = !(inRoom ? roomNow!.m.giant : giant); try { localStorage.setItem(KEYG, giant ? "on" : "off"); } catch {} if (!inRoom) { labelMode(mode); repaint(); } sendGiant(giant); };
// ---- How sharp the computer monster is. Kept in this browser, and the room's once you are in one.
const KEY = "below.level"; let level = (() => { try { const l = localStorage.getItem(KEY); return l && Object.hasOwn(LEVELS, l) ? l : "normal"; } catch { return "normal"; } })(), sendLevel = (_l: string) => {};
export const chosenLevel = () => level;
export const onLevelPick = (fn: (l: string) => void) => { sendLevel = fn; };
const labelLevel = (l: string) => { $("levelbtn").textContent = `Difficulty: ${l}`; };
$("levelbtn").onclick = () => { const next = nextLevel(inRoom ? roomLevel : level); level = next; try { localStorage.setItem(KEY, next); } catch {} if (!inRoom) { labelLevel(next); repaint(); } sendLevel(next); };
let roomLevel = "normal"; labelLevel(level);
// ---- Computer-played looters, and who the monster is. Your own choice is kept in this browser; in a room the host's counts.
const KEYB = "below.bots"; let bots = 0, hunt = false, roomNow: { m: Match; id: string } | null = null, sendBots = (_n: number) => {}, sendHunter = (_who: string) => {};
try { const [n, h] = (localStorage.getItem(KEYB) ?? "").split(","); bots = Math.max(0, Math.min(NET.maxPlayers - 1, Math.floor(Number(n)) || 0)); hunt = h === "you"; } catch {}
export const chosenBots = () => bots;
/** Alone, or hosting with bots: does this person want to be the monster? */
export const chosenHunt = () => bots > 0 && hunt;
export const onBotsPick = (fn: (n: number) => void) => { sendBots = fn; };
export const onHunterPick = (fn: (who: string) => void) => { sendHunter = fn; };
const labelBots = (n: number) => { $("botsbtn").textContent = `Bots: ${n || "none"}`; $("botsbtn").dataset.metal = n ? "brass" : "zinc"; };
const people = (m: Match) => [...m.players.values()].filter((p) => !p.bot).length;
const hunter = (m: Match) => (computerHunts(m) ? "computer" : m.hostHunts ? "host" : "random");
const remember = () => { try { localStorage.setItem(KEYB, `${bots},${hunt ? "you" : ""}`); } catch {} };
/** The main menu's own signs, when no round is on. */
function idleBots() { labelMode(mode); labelMap(chosenMap()); put("own", mode === "hunted" ? savings() || WHAT.hunted : WHAT[mode] ?? ""); labelBots(bots); put("vsbot", bots ? `Monster: ${hunt ? "you" : "the computer"}` : ""); $("vsbot").dataset.metal = hunt ? "brass" : "zinc"; ($("vsbot") as HTMLButtonElement).disabled = false; $("powersbtn").hidden = !chosenHunt(); $("levelbtn").hidden = chosenHunt(); }
$("botsbtn").onclick = () => {
  const m = inRoom ? roomNow!.m : null, most = m ? NET.maxPlayers - people(m) : NET.maxPlayers - 1, next = ((m ? Math.min(m.bots, most) : bots) + 1) % (Math.min(most, NET.maxPlayers - 1) + 1);
  bots = next; remember(); if (m) sendBots(next); else { idleBots(); repaint(); }
};
$("vsbot").onclick = () => {
  if (!inRoom) { hunt = !hunt; remember(); idleBots(); return repaint(); }
  const { m } = roomNow!, all = people(m) > 1 ? ["computer", "host", "random"] : ["computer", "host"], who = all[(all.indexOf(hunter(m)) + 1) % all.length]; hunt = who === "host"; remember(); sendHunter(who);
};
$("settingsbtn").onclick = openSettings;
$("powersbtn").onclick = openKit;

// ---- How long each person lasted and what they had on them. The server only keeps the money, so the browser notes the rest.
const seen = new Map<string, { since: number; secs: number; bag: string }>();
let round = false;
/** Call with every new state of a round. */
export function track(m: Match) {
  if (m.phase !== "play") { round = false; return; }
  if (!round) { round = true; seen.clear(); }
  for (const [id, p] of m.players) {
    let s = seen.get(id); if (!s) seen.set(id, (s = { since: m.tick, secs: 0, bag: "" }));
    if (p.status === "up" || p.status === "down") { s.secs = Math.floor((m.tick - s.since) / TICK); s.bag = p.bag || ""; }
    else if (p.status === "out" && p.bag) s.bag = p.bag;
  }
}
const things = (bag: string) => { const n = new Map<string, number>(); for (const k of bag.split(",").filter(Boolean)) n.set(k, (n.get(k) ?? 0) + 1); return [...n].map(([k, c]) => `${VALUABLES[k]?.name ?? k}${c > 1 ? ` ×${c}` : ""}`).join(", "); };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function drawLobby(m: Match, id: string) {
  const all = everyone(m, id), alone = all.length < 2, bot = computerHunts(m), who = hunter(m); roomNow = { m, id };
  put("when", waiting(m, id));
  inRoom = m.map; roomLevel = m.level; $("mapbtn").hidden = false; $("levelbtn").hidden = !bot;
  $("powersbtn").hidden = bot || (who === "host" && m.host !== id); $("botsbtn").hidden = false; // only worth asking when one of the people here could be the monster
  const key = JSON.stringify(["lobby", m.mode, m.giant, picked(m.mode), m.map, m.level, who, m.bots, alone, m.host, !!m.countdown, all.map(({ p, name }) => [name, p.connected])]); if (!changed(key)) return;
  const boss = m.host === id; put("ready", boss ? (m.countdown ? "Stop" : "Start round") : ""); $("ready").dataset.metal = "brass"; ($("mapbtn") as HTMLButtonElement).disabled = ($("levelbtn") as HTMLButtonElement).disabled = ($("botsbtn") as HTMLButtonElement).disabled = ($("giantbtn") as HTMLButtonElement).disabled = !boss; labelBots(Math.min(m.bots, NET.maxPlayers - people(m)));
  if (!bot) sendKit();
  // With nobody else in the room the computer has to be the monster, so there is nothing to choose
  put("vsbot", `Monster: ${bot ? "the computer" : who === "random" ? "one of us" : boss ? "you" : m.players.get(m.host)?.name ?? "the host"}`); $("vsbot").dataset.metal = bot ? "brass" : "zinc"; $("vsbot").ariaPressed = String(bot); ($("vsbot") as HTMLButtonElement).disabled = alone || !boss;
  labelMap(m.map); labelLevel(m.level); labelMode(m.mode); ($("modebtn") as HTMLButtonElement).disabled = !boss;
  put("own", WHAT[m.mode] ?? ""); put("fate", ""); hang("back", []); $("tally").hidden = true;
  hang("crew", eight(all.map(({ p, name }) => (!p.connected ? { name, sub: "Lost connection", metal: "red" } : { name, sub: m.players.get(m.host) === p ? "Host" : p.bot ? "Ready" : "In the hall", metal: m.players.get(m.host) === p ? "brass" : "zinc" }))));
  settle("lobby", key);
}

/** The board as a tally: tags that came back up hang on the pale half with what they carried, the rest never left the dark one. */
/** Someone who arrived mid-round only watched, so they were never lost. */
const late = (p: Player) => p.status === "dead" && p.hp > 0;

export function drawResults(m: Match, id: string) {
  put("when", m.resultsLeft ? `Next round in ${m.resultsLeft} s` : "");
  const all = everyone(m, id), people = all.filter(({ p }) => !p.monster && !late(p)), beast = all.find(({ p }) => p.monster), out = people.filter(({ p }) => p.status === "out"), lost = people.filter(({ p }) => p.status !== "out"), me = all.find((e) => e.me);
  const key = JSON.stringify(["results", m.monsterDead, all.map(({ p, name }) => [name, p.status, p.banked, p.monster])]); if (!changed(key)) return;
  const end = m.monsterDead ? "was killed" : "is still down there", n = lost.length;
  const rounds = Math.max(0, m.round), kills = (p: Player) => m.kills.get([...m.players].find(([, q]) => q === p)?.[0] ?? "") ?? 0;
  if (m.mode === "zombies") { put("own", `You lasted ${rounds} ${rounds === 1 ? "round" : "rounds"}.`); put("fate", me ? `You killed ${kills(me.p)}.` : ""); put("ready", ""); put("vsbot", ""); hang("back", []); hang("crew", eight(people.map(({ p, name }): Hung => ({ name, sub: `${kills(p)} ${kills(p) === 1 ? "kill" : "kills"}`, metal: p === me?.p ? "brass" : "zinc" })))); $("mapbtn").hidden = $("levelbtn").hidden = $("powersbtn").hidden = $("botsbtn").hidden = true; inRoom = ""; $("tally").hidden = true; return settle("results", key); }
  if (m.mode === "duel") { const l = people.map(({ p, name }) => ({ p, name, n: kills(p) })).sort((a, b) => b.n - a.n), mine = l.find((x) => x.p === me?.p), best = l.find((x) => x !== mine); put("own", !mine ? "" : !best ? "The other player left." : mine.n > best.n ? `You won, ${mine.n} to ${best.n}.` : `You lost, ${mine.n} to ${best.n}.`); put("fate", ""); put("ready", ""); put("vsbot", ""); hang("back", []); hang("crew", eight(l.map(({ p, name, n }): Hung => ({ name, sub: `${n} ${n === 1 ? "kill" : "kills"}`, metal: p === me?.p ? "brass" : "zinc" })))); $("mapbtn").hidden = $("levelbtn").hidden = $("powersbtn").hidden = $("botsbtn").hidden = true; inRoom = ""; $("tally").hidden = true; return settle("results", key); }
  const fate = m.mode === "hunted" ? `${m.done} of 4 computers finished. ${out.length ? `${out.length} of ${people.length} got out before the bomb.` : "Nobody got out."}` : !beast ? "" : beast.me ? `${n} of ${people.length} never came back up.` : `The monster ${end}.`;
  put("own", `${!me ? "" : me.p.monster ? (m.mode === "hunted" ? (out.length ? `${out.length} of ${people.length} got away from you.` : "You won. Nobody got out.") : m.monsterDead ? "You were killed." : "You hunted them.") : late(me.p) ? "You join in next round. " : me.p.status === "out" ? (m.mode === "hunted" ? `You got out. ${savings() || "Nothing new saved"}.` : me.p.banked ? `You got out with ${money(me.p.banked)}.` : "You got out with nothing.") : "You never came back up."}`); put("fate", fate);
  put("ready", ""); put("vsbot", "");
  hang("back", [...out.map(({ p, name }) => ({ name, sub: money(p.banked) })), ...lost.map(() => null)]);
  hang("crew", eight([...lost.map(({ name }): Hung => ({ name, sub: "Lost", metal: "red" })), ...(beast ? [{ name: beast.name, sub: m.monsterDead ? "Monster, killed" : "Monster", metal: "zinc" } as Hung] : [])]));
  $("mapbtn").hidden = $("levelbtn").hidden = $("powersbtn").hidden = $("botsbtn").hidden = true; inRoom = "";
  $("tally").replaceChildren(...[...m.players].filter(([, p]) => !late(p)).sort(([a], [b]) => Number(b === id) - Number(a === id)).map(([k, p]) => {
    const s = seen.get(k), li = document.createElement("li");
    const what = p.monster ? "The monster" : p.status === "out" ? [things(s?.bag || p.bag || ""), money(p.banked)].filter(Boolean).join(", ") : "Brought nothing out";
    for (const [tag, text] of [["b", k === id ? "You" : p.name], ["span", what], ["time", s ? clock(s.secs) : ""]]) li.append(Object.assign(document.createElement(tag), { textContent: text }));
    return li;
  })); $("tally").hidden = false;
  settle("results", key);
}

/** During a round: who is still in there. */
export function drawCrew(m: Match, id: string) {
  const all = everyone(m, id), key = JSON.stringify(["play", all.map(({ p, name }) => [name, p.status, p.connected, p.monster])]); if (!changed(key)) return;
  put("when", ""); put("own", ""); put("fate", ""); put("ready", ""); put("vsbot", ""); hang("back", []);
  $("mapbtn").hidden = $("levelbtn").hidden = $("powersbtn").hidden = $("botsbtn").hidden = $("tally").hidden = true; inRoom = "";
  hang("crew", eight(all.map(({ p, name }): Hung => ({ name, sub: !p.connected ? "Lost connection" : p.monster ? "Monster" : p.status === "out" ? "Got out" : late(p) ? "Watching" : p.status === "dead" ? "Lost" : undefined, metal: !p.connected || p.status === "dead" ? "red" : p.monster ? "zinc" : "brass" }))));
  settle("play", key);
}
/** Back to the main menu: empty hooks and none of the round's tags. */
export function clearRound() {
  if ($("menu").dataset.phase === undefined) return; delete $("menu").dataset.phase; said = ""; inRoom = ""; ($("mapbtn") as HTMLButtonElement).disabled = ($("levelbtn") as HTMLButtonElement).disabled = ($("modebtn") as HTMLButtonElement).disabled = ($("giantbtn") as HTMLButtonElement).disabled = false; labelMap(chosen); labelLevel(level); $("mapbtn").hidden = $("levelbtn").hidden = $("botsbtn").hidden = false; ($("botsbtn") as HTMLButtonElement).disabled = false; $("tally").hidden = $("powersbtn").hidden = true;
  for (const i of ["when", "own", "fate", "ready"]) put(i, ""); idleBots(); hang("back", []); hang("crew", eight([])); repaint();
}
idleBots(); // the signs as this browser left them
