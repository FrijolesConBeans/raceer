// One hand-drawn alphabet, two tools: struck into metal it is a set of letter punches, laid on wide it is a sign painter's brush.
// Each glyph is "width|strokes" on a grid where capitals are 20 tall, small letters start at 7 and the line sits at 20.
const G: Record<string, string> = {
  A: "14|M0 20 7 0 14 20M2.6 13.4H11.4", B: "12.4|M0 9.6H7.2A5.2 5.2 0 0 1 7.2 20H0V0H6.4A4.8 4.8 0 0 1 6.4 9.6", C: "13.6|M13.6 5.4A6.9 6.9 0 0 0 0 7V13A6.9 6.9 0 0 0 13.6 14.6",
  D: "13|M0 0H6A7 7 0 0 1 13 7V13A7 7 0 0 1 6 20H0Z", E: "11|M11 0H0V20H11M0 9.8H9.4", F: "10.5|M10.5 0H0V20M0 10H8.8", G: "14|M13.6 5.4A6.9 6.9 0 0 0 0 7V13A7 7 0 0 0 14 13V11H8.4",
  H: "13|M0 0V20M13 0V20M0 9.8H13", I: "0|M0 0V20", J: "9|M9 0V15A4.5 4.9 0 0 1 0 15", K: "13|M0 0V20M12.5 0 0 12.5M4.6 8.4 13 20", L: "10|M0 0V20H10", M: "16|M0 20V0L8 13 16 0V20", N: "13|M0 20V0L13 20V0",
  O: "12.4|M0 6.2A6.2 6.2 0 0 1 12.4 6.2V13.8A6.2 6.2 0 0 1 0 13.8Z", P: "12|M0 20V0H6.4A5.6 5.6 0 0 1 6.4 11.2H0", Q: "14|M0 7A7 7 0 0 1 14 7V13A7 7 0 0 1 0 13ZM8.5 14.5 14 20.5", R: "12.5|M0 20V0H6.4A5.4 5.4 0 0 1 6.4 10.8H0M6.6 10.8 12.5 20",
  S: "12.4|M12 4.9A5.4 4.9 0 0 0 6.4 0H5.6A4.9 4.8 0 0 0 5.6 9.7H7A5.2 5.15 0 0 1 7 20H6A5.8 5.1 0 0 1 .2 15", T: "13|M0 0H13M6.5 0V20", U: "13|M0 0V13.5A6.5 6.5 0 0 0 13 13.5V0", V: "14|M0 0 7 20 14 0", W: "19|M0 0 4.75 20 9.5 3 14.25 20 19 0",
  X: "13|M0 0 13 20M13 0 0 20", Y: "13|M0 0 6.5 10.5 13 0M6.5 10.5V20", Z: "12|M0 0H12L0 20H12",
  0: "12.5|M0 6.25A6.25 6.25 0 0 1 12.5 6.25V13.75A6.25 6.25 0 0 1 0 13.75Z", 1: "5|M0 4.4 5 0V20", 2: "12|M.2 5.8A5.8 5.7 0 0 1 11.8 5.8C11.8 10 0 14.6 0 20H12", 3: "12|M.5 4.6A5.3 4.8 0 0 1 6 0A4.8 4.8 0 0 1 6 9.6H4.6M6 9.6A5.2 5.2 0 0 1 6 20A5.8 5.2 0 0 1 0 15.2",
  4: "13|M9.5 20V0L0 14.5H13", 5: "12|M11 0H1.6L.8 9.4A6.2 6.2 0 1 1 0 15.8", 6: "12.5|M11.6 2.8A6 6 0 0 0 0 7V13.75A6.25 6.25 0 0 0 12.5 13.75A6.2 6 0 0 0 0 13.75", 7: "12|M0 0H12L4.5 20",
  8: "12|M6 9.6A4.9 4.8 0 1 1 6.1 9.6M6 9.6A5.9 5.2 0 1 0 6.1 9.6", 9: "12.5|M.9 17.2A6 6 0 0 0 12.5 13V6.25A6.25 6.25 0 0 0 0 6.25A6.2 6 0 0 0 12.5 6.25",
  a: "9.4|M9.4 7V20M9.4 11.7A4.7 4.7 0 0 0 0 11.7V15.3A4.7 4.7 0 0 0 9.4 15.3", b: "9.4|M0 0V20M0 11.7A4.7 4.7 0 0 1 9.4 11.7V15.3A4.7 4.7 0 0 1 0 15.3", c: "9|M9 10.4A4.6 4.7 0 0 0 0 11.7V15.3A4.6 4.7 0 0 0 9 16.6", d: "9.4|M9.4 0V20M9.4 11.7A4.7 4.7 0 0 0 0 11.7V15.3A4.7 4.7 0 0 0 9.4 15.3", e: "9.4|M0 13.6H9.4V11.7A4.7 4.7 0 0 0 0 11.7V15.3A4.7 4.7 0 0 0 9 17.2", f: "7|M7 0H6.5A3.5 4 0 0 0 3 4V20M0 7H6.6",
  g: "9.4|M9.4 7V21.4A4.7 4.6 0 0 1 .6 23.4M9.4 11.7A4.7 4.7 0 0 0 0 11.7V15.3A4.7 4.7 0 0 0 9.4 15.3", h: "9|M0 0V20M0 11.5A4.5 4.5 0 0 1 9 11.5V20", i: "0|M0 7V20M0 1V2", j: "3|M3 7V22A4 4 0 0 1 0 25.5M3 1V2", k: "10|M0 0V20M9.5 7 0 15.2M3.9 12.2 10 20", l: "4.5|M0 0V16A4 4 0 0 0 4 20H4.5",
  m: "15.6|M0 7V20M0 10.9A3.9 3.9 0 0 1 7.8 10.9V20M7.8 10.9A3.9 3.9 0 0 1 15.6 10.9V20", n: "9|M0 7V20M0 11.5A4.5 4.5 0 0 1 9 11.5V20", o: "9.4|M0 11.7A4.7 4.7 0 0 1 9.4 11.7V15.3A4.7 4.7 0 0 1 0 15.3Z", p: "9.4|M0 7V26M0 11.7A4.7 4.7 0 0 1 9.4 11.7V15.3A4.7 4.7 0 0 1 0 15.3", q: "9.4|M9.4 7V26M9.4 11.7A4.7 4.7 0 0 0 0 11.7V15.3A4.7 4.7 0 0 0 9.4 15.3", r: "6.5|M0 7V20M0 12A5.2 5 0 0 1 6.5 7.2",
  s: "9|M8.7 9.6A4 2.9 0 0 0 4.8 7H4.2A3.3 3.2 0 0 0 4.2 13.4H5A3.4 3.3 0 0 1 5 20H4.2A4.2 3.2 0 0 1 0 17", t: "7|M3 2.5V16.5A3.5 3.5 0 0 0 6.8 20M0 7H6.8", u: "9|M0 7V15.5A4.5 4.5 0 0 0 9 15.5V7M9 15.5V20", v: "10|M0 7 5 20 10 7", w: "14|M0 7 3.6 20 7 8.5 10.4 20 14 7", x: "10|M0 7 10 20M10 7 0 20", y: "10|M0 7 5.2 19.5M10.4 7 3.6 24A3 3 0 0 1 .4 26", z: "9|M0 7H9L0 20H9",
  ":": "0|M0 9V10M0 19V20", ".": "0|M0 19V20", ",": "1|M1 19 0 23", "-": "6|M0 12.5H6", _: "9|M0 21H9", $: "12.4|M12 4.9A5.4 4.9 0 0 0 6.4 0H5.6A4.9 4.8 0 0 0 5.6 9.7H7A5.2 5.15 0 0 1 7 20H6A5.8 5.1 0 0 1 .2 15M6.2 -2.8V22.8", "'": "0|M0 0V4", " ": "3|",
};
const GAP = 5, LINE = 30;
export const has = (c: string) => c in G;
const MARK: Record<string, string> = { "\u0301": "M-1.5 2 2.5-2.5", "\u0303": "M-4.5 1.5C-2-3.5 2 4 4.5-1", "\u0308": "M-3 0V.6M3 0V.6" };
/** An accented letter uses its plain one. Anything else we never drew (names can be in any alphabet) is set in the page's own type. */
const glyph = (c: string) => G[c] ?? G[c.normalize("NFD")[0]];
const wide = (c: string) => Number(glyph(c)?.split("|")[0] ?? 16);
/** Width of a line when capitals are `size` tall. */
export const measure = (s: string, size: number) => (([...s].reduce((w, c) => w + wide(c) + GAP, -GAP)) * size) / 20;

