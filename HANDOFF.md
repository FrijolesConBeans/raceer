# Handoff, Dec 30, 2026 (version 2)

Version 2 is on `below` and deploys to Render (https://below-i0n4.onrender.com). hobby.stavotests.com is a separate copy that has to be refreshed by hand.

**In:** two maps (bunker, hospital), key cards and locked doors, armories with workbenches and 12 gun parts, 8 guns, bag, healing, vests, down and rescue, hiding, barricades, jammers, flashbangs, smoke, sensors, 6 puzzles, 9 monster powers, camcorder look, plain in-round screen, settings, phones sideways only.
**Checked:** 151 tests, two browsers online, solo on both maps, phone size 844x390 with touch. Automatic players: about half escape, 9 to 14 minute rounds (few rounds, `npx tsx tools/balance.ts`).
**Not checked:** a real phone, a real controller, a school laptop, 8 real people, frame rate on real hardware.
**Waiting hall (shared/maps/lobby.ts):** online rooms wait in a hall with a gun counter, workbench, shooting range and two boards. The host starts the round and picks the map, at the boards or from the menu. Nothing from the hall comes into the round. Playing alone skips it.
**Computer monster (shared/bot.ts, STYLES and LEVELS in tuning.ts):** a random style each round (stalker, ambusher, chaser, prowler), kept secret. It learns hiding habits, notices opened doors, working computers, missing loot and flashlight beams, dodges gunfire, prefers people on their own, and goes away for a while after losing someone. The host picks easy, normal or hard. Scripted players alone (36 to 40 rounds): easy 61% out, normal 36%, hard 30%. Scripted groups of 3 on the hospital mostly run out of time, with the old monster too, so that number says little.
**Loose guns (shared/loot.ts):** outside locked rooms 2 to 4 pistols, 1 to 3 SMGs and 0 or 1 assault rifle, the most of each with 4 or more humans. Strong guns only behind red doors.
**Guns (Gus's BELOW Arsenal, client/src/guns.ts, tools/models/guns.py):** 1911 (`pistol`), Revolver, SMG, Compact SMG, Double-barrel, Battle rifle (his Pan LMG without the pan and front sight, key `rifle`), Drum LMG, Heavy LMG. `SPOTS` says where the hand, muzzle, sight and rail are on each, in cm from the grip. A detailed and a light version of each. Heavy pistol, pump, assault and hunting rifle are out for now: last in commit 321abed. No bullet streaks. Icons are traced from the models.
**Looks (shared/look.ts, client/src/wardrobe.ts):** the hall has a real mirror (three's Reflector, your own body on layer 1 so only it sees you) and a dressing table. Looks live in `Match.looks`, because a Player record is full at 63 fields. Saved in the browser as below.look, sent on join, only changeable in the lobby.
**Models (client/src/bodies.ts):** Quaternius men (8 outfits, cut into head, body, legs, feet and mixed by a hash of the player id, 5 skin tones) and Gus's own Meshy monster. Built by tools/models/*.py into client/public/models/*.pack. People play real clips; arms go to the gun or torch and knees bend for a crouch by code. The monster is animated entirely by code. Plain figures stand in until the files load. Hit sizes are unchanged. To do if Gus sends the Modular Women pack: add it to people.py (same skeleton) and mix the bot names again.
**Bots (shared/mate.ts, MATE and MATES in tuning.ts):** 0 to 7 computer looters, people first, 8 in all. Random character (helper, follower, loner, fighter, coward) and skill each round, kept secret. Only helpers talk; helpers and followers ask before tagging along and silence is a no; Use asks one along or sends it off. They work puzzles slowly on purpose (`MATE.rest`). `npx tsx tools/balance.ts` now runs these bots. The host picks the monster: computer, themselves, or a random person, never a bot. The server logs its load ("load with 7 bots").
**Address:** the page talks to the address it was opened from (`HOMES` in client/src/net.ts), because school networks can block onrender.com. Every push restarts the server and closes open rooms, so check the logs for "in room" first.
**Aim assist:** controller only, `steady()` in client/src/main.ts, on by default, in Settings. Not through walls or smoke.
**Audio:** Gus has ChatGPT working on it (client/src/audio.ts, client/public/audio/). Fetch before editing, don't overwrite it.
**Not built yet:** voice chat and radio, searchable drawers, slide and vault moves, saved gun builds.
**Where things are:** TEAM.md (plan and message formats), shared/ (rules and maps, no browser code, meant to move to Roblox), client/src/main.ts (joins it all), tools/bake.ts and tools/nav.ts (run by the build).

---

# Handoff

Phase 1 and the first playable round (Phase 3) are finished. Next: the rest of Phase 2 and Phase 4 in ROADMAP.md.

## Run
`npm install`, then `npm run dev`. Game at http://localhost:5173, server on port 2567. `npm test` runs all tests, `npm run check` checks types.
Phone preview with no server: `VITE_SOLO=1 npx vite build`, then publish everything in `dist/` to the private page.
Set `VITE_SERVER=wss://...` when building against a hosted server.

## Lighting (client/src/power.ts)
Gus's rule: barely see without a flashlight, but enough to move around. Four numbers at the top of `power.ts` (`GLOOM`): `trace` how much of the shapes shows in the dark, `lamps` the ceiling lights, `beam` the flashlight, `emergency` the red escape lights. The lobby stays bright. Zombies has its own number, `ward`: blue tubes that light the floor and walls under them hard and leave the rest dark (`harsh` in building.ts, only on a map with `def.horde`). Gus, Dec 31: harsh blue light, but too dark to make out a face across the room.
Mist (`client/src/mist.ts`, Gus: thin, everywhere, both modes) replaces three.js's fog inside every material: `MIST.thick`, `look` (how pale in the dark), `beam` (how much flashlights show in it).
Every room has its own circuit. `tools/bake.ts` writes `light-<map>.png` and `light-<map>.pack` (which two circuits light each spot), and `power.ts` works out each circuit from the round: Hunted rooms are dark until the breaker, halls fail as computers finish, escape is red, vault and exits glow only when open. Light under a shut door dims when something visible to the client really stands there.

## Online
Render free web service `below` (workspace "cool's workspace"), built from this branch on every push. Settings are in `render.yaml`. It sleeps after 15 idle minutes and takes about a minute to wake. Restarts end any match in progress, so don't push while people are playing.

`/check.html` on the live site tests the connection with two fake players and says if 3D is missing.

## Files
- `shared/tuning.ts` every balance number. `shared/map.ts` the building. `shared/sim.ts` movement and collision. `shared/match.ts` rules of a round. `shared/bot.ts` computer monster. `shared/circuit.ts` the switch puzzle. `shared/lightmap.ts` + `tools/bake.ts` baked light. `shared/state.ts` what the server sends.
- `server/room.ts` rooms, codes, input limits, reconnects.
- `client/src/` `main.ts` loop and menu, `input.ts` controls, `net.ts` prediction and other players, `scene.ts` the building, `board.ts` and `letters.ts` the tag-board menu (see UI in GAME_DESIGN.md), `audio.ts` sound, `walker.ts` the sound test, `props.ts` computers, loot, doors and generators, `board.ts` the menu board, `hud.ts` in-round display, `puzzle.ts` the switch panel.

## Tested Dec 30, 2026
- 34 automated tests, including the brief's acceptance table: speeds, 8 s sprint, half sprint, interrupted recovery, crawl space, full loop, no escaping the building, two clients by code with exact position match, wrong code, input flooding, drop and return.
- Two real browsers: joined by code, saw each other, keyboard and a simulated controller, phone-sized touch.

- Sound measured: 4 m to one side is over twice as loud in that ear, swaps when you turn, one wall removes the sharp part.
- 8 fake players: about 3% of one core on the workspace machine, 20 updates a second.

- Home screen: `client/public/manifest.webmanifest` + `icon-*.png` (drawn from the monster model). The menu sign `#homebtn` in `main.ts` uses the browser's own prompt when offered, otherwise says where to tap; hidden once installed. Checked at iPhone sizes and with a pretend prompt, not on a real phone.

## Hunted (test mode, from Gus's "BELOW / HUNTED" brief)
Second mode beside Heist, picked with the Mode sign. Built: step 1 of the brief's build order. Rules in `shared/hunted.ts`, every number in `HUNTED` and `PAWN` in `shared/tuning.ts`, tests in `test/hunted.test.ts`. `npx tsx tools/hunted.ts [people] [rounds] [level] [skill 0-1] [-v]` plays whole rounds with a simulated person.
- Works: bunker only; four sites in walking order, each breaker, hack (six pulses, kept if you leave), upload with waves, repair; one kind of pawn; blackout, announcement, 120 s bomb, computer Alpha let out, elevator called / boards / leaves early when all are on. Playing alone or up to 8 people online. Difficulty changes pawns and Alpha.
- `m.terminals` holds breaker, computer, breaker, computer... `kind` says which. `Game.fast` speeds Hunted's clocks up for tests.
- Pawns walk downhill on one shared distance map (`steps`), so many cost about the same as one.
- The Alpha (`alphabody.ts`) is 3.4 m and folds to fit: `headroom()` in hunted.ts measures the ceiling over and ahead of him, and shots use the same height. He still walks through anything 2.3 m high.
- Waves: three at each computer (`HUNTED.waves`), each after `hush` seconds of dark and a howl from the side it comes; some of the dead get up once (`rise`), shooting one on the floor stops it; at most `ring` go for one person. Computers only stand in large rooms (`roomy`). Pawn health is set for people with free guns. `tools/load.ts` times the rules.
- The giant (`GIANT` and `PAWNS.giant` in tuning.ts, Gus, Dec 31): host switch, on by default. Walks in once at a random time, slower than a walk, finds people by sight and noise, closes in on somebody now and then. `wound()` does his health: reels after enough damage, goes off for a while at each quarter lost, dead for good. Hide in front of him and he pulls you out. Fewer small ones come while he is on. `npx tsx tools/hunted.ts 1 10 normal 0.6 0 "" -giant`.
- Shop: a rack in the hall and a sign on the menu, Hunted only, everything free (Gus, Dec 31). `shared/shop.ts` reads the line that says what was picked, `client/src/shop.ts` is the screen, kept in this browser. Bots get a gun and a light vest. Saved guns are no longer used; money still is (`stash.ts`).
- Monster bodies are pooled and warmed up, and not posed out of sight (`avatar` in scene.ts).
- Pawn kinds (`PAWNS`, `WAVES`, `STALK`, `SCREAM` in tuning.ts): runner; crawler from computer 2, out of vents; stalker and screamer from 3; brute at 4. Looks in `pawnbody.ts`, one model reshaped per kind. A hit stops a scream. Rare kinds have a limit alive at once.
- Bots in Hunted (`team`, `fight` in `mate.ts`, `CREW` in tuning.ts): guard, fight, save, repair, leave each job to a person for 9 s before doing it, call and board the elevator, never hold it up, take only bandages and rounds. No order wheel, by Gus's choice; asking one to follow still works.
- Not built yet: taking over a bot when dead, more Alpha powers, the glass chamber, more ways out than one at a time, captions and shake settings.

## A person plays the Alpha (Hunted, Gus, Dec 31)

- The host picks on the Monster sign (computer, you, one of us). Alone, "you" needs bots to hunt. Numbers are `ALPHA` in shared/tuning.ts; rules in shared/hunted.ts (`led`, `order`, `hear`, `rage`, `alpha`).
- He is loose from the start with `tough` times the Heist monster's health and shield. No second Alpha and no giant come. In the escape he gets `fury` more shield. Dead is dead (Gus's choice), but his map keeps giving orders and waves get `mourn` bigger.
- His map is client/src/orders.ts: M, D-pad down, or a tap on the corner map. A tap goes to the closest room. Loud noises reach only him, rounded to 6 m (`ping`). He stands still while it is open. Not in VR.
- Balance came from computer-played rounds (`npx tsx tools/hunted.ts -alpha`): with tough 2.5 about half the team escaped, with 3.5 about a third. Not tuned with real people yet.

## Zombies (test mode, Gus, Dec 31)
Third mode on the Mode sign. Rules in `shared/horde.ts` (`Horde`, built on `Hunted`, made by `newHorde` because of the import circle), numbers in `ZOMBIES`, `PERKS`, `BOOSTS` in tuning.ts, tests in `test/zombies.test.ts`. `npx tsx tools/zombies.ts [people] [games] [level] [skill] [bots] [-v]` plays whole games.
- **Gus's picks:** the hospital's ground floor, his small monsters, points for guns and doors, boards, box, perks, upgrades, power-ups, any two guns (no parts) plus 1 gadget and 1 perk from the lobby. A bigger gun brings tougher early rounds (`MIGHT`, `ahead` in horde.ts, gone by round 15). Eight ammo boxes fill the gun in hand for `ZOMBIES.refill`; the 1911 never needs one. Brute every 5 rounds, giant from 10, Alpha at 15, 25... One kind only at 4 (crawlers), 8 (stalkers), 12...
- **Map:** `shared/maps/clinic.ts`, id "clinic", not on the map sign (`MAPS`), but in `BUILT`, which light and nav are baked for. A door's `lock` is a card colour, a price, or "boards" for a doorway only monsters use, each with a dark room ("den") behind it. `def.horde` says where everything stands.
- **Boards:** `Door.bar` 0 to 100, six planks. `envFor` leaves them out for people (you see and shoot through), `moveEnv` puts them back in (nobody walks through).
- **On screen:** `client/src/stands.ts` (wall guns, machines, box, bench, planks, power-ups), money and perks in `purse` in hud.ts. Money and perks live in lists on `Match`, because a player record is full.
- No round can stall: `stray` moves one that is stuck, `by` finds open floor near someone squeezed behind furniture, and the 1911 has endless rounds, shown as ∞ (Gus, Dec 31).
- Pretend players last about 8 rounds alone, 9 with 3 bots, on normal. No real person has played it.
- **Music** (`client/src/music.ts`, `client/public/audio/music/`): Gus's two ChatGPT packs, in Zombies and (Gus, Dec 31) Heist. In Heist it is quieter and the fight tracks start only when you can see the monster, so it never gives him away. Quiet tracks until something is within 13 m of you, then combat tracks; a stalker doesn't set it off. Each kind carries on where it left off. Eleanor's Answer plays when the game is over and is meant for the quest ending too. Its own Music row in the settings, on top of Volume.
- Not built yet: notes, tapes and the secret quest (Gus is getting the story from ChatGPT), more floors.

## 1v1 (test mode, Gus, Dec 31)
Fourth mode on the Mode sign, "duel". Rules in `shared/duel.ts` (`Duel`, built on `Hunted`), numbers in `DUEL`, maps in `shared/maps/duel.ts` (`DUELS`: boiler, subway), tests in `test/duel.test.ts`. `npx tsx tools/duel.ts [games] [level] [loadout]` plays whole matches, computer against computer.
- **Gus's picks:** first to 10 kills, back after 3 s, far away and out of sight. After 90 s without a death something comes in, and it leaves when anyone dies. Guns, parts, vest and gadgets come from the Hunted shop; with no main gun picked you get the battle rifle.
- Alone you play the computer (`Rival`); it gives up its place when a second person joins. A third person just makes it everyone for themselves.
- No names over heads, no watching the other one while dead. The lights fail for 5 s in every 47, for both. Aim assist works on people for controllers only.
- Headset, phone, controller and keyboard share rooms. Checked with an emulated headset and a phone-sized browser, never with real devices.

## Mini map (Zombies)
`client/src/minimap.ts`: corner map that turns with you, whole floor on M, D-pad down or a tap, and in VR a press of the gun hand's stick opens and shuts it over the other hand (Gus, Dec 31). Shows places, prices, locked doors and friends, never monsters.

## Late rounds: no more queueing
`SWARM` in shared/tuning.ts, used by `creatures()` in shared/hunted.ts. `wild` is 0 in Hunted and in rounds 1 and 2 of Zombies, and grows to 1 by round 10. Three parts: `findWays` (maps that lead to a spot behind, beside or ahead of someone without passing them), `swing` and the `shove` sum (each one moves away from the side its neighbours are on, circles while three are already biting), and `apart` (a crowd fills a hall instead of walking in file). `pen()` in horde.ts lets some climb out ahead of a runner. Brutes and the giant still just walk at you.
There is no hit marker and no ding for hitting a monster (Gus asked). The ding is only for the targets on the range.

## How the monsters move
Gus, Dec 31: stiff and lame before; he picked all four of broken and twitchy, fast and feral, slow and creepy, heavy and brutal. `client/src/jolt.ts` has the loose joints (springs that overshoot), what makes each one different (`oddOne`: bad leg, crooked head, dead arm), dying and getting up. `pawnbody.ts` and `alphabody.ts` do the poses.
- A bite event is the start of the windup, so the swing is paced to land at 0.6 of it, just when the damage does (`slam` in scene.ts).
- `Moving.look` and `near` are where you are from it and how close: heads follow you, runners claw as they close in, a stalker turns its head in notches.
- Runners limp on one leg without sliding (`dutyI`). Heads stay about where the server puts them, so headshots still match. Don't put a runner on all fours for that reason.
- To judge movement here, step the clock by hand and save every frame: real time draws at 1 to 3 frames a second on this machine.

## The one behind you (Heist and Hunted, Gus, Dec 31)
`client/src/haunt.ts` decides when and how, `haunted()` in main.ts gives him a body, sounds and the dark. Once or twice a round he stands behind you; look and the lights flicker him away, he slips round a corner, or (rarely) he is right there and screams. Only the one he visits sees him, so it lives on that player's own machine and the server knows nothing. Never within 20 m of a real monster. `below.haunt.soon("face")` on `#dev` calls one up.

## Heist's computers and monster (Gus, Dec 31)
`ROUND.need`, by how many play (bots count): 3 computers for one or two, up to 10 for eight, out of `extra` more (at most 12, `m.terminals`). `m.need` is how many it takes, `m.done` how many are on; the last one opens everything and the others come on by themselves. The Alpha's body is the monster of Heist too, at the same speed as before; the old one is `him` in the admin panel's `FORMS`.

## Key cards (Gus, Dec 31)
Ranks, lowest first, are the order of `CARDS` in items.ts: green, yellow, blue, red, black. A card opens its own doors and every lower one (`keyFor`). All five are in every Heist, each reachable with the ones below it. Bots never pick one up.

## Admin panel (Gus, Dec 31)
For Gus alone, and nobody is told when it is used. The secret code is `ADMIN_CODE` in the service's Environment on Render (8 or more letters or numbers, big and small count the same), never in this repository. Until he sets it, a short easy code works (`EASY` in server/code.ts, a hash). `server/code.ts` checks it, 8 wrong tries lock it for ten minutes. Rules: `shared/admin.ts` (give, scare, monster, safe, fly, heal, goto, bring, round). Page: `client/src/admin.ts`. Opens with B twice, the ` key, both sticks, or five taps on the title; in a headset with B twice once unlocked, or Y, Admin. The code stays on the device until Lock is pressed.
- Turning into the monster keeps everything he had (`kept`) and gives it back, also when he is killed as him. `FORMS`: which one, its health and speed. `m.forms` tells everyone what to draw, `m.free` who may fly.
- "fake": hits look real but stop at 12% health, and it comes back.

## Keypad and hands
`client/src/keypad.ts`: on the wall by the mirror in the hall, and floating from the menu in a headset (Join a friend's room, Enter a code). Four letters are a room, longer is the secret code. Push the keys or point and pull the trigger; on a flat screen look at a key and press Use.
In a headset things are taken by closing a hand on them, or pointing from a step away (`taker` in vr.ts, `grab` in match.ts). A no longer picks things up there (`seat.grabs`).

## Wall maps
`plans()` in kit.ts hangs "plan" boards in halls and lobbies on its own dice, so nothing else in a map moves. `client/src/plans.ts` draws one sheet per floor and a red arrow per board that points the way the reader faces.

## VR (client/src/vr.ts, loaded only when Enter VR is pressed)
The Enter VR sign shows where the browser has a headset (`immersive-vr`), and always on a Quest, where pressing it says why VR won't open (`whyNot`). Gus saw no sign on his Quest 2 on Dec 31, cause not known yet. Rooms, maps and difficulty are picked on the flat page first; inside, Y opens a small menu. Built for a Quest 2 and only ever run in an emulator (`iwer`, a dev dependency that never ships): no real headset, gunstock or frame rate has been tried.
- **Gun hand (right):** hold grip to hold the gun, trigger fires, A uses and picks up, B switches guns, stick turns, stick up heals, stick down throws gear, stick click crouches (in Zombies it opens and shuts the map).
- **Other hand (left):** grip in front of the gun steadies it, trigger grabs the magazine and takes a fresh one at the belt, stick walks where the head looks, stick click sprints, X flashlight, Y menu. Settings swap the hands, and snap (45 degrees) or smooth turning. Really crouching crouches.
- **Gunstock setup** (Y, Gunstock setup): stick up and down picks a line, left and right changes it by 0.5 cm or 0.5 degrees, held it repeats. The red dot is where the bullet lands. B leaves. Same six numbers in the settings card, saved in `below.settings` (`stockUp` and so on, `stock.ts`). One setup fits all six guns with a stock, because `grip.ts` puts every gun's sights at the same height over the hand.
- **Aiming spread:** gun raised to the eye, or two hands on it and standing still. Raised also walks at aiming speed, as on the flat screen.
- **Shots:** `Input.aim` is barrel yaw, pitch, and the gun's place from the eye. `cleanInput` checks it and keeps it within `GUN.reach`, `gunLine` in match.ts stops a hand put through a wall. Without `aim` nothing changed. An empty trigger in VR never starts a reload. The Player record and what others receive are untouched: they see the head's direction and the gun, like anyone.
- **Reload:** `vrreload.ts`. The server's own reload starts when the old magazine comes out, so it is never faster. Magazines are part of the gun models, so `CUT` in vr.ts says where to slice them off.
- **Sights (Gus, Dec 31):** `vrsights.ts`, names in `sightnames.ts`. One choice for every gun, free, in the Y menu and the settings card: red dot, holo, ACOG, none, with a shape and a color for the mark. Only looks: a sight found in a round still gives its steadier aim. The mark is drawn by angle from the bullet's line 12 m out, so it only shows to the eye behind the glass. The ACOG draws the place a second time (512 px, 3x) only while it is at the eye: about 50 extra draw calls.
- **Magazine light (Gus, Dec 31):** `reload.light` says gun or belt, `magLight` in vrreload.ts draws it: a glow, a shining magazine at the hip and beads running there from the free hand.
- **Panels:** `vrpanels.ts` reads its words off the flat HUD, which keeps running underneath. `vrpuzzle.ts` paints the open puzzle onto a card. `raf.ts` keeps puzzles moving, because a headset stops the page's own frames.
- **Zombies in VR:** everything is bought with A. The VR menu has Mode, Difficulty, Bots, the loadout and Host a private room: it presses the flat page's own tags, so both always agree. Next game starts by itself. Emulator scripts drew 14 monsters at about 350 draw calls and 240,000 triangles for both eyes.
- **Not in VR:** the bag, workbench and wardrobe, the Alpha's map, the monster's claws, watching others after you are out, the hall mirror.

## Not tested
- A real controller, a real phone, a real school laptop, and play over the internet (only on one machine). No frame rate measured. No full round played by people yet.

## Rules
- Never publish publicly or turn on Vercel builds without Gus's yes. `vercel.json` switches builds off on this branch.
- The repo is public: keep the brief's screenshots and any secrets out of it.
