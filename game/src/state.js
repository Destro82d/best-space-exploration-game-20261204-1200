// state.js — the whole run in one object: ship, resources, clock,
// upgrades, view and statistics. Every other module reads or updates
// this state; nothing keeps a second copy of the truth.

import {
  generateGalaxy, baseJumpCost, shortestRoute, jumpNeighbours,
} from './galaxy.js';
import { addLogEntry } from './log.js';
import { createPower, engineThrustMultiplier, scannerRadiusBonus, shieldMitigation } from './power.js';
import { createCrew, navigatorDiscount, surveyorYieldBonus } from './crew.js';
import { issueContract } from './contract.js';

export const SOL_LIMIT = 60;
export const SOL_SECONDS = 30; // one sol of survey time per 30 real seconds

export const UPGRADE_TRACKS = ['engine', 'scanner', 'shields', 'cargo', 'drone', 'chartdrive'];

export function createGame(seed) {
  const galaxy = generateGalaxy(seed);
  const home = galaxy.systems[0];
  const startPlanet = home.planets[0];
  const game = {
    seed,
    galaxy,
    view: 'title', // title | sector | survey | surface | starmap | dock | site | end
    paused: false,
    frozen: false, // screenshot staging freezes the clock
    time: 0,
    sol: 1,
    systemId: 0,
    ship: {
      x: startPlanet.x + 220, y: startPlanet.y + 60,
      vx: 0, vy: 0, angle: -0.6, thrusting: false, trail: [],
    },
    camera: { x: 0, y: 0 },
    fuel: 82,
    hull: 100,
    credits: 140,
    artifactsFound: [],
    upgrades: { engine: 0, scanner: 0, shields: 0, cargo: 0, drone: 0, chartdrive: 0 },
    selectedPlanetId: null,
    selectedSiteId: null,
    courseTargetId: null,
    mapTargetId: null,
    scan: null, // { planetId, t, duration }
    landing: null, // { siteId, t, duration }
    siteOutcome: null,
    artifactCard: null,
    latestChartSystemId: null, // the system the newest star chart opened
    chartBanner: null, // { systemId, t } — the chart consequence, on show
    toast: null, // { text, t }
    particles: [],
    storm: { active: false, t: 0, nextIn: 45, scramble: 0 },
    // Reactor allocation, crew and the tracked commission: the
    // systems depth the panels print and the maths obey.
    power: createPower(),
    crew: createCrew(),
    contract: null,
    contractsDone: 0,
    lastRank: 'C',
    // Timed in-sector hazard: warning counts down, shelter by
    // the named planet or take the hit shields cannot cover.
    hazard: {
      phase: 'idle', // idle | warning | hit
      t: 0, nextIn: 38, planetId: null, name: 'GLASS STORM', count: 0,
    },
    shake: 0,
    strandedTimer: 0,
    buttons: [],
    log: [],
    endState: null, // { won, reason }
    stats: {
      scans: 0, landings: 0, discoveries: 0, jumps: 0,
      hazards: 0, creditsEarned: 0, logEntries: 0,
    },
    message: '',
  };
  addLogEntry(game, 'info', 'SV Lantern departs Lantern Reach. Survey window: 60 sols.');
  addLogEntry(game, 'info', 'Mission: recover 8 artifacts, chart all 12 systems.');
  issueContract(game);
  addLogEntry(game, 'contract',
    `Contract issued: ${game.contract.name} — leg 1: ${game.contract.legs[0].text}.`);
  return game;
}

// ---- derived numbers: upgrades visibly change these ----

export function maxFuel(game) {
  return 100 + game.upgrades.cargo * 15;
}

export function maxHull(game) {
  return 100 + game.upgrades.shields * 25;
}

export function scanRadius(game) {
  return 360 + game.upgrades.scanner * 95 + game.upgrades.drone * 30
    + scannerRadiusBonus(game);
}

