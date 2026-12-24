# Dusk Rally plan

Shared plan for everyone working on this repo (Claude, ChatGPT/Codex, Gus). Read this and AGENTS.md before changing the game. Update the Status and Next sections when you finish something.

## Two modes, kept separate
The game opens on a launcher with two modes. Work on one must not change the other.

| | Rally | Houston free roam |
|---|---|---|
| Cars | 350Z, C5 | 350Z, C5, M4 GTS, SVJ Roadster |
| Venues | Desert, Momiji Pass, Akagi Park | Downtown Houston (night, fog, sodium lights) |
| Races | Timed stages, ghosts | Sprint and 3-lap circuit, started from markers in free roam (NFS style), 5 AI cars |
| Handling | Rally physics as approved (physics.js at 284a70c for gt/c5) | Street physics: pavement traction control, trigger = acceleration, SVJ steering |
| Grip / Drift | Not offered | One switch for every car, default Grip (localStorage `roamHandling`) |
| Brake sensitivity | C5 only, as before | Every car |
| Loading | Never downloads Houston code or M4/SVJ models | Houston code loads by dynamic `import()` only when chosen |

Physics contract: `stepCar(car, inp, ...)` reads `inp.mode` (`'rally'` or `'houston'`; undefined = rally), `inp.handling` (`'grip'` or `'drift'`, Houston only) and `inp.brakeSensitivity`. main.js sets them from the launcher. Houston-only behaviour must sit behind `inp.mode === 'houston'`.

Guard rails:
- `tests/modes.mjs` checks that gt and c5 in Rally match 284a70c exactly. If it fails, a Houston change leaked into Rally. Fix the gate, don't update the golden.
- New Houston features go in Houston-only modules or behind the mode flag. Rally files and Rally tests stay untouched unless Gus asks for a Rally change.
- Don't touch the M4 dash (it uses the 350Z cabin for now). The SVJ dash isn't finished, so no dash work there.

## Status (Dec 23, 2026)
Done and live on hobby.stavotests.com:
- Launcher, a garage per mode with car choice and Play, and pause > Change mode
- Per-mode loading: 1.69 MB before the launcher, down from 10.13 MB (about 0.5 s instead of 3.2 s of download on 25 Mbit; 1.8 s instead of 4.8 s to the menu in the headless check). Rally total is 7.2 MB, Houston 10.1 MB.
- Physics split by mode, Grip/Drift for all cars in Houston, brake sensitivity for all cars in Houston
- Track inspector merged (Shift+I in game, tools/inspect)
- Mode separation check: `node tools/inspect/modes.mjs`. Rally is picked by controller, and the check fails if Rally loads Houston files.
- Commerce Street, skyline, SVJ steering (ChatGPT PRs #1 and #2)

## Note for ChatGPT / Codex
The game now has two modes. Before you change anything:
1. Read this file and AGENTS.md.
2. Pick the mode your change belongs to. Houston work goes in the Houston modules (houston*.js, night.js, race.js, commerce*.js, skyline.js) or behind `inp.mode === 'houston'` in physics.js.
3. Run `node --test tests/*.mjs`, `node tools/inspect/geometry.mjs` and `node tools/inspect/modes.mjs`. Setup is in tools/inspect/README.md.
4. If tests/modes.mjs fails, a Houston change has leaked into Rally. Fix the gate, never the golden.
Work on a branch or PR. Gus approves what goes to main.

## Next
1. Houston open world with a Need for Speed feel, in specific spots of downtown first. Ask Gus which spots and what goes there (races, cops, shops, events) before building. Gus will test a lot, so use the inspector (`node tools/inspect/views.mjs houston <s>`) plus full-game runs for each change.
2. Gus tests both modes on a real controller.

## Decisions from Gus
- Ask him about open decisions instead of guessing.
- Push to main (which deploys live) only after he says yes.
- Smallest complete change. Optimize: don't load or run what a mode doesn't use.
