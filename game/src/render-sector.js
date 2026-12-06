// render-sector.js — the flight view: three parallax star layers,
// the system star, big shaded planets with labels and site markers,
// asteroid belts, the SV Lantern with its engine plume and drift
// trail, scan pulses, particles and solar-storm streaks.

import { SECTOR_WIDTH, SECTOR_HEIGHT, SITE_TYPE_LABELS, PLANET_TYPE_LABELS } from './galaxy.js';
import { drawPlanet } from './render-planets.js';
import { createRng, clampNumber } from './rng.js';
import { scanRadius, nextJumpPlan, chartConsequence, chartedCount } from './state.js';
import {
  courseEstimate, formatDrift, shipSpeed,
  hazardBannerText, hazardPlanet, isSheltered, SHELTER_CLEARANCE,
} from './ship.js';
import { planetHazardLevel } from './survey.js';
import { contractLegLabel } from './contract.js';

// Planets draw larger than their collision radius in the flight
// view, so a world fills its share of the frame and its rings,
// moons and labels have room to read. Gameplay distances still
// use planet.radius; only the picture grows. The scale sits a
// touch closer than the first survey pass so ship, course and
// worlds read at a glance.
const SECTOR_PLANET_SCALE = 1.38;

function displayRadius(planet) {
  return planet.radius * SECTOR_PLANET_SCALE;
}

export function updateCamera(game, viewWidth, viewHeight) {
  const targetX = clampNumber(game.ship.x - viewWidth / 2, 0, SECTOR_WIDTH - viewWidth);
  const targetY = clampNumber(game.ship.y - viewHeight / 2, 0, SECTOR_HEIGHT - viewHeight);
  game.camera.x += (targetX - game.camera.x) * 0.12;
  game.camera.y += (targetY - game.camera.y) * 0.12;
}

function drawStarLayers(ctx, game, viewWidth, viewHeight) {
  const system = game.galaxy.systems[game.systemId];
  const parallax = [0.25, 0.5, 0.8];
  const brightness = ['#5a6f96', '#93a9cc', '#e6efff'];
  system.starfield.forEach((layer, layerIndex) => {
    ctx.fillStyle = brightness[layerIndex];
    const offsetX = game.camera.x * parallax[layerIndex];
    const offsetY = game.camera.y * parallax[layerIndex];
    layer.forEach((star) => {
      const x = ((star.x - offsetX) % SECTOR_WIDTH + SECTOR_WIDTH) % SECTOR_WIDTH;
      const y = ((star.y - offsetY) % SECTOR_HEIGHT + SECTOR_HEIGHT) % SECTOR_HEIGHT;
      if (x > viewWidth || y > viewHeight) return;
      const twinkle = 0.65 + 0.35 * Math.sin(game.time * 2 + star.twinkle);
      ctx.globalAlpha = twinkle;
      ctx.beginPath();
      ctx.arc(x, y, star.size, 0, Math.PI * 2);
      ctx.fill();
    });
  });
  ctx.globalAlpha = 1;
}

