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

## Technical choices
- Three.js + TypeScript, Colyseus server in charge of everything, one shared movement function.
- **No physics library.** The brief suggested Rapier. It hitched on flat floors in tests, and the building is all straight boxes, so `shared/sim.ts` does its own collision. If slanted or round collision is ever needed, that is the place to change.
- Lamp shadows are drawn once. Only your own flashlight casts live shadows.
- Not in the brief, picked by Claude, change in `shared/tuning.ts`: stamina refills in 10 s after a 1 s rest; after running dry you need 1.6 s of stamina before sprinting again; crouch speed 2.2 m/s.

## Sound
- Sounds come from game events. Never play the 30-second chase demo as a track: it would give away a chase that isn't happening.
- `audio.ts` `voice()` is the one path from a sound to an ear: wall count dulls it, distance fades it, HRTF gives direction, one shared echo.
- Stalker lasts 8 s (picked by Claude, no length in the brief). When the real monster exists the server must decide it. Clients still receive its position, so a cheater could see it: hide it server-side in Phase 3.

## Risks to settle
- The brief has gun damage but no fire rates. Seven people focusing the monster could end it in seconds. Set fire rates in Phase 3 and test with 7.
- Voice chat needs WebRTC and usually a relay server.
- The Quaternius pack may lack crawl, revive and terminal animations. List what is there before Phase 2 uses it.
