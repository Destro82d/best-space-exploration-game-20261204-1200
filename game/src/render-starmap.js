// render-starmap.js — the galaxy map: 12 systems, jump edges with
// their fuel costs printed on them, charted versus uncharted styling,
// two wormhole shortcuts, and the highlighted route you are about
// to pay for. Route decisions happen here, before the fuel is spent.

import { systemsConnected } from './galaxy.js';
import { jumpCost } from './state.js';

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
      ctx.fillStyle = '#0a1428';
      ctx.beginPath();
      ctx.arc(midX, midY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = onRoute ? '#ffd75e' : '#57d7ff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#eaf7ff';
      ctx.font = 'bold 12px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(cost), midX, midY + 4);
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
    ctx.fillStyle = bothCharted ? '#e05aff' : '#7a5a8a';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(bothCharted ? `WORMHOLE · ${jumpCost(game, a, b)} fuel` : 'WORMHOLE (uncharted)', midX, midY + 26);
    ctx.textAlign = 'left';
  });
}

function drawNodes(ctx, game, layout) {
  layout.forEach((node) => {
    const system = game.galaxy.systems[node.id];
    const isCurrent = node.id === game.systemId;
    const isTarget = node.id === game.mapTargetId;
    const radius = isCurrent ? 19 : 15;

    if (isTarget) {
      ctx.strokeStyle = '#ffd75e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius + 9 + Math.sin(game.time * 3) * 2, 0, Math.PI * 2);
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
    ctx.font = 'bold 13px Verdana, sans-serif';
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
  ctx.fillText('Numbers on routes are jump fuel costs. Click a charted neighbour, then JUMP. Wormholes are shortcuts.', px + 26, py + 68);

  const layout = starmapLayout(game, px, py, panelW, panelH);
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
        (canJump ? '' : ' · NOT ENOUGH FUEL');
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
