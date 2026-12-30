# Dusk Rally remake: the plan

Everything gets rebuilt: driving, light, places, cars, race AI, menus. New this time: sound, a career, and the East End of Houston. Two Claude Opus 5.6 builders split the work. **Read this whole file before starting.** Update "Where we are" after every stage.

## The performance branch (`performance-overhaul`, Dec 30)

Published Dec 30, 2026 on Gus's word. The version before it is the branch `backup-2026-12-30`. Still waiting for his FPS (F3) on his laptop. Everything measured, done and left out is in PERFORMANCE.md.

- `node next/tools/bench.mjs <name> [place]` measures; `ROOT=<other checkout>` measures an older version. `node next/tools/leaks.mjs` checks that memory comes back.
- After changing a model in `models/`, run `node next/tools/pack-models.mjs`. After adding or removing a code file, run `node next/tools/preloads.mjs`. `tests/packing.mjs` fails if you forget.
- The names in the code are still `low`, `medium`, `high`; the menu says Performance, Balanced, High.

## The realism branch (`realism-upgrade`, Dec 29)

Merged and published Dec 29, 2026 together with the Houston driving and builds (`houston-handling`), on Gus's word. The version before both is the branch `backup-2026-12-29`. Still waiting for his FPS (F3) on his laptop.

The original is `backup-2026-12-28`.

- What is where: `light/surfaces.js` (textures made while loading), `light/clouds.js`, `light/post.js` (bloom, sun shafts, haze, exposure), `light/props.js` (all street things in one batch; loose ones fall over, but only as a picture), `light/turf.js` (grass that travels with you), `places/furniture.js`, `places/street-life.js`, `places/roadside.js`, `cars/finish.js` (what each part is made of), `sound/combustion.js` (engines cylinder by cylinder), `sound/space.js` (echo).
- `uFine` in the shaders is 0 on Low, 1 on Medium, 2 on High. Put every extra texture layer behind it: these layers, not triangles, are what cost time.
- three's `readRenderTargetPixelsAsync` leaves its buffer bound while it waits, and every ordinary pixel read then fails, also the one that keeps cars from going black. Unbind it right after the call, as `post.js` does.
- `trim` in `sound/engines.js` keeps all engines equally loud. Change an engine, then measure again with `tests/sound.mjs`.
- `node next/tools/compare.mjs <name>` takes pictures from fixed spots; `node next/tools/look.mjs` takes one quickly.
- Open: the frame rate on a real graphics card, and the M4's cockpit at sunset, which was over 350k triangles before this and still is.

## Where we are

Dec 30 • Quest 2 ZIP only. See QUEST-2.md for controls and HANDOFF.md for test details. No changes to driving physics. No deployment.

| Stage | What Gus gets | Status |
|---|---|---|
| 0 | Foundation, one car on one track at /next/ | published, waiting for Gus's FPS number |
| 1 | The new driving and the light kit | published. `next/light/kit.js` is the kit, Akagi uses it |
| 2 | Cars and sound | published: his 4 cars and the Kaze, lamps, live gauges, sound, tyre effects. Lighter rival cars, and two more original cars (Suzume hatch, Tsubame mid-engine; bodies are tables in `next/cars/*-body.js` built by `loft.js`, looks in `ours.js`). Dirt builds up on the body (`next/cars/dirt.js`) |
| 3 | Desert, Momiji Pass and Akagi | published, all three |
| 4 | Houston, its 5 races and new race AI | published: free drive, 5 races with rivals, Commerce Street. The garage at Gus the Barber is Free Roam's menu backdrop (`next/ui/showroom.js`); Rally has the original game's Bay 01 (`next/ui/rally-garage.js`), as Gus asked |
| 5 | East End extension | published. One Houston map: Navigation, Canal and North Milby in tiles (`next/places/east-end-*`), the underpass, trains, gates, the high school. Shop names and murals are invented; house looks and most heights are guesses for Gus to judge |
| 6 | Career, garage, menus and HUD | published: career rules, 15 events, garage with the car on show, dealer, quick drive, small map |
| 7 | Tune on Gus's laptop, then switch over | tuned without his laptop and published. Waiting for Gus: his FPS (F3), the feel, the sound |

**Notes, Dec 25, 2026**

