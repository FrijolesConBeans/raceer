// The computer puzzles in a headset. puzzle.ts still runs them on the page exactly as it does on the flat screen; this copies what the page would look like onto a card in the world.
// Nothing here knows one puzzle from another: it paints whatever boxes, words and lines are in #panel. Moves go in through puzzleAct, as they do for a controller.
import * as THREE from "three";

const EACH = 0.75 / 440, WIDE = 0.95, TALL = 0.7; // metres for one page pixel, and the most the card may take up
const DOTS = 2, RATE = 1 / 36, SLICE = 3; // canvas dots per page pixel, seconds between pictures, milliseconds a frame may spend painting
/** Things that move every frame. They go over a kept picture of everything else, so a moving dot doesn't mean painting the lot again. */
const LIVE = ".tracks u, .field g, .field ellipse";
/** The browser stops its own animations while a headset is on, which would leave these stuck halfway. */
const STILL = "#puzzle *, #puzzle *::before, #puzzle *::after { transition: none !important; animation: none !important; }";
const px = parseFloat, clear = (c: string) => c === "transparent" || c === "rgba(0, 0, 0, 0)" || c === "none";

/** The page's advice is about fingers and keys. */
const SAYS = [[" Tap, or press Use.", " Press A."], [" Tap the field or use up and down.", " Push the stick up or down."]];

