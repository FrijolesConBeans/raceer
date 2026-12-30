# Handoff

Phase 1 is finished. Next unfinished step: Phase 2 in ROADMAP.md.

## Run
`npm install`, then `npm run dev`. Game at http://localhost:5173, server on port 2567. `npm test` runs all tests, `npm run check` checks types.
Phone preview with no server: `VITE_SOLO=1 npx vite build`, then publish everything in `dist/` to the private page.
Set `VITE_SERVER=wss://...` when building against a hosted server.

## Files
- `shared/tuning.ts` every balance number. `shared/map.ts` the building. `shared/sim.ts` movement and collision. `shared/state.ts` what the server sends.
- `server/room.ts` rooms, codes, input limits, reconnects.
- `client/src/` `main.ts` loop and menu, `input.ts` controls, `net.ts` prediction and other players, `scene.ts` everything drawn.

## Tested Dec 30, 2026
- 14 automated tests: speeds, 8 s sprint, half sprint, interrupted recovery, crawl space, full loop, no escaping the building, two clients by code with exact position match, wrong code, input flooding, drop and return.
- Two real browsers: joined by code, saw each other, keyboard and a simulated controller, phone-sized touch.

## Not tested
- A real controller, a real phone, a real school laptop, and play over the internet (only on one machine). No frame rate measured.

## Rules
- Never publish publicly or turn on Vercel builds without Gus's yes. `vercel.json` switches builds off on this branch.
- The repo is public: keep the brief's screenshots and any secrets out of it.
