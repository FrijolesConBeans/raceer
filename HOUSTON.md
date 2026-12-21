# Dusk Rally · Houston at night

Extract the game and open Play.html in Chrome or Edge. It contains both cars, their interiors, the game modules and map data. Internet access is needed for Three.js 0.170.0, as in the original. Choose Houston and Drive Houston. For web hosting use index.html, js/ and models/ on a static server.

Use WASD or the arrow keys to drive. Space applies the handbrake, C changes cameras, R places the car back on the road, M toggles the map and Escape pauses. Click the speedometer to change units. The original controller bindings remain. The green arrow on the map is your car and the orange squares are barricades.

## Map

The map is based on a local plane in metres around 29.758 N, 95.3575 W. The playable bounds are approximately 1.61 by 1.65 km based on the highlighted screenshot. Length sums mapped centerlines, including separate carriageways. The adjoining structures and freeway are scenery. Streets are at grade in the simulation. Freeroam allows both directions, has no race timer or AI traffic, and limits travel to road corridors. Lane widths, several building heights, signs, lighting and landmark details are interpretive. Major buildings are exterior models only. A diagram in graphify-out is retained from the original project and predates Houston.

## Credits and data

Map data © OpenStreetMap contributors, available under the Open Database License 1.0.
https://www.openstreetmap.org/copyright
https://opendatacommons.org/licenses/odbl/1-0/

The derived database is included in machine-readable form in js/houston-data.js under ODbL 1.0. It uses local X east and Z south. Source export bounds in degrees are west -95.369, south 29.749, east -95.346, north 29.767. Roads have start, end, name, width, lane count and one-way flag. Building entries have outline, height, style and name. Curves are simplified and disconnected fragments removed. Where a street or building lacked attributes, dimensions were estimated. tools/fix-houston-data.mjs then cuts footprints off through streets, resolves overlapping footprints, joins false dead ends, splits unnoded crossings and places signals at junctions; run it again after a fresh export.

Reference checks used the 2026 Downtown Houston field guide and the Houston Astros ballpark facts page.
https://ctycms.com/tx-houston/docs/fieldguide-2026-spring-042826-nocrops-1.pdf
https://www.mlb.com/astros/ballpark/information/facts-and-figures

## Source

The Houston venue lives in js/houston.js, night.js, houston-landmarks.js, houston-map.js and houston-data.js. Use node --test tests/*.mjs with a current version of Node. If changing modules, run python bundle.py from the raceer folder to refresh Play.html.