export function puzzlePanel(leave = "Press B to step away") {
  const page = document.getElementById("puzzle")!, box = document.getElementById("panel")!, style = document.createElement("style"); style.textContent = STILL; document.head.append(style);
  const canvas = document.createElement("canvas"), g = canvas.getContext("2d")!, fresh = () => { const c = document.createElement("canvas"); c.width = c.height = 2; return c.getContext("2d")!; }; canvas.width = canvas.height = 2;
  let b = fresh(), kept = fresh(); // one being painted, one finished
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
  // Drawn over walls and the gun: the computer is on a wall, and a puzzle you can't see is a round you can't finish
  const root = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, color: 0xc4c1b6, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); root.renderOrder = 22; root.visible = false;
  let still = true, moving = false, since = 1, ox = 0, oy = 0, job: Generator<void, boolean> | null = null, again = 0; const flashes = new Map<Animation, number>();
  const look = new MutationObserver((list) => { for (const r of list) if (r.type === "attributes" && (r.target as Element).matches(LIVE)) moving = true; else still = true; });
  look.observe(page, { subtree: true, childList: true, characterData: true, attributes: true }); document.fonts?.ready.then(() => { still = true; });

  const at = (c: CanvasRenderingContext2D, m?: DOMMatrix) => { c.setTransform(DOTS, 0, 0, DOTS, -ox * DOTS, -oy * DOTS); if (m) c.transform(m.a, m.b, m.c, m.d, m.e, m.f); };
  function shape(c: CanvasRenderingContext2D, e: SVGPathElement | SVGEllipseElement, s: CSSStyleDeclaration) {
    const m = e.getScreenCTM(); if (!m) return; let p = new Path2D(e instanceof SVGPathElement ? e.getAttribute("d")! : undefined); if (e instanceof SVGEllipseElement) p.ellipse(e.cx.baseVal.value, e.cy.baseVal.value, e.rx.baseVal.value, e.ry.baseVal.value, 0, 0, 7);
    // Some lines keep their thickness however the drawing is stretched
    if (s.vectorEffect === "non-scaling-stroke") { const q = new Path2D(); q.addPath(p, m); p = q; at(c); } else at(c, m);
    if (!clear(s.fill)) { c.fillStyle = s.fill; c.fill(p); }
    if (!clear(s.stroke)) { c.strokeStyle = s.stroke; c.lineWidth = px(s.strokeWidth); c.lineCap = s.strokeLinecap as CanvasLineCap; c.lineJoin = s.strokeLinejoin as CanvasLineJoin; c.setLineDash(s.strokeDasharray === "none" ? [] : s.strokeDasharray.split(/[ ,]+/).map(px)); c.stroke(p); c.setLineDash([]); }
    at(c);
  }
  const range = document.createRange();
  function words(c: CanvasRenderingContext2D, t: Text, s: CSSStyleDeclaration) {
    c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; c.fillStyle = s.color; c.textBaseline = "alphabetic"; c.textAlign = "left";
    // The page has already broken the lines; ask it where each word went
    for (const w of t.data.matchAll(/\S+/g)) { range.setStart(t, w.index); range.setEnd(t, w.index + w[0].length); const r = range.getBoundingClientRect(), f = c.measureText(w[0]); if (r.width) c.fillText(w[0], r.left, r.top + (r.height + f.fontBoundingBoxAscent - f.fontBoundingBoxDescent) / 2); }
  }
  function boxed(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: CSSStyleDeclaration) {
    const r = s.borderTopLeftRadius.endsWith("%") ? Math.min(w, h) / 2 : Math.min(px(s.borderTopLeftRadius) || 0, w / 2, h / 2), fill = !clear(s.backgroundColor);
    if (fill || s.backgroundImage !== "none") { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill ? s.backgroundColor : "#ffffff40"; c.fill(); }
    const [bt, br, bb, bl] = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map(px);
    if (bt && bt === bl && bt === br) { c.strokeStyle = s.borderTopColor; c.lineWidth = bt; c.beginPath(); c.roundRect(x + bt / 2, y + bt / 2, w - bt, h - bt, Math.max(0, r - bt / 2)); c.stroke(); }
    else { if (bt) { c.fillStyle = s.borderTopColor; c.fillRect(x, y, w, bt); } if (bb) { c.fillStyle = s.borderBottomColor; c.fillRect(x, y + h - bb, w, bb); } if (bl) { c.fillStyle = s.borderLeftColor; c.fillRect(x, y, bl, h); } if (br) { c.fillStyle = s.borderRightColor; c.fillRect(x + w - br, y, br, h); } }
    if (s.outlineStyle !== "none" && px(s.outlineWidth)) { const o = px(s.outlineWidth), gap = (px(s.outlineOffset) || 0) + o / 2; c.strokeStyle = s.outlineColor; c.lineWidth = o; c.beginPath(); c.roundRect(x - gap, y - gap, w + gap * 2, h + gap * 2, r + gap); c.stroke(); }
  }
  /** Stops after each thing so a slow headset can spread the work over a few frames. */
  function* paint(c: CanvasRenderingContext2D, e: Element, live: boolean): Generator<void> {
    if (e.id === "quit" || (!live && e.matches(LIVE))) return; const s = getComputedStyle(e); if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0") return;
    c.save(); c.globalAlpha *= px(s.opacity); if (e instanceof SVGPathElement || e instanceof SVGEllipseElement) { shape(c, e, s); return c.restore(); }
    const svg = e instanceof SVGElement;
    if (!svg || e instanceof SVGSVGElement) {
      const r = e.getBoundingClientRect(); if (!svg && e !== box) boxed(c, r.left, r.top, r.width, r.height, s);
      if (e.classList.contains("lamp")) { const a = getComputedStyle(e, "::after"); boxed(c, r.left + px(a.left), r.top + px(a.top), 16, 16, a); }
      if (s.overflowX !== "visible" && e !== box) { c.beginPath(); c.rect(r.left, r.top, r.width, r.height); c.clip(); }
    }
    for (const n of e.childNodes) if (n instanceof Text) words(c, n, s); else if (n instanceof Element) yield* paint(c, n, live);
    c.restore(); yield;
  }
  /** Paints everything that stays put. The frame is cut just under the puzzle: the button that leaves is words here. */
  function* base(): Generator<void, boolean> {
    const how = document.getElementById("how")!, said = SAYS.reduce((t, [from, to]) => t.replace(from, to), how.textContent!); if (said !== how.textContent) how.textContent = said;
    const r = box.getBoundingClientRect(), q = document.getElementById("quit")!.getBoundingClientRect(), under_ = q.top > document.getElementById("tiles")!.getBoundingClientRect().bottom - 4, h = under_ ? q.top - r.top + 34 : r.height; ox = r.left; oy = r.top;
    const w = Math.ceil(r.width * DOTS), t = Math.ceil(h * DOTS); if (!w || !t) return false;
    b.canvas.width = w; b.canvas.height = t; at(b); b.fillStyle = "rgba(9,10,9,.8)"; b.beginPath(); b.roundRect(r.left, r.top, r.width, h, 10); b.fill(); yield* paint(b, box, false); b.globalAlpha = 1; at(b);
    const s = getComputedStyle(box); b.font = `14px ${s.fontFamily}`; b.fillStyle = "#c3c8c4"; b.textBaseline = "middle"; b.textAlign = under_ ? "center" : "left"; b.fillText(leave, under_ ? r.left + r.width / 2 : q.left, under_ ? r.top + h - 18 : q.top + q.height / 2, under_ ? r.width - 20 : q.width);
    if (canvas.width !== w || canvas.height !== t) { canvas.width = w; canvas.height = t; map.dispose(); const k = Math.min(EACH, WIDE / r.width, TALL / h); root.scale.set(r.width * k, h * k, 1); }
    [b, kept] = [kept, b]; return true;
  }
  return {
    root: root as THREE.Object3D,
    /** Once a frame. Does nothing at all while no puzzle is open. */
    update(dt: number) {
      since += dt; if (page.hidden) { root.visible = false; still = true; job = null; flashes.clear(); return; }
      // A flash or a shake is shown for a moment and then taken off by hand, because its own clock has stopped
      if (still || flashes.size) { const now = performance.now(); for (const a of page.getAnimations({ subtree: true })) { const t = flashes.get(a); if (t === undefined) flashes.set(a, now); else if (now - t > 240) { a.cancel(); flashes.delete(a); still = true; } } for (const a of flashes.keys()) if (a.playState === "idle" || a.playState === "finished") { flashes.delete(a); still = true; } }
      // Changed while it was being painted: start over, but not forever, or a puzzle that never sits still would never show
      if (job && still && again < 2) { job = null; again++; }
      if (!job && still) { still = false; job = base(); }
      if (job) { const end = performance.now() + SLICE; let step; do step = job.next(); while (!step.done && performance.now() < end); if (step.done) { job = null; again = 0; if (!step.value) { still = true; return; } moving = root.visible = true; since = RATE; } }
      if (!moving || since < RATE || !root.visible) return; moving = false; since = 0;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(kept.canvas, 0, 0); at(g);
      for (const e of box.querySelectorAll(LIVE)) { const c = e.closest("svg, span")!, r = c.getBoundingClientRect(), row = e.closest(".tracks div"); g.save(); g.beginPath(); g.rect(r.left, r.top, r.width, r.height); g.clip(); if (row) g.globalAlpha = px(getComputedStyle(row).opacity); for (const _ of paint(g, e, true)); g.restore(); }
      map.needsUpdate = true;
    },
    dispose() { look.disconnect(); style.remove(); root.removeFromParent(); root.geometry.dispose(); root.material.dispose(); map.dispose(); },
  };
}
