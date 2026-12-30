# Houston career: the plan

Need for Speed style career inside Free Roam: cash, reputation, cars you buy, parts, looks, cops with a bounty. Read REMAKE.md and AGENTS.md first.

## What Gus chose (Dec 25, 2026)
- Drive up to the buildings, or use the menu. A building shows "Enter dealership"; X opens its menu. No shopkeeper, no walking inside.
- Performance parts, paint and finishes, wheels, tint, underglow, plates, spoilers and body parts.
- Cops work like NFS Heat: a chase builds a bounty. Escape and it is yours. Get busted and it is gone, plus a fine.
- Career sits next to Drive, Street race, Drift trials and rooms, which stay exactly as they are with every car unlocked.
- Own cash and garage. Rally's career (`next/career/index.js`) is left alone.
- Pick a cheap starter. Slow climb: fast cars take real work.
- Publish each piece to main when its checks pass.
- Later that day (changed on Dec 29, see below): **the parts decide the driving feel.** No feel menu in the career. It takes a full matching set of three (tire type, suspension type, differential); a stock or mixed car drives like Street with a bit less grip. Drift trials can be entered on any tires and drive on what is fitted, no more free Drift. Free modes and Rally keep the menu.
- **The Charger** is Gus's own pair of models. In the career you buy the regular one; with the last engine (Race) fitted it is the Super, with the supercharger through the hood. Everywhere else it is always the Super. The chrome dash comes with it, the walnut one with the boost gauge is bought (look slot `dash`). `cars/charger.js` picks the model.
- **Cheat, on purpose.** Up, up, down, down, left while a menu is open: arrow keys, the D-pad, or the mouse (wheel up twice, down twice, left click). It gives $999,999,999, level 20 and every car, part and look in both careers. From then on nothing at all is written until the page is loaded again, not even a best time or a setting: `core/disk.js` is the only door to the browser's storage, and `core/secret.js` shuts it. Save through `disk`, never through `localStorage`.
- **The shop's camera** goes to the part you are on (`ui/views.js`, moved by `ui/showroom.js`). Parts hidden in the car (engine, turbo, camshaft, gearbox, brakes, suspension, differential, weight, nitrous) float there as models that change with the tier (`cars/part-models.js`); the Charger's last engine is on the car itself. Garage: Paint and panels, Lights and glass, Wheels and smoke. Parts shop: Wheels and stance, Body kit. `node next/tools/shop.mjs` takes a picture of each.
- **Looks** are never more than looks: stance and flares don't touch `drive/`; ride height and the wings do since Dec 29. Panel colors follow the models' own gaps (`cars/custom-zones.js`); scoops, flares, canards and exhausts are `cars/custom-kit.js`; stance, calipers, lamps and tire letters are `cars/custom-details.js`. Gus didn't want stripes, race numbers, shop logos or color sliders (asked Dec 25).
- **Traffic** in Free Roam and the career, only while driving alone and freely. Hitting a civilian never raises heat. **Race lights:** orange not won, blue when a new race opened where you won one, green all won, red retry, purple drift. **The tutorial** (`ui/tutorial.js`) shows once on the first Career screen, and again from Settings.
- **Idle and camshaft.** Every car has its own idle (`IDLE` in `sound/engines.js`), the Charger's is the lumpiest; the camshaft (any car) makes it choppier with each tier, and you hear it when you pick one in the shop (`idle` in `sound/index.js`).

## How the Houston cars drive (Dec 29, 2026)

This replaces the full-set rule of Dec 25. **Every part works by itself, the moment it is fitted, in any mix.** No sliders, no set bonus, no penalty for mixing.

- `drive/houston.js` has the factory cars. Their spec carries `houston: true`, and only that switches `step()` to the Houston path: the engine gives what it gives, the tires limit it, no launch help, no hand on the nose in a slide. Solo Drive, street races, drift trials and the career use it. Rooms, races with a friend, Rally and the feels in the menu don't.
- `career/build.js` makes one car out of the factory car and what is fitted, always from stock. `C.spec()` is that car for the shop, the class, the race and the drive.
- `career/measure.js` drives a build on an empty lot and says what changed. `tools/houston-lab.mjs` drives it on real streets, with a full log (`LOG=file.csv`).

