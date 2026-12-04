// render-sector.js — the flight view: three parallax star layers,
// the system star, big shaded planets with labels and site markers,
// asteroid belts, the SV Lantern with its engine plume and drift
// trail, scan pulses, particles and solar-storm streaks.

import { SECTOR_WIDTH, SECTOR_HEIGHT, SITE_TYPE_LABELS } from './galaxy.js';
import { drawPlanet } from './render-planets.js';
import { createRng, clampNumber } from './rng.js';
import { scanRadius } from './state.js';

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
  const x = SECTOR_WIDTH / 2 - camX;
  const y = SECTOR_HEIGHT / 2 - camY;
  const glow = ctx.createRadialGradient(x, y, 10, x, y, 190);
  glow.addColorStop(0, 'rgba(255,236,170,0.95)');
  glow.addColorStop(0.25, 'rgba(255,190,90,0.45)');
  glow.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 190, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffeeb0';
  ctx.beginPath();
  ctx.arc(x, y, 34, 0, Math.PI * 2);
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
    for (let i = 0; i < 46; i++) {
      const angle = rng.range(0, Math.PI * 2);
      const ring = rng.range(0.55, 1.05);
      const rx = belt.x + Math.cos(angle) * belt.radiusX * ring - camX;
      const ry = belt.y + Math.sin(angle) * belt.radiusY * ring - camY;
      const size = rng.range(3, 9);
      ctx.fillStyle = i % 3 ? '#9a8a74' : '#c4b49a';
      ctx.beginPath();
      ctx.arc(rx, ry, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#d8c8a8';
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ASTEROID BELT', belt.x - camX, belt.y - belt.radiusY - 12 - camY);
    ctx.textAlign = 'left';
  });
}

function drawSiteMarkers(ctx, game, planet, screenX, screenY) {
  if (!planet.scanned) return;
  planet.sites.forEach((site, index) => {
    const angle = -Math.PI / 2 + index * (Math.PI * 2 / planet.sites.length);
    const mx = screenX + Math.cos(angle) * (planet.radius + 16);
    const my = screenY + Math.sin(angle) * (planet.radius + 16);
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

function drawPlanets(ctx, game, camX, camY, viewWidth, viewHeight) {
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
    if (x < -260 || y < -260 || x > viewWidth + 260 || y > viewHeight + 260) return;
    drawPlanet(ctx, planet, x, y, planet.radius, game.time);
    drawSiteMarkers(ctx, game, planet, x, y);

    const hasColony = planet.sites.some((site) => site.type === 'colony');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0a1428';
    ctx.font = 'bold 17px Verdana, sans-serif';
    const label = planet.scanned ? planet.name : `${planet.name} (?)`;
    ctx.fillText(label, x + 2, y + planet.radius + 30);
    ctx.fillStyle = '#eaf7ff';
    ctx.fillText(label, x, y + planet.radius + 28);
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillStyle = hasColony ? '#7dff9a' : '#9fc6e8';
    const sub = planet.scanned
      ? `${planet.sites.filter((s) => !s.explored).length} sites unexplored${hasColony ? ' · COLONY' : ''}`
      : 'unscanned — press E in range';
    ctx.fillText(sub, x, y + planet.radius + 48);
    ctx.textAlign = 'left';

    if (game.courseTargetId === planet.id) {
      ctx.strokeStyle = '#ffd75e';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(x, y, planet.radius + 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  });
}

function drawCourseLine(ctx, game, camX, camY) {
  if (!game.courseTargetId) return;
  const system = game.galaxy.systems[game.systemId];
  const planet = system.planets.find((p) => p.id === game.courseTargetId);
  if (!planet) return;
  ctx.strokeStyle = 'rgba(255,215,94,0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(game.ship.x - camX, game.ship.y - camY);
  ctx.lineTo(planet.x - camX, planet.y - camY);
  ctx.stroke();
  ctx.setLineDash([]);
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
  ctx.strokeStyle = 'rgba(87,215,255,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ship.trail.forEach((point, index) => {
    const x = point.x - camX;
    const y = point.y - camY;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  drawShip(ctx, game, ship.x - camX, ship.y - camY, 1.25);

  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SV LANTERN', ship.x - camX, ship.y - camY - 30);
  ctx.textAlign = 'left';
}

function drawScanPulse(ctx, game, camX, camY) {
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
  const progress = game.scan.t / game.scan.duration;
  const radius = 20 + progress * (planet.radius + 90);
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(planet.x - camX, planet.y - camY, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(87,215,255,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(planet.x - camX, planet.y - camY, radius * 0.7, 0, Math.PI * 2);
  ctx.stroke();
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
  if (!game.storm.active) return;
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
  drawPlanets(ctx, game, camX, camY, viewWidth, viewHeight);
  drawScanPulse(ctx, game, camX, camY);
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
}

export function siteLabel(site) {
  return SITE_TYPE_LABELS[site.type];
}