export function thrustFuelPerSecond(game) {
  return 1.7 * Math.pow(0.85, game.upgrades.engine);
}

// Reactor Engines pips scale the burn: 75% at none, 125% at four.
export function thrustPower(game) {
  return (250 + game.upgrades.engine * 35) * engineThrustMultiplier(game);
}

export function beltDamagePerSecond(game) {
  return Math.max(0.5, 3.4 - game.upgrades.shields * 0.8 - shieldMitigation(game) * 0.15);
}

// Cargo and drone tiers, plus the surveyor's hands on the ground.
export function yieldMultiplier(game) {
  return 1 + game.upgrades.cargo * 0.25 + game.upgrades.drone * 0.1
    + surveyorYieldBonus(game);
}

// Jump cost with the Chart Drive discount and the navigator's
// lane-plotting; tier 3 makes wormholes free either way.
export function jumpCost(game, fromId, toId) {
  const base = baseJumpCost(game.galaxy, fromId, toId);
  const isWormhole = game.galaxy.wormholes.some(([a, b]) =>
    (a === fromId && b === toId) || (a === toId && b === fromId));
  if (isWormhole && game.upgrades.chartdrive >= 3) return 0;
  const discount = Math.pow(0.8, game.upgrades.chartdrive)
    * (1 - navigatorDiscount(game));
  return Math.max(2, Math.round(base * discount));
}

export function currentSystem(game) {
  return game.galaxy.systems[game.systemId];
}

export function chartedCount(game) {
  return game.galaxy.systems.filter((s) => s.charted).length;
}

// Views that open a big panel over the sector; the HUD tucks its
// minimap and log away while one of these is up. The surface view
// is a full scene of its own, so it tucks them away too.
export function isPanelView(game) {
  return ['survey', 'starmap', 'dock', 'site', 'surface'].includes(game.view);
}

// ---- discovery consequences: what a find changes ----

// Price a route the way this ship would pay it today, Chart
// Drive discount included, through charted systems only.
function pricedRoute(game, fromId, toId, wormholes) {
  return shortestRoute(game.galaxy, fromId, toId, {
    wormholes,
    chartedOnly: true,
    costOf: (a, b) => jumpCost(game, a, b),
  });
}

// The one-line consequence of charting a system, in the ship's
// own numbers: a wormhole saving when the new system opens one,
// else the cheapest new lane onward, else the chart count. The
// log, the cover banner and the starmap pin all quote this.
export function chartConsequence(game, systemId) {
  const system = game.galaxy.systems[systemId];
  const charted = chartedCount(game);
  const shortcut = pricedRoute(game, game.systemId, systemId, true);
  const lanes = pricedRoute(game, game.systemId, systemId, false);
  if (shortcut && lanes && lanes.fuel - shortcut.fuel >= 5) {
    return {
      headline: `${system.name} charted — wormhole route open`,
      detail: `${shortcut.fuel} fuel by wormhole · ${lanes.fuel} by lanes · saves ${lanes.fuel - shortcut.fuel}`,
      saving: lanes.fuel - shortcut.fuel,
    };
  }
  let onward = null;
  jumpNeighbours(game.galaxy, systemId, true).forEach((nextId) => {
    const next = game.galaxy.systems[nextId];
    if (next.charted) return;
    const cost = jumpCost(game, systemId, nextId);
    if (!onward || cost < onward.cost) onward = { name: next.name, cost };
  });
  if (onward) {
    return {
      headline: `${system.name} charted (${charted} of 12)`,
      detail: `next chart target: ${onward.name} · ${onward.cost} fuel lane`,
      saving: 0,
    };
  }
  return {
    headline: `${system.name} charted (${charted} of 12)`,
    detail: charted >= 12 ? 'every system charted' : 'outer lanes now in reach',
    saving: 0,
  };
}

