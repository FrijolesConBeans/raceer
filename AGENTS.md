# Raceer testing

The game is being remade in `next/`: read REMAKE.md first, and check with Gus before starting a stage. For the current live game, read PLAN.md: the game has two separate modes (Rally and Houston free roam), and Houston changes must not touch Rally.

Before edits, check the branch, git status and recent commits. Keep local changes intact.
Use the track inspector described in tools/inspect/README.md to reproduce location-specific issues.

- Run `node --test tests/*.mjs` for the driving simulations and asset checks.
- For menu, launcher, loading or mode changes, and before pushing anything that touches Houston, also run `node tools/inspect/modes.mjs`. It fails if Rally loads Houston files.
- For environment, track or race changes also run `node tools/inspect/geometry.mjs`. It measures Three.js geometry and prints JSON for the race barriers and road surface checks.
- Review actual before and after views around the affected location. For example, `node tools/inspect/views.mjs momiji 1054` renders driver and overhead images. Open the files and check them. Include an approach view, the problem spot and a view beyond it when fixing an obstruction.
- Use the full game for handling, menus, car visibility, AI, HUD, and camera behavior. The inspector only draws scenery. A successful simulation does not establish visual correctness.
- Report the exact revision or branch, commands, course, locations, cameras, results, and any missing checks. Include a link or image for visual fixes. Distinguish a preview from a verified live deployment.
