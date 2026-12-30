# Performance

Branch `performance-overhaul`, December 2026. Published Dec 30, 2026 on Gus's word. Before = `bfe2052`, kept as the branch `backup-2026-12-30`.

How it was measured: `node next/tools/bench.mjs <name>`, nine places, the same camera spots, Balanced (`medium`), 682 x 308. The tool counts every call to WebGL itself.
The machine has **no graphics card**. Draw calls, triangles, memory, shaders and downloads are the same on any computer. Times are not: they only compare before with after.
**Nobody has measured the frame rate on a real laptop, school computer or phone yet.** F3 shows it in the game. The targets of 60 and 45 FPS are therefore open, not reached.

## Before and after

**Draw calls, average (highest)**

| Place | draws before | after | change |
|---|---|---|---|
| Downtown | 171 (217) | 81 (114) | -53% |
| East End | 148 (231) | 115 (183) | -22% |
| Gus the Barber | 171 (209) | 84 (99) | -51% |
| Street race, 5 rivals | 232 (234) | 130 (140) | -44% |
| Five-star chase | 355 (392) | 225 (238) | -37% |
| Garage | 133 (133) | 133 (133) | 0% |
| Akagi | 157 (207) | 154 (204) | -2% |
| Momiji | 169 (226) | 167 (223) | -1% |
| Desert | 169 (253) | 167 (251) | -1% |

**Triangles, average (highest)**

| Place | triangles before | after | change |
|---|---|---|---|
| Downtown | 317k (410k) | 170k (228k) | -46% |
| East End | 215k (284k) | 180k (229k) | -16% |
| Gus the Barber | 287k (336k) | 170k (193k) | -41% |
| Street race, 5 rivals | 357k (362k) | 228k (243k) | -36% |
| Five-star chase | 513k (565k) | 338k (371k) | -34% |
| Garage | 111k (111k) | 111k (111k) | 0% |
| Akagi | 279k (316k) | 279k (316k) | 0% |
| Momiji | 271k (326k) | 271k (326k) | 0% |
| Desert | 222k (270k) | 222k (270k) | 0% |

**Drawing time on the software renderer. Only good for before against after, not a frame rate**

| Place | ms before | after | change |
|---|---|---|---|
| Downtown | 1260 | 929 | -26% |
| East End | 726 | 642 | -12% |
| Gus the Barber | 1203 | 898 | -25% |
| Street race, 5 rivals | 1379 | 936 | -32% |
| Five-star chase | 1681 | 1399 | -17% |
| Akagi | 1054 | 1018 | -3% |
| Momiji | 1431 | 1480 | +3% |
| Desert | 1038 | 1062 | +2% |

**Graphics memory: textures + targets + shapes, at 682 x 308**

| Place | MB before | after | change |
|---|---|---|---|
| Downtown | 332 | 302 | -9% |
| East End | 339 | 305 | -10% |
| Gus the Barber | 332 | 302 | -9% |
| Street race, 5 rivals | 304 | 297 | -2% |
| Five-star chase | 332 | 302 | -9% |
| Garage | 62 | 62 | 0% |
| Akagi | 223 | 204 | -8% |
| Momiji | 256 | 218 | -15% |
| Desert | 223 | 198 | -11% |

**JavaScript memory**

| Place | MB before | after | change |
|---|---|---|---|
| Downtown | 144 | 125 | -13% |
| East End | 144 | 125 | -13% |
| Gus the Barber | 143 | 124 | -13% |
| Street race, 5 rivals | 118 | 124 | +5% |
| Five-star chase | 143 | 124 | -13% |
| Garage | 24 | 24 | 0% |
| Akagi | 36 | 35 | -3% |
| Momiji | 39 | 38 | -3% |
| Desert | 38 | 37 | -3% |

**Shaders to compile**

| Place | shaders before | after | change |
|---|---|---|---|
| Downtown | 183 | 111 | -39% |
| East End | 183 | 111 | -39% |
| Gus the Barber | 183 | 111 | -39% |
| Street race, 5 rivals | 175 | 107 | -39% |
| Five-star chase | 183 | 111 | -39% |
| Garage | 21 | 21 | 0% |
| Akagi | 141 | 96 | -32% |
| Momiji | 117 | 80 | -32% |
| Desert | 106 | 72 | -32% |

**Download, first visit, everything needed to drive**

| Place | MB before | after | change |
|---|---|---|---|
| Downtown | 4.14 | 2.68 | -35% |
| East End | 4.14 | 2.68 | -35% |
| Gus the Barber | 4.14 | 2.68 | -35% |
| Street race, 5 rivals | 5.23 | 3.37 | -36% |
| Five-star chase | 4.14 | 2.68 | -35% |
| Garage | 3.08 | 2.13 | -31% |
| Akagi | 2.65 | 1.5 | -43% |
| Momiji | 2.66 | 1.51 | -43% |
| Desert | 2.66 | 1.5 | -44% |