What each thing you can buy changes (tests: `tests/builds.mjs`, `tests/houston-handling.mjs`):

| Option | Changes | Costs you |
|---|---|---|
| Engine | torque at every rev, +5% a step | - |
| Turbo | +8, 15, 23% once it spins up, later and slower the bigger it is | waiting, a little pull off boost |
| Supercharger | up to +11, 19, 27% at low revs, about half of that near the redline, at once | 19 to 29 kg, takes the turbo's place |
| Camshaft | +3.5% a step up high, revs higher | 3.5% a step down low |
| Gearbox | shift time -20, -40, -62%, shorter gears | top speed, or one more gear change on the highway |
| Tire grade | width: +2.2, 4, 5.4% grip in front, +3, 5.4, 7.4% at the rear | - |
| Brakes | +8% force a step, quicker bite, light press unchanged | the tires still set the limit |
| Suspension grade | +20% damping a step, slightly stiffer bars | - |
| Weight | -3% a step: mass, inertia, springs | - |
| Nitrous | extra torque through the driven wheels | wheelspin |
| Tire type | grip front and rear, how it lets go, grip off the road | see `PIECE_NOTES` in `career/setup.js` |
| Suspension type | springs, bars, dampers, front to rear balance | see `PIECE_NOTES` |
| Differential | torque moved between the driven wheels, on and off the gas | see `PIECE_NOTES` |
| Ride height | where the body and its weight sit, room before the bump stops | travel when low, lean when high |
| Spoiler, splitter, canards, diffuser | downforce on their axle with speed squared | drag (not the diffuser) |

| Engine swap | the whole engine: torque curve, redline, inertia, weight at the nose, sound. `career/swaps.js` says what fits what, and why not | heavier nose, throttle and tires have to cope |
| Drivetrain | rear or all-wheel drive for real: driven wheels, weight, losses | RWD: a slower launch. AWD: weight and less slide |

Every car also has its own chassis (`CHARACTER` in `drive/houston.js`): springs, bars, dampers, tire and steering response, differential, gear change, how it lets go. The Charger leans 4.8 degrees and needs .27 s to change direction, the SVJ 1.7 degrees and .15 s. `tests/fleet.mjs` checks that no two cars measure the same.

**Shop numbers.** The bars are estimates (top speed, power). The before and after rows are measured by `career/measure.js` with the real step. Never type one in by hand.

**Comparisons.** `node next/tools/build-lab.mjs` puts builds through the same corner of Chartres Street with the same inputs, assists off and on, then aero at 30 and 100 mph, a bumpy road, and the whole fleet.

**Drift trials.** Targets come from `node next/tools/drift-score.mjs houston`. The older driver in that file is tuned for the Drift feel and says nothing about these cars. Bronze needs no parts, silver a drift setup, gold a very good run in one.

**Rivals.** Two finals got other cars (`rusk-2`, `cross-2`): with honest engines a stock M4 was out of reach for the car most careers own by then.

Only looks: paint, finish, panel colors, lamps, underglow, tint, wheels, tire letters, stance, calipers, smoke, skirts, flares, scoops, exhaust tips, plates, dash.

## Who owns what
| | Files |
|---|---|
| Lead (Opus) | `core/`, `ui/`, `places/`, `CAREER.md`, merging, publishing |
| Sonnet | `career/street.js`, `career/street-catalog.js`, `tests/street-career.mjs` |
| Opus builder | `cars/custom.js`, `cars/custom-*.js`, `tests/custom.mjs`, `tools/custom-look.mjs`; then `race/police.js` |

`next/cars/custom-options.js` is the shared list of looks (ids, names, prices). Plain data, lead owns it.
Never touch `tests/approved-feel.json`, `drive/`, Rally's career, or Gus's models. No new dependencies, no build step. Code style: readable, normal line length, short comments that say why.

