// dock.js — colony dock services: refuel, repair, and six upgrade
// tracks of three tiers each. Every upgrade changes a number the
// player can see: scan radius, fuel burn, hull cap, yields, jump cost.

import { maxFuel, maxHull, showToast } from './state.js';
import { addLogEntry } from './log.js';
import { engineerRepairDiscount, crewEvent } from './crew.js';

export const FUEL_PRICE_PER_UNIT = 0.8;
export const REPAIR_PRICE_PER_POINT = 1.2;

export const UPGRADE_INFO = {
  engine: {
    label: 'Engine', blurb: 'Faster thrust, less fuel burned',
    tiers: ['Ion Trim', 'Plasma Veins', 'Starlane Drive'], prices: [55, 115, 210],
  },
  scanner: {
    label: 'Scanner', blurb: '+95 scan radius per tier',
    tiers: ['Wide Array', 'Deep Array', 'Oracle Array'], prices: [50, 110, 200],
  },
  shields: {
    label: 'Shields', blurb: '+25 max hull, softer belt hits',
    tiers: ['Hull Plating', 'Aegis Weave', 'Bastion Field'], prices: [55, 120, 215],
  },
  cargo: {
    label: 'Cargo', blurb: '+15 fuel tank, +25% yields per tier',
    tiers: ['Extra Tanks', 'Smart Holds', 'Bottomless Hold'], prices: [50, 105, 195],
  },
  drone: {
    label: 'Survey Drone', blurb: 'Hazard warnings, +10% yields per tier',
    tiers: ['Pip Drone', 'Scout Pair', 'Survey Swarm'], prices: [60, 125, 225],
  },
  chartdrive: {
    label: 'Chart Drive', blurb: 'Jumps cost 20% less per tier',
    tiers: ['Route Loom', 'Wormhole Tuning', 'Free Wormholes'], prices: [65, 130, 230],
  },
};

export function refuelCost(game, units) {
  const room = Math.max(0, Math.min(units, maxFuel(game) - game.fuel));
  return { units: room, cost: Math.ceil(room * FUEL_PRICE_PER_UNIT) };
}

export function buyFuel(game, units, audio) {
  const { units: amount, cost } = refuelCost(game, units);
  if (amount <= 0) { showToast(game, 'TANKS ALREADY FULL'); return false; }
  if (game.credits < cost) { showToast(game, 'NOT ENOUGH CREDITS'); return false; }
  game.credits -= cost;
  game.fuel += amount;
  addLogEntry(game, 'dock', `Refuelled ${Math.round(amount)} units for ${cost} credits.`);
  showToast(game, `+${Math.round(amount)} FUEL`);
  if (audio) audio.dockClunk();
  return true;
}

// The engineer earns their berth here: a fresh one talks the
// dock down on every repair point.
export function repairCost(game, points) {
  const room = Math.max(0, Math.min(points, maxHull(game) - game.hull));
  const price = REPAIR_PRICE_PER_POINT * (1 - engineerRepairDiscount(game));
  return { points: room, cost: Math.ceil(room * price) };
}

export function buyRepair(game, points, audio) {
  const { points: amount, cost } = repairCost(game, points);
  if (amount <= 0) { showToast(game, 'HULL ALREADY SOUND'); return false; }
  if (game.credits < cost) { showToast(game, 'NOT ENOUGH CREDITS'); return false; }
  game.credits -= cost;
  game.hull += amount;
  crewEvent(game, 'repair');
  addLogEntry(game, 'dock', `Repaired ${Math.round(amount)} hull for ${cost} credits.`);
  showToast(game, `+${Math.round(amount)} HULL`);
  if (audio) audio.dockClunk();
  return true;
}

export function nextTierPrice(game, track) {
  const tier = game.upgrades[track];
  if (tier >= 3) return null;
  return UPGRADE_INFO[track].prices[tier];
}

export function buyUpgrade(game, track, audio) {
  const info = UPGRADE_INFO[track];
  const price = nextTierPrice(game, track);
  if (price === null) { showToast(game, 'ALREADY MAX TIER'); return false; }
  if (game.credits < price) { showToast(game, 'NOT ENOUGH CREDITS'); return false; }
  game.credits -= price;
  game.upgrades[track] += 1;
  crewEvent(game, 'upgrade');
  const tierName = info.tiers[game.upgrades[track] - 1];
  addLogEntry(game, 'dock', `Upgrade fitted: ${info.label} — ${tierName} (${price} credits).`);
  showToast(game, `${info.label.toUpperCase()} TIER ${game.upgrades[track]} FITTED`);
  if (audio) audio.discoveryChime();
  return true;
}

// ---- dock panel drawing (buttons are registered for input.js) ----

