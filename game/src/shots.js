// shots.js — staged scenes for the entry's screenshots. Opening the
// game with ?shot=cover (or survey, starmap, discovery) arranges a
// real moment of play — same code, same rendering — so the maker
// can photograph the game at its most complete. The clock freezes
// so each scene holds still for the camera.

import { addLogEntry } from './log.js';
import { burstParticles } from './state.js';

function chartSystems(game, count) {
  game.galaxy.systems.forEach((system, index) => {
    system.charted = index < count;
  });
}

function seedSurveyLog(game) {
  game.log.length = 0;
  game.sol = 9.4;
  addLogEntry(game, 'discovery', 'Scanned a verdant world: 4 sites, resources 71/100.');
  game.sol = 11.2;
  addLogEntry(game, 'discovery', 'Relics in the deep vault sell for 74 credits.');
  game.sol = 12.6;
  addLogEntry(game, 'chart', 'Star chart recovered: 5 of 12 systems charted.');
  game.sol = 13.8;
  addLogEntry(game, 'artifact', 'ARTIFACT RECOVERED: The Brass Astrolabe (1 of 8).');
  game.sol = 14.2;
  addLogEntry(game, 'jump', 'Jumped to a neighbouring system (11 fuel).');
  game.sol = 14.2;
}

// Screen-space staging helpers. The sector draws planets at 1.3x
// their world radius, so clearance checks use the drawn size.
const SHOT_PLANET_SCALE = 1.3;

function clampCamera(value, max) {
  return Math.max(0, Math.min(max, value));
}

function discClearOfRect(sx, sy, radius, rect) {
  const nearX = Math.max(rect.x, Math.min(rect.x + rect.w, sx));
  const nearY = Math.max(rect.y, Math.min(rect.y + rect.h, sy));
  return Math.hypot(sx - nearX, sy - nearY) > radius;
}

// The cover frame: one large ringed gas giant right of centre, the
// ship thrusting toward it from clear space on the left, a scan
// ring expanding over the giant, the star's glow and a belt in
// frame, and a second world below for depth. Candidates are
// scored on how much of that the camera can hold at once.
function findCoverStage(game) {
  const logRect = { x: 830, y: 532, w: 442, h: 230 };
  const mapRect = { x: 1028, y: 64, w: 244, h: 172 };
  let best = null;
  game.galaxy.systems.forEach((system) => {
    system.planets.forEach((planet) => {
      if (planet.type !== 'gas') return;
      const camX = clampCamera(planet.x - 860, 2600 - 1280);
      const camY = clampCamera(planet.y - 300, 1800 - 800);
      const px = planet.x - camX;
      const py = planet.y - camY;
      if (Math.abs(px - 860) > 130 || Math.abs(py - 300) > 130) return;
      const starX = 1300 - camX;
      const starY = 900 - camY;
      const starIn = starX > 40 && starX < 1240 && starY > 90 && starY < 740;
      const beltsIn = system.belts.filter((belt) => {
        const bx = belt.x - camX;
        const by = belt.y - camY;
        return bx > -80 && bx < 1360 && by > 40 && by < 760;
      }).length;
      const othersClear = system.planets.filter((other) => {
        if (other === planet) return false;
        const ox = other.x - camX;
        const oy = other.y - camY;
        const orad = other.radius * SHOT_PLANET_SCALE;
        return ox > 60 && ox < 1220 && oy > 110 && oy < 720
          && discClearOfRect(ox, oy, orad, logRect)
          && discClearOfRect(ox, oy, orad, mapRect);
      }).length;
      const score = (starIn ? 3 : 0) + beltsIn * 2 + Math.min(othersClear, 1)
        + planet.radius / 100 - Math.hypot(px - 860, py - 300) / 200;
      if (!best || score > best.score) {
        best = { system, planet, camX, camY, score };
      }
    });
  });
  return best;
}

function placeShipClear(game, system, camX, camY, spots, target) {
  for (const [sx, sy] of spots) {
    const clear = system.planets.every((planet) => {
      const dist = Math.hypot(planet.x - camX - sx, planet.y - camY - sy);
      return dist > planet.radius * SHOT_PLANET_SCALE + 58;
    });
    if (!clear) continue;
    game.ship.x = camX + sx;
    game.ship.y = camY + sy;
    game.ship.angle = Math.atan2(target.y - game.ship.y, target.x - game.ship.x);
    game.ship.thrusting = true;
    const dirX = Math.cos(game.ship.angle);
    const dirY = Math.sin(game.ship.angle);
    game.ship.trail = [];
    for (let i = 1; i <= 28; i++) {
      game.ship.trail.push({
        x: game.ship.x - dirX * i * 10 - dirY * Math.sin(i * 0.5) * 4,
        y: game.ship.y - dirY * i * 10 + dirX * Math.sin(i * 0.5) * 4,
        life: 1 - i / 32,
      });
    }
    return true;
  }
  return false;
}