- **The Charger.** Ninth car, two models Gus made: `Charger70_Super_Fitted.glb` and `Charger67_Regular_Fitted.glb`, converted by `next/tools/own-cars.mjs` (`charger`, `charger67`) into two bodies and two cockpits. In the Houston career the car's parts choose the body and the driving feel: see CAREER.md.

- **Gus's Meshy cars** (Dec 26, 2026). The widebody C5 took the old C5's place (same driving, price, cockpit and saves). The Mustang and the Jeep are new, the tenth and eleventh cars. Meshy gives one sealed, painted skin; `next/tools/c5-widebody.py` and `next/tools/meshy-cars.py` cut it into paint, glass, lamps, trim and wheels, with `next/tools/meshy_kit.py` for what they share. How to run them is at the top of each. The paint keeps a picture of its panel gaps (`creases` in `models.js`). The Mustang borrows the A80's dash without its badges, the Jeep the M4's (`cabin` in `models.js`). The Mustang is a rear drive V8 that lets go early. Gus wanted the Jeep "torque strong like the muscle car": 850 Nm from idle up, 2250 kg, all four wheels driven.
- **Two 350Zs** (Dec 26, 2026). Free roam's `gt` wears Gus's widebody (`models/gtwide.glb`, made by `next/tools/z-widebody.py`); Rally keeps the older livery car (`models/car.glb`). Same driving, price and saves: `LOOKS` in `next/core/main.js` picks the body by page.
- **Houston showroom.** Free Roam, Career, the garage, dealership and parts shop use a horizontal card strip. Browse with left and right, the wheel, or a swipe. A or Enter selects a card or cycles its setting. B or Escape goes back. The vehicle profiles in fleet.webp come from the eleven game models. Run node next/tools/phone-menu.mjs to check phone layouts.
- **Houston career.** Free Roam has its own Need for Speed style career. Everything about it is in CAREER.md. Rally's career is separate and unchanged.
- **Houston police.** Drive alone has six regular patrols, four downtown and two in the East End. No police in races, drift trials, multiplayer rooms or Rally. The existing driver and chase target follow Houston streets. See `next/race/police.js` and `next/tests/police.mjs`.
- **Pursuit minimap.** During a chase, including the escape countdown, the expanded map centers the player. The 100 m ring is red while a cop is in range and green during escape. The normal map returns when heat clears.
- **Heat.** Hitting a patrol or exceeding 60 mph within 100 m starts a pursuit. Each new hit or 20 seconds adds a star. One, two, four, six and eight cars respond. The two SVJs only join at five stars. Stay more than 100 m from every cop for ten seconds to escape. A bust takes five uninterrupted seconds of physical contact below 10 mph. Breaking contact or reaching 10 mph immediately resets the timer. Continue nearby clears heat without affecting race progress.

