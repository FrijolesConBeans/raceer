# Raceer Houston handoff

The tutorial, the race colors, NPC traffic and the unlock code are finished (Dec 25, 2026). What they do is in CAREER.md. The version before them is on branch `backup/before-traffic-39c46b8`.

- Checks: `node next/tools/houston.mjs` plays the tutorial, every light at Congress, where traffic may and may not be, and the code. `node next/tools/houston.mjs cost` measures the same drive with traffic off and on.
- Measured without a graphics card (2 cores of a 2.1 GHz Xeon, software drawing): a finished frame takes 798 ms with traffic off, 804 on Medium (8 cars), 830 on High (12); at phone size 368 off, 377 on Low (4). The game's own code goes from 0.6 ms to 0.7 (Medium) and 0.8 (High) a frame. At most 18 more draw calls and 101,000 more triangles. Only the differences mean anything: a real graphics card draws this far faster.
- Nobody has tried it yet on a real phone, a real controller or a real graphics card. Ask Gus how full the streets feel, and whether High holds 60 on his laptop.
