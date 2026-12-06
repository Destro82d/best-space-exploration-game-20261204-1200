// contract.js — the survey commission the Lantern flies under.
// Three chained legs derived from the run's real progress: chart
// the next system, survey its ground, dock and deliver. Each
// leg completes from a real event (a chart recovered, a site
// explored, a colony dock), the reward pays into credits and
// fuel on delivery, and a fresh commission is issued at once.

import { addLogEntry } from './log.js';

const CONTRACT_NAMES = [
  'Lantern Commission', 'Cartographers Retainer', 'Outer Reaches Commission',
  'Harbour Survey Contract', 'Deep Chart Retainer', 'Last Cartographer Bond',
];

function chartedSystems(game) {
  return game.galaxy.systems.filter((system) => system.charted);
}

function firstUncharted(game) {
  return game.galaxy.systems.find((system) => !system.charted) || null;
}

function unexploredSites(planet) {
  return planet.sites.filter((site) => !site.explored).length;
}

// The planet a survey leg points at: an artifact still waiting
// beats open sites, open sites beat a picked-clean world.
function surveyPlanetIn(game, system) {
  let best = null;
  let bestScore = -1;
  system.planets.forEach((planet) => {
    const hasArtifact = planet.sites.some((site) => site.artifactId && !site.explored);
    const score = (hasArtifact ? 100 : 0) + unexploredSites(planet) * 10 + planet.resourceIndex / 100;
    if (score > bestScore) {
      bestScore = score;
      best = planet;
    }
  });
  return best;
}

function colonyPlanetIn(game, system) {
  if (!system) return null;
  // A colony whose dock is still open beats one already used:
  // the delivery leg must always have a door to knock on.
  return system.planets.find((planet) =>
    planet.sites.some((site) => site.type === 'colony' && !site.explored))
    || system.planets.find((planet) =>
      planet.sites.some((site) => site.type === 'colony')) || null;
}

function systemWithMostWork(game) {
  let best = null;
  let bestWork = -1;
  chartedSystems(game).forEach((system) => {
    const work = system.planets.reduce((sum, planet) => sum + unexploredSites(planet), 0);
    if (work > bestWork) {
      bestWork = work;
      best = system;
    }
  });
  return best || game.galaxy.systems[game.systemId];
}

// Issue the next commission from where the survey actually
// stands: the first uncharted system is leg one, its richest
// ground leg two, its colony dock the delivery.
export function issueContract(game) {
  const done = game.contractsDone || 0;
  const uncharted = firstUncharted(game);
  const surveySystem = uncharted || systemWithMostWork(game);
  const legs = [];
  if (uncharted) {
    legs.push({
      kind: 'chart',
      targetSystemId: uncharted.id,
      targetPlanetId: null,
      text: `Chart ${uncharted.name}`,
      short: `chart ${uncharted.name}`,
      progress: 0,
      goal: 1,
      done: false,
    });
  }
  const planet = surveyPlanetIn(game, surveySystem);
  const artifactSite = planet
    ? planet.sites.find((site) => site.artifactId && !site.explored) : null;
  if (planet) {
    legs.push({
      kind: 'survey',
      targetSystemId: surveySystem.id,
      targetPlanetId: planet.id,
      text: artifactSite
        ? `Recover the artifact on ${planet.name}`
        : `Survey 2 sites on ${planet.name}`,
      short: artifactSite ? `artifact on ${planet.name}` : `survey ${planet.name}`,
      progress: 0,
      goal: artifactSite ? 1 : 2,
      // An artifact leg completes on the recovery itself, never
      // on an unrelated site explored along the way.
      needsArtifact: Boolean(artifactSite),
      done: false,
    });
  }
  const dockPlanet = colonyPlanetIn(game, surveySystem)
    || colonyPlanetIn(game, game.galaxy.systems[game.systemId]);
  if (dockPlanet) {
    legs.push({
      kind: 'deliver',
      targetSystemId: dockPlanet.systemId,
      targetPlanetId: dockPlanet.id,
      text: `Dock at ${dockPlanet.name} colony — deliver`,
      short: `deliver at ${dockPlanet.name}`,
      progress: 0,
      goal: 1,
      done: false,
    });
  }
  game.contract = {
    id: done + 1,
    name: CONTRACT_NAMES[done % CONTRACT_NAMES.length],
    legs,
    activeIndex: 0,
    rewardCredits: 90 + done * 20 + (artifactSite ? 30 : 0),
    rewardFuel: 14 + done * 2,
    issuedSol: game.sol,
  };
  return game.contract;
}

export function activeLeg(game) {
  if (!game.contract) return null;
  return game.contract.legs[game.contract.activeIndex] || null;
}

// The system the active leg is pulling the ship toward, for the
// starmap marker and the route strips.
export function contractTargetSystemId(game) {
  const leg = activeLeg(game);
  return leg ? leg.targetSystemId : null;
}

