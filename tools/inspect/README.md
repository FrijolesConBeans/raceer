# Track inspector

Open `/inspect.html` on the game host, or press **Shift+I** while driving to open the current location and heading in a new tab. A solo drive pauses. Use Escape to resume back in the game tab. This tool loads the same world builders and race decorations as the game. It omits cars, networking, records and menus.

Use the course menu, distance slider or jump list. Drag horizontally to turn. Left and right arrows move 10 m, Shift plus an arrow moves 1 m, Home resets the view angle. Switch between driver eye, chase and overhead. **Copy link** preserves the view. A pinned location returns to the route when you move along it.

- `inspect.html?course=hsprint&s=2230&camera=top&lines=1` shows the approach to Lamar.
- `inspect.html?course=hcircuit&s=815&camera=driver` approaches McKinney.
- `inspect.html?course=momiji&s=1054&camera=chase` approaches the previously covered road.
- Other course keys are `akagi`, `rally`, and `houston`. Houston free roam offers street segments and landmark jumps, with visual review only. The free roam slider follows the segment list and can jump between disconnected streets.

## Repeatable checks

Use Node 24 from the repository root. The browser inspector works without installing any development packages on the server. For local automation, install the dependencies once in the tool directory.

```sh
npm install --prefix tools/inspect --no-save --no-package-lock three@0.170.0 playwright
npx --prefix tools/inspect playwright install chromium
node --test tests/*.mjs
node tools/inspect/geometry.mjs
node tools/inspect/views.mjs hsprint 2230
node tools/inspect/views.mjs momiji 1068 chase
node tools/inspect/modes.mjs
```

`modes.mjs` checks that Rally and Houston free roam stay separate in the real game. It boots to the launcher, then plays Rally (picked with a fake controller's A button) and Houston for about 3 s each in fresh pages, and lists every file each run requested. It exits nonzero if Rally or the launcher fetch Houston code or the M4/SVJ models, if Houston never loads, or if any run logs a console error. Each JSON line also reports megabytes before the launcher and an estimate for a 25 Mbit connection. `node tools/inspect/modes.mjs boot` measures only the boot, and `ROOT=<folder>` runs it on another checkout to compare builds.

The geometry check needs only Three.js. It builds the real meshes with texture painting stubbed out, prints one JSON record per course, and exits nonzero on findings. Race checks measure the orientation, street coverage and clearance of the transformed boards against the same corridor used by collision response. The orange boards are visual markers. The cyan overlay joins sampled left and right limits, so sharp corners are approximate. Rally overlays show road edges. Akagi shows car limits. Road checks compare the highest tagged terrain and road triangles at 11 offsets about every 2 m. They can miss small objects, untagged meshes or problems between samples. Negative maxRise means terrain stayed below the surface in metres.

The views command intercepts requests locally in Playwright, uses the installed Three.js and needs no running server. Set CHROME_PATH for an existing Chromium executable. Without arguments it visits all six courses. Each run saves JPEG views and a JSON report with relative links under `tools/inspect/out/views/`. Inspect the images yourself. A successful render alone does not detect visual defects.

In a browser test wait for `window.trackInspector`. Read `.report` for findings, `.targets` for jump locations, or call `.go(1068, 'driver', 0)` with metres, camera and relative yaw in degrees. It renders and returns the coordinates and link. Failing sections also appear at the top of the jump list.

---

## Legacy Houston map inspector (requires an external probe)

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
