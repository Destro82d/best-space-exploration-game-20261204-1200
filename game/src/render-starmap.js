// render-starmap.js — the galaxy map: 12 systems, jump edges with
// their fuel costs printed on them, charted versus uncharted styling,
// two wormhole shortcuts, and the highlighted route you are about
// to pay for. Route decisions happen here, before the fuel is spent.

import { systemsConnected } from './galaxy.js';
import { jumpCost } from './state.js';
import { contractTargetSystemId, contractRouteText } from './contract.js';

// Starmap positions are stored in a 1280x720-ish design space; this
// scales them into whatever panel the map is drawn in.
export function starmapLayout(game, panelX, panelY, panelW, panelH) {
  return game.galaxy.systems.map((system) => ({
    id: system.id,
    x: panelX + 40 + (system.mapX / 1280) * (panelW - 80),
    y: panelY + 70 + (system.mapY / 720) * (panelH - 150),
  }));
}

export function starmapNodeAt(game, panelX, panelY, panelW, panelH, px, py) {
  const layout = starmapLayout(game, panelX, panelY, panelW, panelH);
  for (const node of layout) {
    if (Math.hypot(node.x - px, node.y - py) < 30) return node.id;
  }
  return null;
}

// The fuel-range circle: how far this tank reaches in one jump.
// Jump prices run at map distance over sixteen, so the circle's
// radius is the fuel aboard times sixteen map units, squashed
// by the panel's own scale. Systems the ship can really jump to
// — charted, connected, affordable — wear a green ring.
function drawFuelRange(ctx, game, layout, panelX, panelY, panelW, panelH) {
  const current = layout[game.systemId];
  const scaleX = (panelW - 80) / 1280;
  const scaleY = (panelH - 150) / 720;
  const reach = Math.max(0, game.fuel) * 16;
  // The circle stays inside the map field: clipped below the
  // subtitle and above the route bar, so its arc never strikes
  // through the panel's own text.
  ctx.save();
  ctx.beginPath();
  ctx.rect(panelX + 8, panelY + 80, panelW - 16, panelH - 154);
  ctx.clip();
  ctx.strokeStyle = 'rgba(87,215,255,0.65)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.ellipse(current.x, current.y, reach * scaleX, reach * scaleY, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  ctx.font = 'bold 13px Verdana, sans-serif';
  const label = `FUEL RANGE ${Math.floor(game.fuel)}`;
  const labelW = ctx.measureText(label).width + 20;
  const labelX = Math.max(panelX + 12,
    Math.min(panelX + panelW - labelW - 12, current.x - labelW / 2));
  const labelY = Math.max(panelY + 82, current.y - reach * scaleY - 30);
  ctx.fillStyle = 'rgba(6,14,30,0.92)';
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(labelX, labelY, labelW, 24, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#bfefff';
  ctx.textAlign = 'center';
  ctx.fillText(label, labelX + labelW / 2, labelY + 17);
  ctx.textAlign = 'left';
}

function inFuelRange(game, systemId) {
  if (systemId === game.systemId) return false;
  if (!game.galaxy.systems[systemId].charted) return false;
  if (!systemsConnected(game.galaxy, game.systemId, systemId)) return false;
  return jumpCost(game, game.systemId, systemId) <= game.fuel;
}

function drawEdges(ctx, game, layout) {
  game.galaxy.edges.forEach(([a, b]) => {
    const from = layout[a];
    const to = layout[b];
    const bothCharted = game.galaxy.systems[a].charted && game.galaxy.systems[b].charted;
    const onRoute = (game.systemId === a && game.mapTargetId === b)
      || (game.systemId === b && game.mapTargetId === a);
    ctx.strokeStyle = onRoute ? '#ffd75e' : bothCharted ? '#3f7fb8' : '#26344d';
    ctx.lineWidth = onRoute ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    if (bothCharted) {
      const cost = jumpCost(game, a, b);
      const midX = (from.x + to.x) / 2;
      const midY = (from.y + to.y) / 2;
      // Cost badges sized to read at thumbnail scale: the price
      // of a route is the decision, so it never whispers.
      ctx.fillStyle = '#0a1428';
      ctx.beginPath();
      ctx.arc(midX, midY, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = onRoute ? '#ffd75e' : '#57d7ff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#eaf7ff';
      ctx.font = 'bold 15px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(cost), midX, midY + 5);
      ctx.textAlign = 'left';
    }
  });

  // Wormholes: dashed magenta arcs with a flat fee.
  game.galaxy.wormholes.forEach(([a, b]) => {
    const from = layout[a];
    const to = layout[b];
    const onRoute = (game.systemId === a && game.mapTargetId === b)
      || (game.systemId === b && game.mapTargetId === a);
    ctx.strokeStyle = onRoute ? '#ffd75e' : '#e05aff';
    ctx.lineWidth = onRoute ? 4 : 2.5;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    const midX = (from.x + to.x) / 2;
    const midY = Math.min(from.y, to.y) - 70;
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(midX, midY, to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const bothCharted = game.galaxy.systems[a].charted && game.galaxy.systems[b].charted;
    const wormholeLabel = bothCharted
      ? `WORMHOLE · ${jumpCost(game, a, b)} fuel` : 'WORMHOLE (uncharted)';
    ctx.font = 'bold 13.5px Verdana, sans-serif';
    const wormholeW = ctx.measureText(wormholeLabel).width + 18;
    ctx.fillStyle = 'rgba(16,6,24,0.9)';
    ctx.beginPath();
    ctx.roundRect(midX - wormholeW / 2, midY + 12, wormholeW, 22, 6);
    ctx.fill();
    ctx.fillStyle = bothCharted ? '#e05aff' : '#7a5a8a';
    ctx.textAlign = 'center';
    ctx.fillText(wormholeLabel, midX, midY + 27);
    ctx.textAlign = 'left';
  });
}

function drawNodes(ctx, game, layout) {
  layout.forEach((node) => {
    const system = game.galaxy.systems[node.id];
    const isCurrent = node.id === game.systemId;
    const isTarget = node.id === game.mapTargetId;
    const radius = isCurrent ? 19 : 15;

    if (inFuelRange(game, node.id)) {
      ctx.strokeStyle = '#7dff9a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (isTarget) {
      ctx.strokeStyle = '#ffd75e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius + 13 + Math.sin(game.time * 3) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    const gradient = ctx.createRadialGradient(
      node.x - 5, node.y - 5, 3, node.x, node.y, radius);
    if (!system.charted) {
      gradient.addColorStop(0, '#3a465e');
      gradient.addColorStop(1, '#141c2e');
    } else if (isCurrent) {
      gradient.addColorStop(0, '#ffeeb0');
      gradient.addColorStop(1, '#c98a3d');
    } else {
      gradient.addColorStop(0, '#bfefff');
      gradient.addColorStop(1, '#2c6fb8');
    }
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isCurrent ? '#ffd75e' : '#57d7ff';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = 'bold 14px Verdana, sans-serif';
    ctx.fillStyle = '#0a1428';
    ctx.fillText(String(node.id + 1), node.x, node.y + 5);
    ctx.font = 'bold 14px Verdana, sans-serif';
    ctx.fillStyle = system.charted ? '#eaf7ff' : '#5a6f96';
    const name = system.charted ? system.name : 'UNCHARTED';
    ctx.fillText(name, node.x, node.y + radius + 18);
    if (isCurrent) {
      ctx.fillStyle = '#ffd75e';
      ctx.font = 'bold 12px Verdana, sans-serif';
      ctx.fillText('YOU ARE HERE', node.x, node.y - radius - 10);
    }
    ctx.textAlign = 'left';
  });
  drawChartHerePin(ctx, game, layout);
  drawContractMarker(ctx, game, layout);
}

// The commission's pull on the map: a green diamond ring on
// the system the active contract leg points at, named under
// the node so the route strip and the marker agree.
function drawContractMarker(ctx, game, layout) {
  const targetId = contractTargetSystemId(game);
  if (targetId === null || targetId === undefined) return;
  const node = layout[targetId];
  if (!node) return;
  const system = game.galaxy.systems[targetId];
  const radius = targetId === game.systemId ? 19 : 15;
  ctx.strokeStyle = '#7dff9a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(node.x, node.y - radius - 16);
  ctx.lineTo(node.x + radius + 16, node.y);
  ctx.lineTo(node.x, node.y + radius + 16);
  ctx.lineTo(node.x - radius - 16, node.y);
  ctx.closePath();
  ctx.stroke();
  ctx.font = 'bold 12px Verdana, sans-serif';
  const label = system.charted ? 'CONTRACT TARGET' : 'CONTRACT — CHART IT';
  const labelW = ctx.measureText(label).width + 18;
  ctx.fillStyle = 'rgba(6,24,12,0.94)';
  ctx.strokeStyle = '#7dff9a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(node.x - labelW / 2, node.y + radius + 24, labelW, 22, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#a8e6b0';
  ctx.textAlign = 'center';
  ctx.fillText(label, node.x, node.y + radius + 39);
  ctx.textAlign = 'left';
}

// The gold pin on the system the newest star chart opened: the
// map remembers what the last discovery changed.
function drawChartHerePin(ctx, game, layout) {
  const latest = game.latestChartSystemId;
  if (latest === null || latest === undefined) return;
  const node = layout[latest];
  if (!node || !game.galaxy.systems[latest].charted) return;
  const pinY = node.y - 34;
  ctx.fillStyle = '#ffd75e';
  ctx.beginPath();
  ctx.moveTo(node.x, node.y - 18);
  ctx.lineTo(node.x - 8, pinY - 12);
  ctx.lineTo(node.x + 8, pinY - 12);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 12.5px Verdana, sans-serif';
  const label = 'CHART HERE';
  const labelW = ctx.measureText(label).width + 18;
  ctx.fillStyle = 'rgba(20,16,4,0.94)';
  ctx.strokeStyle = '#ffd75e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(node.x - labelW / 2, pinY - 38, labelW, 23, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffeeb0';
  ctx.textAlign = 'center';
  ctx.fillText(label, node.x, pinY - 22);
  ctx.textAlign = 'left';
}

export function drawStarmap(ctx, game, width, height) {
  const panelW = 1160;
  const panelH = 640;
  const px = (width - panelW) / 2;
  const py = (height - panelH) / 2 + 18;
  ctx.fillStyle = 'rgba(6,12,26,0.98)';
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(px, py, panelW, panelH, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#bfefff';
  ctx.font = 'bold 28px Verdana, sans-serif';
  ctx.fillText('STARMAP — 12 SYSTEMS', px + 26, py + 44);
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillStyle = '#8fb8d8';
  ctx.fillText('Numbers are jump fuel. Green ring = in fuel range. Gold pin = newest chart. Green diamond = contract target. Click a neighbour, then JUMP.', px + 26, py + 68);

  const layout = starmapLayout(game, px, py, panelW, panelH);
  drawFuelRange(ctx, game, layout, px, py, panelW, panelH);
  drawEdges(ctx, game, layout);
  drawNodes(ctx, game, layout);

  // Route readout + jump button.
  const barY = py + panelH - 62;
  ctx.fillStyle = 'rgba(16,32,58,0.95)';
  ctx.beginPath();
  ctx.roundRect(px + 20, barY, panelW - 40, 48, 9);
  ctx.fill();
  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 16px Verdana, sans-serif';
  let routeText = 'Click a neighbouring charted system to plan a jump.';
  let canJump = false;
  if (game.mapTargetId !== null && game.mapTargetId !== game.systemId) {
    const target = game.galaxy.systems[game.mapTargetId];
    if (!target.charted) {
      routeText = `${target.name} is uncharted — find a star chart first.`;
    } else if (!systemsConnected(game.galaxy, game.systemId, game.mapTargetId)) {
      routeText = `No direct route to ${target.name}. Hop via a neighbour.`;
    } else {
      const cost = jumpCost(game, game.systemId, game.mapTargetId);
      canJump = game.fuel >= cost;
      routeText = `Route: ${game.galaxy.systems[game.systemId].name} → ${target.name} · ` +
        `${cost} fuel · 0.8 sols · fuel after jump: ${Math.floor(game.fuel - cost)}` +
        (canJump ? '' : ' · NOT ENOUGH FUEL') +
        ` · ${contractRouteText(game)}`;
    }
  }
  ctx.fillText(routeText, px + 36, barY + 31);

  if (canJump) {
    const bx = px + panelW - 210;
    ctx.fillStyle = '#14532d';
    ctx.strokeStyle = '#7dff9a';
    ctx.beginPath();
    ctx.roundRect(bx, barY + 5, 170, 38, 8);
    ctx.fill();
    ctx.stroke();
    game.buttons.push({ x: bx, y: barY + 5, w: 170, h: 38, action: 'jump', data: game.mapTargetId, enabled: true });
    ctx.fillStyle = '#eaf7ff';
    ctx.textAlign = 'center';
    ctx.fillText('JUMP (Enter)', bx + 85, barY + 30);
    ctx.textAlign = 'left';
  }
  const closeX = px + panelW - 150;
  ctx.fillStyle = '#123a5e';
  ctx.strokeStyle = '#57d7ff';
  ctx.beginPath();
  ctx.roundRect(closeX, py + 16, 124, 36, 8);
  ctx.fill();
  ctx.stroke();
  game.buttons.push({ x: closeX, y: py + 16, w: 124, h: 36, action: 'backToSector', data: null, enabled: true });
  ctx.fillStyle = '#eaf7ff';
  ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Close (M)', closeX + 62, py + 40);
  ctx.textAlign = 'left';

  layout.forEach((node) => {
    game.buttons.push({
      x: node.x - 30, y: node.y - 30, w: 60, h: 60,
      action: 'mapNode', data: node.id, enabled: true,
    });
  });
}
