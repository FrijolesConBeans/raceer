# Dusk Rally plan

Shared plan for everyone working on this repo (Claude, ChatGPT/Codex, Gus). Read this and AGENTS.md before changing the game. Update the Status and Next sections when you finish something.

## Two modes, kept separate
The game opens on a launcher with two modes. Work on one must not change the other.

| | Rally | Houston free roam |
|---|---|---|
| Cars | 350Z, Kaze, C5 | 350Z, C5, M4 GTS, SVJ Roadster |
| Venues | Desert, Momiji Pass, Akagi Park, Akagi After Rain | Downtown Houston (night, fog, sodium lights) |
| Races | Timed stages, ghosts | 5 races drawn by Gus (js/race.js RACES, with optional start: [x, z] for where the grid goes): Houston Sprint, plus 3-lap Market Square, Downtown, Dallas Street and EaDo circuits. Drive into a flag marker and press X (or Enter) to start; a loading card shows while race cars load. 5 AI cars |
| Handling | Rally physics as approved (physics.js at 284a70c for gt/c5) | js/street-physics.js: Realistic (default) or Arcade. Trigger = acceleration in both |
| Driving style | Not offered | Realistic / Arcade / Drift (localStorage `dr.roamStyle`). Drift is the earlier Houston drift in physics.js |
| Assists | Not offered | Traction control, stability control, ABS (Realistic only) |
| Brake sensitivity | C5 only, as before | Every car |
| Loading | Never downloads Houston code or M4/SVJ models | Houston code loads by dynamic `import()` only when chosen |

Physics contract: `stepCar(car, inp, ...)` reads `inp.mode` (`'rally'` or `'houston'`; undefined = rally), `inp.style` (`'realistic'`, `'arcade'` or `'drift'`, Houston only), `inp.assists` (`{tcs, stability, abs}`) and `inp.brakeSensitivity`. main.js sets them from the launcher. Houston-only behaviour must sit behind `inp.mode === 'houston'`.

Guard rails:
- `tests/modes.mjs` checks that gt and c5 in Rally match 284a70c exactly. If it fails, a Houston change leaked into Rally. Fix the gate, don't update the golden.
- New Houston features go in Houston-only modules or behind the mode flag. Rally files and Rally tests stay untouched unless Gus asks for a Rally change.
- Don't touch the M4 dash (it uses the 350Z cabin for now). The SVJ dash isn't finished, so no dash work there.

## Status (Dec 24, 2026)
Done and live on hobby.stavotests.com:
- Launcher, a garage per mode with car choice and Play, and pause > Change mode
- Per-mode loading: 1.69 MB before the launcher, down from 10.13 MB (about 0.5 s instead of 3.2 s of download on 25 Mbit; 1.8 s instead of 4.8 s to the menu in the headless check). Rally total is 7.2 MB, Houston 10.1 MB.
- Physics split by mode, Grip/Drift for all cars in Houston, brake sensitivity for all cars in Houston
- Track inspector merged (Shift+I in game, tools/inspect)
- Mode separation check: `node tools/inspect/modes.mjs`. Rally is picked by controller, and the check fails if Rally loads Houston files.
- Commerce Street, skyline, SVJ steering (ChatGPT PRs #1 and #2)
- 5 Houston races from Gus's drawings on the in-game map, snapped to real streets (each corner in RACES has an [x, z] hint). tests/race.mjs runs the AI on every race; geometry.mjs checks every race's barriers. Loading card while the race cars load.

- Houston garage: Bay 2 of the covered parking at Gus the Barber. SVJ dashboard cockpit (models/svj-dash.glb). Settings screen with tabs (hud.showControls).
- Race AI drives real physics cars (createAI in js/race.js), no longer cars on rails.

## Akagi After Rain and Kaze (Claude Opus 5.6)
A side-by-side for Gus to compare models. The originals are untouched.
- js/akagi-rain.js: the Akagi Park layout with its own sky, wet road, mist and lighting. The sky is painted once into a cube used for the backdrop, reflections and car shine. Tree shadows are baked once from the sun (needs a real renderer; geometry.mjs runs it without one).
- js/z350.js: 350Z physics used only on this track (main.js picks it when track.id is 'akagi2' and the car is not the C5). Everywhere else the 350Z drives as before. tests/z350.mjs measures it.
- js/z-coupe.js: Kaze, an original coupe modelled in code, no model file. It uses the 350Z's physics and wheel positions, and its own records.

## Being redone by Claude (check with Gus before editing)
Free-roam physics, race AI (it takes tight corners too slowly: it follows the street centre, not a racing line), settings screen, SVJ dash, Houston garage. Keep: Rally driving, the 5 race routes, the look of the map and cars.

## Note for ChatGPT / Codex
The game now has two modes. Before you change anything:
1. Read this file and AGENTS.md.
2. Pick the mode your change belongs to. Houston work goes in the Houston modules (houston*.js, night.js, race.js, commerce*.js, skyline.js) or behind `inp.mode === 'houston'` in physics.js.
3. To add or change a race, edit RACES in js/race.js (named corners with an [x, z] hint), then update the barrier counts in tools/inspect/geometry.mjs. Run `node --test tests/*.mjs`, `node tools/inspect/geometry.mjs` and `node tools/inspect/modes.mjs`. Setup is in tools/inspect/README.md.
4. If tests/modes.mjs fails, a Houston change has leaked into Rally. Fix the gate, never the golden.
Work on a branch or PR. Gus approves what goes to main.

## Next
1. Houston open world with a Need for Speed feel, in specific spots of downtown first. Ask Gus which spots and what goes there (races, cops, shops, events) before building. Gus will test a lot, so use the inspector (`node tools/inspect/views.mjs houston <s>`) plus full-game runs for each change.
2. Gus tests both modes on a real controller.

## Decisions from Gus
- Ask him about open decisions instead of guessing.
- Push to main (which deploys live) only after he says yes.
- Smallest complete change. Optimize: don't load or run what a mode doesn't use.