// The next jump worth planning from here: the priced route to
// the system the newest chart opened, or to the cheapest charted
// neighbour when no chart is fresh. The cover's NEXT strip and
// the starmap both plan from this, so they never disagree.
export function nextJumpPlan(game) {
  const latest = game.latestChartSystemId;
  if (latest !== null && latest !== game.systemId
    && game.galaxy.systems[latest].charted) {
    const route = pricedRoute(game, game.systemId, latest, true);
    if (route && route.hops > 0) {
      return {
        targetId: latest,
        targetName: game.galaxy.systems[latest].name,
        fuel: route.fuel,
        hops: route.hops,
        sols: route.hops * 0.8,
        path: route.path,
      };
    }
  }
  let best = null;
  jumpNeighbours(game.galaxy, game.systemId, true).forEach((nextId) => {
    if (!game.galaxy.systems[nextId].charted) return;
    const cost = jumpCost(game, game.systemId, nextId);
    if (!best || cost < best.fuel) {
      best = {
        targetId: nextId,
        targetName: game.galaxy.systems[nextId].name,
        fuel: cost,
        hops: 1,
        sols: 0.8,
        path: [game.systemId, nextId],
      };
    }
  });
  return best;
}

// The one-line consequence of recovering an artifact. Artifacts
// carry no fitted effect in this survey; their power is the win
// gate itself, so the line says exactly that, plus the next
// move the gate still demands.
export function artifactConsequence(game) {
  const found = game.artifactsFound.length;
  const charted = chartedCount(game);
  const uncharted = 12 - charted;
  const nextMove = found >= 8
    ? (uncharted > 0 ? `next move: chart the last ${uncharted} systems` : 'survey complete')
    : (uncharted > 0
      ? `next move: ${8 - found} artifacts and ${uncharted} charts still out there`
      : `next move: recover the last ${8 - found} artifacts`);
  return {
    headline: `${found} of 8 — the survey completes at 8 artifacts + 12 systems`,
    detail: nextMove,
  };
}

// ---- survey rank: the ladder the whole run climbs ----

// Rank from artifacts recovered, with the chart count as the
// S gate: C under 2 artifacts, B at 2, A at 5, S only when the
// survey itself completes (8 artifacts and all 12 systems).
export function surveyRank(game) {
  const artifacts = game.artifactsFound.length;
  const charted = chartedCount(game);
  let rank = 'C';
  if (artifacts >= 2) rank = 'B';
  if (artifacts >= 5) rank = 'A';
  if (artifacts >= 8 && charted >= 12) rank = 'S';
  let next = '';
  if (rank === 'C') next = 'B at 2 artifacts';
  else if (rank === 'B') next = 'A at 5 artifacts';
  else if (rank === 'A') {
    next = artifacts >= 8 ? 'S at 12 systems charted' : 'S at 8 artifacts + 12 systems';
  } else next = 'survey complete — top rank held';
  return {
    rank,
    next,
    line: `SURVEY RANK ${rank} — ${next}`,
    detail: `${artifacts}/8 artifacts · ${charted}/12 systems charted`,
  };
}

// Log a rank climb the moment a find earns it.
export function checkRankUp(game) {
  const { rank } = surveyRank(game);
  if (rank !== game.lastRank) {
    addLogEntry(game, 'discovery', `Survey rank up: ${game.lastRank} → ${rank}.`);
    game.lastRank = rank;
  }
}

// Mission progress in one place, for the HUD and the end screens.
export function surveyProgress(game) {
  return {
    artifacts: game.artifactsFound.length,
    artifactsTotal: 8,
    charted: chartedCount(game),
    chartedTotal: 12,
    complete: game.artifactsFound.length >= 8 && chartedCount(game) >= 12,
  };
}

export function showToast(game, text, seconds = 3.2) {
  game.toast = { text, t: seconds };
}

// Spawn a burst of spark particles at a world position.
export function burstParticles(game, x, y, color, count = 26) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 130;
    game.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 0.7 + Math.random() * 0.7, maxLife: 1.4, color,
      size: 1.6 + Math.random() * 2.4,
    });
  }
}
