# Graph Report - raceer  (2026-12-21)

## Corpus Check
- 43 files · ~58,954 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: .glb 2, (none) 1)

## Summary
- 394 nodes · 708 edges · 17 communities (15 shown, 2 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 41 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8b48c56a`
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
- ghost.js
- cockpit.mjs
- createGarage
- createHouston
- vercel.json
- fix-houston-data.mjs
- Dusk Rally · Houston at night
- net.js
- Houston map notes (commit 267dea8)
- inspect/README.md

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
- `simulate()` --calls--> `createInput()`  [EXTRACTED]
  tests/countersteer.mjs → js/input.js
- `drive()` --calls--> `createInput()`  [EXTRACTED]
  tests/linked-drift.mjs → js/input.js
- `braking()` --calls--> `createCar()`  [EXTRACTED]
  tests/braking.mjs → js/physics.js

## Import Cycles
- None detected.

## Communities (17 total, 2 thin omitted)

### Community 0 - "main.js"
Cohesion: 0.06
Nodes (63): hasModel(), poseCar(), decodeGhost(), encodeGhost(), adaptResolution(), adMs, applyPose(), begin() (+55 more)

### Community 1 - "physics.js"
Cohesion: 0.06
Nodes (43): createCircuit(), contain(), nearest(), layout(), route, createInput(), EDGE, KEYS (+35 more)

### Community 2 - "world.js"
Cohesion: 0.10
Nodes (27): addForest(), add(), tree(), catmull(), createTrack(), heightAt(), nearest(), normalAt() (+19 more)

### Community 3 - "cars.js"
Cohesion: 0.07
Nodes (25): buildC5Cabin(), C5_EYE, C5_SIDE, buildCabin(), canvasTex(), DIALS, EYE, leatherTex() (+17 more)

### Community 4 - "instruments"
Cohesion: 0.09
Nodes (20): cityMap(), createHud(), cycle(), display(), hud, delta(), esc(), formatTime() (+12 more)

### Community 5 - "buildHouston"
Cohesion: 0.18
Nodes (14): landmarks(), buildHouston(), atlas(), box(), canvas(), fill(), glow(), quad() (+6 more)

### Community 6 - "check.mjs"
Cohesion: 0.09
Nodes (24): adj, bb, bbox(), centroid(), comp, comps, cross(), dupSeen (+16 more)

### Community 7 - "ghost.js"
Cohesion: 0.46
Nodes (7): createRecorder(), fromEuler(), lerp(), nlerp(), pose(), sampleGhost(), toEuler()

### Community 8 - "cockpit.mjs"
Cohesion: 0.06
Nodes (14): buf, display, Dummy, glb, pivots, src, view, z (+6 more)

### Community 9 - "createGarage"
Cohesion: 0.38
Nodes (4): createGarage(), add(), box(), chest()

### Community 10 - "createHouston"
Cohesion: 0.43
Nodes (5): createHouston(), contain(), nearest(), push(), recovery()

### Community 12 - "fix-houston-data.mjs"
Cohesion: 0.12
Nodes (21): addRoad(), at, bbox(), clean(), clipHalf(), cross(), data, degree() (+13 more)

### Community 13 - "Dusk Rally · Houston at night"
Cohesion: 0.40
Nodes (4): Credits and data, Dusk Rally · Houston at night, Map, Source

### Community 14 - "net.js"
Cohesion: 0.60
Nodes (3): createNet(), fakeRoom(), use()

### Community 15 - "Houston map notes (commit 267dea8)"
Cohesion: 0.33
Nodes (5): HIGH, Houston map notes (commit 267dea8), LOW, MEDIUM, Not checked

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `buildHouston()` connect `buildHouston` to `main.js`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `frame()` (e.g. with `main.js` and `car()`) actually correct?**
  _`frame()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06153846153846154 - nodes in this community are weakly interconnected._
- **Why does `createHud()` connect `instruments` to `main.js`?**
  _High betweenness centrality (0.071) - this node is a cross-community bridge._
- **Should `physics.js` be split into smaller, more focused modules?**
  _Cohesion score 0.059673659673659674 - nodes in this community are weakly interconnected._
- **Why does `stepCar()` connect `physics.js` to `main.js`, `cars.js`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **Should `world.js` be split into smaller, more focused modules?**
  _Cohesion score 0.10252100840336134 - nodes in this community are weakly interconnected._