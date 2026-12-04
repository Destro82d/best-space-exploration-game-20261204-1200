// log.js — the survey log: every discovery the SV Lantern makes,
// stamped with the sol it happened on. The log panel on the HUD and
// the end-screen summary both read from this one list.

// Sol timestamps read like "Sol 14.2" — one decimal, always.
export function formatSol(sol) {
  return `Sol ${sol.toFixed(1)}`;
}

// Add one entry. Kinds: 'info', 'discovery', 'artifact', 'chart',
// 'hazard', 'dock', 'jump'. The newest entry is kept first.
export function addLogEntry(game, kind, text) {
  const trimmed = text.length > 92 ? `${text.slice(0, 92)}…` : text;
  game.log.unshift({ sol: game.sol, kind, text: trimmed });
  if (game.log.length > 60) game.log.length = 60;
  game.stats.logEntries = (game.stats.logEntries || 0) + 1;
}

// The latest entries for the HUD panel, newest first.
export function latestLogEntries(game, count) {
  return game.log.slice(0, count);
}

// A one-line summary of the run so far, for the end screens.
export function surveySummaryLine(game) {
  const artifacts = game.artifactsFound.length;
  const charted = game.galaxy.systems.filter((s) => s.charted).length;
  return `${artifacts} of 8 artifacts recovered · ${charted} of 12 systems charted · ` +
    `${game.stats.discoveries} discoveries logged in ${formatSol(game.sol)}`;
}
