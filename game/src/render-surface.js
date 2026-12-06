// render-surface.js — the landing view: the SV Lantern's rover
// down on the planet's own ground. Terrain, sky and features
// follow the planet's type; every site stands on the terrain as
// a structure with its yield and hazard priced beside it, and
// the rover's scan ping answers across the ground. The landing
// choice reads here as a decision before the player commits.

import { findPlanet, SITE_TYPE_LABELS, PLANET_TYPE_LABELS } from './galaxy.js';
import { siteDecision } from './survey.js';
import { drawPlanet, planetPalette } from './render-planets.js';
import { createRng } from './rng.js';
import { drawPowerPanel, powerPips, shieldMitigation } from './power.js';
import { crewMember, crewState, surveyorYieldBonus } from './crew.js';

// Sky and ground tones per planet type, matched to the planet
// palettes so the surface and the disc in orbit read as one place.
const SURFACE_TONES = {
  verdant: { skyTop: '#0a2e3a', skyLow: '#2e7d6b', far: '#1d5c3e', near: '#17452c', stars: 0.35 },
  desert: { skyTop: '#2a1a2e', skyLow: '#c98a3d', far: '#a86f30', near: '#7a4a1e', stars: 0.3 },
  ice: { skyTop: '#0a1e3a', skyLow: '#5d8fb0', far: '#7fb2d4', near: '#4a7ba3', stars: 0.55 },
  volcanic: { skyTop: '#160a0a', skyLow: '#5e2418', far: '#3a201c', near: '#241512', stars: 0.2 },
  ocean: { skyTop: '#0a2a4a', skyLow: '#3f8fc9', far: '#c9b078', near: '#a8895a', stars: 0.3 },
  gas: { skyTop: '#241a10', skyLow: '#8a6f3f', far: '#c9a86a', near: '#a8895a', stars: 0.25 },
  barren: { skyTop: '#05070f', skyLow: '#2c2c34', far: '#5c574c', near: '#403c34', stars: 1 },
};

// The ground line the rover and structures stand on: two seeded
// swells, so each planet's terrain rolls differently but holds
// still between frames.
function groundHeight(planet, x) {
  const phase = (planet.seed % 628) / 100;
  return 548 + Math.sin(x * 0.004 + phase) * 26 + Math.sin(x * 0.011 + phase * 2) * 12;
}

function siteGroundX(index, count) {
  if (count <= 1) return 640;
  return 200 + index * (880 / (count - 1));
}

