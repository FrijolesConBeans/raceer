// "Next frame", for anything that animates outside the main loop. A headset stops the page's own frames while it is on, so there these ride on the headset's.
const waiting = new Map<number, FrameRequestCallback>(); let last = 0, riding = false;
const run = (id: number, now: number) => { const fn = waiting.get(id); if (fn) { waiting.delete(id); fn(now); } };
const ask = (id: number) => requestAnimationFrame((now) => { if (!riding) run(id, now); });
export function raf(fn: FrameRequestCallback) { const id = ++last; waiting.set(id, fn); if (!riding) ask(id); return id; }
export const caf = (id: number) => { waiting.delete(id); };
/** On while a headset is showing the game. Whatever was waiting moves over with it. */
export function ride(on: boolean) { if (riding === on) return; riding = on; if (!on) for (const id of waiting.keys()) ask(id); }
/** Once per headset frame. */
export function flush(now: number) { for (const id of [...waiting.keys()]) run(id, now); }
