// survey.js — the exploration loop: scan a planet, read its sites,
// land, choose what to do there, and live with what you find.
// Discoveries land in the log with a timestamp and can yield fuel
// cells, credits, artifacts, star charts — or a hazard.

import { SITE_TYPE_LABELS, PLANET_TYPE_LABELS, artifactById, findPlanet } from './galaxy.js';
import {
  scanRadius, yieldMultiplier, showToast, burstParticles, chartedCount,
  chartConsequence, artifactConsequence, checkRankUp,
} from './state.js';
import { addLogEntry } from './log.js';
import { nearestPlanetInRange, damageHull } from './ship.js';
import { createRng } from './rng.js';
import { scannerDurationFactor, shieldMitigation } from './power.js';
import { crewEvent, crewDockArrival } from './crew.js';
import { contractEvent } from './contract.js';

// Choices offered at each site type. The first choice is the bold one.
export const SITE_CHOICES = {
  ruins: [
    { id: 'excavate', label: 'Excavate the deep vault' },
    { id: 'study', label: 'Study the glyphs' },
    { id: 'salvage', label: 'Salvage cut stone' },
  ],
  derelict: [
    { id: 'reactor', label: 'Restart the reactor' },
    { id: 'cargo', label: 'Strip the cargo hold' },
    { id: 'logs', label: 'Download the ship logs' },
  ],
  colony: [
    { id: 'dock', label: 'Dock at the colony' },
    { id: 'trade', label: 'Trade survey data' },
    { id: 'charts', label: 'Ask for star charts' },
  ],
  anomaly: [
    { id: 'probe', label: 'Probe the anomaly' },
    { id: 'observe', label: 'Record observations' },
    { id: 'harvest', label: 'Harvest exotic matter' },
  ],
  cache: [
    { id: 'open', label: 'Open the cache' },
    { id: 'sell', label: 'Sell the coordinates' },
  ],
};

// Start a scan of the nearest planet in range. The pulse ring takes
// about a second; a solar storm scrambles the scanner entirely.
export function startScan(game, audio) {
  if (game.storm.scramble > 0) {
    showToast(game, 'SCANNER SCRAMBLED BY STORM');
    return false;
  }
  const planet = nearestPlanetInRange(game, scanRadius(game));
  if (!planet) {
    showToast(game, 'NO PLANET IN SCAN RANGE — FLY CLOSER');
    return false;
  }
  // Scanner pips finish the sweep sooner; starved, it crawls.
  const duration = Math.max(0.5,
    (1.3 - game.upgrades.scanner * 0.2) * scannerDurationFactor(game));
  game.scan = { planetId: planet.id, t: 0, duration };
  game.selectedPlanetId = planet.id;
  game.sol += 0.1;
  if (audio) audio.scanPing();
  return true;
}

export function updateScan(game, dt, audio) {
  if (!game.scan) return;
  game.scan.t += dt;
  if (game.scan.t < game.scan.duration) return;
  const planet = findPlanet(game.galaxy, game.scan.planetId);
  game.scan = null;
  if (!planet) return;
  const firstScan = !planet.scanned;
  planet.scanned = true;
  game.stats.scans += 1;
  if (firstScan) {
    addLogEntry(game, 'discovery',
      `Scanned ${planet.name}: ${planet.temperatureK}K, ${planet.gravityG}g, ` +
      `resources ${planet.resourceIndex}/100, ${planet.sites.length} sites.`);
    game.stats.discoveries += 1;
  }
  game.selectedPlanetId = planet.id;
  const firstSite = planet.sites.find((s) => !s.explored) || planet.sites[0];
  game.selectedSiteId = firstSite ? firstSite.id : null;
  crewEvent(game, 'scan');
  game.view = 'survey';
  burstParticles(game, planet.x, planet.y, '#57d7ff', 18);
  if (audio) audio.scanPing();
}

// Begin the landing sequence for the selected site.
export function startLanding(game, audio) {
  const planet = findPlanet(game.galaxy, game.selectedPlanetId);
  if (!planet) return false;
  const site = planet.sites.find((s) => s.id === game.selectedSiteId);
  if (!site) return false;
  game.landing = { siteId: site.id, t: 0, duration: 1.3 };
  game.sol += 0.2;
  if (audio) audio.dockClunk();
  return true;
}

