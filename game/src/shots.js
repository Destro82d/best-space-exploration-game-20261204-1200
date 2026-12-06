// shots.js — staged scenes for the entry's screenshots. Opening the
// game with ?shot=cover (or survey, starmap, discovery) arranges a
// real moment of play — same code, same rendering — so the maker
// can photograph the game at its most complete. The clock freezes
// so each scene holds still for the camera.

import { addLogEntry } from './log.js';
import { burstParticles, chartConsequence, jumpCost } from './state.js';
import { artifactById, systemsConnected } from './galaxy.js';
import { siteDecision, siteSeededHazard } from './survey.js';
import { issueContract, contractEvent } from './contract.js';

function chartSystems(game, count) {
  game.galaxy.systems.forEach((system, index) => {
    system.charted = index < count;
  });
  game.latestChartSystemId = count > 0 ? count - 1 : null;
}

// Stage the commission mid-chain through its own event path:
// issue it one chart earlier, then let the newest chart
// complete leg one, so the panel shows a done leg, an active
// leg and the delivery still to fly.
function stageContract(game, chartTarget) {
  chartSystems(game, chartTarget - 1);
  issueContract(game);
  chartSystems(game, chartTarget);
  contractEvent(game, 'chart', { systemId: chartTarget - 1 });
}

function stageCrew(game, fatigueById) {
  game.crew.forEach((member) => {
    if (fatigueById[member.id] !== undefined) member.fatigue = fatigueById[member.id];
  });
}

// The staged log tells the same story the frame tells, in the
// game's own numbers: scans price their sites, the chart names
// the system it opened and the fuel it saves, the artifact
// names the gate it counts toward, and the jump is priced by
// the same jump table the starmap prints.
function seedSurveyLog(game) {
  game.log.length = 0;
  let verdant = null;
  game.galaxy.systems.forEach((system) => {
    system.planets.forEach((planet) => {
      if (!verdant && planet.type === 'verdant' && system.charted) verdant = planet;
    });
  });
  game.sol = 9.4;
  if (verdant) {
    addLogEntry(game, 'discovery',
      `Scanned ${verdant.name}: ${verdant.temperatureK}K, ${verdant.gravityG}g, ` +
      `resources ${verdant.resourceIndex}/100, ${verdant.sites.length} sites.`);
  }
  const system = game.galaxy.systems[game.systemId];
  const coursePlanet = system.planets.find((p) => p.id === game.courseTargetId)
    || system.planets.find((p) => p.sites.some((s) => s.type === 'colony'))
    || system.planets[0];
  game.sol = 11.2;
  if (coursePlanet) {
    const hazardSite = coursePlanet.sites.find((site) => siteSeededHazard(site));
    const dockNote = coursePlanet.sites.some((s) => s.type === 'colony')
      ? 'colony dock' : `${coursePlanet.sites.length} sites priced`;
    addLogEntry(game, 'discovery',
      `Scanned ${coursePlanet.name}: resources ${coursePlanet.resourceIndex}/100 — ` +
      `${dockNote}${hazardSite ? ` + ${hazardSite.name} hazard` : ''}.`);
  }
  game.sol = 12.6;
  const latestId = game.latestChartSystemId === null
    ? game.galaxy.systems.filter((s) => s.charted).length - 1
    : game.latestChartSystemId;
  if (latestId >= 0) {
    // Price the chart from home when the ship already sits in
    // the system it opened: the saving was banked on the way in.
    const pricedFrom = game.systemId === latestId ? { ...game, systemId: 0 } : game;
    const consequence = chartConsequence(pricedFrom, latestId);
    const latestName = game.galaxy.systems[latestId].name;
    addLogEntry(game, 'chart', consequence.saving > 0
      ? `Chart recovered: ${latestName} charted — wormhole saves ${consequence.saving} fuel.`
      : `Chart recovered: ${latestName} charted — ${consequence.detail}.`);
  }
  game.sol = 13.8;
  const firstArtifact = game.artifactsFound.length
    ? artifactById(game.artifactsFound[0]) : null;
  if (firstArtifact) {
    addLogEntry(game, 'artifact',
      `ARTIFACT RECOVERED: ${firstArtifact.name} (1 of 8) — survey completes at 8.`);
  }
  game.sol = 14.2;
  let fromId = null;
  let fromCost = Infinity;
  game.galaxy.systems.forEach((candidate) => {
    if (candidate.id === game.systemId || !candidate.charted) return;
    if (!systemsConnected(game.galaxy, candidate.id, game.systemId)) return;
    const cost = jumpCost(game, candidate.id, game.systemId);
    if (cost < fromCost) {
      fromCost = cost;
      fromId = candidate.id;
    }
  });
  if (fromId !== null) {
    addLogEntry(game, 'jump',
      `Jumped ${game.galaxy.systems[fromId].name} → ${system.name} (${fromCost} fuel).`);
  }
  game.sol = 14.2;
}