## Contract 1: the rules, `next/career/street.js`
Plain JS, no DOM, no three.js. `createStreetCareer({ events, store })`, storage key `dusk.street`, same store shape as `career/index.js`. Every action returns `{ ok: true, ... }` or `{ ok: false, why }` where `why` is a short sentence for the screen. Bad or old saves never crash: fall back field by field, and never lose a good save.
```
C.started, C.begin(starterId)            STARTERS = ['kaze','gt','suzume']; until begin() everything else refuses
C.money, C.rep, C.level, C.progress      progress = { from, to, share } inside the level (level 1 to 20)
C.car, C.owns(id), C.choose(id), C.cars  cars you own, in the order bought
C.stock()                                [{ id, price, level, owned, ok, why }] every car, cheapest first
C.buyCar(id), C.sellPrice(id), C.sellCar(id)   not the last car. Selling returns 55% of car and performance parts
C.spec(id = C.car)                       car spec with fitted parts, for createCar
C.stats(spec)                            { topSpeed (mph), zero60 (s), power (hp), weight (lb), grip, braking, rating, cls } bars and numbers
C.parts(id)                              [{ key, name, about, tier (fitted), owned (tiers owned), tiers: [{ tier, name, price, level, ok, why, spec }] }]
                                         spec = the car with that tier fitted, so the screen can show before and after
C.buyPart(key, tier, id), C.fitPart(key, tier, id)   buying fits. Any tier can be bought directly. 0 = stock, always owned
C.setup(id)                              { set, best, count, name, text, sets, pieces }: tires, suspension and differential (career/setup.js has the kinds and prices)
C.swaps(id), C.swap(kind, value, id)     kind 'engine' or 'drive'. Buying fits, what you own swaps for free, 'stock' always goes back
C.feel()                                 always 'houston': the car's own numbers
C.buyPiece(key, kind, id), C.buySet(kind, id)   pay for what is missing and fit it. Owned pieces swap for free
C.look(id)                               the fitted look (all keys of DEFAULT_LOOK). For the Charger also `blower`, worked out from the engine, never saved
C.lookPrice(slot, value, id), C.ownsLook(slot, value, id)
C.buyLook(slot, value, id)               pays if not owned, then fits. Free to refit what you own. Plate text is one flat price per change
C.events()                               [{ ...event, open, why, best, done }], C.canEnter(eventId, carId)
C.finish(eventId, { place, clean, score, escaped }) -> { lines: [{ label, amount, rep }], total, rep, levelUp: null | { level, unlocks: [text] }, better }
C.bounty                                 createBounty() below, live while driving
C.reset()
```
Performance parts, tiers 0 Stock, 1 Street, 2 Sport, 3 Race: `engine, turbo, cam, gearbox, tyres, brakes, suspension, weight, nitrous`. Every tier must change how the car drives, measured in a test like `tests/career.mjs` does. Nitrous only sets `spec.nitrous = { tank (s), push (share of extra torque), refill (s from empty) }`. A stock spec has none.

`createBounty()`: `{ amount, rep, update(dt, { level, hit, speed, near }), escaped() -> { amount, rep }, busted() -> { lost, fine, rep }, clear() }`. Grows only while `level > 0`, faster with more stars and when close to a cop at speed, with a bonus per new star. The fine is a share of the cash you hold, by stars, capped, and never takes you below $0. Standing still or crawling must not earn.

Events: the 15 street races, some of them again later in a harder version, the 3 drift trials (targets in points), and pursuit jobs ("escape 3 stars"). `kind: 'race' | 'drift' | 'pursuit'`, `route`, `level` (needed), `rivals: [{ car, parts }]`, `skill`, `laps`, `pay: { cash: [...], rep: [...] }`, `rules: { most, least }` by class, `target`. Repeat wins pay less but never nothing, so nobody gets stuck.