**Loading time here (no network, no graphics card)**

| Place | s before | after | change |
|---|---|---|---|
| Downtown | 16.9 | 11.6 | -31% |
| East End | 18.1 | 10.1 | -44% |
| Gus the Barber | 19.4 | 11.4 | -41% |
| Street race, 5 rivals | 17.0 | 10.5 | -38% |
| Five-star chase | 16.7 | 9.3 | -45% |
| Akagi | 14.5 | 7.6 | -47% |
| Momiji | 21.4 | 14.6 | -32% |
| Desert | 16.4 | 11.8 | -28% |

Against the targets on Balanced (under 250 draws, under 350k triangles): every place meets both on average. The busiest single view of a chase is still over on triangles (371k), and one in the Desert is one draw over (251).

Rally draws about as much as before. It gained in loading, download, shaders and memory, not in frame cost. Differences of a few percent in drawing time are noise.

**Script time a frame, moving, drawing calls left out** (middle of three runs): downtown 2.5 to 2.0 ms, race 2.9 to 1.8 ms. No valid figure for the chase: the test car was busted and the game stood paused.

**Pictures.** 48 settled views of Houston, old against new: nothing missing. Overall brightness can differ by some percent at one spot, because the eye's adaptation depends on where the camera was before; with it fixed, both versions match within .1. The East End pictures of `bench.mjs` are taken before every far house has arrived and prove nothing about those. Phone size, all levels and the settings screen were looked at too, in Chromium.

## What already existed, and was kept

Instancing in tiles of 170 m, one batch for street furniture, the East End built in tiles while you drive, three versions of every car, compressed shapes, sun shadows and street light baked at load, an automatic quality ladder, shaders prepared while loading. The work below improves these, it does not double them.

## What was done, one commit each

| What | Measured effect |
|---|---|
| The 350Z's cockpit lamps light only the cockpit (`cars/cabin-lamps.js`) | Shaders in Houston 163 to 102, Akagi 135 to 89 (cockpit part, at that point) |
| What stands wholly behind buildings is not drawn (`light/hidden.js`), and all walls of one material are one draw, near ones first (`light/blocks.js`) | Most of the drop in draws and triangles in Houston. Checked pixel by pixel in 40 to 60 random views downtown and 25 to 40 in the East End: nothing visible was left out |
| Police cars and rivals share shapes and one draw for lamp glows, get simpler past 18 and 45 m, and are skipped when unseen (`cars/crowd.js`) | Chase 355 to 229 draws, race 232 to 130 |
| Models packed again: WebP pictures, zipped, kept by the browser under a name that changes with the content (`tools/pack-models.mjs`). Code, car and place are fetched at once | All models 21.0 to 12.4 MB. Close-ups differ by .05 to .24 of 255 on average. Originals untouched |
| Lamp maps without unused small copies, a one-byte bake target, far East End tiles leave the graphics card, a car that is put away gives its pictures back | Textures 9 MB less in Houston, 19 to 38 MB less in Rally |
| Shaders that existed only for the reflection photo are gone or prepared together | Shaders 127 to 106 in Houston. The reflections are identical to the last bit |
| A three.js 0.170 quirk made it look up shaders again for every batch, every frame; trains out of view were drawn; paused, the game drew at full speed | 13 to 22 lookups a frame to 0. Paused: ten pictures a second, a key press shows at once |
| Leaks: distant car shapes after a race, and the big map keeping a whole closed city | JavaScript memory after closing a city 151 to 95 MB. `node next/tools/leaks.mjs` drives round and round: nothing climbs |

## Graphics settings

Automatic, Performance, Balanced, High, Ultra. Old saves keep working (inside they are still `auto`, `low`, `medium`, `high`, and the new `ultra`). A manual choice is never changed. Automatic judges 45 frames at a time, waits longer after every failed climb, and starts next time where it ended. Performance leaves out edge smoothing, from the next time a place is loaded. Ultra is not offered on phones or with 4 GB of memory or less.

## Tried and left out

- **Hiding what is behind the hills in Rally.** Built and pixel-checked. Draws: Momiji 16% fewer, Desert under 1%, Akagi none, for about 1 ms of script a frame. Not worth it.
- **KTX2 textures.** Needs an extra decoder to download and spoils the fine surface maps of the cars. WebP saves the download, not graphics memory.
- **A smaller sky on computers.** Saves about 30 MB, but risks visible steps in the dusk sky. Phones do get a smaller one (768 instead of 1024).
- **Less memory use inside the driving model.** It is the largest source of short-lived memory (about 260 KB a frame in a chase), but it is the driving, and that was not to be touched.

## Not changed

`next/drive`, `next/race`, `next/career`, `next/net`, `next/sound` and `next/tests/approved-feel.json` are identical to the live version. So are collisions, except that one point-in-shape test was rewritten to do the same sum without making garbage.

## Not checked

A real graphics card, a real phone, multiplayer with two computers after these changes, and the first load over a slow connection.
