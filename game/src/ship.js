// ship.js — the SV Lantern in flight: thrust and drift physics,
// fuel burn, asteroid-belt damage, solar storms, and the stranded
// check that ends a run when the tanks run dry far from a dock.

import { SECTOR_WIDTH, SECTOR_HEIGHT } from './galaxy.js';
import {
  thrustFuelPerSecond, thrustPower, beltDamagePerSecond, showToast, SOL_SECONDS,
} from './state.js';
import { addLogEntry } from './log.js';
import { clampNumber } from './rng.js';
import { engineDampingRate, shieldMitigation, powerPips } from './power.js';
import { crewEvent } from './crew.js';

// Drift damping now comes from the reactor: Engines pips brake
// the ship as well as push it, so allocation is felt in the hands.
export const MAX_SPEED = 330;

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

// The drift readout by the ship: speed and compass heading read
// straight off the velocity the physics is carrying, so the
// numbers on screen are the drift the player must brake against.
export function shipDrift(ship) {
  const speed = Math.round(shipSpeed(ship));
  const heading = ((Math.atan2(ship.vx, -ship.vy) * 180) / Math.PI + 360) % 360;
  return { speed, heading: Math.round(heading) % 360 };
}

// The readout as one line of instrument text, heading padded
// the way a compass card prints it.
export function formatDrift(ship) {
  const drift = shipDrift(ship);
  return `DRIFT ${drift.speed} m/s · HDG ${String(drift.heading).padStart(3, '0')}°`;
}

// What the plotted course to a planet will cost: fuel to burn
// the distance at full thrust, and sols for the flight plus the
// landing the game charges on touchdown. Priced from the same
// thrust numbers the physics spends, never invented.
export function courseEstimate(game, planet) {
  const distance = Math.max(0,
    Math.hypot(planet.x - game.ship.x, planet.y - game.ship.y) - planet.radius);
  const flightSeconds = distance / MAX_SPEED;
  const fuel = Math.max(1, Math.ceil(flightSeconds * thrustFuelPerSecond(game)));
  const sols = Math.round((flightSeconds / SOL_SECONDS + 0.2) * 10) / 10;
  return { fuel, sols, distance: Math.round(distance) };
}

// One physics step. `input` is { up, down, left, right } booleans.
export function updateShip(game, input, dt, audio) {
  const ship = game.ship;
  let ax = 0;
  let ay = 0;
  if (input.up) ay -= 1;
  if (input.down) ay += 1;
  if (input.left) ax -= 1;
  if (input.right) ax += 1;
  const thrusting = (ax !== 0 || ay !== 0) && game.fuel > 0;
  ship.thrusting = thrusting;

  if (thrusting) {
    const length = Math.hypot(ax, ay);
    const power = thrustPower(game);
    ship.vx += (ax / length) * power * dt;
    ship.vy += (ay / length) * power * dt;
    ship.angle = Math.atan2(ay, ax);
    game.fuel = Math.max(0, game.fuel - thrustFuelPerSecond(game) * dt);
    if (audio) audio.setThrust(true);
    // Exhaust sparks stream from the engine while it burns.
    if (game.particles.length < 220) {
      const backX = ship.x - Math.cos(ship.angle) * 20;
      const backY = ship.y - Math.sin(ship.angle) * 20;
      game.particles.push({
        x: backX, y: backY,
        vx: -Math.cos(ship.angle) * 90 + (Math.random() - 0.5) * 40,
        vy: -Math.sin(ship.angle) * 90 + (Math.random() - 0.5) * 40,
        life: 0.45, maxLife: 0.45, color: '#57d7ff', size: 2,
      });
    }
  } else {
    if (audio) audio.setThrust(false);
    if (shipSpeed(ship) > 12) ship.angle = Math.atan2(ship.vy, ship.vx);
  }

  // Solar storms shove the ship sideways while they blow.
  if (game.storm.active) {
    ship.vx += Math.sin(game.time * 1.7) * 55 * dt;
    ship.vy += Math.cos(game.time * 1.3) * 40 * dt;
  }

  const damping = Math.exp(-engineDampingRate(game) * dt);
  ship.vx *= damping;
  ship.vy *= damping;
  const speed = shipSpeed(ship);
  if (speed > MAX_SPEED) {
    ship.vx = (ship.vx / speed) * MAX_SPEED;
    ship.vy = (ship.vy / speed) * MAX_SPEED;
  }

  ship.x = clampNumber(ship.x + ship.vx * dt, 30, SECTOR_WIDTH - 30);
  ship.y = clampNumber(ship.y + ship.vy * dt, 30, SECTOR_HEIGHT - 30);

  // Drift trail: a fading ribbon behind the ship.
  ship.trail.unshift({ x: ship.x, y: ship.y, life: 1 });
  if (ship.trail.length > 42) ship.trail.length = 42;
  ship.trail.forEach((point) => { point.life -= dt * 0.9; });

  updateBeltDamage(game, dt, audio);
  updateStorm(game, dt);
  updateHazard(game, dt, audio);
  updateStranded(game, dt);
}