/** Breaks a label into lines at the biggest size that fits the box. */
export function fit(text: string, w: number, h: number, max: number, min = 9) {
  for (let size = max; ; size -= 0.5) {
    const lines: string[] = [];
    for (const word of text.split(" ")) { const l = lines.at(-1); if (l && measure(`${l} ${word}`, size) <= w) lines[lines.length - 1] = `${l} ${word}`; else lines.push(word); }
    if (size <= min || (lines.every((l) => measure(l, size) <= w) && ((lines.length - 1) * LINE + 20) * size / 20 <= h)) return { size, lines, step: (LINE * size) / 20 };
  }
}

/** Strokes one line with its left end at x and the tops of its capitals at y. `slip` is how unevenly it was struck. */
export function write(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, weight: number, slip = 0) {
  const k = size / 20;
  [...s].forEach((c, i) => {
    const w = wide(c), n = Math.sin(i * 12.9898 + c.charCodeAt(0) * 78.233 + s.length) * 43758.5453, r = n - Math.floor(n) - 0.5;
    g.save(); g.translate(x + (w * k) / 2, y + size / 2 + r * slip * size * 0.08); g.rotate(r * slip * 0.06); g.scale(k, k); g.translate(-w / 2, -10);
    const strokes = glyph(c)?.split("|")[1];
    if (strokes) { g.lineWidth = weight / k; g.stroke(new Path2D(strokes));
      const mark = MARK[c.normalize("NFD")[1]]; if (mark) { g.translate(w / 2, /[A-Z]/.test(c.normalize("NFD")[0]) ? -4.5 : 2); g.stroke(new Path2D(mark)); } } else { g.fillStyle = g.strokeStyle; g.font = "700 20px sans-serif"; g.textAlign = "center"; g.fillText(c, w / 2, 18); }
    g.restore();
    x += (w + GAP) * k;
  });
}
