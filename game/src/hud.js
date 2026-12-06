// hud.js — everything that frames the flight view: the resource bar
// (fuel, hull, credits, sol clock, artifacts, systems charted), the
// sector minimap, the timestamped discovery log panel, toasts, the
// artifact discovery card, and the title and end screens.

import { SECTOR_WIDTH, SECTOR_HEIGHT, artifactById } from './galaxy.js';
import {
  maxFuel, maxHull, chartedCount, isPanelView, surveyProgress, SOL_LIMIT,
  artifactConsequence, surveyRank,
} from './state.js';
import { formatSol, latestLogEntries, surveySummaryLine } from './log.js';
import { drawContractPanel } from './contract.js';
import { drawPowerPanel } from './power.js';
import { drawCrewPanel } from './crew.js';

function drawResourceBar(ctx, x, y, w, label, value, max, color) {
  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText(label, x, y - 4);
  ctx.fillStyle = '#16263f';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 16, 5);
  ctx.fill();
  const fraction = Math.max(0, Math.min(1, value / max));
  ctx.fillStyle = fraction < 0.25 ? '#ff6b6b' : color;
  ctx.beginPath();
  ctx.roundRect(x, y, w * fraction, 16, 5);
  ctx.fill();
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 16, 5);
  ctx.stroke();
  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.floor(value)} / ${max}`, x + w / 2, y + 13);
  ctx.textAlign = 'left';
}

export function drawHud(ctx, game, width, height) {
  // Top resource bar — opaque, so sector labels passing behind it
  // never bleed through the resource readouts.
  ctx.fillStyle = '#060c1a';
  ctx.fillRect(0, 0, width, 58);
  ctx.strokeStyle = '#2c5f8a';
  ctx.beginPath();
  ctx.moveTo(0, 58);
  ctx.lineTo(width, 58);
  ctx.stroke();

  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.fillText('STARLANE SURVEY', 14, 26);
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillStyle = '#8fb8d8';
  ctx.fillText('SV LANTERN', 14, 44);

  drawResourceBar(ctx, 216, 26, 158, 'FUEL', game.fuel, maxFuel(game), '#57d7ff');
  drawResourceBar(ctx, 394, 26, 158, 'HULL', game.hull, maxHull(game), '#7dff9a');

  const progress = surveyProgress(game);
  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillText(`CREDITS ${Math.floor(game.credits)}`, 576, 24);
  ctx.fillText(`ARTIFACTS ${progress.artifacts} / ${progress.artifactsTotal}`, 576, 46);
  ctx.fillText(`SOL ${game.sol.toFixed(1)} / ${SOL_LIMIT}`, 740, 24);
  ctx.fillText(`SYSTEMS CHARTED ${progress.charted} / ${progress.chartedTotal}`, 740, 46);
  // The rank ladder rides the resource bar: where the survey
  // stands and what the next rung costs, always in frame.
  const rank = surveyRank(game);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.fillText(`RANK ${rank.rank}`, 958, 24);
  ctx.fillStyle = '#8fb8d8';
  ctx.font = '11px Verdana, sans-serif';
  const rankNext = rank.next
    .replace(' artifacts', ' art.').replace(' systems charted', ' sys.')
    .replace('survey complete — top rank held', 'top rank held');
  ctx.fillText(rankNext, 958, 44);
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillText(game.paused ? 'PAUSED — P to resume' : 'WASD · E scan · F land · M map', 1062, 24);
  ctx.fillText('1/2/3 power · P pause · R restart', 1062, 46);

  // While a big panel is open the minimap and log step aside, so
  // nothing fights the panel for the same corner of the screen.
  if (!isPanelView(game)) {
    drawMinimap(ctx, game, width);
    drawLogPanel(ctx, game, width, height);
    // The systems furniture of the flight view: the tracked
    // contract on the left, reactor and crew stacked under the
    // sector map. The artifact card is modal, so they step
    // aside while it holds the frame.
    if (game.view === 'sector' && !game.artifactCard) {
      drawContractPanel(ctx, game, 14, 112, 348);
      drawPowerPanel(ctx, game, width - 246, 240, 232);
      drawCrewPanel(ctx, game, width - 246, 386, 232);
    }
  } else {
    ctx.fillStyle = 'rgba(6,12,26,0.85)';
    ctx.fillRect(0, height - 30, width, 30);
    ctx.fillStyle = '#9fc6e8';
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillText('Controls: WASD / arrows thrust · click planet = course · E scan · F land / dock · M starmap · 1/2/3 reactor power · P pause · R restart · N sound', 16, height - 10);
  }
  drawToast(ctx, game, width);
  if (game.artifactCard) drawArtifactCard(ctx, game, width, height);
}

function drawMinimap(ctx, game, width) {
  const mapW = 232;
  const mapH = 162;
  const x = width - mapW - 14;
  const y = 70;
  ctx.fillStyle = 'rgba(6,12,26,0.95)';
  ctx.strokeStyle = '#2c5f8a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, mapW, mapH, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#bfefff';
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.fillText('SECTOR MAP', x + 10, y + 17);

  const system = game.galaxy.systems[game.systemId];
  const scaleX = (mapW - 20) / SECTOR_WIDTH;
  const scaleY = (mapH - 34) / SECTOR_HEIGHT;
  system.planets.forEach((planet) => {
    const px = x + 10 + planet.x * scaleX;
    const py = y + 26 + planet.y * scaleY;
    ctx.fillStyle = planet.scanned ? '#57d7ff' : '#5a6f96';
    ctx.beginPath();
    ctx.arc(px, py, Math.max(3, planet.radius * scaleX * 1.4), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = '#ffeeb0';
  ctx.beginPath();
  ctx.arc(x + 10 + (SECTOR_WIDTH / 2) * scaleX, y + 26 + (SECTOR_HEIGHT / 2) * scaleY, 4, 0, Math.PI * 2);
  ctx.fill();
  // The plotted course on the sector map too: ship to target,
  // so the decision reads at every scale the game draws.
  if (game.courseTargetId) {
    const target = system.planets.find((planet) => planet.id === game.courseTargetId);
    if (target) {
      const targetX = x + 10 + target.x * scaleX;
      const targetY = y + 26 + target.y * scaleY;
      ctx.strokeStyle = 'rgba(255,215,94,0.85)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(x + 10 + game.ship.x * scaleX, y + 26 + game.ship.y * scaleY);
      ctx.lineTo(targetX, targetY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#ffd75e';
      ctx.beginPath();
      ctx.arc(targetX, targetY, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const shipX = x + 10 + game.ship.x * scaleX;
  const shipY = y + 26 + game.ship.y * scaleY;
  ctx.fillStyle = '#ffd75e';
  ctx.beginPath();
  ctx.arc(shipX, shipY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd75e';
  ctx.beginPath();
  ctx.arc(shipX, shipY, 9 + Math.sin(game.time * 4) * 2, 0, Math.PI * 2);
  ctx.stroke();
}

const LOG_KIND_COLORS = {
  info: '#9fc6e8', discovery: '#bfefff', artifact: '#ffd75e',
  chart: '#7dff9a', hazard: '#ff9a9a', dock: '#a8e6b0', jump: '#c9a8ff',
  contract: '#ffeeb0',
};

function drawLogPanel(ctx, game, width, height) {
  const panelW = 430;
  const panelH = 218;
  const x = width - panelW - 14;
  const y = height - panelH - 44;
  ctx.fillStyle = 'rgba(6,12,26,0.95)';
  ctx.strokeStyle = '#2c5f8a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, panelW, panelH, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillText('SURVEY LOG', x + 12, y + 22);

  // Entries wrap to a second line instead of truncating: a
  // discovery's consequence is the second half of its sentence,
  // and the log exists to carry it.
  const entries = latestLogEntries(game, 5);
  ctx.font = '12.5px Verdana, sans-serif';
  entries.forEach((entry, index) => {
    const ey = y + 44 + index * 35;
    ctx.fillStyle = '#8fb8d8';
    ctx.fillText(formatSol(entry.sol), x + 12, ey);
    ctx.fillStyle = LOG_KIND_COLORS[entry.kind] || '#eaf7ff';
    wrapLogText(ctx, entry.text, x + 78, ey, panelW - 92, 15);
  });

  ctx.fillStyle = 'rgba(6,12,26,0.85)';
  ctx.fillRect(0, height - 30, width, 30);
  ctx.fillStyle = '#9fc6e8';
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillText('Controls: WASD / arrows thrust · click planet = course · E scan · F land / dock · M starmap · 1/2/3 reactor power · P pause · R restart · N sound', 16, height - 10);
}

// Wrap one log entry onto at most two lines inside the panel.
function wrapLogText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let lineIndex = 0;
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line && lineIndex === 0) {
      ctx.fillText(line, x, y);
      line = word;
      lineIndex += 1;
    } else if (lineIndex === 1 && ctx.measureText(test).width > maxWidth && line) {
      line = `${line}…`;
    } else if (!line.endsWith('…')) {
      line = test;
    }
  });
  if (line) ctx.fillText(line, x, y + lineIndex * lineHeight);
}

function drawToast(ctx, game, width) {
  if (!game.toast) return;
  const alpha = Math.min(1, game.toast.t);
  ctx.globalAlpha = alpha;
  ctx.font = 'bold 22px Verdana, sans-serif';
  const textWidth = ctx.measureText(game.toast.text).width;
  const x = (width - textWidth) / 2 - 22;
  ctx.fillStyle = 'rgba(10,24,48,0.92)';
  ctx.strokeStyle = '#ffd75e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, 120, textWidth + 44, 48, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd75e';
  ctx.textAlign = 'center';
  ctx.fillText(game.toast.text, width / 2, 152);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}

export function drawArtifactCard(ctx, game, width, height) {
  const artifact = artifactById(game.artifactCard.artifactId);
  if (!artifact) return;
  const cardW = 520;
  const cardH = 344;
  const x = (width - cardW) / 2;
  const y = height / 2 - cardH / 2 - 30;
  const pulse = 0.75 + 0.25 * Math.sin(game.time * 3);
  ctx.fillStyle = 'rgba(20,16,4,0.95)';
  ctx.strokeStyle = '#ffd75e';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#ffd75e';
  ctx.shadowBlur = 24 * pulse;
  ctx.beginPath();
  ctx.roundRect(x, y, cardW, cardH, 14);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // A simple drawn relic: a glowing ringed orb floating in its
  // own light, with four sparkles at the ring's turning points.
  const cx = x + cardW / 2;
  const cy = y + 80;
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 66);
  glow.addColorStop(0, 'rgba(255,238,176,0.95)');
  glow.addColorStop(0.55, 'rgba(255,196,96,0.35)');
  glow.addColorStop(1, 'rgba(255,176,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 66, 0, Math.PI * 2);
  ctx.fill();
  const orb = ctx.createRadialGradient(cx - 8, cy - 8, 3, cx, cy, 26);
  orb.addColorStop(0, '#fff7dd');
  orb.addColorStop(0.6, '#ffd75e');
  orb.addColorStop(1, '#d99a2b');
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff3d0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 46, 14, -0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,215,94,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 54, 17, -0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff3d0';
  [[-52, -10], [52, 10], [-30, 22], [34, -24]].forEach(([dx, dy]) => {
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, 2.6, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillText(`ARTIFACT RECOVERED — ${game.artifactsFound.length} OF 8`, cx, y + 150);
  ctx.fillStyle = '#fff7dd';
  ctx.font = 'bold 25px Verdana, sans-serif';
  ctx.fillText(artifact.name, cx, y + 182);
  ctx.font = 'italic 15px Verdana, sans-serif';
  ctx.fillStyle = '#e8d9a8';
  ctx.fillText(artifact.lore, cx, y + 206);
  // The consequence strip: what this recovery changes. Artifacts
  // fit no upgrade in this survey — their power is the win gate
  // and the rank ladder — so the strip states the gate, the
  // rank this recovery holds, and the next move both demand.
  const consequence = artifactConsequence(game);
  const rank = surveyRank(game);
  ctx.fillStyle = 'rgba(6,24,12,0.9)';
  ctx.strokeStyle = '#7dff9a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x + 36, y + 218, cardW - 72, 66, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#a8e6b0';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText(consequence.headline, cx, y + 237);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.fillText(`${rank.line} (${game.artifactsFound.length}/8 · ${chartedCount(game)}/12)`, cx, y + 258);
  ctx.font = '12.5px Verdana, sans-serif';
  ctx.fillStyle = '#eaf7ff';
  ctx.fillText(consequence.detail, cx, y + 276);
  // Eight progress dots: filled for each artifact already aboard.
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i < game.artifactsFound.length ? '#ffd75e' : 'rgba(255,215,94,0.22)';
    ctx.beginPath();
    ctx.arc(cx - 63 + i * 18, y + 302, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillStyle = '#b8a86a';
  ctx.fillText('Click or press Enter to continue', cx, y + 326);
  ctx.textAlign = 'left';
  game.buttons.push({ x, y, w: cardW, h: cardH, action: 'dismissArtifact', data: null, enabled: true });
}

export function drawTitleScreen(ctx, game, width, height, drawShipFn) {
  ctx.fillStyle = 'rgba(4,8,20,0.82)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 58px Verdana, sans-serif';
  ctx.fillText('STARLANE SURVEY', width / 2, 190);
  ctx.fillStyle = '#bfefff';
  ctx.font = '20px Verdana, sans-serif';
  ctx.fillText('Pilot the survey ship SV Lantern across 12 star systems.', width / 2, 232);
  ctx.fillText('Recover 8 lost artifacts and chart every system before Sol 60.', width / 2, 262);

  const savedAngle = game.ship.angle;
  game.ship.angle = -0.5;
  game.ship.thrusting = true;
  drawShipFn(ctx, game, width / 2, 340, 2.4);
  game.ship.angle = savedAngle;
  game.ship.thrusting = false;

  ctx.fillStyle = '#eaf7ff';
  ctx.font = '17px Verdana, sans-serif';
  const lines = [
    'Fly with thrust and drift — velocity persists, fuel does not.',
    'Scan planets (E), land on sites (F), choose what to risk.',
    'Charts unlock outer systems. Colonies refuel, repair, upgrade.',
    'Watch the route: jump fuel, asteroid belts and storms all bite.',
  ];
  lines.forEach((line, index) => ctx.fillText(line, width / 2, 420 + index * 28));

  const bx = width / 2 - 140;
  ctx.fillStyle = '#14532d';
  ctx.strokeStyle = '#7dff9a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx, 548, 280, 58, 10);
  ctx.fill();
  ctx.stroke();
  game.buttons.push({ x: bx, y: 548, w: 280, h: 58, action: 'startRun', data: null, enabled: true });
  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 22px Verdana, sans-serif';
  ctx.fillText('BEGIN SURVEY', width / 2, 586);
  ctx.font = '14px Verdana, sans-serif';
  ctx.fillStyle = '#8fb8d8';
  ctx.fillText('Press Enter or click · WASD thrust · E scan · F land · M starmap', width / 2, 640);
  ctx.textAlign = 'left';
}

export function drawEndScreen(ctx, game, width, height) {
  const end = game.endState;
  ctx.fillStyle = end.won ? 'rgba(6,20,10,0.88)' : 'rgba(22,6,6,0.88)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = end.won ? '#7dff9a' : '#ff9a9a';
  ctx.font = 'bold 48px Verdana, sans-serif';
  ctx.fillText(end.won ? 'SURVEY COMPLETE' : 'SURVEY LOST', width / 2, 210);
  ctx.fillStyle = '#eaf7ff';
  ctx.font = '19px Verdana, sans-serif';
  ctx.fillText(end.reason, width / 2, 252);
  ctx.font = '17px Verdana, sans-serif';
  ctx.fillStyle = '#bfefff';
  ctx.fillText(surveySummaryLine(game), width / 2, 296);
  const finalRank = surveyRank(game);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 22px Verdana, sans-serif';
  ctx.fillText(end.won
    ? `SURVEY RANK S — Master Cartographer`
    : `Final survey rank: ${finalRank.rank} (${finalRank.next})`, width / 2, 330);
  const stats = [
    `Planets scanned: ${game.stats.scans}`,
    `Landings: ${game.stats.landings}`,
    `Discoveries: ${game.stats.discoveries}`,
    `Jumps made: ${game.stats.jumps}`,
    `Credits earned: ${game.stats.creditsEarned}`,
    `Contracts completed: ${game.contractsDone || 0}`,
    `Hazards survived: ${game.stats.hazards}`,
  ];
  stats.forEach((line, index) => ctx.fillText(line, width / 2, 364 + index * 26));

  const bx = width / 2 - 140;
  ctx.fillStyle = '#14532d';
  ctx.strokeStyle = '#7dff9a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx, 540, 280, 56, 10);
  ctx.fill();
  ctx.stroke();
  game.buttons.push({ x: bx, y: 540, w: 280, h: 56, action: 'restartRun', data: null, enabled: true });
  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 20px Verdana, sans-serif';
  ctx.fillText('NEW SURVEY (R)', width / 2, 576);
  ctx.textAlign = 'left';
}
