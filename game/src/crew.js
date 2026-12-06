// crew.js — the SV Lantern's three crew and the work they do.
// Each carries fatigue that rises with the sols and with the
// jobs only they can do, and falls back at a colony dock. A
// fresh crew member is worth real numbers: cheaper jumps,
// cheaper repairs, richer sites. A tired one is just along.

export const CREW_ROLES = [
  { id: 'navigator', name: 'Sanna Ilves', role: 'Navigator' },
  { id: 'engineer', name: 'Bram Okafor', role: 'Engineer' },
  { id: 'surveyor', name: 'Petra Lind', role: 'Surveyor' },
];

export function createCrew() {
  return CREW_ROLES.map((member) => ({ ...member, fatigue: 0.15 }));
}

export function crewMember(game, id) {
  if (!game.crew) return null;
  return game.crew.find((member) => member.id === id) || null;
}

// Fatigue reads as three states the panel can print in a word.
export function crewState(member) {
  if (!member) return 'fresh';
  if (member.fatigue < 0.34) return 'fresh';
  if (member.fatigue < 0.67) return 'working';
  return 'tired';
}

export const CREW_STATE_COLORS = {
  fresh: '#7dff9a', working: '#ffd75e', tired: '#ff9a9a',
};

// ---- what each crew member is worth, by state ----

// A fresh navigator plots lanes 10% cheaper; a tired one none.
export function navigatorDiscount(game) {
  const state = crewState(crewMember(game, 'navigator'));
  return state === 'fresh' ? 0.1 : state === 'working' ? 0.05 : 0;
}

// A fresh engineer talks the dock down 15% on repairs.
export function engineerRepairDiscount(game) {
  const state = crewState(crewMember(game, 'engineer'));
  return state === 'fresh' ? 0.15 : state === 'working' ? 0.08 : 0;
}

// A fresh surveyor squeezes 8% more out of every site.
export function surveyorYieldBonus(game) {
  const state = crewState(crewMember(game, 'surveyor'));
  return state === 'fresh' ? 0.08 : state === 'working' ? 0.04 : 0;
}

export function crewModifierText(game, member) {
  const state = crewState(member);
  if (member.id === 'navigator') {
    return state === 'tired' ? 'jump fuel full price' : `jump fuel −${Math.round(navigatorDiscount(game) * 100)}%`;
  }
  if (member.id === 'engineer') {
    return state === 'tired' ? 'repairs full price' : `repairs −${Math.round(engineerRepairDiscount(game) * 100)}%`;
  }
  return state === 'tired' ? 'site yields plain' : `site yields +${Math.round(surveyorYieldBonus(game) * 100)}%`;
}

// ---- fatigue: work wears, rest restores ----

const CREW_EVENT_FATIGUE = {
  jump: { navigator: 0.14 },
  scan: { surveyor: 0.04 },
  site: { surveyor: 0.1 },
  artifact: { surveyor: 0.06 },
  repair: { engineer: 0.08 },
  upgrade: { engineer: 0.08 },
  hazard: { navigator: 0.12, engineer: 0.16, surveyor: 0.12 },
  shelter: { navigator: 0.05 },
};

// One job done: the crew member who did it carries the wear.
export function crewEvent(game, type) {
  const wear = CREW_EVENT_FATIGUE[type];
  if (!wear || !game.crew) return;
  Object.entries(wear).forEach(([id, amount]) => {
    const member = crewMember(game, id);
    if (member) member.fatigue = Math.min(1, member.fatigue + amount);
  });
}

// A whole sol passing wears everyone a little.
export function crewSolTick(game) {
  if (!game.crew) return;
  game.crew.forEach((member) => {
    member.fatigue = Math.min(1, member.fatigue + 0.04);
  });
}

// Docked crew rest: fatigue drains while the dock panel is up,
// and arriving at a dock already takes the edge off.
export function crewRest(game, dt) {
  if (!game.crew) return;
  game.crew.forEach((member) => {
    member.fatigue = Math.max(0, member.fatigue - dt * 0.03);
  });
}

export function crewDockArrival(game) {
  if (!game.crew) return;
  game.crew.forEach((member) => {
    member.fatigue = Math.max(0, member.fatigue * 0.55);
  });
}

// Slow drift wears nobody; thrusting keeps the navigator
// busy, and grinding through a belt keeps the engineer busy.
export function updateCrew(game, dt) {
  if (!game.crew) return;
  if (game.view === 'dock') {
    crewRest(game, dt);
    return;
  }
  if (game.ship && game.ship.thrusting) {
    const navigator = crewMember(game, 'navigator');
    if (navigator) navigator.fatigue = Math.min(1, navigator.fatigue + dt * 0.004);
  }
  if (game.inBelt) {
    const engineer = crewMember(game, 'engineer');
    if (engineer) engineer.fatigue = Math.min(1, engineer.fatigue + dt * 0.01);
  }
}

// ---- the crew panel: names, roles, states, worth ----

export function drawCrewPanel(ctx, game, x, y, w) {
  const h = 118;
  ctx.fillStyle = 'rgba(6,12,26,0.95)';
  ctx.strokeStyle = '#2c5f8a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText('CREW', x + 12, y + 20);
  ctx.fillStyle = '#8fb8d8';
  ctx.font = '11px Verdana, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('rest at a dock', x + w - 12, y + 20);
  ctx.textAlign = 'left';
  if (!game.crew) return h;
  game.crew.forEach((member, index) => {
    const rowY = y + 30 + index * 28;
    const state = crewState(member);
    ctx.fillStyle = '#eaf7ff';
    ctx.font = 'bold 12.5px Verdana, sans-serif';
    ctx.fillText(member.name, x + 12, rowY + 13);
    ctx.font = '11px Verdana, sans-serif';
    ctx.fillStyle = '#9fc6e8';
    ctx.fillText(member.role, x + 12, rowY + 25);
    ctx.fillStyle = CREW_STATE_COLORS[state];
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(state.toUpperCase(), x + w - 12, rowY + 13);
    ctx.font = '11px Verdana, sans-serif';
    ctx.fillStyle = '#cfe9ff';
    ctx.fillText(crewModifierText(game, member), x + w - 12, rowY + 25);
    ctx.textAlign = 'left';
  });
  return h;
}