function drawSky(ctx, game, planet, width) {
  const tones = SURFACE_TONES[planet.type];
  const sky = ctx.createLinearGradient(0, 58, 0, 560);
  sky.addColorStop(0, tones.skyTop);
  sky.addColorStop(1, tones.skyLow);
  ctx.fillStyle = sky;
  // Fill to the frame's foot: where the ground line dips, the
  // sky tone shows through as haze instead of a black sliver.
  ctx.fillRect(0, 58, width, 742);
  const rng = createRng(planet.seed + 913);
  ctx.fillStyle = '#e6efff';
  for (let i = 0; i < 90; i++) {
    ctx.globalAlpha = tones.stars * rng.range(0.25, 0.9);
    ctx.beginPath();
    ctx.arc(rng.range(10, width - 10), rng.range(66, 380), rng.range(0.7, 1.9), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // The planet's own disc hangs in its sky as a reminder of the
  // orbit the rover came down from, moons and rings included.
  drawPlanet(ctx, planet, 1092, 196, 58, game.time, { moons: true });
  ctx.font = 'bold 12px Verdana, sans-serif';
  const orbitLabel = `${planet.name.toUpperCase()} · LANTERN IN ORBIT`;
  const orbitW = ctx.measureText(orbitLabel).width + 22;
  ctx.fillStyle = 'rgba(5,10,24,0.82)';
  ctx.beginPath();
  ctx.roundRect(1092 - orbitW / 2, 268, orbitW, 24, 6);
  ctx.fill();
  ctx.fillStyle = '#bfefff';
  ctx.textAlign = 'center';
  ctx.fillText(orbitLabel, 1092, 284);
  ctx.textAlign = 'left';
}

function drawTerrain(ctx, game, planet, width, height) {
  const tones = SURFACE_TONES[planet.type];
  const palette = planetPalette(planet.type);
  // Far hills on the horizon.
  ctx.fillStyle = tones.far;
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.moveTo(0, 500);
  for (let x = 0; x <= width; x += 40) {
    ctx.lineTo(x, 486 + Math.sin(x * 0.006 + planet.seed) * 22);
  }
  ctx.lineTo(width, 570);
  ctx.lineTo(0, 570);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  // Near ground the rover drives on.
  ctx.fillStyle = tones.near;
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let x = 0; x <= width; x += 20) ctx.lineTo(x, groundHeight(planet, x));
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = palette.light;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= width; x += 20) {
    if (x === 0) ctx.moveTo(x, groundHeight(planet, x));
    else ctx.lineTo(x, groundHeight(planet, x));
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  drawTerrainFeatures(ctx, game, planet, width);
  // Foreground: a darker apron of ground with the rover's wheel
  // tracks arriving from the landing point and low growth or
  // rubble scattered through it, so the bottom of the frame is
  // terrain the rover crossed, not empty fill.
  ctx.fillStyle = 'rgba(2,6,10,0.22)';
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let x = 0; x <= width; x += 20) ctx.lineTo(x, groundHeight(planet, x) + 74);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,240,255,0.28)';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  [-7, 7].forEach((offset) => {
    ctx.beginPath();
    for (let x = 30; x <= 350; x += 20) {
      const y = groundHeight(planet, x) + 12 + offset;
      if (x === 30) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  });
  ctx.setLineDash([]);
  const foreRng = createRng(planet.seed + 77);
  ctx.strokeStyle = palette.light;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  for (let i = 0; i < 22; i++) {
    const x = foreRng.range(24, width - 24);
    const y = foreRng.range(626, 676);
    ctx.beginPath();
    if (planet.type === 'gas') {
      // Cloud wisps drift through the deck instead of growth.
      ctx.moveTo(x - 16, y);
      ctx.quadraticCurveTo(x, y - 6, x + 16, y);
    } else {
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y - 9);
      ctx.moveTo(x, y);
      ctx.lineTo(x + 1, y - 12);
      ctx.moveTo(x, y);
      ctx.lineTo(x + 5, y - 8);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (planet.type === 'ocean') {
    // Surf washing the shore the rover landed on.
    ctx.fillStyle = 'rgba(29,95,168,0.55)';
    ctx.fillRect(0, 716, width, 54);
    ctx.strokeStyle = 'rgba(207,238,255,0.8)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const waveX = 60 + i * 145 + Math.sin(game.time * 1.4 + i) * 8;
      ctx.beginPath();
      ctx.arc(waveX, 724, 26, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }
  }
  if (planet.type === 'gas') {
    // A cloud deck needs decking: platforms under every stance.
    ctx.fillStyle = 'rgba(255,243,208,0.16)';
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.ellipse(80 + i * 110, 640 + (i % 3) * 34, 86, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTerrainFeatures(ctx, game, planet, width) {
  const palette = planetPalette(planet.type);
  const rng = createRng(planet.seed + 31);
  const siteXs = planet.sites.map((site, index) => siteGroundX(index, planet.sites.length));
  for (let i = 0; i < 16; i++) {
    const x = rng.range(36, width - 36);
    if (siteXs.some((siteX) => Math.abs(siteX - x) < 96)) continue;
    if (Math.abs(x - 350) < 96) continue;
    const gy = groundHeight(planet, x);
    const size = rng.range(0.8, 1.3);
    if (planet.type === 'verdant') {
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(x - 3 * size, gy - 30 * size, 6 * size, 30 * size);
      ctx.fillStyle = palette.light;
      ctx.beginPath();
      ctx.arc(x, gy - 44 * size, 19 * size, 0, Math.PI * 2);
      ctx.arc(x - 13 * size, gy - 34 * size, 13 * size, 0, Math.PI * 2);
      ctx.arc(x + 13 * size, gy - 34 * size, 13 * size, 0, Math.PI * 2);
      ctx.fill();
    } else if (planet.type === 'desert') {
      ctx.strokeStyle = '#2e7d4f';
      ctx.lineWidth = 6 * size;
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x, gy - 36 * size);
      ctx.moveTo(x, gy - 22 * size);
      ctx.lineTo(x - 11 * size, gy - 22 * size);
      ctx.lineTo(x - 11 * size, gy - 30 * size);
      ctx.moveTo(x, gy - 16 * size);
      ctx.lineTo(x + 11 * size, gy - 16 * size);
      ctx.lineTo(x + 11 * size, gy - 25 * size);
      ctx.stroke();
    } else if (planet.type === 'ice') {
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.moveTo(x - 14 * size, gy);
      ctx.lineTo(x, gy - 42 * size);
      ctx.lineTo(x + 14 * size, gy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = palette.dark;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (planet.type === 'volcanic') {
      ctx.strokeStyle = '#ff7a3c';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#ff7a3c';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(x - 26 * size, gy + 8);
      ctx.lineTo(x - 6 * size, gy + 14);
      ctx.lineTo(x + 12 * size, gy + 6);
      ctx.lineTo(x + 28 * size, gy + 13);
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (planet.type === 'ocean') {
      ctx.strokeStyle = '#2e7d4f';
      ctx.lineWidth = 3;
      for (let blade = -1; blade <= 1; blade++) {
        ctx.beginPath();
        ctx.moveTo(x + blade * 6, gy + 4);
        ctx.quadraticCurveTo(x + blade * 9, gy - 16 * size, x + blade * 13, gy - 26 * size);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = palette.dark;
      ctx.beginPath();
      ctx.ellipse(x, gy + 6, 24 * size, 7 * size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.light;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, gy + 6, 24 * size, 7 * size, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }
  }
}

function drawSiteStructure(ctx, game, site, x, gy, selected) {
  ctx.save();
  if (site.explored) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(2,4,12,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, gy + 6, 58, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  if (site.type === 'ruins') {
    ctx.fillStyle = '#c4beb0';
    ctx.strokeStyle = '#4c483e';
    ctx.lineWidth = 2;
    [[-34, 48], [0, 66], [34, 40]].forEach(([dx, h]) => {
      ctx.beginPath();
      ctx.roundRect(x + dx - 9, gy - h, 18, h, 3);
      ctx.fill();
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.roundRect(x - 46, gy - 78, 92, 12, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.arc(x, gy - 52, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.type === 'derelict') {
    ctx.save();
    ctx.translate(x, gy - 20);
    ctx.rotate(-0.12);
    ctx.fillStyle = '#8a9ab0';
    ctx.strokeStyle = '#22344d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-52, -16, 104, 32, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#22344d';
    [-30, -8, 14, 34].forEach((dx) => {
      ctx.beginPath();
      ctx.arc(dx, -2, 6, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.strokeStyle = '#8a9ab0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(18, -16);
    ctx.lineTo(30, -44);
    ctx.stroke();
    ctx.restore();
  } else if (site.type === 'colony') {
    ctx.fillStyle = '#e8f2fb';
    ctx.strokeStyle = '#2c5f8a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, gy, 44, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.arc(x, gy - 30, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#123a5e';
    ctx.beginPath();
    ctx.roundRect(x - 9, gy - 22, 18, 22, 4);
    ctx.fill();
    ctx.strokeStyle = '#7dff9a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, gy + 4, 58, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (site.type === 'anomaly') {
    ctx.fillStyle = '#7ee8fa';
    ctx.strokeStyle = '#d9fbff';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = '#57d7ff';
    ctx.shadowBlur = 14;
    [[-22, 34], [0, 58], [22, 28]].forEach(([dx, h]) => {
      ctx.beginPath();
      ctx.moveTo(x + dx - 11, gy);
      ctx.lineTo(x + dx, gy - h);
      ctx.lineTo(x + dx + 11, gy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(126,232,250,0.7)';
    ctx.beginPath();
    ctx.ellipse(x, gy - 18, 44, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#c98a3d';
    ctx.strokeStyle = '#5e3a12';
    ctx.lineWidth = 2;
    [[-26, 24, 30], [8, 24, 30], [-10, 46, 30]].forEach(([dx, w, h]) => {
      ctx.beginPath();
      ctx.roundRect(x + dx - w / 2, gy - h, w, h, 3);
      ctx.fill();
      ctx.stroke();
    });
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 30, gy);
    ctx.lineTo(x + 30, gy - 48);
    ctx.stroke();
    ctx.fillStyle = Math.sin(game.time * 4) > 0 ? '#ffd75e' : '#8a6f1f';
    ctx.beginPath();
    ctx.arc(x + 30, gy - 52, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  if (selected && !site.explored) {
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 3;
    ctx.setLineDash([9, 6]);
    ctx.beginPath();
    ctx.arc(x, gy - 30, 66, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function hazardColour(decision) {
  if (decision.hazardLevel === 'high') return '#ff9a9a';
  if (decision.hazardLevel === 'unknown') return '#b8c4d4';
  return '#7dff9a';
}

function drawSiteLabels(ctx, game, planet, width) {
  planet.sites.forEach((site, index) => {
    const x = siteGroundX(index, planet.sites.length);
    const gy = groundHeight(planet, x);
    const selected = site.id === game.selectedSiteId;
    const decision = siteDecision(game, site);
    const pillW = 284;
    const pillH = 64;
    const pillX = Math.max(8, Math.min(width - pillW - 8, x - pillW / 2));
    const pillY = gy - 168;
    ctx.fillStyle = selected ? 'rgba(10,32,18,0.95)' : 'rgba(5,10,24,0.92)';
    ctx.strokeStyle = selected ? '#7dff9a' : '#57d7ff';
    ctx.lineWidth = selected ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 9);
    ctx.fill();
    ctx.stroke();
    game.buttons.push({
      x: pillX, y: pillY, w: pillW, h: gy - pillY + 14,
      action: 'selectSite', data: site.id, enabled: true,
    });
    ctx.fillStyle = '#eaf7ff';
    ctx.font = 'bold 15px Verdana, sans-serif';
    const signal = site.artifactId && game.upgrades.drone >= 2 && !site.explored
      ? ' · strong signal!' : '';
    ctx.fillText(`${index + 1}. ${site.name}${signal}`, pillX + 12, pillY + 22);
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillStyle = site.explored ? '#8fb8d8' : '#ffd75e';
    const yieldPart = site.explored ? 'explored — nothing left' : decision.yieldText;
    ctx.fillText(yieldPart, pillX + 12, pillY + 42);
    if (!site.explored) {
      const yieldWidth = ctx.measureText(`${yieldPart} · `).width;
      ctx.fillStyle = hazardColour(decision);
      ctx.fillText(decision.hazardText, pillX + 12 + yieldWidth, pillY + 42);
    }
    ctx.font = '11.5px Verdana, sans-serif';
    ctx.fillStyle = '#8fb8d8';
    ctx.fillText(SITE_TYPE_LABELS[site.type], pillX + 12, pillY + 57);
  });
}

function drawRover(ctx, game, planet) {
  const roverX = 350;
  const gy = groundHeight(planet, roverX);
  // The scan ping answering across the ground: rings widening
  // from the rover's mast, the surface echo of the orbit scan.
  const phase = (game.time * 0.55) % 1;
  [0, 0.33, 0.66].forEach((offset) => {
    const ringPhase = (phase + offset) % 1;
    ctx.strokeStyle = `rgba(87,215,255,${0.75 - ringPhase * 0.55})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(roverX, gy - 34, 44 + ringPhase * 190, 16 + ringPhase * 62, 0, 0, Math.PI * 2);
    ctx.stroke();
  });
  // Rover labels sit on the foreground below the hull, clear
  // of the site pills that own the sky above the structures.
  ctx.fillStyle = 'rgba(5,10,24,0.85)';
  ctx.beginPath();
  ctx.roundRect(roverX + 96, gy + 26, 104, 24, 6);
  ctx.fill();
  ctx.fillStyle = '#bfefff';
  ctx.font = 'bold 12.5px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCAN PING', roverX + 148, gy + 42);
  ctx.textAlign = 'left';
  // Headlight beam toward the selected site.
  const selectedIndex = planet.sites.findIndex((site) => site.id === game.selectedSiteId);
  if (selectedIndex >= 0) {
    const targetX = siteGroundX(selectedIndex, planet.sites.length);
    const targetY = groundHeight(planet, targetX) - 24;
    ctx.fillStyle = 'rgba(255,238,176,0.13)';
    ctx.beginPath();
    ctx.moveTo(roverX + 44, gy - 40);
    ctx.lineTo(targetX, targetY - 26);
    ctx.lineTo(targetX, targetY + 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(2,4,12,0.4)';
  ctx.beginPath();
  ctx.ellipse(roverX, gy + 8, 66, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels first, then the hull they carry.
  ctx.fillStyle = '#22344d';
  ctx.strokeStyle = '#9fc6e8';
  ctx.lineWidth = 2;
  [-42, -14, 16, 44].forEach((dx) => {
    ctx.beginPath();
    ctx.arc(roverX + dx, gy - 8, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9fc6e8';
    ctx.beginPath();
    ctx.arc(roverX + dx, gy - 8, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22344d';
  });
  ctx.fillStyle = '#dfe9f5';
  ctx.strokeStyle = '#22344d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(roverX - 56, gy - 44, 112, 30, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffb03c';
  ctx.beginPath();
  ctx.arc(roverX + 22, gy - 30, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#22344d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(roverX - 30, gy - 44);
  ctx.lineTo(roverX - 30, gy - 72);
  ctx.stroke();
  ctx.fillStyle = '#57d7ff';
  ctx.beginPath();
  ctx.roundRect(roverX - 40, gy - 80, 20, 10, 3);
  ctx.fill();
  ctx.strokeStyle = '#9fc6e8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(roverX - 2, gy - 58, 13, Math.PI * 0.9, Math.PI * 1.9);
  ctx.stroke();
  ctx.strokeStyle = '#22344d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(roverX + 52, gy - 26);
  ctx.lineTo(roverX + 74, gy - 10);
  ctx.stroke();
  ctx.fillStyle = 'rgba(5,10,24,0.88)';
  ctx.beginPath();
  ctx.roundRect(roverX - 84, gy + 25, 168, 26, 7);
  ctx.fill();
  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 13.5px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SV LANTERN ROVER', roverX, gy + 43);
  ctx.textAlign = 'left';
}

function drawReadingsPanel(ctx, game, planet) {
  const x = 14;
  const y = 70;
  const w = 352;
  const h = 228;
  ctx.fillStyle = 'rgba(6,12,26,0.92)';
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 11);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#bfefff';
  ctx.font = 'bold 20px Verdana, sans-serif';
  ctx.fillText(`SURFACE — ${planet.name.toUpperCase()}`, x + 16, y + 32);
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillStyle = '#eaf7ff';
  const unexplored = planet.sites.filter((site) => !site.explored).length;
  ctx.fillText(`${PLANET_TYPE_LABELS[planet.type]} · ${planet.temperatureK} K · ${planet.gravityG} g`, x + 16, y + 60);
  ctx.fillText(`Resource index ${planet.resourceIndex}/100 · ${planet.sites.length} sites · ${unexplored} open`, x + 16, y + 84);
  ctx.fillStyle = '#ffd75e';
  ctx.fillText(game.upgrades.drone >= 1
    ? 'Drone hazard warnings: ON'
    : 'Drone hazard warnings: OFF', x + 16, y + 108);
  ctx.fillStyle = '#9fc6e8';
  ctx.font = '14px Verdana, sans-serif';
  ctx.fillText(game.upgrades.drone >= 1
    ? 'Yields priced before you commit.'
    : 'Yields only — hazards unknown.', x + 16, y + 132);
  // Crew and reactor priced into the ground truth: the
  // surveyor's hands raise every yield below, the Shields
  // pips already soften every hazard figure beside them.
  const surveyor = crewMember(game, 'surveyor');
  ctx.fillStyle = '#ffd75e';
  ctx.font = '14px Verdana, sans-serif';
  ctx.fillText(surveyor
    ? `Surveyor ${surveyor.name.split(' ')[0]} (${crewState(surveyor)}): yields +${Math.round(surveyorYieldBonus(game) * 100)}%`
    : 'Surveyor: yields plain', x + 16, y + 158);
  ctx.fillStyle = '#bfefff';
  ctx.fillText(`Shields ${powerPips(game, 'shields')} pips: site hazards −${shieldMitigation(game)} hull`,
    x + 16, y + 182);
  ctx.fillStyle = '#9fc6e8';
  ctx.fillText('Click a site or press 1–4 · F surveys it.', x + 16, y + 206);
}

function drawDecisionStrip(ctx, game, planet) {
  const selected = planet.sites.find((site) => site.id === game.selectedSiteId)
    || planet.sites[0];
  if (!selected) return;
  const decision = siteDecision(game, selected);
  const x = 14;
  const y = 688;
  const w = 884;
  const h = 66;
  ctx.fillStyle = 'rgba(6,12,26,0.94)';
  ctx.strokeStyle = '#ffd75e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.font = 'bold 16.5px Verdana, sans-serif';
  ctx.fillStyle = '#eaf7ff';
  const choiceLine = selected.explored
    ? `LANDING CHOICE — ${selected.name}: explored, nothing left to take`
    : `LANDING CHOICE — ${selected.name}: ${decision.yieldText} · ${decision.hazardText} · 0.2 sol spent`;
  ctx.fillText(choiceLine, x + 16, y + 27);
  ctx.font = '14.5px Verdana, sans-serif';
  ctx.fillStyle = '#9fc6e8';
  let contrast = 'Every open site reads hazard low — take the richest yield.';
  const open = planet.sites.filter((site) => !site.explored && site.id !== selected.id);
  if (decision.hazardLevel === 'unknown'
    || open.some((site) => siteDecision(game, site).hazardLevel === 'unknown')) {
    contrast = 'Hazards unknown without a drone — yields only. A colony dock sells the warning.';
  } else if (decision.hazardLevel === 'high') {
    const safer = open.find((site) => siteDecision(game, site).hazardLevel !== 'high');
    if (safer) {
      const saferDecision = siteDecision(game, safer);
      contrast = `Safer: ${safer.name} — ${saferDecision.yieldText} · ${saferDecision.hazardText}. The bold yield costs hull.`;
    }
  } else {
    const bolder = open.find((site) => siteDecision(game, site).hazardLevel === 'high');
    if (bolder) {
      const bolderDecision = siteDecision(game, bolder);
      contrast = `Boldest: ${bolder.name} — ${bolderDecision.yieldText} · ${bolderDecision.hazardText}. Richer, and it bites.`;
    }
  }
  ctx.fillText(contrast, x + 16, y + 52);

  const surveyLabel = selected.type === 'colony' && !selected.explored
    ? 'SURVEY SITE (F) — dock inside' : 'SURVEY SITE (F)';
  ctx.fillStyle = '#14532d';
  ctx.strokeStyle = '#7dff9a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(912, y, 354, 30, 8);
  ctx.fill();
  ctx.stroke();
  game.buttons.push({
    x: 912, y, w: 354, h: 30, action: 'surveySite', data: null, enabled: true,
  });
  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(surveyLabel, 1089, y + 21);
  ctx.fillStyle = '#123a5e';
  ctx.strokeStyle = '#57d7ff';
  ctx.beginPath();
  ctx.roundRect(912, y + 36, 354, 30, 8);
  ctx.fill();
  ctx.stroke();
  game.buttons.push({
    x: 912, y: y + 36, w: 354, h: 30, action: 'backToSector', data: null, enabled: true,
  });
  ctx.fillStyle = '#eaf7ff';
  ctx.fillText('RETURN TO ORBIT', 1089, y + 57);
  ctx.textAlign = 'left';
}

// The surface landing view, drawn whole: sky, terrain, rover,
// priced sites and the decision they add up to.
export function drawSurfaceView(ctx, game, width, height) {
  const planet = findPlanet(game.galaxy, game.selectedPlanetId);
  if (!planet) return;
  drawSky(ctx, game, planet, width);
  drawTerrain(ctx, game, planet, width, height);
  planet.sites.forEach((site, index) => {
    const x = siteGroundX(index, planet.sites.length);
    drawSiteStructure(ctx, game, site, x, groundHeight(planet, x),
      site.id === game.selectedSiteId);
  });
  drawRover(ctx, game, planet);
  drawSiteLabels(ctx, game, planet, width);
  drawReadingsPanel(ctx, game, planet);
  // The reactor rides down with the rover: allocation is a
  // surface decision too, so its panel flies in this view.
  drawPowerPanel(ctx, game, 490, 70, 300);
  drawDecisionStrip(ctx, game, planet);
}