export function updateLanding(game, dt, audio) {
  if (!game.landing) return;
  game.landing.t += dt;
  if (game.landing.t >= game.landing.duration) {
    game.landing = null;
    game.siteOutcome = null;
    // Touchdown puts the rover on the surface first: the player
    // reads the ground, weighs the sites again from the terrain,
    // and only then commits to a site's choices.
    game.view = 'surface';
    game.stats.landings += 1;
    showToast(game, 'TOUCHDOWN — ROVER AWAY');
    if (audio) audio.landThud();
  }
}

function unlockNextSystem(game) {
  const locked = game.galaxy.systems.find((s) => !s.charted);
  if (!locked) return null;
  locked.charted = true;
  return locked;
}

function grantChart(game, audio) {
  const unlocked = unlockNextSystem(game);
  if (unlocked) {
    game.latestChartSystemId = unlocked.id;
    game.chartBanner = { systemId: unlocked.id, t: 9 };
    const consequence = chartConsequence(game, unlocked.id);
    addLogEntry(game, 'chart', consequence.saving > 0
      ? `Star chart recovered: ${unlocked.name} charted — wormhole saves ${consequence.saving} fuel.`
      : `Star chart recovered: ${unlocked.name} charted — ${consequence.detail}.`);
    contractEvent(game, 'chart', { systemId: unlocked.id });
    checkRankUp(game);
    showToast(game, `NEW SYSTEM CHARTED: ${unlocked.name.toUpperCase()}`);
  } else {
    game.credits += 40;
    addLogEntry(game, 'chart', 'Duplicate star chart sold to the cartographers: +40 credits.');
  }
  if (audio) audio.discoveryChime();
}

function grantArtifact(game, site, audio) {
  const artifact = artifactById(site.artifactId);
  site.artifactId = null;
  game.artifactsFound.push(artifact.id);
  game.artifactCard = { artifactId: artifact.id, t: 0 };
  game.stats.discoveries += 1;
  const consequence = artifactConsequence(game);
  addLogEntry(game, 'artifact',
    `ARTIFACT RECOVERED: ${artifact.name} (${game.artifactsFound.length} of 8) — ` +
    `${consequence.detail}.`);
  contractEvent(game, 'artifact', { planetId: site.planetId });
  crewEvent(game, 'artifact');
  checkRankUp(game);
  showToast(game, `ARTIFACT: ${artifact.name.toUpperCase()}`, 4);
  if (audio) audio.artifactFanfare();
}

function grantCredits(game, amount, why) {
  const gained = Math.round(amount * yieldMultiplier(game));
  game.credits += gained;
  game.stats.creditsEarned += gained;
  addLogEntry(game, 'discovery', `${why}: +${gained} credits.`);
  return gained;
}

function grantFuel(game, amount, why) {
  const gained = Math.round(amount * yieldMultiplier(game));
  game.fuel = Math.min(100 + game.upgrades.cargo * 15, game.fuel + gained);
  addLogEntry(game, 'discovery', `${why}: +${gained} fuel cells.`);
  return gained;
}

// The hull a site's seeded hazard would take: the roll minus
// plating tiers and whatever the Shields pips absorb. One
// helper, so the preview and the ground truth never disagree.
function siteHazardDamage(game, rng) {
  return Math.max(2, Math.round(rng.range(8, 18)
    - game.upgrades.shields * 3 - shieldMitigation(game)));
}

