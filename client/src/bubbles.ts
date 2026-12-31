// What bots say, in a small bubble over their head. In plain sight it shows from across a room; through a wall only from close by.
import type { Vector3, PerspectiveCamera } from "three";
import type { Point } from "../../shared/world.ts";

const SEEN = 25, THROUGH = 9, STAYS = 4500; // metres in the open, metres through walls, milliseconds
const lines = new Map<string, { el: HTMLElement; until: number }>();
const drop = (id: string) => { lines.get(id)?.el.remove(); lines.delete(id); };

export function sayOver(id: string, text: string) {
  drop(id); const el = document.createElement("p"); el.textContent = text; el.hidden = true; document.getElementById("says")!.append(el);
  lines.set(id, { el, until: performance.now() + STAYS });
}
export const hushAll = () => { for (const id of [...lines.keys()]) drop(id); };
/** head: where a bot's head is on screen this frame, or null if it can't be shown. keep: a question still waiting for an answer. */
export function drawBubbles(cam: PerspectiveCamera, head: (id: string) => Vector3 | null, clear: (p: Point) => boolean, keep: (id: string) => boolean) {
  if (!lines.size) return; const now = performance.now(); cam.updateMatrixWorld();
  for (const [id, l] of lines) {
    const p = head(id); if (!p || (now > l.until && !keep(id))) { drop(id); continue; }
    const far = p.distanceTo(cam.position), open = far < SEEN && clear(p), q = p.project(cam); l.el.hidden = q.z > 1 || !(open || far < THROUGH); if (l.el.hidden) continue;
    l.el.className = open ? "" : "through"; l.el.style.left = `${(q.x + 1) * 50}%`; l.el.style.top = `${(1 - q.y) * 50}%`; l.el.style.scale = String(Math.max(0.7, Math.min(1, 6 / far)));
  }
}