function panelButton(game, x, y, w, h, label, action, data, enabled = true) {
  game.buttons.push({ x, y, w, h, action, data, enabled });
  return { x, y, w, h, label, enabled };
}

export function drawDockPanel(ctx, game, width, height) {
  const panelW = 940;
  const panelH = 600;
  const px = (width - panelW) / 2;
  const py = (height - panelH) / 2 + 24;
  ctx.fillStyle = 'rgba(6,12,26,0.98)';
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(px, py, panelW, panelH, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#bfefff';
  ctx.font = 'bold 30px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('COLONY DOCK', px + 28, py + 46);
  ctx.font = '16px Verdana, sans-serif';
  ctx.fillStyle = '#8fb8d8';
  const engineerNote = engineerRepairDiscount(game) > 0
    ? ` · engineer: repairs −${Math.round(engineerRepairDiscount(game) * 100)}%` : '';
  ctx.fillText(`Credits ${Math.floor(game.credits)} · Fuel ${Math.floor(game.fuel)}/${maxFuel(game)} · Hull ${Math.floor(game.hull)}/${maxHull(game)}${engineerNote} · crew resting`, px + 28, py + 74);

  const drawButton = (btn, sub) => {
    ctx.fillStyle = btn.enabled ? '#123a5e' : '#1a2436';
    ctx.strokeStyle = btn.enabled ? '#57d7ff' : '#3a4a63';
    ctx.beginPath();
    ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = btn.enabled ? '#eaf7ff' : '#7d8aa0';
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + 24);
    if (sub) {
      ctx.font = '12px Verdana, sans-serif';
      ctx.fillStyle = '#9fc6e8';
      ctx.fillText(sub, btn.x + btn.w / 2, btn.y + 42);
    }
    ctx.textAlign = 'left';
  };

  const fuel10 = refuelCost(game, 10);
  const fuelFull = refuelCost(game, 999);
  const repair25 = repairCost(game, 25);
  drawButton(panelButton(game, px + 28, py + 92, 210, 52,
    `Refuel +10 · ${fuel10.cost}cr`, 'buyFuel', 10, fuel10.units > 0));
  drawButton(panelButton(game, px + 252, py + 92, 210, 52,
    `Fill tanks · ${fuelFull.cost}cr`, 'buyFuel', 999, fuelFull.units > 0));
  drawButton(panelButton(game, px + 476, py + 92, 210, 52,
    `Repair +25 · ${repair25.cost}cr`, 'buyRepair', 25, repair25.points > 0));
  drawButton(panelButton(game, px + 700, py + 92, 212, 52,
    'Leave dock (F)', 'leaveDock', null));

  ctx.fillStyle = '#bfefff';
  ctx.font = 'bold 19px Verdana, sans-serif';
  ctx.fillText('UPGRADES — six tracks, three tiers each', px + 28, py + 182);

  const tracks = Object.keys(UPGRADE_INFO);
  tracks.forEach((track, index) => {
    const info = UPGRADE_INFO[track];
    const col = index % 3;
    const row = Math.floor(index / 3);
    const bx = px + 28 + col * 304;
    const by = py + 198 + row * 176;
    const tier = game.upgrades[track];
    ctx.fillStyle = 'rgba(16,32,58,0.9)';
    ctx.strokeStyle = '#2c5f8a';
    ctx.beginPath();
    ctx.roundRect(bx, by, 288, 160, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#eaf7ff';
    ctx.font = 'bold 18px Verdana, sans-serif';
    ctx.fillText(info.label, bx + 14, by + 28);
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillStyle = '#9fc6e8';
    ctx.fillText(info.blurb, bx + 14, by + 50);
    for (let t = 0; t < 3; t++) {
      ctx.fillStyle = t < tier ? '#ffd75e' : '#24344d';
      ctx.strokeStyle = '#57d7ff';
      ctx.beginPath();
      ctx.roundRect(bx + 14 + t * 34, by + 62, 26, 14, 4);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#cfe9ff';
    ctx.font = '13px Verdana, sans-serif';
    const tierText = tier >= 3 ? `Max: ${info.tiers[2]}`
      : `Next: ${info.tiers[tier]} · ${info.prices[tier]}cr`;
    ctx.fillText(tierText, bx + 14, by + 98);
    if (tier < 3) {
      const btn = panelButton(game, bx + 14, by + 108, 150, 40,
        `Buy tier ${tier + 1}`, 'buyUpgrade', track,
        game.credits >= info.prices[tier]);
      ctx.fillStyle = btn.enabled ? '#14532d' : '#1a2436';
      ctx.strokeStyle = btn.enabled ? '#7dff9a' : '#3a4a63';
      ctx.beginPath();
      ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#eaf7ff';
      ctx.font = 'bold 14px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + 26);
      ctx.textAlign = 'left';
    }
  });
}