function stageCover(game) {
  game.view = 'sector';
  game.fuel = 68;
  game.hull = 84;
  game.credits = 214;
  game.artifactsFound = ['astrolabe', 'seedvault'];
  const staged = findCoverStage(game);
  const system = staged ? staged.system : game.galaxy.systems[0];
  const planet = staged ? staged.planet : system.planets[0];
  game.systemId = system.id;
  chartSystems(game, Math.max(6, system.id + 1));
  game.camera.x = staged ? staged.camX : clampCamera(planet.x - 860, 2600 - 1280);
  game.camera.y = staged ? staged.camY : clampCamera(planet.y - 300, 1800 - 800);
  // The giant and the nearest second world are already surveyed;
  // the scan ring is a fresh pass over the giant, caught at 78%.
  planet.scanned = true;
  let nearest = null;
  let nearestDist = Infinity;
  system.planets.forEach((other) => {
    if (other === planet) return;
    const dist = Math.hypot(other.x - planet.x, other.y - planet.y);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = other;
    }
  });
  if (nearest) nearest.scanned = true;
  game.selectedPlanetId = planet.id;
  game.courseTargetId = null;
  game.scan = { planetId: planet.id, t: 1.3 * 0.78, duration: 1.3 };
  placeShipClear(game, system, game.camera.x, game.camera.y,
    [[350, 520], [300, 470], [420, 560], [260, 540], [380, 600]], planet);
  game.ship.vx = 120;
  game.ship.vy = -40;
  seedSurveyLog(game);
}

function stageSurvey(game) {
  game.view = 'survey';
  game.fuel = 57;
  game.hull = 91;
  game.credits = 268;
  game.artifactsFound = ['astrolabe', 'seedvault', 'bell'];
  // Stage the survey on the richest gas giant with a full site
  // list: rings on show, four landings to weigh, yields and
  // hazards priced by the drone the player has bought by now.
  let gasGiant = null;
  game.galaxy.systems.forEach((system) => {
    system.planets.forEach((planet) => {
      if (planet.type !== 'gas' || planet.sites.length < 4) return;
      if (!gasGiant || planet.resourceIndex > gasGiant.resourceIndex) {
        gasGiant = planet;
      }
    });
  });
  if (!gasGiant) gasGiant = game.galaxy.systems[3].planets[0];
  game.systemId = gasGiant.systemId;
  chartSystems(game, Math.max(7, gasGiant.systemId + 1));
  game.upgrades.drone = 2;
  gasGiant.scanned = true;
  game.selectedPlanetId = gasGiant.id;
  const openSite = gasGiant.sites.find((s) => !s.explored) || gasGiant.sites[0];
  game.selectedSiteId = openSite.id;
  game.ship.x = gasGiant.x + 240;
  game.ship.y = gasGiant.y - 80;
  game.ship.angle = -0.4;
  game.camera.x = clampCamera(game.ship.x - 640, 2600 - 1280);
  game.camera.y = clampCamera(game.ship.y - 400, 1800 - 800);
  game.scan = null;
  seedSurveyLog(game);
  game.sol = 21.6;
  addLogEntry(game, 'discovery',
    `Scanned ${gasGiant.name}: ${gasGiant.temperatureK}K, ${gasGiant.gravityG}g, ` +
    `resources ${gasGiant.resourceIndex}/100, ${gasGiant.sites.length} sites.`);
}

function stageStarmap(game) {
  game.view = 'starmap';
  game.systemId = 3;
  chartSystems(game, 10);
  game.fuel = 74;
  game.hull = 88;
  game.credits = 312;
  game.artifactsFound = ['astrolabe', 'seedvault', 'bell'];
  game.mapTargetId = 5;
  game.ship.x = 1300;
  game.ship.y = 900;
  game.camera.x = 660;
  game.camera.y = 500;
  seedSurveyLog(game);
  game.sol = 26.3;
  addLogEntry(game, 'info', 'Route plotted: Amber Verge → Tidewater Deep.');
}