// Screen-space staging helpers. The sector draws planets at
// 1.38x their world radius, so clearance checks use the drawn size.
const SHOT_PLANET_SCALE = 1.38;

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
  // Late enough in the survey that the newest chart has opened
  // the Sable Crossing wormhole: the banner, the NEXT strip and
  // the log all price the route that chart created. The same
  // chart completes contract leg one on its way through.
  stageContract(game, Math.max(10, system.id + 1));
  game.chartBanner = { systemId: game.latestChartSystemId, t: 9 };
  game.lastRank = 'B';
  // Reactor leaned into Engines for the burn to the dock;
  // Shields starved to one pip, which the hazard banner prices.
  game.power = { engines: 3, scanner: 2, shields: 1 };
  stageCrew(game, { navigator: 0.15, engineer: 0.45, surveyor: 0.2 });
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
  // The next move is plotted, not implied: course to the nearest
  // colony world, so the frame carries the dock leg, its price,
  // and the wormhole jump that follows it.
  let coursePlanet = null;
  let courseDist = Infinity;
  system.planets.forEach((other) => {
    if (other === planet) return;
    if (!other.sites.some((site) => site.type === 'colony')) return;
    const dist = Math.hypot(other.x - planet.x, other.y - planet.y);
    if (dist < courseDist) {
      courseDist = dist;
      coursePlanet = other;
    }
  });
  if (coursePlanet) {
    coursePlanet.scanned = true;
    game.courseTargetId = coursePlanet.id;
  }
  game.scan = { planetId: planet.id, t: 1.3 * 0.78, duration: 1.3 };
  placeShipClear(game, system, game.camera.x, game.camera.y,
    [[300, 470], [350, 520], [260, 540], [420, 560], [380, 600]],
    coursePlanet || planet);
  // Drift the readout can price: 214 m/s along the plotted course.
  game.ship.vx = Math.cos(game.ship.angle) * 214;
  game.ship.vy = Math.sin(game.ship.angle) * 214;
  // A glass storm is eight seconds out and the course planet
  // is the shelter: the frame catches the decision mid-flight,
  // ship still outside the ring, course line crossing into it.
  if (coursePlanet) {
    game.hazard = {
      phase: 'warning', t: 8, nextIn: 0,
      planetId: coursePlanet.id, name: 'GLASS STORM', count: 0,
    };
  }
  seedSurveyLog(game);
  const chartedName = game.galaxy.systems[game.latestChartSystemId].name;
  addLogEntry(game, 'contract',
    `Contract leg 1 done: ${chartedName} charted — leg 2 surveys its sites.`);
  if (coursePlanet) {
    addLogEntry(game, 'hazard',
      `Glass storm forming — shelter by ${coursePlanet.name} or hull −4.`);
  }
}

