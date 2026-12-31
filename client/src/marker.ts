// Hunted's pointer to where you are needed next: a small tag over the spot, or at the edge of the screen when it is behind you.
// On another floor it points at the stairs on the way there instead, because an arrow through the ceiling helps nobody.
import type { PerspectiveCamera } from "three";
import { Vector3 } from "three";
import { toSolid, type Point, type World } from "../../shared/world.ts";
import type { Match } from "../../shared/state.ts";

const el = () => document.getElementById("mark")!, v = new Vector3();
let via: Point | null = null, word = "", wait = 0, key = "";
export function drawMarker(w: World, m: Match, cam: PerspectiveCamera, me: Point, to: Point | null, dt: number) {
  const e = el(); if (!to || Math.hypot(to.x - me.x, to.z - me.z) + Math.abs(to.y - me.y) * 2 < 2.2) { e.hidden = true; return; }
  const k = `${to.x},${to.z}`; if (Math.abs(to.y - me.y) < 2) { via = null; word = ""; wait = 0; }
  else if ((wait -= dt) < 0 || k !== key) {
    wait = 1; key = k; const { gates } = w.def, no = [gates.vault, ...gates.exits].map(toSolid); m.doors.forEach((d, i) => { if (d.lock) no.push(w.doors[i]); });
    const path = w.path(me, to, (q) => !no.some((s) => q.x > s.x0 - 0.5 && q.x < s.x1 + 0.5 && q.z > s.z0 - 0.5 && q.z < s.z1 + 0.5 && q.y > s.y0 - 1 && q.y < s.y1)), i = path.findIndex((q) => Math.abs(q.y - me.y) > 0.8);
    via = i < 0 ? null : path[i]; word = to.y < me.y ? "Stairs down" : "Stairs up";
  }
  const at = via ?? to, far = Math.round(Math.hypot(at.x - me.x, at.z - me.z)); v.set(at.x, at.y + 1.5, at.z).applyMatrix4(cam.matrixWorldInverse); const behind = v.z > 0; v.applyMatrix4(cam.projectionMatrix);
  const wide = innerHeight < 560 ? 0.7 : 0.86; // clear of the thumb buttons
  let x = v.x, y = v.y; if (behind) { x = -x; y = -1; } const out = behind || Math.abs(x) > wide || Math.abs(y) > 0.62;
  if (out) { const s = Math.max(Math.abs(x) / wide, Math.abs(y) / 0.62, 0.001); x /= s; y /= s; }
  e.hidden = false; e.style.left = `${(x + 1) * 50}%`; e.style.top = `${(1 - y) * 50}%`; e.classList.toggle("edge", out); e.style.setProperty("--a", `${Math.atan2(x * cam.aspect, y)}rad`);
  const t = `${word && via ? `${word}, ` : ""}${far} m`; if (e.lastElementChild!.textContent !== t) e.lastElementChild!.textContent = t;
}
