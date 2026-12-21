# Graph Report - raceer  (2026-12-21)

## Corpus Check
- 30 files · ~45,807 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 1, .glb 1)

## Summary
- 264 nodes · 538 edges · 12 communities (10 shown, 2 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 36 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e91e11c7`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- main.js
- physics.js
- world.js
- cars.js
- hud
- instruments
- buildC5Cabin
- ghost.js
- camera.js
- createGarage
- net.js
- vercel.json

## God Nodes (most connected - your core abstractions)
1. `frame()` - 19 edges
2. `stepCar()` - 19 edges
3. `createCar()` - 15 edges
4. `buildWorld()` - 15 edges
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

## Communities (12 total, 2 thin omitted)

### Community 0 - "main.js"
Cohesion: 0.07
Nodes (57): hasModel(), poseCar(), applyPose(), begin(), camera, car(), CAR_INFO, courses (+49 more)

### Community 1 - "physics.js"
Cohesion: 0.06
Nodes (41): createCircuit(), contain(), nearest(), layout(), route, createInput(), EDGE, KEYS (+33 more)

### Community 2 - "world.js"
Cohesion: 0.10
Nodes (28): addForest(), add(), tree(), loadVenue(), catmull(), createTrack(), heightAt(), nearest() (+20 more)

### Community 3 - "cars.js"
Cohesion: 0.09
Nodes (21): C5_EYE, buildCabin(), canvasTex(), DIALS, EYE, leatherTex(), notesTex(), polaroidTex() (+13 more)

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

### Community 9 - "createGarage"
Cohesion: 0.47
Nodes (4): createGarage(), add(), box(), chest()

### Community 10 - "net.js"
Cohesion: 0.60
Nodes (3): createNet(), fakeRoom(), use()

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `createHud()` connect `hud` to `main.js`, `instruments`?**
  _High betweenness centrality (0.103) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `frame()` (e.g. with `main.js` and `car()`) actually correct?**
  _`frame()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06896551724137931 - nodes in this community are weakly interconnected._
- **Why does `buildWorld()` connect `world.js` to `main.js`?**
  _High betweenness centrality (0.069) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `instruments()` (e.g. with `setRivals()` and `setView()`) actually correct?**
  _`instruments()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `physics.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06246799795186892 - nodes in this community are weakly interconnected._
- **Why does `instruments()` connect `instruments` to `hud`?**
  _High betweenness centrality (0.068) - this node is a cross-community bridge._