// ---- timed hazard events: shelter by a planet or take the hit ----

const HAZARD_NAMES = ['GLASS STORM', 'SOLAR FLARE', 'MICROMETEOR SWARM'];
export const HAZARD_WARNING_SECONDS = 8;
export const SHELTER_CLEARANCE = 150; // world units beyond the disc

// The hull a hazard hit would take right now: the raw blow
// minus what the Shields allocation and plating absorb.
export function hazardDamageFor(game) {
  const raw = 6 + ((game.hazard ? game.hazard.count : 0) % 3) * 2;
  return Math.max(2, raw - shieldMitigation(game) - game.upgrades.shields);
}

export function hazardPlanet(game) {
  if (!game.hazard || !game.hazard.planetId) return null;
  const system = game.galaxy.systems[game.systemId];
  return system.planets.find((planet) => planet.id === game.hazard.planetId) || null;
}

export function isSheltered(game) {
  const planet = hazardPlanet(game);
  if (!planet) return false;
  const distance = Math.hypot(planet.x - game.ship.x, planet.y - game.ship.y);
  return distance <= planet.radius + SHELTER_CLEARANCE;
}

// The warning banner's one line: what is coming, when, where to
// hide, and what it costs to be caught out — shields included.
export function hazardBannerText(game) {
  const planet = hazardPlanet(game);
  if (!planet) return '';
  const seconds = Math.max(1, Math.ceil(game.hazard.t));
  const shields = powerPips(game, 'shields');
  const sheltered = isSheltered(game);
  return sheltered
    ? `${game.hazard.name} IN ${seconds}s — SHELTERED BY ${planet.name.toUpperCase()}`
    : `${game.hazard.name} IN ${seconds}s — shelter by ${planet.name} or hull −${hazardDamageFor(game)} (shields ${shields})`;
}

function nearestPlanet(game) {
  const system = game.galaxy.systems[game.systemId];
  let best = null;
  let bestDistance = Infinity;
  system.planets.forEach((planet) => {
    const distance = Math.hypot(planet.x - game.ship.x, planet.y - game.ship.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = planet;
    }
  });
  return best;
}

// The event clock: quiet, then an 8-second warning with the
// shelter planet named, then the hit lands on whoever is out.
export function updateHazard(game, dt, audio) {
  const hazard = game.hazard;
  if (!hazard || game.endState) return;
  if (hazard.phase === 'idle') {
    hazard.nextIn -= dt;
    if (hazard.nextIn > 0) return;
    const planet = nearestPlanet(game);
    if (!planet) return;
    hazard.phase = 'warning';
    hazard.t = HAZARD_WARNING_SECONDS;
    hazard.planetId = planet.id;
    hazard.name = HAZARD_NAMES[hazard.count % HAZARD_NAMES.length];
    showToast(game, `${hazard.name} IN ${HAZARD_WARNING_SECONDS}s — SHELTER BY ${planet.name.toUpperCase()}`);
    addLogEntry(game, 'hazard',
      `${hazard.name} forming — shelter by ${planet.name} or hull −${hazardDamageFor(game)}.`);
    if (audio) audio.alarm();
    return;
  }
  if (hazard.phase === 'warning') {
    hazard.t -= dt;
    if (hazard.t > 0) return;
    const planet = hazardPlanet(game);
    hazard.phase = 'hit';
    hazard.t = 2.2;
    if (isSheltered(game)) {
      addLogEntry(game, 'hazard',
        `${hazard.name} broke over ${planet ? planet.name : 'the shelter'} — the Lantern rode it out in its shadow.`);
      showToast(game, 'SHELTERED — NO DAMAGE');
      crewEvent(game, 'shelter');
    } else {
      damageHull(game, hazardDamageFor(game), `a ${hazard.name.toLowerCase()}`, audio);
      crewEvent(game, 'hazard');
    }
    hazard.count += 1;
    return;
  }
  // hit: the streaks blow through, then the sector goes quiet.
  hazard.t -= dt;
  if (hazard.t <= 0) {
    hazard.phase = 'idle';
    hazard.planetId = null;
    hazard.nextIn = 42 + Math.random() * 26;
  }
}

