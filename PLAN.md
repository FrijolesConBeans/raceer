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
- Per-mode loading (about 1.7 MB before the launcher)
- Physics split by mode, Grip/Drift for all cars in Houston, brake sensitivity for all cars in Houston
- Track inspector merged (Shift+I in game, tools/inspect)
- Commerce Street, skyline, SVJ steering (ChatGPT PRs #1 and #2)

## Next
1. Add the Rally/Houston separation checks to the testing tool: a headless run that confirms Rally requests no Houston js or m4/svj glb, plus the launcher controller flow. Today these were only one-off checks.
2. Measure load time per mode against the old build (25 Mbit throttle).
3. Houston open world with a Need for Speed feel, in specific spots of downtown first. Gus will test a lot, so use the inspector (`node tools/inspect/views.mjs houston <s>`) plus full-game runs for each change.
4. Real-controller test by Gus in both modes.

## Decisions from Gus
- Ask him about open decisions instead of guessing.
- Push to main (which deploys live) only after he says yes.
- Smallest complete change. Optimize: don't load or run what a mode doesn't use.