export function contractRouteText(game) {
  const leg = activeLeg(game);
  if (!leg) return '';
  return `contract leg ${game.contract.activeIndex + 1}: ${leg.short}`;
}

// The short form for strips with no room for the leg's text.
export function contractLegLabel(game) {
  if (!game.contract) return '';
  return `contract leg ${game.contract.activeIndex + 1}/${game.contract.legs.length}`;
}

function payReward(game) {
  const contract = game.contract;
  game.credits += contract.rewardCredits;
  game.stats.creditsEarned += contract.rewardCredits;
  const tankRoom = 100 + game.upgrades.cargo * 15;
  const fuelPaid = Math.max(0, Math.min(contract.rewardFuel, tankRoom - game.fuel));
  game.fuel += fuelPaid;
  game.contractsDone = (game.contractsDone || 0) + 1;
  addLogEntry(game, 'contract',
    `Contract complete — ${contract.name} paid +${contract.rewardCredits} credits · +${Math.round(fuelPaid)} fuel.`);
  game.toast = {
    text: `CONTRACT COMPLETE +${contract.rewardCredits}cr +${Math.round(fuelPaid)} FUEL`,
    t: 4,
  };
}

// Feed one real event into the commission. Types: 'chart'
// (systemId), 'site' (planetId), 'artifact' (planetId), 'dock'
// (planetId). Only the active leg can advance; legs are a chain.
export function contractEvent(game, type, data = {}) {
  const leg = activeLeg(game);
  if (!leg) return false;
  let advanced = false;
  if (leg.kind === 'chart' && type === 'chart' && data.systemId === leg.targetSystemId) {
    leg.progress = leg.goal;
    advanced = true;
  } else if (leg.kind === 'survey' && data.planetId === leg.targetPlanetId) {
    if (type === 'artifact') {
      leg.progress = leg.goal;
      advanced = true;
    } else if (type === 'site' && !leg.needsArtifact) {
      leg.progress += 1;
      advanced = true;
    }
  } else if (leg.kind === 'deliver' && type === 'dock') {
    // Delivery lands at the named colony, or any colony dock
    // the survey reaches first: the report travels either way,
    // and a used-up dock can never strand the commission.
    leg.progress = leg.goal;
    advanced = true;
  }
  if (!advanced) return false;
  if (leg.progress < leg.goal) {
    addLogEntry(game, 'contract',
      `Contract leg ${game.contract.activeIndex + 1}: ${leg.text} (${leg.progress}/${leg.goal}).`);
    return true;
  }
  leg.done = true;
  addLogEntry(game, 'contract',
    `Contract leg ${game.contract.activeIndex + 1} done: ${leg.text}.`);
  game.contract.activeIndex += 1;
  if (game.contract.activeIndex >= game.contract.legs.length) {
    payReward(game);
    issueContract(game);
    addLogEntry(game, 'contract',
      `New contract issued: ${game.contract.name} — leg 1: ${game.contract.legs[0].text}.`);
  }
  return true;
}

// ---- the tracked-contract panel ----

export function drawContractPanel(ctx, game, x, y, w) {
  const contract = game.contract;
  const h = 150;
  ctx.fillStyle = 'rgba(6,12,26,0.95)';
  ctx.strokeStyle = '#ffd75e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText('SURVEY CONTRACT', x + 12, y + 20);
  ctx.textAlign = 'right';
  ctx.font = '11px Verdana, sans-serif';
  ctx.fillStyle = '#8fb8d8';
  ctx.fillText(`${game.contractsDone || 0} done`, x + w - 12, y + 20);
  ctx.textAlign = 'left';
  if (!contract) return h;
  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 14.5px Verdana, sans-serif';
  ctx.fillText(contract.name, x + 12, y + 42);
  contract.legs.forEach((leg, index) => {
    const rowY = y + 58 + index * 24;
    const isActive = index === contract.activeIndex;
    ctx.fillStyle = leg.done ? '#7dff9a' : isActive ? '#ffeeb0' : '#7d8aa0';
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillText(leg.done ? '✓' : isActive ? '▶' : '·', x + 12, rowY + 4);
    ctx.font = isActive ? 'bold 13px Verdana, sans-serif' : '13px Verdana, sans-serif';
    const progress = isActive && leg.goal > 1 ? ` (${leg.progress}/${leg.goal})` : '';
    ctx.fillText(`${index + 1}. ${leg.text}${progress}`, x + 30, rowY + 4);
  });
  ctx.fillStyle = '#a8e6b0';
  ctx.font = 'bold 12.5px Verdana, sans-serif';
  ctx.fillText(
    `Reward on delivery: +${contract.rewardCredits} credits · +${contract.rewardFuel} fuel`,
    x + 12, y + h - 12);
  return h;
}
