# Quest 2 VR • Dec 30, 2026

After Gus drove it on his Quest 2 (Dec 30): `core/vr-steer.js` holds how hands become steering. Realistic (default) = calmer wheel, traction and stability control on (not in drift events), softer trigger; Like on screen = as before. Gloves stay where they closed unless set to slide. `node next/tools/vr-lab.mjs` compares settings with a simulated person. The physics in `next/drive` did not change.

Read QUEST-2.md for controls. Merged with the performance overhaul (PERFORMANCE.md) and published Dec 30, 2026; before it: branch `backup-2026-12-30-before-vr`.
In VR `wear()` in main.js places the head before `world.hide()` decides what to leave out. Anything new that asks for the camera's place must use its matrixWorld: the camera hangs in the seat.
The menu is above and to the right. Gloves close on the measured rim. vr-wheel.js
measures visible cockpit geometry in car space. vr-display.js draws the existing
menu rows, notes and maps. The flat game's actions still handle choices, purchases
and route edits. Same-world loads retain the cockpit. Leaving the scene ends XR.
The two dashboard variants of the Charger and both GT bodies are in the fleet test.

Test with Node 24 and CHROME_PATH pointing to Chromium. Install dependencies as
described in next/tests/vr.mjs. Run node --test next/tests/*.mjs and then
node next/tools/drive.mjs. For software-rendered previews use
node next/tests/vr.mjs pictures and node next/tests/vr-houston.mjs pictures.
The Houston check uses a simulated finish table to exercise the results menu.
Real headset comfort, alignment, frame rate, multiplayer and stereo remain unverified.

## Original handoff for reference (superseded)

# VR handoff (branch `vr`, Dec 30, 2026)

Gus asked for VR on a Quest 2, in the Quest browser with no computer. He stopped Claude here so ChatGPT can finish. **Not merged, not on the live site.** The version before it is `backup/before-vr-bfe2052`.

**What Gus chose**
- Hold the wheel with the Quest controllers (grip buttons) and turn it for real. Triggers are gas (right) and brake (left).
- A switch between holding the wheel and steering with the left stick.
- A VR settings page to adjust his seat, and see it move in real time.
- When it passes its checks: live site, backup first.

**What works, in an emulated Quest 2 (one view, no real headset), Kaze on Akagi**
- `Enter VR` button while driving, and Settings > VR. Both only show where the browser supports VR.
- Sitting in the cockpit, both hands turning the wheel, wheel coming back when let go, stick steering, triggers.
- Y opens the VR menu: steering, seat height / forward / right (2 cm steps, up to 30), center view, reset, exit. Exit VR returns to the pause menu.

**Where it is**
- `next/core/vr.js`: all of it. `LOCK` = how far to turn the wheel for full steering (150 degrees each way), `REACH` = how near a hand must be to grab.
- `next/core/main.js`: `enterVR`, `frame` / `run` (the headset times the frames in VR). `next/core/input.js`: `input.vr`. `next/cars/kit.js`: `info.wheel`. `next/ui/screens.js`: the settings page.
- Test: `node next/tests/vr.mjs` (setup in its first lines, about 3 minutes). Add `pictures` to save them in `next/tools/out/`.

**Left to do**
1. The VR menu sits in front of the wheel, so it hides part of what he is adjusting. Move it up or to the side.
2. The hands are plain dark blocks. Make them look like gloves, and close them on the rim while held.
3. Try every car. The wheel is found by its name in each cockpit; only the Kaze's (the 350Z cockpit) was checked.
4. Try Houston, a race, and one hand on the wheel. The HUD card (count-down, place, directions) is built but nobody has looked at it.
5. Race results, shops and the pause menu are flat pages, so they end VR. He then has to press Enter VR again. The small map and big map are not in VR.
6. Run every test: `node --test next/tests/*.mjs`. Only mobile, core, drive, nitrous, houston-handling and vr were run on this branch, the first five before the last fix in `kit.js`. Then `node next/tools/drive.mjs`.
7. Publish with `next/tools/publish.sh`, then ask Gus: is it smooth on the Quest 2, does the wheel sit where his hands are, is it too quick or slow. Graphics are forced to Low at 80% size in VR. The real frame rate is unknown, and Houston is the heaviest.

# Raceer Houston handoff

The tutorial, the race colors, NPC traffic and the unlock code are finished (Dec 25, 2026). What they do is in CAREER.md. The version before them is on branch `backup/before-traffic-39c46b8`.

- Checks: `node next/tools/houston.mjs` plays the tutorial, every light at Congress, where traffic may and may not be, and the code. `node next/tools/houston.mjs cost` measures the same drive with traffic off and on.
- Measured without a graphics card (2 cores of a 2.1 GHz Xeon, software drawing): a finished frame takes 798 ms with traffic off, 804 on Medium (8 cars), 830 on High (12); at phone size 368 off, 377 on Low (4). The game's own code goes from 0.6 ms to 0.7 (Medium) and 0.8 (High) a frame. At most 18 more draw calls and 101,000 more triangles. Only the differences mean anything: a real graphics card draws this far faster.
- Nobody has tried it yet on a real phone, a real controller or a real graphics card. Ask Gus how full the streets feel, and whether High holds 60 on his laptop.