function stageSurvey(game) {
  // The survey shot lands: the rover is down on the surface,
  // every site stands on the terrain with its yield and hazard
  // priced, and the boldest landing is the one selected.
  game.view = 'surface';
  game.fuel = 57;
  game.hull = 91;
  game.credits = 268;
  game.artifactsFound = ['astrolabe', 'seedvault', 'bell'];
  game.upgrades.drone = 2;
  game.lastRank = 'B';
  // Scanner-heavy reactor for the ground sweep, Shields at one
  // pip: the hazard figures below carry that choice. The
  // surveyor is fresh, so yields carry her +8% too. Set before
  // the landing is scored, so the staging prices itself.
  game.power = { engines: 1, scanner: 4, shields: 1 };
  stageCrew(game, { navigator: 0.5, engineer: 0.72, surveyor: 0.15 });
  // Stage the landing where the choice is sharpest: a rocky
  // world with four sites, numeric yields to weigh, and a real
  // hazard contrast for the drone to price.
  let landing = null;
  let landingScore = -Infinity;
  game.galaxy.systems.forEach((system) => {
    system.planets.forEach((planet) => {
      if (planet.type === 'gas' || planet.sites.length < 4) return;
      const decisions = planet.sites.map((site) => siteDecision(game, site));
      const numeric = planet.sites.filter((site) => site.type !== 'colony').length;
      const contrast = decisions.some((d) => d.hazardLevel === 'high')
        && decisions.some((d) => d.hazardLevel === 'low');
      const colonies = planet.sites.filter((site) => site.type === 'colony').length;
      const score = numeric * 20 + planet.resourceIndex + (contrast ? 30 : 0) - colonies * 5;
      if (score > landingScore) {
        landingScore = score;
        landing = planet;
      }
    });
  });
  if (!landing) landing = game.galaxy.systems[3].planets[0];
  game.systemId = landing.systemId;
  stageContract(game, Math.max(10, landing.systemId + 1));
  game.chartBanner = null;
  landing.scanned = true;
  game.selectedPlanetId = landing.id;
  const boldSite = landing.sites.find((site) =>
    siteDecision(game, site).hazardLevel === 'high')
    || landing.sites.find((s) => !s.explored) || landing.sites[0];
  game.selectedSiteId = boldSite.id;
  game.courseTargetId = landing.id;
  game.ship.x = landing.x + 240;
  game.ship.y = landing.y - 80;
  game.ship.angle = -0.4;
  game.ship.vx = 0;
  game.ship.vy = 0;
  game.camera.x = clampCamera(game.ship.x - 640, 2600 - 1280);
  game.camera.y = clampCamera(game.ship.y - 400, 1800 - 800);
  game.scan = null;
  seedSurveyLog(game);
  game.sol = 21.6;
  addLogEntry(game, 'discovery',
    `Scanned ${landing.name}: ${landing.temperatureK}K, ${landing.gravityG}g, ` +
    `resources ${landing.resourceIndex}/100, ${landing.sites.length} sites.`);
  const boldDecision = siteDecision(game, boldSite);
  game.sol = 21.8;
  addLogEntry(game, 'discovery',
    `Rover down on ${landing.name} — ${boldSite.name} priced: ` +
    `${boldDecision.yieldText} · ${boldDecision.hazardText}.`);
}

function stageStarmap(game) {
  game.view = 'starmap';
  game.systemId = 3;
  // The commission's second leg pulls toward Sable Crossing;
  // the map's green diamond and the route strip both say so.
  stageContract(game, 10);
  game.lastRank = 'B';
  stageCrew(game, { navigator: 0.15, engineer: 0.4, surveyor: 0.3 });
  // A thin tank makes the range circle a decision: every
  // neighbour is reachable, the far side of the map is not,
  // and the plotted jump still leaves fuel to land on.
  game.fuel = 24;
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
  addLogEntry(game, 'info',
    `Route plotted: Amber Verge → Tidewater Deep (${jumpCost(game, 3, 5)} fuel).`);
}

// The discovery frame: the artifact card holds the centre, so the
// planet sits upper-left with its disc clear of the card, the ship
// flies below the card in plain sight, and no other world hides
// behind the survey log. Candidates are scored on that clearance.
function findDiscoveryStage(game) {
  const cardRect = { x: 380, y: 198, w: 520, h: 344 };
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
      const shipY = 622;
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
  stageContract(game, Math.max(9, system.id + 1));
  game.lastRank = 'B';
  stageCrew(game, { navigator: 0.3, engineer: 0.5, surveyor: 0.45 });
  game.chartBanner = null;
  planet.scanned = true;
  game.selectedPlanetId = planet.id;
  game.camera.x = staged ? staged.camX : clampCamera(planet.x - 185, 2600 - 1280);
  game.camera.y = staged ? staged.camY : clampCamera(planet.y - 340, 1800 - 800);
  // Ship below the card, thrusting up toward the planet, trail
  // falling away down-right where nothing covers it. The card
  // grew a consequence strip, so the ship flies lower to keep
  // its name pill clear of the card's foot.
  game.ship.x = game.camera.x + 380;
  game.ship.y = game.camera.y + 622;
  game.ship.angle = Math.atan2(planet.y - game.ship.y, planet.x - game.ship.x);
  game.ship.thrusting = true;
  game.ship.vx = Math.cos(game.ship.angle) * 168;
  game.ship.vy = Math.sin(game.ship.angle) * 168;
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
  addLogEntry(game, 'artifact',
    'ARTIFACT RECOVERED: Gravity Loom (4 of 8) — survey rank B, A at 5 artifacts.');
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
