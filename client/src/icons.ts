// Every small drawing on screen. Icons share one 2px stroke on a 24 grid; guns are flat side views.
const I: Record<string, string> = {
  health: "M9 4h6v5h5v6h-5v5H9v-5H4V9h5Z", shield: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6Z", vest: "M8 3 4 6l2 4v11h12V10l2-4-4-3c-1 4-7 4-8 0Z",
  bandage: "M4 14 14 4l6 6-10 10ZM9 9l6 6", medkit: "M3 8h18v12H3ZM9 8V5h6v3M12 11v6M9 14h6", bag: "M5 9h14l1 12H4ZM9 9a3 4 0 0 1 6 0",
  flash: "M9 9h6v12H9ZM10 9V6h4v3M14 6h3l1 6M4 6l3 2M3 12h3", smoke: "M8 10h8v11H8ZM10 10V7h4v3M5 6a2 2 0 0 1 3-2a3 3 0 0 1 5 0",
  lockpick: "M3 17h11l3-3 3 1M3 21h7v-4M3 13l3 4", sensor: "M8 15h8v6H8ZM12 15v-3M8 9a5 5 0 0 1 8 0M5 6a9 9 0 0 1 14 0",
  ammo: "M7 21V9c0-3 1-5 2-6 1 1 2 3 2 6v12ZM14 21V9c0-3 1-5 2-6 1 1 2 3 2 6v12Z", card: "M3 6h18v12H3ZM3 10h18M6 14h4",
  watch: "M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M9 8V3h6v5M9 16v5h6v-5M12 10v2h2", phone: "M7 3h10v18H7ZM11 18h2", chain: "M4 5c0 8 4 12 8 12s8-4 8-12M10 19a2 2 0 1 0 4 0a2 2 0 1 0-4 0", ring: "M6 15a6 6 0 1 0 12 0a6 6 0 1 0-12 0M9 6l3-3 3 3-3 3Z",
  laptop: "M5 5h14v11H5ZM2 19h20", bar: "M3 18l3-9h12l3 9ZM9 12h6", papers: "M6 3h9l4 4v14H6ZM14 3v5h5M9 12h7M9 16h7", artifact: "M9 3h6M10 3v4c-5 3-5 9-2 12h8c3-3 3-9-2-12V3M8 21h8M7 12h10",
  gem: "M7 4h10l4 6-9 11-9-11ZM3 10h18M9 10l3 11 3-11", intel: "M3 6h7l2 3h9v11H3ZM12 12v3M12 17v.1", tech: "M7 7h10v10H7ZM10 10h4v4h-4ZM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4", classified: "M4 8l8-5 8 5v9l-8 4-8-4ZM4 8l8 4 8-4M12 12v9",
  person: "M9 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0M5 21c0-10 14-10 14 0", close: "M6 6l12 12M18 6 6 18", check: "M5 13l5 5 9-11", up: "M6 15l6-6 6 6", down: "M6 9l6 6 6-6", minus: "M5 12h14", plus: "M5 12h14M12 5v14",
  fire: "M12 3v5M12 16v5M3 12h5M16 12h5M11 12h2", aim: "M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 2v7M12 15v7M2 12h7M15 12h7", reload: "M19 12a7 7 0 1 1-3-6M16 2v5h-5", swap: "M4 8h15l-4-4M20 16H5l4 4",
  use: "M8 12V6a1.5 1.5 0 0 1 3 0v5V4.5a1.5 1.5 0 0 1 3 0V11V6a1.5 1.5 0 0 1 3 0v9c0 4-2 6-5 6-4 0-5-3-8-8 1-2 3-1 4 1", crouch: "M11 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13 9l-4 5h6v7M9 14l-3 7", light: "M3 9h8l4-3v12l-4-3H3ZM18 9l3-2M18 12h4M18 15l3 2", menu: "M4 7h16M4 12h16M4 17h16",
  barricade: "M3 7h18v4H3ZM3 14h18v4H3ZM6 3v18M18 3v18", jammer: "M9 11h6v10H9ZM12 11V7M7 7a7 7 0 0 1 10 0M4 4l16 16", workbench: "M2 9h20v3H2ZM5 12v9M19 12v9M8 9V5h5v4",
  charge: "M3 6l7 6-7 6M11 6l7 6-7 6M21 4v16", ambush: "M4 3h16M12 7v11M7 13l5 5 5-5", echo: "M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0M7 8a6 6 0 0 0 0 8M17 8a6 6 0 0 1 0 8M4 5a10 10 0 0 0 0 14M20 5a10 10 0 0 1 0 14",
  mimic: "M4 5h16v11H9l-5 4ZM9 11h.1M12 11h.1M15 11h.1", stalker: "M4 9h4l5-4v14l-5-4H4ZM16 9l5 6M21 9l-5 6", blackout: "M9 17h6M10 21h4M9 17c-6-5-3-14 3-14s9 9 3 14M3 3l18 18", roar: "M4 4l5 8-5 8M12 7a7 7 0 0 1 0 10M16 4a11 11 0 0 1 0 16", static: "M3 12h3l2-7 4 14 3-10 2 3h4",
  claw: "M5 4c5 4 7 10 7 16M11 3c5 4 7 9 7 15M3 10c3 2 5 6 5 10", lunge: "M3 12h12M10 6l6 6-6 6M20 5v14", mute: "M4 9h4l5-4v14l-5-4H4ZM16 9l5 6M21 9l-5 6", fly: "M2 8c5 0 8 2 10 6 2-4 5-6 10-6-1 6-5 9-10 9S3 14 2 8Z",
};
const svg = (box: string, cls: string, inner: string) => `<svg class="${cls}" viewBox="${box}" aria-hidden="true">${inner}</svg>`;
/** Each line is drawn twice, a wide dark one under the white one, so it reads on bright concrete without a filter. */
export const icon = (name: string) => { const d = I[name] ?? I.bag; return svg("0 0 24 24", "ic", `<path class="u" d="${d}"/><path d="${d}"/>`); };

const G: Record<string, string> = {
  pistol: "M16 7h30v6H33l-1 3h-4l-1-3h-2l-3 9h-7l3-9-2-1V8Z",
  heavy: "M12 5h38v3h2v5H35l-1 4h-6l-1-4h-2l-3 10h-9l3-11-3-2V6Z",
  revolver: "M30 8h26v4H36v3h-3l-2 3h-4l-2-3-3 8h-8l4-10-3-2 3-4 4 1h2V7h10v1ZM52 6h3v2h-3Z",
  smg: "M8 8h36v2h9v3h-9v2H32l1 8h-5l-1-8h-4l-2 6h-6l2-7H9l-4 4H3V9Z",
  pump: "M2 9l13-1 4-1h41v3H34v1h16v4H33v-2h-7l-1 3h-4v-3l-6 1-12 4Z",
  double: "M2 11l15-4h45v2H30v1h32v2H31l-4 3h-3l-2 3h-3v-4l-4 1-11 6H2Z",
  rifle: "M2 8h13l3-3h9v2h15V5h2v3h9v1h9v2H42v3H34l3 8h-6l-3-8h-3l-2 6h-5l2-7h-5L4 17H2Z",
  hunting: "M2 12l13-4h7V6h-1V3h19v3h-2v2h24v2H39v3H27l-2 3h-4v-3l-6 1-11 5H2Z",
};
export const gun = (kind: string) => svg("0 0 64 28", "gun", G[kind] ? `<path d="${G[kind]}"/>` : "");