**Notes, Dec 24, 2026**
- **Houston Free Roam.** Street race now lists 15 routes, with the original five plus five sprints and five three-lap circuits. Roads on the new races are at least 10.65 m wide. Gold is untried, red is Retry, green is Done. Solo wins stick until Street race > Reset solo progress. Every room starts with separate, temporary results. Both players need the same version.
- **Drift trials.** Three purple starts on roads at least 13.9 m wide. Solo only, using Drift for that run. Speed and angle score while the car advances. Every two seconds the multiplier steps through 1×, 2×, 4×, 6×, 8× and 10×. Straightening, slowing, stopping or finishing banks points. Contact or recovery cancels the active streak. Each course keeps its best banked total immediately, even on quit or a solo marker reset. See `next/race/drift.js` and `next/tests/street.mjs`.
- **Mobile controls**. Phones get Off, Touch, Tilt and Controller on the launcher, both title screens and in Settings. Off is the default. Touch uses the same steering and pedal ramps as the keyboard. Controller uses a standard browser gamepad and offers Use touch if it disconnects. The choice is saved on this device. Test both games on a real phone with a paired controller before judging handling or frame rate.
- **Tilt** (Gus, Dec 24, 2026: "tilt my phone to turn"): `next/core/tilt.js` turns the phone's sensors into a wheel angle, the same in every screen rotation and lean. Gas right, brake left, a Center button, Tilt sensitivity in Settings. iPhones share their sensors only after a yes that must be asked during a tap, on every page load; until then the arrows stay. Tested on an emulated phone only, not on a real one.
- **Drift.** Settled on Dec 24, 2026: "this is it great!". It is the drift Gus always liked, plus what his own drive showed was missing: steering all the way against a big slide now catches it (0.9 s, was 1.4), it lands without swinging past, and a wall no longer leaves it spinning. Starting and holding a slide did not change, and `next/tests/drift.mjs` keeps it so. Don't rebuild it. Two new models (stick = angle, front wheels swinging the car) were rejected: "it feels like my car is pivoting from the rear tires". If something feels off, ask for a recording (Pause > Save my drive) and read it with `next/tools/read-drive.mjs` and `gus-lab.mjs` before changing a number. Later that day he asked for smoother left-to-right: the swing from one side to the other is now one even movement (`flow` in `FEELS.drift`), starting and holding a slide unchanged. After driving that he asked for a slower swing at low speed and a bit more grip (rear grip 1.03, slides settle near 47 degrees instead of 55), and for the old drift back in the menu: `driftold`, shown as Drift (old), numbers frozen by a test.
- Free Roam has a big map (`next/ui/bigmap.js`; M, D-pad up, or Pause > Map) where you plot a course of up to 9 stops. `next/core/course.js` finds the way along `place.streets` (the roads inside the walls, both directions: the plotted way may go up a one-way street); the small map and a line at the top of the screen guide you.
- **Two games, one engine (Gus's call).** `/` is the launcher (`index.html`, `next/ui/launcher.*`), `/roam/` is Free Roam (Houston and its street races), `/rally/` is Dusk Rally (the other three roads and the career). Both pages load `next/core/main.js`; `app.which` says which game it is, from `data-game` on the page. Gus wants a Need for Speed style career in Free Roam and a normal one in Rally, **but not yet**. Until then the current career, Houston events included, sits in Rally. Ask him about style, police, shared or separate garage, and customizing first.
- **Next: Gus's list.** Ask for: are the cars in colour on his laptop (the black-car fix is not confirmed), his FPS in each place, the engine sounds, how the Suzume and Tsubame drive, how the East End looks (houses, shop names and the underpass are guesses). Fix those before anything new. `drive.mjs` spots must lie inside the route (Dallas Street is about 1,600 m).
- **The original game is gone from this repo, at Gus's request.** It is in the private repo FrijolesConBeans/Game-Dev, and in this repo's history (`git show 6443c93:js/...`). Every `js/...` path below means that copy. The main address now opens the remake.
- Kept here because the remake needs them: `models/`, `data/houston-data.js`, `data/houston-races.js` (his 5 routes), `data/east-end.json`, `tools/`.
- Car models: `models/*.glb` are Gus's originals, never edited. The game loads the lighter copies in `models/drive/` (your car) and `models/lite/` (rivals), made by `next/tools/lite-models.mjs`.
- Test it: `node --test next/tests/*.mjs`, then `node next/tools/drive.mjs` (drives a lap, saves pictures, prints frame cost).
- Title screen is Gus's idea: the orange sunset strip over a dark ocean, only sky and water, no car, sun, road or sand (`next/ui/sea.js`). Keep that mood for the launcher in stage 6.
- Gravel roads must return `dirt` from `surfaceAt`; `gravel` is the run-off trap.
- Dec 24: every menu, a career race, results and pay were run with only the (fake) controller. Every place is near or under the triangle and draw budgets (`node next/tools/budget.mjs`; not every car was measured everywhere).
- Nobody has listened to the sound: it was measured (levels, pitch follows revs, silent when paused), not heard.
- Gus's yes, in chat, Dec 24: publish each stage by itself when it passes, and keep working without him.
- **Black cars (fixed Dec 24):** on Gus's graphics card the car and cockpit were solid black. A shader made one broken pixel (`normalize` of a zero vector, looking straight down), it spread through the reflection map, and only cars use that. Rules for every place: never `normalize`, divide or `pow` something that can be zero or negative, clamp what you read from a cube map, and build car reflections through the filter and read-back in akagi-look.js. The test machine hides this kind of fault. F3 shows `reflections: ok` or `backup sky`.
- Not checked: a real controller, a real graphics card.

## What Gus decided (Dec 24, 2026)
- **Look:** the quality of Akagi After Rain everywhere, with each place having its own sky, time of day and weather.
- **Cars:** keep his 350Z, C5, M4 and SVJ models with better paint, glass and lights. Add original cars like the Kaze. Never rebuild a real car's design in code; new cars are our own designs with no real badges.
- **Driving:** one new physics for everything. No old feels are carried over. On Dec 24 he drove Akagi After Rain on the new physics (js/z350.js) and called it the best yet, better than the old feels. That is the feel to protect.
- **New features:** the East End area, sound, career and money. Police were added to solo free driving by request on Dec 25.
- **Keep:** the 5 Houston race routes he drew (`RACES` in js/race.js).

How he works:
- **Publish after every stage and keep going** (his words, Dec 24: "after each stage publish but dont stop keep going until your out of usage or done"). See "Working without stopping".
- Use plain words. He is not a programmer.
- Small, finished steps. Save usage: no extra agents beyond the one builder, no long reports.
- He tests on a controller and a Windows laptop. He has complained about lag, so speed is a feature.

## Working without stopping
1. Finish a stage, run its checks, fix what fails, then publish to main and check /next/ on the live site. Post a short note with pictures, and start the next stage in the same turn. Don't wait for an answer.
2. Publish only what passes. If a stage can't pass, publish the parts that do, write down what is broken, and go on.
3. "Gus checks" in each stage is a list for him to try when he can. Collect his feedback whenever it comes and fix it before new work.
4. Don't stop to ask. Use the defaults below, write down what you chose, and keep it easy to change.
5. Usage can run out at any moment. Commit every finished piece, push unfinished work to the branch `remake-wip`, and keep "Where we are" exact enough that a new chat can carry on from the next line.
6. The old game has already been moved out (see the notes above), so stage 7 is only tuning and clean-up.

| Open question | Default until Gus says otherwise |
|---|---|
| Which train at stage 5 | All of it: trains run over the Navigation underpass and across Runnels, which are the same line. Canal gets a crossing with no train |
| Rally layouts | Keep today's layouts |
| Original Akagi | Not in the remake. Still in the old game |
| Traffic in Houston | In, since Dec 25, 2026: `next/race/traffic.js` (driving) and `next/cars/traffic.js` (drawing), Kaze only, off to 12 cars in Settings. Solo free driving only. Every junction is an all-way stop, because the painted traffic lights never change |
| Online racing | In, since Dec 24, 2026: Free Roam for two, each on their own computer, races with no computer drivers. Bump in free roam, pass through in races (Gus's choice). `next/net` |
| Online leaderboards | Leave out. Keep ghosts and local records |
| Old personal bests | Start fresh |
| No photos of the East End | Build from the map data, with plain buildings that fit the area |

## How the remake lives beside the old game
- Build in `next/`, which is playable at hobby.stavotests.com. The main address sends players to /next/.
- Nothing is imported from the old game. Copy an idea across, then improve it.
- Still a static site with plain ES modules and three.js, with no build step, so ChatGPT and Gus can open and read it.

## The two builders
**A is the lead** (the main chat): foundation, light and look, cars, menus, all merging, all talking to Gus.
**B is the second Opus 5.6** (one agent, its own git worktree and branch): physics, sound, AI, city data and rules, career logic.

Rules:
1. Each file has one owner. If you need a change in the other's file, ask in your report.
2. They meet only at the contracts below. A changes a contract, tells B, and updates this file in the same commit.
3. B hands in small finished pieces. A reads the diff, runs the checks, looks at the pictures, then merges.
4. A failed piece goes back once with the exact problem. After three failures, A does it another way or leaves it out, and writes it down.
5. Every stage ends published, with something Gus can drive.

## Contracts
Folders: `next/core` A, `next/light` A, `next/places` see stages, `next/cars` A, `next/ui` A, `next/drive` B, `next/sound` B, `next/race` B, `next/career` B.

- **Frame:** metres, +X left, +Y up, +Z forward, ground at y = 0. Physics steps at 60 Hz. No three.js in `drive/`, `race/` or `career/`, so they can be tested in Node.
- **Place:** `{ id, name, feel, surfaceAt(x,z), heightAt(x,z), normalAt(x,z), nearest(x,z), contain(car), routes, build(light) }`. `build` returns `{ update(dt, focus), dispose() }`. Each place is its own dynamic import, so nothing downloads until it is chosen.
- **Car spec:** plain numbers (mass, wheelbase, engine curve, gears, tyres, brakes) in `drive/cars.js`. The look is separate: `cars/<id>.js` returns `{ group, wheels[4], steeringWheel, eye, lamps, gauges(state) }`.
- **Driving:** `step(car, input, place, dt)`. `input` is `{ throttle, brake, steer, handbrake, feel, assists }`. Feels are `rally`, `street`, `arcade` and `drift`: settings of one model; only `drift` adds its own steering while sliding.
- **Car state** (read by camera, sound, HUD, AI, effects): `pos, quat, vel, angVel, speed, rpm, gear, slip, wheels[{ load, slipAngle, slipRatio, surface, spin, steer, y }]`.
- **Events:** `core/events.js`: `shift, land, hit, lap, finish, money, unlock`. Sound, HUD and career only listen.
- **Save:** one versioned object in localStorage behind `core/save.js`, every read and write in try/catch.

## Stages

### Stage 0. Foundation (A alone, B starts at stage 1)
- `next/index.html`, loop, input (keyboard and controller), camera, loader, events, save, a bare HUD, and quality levels Low / Medium / High with automatic choice.
- Move Akagi After Rain and the Kaze in as the first place and car, using `js/z350.js` for now.
- An FPS and frame-time readout Gus can turn on (F3 and in the pause menu), so we get real numbers from his laptop.
- Tools: one command that boots `/next/` headless, drives a car, saves pictures and prints frame cost. `tools/inspect/modes.mjs` already shows how to boot the real game without a server.
- **Gus checks:** open /next/, drive one lap, read out the FPS.

### Stage 1. Driving and light
**B: driving.** Grow `js/z350.js` into the one model for every car.
- Keep its idea: stick = share of the cornering force, trigger = share of the push, slides come from the tyres and the wheel self-steers into them.
- Add hills and uneven ground (it assumes flat ground today), loose surfaces, rear and all-wheel drive, and the four feels.
- Assists: traction, stability and ABS, on or off, in every feel.
- Tests measure: 0-100, 100-0, cornering g, half trigger and half stick each giving 40-65%, a drift held 4 s, letting go of a slide without a spin, jumps and landings, all cars, pad and keyboard, no NaN.

**A: light kit.** Turn the shaders in `js/akagi-rain.js` into `next/light/`: sky recipe, reflections, baked sun shadows, height mist, wet and dry roads, foliage glow, night lamps. A place picks a recipe: sun, clouds, weather, wetness, colours.
- Quality levels cut reflections, shadow detail, grass and draw distance.
- **Gus checks:** all four of his cars plus the Kaze, all four feels, on Akagi with a controller. He already prefers `js/z350.js` to the old Rally and Drift feels, so don't change how it drives while growing it: keep next/tests/drive.mjs passing for the 350Z and Kaze on flat damp tarmac. The open question is whether the other cars, hills and loose surfaces feel as good.

### Stage 2. Cars and sound
**A: cars.** Better paint, glass, working brake, reverse and head lights, dirt and wetness, and live gauges in every cockpit (the SVJ's are a still picture and the M4 borrowed the 350Z cabin today). Simpler versions of each car for rivals. Two more original cars: one rally hatch, one mid-engine.
**B: sound.** None exists today. Web Audio, made in code or from sounds with a licence we record in the repo: an engine per car that follows revs and load, tyre squeal by slip, surface noise, wind, gear shifts, hits, rain and ambience per place, menu clicks. Volume sliders. Starts only after the first click or button press, because browsers require it. B also makes tyre smoke, spray, dust and skid marks.
- **Gus checks:** walk round each car in the garage, then drive each with headphones.

### Stage 3. Rally places
- **A: Desert** (golden hour, dust storm on the horizon) and the final Akagi: After Rain becomes the only Akagi. 
- **B: Momiji Pass** (cold morning, mist in the valley, red maples) using A's light kit, with the timing rules, ghosts, splits and medals for every rally place.
- Keep today's layouts (`js/track.js`, `js/circuit.js`).
- **Gus checks:** a clean run on each place, and which corner he hates most.

### Stage 4. Houston
**A: the city's look.** Same streets and buildings (`js/houston-data.js`, OpenStreetMap, ODbL credit must stay), redone with the light kit: a humid night after a storm, sodium haze, wet streets. Load it in tiles around the car so the city can grow. Redo Gus the Barber and Commerce Street with care: it is his shop and the Houston garage.
**B: the city's rules.** Solid buildings, open streets, the map and minimap, race markers, the 5 races.
- New race AI: a real racing line using the full street width (today's AI follows the street centre and takes 90 degree corners at about 20 km/h), overtaking, mistakes, contact that looks right, difficulty levels.
- Write the driver so its target is a parameter: a racing line now, the player's car later. That is the room left for cops.
- No traffic in races.
- **Gus checks:** all 5 races, and ramming a rival.

### Stage 5. East End extension
The Navigation Boulevard and Canal Street corridor from downtown to about North Milby Street, joined to the existing map by its real streets. Includes the rail line with moving trains, and the outside of East Early College High School, 220 N Milby St. Buildings only: no students, no inside.
- **Map data: done.** Gus exported it on Dec 24, 2026. `data/east-end.json` (1.4 MB) holds roads, rail, buildings, parks, water, signals and trees, packed by `tools/pack-osm.py` on the same origin as the old map (29.758, -95.3575), in whole centimetres, x east and z south. It overlaps the old map (which ends at x = 820 m) from x = -270 m. Clean it the way `tools/fix-houston-data.mjs` does. It is OpenStreetMap data: keep the ODbL credit.
- Load it in tiles. Never ship this file to players whole: cut it to the area being built first.
- **What the data shows** (metres east, south of the origin):
  - The Union Pacific main line crosses Navigation at about (790, 40), and Navigation goes *under* it. Build a real underpass with trains passing over. So this place needs `heightAt`, unlike flat downtown.
  - The same line crosses Runnels at street level near (927, -285).
  - Canal has a level crossing at (1781, 513).
  - The school building is on North Milby near (2314, 670).
  - Only 225 of about 4,800 buildings have a height, so the rest need sensible guesses by type.
- **Eyes on the road.** Map data has streets and outlines, not what buildings look like. Use photos or a passenger's video if Gus has sent any. Never copy images from map services into the game.
- B: data, joining streets, train and crossing logic, collisions. A: streets, buildings, landmarks, light.
- **Gus checks:** drive it end to end and list what is wrong or missing.

### Stage 6. Career, garage, menus
**B: career rules.** Money from races, medals and clean driving. Buy cars and upgrades (engine, tyres, brakes, weight) that change the car spec for real. Events with entry rules. A test plays the whole career with a simulated average player so prices are fair and nothing gets stuck. Play money only: nothing to buy with real money.
**A: everything on screen.** Launcher, garage, upgrade shop, event map, settings, HUD, results, one design language that works on controller, keyboard and small laptop screens (check 1363 x 617).
- **Racing line:** `next/light/line.js` paints `race/line.js`'s line on the road: green, yellow, red against your speed right now. In every race, stage and time trial, and on a plotted course (worked out 2 ms a frame, 1400 m at a time). Setting: Full, Braking only, Off.
- **No barriers in street races** (Gus, Dec 24, 2026): nothing blocks the side streets and there is no invisible wall. The racing line, the arrow boards and the small map show the way; `advance` in `houston-city.js` keeps a short cut from counting. The barriers where the built map ends stay.
- **Gus's own A80 and M4 dash** (Dec 24, 2026): the A80 comes from his Dusk_A80_Complete.glb, the M4's cockpit from Dusk_M4_Dashboard.glb. `next/tools/own-cars.mjs` converts them, `next/cars/cabin-own.js` runs the needles, wheel, shift lights and gear number. Whatever turns needs a node without a mesh of its own: compressing moves the origin of nodes that hold one. For the next dash he sends: add its pivots to CABINS in both files, `cabin` (and `cut` if the body is solid inside) in `next/cars/models.js`.
- **The Lambo in Street** (Gus, Dec 24, 2026): should handle like the A80, a bit like Forza. Its own Street numbers are in `own` in `next/drive/cars.js`; `specIn` applies them. Any car can get its own numbers for one feel this way without touching the others.
- **Time of day in Free Roam** (Gus, Dec 24, 2026): Night or Sunset, in the Drive and Street race menus and in Pause (`time` in the save). All of it is in `next/places/houston-times.js`: sky, light, how wet the road is, lit windows. Sunset is matched to two photos he took; its sky colours were measured on them, and it goes down at the end of Navigation, Canal, Commerce and Texas. Grip is the same at both, so times and medals count for both. A new time of day is one more entry there and in `TIMES` in `next/ui/screens.js`.
- **Off the line:** Street, Arcade and Drift have `launch` and `shove` in `FEELS`: more grip and pull when pulling away straight, gone when steering, sliding or on the handbrake (Gus: "too slow off the line"). Rally and Drift (old) stay as approved.
- **Free look:** right stick (`input.look`, `camera.js`). Chase: swings round the car and comes back when let go. Cockpit: turns your head.
- **Online:** Free Roam for two (`next/net`). `link.js` joins two browsers directly over four connections, because one alone goes silent for seconds when a line loses a quarter of its packets (Trystero in `next/vendor`, found through public relays by the room code, no backend of ours); `wire.js` packs a car and predicts where it is now; `together.js` is the room, the invites, the shared green light and the result. `lobby.js` is the list of open rooms on the Drive screen (Gus: "a server list so my brother can just join"): no server, the rooms and whoever looks at the list meet in one lobby. Anybody who opens the site can see and join a listed room with a free place; Pause has a switch to take it off the list. A room is open as long as one of the two is in it; leaving the map leaves the room. Both players run only their own car. Change what is sent, and `VERSION` in `together.js` goes up. There is no relay server for car data (TURN), so two strict networks (phone hotspots, some school or work Wi-Fi) may not connect. Tests: `next/tests/together.mjs`. Leaderboards stay out: they need a real backend.
- **Gus checks:** start a new career and play until he buys his second car.

### Stage 7. Tune and switch over
- Fix what his laptop shows, not what the test machine shows. If he has sent no FPS numbers yet, tune for a weak laptop and say so.
- Records start fresh, because the driving is new.
- Final pass on loading size, controller-only play, sound levels and credits.
- Publish the finished remake and tidy up: unused models, notes and README.md.

## Budgets
| | Target |
|---|---|
| Gus's laptop, Medium | 60 fps, never under 45 |
| Before the first screen | under 2 MB |
| Any one place, with a car | under 8 MB |
| Triangles in view / draw calls | under 350,000 / 250 |
| Headless frame cost | no worse than Akagi After Rain in the same test |

## Checks before every hand-in
1. `node --test` on the tests for the part you changed, then the whole `next/` suite before a stage ends.
2. For anything visible: pictures from at least four spots plus the cockpit, opened and looked at. A passing test does not mean it looks right.
3. No console errors. Frame cost compared with the last build.
4. Say plainly what was not checked. Nobody but Gus can judge a real controller.

## Worth reusing from the old game
| Idea | Where |
|---|---|
| Sky painted once, used for backdrop, reflections and car shine; baked sun shadows; draw order for speed | js/akagi-rain.js |
| Force-based stick and trigger, self-steering slides, implicit wheel solve | js/z350.js |
| Lofted body, drawings projected onto the skin | js/z-coupe.js |
| Drift state machine for the arcade feel, all-wheel drive | js/street-physics.js |
| Street data, clean-up tool, race routes, corner lookup | js/houston-data.js, tools/fix-houston-data.mjs, js/race.js |
| Racing line by smoothing the lap | `line` in js/akagi-rain.js |
| Track inspector and headless views | inspect.html, tools/inspect |

Speed lessons already paid for:
- Draw front to back and the sky last.
- Skip anisotropic filtering on noise textures.
- Look up far shadows with one sample.
- Limit the live shadow to the cars.
- Merge parts by material: the Kaze draws much faster than the 350Z model's 223 separate parts.

## Starting in a new chat
Set the chat to Opus 5.6 and paste:

> Read REMAKE.md in the GitHub repo FrijolesConBeans/raceer. You are builder A, the lead. Start at the next stage that isn't done and use one Opus 5.6 agent as builder B where the plan gives B work. Publish to main after each stage that passes its checks, you have my OK for that, then go straight to the next stage. Don't stop until you're done or out of usage. Show me pictures as you go. 

First steps for A: attach the repo with push access, read this file and AGENTS.md, set up `next/tools/drive.mjs` (its first lines say how), run the tests once to confirm the setup, then start the stage. Keep "Where we are" up to date as you go: what was done, what Gus said and what is still open.
