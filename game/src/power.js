// power.js — reactor power allocation for the SV Lantern. Six
// pips shared by three systems: Engines (thrust and drift
// damping), Scanner (scan speed and range) and Shields (hazard
// mitigation). The total never changes, so every pip moved is a
// trade-off the player can feel in the next manoeuvre, scan or
// hazard. Keys 1/2/3 (or clicking a row) move one pip in.

export const POWER_KEYS = ['engines', 'scanner', 'shields'];
export const POWER_TOTAL = 6;
export const POWER_MAX = 4;

export const POWER_INFO = {
  engines: { label: 'Engines', blurb: 'thrust + drift braking' },
  scanner: { label: 'Scanner', blurb: 'scan speed + range' },
  shields: { label: 'Shields', blurb: 'hazard hull cover' },
};

export function createPower() {
  return { engines: 2, scanner: 2, shields: 2 };
}

export function powerPips(game, key) {
  return game.power ? game.power[key] : 2;
}

// Move one pip into `key` from the fullest other system. The
// donor order is fixed (shields give first, then scanner, then
// engines) so repeated presses walk the allocation predictably
// instead of bouncing a pip back and forth.
export function shiftPower(game, key) {
  if (!game.power || !POWER_KEYS.includes(key)) return false;
  if (game.power[key] >= POWER_MAX) return false;
  const donors = POWER_KEYS
    .filter((other) => other !== key && game.power[other] > 0)
    .sort((a, b) => game.power[b] - game.power[a]);
  if (!donors.length) return false;
  game.power[donors[0]] -= 1;
  game.power[key] += 1;
  return true;
}

// ---- what the pips do, in numbers the rest of the game reads ----

// Engines: thrust acceleration from 75% (no pips) to 125% (four).
export function engineThrustMultiplier(game) {
  return 0.75 + powerPips(game, 'engines') * 0.125;
}

// Engines also brake the drift: more pips, faster the ship settles.
export function engineDampingRate(game) {
  return 0.06 + powerPips(game, 'engines') * 0.05;
}

// Scanner: each pip reaches 35 units further.
export function scannerRadiusBonus(game) {
  return powerPips(game, 'scanner') * 35;
}

// Scanner: each pip finishes a scan 10% sooner (115% at none).
export function scannerDurationFactor(game) {
  return 1.15 - powerPips(game, 'scanner') * 0.1;
}

// Shields: each pip absorbs 2 hull points of any single hazard.
export function shieldMitigation(game) {
  return powerPips(game, 'shields') * 2;
}

// One line naming the current trade-off, for panels and the log.
export function powerSummaryText(game) {
  const engines = powerPips(game, 'engines');
  const scanner = powerPips(game, 'scanner');
  const shields = powerPips(game, 'shields');
  return `Engines ${engines} · Scanner ${scanner} · Shields ${shields}`;
}

// ---- the reactor panel: pips, effects, click targets ----

// Draw the allocation panel at (x, y) with width w. Each row is
// a button: clicking it moves a pip into that system, the same
// move keys 1/2/3 make in flight.
export function drawPowerPanel(ctx, game, x, y, w) {
  const h = 138;
  ctx.fillStyle = 'rgba(6,12,26,0.95)';
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#bfefff';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText('REACTOR POWER', x + 12, y + 20);
  ctx.fillStyle = '#8fb8d8';
  ctx.font = '11px Verdana, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('1·2·3 shift', x + w - 12, y + 20);
  ctx.textAlign = 'left';

  const effects = {
    engines: `thrust ${Math.round(engineThrustMultiplier(game) * 100)}% · drift brake ${Math.round(engineDampingRate(game) * 100)}`,
    scanner: `+${scannerRadiusBonus(game)} range · scan ${Math.round(scannerDurationFactor(game) * 100)}% time`,
    shields: `hazards −${shieldMitigation(game)} hull`,
  };
  POWER_KEYS.forEach((key, index) => {
    const rowY = y + 30 + index * 34;
    const pips = powerPips(game, key);
    game.buttons.push({
      x: x + 8, y: rowY, w: w - 16, h: 30,
      action: 'power', data: key, enabled: true,
    });
    ctx.fillStyle = '#eaf7ff';
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillText(POWER_INFO[key].label, x + 12, rowY + 14);
    ctx.font = '11px Verdana, sans-serif';
    ctx.fillStyle = '#9fc6e8';
    ctx.fillText(effects[key], x + 12, rowY + 28);
    for (let pip = 0; pip < POWER_MAX; pip++) {
      const pipX = x + w - 118 + pip * 27;
      ctx.fillStyle = pip < pips ? '#57d7ff' : '#16263f';
      ctx.strokeStyle = '#57d7ff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(pipX, rowY + 5, 21, 12, 3);
      ctx.fill();
      ctx.stroke();
    }
  });
  return h;
}
