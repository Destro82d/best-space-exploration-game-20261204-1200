// main.js — boot and the game loop for Starlane Survey. It wires
// input to actions (scan, land, jump, dock), advances the sol clock,
// checks the win and lose conditions, and draws the current view.

import { createGame, jumpCost, showToast, SOL_SECONDS, SOL_LIMIT } from './state.js';
import { systemsConnected, findPlanet } from './galaxy.js';
import { updateShip } from './ship.js';
import {
  startScan, updateScan, startLanding, updateLanding,
  resolveSiteChoice, checkWin, drawSurveyPanel, drawSitePanel,
} from './survey.js';
import { buyFuel, buyRepair, buyUpgrade, drawDockPanel } from './dock.js';
import { drawSector, updateCamera, drawShip } from './render-sector.js';
import { drawPlanet } from './render-planets.js';
import { drawStarmap } from './render-starmap.js';
import { drawSurfaceView } from './render-surface.js';
import { drawHud, drawTitleScreen, drawEndScreen } from './hud.js';
import { createInput, buttonAt, planetAtPoint } from './input.js';
import { createAudio } from './audio.js';
import { addLogEntry } from './log.js';
import { applyShot } from './shots.js';
import { shiftPower, POWER_KEYS, powerSummaryText } from './power.js';
import { crewEvent, crewSolTick, updateCrew } from './crew.js';
import { contractRouteText } from './contract.js';

const VIEW_WIDTH = 1280;
const VIEW_HEIGHT = 800;

const canvas = document.getElementById('game');
canvas.width = VIEW_WIDTH;
canvas.height = VIEW_HEIGHT;
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seed = params.get('seed') || 'lantern-7';
let game = createGame(seed);
const audio = createAudio();
if (params.get('shot')) applyShot(game, params.get('shot'));
// A staged screenshot scene sets its own camera; the follow lerp
// would drift the framing before the first frame is drawn.
if (!game.frozen) updateCamera(game, VIEW_WIDTH, VIEW_HEIGHT);

function restartRun() {
  const shot = params.get('shot');
  game = createGame(seed);
  if (shot) applyShot(game, shot);
  else game.view = 'sector';
  if (!game.frozen) updateCamera(game, VIEW_WIDTH, VIEW_HEIGHT);
  showToast(game, 'NEW SURVEY BEGUN');
}

function jumpToSystem(targetId) {
  if (targetId === null || targetId === game.systemId) return;
  const target = game.galaxy.systems[targetId];
  if (!target.charted) {
    showToast(game, 'UNCHARTED — FIND A STAR CHART FIRST');
    return;
  }
  if (!systemsConnected(game.galaxy, game.systemId, targetId)) {
    showToast(game, 'NO DIRECT ROUTE — HOP VIA A NEIGHBOUR');
    return;
  }
  const cost = jumpCost(game, game.systemId, targetId);
  if (game.fuel < cost) {
    showToast(game, 'NOT ENOUGH FUEL FOR THAT JUMP');
    return;
  }
  const fromName = game.galaxy.systems[game.systemId].name;
  game.fuel -= cost;
  game.sol += 0.8;
  game.systemId = targetId;
  game.stats.jumps += 1;
  game.ship.x = 1300;
  game.ship.y = 1150;
  game.ship.vx = 0;
  game.ship.vy = -30;
  game.ship.trail = [];
  game.courseTargetId = null;
  game.mapTargetId = null;
  game.view = 'sector';
  crewEvent(game, 'jump');
  addLogEntry(game, 'jump', `Jumped ${fromName} → ${target.name} (${cost} fuel).`);
  showToast(game, `ARRIVED: ${target.name.toUpperCase()}`);
  audio.jumpWhoosh();
  checkWin(game);
}

