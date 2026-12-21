# Houston map inspector

Plain Node scripts. Does not touch the game code. Output goes to `out/`.

Run from the repo root (`/home/claude/raceer-inspect`):

    node tools/inspect/check.mjs                 # data checks, no browser, ~1 s -> out/data-checks.json
    node /home/claude/bench/serve.mjs "$PWD" 8140 &   # serve the game (injects window.__probe)
    node tools/inspect/render.mjs                # all renders + scene checks, ~1.5 min
    node tools/inspect/render.mjs overview       # or any of: overview tiles street aerial scene
    LIMIT=5 node tools/inspect/render.mjs street # cap number of shots per mode
    PORT=8140 node ...                           # override server port

Needs `playwright-core` at /opt/npm-tools/node_modules and /usr/bin/google-chrome (software GL).

Outputs in `out/`:
- `overview/` top-down orthographic, whole map (fog off, brightened x2.4, lamp halos hidden)
- `tiles/` 81 top-down 200 m tiles at 1000 px, named by row/col and world x,z of the tile corner
- `street/` driver-eye (1.1 m, 72 deg, headlight on) shots; name = `street_<junction|segment>_<street>_x<X>_z<Z>.jpg`, `index.json` has the camera data
- `aerial/` hand-placed views of landmarks, skyline, bayou, freeway
- `data-checks.json`, `scene-checks.json`, `render-errors.json`
- `MAP-NOTES.md` ranked findings (written by hand from the above)

How render.mjs works: loads `?course=houston`, calls `__game.start()`, stubs `requestAnimationFrame` to freeze the game, hides the car, then drives `__probe.renderer` with its own cameras. Overview mode patches the ground shader fog term in memory only (restored after each shot).