// Resolve one site choice. Outcomes are seeded per site, so a given
// site always holds the same secret; the choice decides the risk.
export function resolveSiteChoice(game, choiceId, audio) {
  const planet = findPlanet(game.galaxy, game.selectedPlanetId);
  if (!planet) return;
  const site = planet.sites.find((s) => s.id === game.selectedSiteId);
  if (!site || site.explored) return;
  const rng = createRng(site.seed);
  const hazardRoll = rng.next();
  const hazardDamage = siteHazardDamage(game, rng);
  let outcome = '';

  if (site.type === 'colony' && choiceId === 'dock') {
    site.explored = true;
    game.view = 'dock';
    addLogEntry(game, 'dock', `Docked at ${site.name}, ${planet.name}.`);
    // Delivery first, then rest: the commission pays at the dock.
    contractEvent(game, 'dock', { planetId: planet.id });
    crewDockArrival(game);
    if (audio) audio.dockClunk();
    return;
  }

  site.explored = true;
  game.stats.discoveries += 1;
  crewEvent(game, 'site');

  if (site.artifactId && (choiceId === 'excavate' || choiceId === 'probe')) {
    grantArtifact(game, site, audio);
    outcome = 'The vault opens. Something ancient and impossible is inside.';
  } else if (site.hasChart && ['study', 'logs', 'charts', 'probe'].includes(choiceId)) {
    site.hasChart = false;
    grantChart(game, audio);
    outcome = 'A star chart, folded into the records. A new route lights up.';
  } else if (hazardRoll < 0.22 && ['excavate', 'reactor', 'probe', 'harvest'].includes(choiceId)) {
    damageHull(game, hazardDamage, `a hazard at ${site.name}`, audio);
    const credits = grantCredits(game, rng.range(15, 35), 'Recovered scrap after the accident');
    outcome = `The site bites back — hull damage — but the crew salvages ${credits} credits of scrap.`;
  } else {
    switch (choiceId) {
      case 'excavate': {
        const c = grantCredits(game, rng.range(45, 95), 'Relics sold to collectors');
        outcome = `Relics in the deep vault sell for ${c} credits.`;
        break;
      }
      case 'study': {
        const c = grantCredits(game, rng.range(25, 45), 'Glyph translations published');
        outcome = `The glyphs describe a sky that no longer exists. Data sells for ${c} credits.`;
        break;
      }
      case 'salvage': {
        const f = grantFuel(game, rng.range(12, 22), 'Cut stone traded for fuel cells');
        outcome = `Cut stone trades well at the next port: +${f} fuel cells.`;
        break;
      }
      case 'reactor': {
        const f = grantFuel(game, rng.range(20, 32), 'Reactor siphoned');
        outcome = `The old reactor still holds a charge: +${f} fuel cells.`;
        break;
      }
      case 'cargo': {
        const c = grantCredits(game, rng.range(50, 110), 'Cargo hold stripped');
        outcome = `Sealed crates, still good: +${c} credits.`;
        break;
      }
      case 'logs': {
        const c = grantCredits(game, rng.range(20, 40), 'Ship logs sold as history');
        outcome = `The logs end mid-sentence. Historians pay ${c} credits anyway.`;
        break;
      }
      case 'trade': {
        const c = grantCredits(game, rng.range(30, 55), 'Survey data traded');
        outcome = `The colony buys your survey data for ${c} credits.`;
        break;
      }
      case 'charts': {
        const c = grantCredits(game, 15, 'Local route tips');
        outcome = `No new charts here, but the pilots share route tips worth ${c} credits.`;
        break;
      }
      case 'probe': {
        const c = grantCredits(game, rng.range(35, 70), 'Anomaly data sold to researchers');
        outcome = `The probe comes back humming. The data sells for ${c} credits.`;
        break;
      }
      case 'observe': {
        const c = grantCredits(game, rng.range(25, 45), 'Observations published');
        outcome = `Careful notes, patiently taken: +${c} credits.`;
        break;
      }
      case 'harvest': {
        const f = grantFuel(game, rng.range(22, 34), 'Exotic matter refined to fuel');
        outcome = `Exotic matter refines beautifully: +${f} fuel cells.`;
        break;
      }
      case 'open': {
        const f = grantFuel(game, rng.range(14, 24), 'Cache opened');
        const c = grantCredits(game, rng.range(20, 40), 'Cache valuables');
        outcome = `Fuel cells and trade goods: +${f} fuel, +${c} credits.`;
        break;
      }
      case 'sell': {
        const c = grantCredits(game, rng.range(45, 70), 'Cache coordinates sold');
        outcome = `A hauler pays ${c} credits for the coordinates, no questions asked.`;
        break;
      }
      default:
        outcome = 'Nothing here but dust and quiet.';
    }
    if (audio) audio.discoveryChime();
  }

  game.siteOutcome = outcome;
  // The commission counts the site once its outcome is known,
  // so an artifact leg completes on the recovery, not before it.
  contractEvent(game, 'site', { planetId: planet.id });
  burstParticles(game, planet.x, planet.y, '#ffd75e', 30);
  checkWin(game);
}

