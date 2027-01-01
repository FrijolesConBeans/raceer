// A keypad: on the wall by the mirror in the hall, and floating in front of you from the menu in a headset. Four letters join a friend's room, and the secret code opens the admin panel.
import * as THREE from "three";
import { sheet } from "./vrpanels.ts";

const KEYS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"], ACROSS = 6, WIDE = 0.62, TALL = 0.74, TOP = 0.15, EDGE = 0.025, CW = (WIDE - EDGE * 2) / ACROSS, CH = (TALL - TOP - EDGE) / 7;
export const ROOM = 4; // letters in a room's code
/** Which key lies under a spot on the plate, metres from its middle. "<" rubs out one, "ok" is Enter. */
export function keyAt(x: number, y: number): string {
  const c = Math.floor((x + WIDE / 2 - EDGE) / CW), r = Math.floor((TALL / 2 - TOP - y) / CH); if (c < 0 || c >= ACROSS || r < 0 || r > 6) return ""; return r === 6 ? (c < 3 ? "<" : "ok") : KEYS[r * ACROSS + c];
}
/** What the little screen shows. Anything longer than a room's code is a secret, so nobody reads it over your shoulder. */
export const shown = (text: string) => (text.length > ROOM ? "•".repeat(text.length) : text.split("").join(" "));

export type Keypad = ReturnType<typeof makeKeypad>;
export function makeKeypad(enter: (code: string) => void, click: (key: string) => void) {
  const face = sheet(WIDE, TALL, 768), root = new THREE.Group(), back = new THREE.Mesh(new THREE.BoxGeometry(WIDE + 0.03, TALL + 0.03, 0.03), new THREE.MeshStandardMaterial({ color: 0x202423, roughness: 0.6, metalness: 0.3, emissive: 0x0a0c0b })); back.position.z = -0.018; root.add(back, face.mesh); face.mesh.renderOrder = 1;
  let text = "", note = "Room code", over = "", hot = "", until = 0;
  const px = face.w / WIDE;
  function draw() {
    const { g, w, h } = face; g.fillStyle = "#171b1a"; g.fillRect(0, 0, w, h); g.fillStyle = "#050706"; g.fillRect(EDGE * px, EDGE * px, w - 2 * EDGE * px, (TOP - EDGE * 1.6) * px); g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = text ? "#dfe8cf" : "#9aa69c"; const t = text ? shown(text) : note; let size = text ? 72 : 40; do g.font = `600 ${size}px 'Bahnschrift', 'Roboto Condensed', 'Arial Narrow', Arial, sans-serif`; while (g.measureText(t).width > w - 90 && (size -= 3) > 16); g.fillText(t, w / 2, (EDGE + (TOP - EDGE * 1.6) / 2) * px);
    const key = (k: string, c: number, r: number, span: number) => { const x = (EDGE + c * CW) * px, y = (TOP + r * CH) * px, a = CW * span * px - 8, b = CH * px - 8; g.fillStyle = k === hot ? "#dfe8cf" : k === over ? "#5b6a60" : k === "ok" ? "#2f5a3a" : k === "<" ? "#5a302a" : "#2c3331"; g.fillRect(x + 4, y + 4, a, b); g.fillStyle = k === hot ? "#111" : "#eef1e8"; g.font = `600 ${span > 1 ? 40 : 46}px 'Bahnschrift', 'Roboto Condensed', 'Arial Narrow', Arial, sans-serif`; g.fillText(k === "ok" ? "Enter" : k === "<" ? "Erase" : k, x + 4 + a / 2, y + 6 + b / 2); };
    KEYS.forEach((k, i) => key(k, i % ACROSS, Math.floor(i / ACROSS), 1)); key("<", 0, 6, 3); key("ok", 3, 6, 3); face.send();
  }
  draw();
  return {
    root, get over() { return over; }, get text() { return text; },
    /** The key being pointed at, "" for none. */
    point(k: string) { if (hot && performance.now() > until) { hot = ""; draw(); } if (k !== over) { over = k; draw(); } },
    press(k: string) {
      if (!k) return; hot = k; until = performance.now() + 140; click(k); if (k === "<") text = text.slice(0, -1); else if (k === "ok") { const t = text; text = ""; if (t) enter(t); } else if (text.length < 40) text += k; draw();
    },
    /** A few words on the screen, in place of the code. */
    say(t: string) { if (t === note) return; note = t || "Room code"; draw(); }, clear() { text = ""; note = "Room code"; draw(); },
  };
}
