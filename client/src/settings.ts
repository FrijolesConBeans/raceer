// Player settings, kept in this browser, and the card that changes them. Every control is a plain button so a controller can reach it.
import { icon } from "./icons.ts";
import { INK_NAME, MARK_NAME, OPTIC_NAME } from "./sightnames.ts";
import { nudge, STOCK, stockWords, type Stock } from "./stock.ts";

export type Settings = Stock & {
  sensitivity: number; // multiplies look speed, 0.25 to 3
  assist: boolean; // controller aim assist
  invert: boolean; // look up and down the other way
  camera: "off" | "light" | "full"; // strength of the camcorder effect
  quality: "auto" | "sharp" | "fast";
  calm: boolean; // less motion
  volume: number; // 0 to 1
  music: number; // 0 to 1, on top of the volume
  vrTurn: "snap" | "smooth"; vrHand: "right" | "left"; // the hand that holds the gun
  vrSight: string; vrMark: string; vrInk: string; // the sight on every gun in the headset, the shape of its mark and its color
};
const KEY = "below.settings";
export const settings: Settings = { sensitivity: 1, assist: true, invert: false, camera: "full", quality: "auto", calm: matchMedia("(prefers-reduced-motion: reduce)").matches, volume: 0.9, music: 0.8, vrTurn: "snap", vrHand: "right", vrSight: "dot", vrMark: "dot", vrInk: "red", stockUp: 0, stockSide: 0, stockOut: 0, stockTilt: 0, stockAngle: 0, stockRoll: 0 };
// Storage can be blocked (private windows, school machines); the defaults still work
try { const old = JSON.parse(localStorage.getItem(KEY) ?? "{}"); for (const k of Object.keys(settings) as (keyof Settings)[]) if (typeof old[k] === typeof settings[k]) (settings as Record<string, unknown>)[k] = old[k]; } catch {}

const listeners: ((s: Settings) => void)[] = [];
/** fn runs now and after every change. */
export function onSettings(fn: (s: Settings) => void) { listeners.push(fn); fn(settings); }
/** Changes one from somewhere other than this card, and keeps it. */
export function change<K extends keyof Settings>(k: K, v: Settings[K]) { settings[k] = v; save(); draw(); }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {}
  document.body.classList.toggle("calm", settings.calm);
  listeners.forEach((f) => f(settings));
}

