# Graph Report - raceer  (2026-12-21)

## Corpus Check
- 30 files · ~45,723 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 1, .glb 1)

## Summary
- 262 nodes · 532 edges · 11 communities (10 shown, 1 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 35 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `cb263f52`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- main.js
- physics.js
- world.js
- cars.js
- hud
- instruments
- createCircuit
- ghost.js
- ref_three
- README.md
- vercel.json

## God Nodes (most connected - your core abstractions)
1. `frame()` - 19 edges
2. `stepCar()` - 18 edges
3. `buildWorld()` - 15 edges
4. `createCar()` - 14 edges
5. `instruments()` - 13 edges
6. `spawn()` - 12 edges
7. `buildC5Cabin()` - 12 edges
8. `toMenu()` - 10 edges
9. `createTrack()` - 10 edges
10. `buildCar()` - 9 edges

## Surprising Connections (you probably didn't know these)
- `Find your way around` --references--> `stepCar()`  [INFERRED]
  README.md → js/physics.js
- `Find your way around` --references--> `frame()`  [INFERRED]
  README.md → js/main.js
- `braking()` --calls--> `createCar()`  [EXTRACTED]
  tests/braking.mjs → js/physics.js
- `simulate()` --calls--> `createCar()`  [EXTRACTED]
  tests/countersteer.mjs → js/physics.js
- `drive()` --calls--> `createCar()`  [EXTRACTED]
  tests/linked-drift.mjs → js/physics.js

## Import Cycles
- None detected.

## Communities (11 total, 1 thin omitted)

### Community 0 - "main.js"
Cohesion: 0.07
Nodes (57): hasModel(), poseCar(), applyPose(), begin(), camera, car(), CAR_INFO, courses (+49 more)

### Community 1 - "physics.js"
Cohesion: 0.08
Nodes (34): createInput(), EDGE, KEYS, fps(), C5_BRAKE_DEFAULT, CARS, clamp(), collide() (+26 more)

### Community 2 - "world.js"
Cohesion: 0.10
Nodes (28): addForest(), add(), tree(), loadVenue(), catmull(), createTrack(), heightAt(), nearest() (+20 more)

### Community 3 - "cars.js"
Cohesion: 0.10
Nodes (26): buildC5Cabin(), add(), box(), dial(), dialFace(), mat(), panel(), ring() (+18 more)

### Community 4 - "hud"
Cohesion: 0.19
Nodes (7): createHud(), cycle(), display(), hud, delta(), esc(), formatTime()

### Community 5 - "instruments"
Cohesion: 0.20
Nodes (12): clamp(), distance(), icon(), icons, instruments(), displaySpeed(), drawMap(), notes() (+4 more)

### Community 6 - "createCircuit"
Cohesion: 0.28
Nodes (5): createCircuit(), contain(), nearest(), layout(), route

### Community 7 - "ghost.js"
Cohesion: 0.33
Nodes (9): createRecorder(), decodeGhost(), encodeGhost(), fromEuler(), lerp(), nlerp(), pose(), sampleGhost() (+1 more)

### Community 9 - "ref_three"
Cohesion: 0.18
Nodes (6): createCameraRig(), rig, createGarage(), add(), box(), chest()

### Community 10 - "README.md"
Cohesion: 0.16
Nodes (7): createNet(), fakeRoom(), use(), buildPark(), Dusk Rally, Find your way around, Refresh the code map

## Knowledge Gaps
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `createHud()` connect `hud` to `main.js`, `instruments`?**
  _High betweenness centrality (0.104) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `frame()` (e.g. with `main.js` and `car()`) actually correct?**
  _`frame()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06896551724137931 - nodes in this community are weakly interconnected._
- **Why does `buildWorld()` connect `world.js` to `main.js`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `instruments()` (e.g. with `setRivals()` and `setView()`) actually correct?**
  _`instruments()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `physics.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07692307692307693 - nodes in this community are weakly interconnected._
- **Why does `instruments()` connect `instruments` to `hud`?**
  _High betweenness centrality (0.069) - this node is a cross-community bridge._