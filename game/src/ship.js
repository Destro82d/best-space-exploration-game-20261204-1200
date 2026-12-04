// ship.js — the SV Lantern in flight: thrust and drift physics,
// fuel burn, asteroid-belt damage, solar storms, and the stranded
// check that ends a run when the tanks run dry far from a dock.

import { SECTOR_WIDTH, SECTOR_HEIGHT } from './galaxy.js';
import { thrustFuelPerSecond, thrustPower, beltDamagePerSecond, showToast } from './state.js';
import { addLogEntry } from './log.js';
import { clampNumber } from './rng.js';

const DRIFT_DAMPING = 0.14; // velocity fades slowly: drift is real
const MAX_SPEED = 330;

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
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

  const damping = Math.exp(-DRIFT_DAMPING * dt);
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
  updateStranded(game, dt);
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
