// The music in Zombies and Heist, from Gus's two packs. Quiet tracks while nothing is near, combat tracks while something is, and one for the end.
import type { Match } from "../../shared/state.ts";
import type { Point } from "../../shared/world.ts";
import { output } from "./audio.ts";
import { onSettings, settings } from "./settings.ts";

type Mood = "" | "calm" | "fight" | "end";
export const TRACKS = { calm: ["visiting-hours", "vacant-chair", "bed-nine", "after-the-last-train"], fight: ["no-discharge", "seven-stitches", "the-bellows"], end: ["eleanors-answer"] } as const;
const LOUD = { calm: 0.5, fight: 0.42, end: 0.55 }, LAP = 3, NEAR = 13, FAR = 19, HOLD = 9, QUIET = 0.6; // LAP: seconds one track runs into the next. NEAR, FAR: meters at which combat music starts and may stop. HOLD: seconds it stays after that. QUIET: how loud it is in Heist, where you listen for footsteps
type Deck = { source: AudioBufferSourceNode; gain: GainNode; from: number; at: number; long: number; mood: Exclude<Mood, "">; name: string };
let bus: GainNode | null = null, deck: Deck | null = null, mood: Mood = "", busy = 0, asked = "", ended = false, playing = false, level = 1;
const next = { calm: { n: 0, at: 0 }, fight: { n: 0, at: 0 }, end: { n: 0, at: 0 } }; // where each kind of music was left, so it carries on from there
const loaded = new Map<string, Promise<AudioBuffer>>();
onSettings((s) => { if (bus) bus.gain.setTargetAtTime(s.music * level, bus.context.currentTime, 0.05); });

/** A minute of music is over 20 MB once unpacked, so only a few stay in memory. */
function load(c: AudioContext, name: string) {
  let p = loaded.get(name); if (p) loaded.delete(name); else { p = fetch(`/audio/music/${name}.mp3`).then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); }).then((b) => c.decodeAudioData(b)); p.catch(() => setTimeout(() => loaded.delete(name), 8000)); }
  loaded.set(name, p); while (loaded.size > 3) loaded.delete(loaded.keys().next().value!); return p;
}
function stop(c: AudioContext, seconds: number) {
  if (!deck) return; const d = deck, t = c.currentTime; deck = null; d.gain.gain.cancelScheduledValues(t); d.gain.gain.setTargetAtTime(0, t, seconds / 4); d.source.stop(t + seconds * 1.3); d.source.onended = () => { d.source.disconnect(); d.gain.disconnect(); };
}
function begin(c: AudioContext, m: Exclude<Mood, "">, fade: number) {
  const list = TRACKS[m], name = list[next[m].n % list.length]; if (asked === name) return; asked = name;
  load(c, name).then((buffer) => {
    if (asked !== name) return; asked = ""; if (mood !== m) return; // it changed its mind while this was loading
    stop(c, fade * 1.6); const source = c.createBufferSource(), gain = c.createGain(), at = next[m].at < buffer.duration - 8 ? next[m].at : 0, t = c.currentTime; source.buffer = buffer; gain.gain.value = 0; gain.gain.setTargetAtTime(LOUD[m], t, fade / 3); source.connect(gain); gain.connect(bus!); source.start(t, at); deck = { source, gain, from: t, at, long: buffer.duration, mood: m, name };
  }, () => { if (asked === name) asked = ""; next[m].n++; });
}
/** What fits right now. A stalker near you is not given away. In Heist the monster never is, so there the music only turns once he is in plain view (`sees`), and for the monster himself never. */
export function moodOf(m: Match | null, ear: Point, was: Mood, dt: number, sees: (q: Point) => boolean = () => false): Mood {
  if ((m?.mode !== "zombies" && m?.mode !== "heist") || (m.phase !== "play" && m.phase !== "results")) { busy = 0; return ""; } if (m.phase === "results") return "end";
  const reach = was === "fight" ? FAR : NEAR; let near = false; const look = (q: Point, more: number) => { if (Math.hypot(q.x - ear.x, q.z - ear.z) < reach + more) near = true; };
  m.pawns.forEach((q) => { if (q.hp > 0 && q.kind !== "stalker") look(q, q.kind === "giant" ? 10 : 0); }); m.players.forEach((q) => { if (q.monster && q.status === "up") m.mode === "zombies" ? look(q, 14) : sees(q) && look(q, 8); });
  busy = near ? HOLD : Math.max(0, busy - dt * (m.stage === "break" ? 3 : 1)); return busy ? "fight" : "calm";
}
/** Every frame, whatever is on screen. */
export function music(m: Match | null, ear: Point, dt: number, sees?: (q: Point) => boolean) {
  const out = output(); if (!out) return; const c = out.context as AudioContext; if (!bus) { bus = c.createGain(); bus.gain.value = settings.music; bus.connect(out); }
  const to = moodOf(m, ear, mood, dt, sees); const part = m?.mode === "heist" ? QUIET : 1; if (part !== level) { level = part; bus.gain.setTargetAtTime(settings.music * level, c.currentTime, 0.3); } if (!playing && (to === "calm" || to === "fight")) for (const k of ["calm", "fight"] as const) { next[k] = { n: Math.floor(Math.random() * TRACKS[k].length), at: 0 }; void load(c, TRACKS[k][next[k].n]).catch(() => {}); } // a new game: start somewhere new
  playing = to === "calm" || to === "fight";
  if (to !== mood) { if (deck && deck.mood !== "end") next[deck.mood].at = deck.at + c.currentTime - deck.from; mood = to; asked = ""; ended = false; next.end.at = 0; if (!to) return stop(c, 2.5); return begin(c, to, to === "fight" ? 1.2 : 4); }
  if (!mood || ended || asked) return; if (!deck || deck.mood !== mood) return begin(c, mood, 2);
  if (deck.at + c.currentTime - deck.from > deck.long - LAP) { if (mood === "end") { ended = true; return; } next[mood] = { n: next[mood].n + 1, at: 0 }; begin(c, mood, LAP); }
}
export const nowPlaying = () => (deck ? { mood: deck.mood, name: deck.name, at: deck.at + bus!.context.currentTime - deck.from } : null);