Pace: an average player buys the second car after 10 to 13 events, the SVJ is the last thing they reach, and the whole ladder is 90 to 140 events. A test plays whole careers and proves it, the way `tests/career.mjs` does.

## Contract 2: the look, `next/cars/custom.js`
`dressUp(look3d, style)`. `look3d` is what `LOOKS[id]().build()` returns, before or after `mount`. Can be called again and again as someone scrolls through options: it changes only what is different, disposes what it replaces and leaks nothing. `style` is `DEFAULT_LOOK` with changes. Must work for all 8 cars, full and `lite`, from chase view, garage and cockpit, and must leave lamps, dirt, glass and stock looks intact. `DEFAULT_LOOK` gives exactly today's car.
Budget: at most 12 extra draws and 15,000 extra triangles for a fully dressed car.

## Order
1. Career core: rules, start, dealership, garage, races that pay. Publish.
2. Shops on the map, HUD cash and rep, bounty and fines. Publish.
3. Looks: paint, wheels, tint, glow, plates, body parts. Publish.
4. Police review, nitrous, pursuit jobs, balance. Publish.
5. Whatever the last review finds.

## Where we are
| Step | Status |
|---|---|
| 1 Career core | published Dec 25: 41 events, 20 levels, starter, dealership, parts, garage |
| 2 Shops, HUD, bounty | published Dec 25: Dusk Motors on Texas Avenue, Dusk Performance on Commerce Street, garage at Gus the Barber |
| 3 Looks | published Dec 25: `cars/custom*.js`. Tint is only sold for the A80 and SVJ, the other cars leave the factory nearly black |
| 4 Police, nitrous, pursuit jobs | nitrous (RB, Shift, touch button) and pursuit jobs published. Police reviewed Dec 25: responders really arrive, one cuts ahead and two take the parallel streets, they get stronger with a tuned car, no jumps in view. Measure with `next/tools/police-lab.mjs` |
| 5 Getting around | published Dec 25: "Drive there" plots the way to an event, ten speed traps (`career/traps.js`, three stars each, pay once per star) |
| 6 Review and balance | published Dec 25: a fresh reviewer went through all of it; every race was run for real with `next/tools/event-lab.mjs`, drifts and traps with `drift-score.mjs` and `trap-lab.mjs` |
| 7 Extras | published Dec 25: save codes (Career > Back up or move), first-drive tips, the camera stays out of buildings, no Reset with a cop on you |
| 8 Setup, Charger, cam | Dec 25: driving setup screens, sets in the save (cars from older saves got the Street set free), ninth car in every mode with medal times. The setup never changes a car's class |
| 9 C5, Mustang, Jeep | Dec 26: widebody C5; Mustang $30,000 at level 4 and Jeep $48,000 at level 8, in every mode with medal times. The Jeep's roof takes only the GT wing |
| 10 350Z | Dec 26: the 350Z is Gus's widebody in free roam. Its fenders are wide already, so flares aren't sold for it |

Publish with `next/tools/publish.sh`: it runs every test and stops if one fails.

Rivals use the player's own driving feel in the career (`rivalFeel`), checked with `FEEL=rally node next/tools/event-lab.mjs`.

Ask Gus: do chases feel like a threat or like dodgems, is five stars fair, are drift golds reachable by hand, is the climb too slow, does nitrous kick enough, do the lots on Texas Avenue and Commerce Street suit him.
Ideas not started: roadblocks, career cars in rooms with his brother, tuning sliders, Rally's career with the same shops.

How it hangs together: a session with `career: true` uses the car from `career/street.js` (its parts through `C.spec`, its looks through `dressUp`); `job` is the event id. `ui/career.js` has the screens, `ui/sheet.js` the card with bars, `ui/rooms.js` the two showrooms, `places/shops-*.js` the buildings, `race/nitrous.js` the push.
Test it: `node next/tests/career-screens.mjs` presses every menu at random, `next/tools/page.mjs` opens the real page for a script of your own.

Not checked: a real controller, a real graphics card, a real phone. Whether the drift targets, prices and police money feel right is Gus's call.
