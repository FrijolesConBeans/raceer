# BELOW: design and decisions

First-person extraction horror for 2-8 players in a browser. One plays the monster, the rest loot an underground facility.
The full 17-page brief is `BELOW-Game-and-Sound-Plan.pdf` in Gus's email (Dec 30, 2026, 1:10 PM); pages 14-17 are sound. It replaces the 13-page one. It holds every table. Read the page you need for the phase you're on.

## Gus's decisions (Dec 30, 2026)
- Lives on the `below` branch of raceer. Dusk Rally and `main` are not touched. BELOW moves to its own site when finished.
- Once the exits are sealed a round timer runs. When it ends, trapped humans lose and lose their loot.
- Humans can hurt each other, at reduced damage.
- Escaped money is saved up and buys gear. The brief left this open. It needs player accounts or saves, and must not make rich players unbeatable.
- Keyboard + mouse and controller both, from the start.
- A fly-through-walls mode for looking around. Alone only, never in a room.
- Gus has no computer right now: no local Blender, no local server. Show him work through a private page he can open on his phone.

- The monster stays a plain, untextured placeholder shape until Gus says otherwise.
- UI: he rejected the first look for feeling like other AI games. The tag board is the answer.

## Technical choices
- Three.js + TypeScript, Colyseus server in charge of everything, one shared movement function.
- **No physics library.** The brief suggested Rapier. It hitched on flat floors in tests, and the building is all straight boxes, so `shared/sim.ts` does its own collision. If slanted or round collision is ever needed, that is the place to change.
- All lamp light is worked out at build time by `tools/bake.ts` into one picture. Change a lamp or wall in `shared/map.ts` and it rebuilds. Only your own flashlight casts live shadows.
- `shared/match.ts` holds every rule. The server runs it for rooms and the browser runs it for playing alone, so they can never disagree.
- Not in the brief, picked by Claude, change in `shared/tuning.ts`: stamina refills in 10 s after a 1 s rest; after running dry you need 1.6 s of stamina before sprinting again; crouch speed 2.2 m/s.

## Sound
- Sounds come from game events. Never play the 30-second chase demo as a track: it would give away a chase that isn't happening.
- `audio.ts` `voice()` is the one path from a sound to an ear: wall count dulls it, distance fades it, HRTF gives direction, one shared echo.
- Stalker lasts 8 s (picked by Claude, no length in the brief). When the real monster exists the server must decide it. Clients still receive its position, so a cheater could see it: hide it server-side in Phase 3.

## UI: the tag board
Miners hang a numbered brass check before going down; a check still hanging at the end of the shift is someone who didn't come back. The menu is that board, and every later menu belongs on it.
- **The paint means something.** Pale half is "Up top": things you choose. Dark half is "Below": who is in the building. One hook per seat, eight in all, empty ones showing worn paint where tags used to swing.
- **Later screens:** a tag that got out moves to the pale half, a tag left on the dark half was lost. Same tags, same hooks, no separate results page. Gear and money go on the board or on printed cards pinned to it.
- **Metal tells you the kind.** Brass: play, or a switch that is on. Zinc: tools, leaving, a switch that is off. Red: lost connection, lost players and low health. Shapes differ so tags aren't a row of matching boxes.
- **Colours:** pale paint `#b9bfa6`, dark paint `#1f4a41`, brass `#bd9854`, zinc `#949c9a`, red `#7d2618`, card `#d8d3bf`. No orange accent.
- **Lettering:** our own alphabet in `client/src/letters.ts`, struck unevenly into tags and brushed onto paint. Adding a character means drawing it there. Printed cards, messages and in-game text use Besley from Google Fonts, falling back to Georgia. Sentence case, plain words.
- **The flashlight is the pointer.** Mouse, finger, keyboard focus and right stick move one beam. It is a bonus: every label must reach 4.5:1 contrast with the beam elsewhere.
- **How it works:** real buttons decide the layout, `client/src/board.ts` paints and lights metal under them and draws only when something changes. Without WebGL the same buttons show as a flat painted board. A new menu choice is a `<button data-shape data-metal>` in the nav; shapes are eight, round, six, arch, oblong.
- **In the game:** no panels, no board. White text with a dark edge. The sprint bar is Gus's exact brief; don't restyle it.

## Risks to settle
- Balance picks by Claude: 5 shots a second, 1.5 s reload, one pistol per two humans, 90 s lockdown, 20 min round limit, 45 s per puzzle. The computer monster (`BOT`) is weaker than a player on purpose: at full strength it beat a scripted lone player 16 times out of 16; now that player escapes 5 of 16 without a gun.
- The brief has gun damage but no fire rates. Seven people focusing the monster could end it in seconds. Set fire rates in Phase 3 and test with 7.
- Voice chat needs WebRTC and usually a relay server.
- The Quaternius pack may lack crawl, revive and terminal animations. List what is there before Phase 2 uses it.