function handleButton(button) {
  audio.unlock();
  audio.click();
  switch (button.action) {
    case 'startRun':
      game.view = 'sector';
      showToast(game, 'SURVEY BEGUN — FIND THE 8 ARTIFACTS');
      break;
    case 'restartRun':
      restartRun();
      break;
    case 'selectSite':
      game.selectedSiteId = button.data;
      break;
    case 'land':
      startLanding(game, audio);
      break;
    case 'surveySite':
      // From the rover's ground view into the chosen site's
      // choices: the surface priced it, now the player commits.
      game.view = 'site';
      break;
    case 'backToSurvey':
      game.view = 'survey';
      break;
    case 'backToSector':
      game.view = 'sector';
      break;
    case 'siteChoice':
      resolveSiteChoice(game, button.data, audio);
      break;
    case 'buyFuel':
      buyFuel(game, button.data, audio);
      break;
    case 'buyRepair':
      buyRepair(game, button.data, audio);
      break;
    case 'buyUpgrade':
      buyUpgrade(game, button.data, audio);
      break;
    case 'leaveDock':
      game.view = 'sector';
      addLogEntry(game, 'dock', 'Undocked. Back into the black.');
      break;
    case 'mapNode':
      game.mapTargetId = button.data;
      break;
    case 'jump':
      jumpToSystem(button.data);
      break;
    case 'dismissArtifact':
      game.artifactCard = null;
      break;
    case 'power':
      if (shiftPower(game, button.data)) {
        showToast(game, `POWER — ${powerSummaryText(game).toUpperCase()}`);
      }
      break;
    default:
      break;
  }
}

const actions = {
  onConfirm() {
    audio.unlock();
    if (game.artifactCard) { game.artifactCard = null; return; }
    if (game.view === 'title') { game.view = 'sector'; return; }
    if (game.view === 'end') { restartRun(); return; }
    if (game.view === 'sector') { startScan(game, audio); return; }
    if (game.view === 'surface') { game.view = 'site'; return; }
    if (game.view === 'starmap' && game.mapTargetId !== null) {
      jumpToSystem(game.mapTargetId);
    }
  },
  onScan() {
    if (game.view !== 'sector' || game.paused) return;
    startScan(game, audio);
  },
  onLandOrDock() {
    if (game.paused) return;
    if (game.view === 'survey') startLanding(game, audio);
    else if (game.view === 'surface') game.view = 'site';
    else if (game.view === 'site') game.view = 'sector';
    else if (game.view === 'dock') game.view = 'sector';
    else if (game.view === 'sector') {
      const planet = findPlanet(game.galaxy, game.selectedPlanetId);
      if (planet && planet.scanned) game.view = 'survey';
      else startScan(game, audio);
    }
  },
  onToggleMap() {
    if (game.view === 'sector') game.view = 'starmap';
    else if (game.view === 'starmap') game.view = 'sector';
  },
  onPause() {
    if (game.view === 'sector' || game.view === 'survey' || game.view === 'surface') {
      game.paused = !game.paused;
      showToast(game, game.paused ? 'PAUSED' : 'RESUMED');
    }
  },
  onRestart() {
    restartRun();
  },
  onToggleSound() {
    const muted = audio.toggleMute();
    showToast(game, muted ? 'SOUND OFF' : 'SOUND ON');
  },
  onEscape() {
    // Escape walks back one step of the landing chain: site
    // choices to the ground, the ground to the survey list.
    if (game.view === 'site') game.view = 'surface';
    else if (game.view === 'surface') game.view = 'survey';
    else if (game.view === 'starmap' || game.view === 'survey'
      || game.view === 'dock') {
      game.view = 'sector';
    }
  },
  onNumberKey(index) {
    // In flight and on the starmap, 1/2/3 move reactor pips;
    // on the ground they keep picking sites and choices.
    if ((game.view === 'sector' || game.view === 'starmap') && index < 3) {
      if (shiftPower(game, POWER_KEYS[index])) {
        showToast(game, `POWER — ${powerSummaryText(game).toUpperCase()}`);
        audio.click();
      }
      return;
    }
    if (game.view === 'survey' || game.view === 'surface') {
      const planet = findPlanet(game.galaxy, game.selectedPlanetId);
      if (planet && planet.sites[index]) game.selectedSiteId = planet.sites[index].id;
    } else if (game.view === 'site') {
      const planet = findPlanet(game.galaxy, game.selectedPlanetId);
      const site = planet && planet.sites.find((s) => s.id === game.selectedSiteId);
      if (site && !site.explored) {
        const choices = { ruins: ['excavate', 'study', 'salvage'], derelict: ['reactor', 'cargo', 'logs'], colony: ['dock', 'trade', 'charts'], anomaly: ['probe', 'observe', 'harvest'], cache: ['open', 'sell'] }[site.type];
        if (choices && choices[index]) resolveSiteChoice(game, choices[index], audio);
      }
    }
  },
  onClick(x, y) {
    audio.unlock();
    const button = buttonAt(game, x, y);
    if (button) {
      handleButton(button);
      return;
    }
    if (game.view === 'sector') {
      const planet = planetAtPoint(game, x, y);
      if (planet) {
        game.courseTargetId = planet.id;
        game.selectedPlanetId = planet.id;
        showToast(game, `COURSE SET: ${planet.name.toUpperCase()}`);
        audio.click();
      }
    }
  },
};