// Win: all 8 artifacts recovered and all 12 systems charted.
export function checkWin(game) {
  if (game.endState) return;
  if (game.artifactsFound.length >= 8 && chartedCount(game) >= 12) {
    game.endState = {
      won: true,
      reason: 'Survey complete: every artifact recovered, every system charted.',
    };
    game.view = 'end';
  }
}

// The survey drone warns about hazards before you commit.
export function siteHazardHint(game, site) {
  if (game.upgrades.drone < 1) return null;
  const rng = createRng(site.seed);
  const risky = rng.next() < 0.22;
  return risky ? 'Drone warning: hazard risk HIGH at this site.'
    : 'Drone report: hazard risk low.';
}

// What the survey sensors promise at a site, before you land: the
// bold move's seeded yield and its seeded hazard, read with the
// same roll order resolveSiteChoice uses, so every panel previews
// the ground truth instead of inventing a number. The drone
// upgrade gates the hazard half, exactly as the site panel does.
// Returned in parts so the survey rows, the surface labels and
// the landing decision strip can each colour yield and hazard
// their own way while quoting the same numbers.
export function siteDecision(game, site) {
  if (site.explored) {
    return {
      yieldText: 'nothing left to take', hazardText: 'explored',
      hazardLevel: 'none', hazardDamage: 0,
    };
  }
  if (site.type === 'colony') {
    return {
      yieldText: 'refuel · repair · upgrades', hazardText: 'hazard: none',
      hazardLevel: 'none', hazardDamage: 0,
    };
  }
  const rng = createRng(site.seed);
  const hazardRoll = rng.next();
  const hazardDamage = siteHazardDamage(game, rng);
  const mult = yieldMultiplier(game);
  let yieldText = '';
  if (site.type === 'ruins') {
    yieldText = `+${Math.round(rng.range(45, 95) * mult)} credits`;
  } else if (site.type === 'derelict') {
    yieldText = `+${Math.round(rng.range(20, 32) * mult)} fuel`;
  } else if (site.type === 'anomaly') {
    yieldText = `+${Math.round(rng.range(35, 70) * mult)} credits`;
  } else {
    const fuel = Math.round(rng.range(14, 24) * mult);
    const credits = Math.round(rng.range(20, 40) * mult);
    yieldText = `+${fuel} fuel, +${credits} credits`;
  }
  if (game.upgrades.drone < 1) {
    return {
      yieldText, hazardText: 'hazard unknown', hazardLevel: 'unknown', hazardDamage,
    };
  }
  const boldCanBite = ['ruins', 'derelict', 'anomaly'].includes(site.type);
  const bites = boldCanBite && hazardRoll < 0.22;
  return {
    yieldText,
    hazardText: bites ? `hazard: hull −${hazardDamage}` : 'hazard: low',
    hazardLevel: bites ? 'high' : 'low',
    hazardDamage,
  };
}

// The one-line form the survey rows have always printed.
export function siteYieldPreview(game, site) {
  if (site.explored || site.type === 'colony') return siteDecision(game, site).yieldText;
  const decision = siteDecision(game, site);
  return `${decision.yieldText} · ${decision.hazardText}`;
}

// The ground truth under one site, drone or no drone: does its
// bold move carry the seeded hazard? The log records what the
// survey found; the drone only decides whether the player is
// warned before landing.
export function siteSeededHazard(site) {
  if (!['ruins', 'derelict', 'anomaly'].includes(site.type)) return false;
  const rng = createRng(site.seed);
  return rng.next() < 0.22;
}

// A whole planet's hazard in one word: how many of its sites
// carry a seeded hazard on their bold move. Same roll the site
// resolution uses, so the scan chip and the NEXT strip never
// promise what the ground will not do.
export function planetHazardLevel(planet) {
  const riskyTypes = ['ruins', 'derelict', 'anomaly'];
  let risky = 0;
  planet.sites.forEach((site) => {
    if (!riskyTypes.includes(site.type)) return;
    const rng = createRng(site.seed);
    if (rng.next() < 0.22) risky += 1;
  });
  if (risky === 0) return 'LOW';
  if (risky === 1) return 'MODERATE';
  return 'HIGH';
}

// ---- survey + site panels ----

