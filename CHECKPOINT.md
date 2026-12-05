# CHECKPOINT — Starlane Survey (best-space-exploration-game-20261204-1200)

Core loop playable and first screenshots taken. Written at the
checkpoint stage; final verification results are appended below.

## Files

- `main.ts` (45 lines) — hand-in: copies game/ + screenshots/, writes dossier.json
- `serve.ts` (75) — local static server for play-testing
- `vendor/makefun-game.ts` — kit copy, byte-unchanged (sha256 dc671875…)
- `game/index.html` (31) — canvas page, loads src/main.js as a module
- `game/src/main.js` (292) — boot, game loop, actions, jump logic
- `game/src/state.js` (143) — run state, derived stats, progress helpers
- `game/src/rng.js` (65) — seeded RNG (mulberry32) + shuffle
- `game/src/galaxy.js` (297) — 12 systems, 52 planets, sites, artifacts, charts
- `game/src/ship.js` (179) — thrust/drift physics, fuel, belts, storms, stranded
- `game/src/render-sector.js` (328) — flight view, parallax, ship, scan pulse
- `game/src/render-planets.js` (281) — shaded planets per type, rings, moons
- `game/src/render-starmap.js` (219) — starmap, route costs, wormholes
- `game/src/hud.js` (328) — resource bar, minimap, log panel, title/end screens
- `game/src/survey.js` (485) — scan, land, site choices, survey/site panels
- `game/src/dock.js` (205) — refuel, repair, 6 upgrade tracks × 3 tiers
- `game/src/log.js` (30) — timestamped survey log
- `game/src/input.js` (81) — keyboard + mouse
- `game/src/audio.js` (100) — WebAudio synth sounds, mute toggle
- `game/src/shots.js` (217) — staged ?shot= scenes for screenshots
- `README.md`, `LICENSE` (MIT, SPDX line), `.gitignore`, `shots.json`

## Screenshots (1280×800 JPEG, real renders via ?shot= scenes)

- `screenshots/1-cover.jpg` — 116,116 bytes — sector flight, ship plume, planets, HUD, log, minimap
- `screenshots/2-survey.jpg` — 119,056 bytes — planet survey panel, readings, site list, scan rings
- `screenshots/3-starmap.jpg` — 141,651 bytes — 12-system starmap, fuel costs, highlighted route
- `screenshots/4-discovery.jpg` — 134,984 bytes — artifact discovery card + toast + log entry

## Verification so far

- Galaxy generation (seed lantern-7): 12 systems, 52 planets, 160 sites,
  8 artifacts placed, 8 charts placed, a colony in every system,
  planet types 7–8 each across all seven types.
- Headless logic run: scan → survey → land → site choice → credits;
  dock upgrade purchase changes scan radius; refuel works.
- Simulated full playthrough: chart chain unlocks all 12 systems,
  all 8 artifacts recovered, win state triggers.
- Browser renders: cover, survey, starmap, discovery and title scenes
  all render non-blank and distinct; no page/console errors reported
  by the screenshot tool across all renders.
- `main.ts` run twice into two output dirs: byte-identical
  (diff clean); dossier.json 804,629 bytes, sha256 de3b6ebd….
- Caps: game/ 16 files, 117,109 bytes; index.html 1,307 bytes;
  4 screenshots, each ≤ 256 KiB at 1280×800.
- No network references, eval or Function constructors in game/.

## Final verification (after the polish pass)

- Re-ran `main.ts` twice after the last code change: outputs
  byte-identical again, same dossier sha256 de3b6ebd….
- Read the converted `1-cover.jpg` back at full size: ship, plume,
  two planets, star, belt, HUD, log and minimap all read clearly.
- Every source file's final content came from at least two
  write/edit messages (initial write plus a genuine revision).
- Remaining known gaps, honestly: the cover's two staged planets are
  both volcanic worlds (no different-type pair fits the clear frame
  in that system); interactive play was verified by headless logic
  runs plus staged browser renders, not by a scripted browser
  click-through; the survey scene's gas giant has no rings for the
  default seed.

## V2 round-1 rescue (Dec 5)

v1 ranked 860 of 8,971 in blind round 1. V2 fixes exactly the
visual defects the neighbours exposed; game numbers, galaxy
generation and the core loop are unchanged.

Fixes per shot:

- Cover (`1-cover.jpg`): restaged on ringed gas giant Neszan I
  (Lantern Reach) at 1.3x sector display scale — frame-filling
  planet, ship large and fully clear of the disc with plume and
  drift trail, scan caught at 78% (expanding ring, SCANNING pill,
  planet chip: type, sites unexplored, resource index, hazard),
  textured star (corona rays + granulation), belt rocks as shaded
  polygons, labels on dark pills below the rings.
- Survey (`2-survey.jpg`): Bribri IV with rings (gas giants always
  render rings), clean banding + storm spot (white swirls removed),
  moon parked clear of the rings, panel rebuilt so all 4 site rows
  sit fully above LAND, per-site yield/hazard text from the seeded
  outcome preview (drone-gated hazard), selected-site decision line.
- Discovery (`4-discovery.jpg`): Vexun I upper-left, ship fully
  visible below the card, no planet behind the log, artifact icon
  cleaned (pedestal bar removed, progress dots added).
- Starmap (`3-starmap.jpg`): kept; re-rendered, route line, fuel
  costs and fuel-after-jump still read.
- Support: sector planets draw at 1.3x display scale, ship at 1.7x,
  labels draw after the scan pulse so no ring strikes through a
  name, flight labels step aside while panels are open, staged
  cameras no longer drift under the follow lerp.

Verification (Dec 5):

- `main.ts` twice into two dirs: byte-identical (diff clean);
  dossier.json 915,649 bytes, sha256 e8e9566c….
- Headless Chrome: all 4 ?shot= scenes render non-blank and
  distinct, no page/console errors; scripted browser play-through
  (Enter, thrust, starmap, scan, land, site choice) passed with no
  errors; Node logic run confirmed thrust/scan/land/dock/jump and
  that the survey yield preview matches the granted outcome.
- Screenshots read back at full size: every fix-list item confirmed
  visually. Caps: 4 JPEGs at 1280x800 — 151,531 / 136,719 /
  141,006 / 151,707 bytes (each ≤ 256 KiB); game/ 16 files,
  135,518 bytes; index.html 1,307 bytes; vendor/makefun-game.ts
  byte-unchanged; no eval, Function or http(s) references in game/.
- Known gaps, honestly: all four Bribri IV sites preview hazard
  low for this seed (yields still differ, so the choice reads);
  the discovery planet's ring tip passes behind the artifact card
  (disc fully clear); the cover scan arc passes under the minimap
  corner. None blocks a fix-list item.