function drawSystemStar(ctx, game, camX, camY) {
  const system = game.galaxy.systems[game.systemId];
  const x = SECTOR_WIDTH / 2 - camX;
  const y = SECTOR_HEIGHT / 2 - camY;
  const glow = ctx.createRadialGradient(x, y, 10, x, y, 250);
  glow.addColorStop(0, 'rgba(255,236,170,0.95)');
  glow.addColorStop(0.22, 'rgba(255,198,96,0.5)');
  glow.addColorStop(0.55, 'rgba(255,170,70,0.18)');
  glow.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 250, 0, Math.PI * 2);
  ctx.fill();
  // Corona rays and surface granulation, seeded per system so the
  // star holds still for the camera instead of flickering.
  const rng = createRng(system.starSeed);
  ctx.fillStyle = 'rgba(255,214,120,0.13)';
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + rng.range(-0.12, 0.12);
    const length = rng.range(95, 165);
    const spread = rng.range(0.05, 0.11);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle - spread) * 40, y + Math.sin(angle - spread) * 40);
    ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    ctx.lineTo(x + Math.cos(angle + spread) * 40, y + Math.sin(angle + spread) * 40);
    ctx.closePath();
    ctx.fill();
  }
  const core = ctx.createRadialGradient(x - 12, y - 12, 4, x, y, 46);
  core.addColorStop(0, '#fffbe8');
  core.addColorStop(0.55, '#ffeeb0');
  core.addColorStop(1, '#ffc46b');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(x, y, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 44, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(214,140,50,0.28)';
  for (let i = 0; i < 30; i++) {
    ctx.beginPath();
    ctx.arc(x + rng.range(-36, 36), y + rng.range(-36, 36), rng.range(2.5, 6.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(x - 10, y - 10, 13, 0, Math.PI * 2);
  ctx.fill();
}

function drawBelts(ctx, game, camX, camY) {
  const system = game.galaxy.systems[game.systemId];
  system.belts.forEach((belt) => {
    const rng = createRng(belt.seed);
    ctx.fillStyle = 'rgba(200,170,130,0.045)';
    ctx.beginPath();
    ctx.ellipse(belt.x - camX, belt.y - camY, belt.radiusX, belt.radiusY, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 42; i++) {
      const angle = rng.range(0, Math.PI * 2);
      const ring = rng.range(0.5, 1.05);
      const rx = belt.x + Math.cos(angle) * belt.radiusX * ring - camX;
      const ry = belt.y + Math.sin(angle) * belt.radiusY * ring - camY;
      const size = rng.range(5, 15);
      const spin = rng.range(0, Math.PI * 2);
      const points = [];
      const sides = 6 + (i % 3);
      for (let v = 0; v < sides; v++) {
        const va = spin + (v / sides) * Math.PI * 2;
        const vr = size * rng.range(0.65, 1.15);
        points.push([rx + Math.cos(va) * vr, ry + Math.sin(va) * vr]);
      }
      // Shaded rock: a dark body with a lit facet toward the star,
      // so the belt reads as tumbling stone, not pale dots.
      ctx.fillStyle = i % 3 ? '#7d6c52' : '#93835f';
      ctx.beginPath();
      points.forEach(([px, py], index) => {
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(232,216,184,0.75)';
      ctx.beginPath();
      points.forEach(([px, py], index) => {
        const fx = rx + (px - rx) * 0.5 - size * 0.16;
        const fy = ry + (py - ry) * 0.5 - size * 0.16;
        if (index === 0) ctx.moveTo(fx, fy);
        else ctx.lineTo(fx, fy);
      });
      ctx.closePath();
      ctx.fill();
    }
    // Belt label on a dark backing, held below the HUD bar and
    // system banner so the frame edge never clips it — and only
    // while the belt itself is in frame to be labelled and no
    // panel is covering the flight view.
    const beltScreenY = belt.y - camY;
    if (beltScreenY < -40 || beltScreenY > 840) return;
    if (['survey', 'site', 'dock', 'starmap', 'surface'].includes(game.view)) return;
    ctx.font = 'bold 13px Verdana, sans-serif';
    const beltLabelW = ctx.measureText('ASTEROID BELT').width + 20;
    const beltLabelY = Math.max(124, belt.y - belt.radiusY - 12 - camY);
    const beltLabelX = Math.max(beltLabelW / 2 + 6,
      Math.min(1274 - beltLabelW / 2, belt.x - camX));
    ctx.fillStyle = 'rgba(5,10,24,0.78)';
    ctx.beginPath();
    ctx.roundRect(beltLabelX - beltLabelW / 2, beltLabelY - 17, beltLabelW, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#d8c8a8';
    ctx.textAlign = 'center';
    ctx.fillText('ASTEROID BELT', beltLabelX, beltLabelY);
    ctx.textAlign = 'left';
  });
}

function drawSiteMarkers(ctx, game, planet, screenX, screenY) {
  if (!planet.scanned) return;
  const ringRadius = displayRadius(planet) + 18;
  planet.sites.forEach((site, index) => {
    const angle = -Math.PI / 2 + index * (Math.PI * 2 / planet.sites.length);
    const mx = screenX + Math.cos(angle) * ringRadius;
    const my = screenY + Math.sin(angle) * ringRadius;
    ctx.fillStyle = site.explored ? '#5a6f96'
      : site.type === 'colony' ? '#7dff9a' : '#ffd75e';
    ctx.beginPath();
    ctx.arc(mx, my, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0a1428';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
}

function drawPlanetDiscs(ctx, game, camX, camY, viewWidth, viewHeight) {
  const system = game.galaxy.systems[game.systemId];
  // Faint orbit rings around the system star, so the sector reads
  // as a solar system and not a scatter of dots.
  ctx.strokeStyle = 'rgba(120,160,210,0.13)';
  ctx.lineWidth = 1.5;
  system.planets.forEach((planet) => {
    const orbitRadius = Math.hypot(planet.x - SECTOR_WIDTH / 2, (planet.y - SECTOR_HEIGHT / 2) / 0.72);
    ctx.beginPath();
    ctx.ellipse(SECTOR_WIDTH / 2 - camX, SECTOR_HEIGHT / 2 - camY,
      orbitRadius, orbitRadius * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
  });
  system.planets.forEach((planet) => {
    const x = planet.x - camX;
    const y = planet.y - camY;
    if (x < -320 || y < -320 || x > viewWidth + 320 || y > viewHeight + 320) return;
    const shownRadius = displayRadius(planet);
    // The selected world's first moon parks upper-left of its
    // disc, clear of rings, HUD and labels, instead of drifting
    // under the resource bar mid-scan.
    drawPlanet(ctx, planet, x, y, shownRadius, game.time,
      planet.id === game.selectedPlanetId ? { moonAngle: -0.6 } : {});
    drawSiteMarkers(ctx, game, planet, x, y);

    if (game.courseTargetId === planet.id) {
      ctx.strokeStyle = '#ffd75e';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(x, y, shownRadius + 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  });
}

// Label pills draw after the scan pulse, so no expanding ring,
// course ring or orbit line can ever strike through a planet's
// name. Each pill sits below the rings and site markers on a
// dark backing, held inside the frame above the controls bar.
function drawPlanetLabels(ctx, game, camX, camY, viewWidth, viewHeight) {
  const system = game.galaxy.systems[game.systemId];
  system.planets.forEach((planet) => {
    const x = planet.x - camX;
    const y = planet.y - camY;
    const shownRadius = displayRadius(planet);
    // No label for a world whose disc is out of frame: a clamped
    // pill would name a planet the player cannot see.
    if (x + shownRadius < 0 || x - shownRadius > viewWidth
      || y + shownRadius < 58 || y - shownRadius > viewHeight - 30) return;
    const hasColony = planet.sites.some((site) => site.type === 'colony');
    const label = planet.scanned ? planet.name : `${planet.name} (?)`;
    const sub = planet.scanned
      ? `${planet.sites.filter((s) => !s.explored).length} sites unexplored${hasColony ? ' · COLONY' : ''}`
      : 'unscanned — press E in range';
    ctx.font = 'bold 17px Verdana, sans-serif';
    const labelWidth = ctx.measureText(label).width;
    ctx.font = '13px Verdana, sans-serif';
    const subWidth = ctx.measureText(sub).width;
    const pillW = Math.max(labelWidth, subWidth) + 28;
    const pillH = 52;
    const pillX = Math.max(6, Math.min(viewWidth - pillW - 6, x - pillW / 2));
    const pillY = Math.max(64, Math.min(y + shownRadius + 34, viewHeight - 92));
    ctx.fillStyle = 'rgba(5,10,24,0.86)';
    ctx.strokeStyle = 'rgba(87,215,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 8);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px Verdana, sans-serif';
    ctx.fillStyle = '#eaf7ff';
    ctx.fillText(label, pillX + pillW / 2, pillY + 22);
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillStyle = hasColony ? '#7dff9a' : '#9fc6e8';
    ctx.fillText(sub, pillX + pillW / 2, pillY + 42);
    ctx.textAlign = 'left';
  });
}

function drawCourseLine(ctx, game, camX, camY) {
  if (!game.courseTargetId) return;
  const system = game.galaxy.systems[game.systemId];
  const planet = system.planets.find((p) => p.id === game.courseTargetId);
  if (!planet) return;
  ctx.strokeStyle = 'rgba(255,215,94,0.75)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([11, 8]);
  ctx.beginPath();
  ctx.moveTo(game.ship.x - camX, game.ship.y - camY);
  ctx.lineTo(planet.x - camX, planet.y - camY);
  ctx.stroke();
  ctx.setLineDash([]);
  // The target's dashed arrival ring is drawn with the discs;
  // the line itself stops at the world it names.
}

// The price of the plotted course, riding its own line: fuel to
// burn and sols to land, from the ship's real thrust numbers.
// Drawn after the planet labels so nothing strikes through it.
function drawCourseLabel(ctx, game, camX, camY, viewWidth, viewHeight) {
  if (!game.courseTargetId) return;
  const system = game.galaxy.systems[game.systemId];
  const planet = system.planets.find((p) => p.id === game.courseTargetId);
  if (!planet) return;
  const estimate = courseEstimate(game, planet);
  const hasColony = planet.sites.some((site) => site.type === 'colony');
  const text = `${estimate.fuel} fuel · ${estimate.sols.toFixed(1)} sol to ${hasColony ? 'dock' : 'land'}`;
  const shipX = game.ship.x - camX;
  const shipY = game.ship.y - camY;
  const planetX = planet.x - camX;
  const planetY = planet.y - camY;
  const dx = planetX - shipX;
  const dy = planetY - shipY;
  const length = Math.hypot(dx, dy) || 1;
  // Step off the line toward the top of the frame, so the label
  // names the line without sitting on it.
  const midX = (shipX + planetX) / 2 + (dy / length) * 38;
  const midY = (shipY + planetY) / 2 - (dx / length) * 38;
  ctx.font = 'bold 14.5px Verdana, sans-serif';
  const pillW = ctx.measureText(text).width + 26;
  const pillX = Math.max(8, Math.min(viewWidth - pillW - 8, midX - pillW / 2));
  const pillY = Math.max(66, Math.min(viewHeight - 120, midY - 15));
  ctx.fillStyle = 'rgba(20,16,4,0.94)';
  ctx.strokeStyle = '#ffd75e';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, 30, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffeeb0';
  ctx.textAlign = 'center';
  ctx.fillText(text, pillX + pillW / 2, pillY + 20);
  ctx.textAlign = 'left';
}

export function drawShip(ctx, game, x, y, scale = 1) {
  const ship = game.ship;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ship.angle);
  ctx.scale(scale, scale);

  // Engine plume: a flickering cone behind the hull.
  if (ship.thrusting) {
    const flicker = 0.75 + Math.random() * 0.5;
    const plume = ctx.createLinearGradient(-14, 0, -14 - 44 * flicker, 0);
    plume.addColorStop(0, 'rgba(180,240,255,0.95)');
    plume.addColorStop(0.4, 'rgba(87,215,255,0.7)');
    plume.addColorStop(1, 'rgba(87,215,255,0)');
    ctx.fillStyle = plume;
    ctx.beginPath();
    ctx.moveTo(-13, -6);
    ctx.lineTo(-14 - 46 * flicker, 0);
    ctx.lineTo(-13, 6);
    ctx.closePath();
    ctx.fill();
  }

  // Hull: a lantern-like survey ship — round cabin, long prow, fins.
  ctx.fillStyle = '#dfe9f5';
  ctx.strokeStyle = '#22344d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(6, -8);
  ctx.lineTo(-10, -8);
  ctx.lineTo(-16, -15);
  ctx.lineTo(-14, -4);
  ctx.lineTo(-14, 4);
  ctx.lineTo(-16, 15);
  ctx.lineTo(-10, 8);
  ctx.lineTo(6, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffb03c';
  ctx.beginPath();
  ctx.arc(2, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#22344d';
  ctx.stroke();
  ctx.fillStyle = '#57d7ff';
  ctx.fillRect(-14, -3, 6, 6);
  ctx.restore();
}

function drawShipAndTrail(ctx, game, camX, camY) {
  const ship = game.ship;
  ctx.strokeStyle = 'rgba(87,215,255,0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ship.trail.forEach((point, index) => {
    const x = point.x - camX;
    const y = point.y - camY;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // The ship flies large in frame: silhouette, plume and trail
  // must read before any label does.
  drawShip(ctx, game, ship.x - camX, ship.y - camY, 2.2);

  ctx.font = 'bold 13px Verdana, sans-serif';
  const nameWidth = ctx.measureText('SV LANTERN').width;
  ctx.fillStyle = 'rgba(5,10,24,0.78)';
  ctx.beginPath();
  ctx.roundRect(ship.x - camX - nameWidth / 2 - 8, ship.y - camY - 66, nameWidth + 16, 22, 6);
  ctx.fill();
  ctx.fillStyle = '#eaf7ff';
  ctx.textAlign = 'center';
  ctx.fillText('SV LANTERN', ship.x - camX, ship.y - camY - 50);
  ctx.textAlign = 'left';

  // Drift and heading under the hull, read off the live
  // velocity: the feel of the ship, priced in numbers.
  if (shipSpeed(ship) >= 10 && game.view === 'sector') {
    const driftText = formatDrift(ship);
    ctx.font = 'bold 13.5px Verdana, sans-serif';
    const driftW = ctx.measureText(driftText).width + 22;
    const driftX = Math.max(8, Math.min(1272 - driftW, ship.x - camX - driftW / 2));
    const driftY = Math.min(736, ship.y - camY + 52);
    ctx.fillStyle = 'rgba(6,14,30,0.92)';
    ctx.strokeStyle = '#57d7ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(driftX, driftY, driftW, 28, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#bfefff';
    ctx.textAlign = 'center';
    ctx.fillText(driftText, driftX + driftW / 2, driftY + 19);
    ctx.textAlign = 'left';
  }
}

// The scan chip's hazard word comes from survey.js, where the
// site rolls live, so chip, NEXT strip and ground all agree.

// The planet chip beside a scan in progress: what the scan is
// finding, in one glance — type, open sites, resource index and
// hazard — so the next landing already reads as a decision.
function drawScanChip(ctx, game, planet, screenX, screenY, progress, viewWidth) {
  const pct = Math.round(progress * 100);
  const unexplored = planet.sites.filter((s) => !s.explored).length;
  const chipW = 330;
  const chipH = 98;
  const onLeft = screenX > viewWidth / 2;
  const chipX = onLeft
    ? Math.max(12, screenX - displayRadius(planet) - chipW - 36)
    : Math.min(viewWidth - chipW - 12, screenX + displayRadius(planet) + 36);
  const chipY = Math.max(70, screenY + 8);
  ctx.fillStyle = 'rgba(6,14,30,0.94)';
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(chipX, chipY, chipW, chipH, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#57d7ff';
  ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.fillText(`SCANNING ${pct}% — ${planet.name.toUpperCase()}`, chipX + 16, chipY + 28);
  ctx.fillStyle = '#16263f';
  ctx.beginPath();
  ctx.roundRect(chipX + 16, chipY + 38, chipW - 32, 9, 4);
  ctx.fill();
  ctx.fillStyle = '#57d7ff';
  ctx.beginPath();
  ctx.roundRect(chipX + 16, chipY + 38, (chipW - 32) * progress, 9, 4);
  ctx.fill();
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillStyle = '#eaf7ff';
  ctx.fillText(`${PLANET_TYPE_LABELS[planet.type]} · ${unexplored} sites unexplored`, chipX + 16, chipY + 68);
  ctx.fillStyle = '#ffd75e';
  ctx.fillText(`Resource index ${planet.resourceIndex}/100 · Hazard ${planetHazardLevel(planet)}`, chipX + 16, chipY + 89);
}

function drawScanPulse(ctx, game, camX, camY, viewWidth, viewHeight) {
  const range = scanRadius(game);
  const shipX = game.ship.x - camX;
  const shipY = game.ship.y - camY;
  ctx.strokeStyle = game.storm.scramble > 0
    ? 'rgba(255,120,120,0.3)' : 'rgba(87,215,255,0.09)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 7]);
  ctx.beginPath();
  ctx.arc(shipX, shipY, range, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (!game.scan) return;
  const system = game.galaxy.systems[game.systemId];
  const planet = system.planets.find((p) => p.id === game.scan.planetId);
  if (!planet) return;
  const progress = Math.max(0, Math.min(1, game.scan.t / game.scan.duration));
  const px = planet.x - camX;
  const py = planet.y - camY;
  const radius = 24 + progress * (displayRadius(planet) + 95);
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(87,215,255,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, radius * 0.68, 0, Math.PI * 2);
  ctx.stroke();
  // Progress pill riding the top of the expanding ring.
  const pctText = `SCANNING ${Math.round(progress * 100)}%`;
  ctx.font = 'bold 15px Verdana, sans-serif';
  const pillW = ctx.measureText(pctText).width + 24;
  const pillY = Math.max(66, py - radius - 34);
  ctx.fillStyle = 'rgba(6,14,30,0.92)';
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(px - pillW / 2, pillY, pillW, 26, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#bfefff';
  ctx.textAlign = 'center';
  ctx.fillText(pctText, px, pillY + 18);
  ctx.textAlign = 'left';
  drawScanChip(ctx, game, planet, px, py, progress, viewWidth);
}

function drawParticles(ctx, game, camX, camY) {
  game.particles.forEach((particle) => {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x - camX, particle.y - camY, particle.size, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function drawStormStreaks(ctx, game, viewWidth, viewHeight) {
  const hazardHit = game.hazard && game.hazard.phase === 'hit';
  if (!game.storm.active && !hazardHit) return;
  ctx.strokeStyle = 'rgba(255,170,90,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = ((i * 67 + game.time * 320) % viewHeight);
    const x = ((i * 173 + game.time * 520) % viewWidth);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 42, y + 10);
    ctx.stroke();
  }
}

// The NEXT decision strip: the plotted course priced as a
// decision — target, flight cost, hazard, and the jump that
// follows it — so the cover shows the next move, not just the
// current scan. Every number comes from the game state.
function drawNextStrip(ctx, game, viewWidth, viewHeight) {
  if (!game.courseTargetId) return;
  const system = game.galaxy.systems[game.systemId];
  const planet = system.planets.find((p) => p.id === game.courseTargetId);
  if (!planet) return;
  const estimate = courseEstimate(game, planet);
  const hasColony = planet.sites.some((site) => site.type === 'colony');
  const unexplored = planet.sites.filter((site) => !site.explored).length;
  const plan = nextJumpPlan(game);
  const x = 14;
  const y = viewHeight - 100;
  const w = 480;
  const h = 58;
  ctx.fillStyle = 'rgba(20,16,4,0.95)';
  ctx.strokeStyle = '#ffd75e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffeeb0';
  ctx.font = 'bold 15.5px Verdana, sans-serif';
  ctx.fillText(
    `NEXT: ${planet.name} ${hasColony ? 'colony dock' : 'landing'} — ${estimate.fuel} fuel · ${estimate.sols.toFixed(1)} sol`,
    x + 14, y + 24);
  ctx.font = '13.5px Verdana, sans-serif';
  ctx.fillStyle = '#eaf7ff';
  const contractRef = contractLegLabel(game);
  const onward = plan
    ? `hazard ${planetHazardLevel(planet)} → ${plan.targetName} ${plan.fuel} fuel · ${contractRef}`
    : `hazard ${planetHazardLevel(planet)} · ${unexplored} sites open · ${contractRef}`;
  ctx.fillText(onward, x + 14, y + 47);
}

// The hazard warning: a countdown banner across the top of the
// flight view and the shelter ring around the planet that
// breaks the blow. Both read off the live event state, so the
// seconds and the hull price move as the player does.
function drawHazardBanner(ctx, game, camX, camY, viewWidth) {
  if (!game.hazard || game.hazard.phase === 'idle') return;
  const planet = hazardPlanet(game);
  if (!planet) return;
  const px = planet.x - camX;
  const py = planet.y - camY;
  const shelterRadius = planet.radius + SHELTER_CLEARANCE;
  const sheltered = isSheltered(game);
  ctx.strokeStyle = sheltered ? '#7dff9a' : '#ffb03c';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.arc(px, py, shelterRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = 'bold 13px Verdana, sans-serif';
  const ringLabel = sheltered ? 'SHELTERED' : `SHELTER — ${planet.name.toUpperCase()}`;
  const ringW = ctx.measureText(ringLabel).width + 22;
  // The label rides the ring's left point, clear of the scan
  // chip above the disc and the planet's own label below it;
  // near the frame edge it flips to the right point instead.
  let ringX = px - shelterRadius - ringW - 10;
  if (ringX < 8) ringX = Math.min(viewWidth - ringW - 8, px + shelterRadius + 10);
  const ringY = Math.max(64, Math.min(736, py - 13));
  ctx.fillStyle = 'rgba(20,12,4,0.94)';
  ctx.strokeStyle = sheltered ? '#7dff9a' : '#ffb03c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(ringX, ringY, ringW, 26, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = sheltered ? '#a8e6b0' : '#ffe0b0';
  ctx.textAlign = 'center';
  ctx.fillText(ringLabel, ringX + ringW / 2, ringY + 18);

  const text = game.hazard.phase === 'hit'
    ? `${game.hazard.name} — ${sheltered ? 'SHELTERED, NO DAMAGE' : 'CAUGHT IN THE OPEN'}`
    : hazardBannerText(game);
  ctx.font = 'bold 15.5px Verdana, sans-serif';
  const bannerW = ctx.measureText(text).width + 40;
  const bannerX = Math.max(368, Math.min(viewWidth - bannerW - 260, (viewWidth - bannerW) / 2));
  ctx.fillStyle = 'rgba(26,10,4,0.95)';
  ctx.strokeStyle = '#ff9a3c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bannerX, 108, bannerW, 38, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd9b0';
  ctx.fillText(text, bannerX + bannerW / 2, 133);
  ctx.textAlign = 'left';
}

// The discovery-consequence banner: what the newest star chart
// changed, in route numbers — the system it opened and the
// fuel the new route saves. Shown while the chart is fresh.
function drawChartBanner(ctx, game, viewWidth, viewHeight) {
  if (!game.chartBanner) return;
  const system = game.galaxy.systems[game.chartBanner.systemId];
  if (!system) return;
  const consequence = chartConsequence(game, system.id);
  const x = 14;
  const w = 512;
  const h = 54;
  const y = game.courseTargetId ? viewHeight - 162 : viewHeight - 100;
  ctx.fillStyle = 'rgba(6,24,12,0.95)';
  ctx.strokeStyle = '#7dff9a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#a8e6b0';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillText(
    `CHART RECOVERED → ${system.name.toUpperCase()} CHARTED (${chartedCount(game)}/12)`,
    x + 14, y + 23);
  ctx.font = '13.5px Verdana, sans-serif';
  ctx.fillStyle = '#eaf7ff';
  const detail = consequence.detail.charAt(0).toUpperCase() + consequence.detail.slice(1);
  ctx.fillText(detail, x + 14, y + 44);
}

export function drawSector(ctx, game, viewWidth, viewHeight) {
  ctx.fillStyle = '#050a18';
  ctx.fillRect(0, 0, viewWidth, viewHeight);
  const shakeX = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
  const shakeY = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
  const camX = game.camera.x + shakeX;
  const camY = game.camera.y + shakeY;

  drawStarLayers(ctx, game, viewWidth, viewHeight);
  drawSystemStar(ctx, game, camX, camY);
  drawBelts(ctx, game, camX, camY);
  drawCourseLine(ctx, game, camX, camY);
  drawPlanetDiscs(ctx, game, camX, camY, viewWidth, viewHeight);
  drawScanPulse(ctx, game, camX, camY, viewWidth, viewHeight);
  // While a panel is open the labels would only ghost around its
  // edges, so the flight labels step aside with the minimap.
  if (!['survey', 'site', 'dock', 'starmap', 'surface'].includes(game.view)) {
    drawPlanetLabels(ctx, game, camX, camY, viewWidth, viewHeight);
    drawCourseLabel(ctx, game, camX, camY, viewWidth, viewHeight);
  }
  drawShipAndTrail(ctx, game, camX, camY);
  drawParticles(ctx, game, camX, camY);
  drawStormStreaks(ctx, game, viewWidth, viewHeight);

  const system = game.galaxy.systems[game.systemId];
  ctx.fillStyle = 'rgba(6,12,26,0.72)';
  ctx.beginPath();
  ctx.roundRect(14, 64, 330, 40, 8);
  ctx.fill();
  ctx.fillStyle = '#bfefff';
  ctx.font = 'bold 18px Verdana, sans-serif';
  ctx.fillText(`SYSTEM ${system.id + 1} OF 12 — ${system.name.toUpperCase()}`, 26, 90);
  if (game.inBelt) {
    ctx.fillStyle = '#ffb03c';
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.fillText('IN ASTEROID BELT — HULL TAKING DAMAGE', 26, 124);
  }
  // The decision furniture only flies with the flight view; a
  // panel over the sector owns the frame while it is open.
  if (game.view === 'sector') {
    drawHazardBanner(ctx, game, camX, camY, viewWidth);
    drawChartBanner(ctx, game, viewWidth, viewHeight);
    drawNextStrip(ctx, game, viewWidth, viewHeight);
  }
}

export function siteLabel(site) {
  return SITE_TYPE_LABELS[site.type];
}