const input = createInput(canvas, game, actions);

function updateGame(dt) {
  if (game.frozen) {
    // Screenshot scenes hold still, but particles still drift a touch.
    game.particles.forEach((particle) => {
      particle.x += particle.vx * dt * 0.2;
      particle.y += particle.vy * dt * 0.2;
    });
    return;
  }
  game.time += dt;
  if (game.toast) {
    game.toast.t -= dt;
    if (game.toast.t <= 0) game.toast = null;
  }
  if (game.chartBanner) {
    game.chartBanner.t -= dt;
    if (game.chartBanner.t <= 0) game.chartBanner = null;
  }
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 14);
  game.particles = game.particles.filter((particle) => {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.96;
    particle.vy *= 0.96;
    return particle.life > 0;
  });
  if (game.paused || game.view === 'title' || game.view === 'end') return;

  const solBefore = Math.floor(game.sol);
  game.sol += dt / SOL_SECONDS;
  if (Math.floor(game.sol) > solBefore) crewSolTick(game);
  updateCrew(game, dt);
  if (game.sol >= SOL_LIMIT && !game.endState) {
    game.endState = {
      won: false,
      reason: 'The 60-sol survey window closed. The Lantern is recalled.',
    };
    game.view = 'end';
    return;
  }

  if (game.view === 'sector') {
    updateShip(game, input.held, dt, audio);
    updateScan(game, dt, audio);
  }
  if (game.view === 'survey') updateLanding(game, dt, audio);
  if (!game.frozen) updateCamera(game, VIEW_WIDTH, VIEW_HEIGHT);
  checkWin(game);
}

function setStatusLine() {
  if (!statusLine) return;
  statusLine.textContent = `Sol ${game.sol.toFixed(1)} of ${SOL_LIMIT}. ` +
    `Fuel ${Math.floor(game.fuel)}. Hull ${Math.floor(game.hull)}. ` +
    `Artifacts ${game.artifactsFound.length} of 8. ${contractRouteText(game)}.`;
}

function drawGame() {
  game.buttons = [];
  // The surface is a scene of its own, not a panel over flight:
  // it replaces the sector whole while the rover is down.
  if (game.view === 'surface') {
    drawSurfaceView(ctx, game, VIEW_WIDTH, VIEW_HEIGHT);
    drawHud(ctx, game, VIEW_WIDTH, VIEW_HEIGHT);
    setStatusLine();
    return;
  }
  drawSector(ctx, game, VIEW_WIDTH, VIEW_HEIGHT);
  // Dim the sector behind any open panel so the panel reads first.
  if (['survey', 'site', 'dock', 'starmap'].includes(game.view)) {
    ctx.fillStyle = 'rgba(3,6,14,0.5)';
    ctx.fillRect(0, 58, VIEW_WIDTH, VIEW_HEIGHT - 58);
  }
  if (game.view === 'survey') drawSurveyPanel(ctx, game, VIEW_WIDTH, VIEW_HEIGHT, drawPlanet);
  if (game.view === 'site') drawSitePanel(ctx, game, VIEW_WIDTH, VIEW_HEIGHT);
  if (game.view === 'dock') drawDockPanel(ctx, game, VIEW_WIDTH, VIEW_HEIGHT);
  if (game.view === 'starmap') drawStarmap(ctx, game, VIEW_WIDTH, VIEW_HEIGHT);
  drawHud(ctx, game, VIEW_WIDTH, VIEW_HEIGHT);
  if (game.view === 'title') drawTitleScreen(ctx, game, VIEW_WIDTH, VIEW_HEIGHT, drawShip);
  if (game.view === 'end') drawEndScreen(ctx, game, VIEW_WIDTH, VIEW_HEIGHT);
  setStatusLine();
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  updateGame(dt);
  drawGame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for the maker's own play-testing in the console.
window.starLaneSurvey = { get game() { return game; }, restartRun };
