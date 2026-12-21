# Dusk Rally

[Play Dusk Rally](https://hobby.stavotests.com/) · [Explore the interactive code map](https://hobby.stavotests.com/graphify-out/graph.html) · [Read the Graphify report](graphify-out/GRAPH_REPORT.md)

## Find your way around

Search the map for a function and select it to see its source file and connections. Start with `frame` for the game loop or `stepCar` for handling, braking and drift. Graphify marks inferred relationships separately from those it extracted directly from code.

| Area | Starting points |
| --- | --- |
| Game loop and course selection | [main.js](js/main.js), [hud.js](js/hud.js) |
| Controls and vehicle physics | [input.js](js/input.js), [physics.js](js/physics.js) |
| Desert and Momiji Pass | [track.js](js/track.js), [world.js](js/world.js), [forest.js](js/forest.js) |
| Akagi Park | [circuit.js](js/circuit.js), [park.js](js/park.js) |
| Car models and cockpits | [cars.js](js/cars.js), [cabin.js](js/cabin.js), [c5-cabin.js](js/c5-cabin.js) |
| Ghosts and online races | [ghost.js](js/ghost.js), [net.js](js/net.js) |
| Driving simulations | [tests](tests/) |

## Refresh the code map

The repository includes a snapshot of the JavaScript modules and tests. After changing code, run these commands from the repository root in a Python virtual environment.

```sh
python -m pip install graphifyy==0.9.132
graphify update .
graphify explain "stepCar"
```

Review and commit the updated [graph data](graphify-out/graph.json), [interactive viewer](graphify-out/graph.html) and [report](graphify-out/GRAPH_REPORT.md) together. The viewer opens in a browser and loads vis-network from unpkg. The driving game runs independently of Graphify.