function drawPanelShell(ctx, x, y, w, h, title) {
  // Fully opaque: the dimmed sector behind must not ghost through.
  ctx.fillStyle = '#060c1a';
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#bfefff';
  ctx.font = 'bold 26px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, x + 24, y + 40);
}

export function drawSurveyPanel(ctx, game, width, height, drawPlanetFn) {
  const planet = findPlanet(game.galaxy, game.selectedPlanetId);
  if (!planet) return;
  const panelW = 920;
  const panelH = 604;
  const px = (width - panelW) / 2;
  const py = (height - panelH) / 2 + 16;
  drawPanelShell(ctx, px, py, panelW, panelH, `SURVEY — ${planet.name.toUpperCase()}`);

  // Large planet render with the scan rings around it. The radius
  // leaves room for the ring system (outer band 1.67 radii) and a
  // moon beyond it, all clear of the readings column.
  const cx = px + 208;
  const cy = py + 268;
  drawPlanetFn(ctx, planet, cx, cy, 102, game.time, { big: true, moonAngle: -2.25 });
  ctx.strokeStyle = 'rgba(87,215,255,0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 182 + Math.sin(game.time * 2.4) * 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(87,215,255,0.32)';
  ctx.beginPath();
  ctx.arc(cx, cy, 198, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#9fc6e8';
  ctx.font = '15px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCAN COMPLETE', cx, cy + 238);
  ctx.textAlign = 'left';

  const rx = px + 430;
  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 19px Verdana, sans-serif';
  ctx.fillText('READINGS', rx, py + 92);
  ctx.font = '17px Verdana, sans-serif';
  ctx.fillStyle = '#cfe9ff';
  ctx.fillText(`Type: ${PLANET_TYPE_LABELS[planet.type]}`, rx, py + 122);
  ctx.fillText(`Temperature: ${planet.temperatureK} K`, rx, py + 149);
  ctx.fillText(`Gravity: ${planet.gravityG} g`, rx, py + 176);
  ctx.fillText(`Resource index: ${planet.resourceIndex} / 100`, rx, py + 203);
  const showsRings = planet.hasRings || planet.type === 'gas';
  ctx.fillText(`Moons: ${planet.moonCount}${showsRings ? ' · ring system' : ''}`, rx, py + 230);

  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 19px Verdana, sans-serif';
  ctx.fillText(`SITES (${planet.sites.length}) — click one, then LAND`, rx, py + 268);
  // Rows are sized so all four sit fully above the LAND buttons
  // with a clear gap: last row ends at py+464, buttons at py+540,
  // and the selected site's decision line fills the space between.
  planet.sites.forEach((site, index) => {
    const sy = py + 282 + index * 47;
    const selected = site.id === game.selectedSiteId;
    ctx.fillStyle = selected ? '#14532d' : 'rgba(16,32,58,0.9)';
    ctx.strokeStyle = selected ? '#7dff9a' : '#2c5f8a';
    ctx.beginPath();
    ctx.roundRect(rx, sy, 460, 41, 8);
    ctx.fill();
    ctx.stroke();
    game.buttons.push({ x: rx, y: sy, w: 460, h: 41, action: 'selectSite', data: site.id, enabled: true });
    ctx.fillStyle = '#eaf7ff';
    ctx.font = 'bold 16px Verdana, sans-serif';
    ctx.fillText(`${index + 1}. ${site.name}`, rx + 12, sy + 18);
    ctx.font = '12.5px Verdana, sans-serif';
    ctx.fillStyle = site.explored ? '#8fb8d8' : '#ffd75e';
    const kind = site.explored ? 'explored'
      : site.artifactId && game.upgrades.drone >= 2 ? `${SITE_TYPE_LABELS[site.type]} · strong signal!`
        : SITE_TYPE_LABELS[site.type];
    ctx.fillText(`${kind} · ${siteYieldPreview(game, site)}`, rx + 12, sy + 35);
  });

  const chosen = planet.sites.find((site) => site.id === game.selectedSiteId);
  if (chosen) {
    ctx.font = '14px Verdana, sans-serif';
    ctx.fillStyle = '#9fc6e8';
    ctx.fillText(`Landing at ${chosen.name}: ${siteYieldPreview(game, chosen)} · 0.2 sol · rover survey next`, rx, py + 498);
  }

  const landY = py + panelH - 64;
  ctx.fillStyle = '#14532d';
  ctx.strokeStyle = '#7dff9a';
  ctx.beginPath();
  ctx.roundRect(rx, landY, 220, 46, 8);
  ctx.fill();
  ctx.stroke();
  game.buttons.push({ x: rx, y: landY, w: 220, h: 46, action: 'land', data: null, enabled: true });
  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LAND (F)', rx + 110, landY + 30);
  ctx.fillStyle = '#123a5e';
  ctx.strokeStyle = '#57d7ff';
  ctx.beginPath();
  ctx.roundRect(rx + 240, landY, 220, 46, 8);
  ctx.fill();
  ctx.stroke();
  game.buttons.push({ x: rx + 240, y: landY, w: 220, h: 46, action: 'backToSector', data: null, enabled: true });
  ctx.fillStyle = '#eaf7ff';
  ctx.fillText('Back to flight', rx + 350, landY + 30);
  ctx.textAlign = 'left';

  if (game.landing) {
    const progress = game.landing.t / game.landing.duration;
    ctx.fillStyle = 'rgba(6,12,26,0.75)';
    ctx.fillRect(px, py, panelW, panelH);
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 24px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LANDING…', px + panelW / 2, py + panelH / 2 - 20);
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px + 200, py + panelH / 2 + 20);
    ctx.lineTo(px + 200 + progress * (panelW - 400), py + panelH / 2 + 20);
    ctx.stroke();
    ctx.textAlign = 'left';
  }
}

