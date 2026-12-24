# Dusk Rally

[Play it](https://hobby.stavotests.com/) · The plan and where the work stands: [REMAKE.md](REMAKE.md)

A browser racing game with no build step: plain ES modules and three.js. The game is in `next/`, Gus's car models in `models/`, map data in `data/`. The original game (Rally, Houston free roam and its 5 races) lives in the private repo FrijolesConBeans/Game-Dev, and in this repo's history at commit 6443c93.

- Tests: `node --test next/tests/*.mjs`
- Drive it without a screen: `node next/tools/drive.mjs` (setup is at the top of that file)

## Credits
Map data © OpenStreetMap contributors, [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). `data/houston-data.js` and `data/east-end.json` are derived databases under the same licence. Barlow Condensed is under the SIL Open Font License (`next/ui/fonts/LICENSE.txt`).
