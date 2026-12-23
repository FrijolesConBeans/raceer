# Graph Report - raceer  (2026-12-23)

## Corpus Check
- 44 files · ~41,930 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: .glb 5, (none) 1)

## Summary
- 436 nodes · 784 edges · 18 communities (15 shown, 3 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 52 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `fb20e205`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- main.js
- physics.js
- world.js
- cars.js
- instruments
- buildHouston
- check.mjs
- README.md
- cockpit.mjs
- createGarage
- race.js
- vercel.json
- fix-houston-data.mjs
- Dusk Rally · Houston at night
- Houston map notes (commit 267dea8)
- inspect/README.md
- ghost.js

## God Nodes (most connected - your core abstractions)
1. `frame()` - 20 edges
2. `stepCar()` - 19 edges
3. `buildHouston()` - 18 edges
4. `createCar()` - 15 edges
5. `buildWorld()` - 15 edges
6. `instruments()` - 14 edges
7. `spawn()` - 12 edges
8. `toMenu()` - 12 edges
9. `startStage()` - 11 edges
10. `createTrack()` - 10 edges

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

## Communities (18 total, 3 thin omitted)

### Community 0 - "main.js"
Cohesion: 0.06
Nodes (71): poseCar(), adaptResolution(), adMs, applyPose(), backToRoam(), begin(), buildRaceMarkers(), camera (+63 more)

### Community 1 - "physics.js"
Cohesion: 0.07
Nodes (38): createInput(), EDGE, KEYS, fps(), C5_BRAKE_DEFAULT, CARS, clamp(), collide() (+30 more)

### Community 2 - "world.js"
Cohesion: 0.10
Nodes (27): addForest(), add(), tree(), catmull(), createTrack(), heightAt(), nearest(), normalAt() (+19 more)

### Community 3 - "cars.js"
Cohesion: 0.08
Nodes (26): buildC5Cabin(), C5_EYE, C5_SIDE, buildCabin(), canvasTex(), DIALS, EYE, leatherTex() (+18 more)

### Community 4 - "instruments"
Cohesion: 0.09
Nodes (20): cityMap(), createHud(), cycle(), display(), hud, delta(), esc(), formatTime() (+12 more)

### Community 5 - "buildHouston"
Cohesion: 0.18
Nodes (14): landmarks(), buildHouston(), atlas(), box(), canvas(), fill(), glow(), quad() (+6 more)

### Community 6 - "check.mjs"
Cohesion: 0.09
Nodes (24): adj, bb, bbox(), centroid(), comp, comps, cross(), dupSeen (+16 more)

### Community 7 - "README.md"
Cohesion: 0.10
Nodes (12): createCircuit(), contain(), nearest(), layout(), route, createNet(), fakeRoom(), use() (+4 more)

### Community 8 - "cockpit.mjs"
Cohesion: 0.12
Nodes (9): buf, cab, display, Dummy, glb, pivots, src, view (+1 more)

### Community 9 - "createGarage"
Cohesion: 0.38
Nodes (4): createGarage(), add(), box(), chest()

### Community 10 - "race.js"
Cohesion: 0.10
Nodes (16): createHouston(), closest(), contain(), nearest(), push(), recovery(), createAI(), createCityRace() (+8 more)

### Community 12 - "fix-houston-data.mjs"
Cohesion: 0.07
Nodes (27): addRoad(), at, bbox(), clean(), clipHalf(), cross(), data, degree() (+19 more)

### Community 13 - "Dusk Rally · Houston at night"
Cohesion: 0.40
Nodes (4): Credits and data, Dusk Rally · Houston at night, Map, Source

### Community 15 - "Houston map notes (commit 267dea8)"
Cohesion: 0.33
Nodes (5): HIGH, Houston map notes (commit 267dea8), LOW, MEDIUM, Not checked

### Community 18 - "ghost.js"
Cohesion: 0.33
Nodes (9): createRecorder(), decodeGhost(), encodeGhost(), fromEuler(), lerp(), nlerp(), pose(), sampleGhost() (+1 more)

## Knowledge Gaps
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `buildHouston()` connect `buildHouston` to `main.js`?**
  _High betweenness centrality (0.066) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `frame()` (e.g. with `main.js` and `car()`) actually correct?**
  _`frame()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.js` be split into smaller, more focused modules?**
  _Cohesion score 0.05745814307458143 - nodes in this community are weakly interconnected._
- **Why does `createHud()` connect `instruments` to `main.js`?**
  _High betweenness centrality (0.065) - this node is a cross-community bridge._
- **Should `physics.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07142857142857142 - nodes in this community are weakly interconnected._
- **Should `world.js` be split into smaller, more focused modules?**
  _Cohesion score 0.10252100840336134 - nodes in this community are weakly interconnected._
- **Should `cars.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07557354925775979 - nodes in this community are weakly interconnected._