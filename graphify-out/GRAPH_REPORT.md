# Graph Report - raceer  (2026-12-21)

## Corpus Check
- 38 files · ~49,454 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: .glb 2, (none) 1)

## Summary
- 316 nodes · 605 edges · 16 communities (13 shown, 3 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 38 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `969db5c8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- main.js
- physics.js
- world.js
- cars.js
- instruments
- buildHouston
- createCircuit
- ghost.js
- cockpit.mjs
- createGarage
- createHouston
- vercel.json
- rig
- Dusk Rally · Houston at night
- net.js
- buildPark

## God Nodes (most connected - your core abstractions)
1. `frame()` - 20 edges
2. `stepCar()` - 19 edges
3. `buildHouston()` - 18 edges
4. `createCar()` - 15 edges
5. `buildWorld()` - 15 edges
6. `instruments()` - 14 edges
7. `spawn()` - 12 edges
8. `toMenu()` - 10 edges
9. `createTrack()` - 10 edges
10. `buildCar()` - 9 edges

## Surprising Connections (you probably didn't know these)
- `Find your way around` --references--> `frame()`  [INFERRED]
  README.md → js/main.js
- `Find your way around` --references--> `stepCar()`  [INFERRED]
  README.md → js/physics.js
- `braking()` --calls--> `createCar()`  [EXTRACTED]
  tests/braking.mjs → js/physics.js
- `simulate()` --calls--> `createCar()`  [EXTRACTED]
  tests/countersteer.mjs → js/physics.js
- `drive()` --calls--> `createCar()`  [EXTRACTED]
  tests/linked-drift.mjs → js/physics.js

## Import Cycles
- None detected.

## Communities (16 total, 3 thin omitted)

### Community 0 - "main.js"
Cohesion: 0.06
Nodes (61): hasModel(), poseCar(), adaptResolution(), adMs, applyPose(), begin(), camera, car() (+53 more)

### Community 1 - "physics.js"
Cohesion: 0.07
Nodes (37): createInput(), EDGE, KEYS, C5_BRAKE_DEFAULT, CARS, clamp(), collide(), createCar() (+29 more)

### Community 2 - "world.js"
Cohesion: 0.08
Nodes (31): addForest(), add(), tree(), loadVenue(), catmull(), createTrack(), heightAt(), nearest() (+23 more)

### Community 3 - "cars.js"
Cohesion: 0.11
Nodes (19): buildC5Cabin(), C5_EYE, C5_SIDE, buildCabin(), canvasTex(), DIALS, EYE, leatherTex() (+11 more)

### Community 4 - "instruments"
Cohesion: 0.09
Nodes (20): cityMap(), createHud(), cycle(), display(), hud, delta(), esc(), formatTime() (+12 more)

### Community 5 - "buildHouston"
Cohesion: 0.18
Nodes (14): landmarks(), buildHouston(), atlas(), box(), canvas(), fill(), glow(), quad() (+6 more)

### Community 6 - "createCircuit"
Cohesion: 0.28
Nodes (5): createCircuit(), contain(), nearest(), layout(), route

### Community 7 - "ghost.js"
Cohesion: 0.33
Nodes (9): createRecorder(), decodeGhost(), encodeGhost(), fromEuler(), lerp(), nlerp(), pose(), sampleGhost() (+1 more)

### Community 8 - "cockpit.mjs"
Cohesion: 0.12
Nodes (8): buf, display, Dummy, glb, pivots, src, view, z

### Community 9 - "createGarage"
Cohesion: 0.38
Nodes (4): createGarage(), add(), box(), chest()

### Community 10 - "createHouston"
Cohesion: 0.43
Nodes (5): createHouston(), contain(), nearest(), push(), recovery()

### Community 13 - "Dusk Rally · Houston at night"
Cohesion: 0.40
Nodes (4): Credits and data, Dusk Rally · Houston at night, Map, Source

### Community 14 - "net.js"
Cohesion: 0.60
Nodes (3): createNet(), fakeRoom(), use()

## Knowledge Gaps
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `buildHouston()` connect `buildHouston` to `main.js`?**
  _High betweenness centrality (0.093) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `frame()` (e.g. with `main.js` and `car()`) actually correct?**
  _`frame()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.js` be split into smaller, more focused modules?**
  _Cohesion score 0.0629800307219662 - nodes in this community are weakly interconnected._
- **Why does `createHud()` connect `instruments` to `main.js`?**
  _High betweenness centrality (0.090) - this node is a cross-community bridge._
- **Should `physics.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07337662337662337 - nodes in this community are weakly interconnected._
- **Should `world.js` be split into smaller, more focused modules?**
  _Cohesion score 0.08362369337979095 - nodes in this community are weakly interconnected._
- **Should `cars.js` be split into smaller, more focused modules?**
  _Cohesion score 0.10582010582010581 - nodes in this community are weakly interconnected._