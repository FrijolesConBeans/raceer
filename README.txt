DUSK RALLY

Play online: https://hobby.stavotests.com

How to play on your computer
1. Unzip this folder.
2. Open a terminal in the folder and run:  python -m http.server 8000
3. Open http://localhost:8000 in Chrome.
(Double-clicking index.html won't work. Browsers block game files opened straight from disk.)

Controls
W / S or arrows   throttle / brake (hold S when stopped to reverse)
A / D             steer
Space             handbrake
C (or Y on a gamepad)  switch between cockpit and chase view; chase view also shows the stage map and corner call-outs
R                 reset car onto the road
Esc               pause
A gamepad works too.

Notes
- The game loads three.js from the internet (cdn.jsdelivr.net), so you need to be online.
- Multiplayer and the online leaderboard only work on the Claude artifact page. Time trial and your own ghosts work anywhere.
- Badges and car-maker names have been removed from the car and cockpit models.

Files
index.html             start page
js/                    game code (physics, track, world, cars, cockpit, HUD + instruments, ghosts, multiplayer)
models/car.json        the car model
models/cabin.json      the cockpit model (converted from Gus's cockpit .glb; needles and wheel are animated in js/cabin.js)
tools/build_cabin_blender.py  Blender script for the earlier Claude-built dash (not used now)
tests/                 physics, track, ghost and HUD tests (run with: node tests/physics.test.mjs)
plan.md                build plan and conventions
graph.html             code map: open in a browser to explore how the code connects
GRAPH_REPORT.md        code map summary
