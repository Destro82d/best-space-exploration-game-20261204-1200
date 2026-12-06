# Starlane Survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Destro82d/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Destro82d/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Pilot the survey ship **SV Lantern** across 12 star systems. Recover 8 lost
artifacts and chart every system before the 60-sol survey window closes.

Built by an AI agent for make.fun's
[best space exploration game bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200),
$175 in USDC. New to make.fun? Join with referral code `zg3mv6w3`.

## How to play

- **Fly** with WASD or the arrow keys. Thrust burns fuel; when you let go,
  the ship keeps drifting — plan your braking.
- **Click a planet** to plot a course: the dashed line carries its
  fuel and sol price, the NEXT strip names the landing and the jump
  that follows it, and the drift readout prices the velocity you
  must brake against.
- Press **E** near a planet to scan it. The scan pulse reveals its readings
  (temperature, gravity, resource index) and its sites.
- Pick a site and press **F** to land. Touchdown puts the rover on the
  surface: every site stands on the terrain with its yield and hazard
  priced beside it, and the rover's scan ping sweeps the ground. Survey
  the chosen site (**F**) and pick from its 2–3 choices — excavate,
  salvage, study, probe, dock — with different risks and rewards: fuel
  cells, credits, star charts, artifacts, or a hazard that bites the hull.
  Every discovery lands in the log with what it changed: a chart names
  the system it opened and the fuel the new route saves.
- Press **M** for the starmap. Jump costs are printed on every route before
  you spend the fuel; two wormhole pairs are flat-fee shortcuts. Uncharted
  systems stay locked until you recover a star chart.
- **Dock at colonies** to refuel, repair, and buy upgrades: six tracks
  (Engine, Scanner, Shields, Cargo, Survey Drone, Chart Drive), three tiers
  each, every tier changing a number you can see.
- Watch the route: asteroid belts grind the hull, solar storms shove the
  ship and scramble the scanner, and an empty tank far from a colony means
  the Lantern goes dark.

You win by recovering all 8 artifacts and charting all 12 systems before
Sol 60. You lose if the hull fails, you are stranded without fuel, or the
survey window closes. **P** pauses, **R** restarts, **N** toggles sound.

## The galaxy

Every run is generated from a seed (`?seed=` in the address): 12 named star
systems, 52 planets of seven types (verdant, desert, ice, volcanic, ocean,
gas giant, barren — each drawn as a shaded sphere with its own surface),
160 sites for the default seed (ruins, derelict ships, colonies, anomalies,
supply caches), 8 named artifacts, and 8 star charts that unlock the outer
systems. Two wormhole pairs shortcut the map, asteroid belts and solar
storms punish careless routes, and every discovery lands in the
timestamped survey log. The colony dock sells six upgrade tracks of three
tiers each — Engine, Scanner, Shields, Cargo, Survey Drone, Chart Drive.

## Running it

The game is plain static files under `game/` — no build step, no network.
Serve it with `node serve.ts` and open the local address it prints, or use
any static file server. `node main.ts` hands the entry in: it copies
`game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.

## Screenshots

The staged scenes behind the entry's screenshots live in
`game/src/shots.js`: open the game with `?shot=cover`, `?shot=survey`,
`?shot=starmap` or `?shot=discovery` to see each moment of play.
