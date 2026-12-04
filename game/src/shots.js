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

// Find a close pair of planets of different types, so a staged
// camera holds two distinct worlds in one frame.
function closestPlanetPair(system) {
  let best = null;
  let bestScore = Infinity;
  system.planets.forEach((a) => {
    system.planets.forEach((b) => {
      if (a === b) return;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const score = distance * (a.type === b.type ? 1.6 : 1);
      if (score < bestScore) {
        bestScore = score;
        best = [a, b];
      }
    });
  });
  return best;
}

// Stage a pair so both planets land in the clear part of the frame:
// clear of the minimap (top right) and the log panel (bottom right).
function stageablePair(system) {
  let best = null;
  let bestScore = Infinity;
  system.planets.forEach((a) => {
    system.planets.forEach((b) => {
      if (a === b) return;
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const camX = Math.max(0, Math.min(2600 - 1280, midX - 540));
      const camY = Math.max(0, Math.min(1800 - 800, midY - 360));
      const clear = [a, b].every((planet) => {
        const sx = planet.x - camX;
        const sy = planet.y - camY;
        return sx > 110 && sx < 830 && sy > 140 && sy < 540;
      });
      if (!clear) return;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const score = distance * (a.type === b.type ? 3.2 : 1);
      if (score < bestScore) {
        bestScore = score;
        best = { pair: [a, b], camX, camY, score };
      }
    });
  });
  return best;
}

function stageCover(game) {
  game.view = 'sector';
  game.fuel = 68;
  game.hull = 84;
  game.credits = 214;
  game.artifactsFound = ['astrolabe', 'seedvault'];
  // Stage the cover in whichever system holds the best clear pair of
  // different-type planets, so the first frame shows two distinct
  // worlds; system 6 stays the fallback.
  let system = game.galaxy.systems[5];
  let staged = stageablePair(system);
  let bestScore = staged ? staged.score : Infinity;
  game.galaxy.systems.forEach((candidate, index) => {
    const pair = stageablePair(candidate);
    if (pair && pair.score < bestScore) {
      bestScore = pair.score;
      staged = pair;
      system = candidate;
      game.systemId = index;
    }
  });
  if (!staged || staged.systemId === undefined) game.systemId = game.galaxy.systems.indexOf(system);
  chartSystems(game, Math.max(6, game.systemId + 1));
  system.planets.forEach((planet, index) => { planet.scanned = index < 3; });
  const [first, second] = staged ? staged.pair : closestPlanetPair(system);
  const midX = (first.x + second.x) / 2;
  const midY = (first.y + second.y) / 2;
  game.ship.x = midX + 40;
  game.ship.y = midY + 130;
  game.ship.vx = 120;
  game.ship.vy = -40;
  game.ship.angle = Math.atan2(second.y - game.ship.y, second.x - game.ship.x);
  game.ship.thrusting = true;
  game.ship.trail = [];
  for (let i = 0; i < 26; i++) {
    game.ship.trail.push({
      x: game.ship.x - i * 9, y: game.ship.y + i * 3 + Math.sin(i * 0.5) * 4,
      life: 1 - i / 30,
    });
  }
  game.courseTargetId = second.id;
  game.camera.x = staged ? staged.camX : Math.max(0, Math.min(2600 - 1280, midX - 640));
  game.camera.y = staged ? staged.camY : Math.max(0, Math.min(1800 - 800, midY - 380));
  seedSurveyLog(game);
}

function stageSurvey(game) {
  game.view = 'survey';
  chartSystems(game, 7);
  game.fuel = 57;
  game.hull = 91;
  game.credits = 268;
  game.artifactsFound = ['astrolabe', 'seedvault', 'bell'];
  // Stage the survey on a ringed gas giant with a full site list.
  let gasGiant = null;
  game.galaxy.systems.forEach((system) => {
    system.planets.forEach((planet) => {
      if (!gasGiant && planet.type === 'gas' && planet.sites.length >= 4) {
        gasGiant = planet;
      }
    });
  });
  if (!gasGiant) gasGiant = game.galaxy.systems[3].planets[0];
  game.systemId = gasGiant.systemId;
  const system = game.galaxy.systems[game.systemId];
  gasGiant.scanned = true;
  game.selectedPlanetId = gasGiant.id;
  const openSite = gasGiant.sites.find((s) => !s.explored) || gasGiant.sites[0];
  game.selectedSiteId = openSite.id;
  game.ship.x = gasGiant.x + 240;
  game.ship.y = gasGiant.y - 80;
  game.ship.angle = -0.4;
  game.camera.x = game.ship.x - 640;
  game.camera.y = game.ship.y - 400;
  game.scan = { planetId: gasGiant.id, t: 0.8, duration: 1.3 };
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

function stageDiscovery(game) {
  game.view = 'sector';
  game.systemId = 4;
  chartSystems(game, 9);
  game.fuel = 49;
  game.hull = 76;
  game.credits = 388;
  game.artifactsFound = ['astrolabe', 'seedvault', 'bell', 'loom'];
  const system = game.galaxy.systems[4];
  const planet = system.planets[1] || system.planets[0];
  planet.scanned = true;
  game.selectedPlanetId = planet.id;
  // Ship and planet sit left of the artifact card, in plain sight.
  game.ship.x = planet.x + 30;
  game.ship.y = planet.y + 175;
  game.ship.angle = -2.2;
  game.ship.thrusting = true;
  game.ship.trail = [];
  for (let i = 0; i < 18; i++) {
    game.ship.trail.push({
      x: game.ship.x + i * 7, y: game.ship.y + i * 4, life: 1 - i / 22,
    });
  }
  game.camera.x = Math.max(0, planet.x - 270);
  game.camera.y = Math.max(0, planet.y - 290);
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