export function drawSitePanel(ctx, game, width, height) {
  const planet = findPlanet(game.galaxy, game.selectedPlanetId);
  if (!planet) return;
  const site = planet.sites.find((s) => s.id === game.selectedSiteId);
  if (!site) return;
  const panelW = 780;
  const panelH = 480;
  const px = (width - panelW) / 2;
  const py = (height - panelH) / 2 + 20;
  drawPanelShell(ctx, px, py, panelW, panelH, site.name.toUpperCase());
  ctx.fillStyle = '#9fc6e8';
  ctx.font = '16px Verdana, sans-serif';
  ctx.fillText(`${SITE_TYPE_LABELS[site.type]} · ${planet.name}`, px + 24, py + 72);

  const hint = siteHazardHint(game, site);
  if (hint && !site.explored) {
    ctx.fillStyle = hint.includes('HIGH') ? '#ff9a9a' : '#a8e6b0';
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.fillText(hint, px + 24, py + 100);
  }

  if (!site.explored) {
    const choices = SITE_CHOICES[site.type];
    choices.forEach((choice, index) => {
      const cy = py + 124 + index * 66;
      ctx.fillStyle = '#123a5e';
      ctx.strokeStyle = '#57d7ff';
      ctx.beginPath();
      ctx.roundRect(px + 24, cy, panelW - 48, 54, 9);
      ctx.fill();
      ctx.stroke();
      game.buttons.push({ x: px + 24, y: cy, w: panelW - 48, h: 54, action: 'siteChoice', data: choice.id, enabled: true });
      ctx.fillStyle = '#eaf7ff';
      ctx.font = 'bold 18px Verdana, sans-serif';
      ctx.fillText(`${index + 1}. ${choice.label}`, px + 42, cy + 34);
    });
  } else {
    ctx.fillStyle = '#eaf7ff';
    ctx.font = '17px Verdana, sans-serif';
    const text = game.siteOutcome || 'This site has been explored.';
    wrapText(ctx, text, px + 24, py + 150, panelW - 48, 26);
    const by = py + panelH - 70;
    ctx.fillStyle = '#14532d';
    ctx.strokeStyle = '#7dff9a';
    ctx.beginPath();
    ctx.roundRect(px + 24, by, 260, 48, 8);
    ctx.fill();
    ctx.stroke();
    game.buttons.push({ x: px + 24, y: by, w: 260, h: 48, action: 'backToSector', data: null, enabled: true });
    ctx.fillStyle = '#eaf7ff';
    ctx.font = 'bold 16px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Return to orbit (F)', px + 154, by + 31);
    ctx.textAlign = 'left';
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cursorY = y;
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = test;
    }
  });
  if (line) ctx.fillText(line, x, cursorY);
}