function insideBelt(game, belt) {
  const dx = (game.ship.x - belt.x) / belt.radiusX;
  const dy = (game.ship.y - belt.y) / belt.radiusY;
  const ring = dx * dx + dy * dy;
  return ring > 0.45 && ring < 1.25;
}

function updateBeltDamage(game, dt, audio) {
  const system = game.galaxy.systems[game.systemId];
  const inBelt = system.belts.some((belt) => insideBelt(game, belt));
  game.inBelt = inBelt;
  if (inBelt) {
    damageHull(game, beltDamagePerSecond(game) * dt, 'asteroid belt', audio, true);
  }
}

// Hull damage with screen shake; quiet damage (belts) shakes less.
export function damageHull(game, amount, cause, audio, quiet = false) {
  if (amount <= 0) return;
  game.hull = Math.max(0, game.hull - amount);
  game.shake = Math.max(game.shake, quiet ? 2.5 : 7);
  if (!quiet) {
    game.stats.hazards += 1;
    addLogEntry(game, 'hazard', `Hull damage from ${cause}: -${Math.round(amount)} integrity.`);
    showToast(game, `HULL DAMAGE — ${cause.toUpperCase()}`);
    if (audio) audio.alarm();
  }
  if (game.hull <= 0) {
    game.endState = { won: false, reason: `The SV Lantern broke up after ${cause}.` };
    game.view = 'end';
  }
}

function updateStorm(game, dt) {
  const storm = game.storm;
  if (storm.scramble > 0) storm.scramble -= dt;
  if (storm.active) {
    storm.t -= dt;
    if (storm.t <= 0) {
      storm.active = false;
      storm.nextIn = 55 + Math.random() * 50;
      addLogEntry(game, 'info', 'Solar storm passed. Scanner clear.');
    }
    return;
  }
  storm.nextIn -= dt;
  if (storm.nextIn <= 0) {
    storm.active = true;
    storm.t = 9;
    storm.scramble = 6;
    showToast(game, 'SOLAR STORM — SCANNER SCRAMBLED');
    addLogEntry(game, 'hazard', 'Solar storm: drift push, scanner scrambled for a few seconds.');
  }
}

// Stranded: no fuel, barely moving, and no colony within drift reach.
function updateStranded(game, dt) {
  if (game.fuel > 0 || game.endState) {
    game.strandedTimer = 0;
    return;
  }
  const system = game.galaxy.systems[game.systemId];
  let nearestColony = Infinity;
  system.planets.forEach((planet) => {
    if (planet.sites.some((site) => site.type === 'colony')) {
      nearestColony = Math.min(nearestColony,
        Math.hypot(planet.x - game.ship.x, planet.y - game.ship.y));
    }
  });
  const drifting = shipSpeed(game.ship) > 26;
  if (!drifting && nearestColony > 460) {
    game.strandedTimer += dt;
    if (game.strandedTimer > 2.5) {
      game.endState = {
        won: false,
        reason: 'Stranded: tanks dry, no colony in drift reach. The Lantern goes dark.',
      };
      game.view = 'end';
    }
  } else {
    game.strandedTimer = 0;
  }
}

// The planet nearest the ship, if it is inside scan range.
export function nearestPlanetInRange(game, range) {
  const system = game.galaxy.systems[game.systemId];
  let best = null;
  let bestDistance = Infinity;
  system.planets.forEach((planet) => {
    const distance = Math.hypot(planet.x - game.ship.x, planet.y - game.ship.y)
      - planet.radius;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = planet;
    }
  });
  return bestDistance <= range ? best : null;
}
