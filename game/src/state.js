// state.js — the whole run in one object: ship, resources, clock,
// upgrades, view and statistics. Every other module reads or updates
// this state; nothing keeps a second copy of the truth.

import { generateGalaxy, baseJumpCost } from './galaxy.js';
import { addLogEntry } from './log.js';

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
    view: 'title', // title | sector | survey | starmap | dock | site | end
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
    toast: null, // { text, t }
    particles: [],
    storm: { active: false, t: 0, nextIn: 45, scramble: 0 },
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
  return 360 + game.upgrades.scanner * 95 + game.upgrades.drone * 30;
}

export function thrustFuelPerSecond(game) {
  return 1.7 * Math.pow(0.85, game.upgrades.engine);
}

export function thrustPower(game) {
  return 250 + game.upgrades.engine * 35;
}

export function beltDamagePerSecond(game) {
  return Math.max(0.8, 3.4 - game.upgrades.shields * 0.8);
}

export function yieldMultiplier(game) {
  return 1 + game.upgrades.cargo * 0.25 + game.upgrades.drone * 0.1;
}

// Jump cost with the Chart Drive discount; tier 3 makes wormholes free.
export function jumpCost(game, fromId, toId) {
  const base = baseJumpCost(game.galaxy, fromId, toId);
  const isWormhole = game.galaxy.wormholes.some(([a, b]) =>
    (a === fromId && b === toId) || (a === toId && b === fromId));
  if (isWormhole && game.upgrades.chartdrive >= 3) return 0;
  const discount = Math.pow(0.8, game.upgrades.chartdrive);
  return Math.max(2, Math.round(base * discount));
}

export function currentSystem(game) {
  return game.galaxy.systems[game.systemId];
}

export function chartedCount(game) {
  return game.galaxy.systems.filter((s) => s.charted).length;
}

// Views that open a big panel over the sector; the HUD tucks its
// minimap and log away while one of these is up.
export function isPanelView(game) {
  return ['survey', 'starmap', 'dock', 'site'].includes(game.view);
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