// The discovery frame: the artifact card holds the centre, so the
// planet sits upper-left with its disc clear of the card, the ship
// flies below the card in plain sight, and no other world hides
// behind the survey log. Candidates are scored on that clearance.
function findDiscoveryStage(game) {
  const cardRect = { x: 380, y: 245, w: 520, h: 250 };
  const logRect = { x: 836, y: 538, w: 430, h: 218 };
  let best = null;
  game.galaxy.systems.forEach((system) => {
    system.planets.forEach((planet) => {
      const camX = clampCamera(planet.x - 185, 2600 - 1280);
      const camY = clampCamera(planet.y - 340, 1800 - 800);
      const px = planet.x - camX;
      const py = planet.y - camY;
      if (Math.abs(px - 185) > 50 || Math.abs(py - 340) > 50) return;
      const shown = planet.radius * SHOT_PLANET_SCALE;
      if (!discClearOfRect(px, py, shown + 8, cardRect)) return;
      const shipX = 380;
      const shipY = 560;
      if (Math.hypot(px - shipX, py - shipY) < shown + 58) return;
      const starX = 1300 - camX;
      const starY = 900 - camY;
      if (Math.hypot(starX - shipX, starY - shipY) < 120) return;
      let blocked = false;
      let visibleExtra = 0;
      system.planets.forEach((other) => {
        if (other === planet || blocked) return;
        const ox = other.x - camX;
        const oy = other.y - camY;
        const orad = other.radius * SHOT_PLANET_SCALE;
        if (!discClearOfRect(ox, oy, orad + 4, logRect)) blocked = true;
        const centreInCard = ox > cardRect.x - orad * 0.5 && ox < cardRect.x + cardRect.w + orad * 0.5
          && oy > cardRect.y - orad * 0.5 && oy < cardRect.y + cardRect.h + orad * 0.5;
        if (centreInCard) blocked = true;
        if (ox > 40 && ox < 1240 && oy > 90 && oy < 740) visibleExtra += 1;
      });
      if (blocked) return;
      const starIn = starX > 40 && starX < 1240 && starY > 90 && starY < 740;
      const score = planet.radius / 10 + (starIn ? 2 : 0) + Math.min(visibleExtra, 1);
      if (!best || score > best.score) {
        best = { system, planet, camX, camY, score };
      }
    });
  });
  return best;
}

function stageDiscovery(game) {
  game.view = 'sector';
  game.fuel = 49;
  game.hull = 76;
  game.credits = 388;
  game.artifactsFound = ['astrolabe', 'seedvault', 'bell', 'loom'];
  const staged = findDiscoveryStage(game);
  const system = staged ? staged.system : game.galaxy.systems[4];
  const planet = staged ? staged.planet : (system.planets[1] || system.planets[0]);
  game.systemId = system.id;
  chartSystems(game, Math.max(9, system.id + 1));
  planet.scanned = true;
  game.selectedPlanetId = planet.id;
  game.camera.x = staged ? staged.camX : clampCamera(planet.x - 185, 2600 - 1280);
  game.camera.y = staged ? staged.camY : clampCamera(planet.y - 340, 1800 - 800);
  // Ship below the card, thrusting up toward the planet, trail
  // falling away down-right where nothing covers it.
  game.ship.x = game.camera.x + 380;
  game.ship.y = game.camera.y + 560;
  game.ship.angle = Math.atan2(planet.y - game.ship.y, planet.x - game.ship.x);
  game.ship.thrusting = true;
  const dirX = Math.cos(game.ship.angle);
  const dirY = Math.sin(game.ship.angle);
  game.ship.trail = [];
  for (let i = 1; i <= 18; i++) {
    game.ship.trail.push({
      x: game.ship.x - dirX * i * 9,
      y: game.ship.y - dirY * i * 9,
      life: 1 - i / 22,
    });
  }
  game.artifactCard = { artifactId: 'loom', t: 0 };
  game.toast = { text: 'ARTIFACT: GRAVITY LOOM', t: 3 };
  burstParticles(game, planet.x, planet.y, '#ffd75e', 34);
  burstParticles(game, game.ship.x, game.ship.y, '#57d7ff', 16);
  seedSurveyLog(game);
  game.sol = 33.7;
  addLogEntry(game, 'artifact', 'ARTIFACT RECOVERED: Gravity Loom (4 of 8).');
}

const STAGERS = {
  cover: stageCover,
  survey: stageSurvey,
  starmap: stageStarmap,
  discovery: stageDiscovery,
};

// Apply a staged scene by name; returns true when the name matched.
export function applyShot(game, shotName) {
  const stager = STAGERS[shotName];
  if (!stager) return false;
  game.frozen = true;
  game.time = 4.2;
  stager(game);
  return true;
}

export const SHOT_NAMES = Object.keys(STAGERS);