const box = document.getElementById("settings")!, volume = document.getElementById("volume") as HTMLInputElement | null;
type Choice = [label: string, on: () => boolean, apply: () => void];
type Row = [name: string, choices: Choice[], value?: () => string, vr?: boolean];
const step = (k: "sensitivity" | "volume" | "music", by: number, lo: number, hi: number) => () => { settings[k] = Math.round(Math.max(lo, Math.min(hi, settings[k] + by)) * 100) / 100; };
const pick = <K extends "assist" | "invert" | "camera" | "quality" | "calm" | "vrTurn" | "vrHand" | "vrSight" | "vrMark" | "vrInk">(k: K, label: string, v: Settings[K]): Choice => [label, () => settings[k] === v, () => { settings[k] = v; }];
const ROWS: Row[] = [
  ["Look sensitivity", [["minus", () => false, step("sensitivity", -0.25, 0.25, 3)], ["plus", () => false, step("sensitivity", 0.25, 0.25, 3)]], () => `${Math.round(settings.sensitivity * 100)}%`],
  ["Controller aim assist", [pick("assist", "Off", false), pick("assist", "On", true)]],
  ["Invert look", [pick("invert", "Off", false), pick("invert", "On", true)]],
  ["Camera effect", [pick("camera", "Off", "off"), pick("camera", "Light", "light"), pick("camera", "Full", "full")]],
  ["Picture quality", [pick("quality", "Auto", "auto"), pick("quality", "Sharp", "sharp"), pick("quality", "Fast", "fast")]],
  ["Reduce motion", [pick("calm", "Off", false), pick("calm", "On", true)]],
  ["Volume", [["minus", () => false, step("volume", -0.1, 0, 1)], ["plus", () => false, step("volume", 0.1, 0, 1)]], () => `${Math.round(settings.volume * 100)}%`],
  ["Music", [["minus", () => false, step("music", -0.1, 0, 1)], ["plus", () => false, step("music", 0.1, 0, 1)]], () => `${Math.round(settings.music * 100)}%`],
  // Only shown where there is a headset. The same numbers can be set inside it, with the gun in your hands
  ["VR turning", [pick("vrTurn", "Snap", "snap"), pick("vrTurn", "Smooth", "smooth")], undefined, true],
  ["VR gun hand", [pick("vrHand", "Right", "right"), pick("vrHand", "Left", "left")], undefined, true],
  ["VR sight", Object.entries(OPTIC_NAME).map(([k, n]) => pick("vrSight", n, k)), undefined, true],
  ["VR sight mark", Object.entries(MARK_NAME).map(([k, n]) => pick("vrMark", n, k)), undefined, true],
  ["VR mark color", Object.entries(INK_NAME).map(([k, n]) => pick("vrInk", n, k)), undefined, true],
  ...STOCK.map(({ key, name }): Row => [`Gunstock: ${name.toLowerCase()}`, [["minus", () => false, () => { settings[key] = nudge(key, settings[key], -1); }], ["plus", () => false, () => { settings[key] = nudge(key, settings[key], 1); }]], () => stockWords(key, settings[key]), true]),
  ["Gunstock", [["Reset", () => false, () => { for (const { key } of STOCK) settings[key] = 0; }]], undefined, true],
];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) => Object.assign(document.createElement(tag), props);
const card = el("div", { className: "card" }), updates: (() => void)[] = [];
const draw = () => updates.forEach((u) => u());
const close = el("button", { type: "button", className: "close", ariaLabel: "Close settings", innerHTML: icon("close"), onclick: () => closeSettings() });
card.append(el("h2", { textContent: "Settings" }), close);
for (const [name, choices, value, vr] of ROWS) {
  const row = el("div", { className: vr ? "row vr" : "row", role: "group", ariaLabel: name }), set = el("div", { className: "set" }), out = value ? el("output") : null;
  choices.forEach(([label, on, apply], i) => {
    const stepper = label === "minus" || label === "plus";
    const b = el("button", { type: "button", onclick: () => { apply(); save(); draw(); if (name === "Volume" && volume) { volume.value = String(settings.volume); volume.dispatchEvent(new Event("input")); } } });
    if (stepper) { b.innerHTML = icon(label); b.ariaLabel = `${label === "plus" ? "Raise" : "Lower"} ${name.toLowerCase()}`; } else { b.textContent = label; updates.push(() => { b.ariaPressed = String(on()); }); }
    set.append(b); if (out && i === 0) set.append(out);
  });
  if (out) updates.push(() => { out.textContent = value!(); });
  row.append(el("span", { textContent: name }), set); card.append(row);
}
box.append(card);

export const isSettingsOpen = () => !box.hidden;
const escape = (e: KeyboardEvent) => { if (e.code !== "Escape") return; e.preventDefault(); e.stopImmediatePropagation(); closeSettings(); };
export function openSettings() {
  box.hidden = false; box.parentElement!.classList.add("setting"); draw(); addEventListener("keydown", escape, true); close.focus({ preventScroll: true });
}
export function closeSettings() {
  if (box.hidden) return;
  box.hidden = true; box.parentElement!.classList.remove("setting"); removeEventListener("keydown", escape, true);
  dispatchEvent(new Event("resize")); // the board measures the page again now it can be seen
}

// The board's own volume slider and this card are the same setting
if (volume) { volume.value = String(settings.volume); volume.addEventListener("input", () => { if (settings.volume !== Number(volume.value)) { settings.volume = Number(volume.value); save(); draw(); } }); }
document.body.classList.toggle("calm", settings.calm);
