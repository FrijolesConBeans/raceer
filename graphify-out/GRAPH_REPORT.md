# Graph Report - raceer  (2026-12-21)

## Corpus Check
- 26 files · ~22,394 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 1 file(s) not represented in the graph (top: (none) 1)

## Summary
- 258 nodes · 530 edges · 11 communities (10 shown, 1 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 35 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- main.js
- physics.js
- world.js
- cars.js
- hud
- instruments
- buildC5Cabin
- ghost.js
- createCircuit
- createGarage
- buildPark

## God Nodes (most connected - your core abstractions)
1. `frame()` - 19 edges
2. `stepCar()` - 18 edges
3. `buildWorld()` - 15 edges
4. `createCar()` - 14 edges
5. `instruments()` - 13 edges
6. `buildC5Cabin()` - 12 edges
7. `spawn()` - 12 edges
8. `toMenu()` - 10 edges
9. `createTrack()` - 10 edges
10. `buildCar()` - 9 edges

## Surprising Connections (you probably didn't know these)
- `Find your way around` --references--> `frame()`  [INFERRED]
  README.md → js/main.js
- `Find your way around` --references--> `stepCar()`  [INFERRED]
  README.md → js/physics.js
- `simulate()` --calls--> `createInput()`  [EXTRACTED]
  tests/countersteer.mjs → js/input.js
- `drive()` --calls--> `createInput()`  [EXTRACTED]
  tests/gamepad.mjs → js/input.js
- `drive()` --calls--> `createInput()`  [EXTRACTED]
  tests/linked-drift.mjs → js/input.js

## Import Cycles
- None detected.

## Communities (11 total, 1 thin omitted)

### Community 0 - "main.js"
Cohesion: 0.07
Nodes (57): hasModel(), poseCar(), applyPose(), begin(), camera, car(), CAR_INFO, courses (+49 more)

### Community 1 - "physics.js"
Cohesion: 0.08
Nodes (35): createInput(), EDGE, KEYS, fps(), C5_BRAKE_DEFAULT, CARS, clamp(), collide() (+27 more)

### Community 2 - "world.js"
Cohesion: 0.08
Nodes (29): createCameraRig(), rig, addForest(), add(), tree(), catmull(), createTrack(), heightAt() (+21 more)

### Community 3 - "cars.js"
Cohesion: 0.09
Nodes (23): C5_EYE, buildCabin(), canvasTex(), DIALS, EYE, leatherTex(), notesTex(), polaroidTex() (+15 more)

### Community 4 - "hud"
Cohesion: 0.19
Nodes (7): createHud(), cycle(), display(), hud, delta(), esc(), formatTime()

### Community 5 - "instruments"
Cohesion: 0.20
Nodes (12): clamp(), distance(), icon(), icons, instruments(), displaySpeed(), drawMap(), notes() (+4 more)

### Community 6 - "buildC5Cabin"
Cohesion: 0.42
Nodes (9): buildC5Cabin(), add(), box(), dial(), dialFace(), mat(), panel(), ring() (+1 more)

### Community 7 - "ghost.js"
Cohesion: 0.33
Nodes (9): createRecorder(), decodeGhost(), encodeGhost(), fromEuler(), lerp(), nlerp(), pose(), sampleGhost() (+1 more)

### Community 8 - "createCircuit"
Cohesion: 0.28
Nodes (5): createCircuit(), contain(), nearest(), layout(), route

### Community 9 - "createGarage"
Cohesion: 0.38
Nodes (4): createGarage(), add(), box(), chest()

## Knowledge Gaps
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `createHud()` connect `hud` to `main.js`, `instruments`?**
  _High betweenness centrality (0.106) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `frame()` (e.g. with `main.js` and `car()`) actually correct?**
  _`frame()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06896551724137931 - nodes in this community are weakly interconnected._
- **Why does `buildWorld()` connect `world.js` to `main.js`?**
  _High betweenness centrality (0.071) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `instruments()` (e.g. with `setRivals()` and `setView()`) actually correct?**
  _`instruments()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `physics.js` be split into smaller, more focused modules?**
  _Cohesion score 0.0815686274509804 - nodes in this community are weakly interconnected._
- **Why does `instruments()` connect `instruments` to `hud`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._