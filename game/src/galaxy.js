// galaxy.js — generate the Starlane Survey galaxy from a seed:
// 12 named star systems on a starmap graph, 52 planets, 140+ sites,
// 8 hidden artifacts, star charts that unlock the outer systems,
// asteroid belts, solar storms and two wormhole shortcuts.

import { createRng } from './rng.js';

export const SYSTEM_NAMES = [
  'Lantern Reach', 'Vesper Drift', 'Kite Shoals', 'Amber Verge',
  'Cinder Hollow', 'Tidewater Deep', 'Gloam Market', 'Pale Orchard',
  'Iron Lullaby', 'Sable Crossing', 'Harbour of Echoes', 'Last Cartographer',
];

export const PLANET_TYPES = [
  'verdant', 'desert', 'ice', 'volcanic', 'ocean', 'gas', 'barren',
];

export const PLANET_TYPE_LABELS = {
  verdant: 'Verdant world', desert: 'Desert world', ice: 'Ice world',
  volcanic: 'Volcanic world', ocean: 'Ocean world', gas: 'Gas giant',
  barren: 'Barren rock',
};

export const SITE_TYPES = ['ruins', 'derelict', 'colony', 'anomaly', 'cache'];

export const SITE_TYPE_LABELS = {
  ruins: 'Ancient ruins', derelict: 'Derelict ship', colony: 'Colony dock',
  anomaly: 'Anomaly', cache: 'Supply cache',
};

// The eight survey artifacts. Each one waits at one named site.
export const ARTIFACTS = [
  { id: 'astrolabe', name: 'The Brass Astrolabe', lore: 'It points at stars that are not there yet.' },
  { id: 'seedvault', name: 'Vault of First Seeds', lore: 'Every seed inside is older than its planet.' },
  { id: 'bell', name: 'The Silent Bell', lore: 'Ring it in vacuum and the crew hears it anyway.' },
  { id: 'loom', name: 'Gravity Loom', lore: 'It weaves falling into cloth. Handle with care.' },
  { id: 'mirror', name: 'Mirror of Slow Light', lore: 'Your reflection arrives three seconds late.' },
  { id: 'key', name: 'The Cartographer Key', lore: 'It opens doors drawn on maps, not built in walls.' },
  { id: 'heart', name: 'Heart of the Drift', lore: 'A warm stone that beats once per orbit.' },
  { id: 'crown', name: 'Crown of Tides', lore: 'Oceans lean toward whoever wears it.' },
];

const PLANET_SYLLABLES = [
  'ka', 'vel', 'ora', 'min', 'tho', 'ra', 'sel', 'un', 'bri', 'an',
  'cor', 'dex', 'ilu', 'mar', 'nes', 'oph', 'pyr', 'qua', 'rin', 'sol',
  'tar', 'uma', 'vex', 'wil', 'yor', 'zan',
];

const SITE_NAME_PARTS = {
  ruins: ['Sunken Temple', 'Broken Ziggurat', 'Old Observatory', 'Drowned Forum', 'Gate of Pillars', 'Sleeping Archive'],
  derelict: ['Hulk of the Marigold', 'Cold Freighter', 'Broken Surveyor', 'Silent Tanker', 'Wreck of the Patience', 'Drifting Liner'],
  colony: ['Lantern Port', 'Harbour Town', 'Refuel Annex', 'Market Dome', 'Waystation Nine', 'Ember Dock'],
  anomaly: ['Whispering Rift', 'Standing Wave', 'Glass Storm', 'Echo Point', 'Slow Lightning', 'The Listening Dark'],
  cache: ['Buried Depot', 'Sealed Vault', 'Drop Pod Field', 'Old Fuel Bladder', 'Smuggler Locker', 'Survey Stash'],
};

// Starmap layout: hand-placed nodes so the map reads well, seed jitter on top.
const SYSTEM_POSITIONS = [
  [150, 420], [330, 250], [310, 560], [520, 380],
  [560, 140], [720, 270], [700, 540], [880, 160],
  [900, 400], [1060, 260], [1070, 560], [1180, 90],
];

const SYSTEM_EDGES = [
  [0, 1], [0, 2], [1, 3], [2, 3], [1, 4], [3, 4], [3, 5], [3, 6],
  [4, 5], [5, 6], [5, 7], [5, 8], [6, 8], [7, 8], [7, 9], [8, 9],
  [8, 10], [9, 10], [9, 11], [7, 11], [4, 7], [6, 10],
];

export const WORMHOLE_PAIRS = [[2, 9], [4, 10]];

export const SECTOR_WIDTH = 2600;
export const SECTOR_HEIGHT = 1800;

// Planet counts per system; they add up to exactly 52.
const PLANETS_PER_SYSTEM = [5, 5, 4, 5, 4, 4, 5, 4, 4, 4, 4, 4];

function makePlanetName(rng, systemName, index) {
  const parts = rng.int(2, 3);
  let name = '';
  for (let i = 0; i < parts; i++) name += rng.pick(PLANET_SYLLABLES);
  name = name.charAt(0).toUpperCase() + name.slice(1);
  return `${name} ${['I', 'II', 'III', 'IV', 'V'][index]}`;
}

function makeReadings(rng, type) {
  const base = {
    verdant: [288, 1.0, 70], desert: [322, 0.8, 45], ice: [196, 0.6, 35],
    volcanic: [410, 1.2, 80], ocean: [291, 0.9, 65], gas: [140, 2.4, 90],
    barren: [240, 0.4, 25],
  }[type];
  return {
    temperatureK: Math.round(base[0] + rng.range(-18, 18)),
    gravityG: Math.round((base[1] + rng.range(-0.15, 0.15)) * 100) / 100,
    resourceIndex: Math.max(5, Math.min(99, Math.round(base[2] + rng.range(-15, 15)))),
  };
}

function makeSites(rng, planet) {
  const count = rng.int(2, 4);
  const sites = [];
  const usedNames = new Set();
  for (let i = 0; i < count; i++) {
    const type = rng.pick(SITE_TYPES);
    // No two sites on one planet share a name.
    let name = rng.pick(SITE_NAME_PARTS[type]);
    let guard = 0;
    while (usedNames.has(name) && guard < 8) {
      name = rng.pick(SITE_NAME_PARTS[type]);
      guard += 1;
    }
    usedNames.add(name);
    sites.push({
      id: `${planet.id}-site-${i}`,
      planetId: planet.id,
      type,
      name,
      explored: false,
      artifactId: null,
      hasChart: false,
      seed: rng.int(1, 999999),
    });
  }
  return sites;
}

function makePlanets(rng, system, count, typeDeck) {
  const planets = [];
  const centerX = SECTOR_WIDTH / 2;
  const centerY = SECTOR_HEIGHT / 2;
  for (let i = 0; i < count; i++) {
    const type = typeDeck.next();
    const orbitRadius = 380 + i * 150 + rng.range(-40, 40);
    const angle = (i / count) * Math.PI * 2 + rng.range(-0.3, 0.3) + system.id * 0.7;
    const planet = {
      id: `sys${system.id}-planet${i}`,
      systemId: system.id,
      name: makePlanetName(rng, system.name, i),
      type,
      x: Math.round(centerX + Math.cos(angle) * orbitRadius),
      y: Math.round(centerY + Math.sin(angle) * orbitRadius * 0.72),
      radius: type === 'gas' ? rng.int(88, 112) : rng.int(48, 84),
      seed: rng.int(1, 999999),
      hasRings: type === 'gas' ? rng.chance(0.65) : rng.chance(0.18),
      moonCount: type === 'gas' ? rng.int(1, 3) : rng.int(0, 2),
      scanned: false,
      ...makeReadings(rng, type),
      sites: [],
    };
    planet.sites = makeSites(rng, planet);
    planets.push(planet);
  }
  return planets;
}

function makeStarfield(rng) {
  const layers = [];
  for (let layer = 0; layer < 3; layer++) {
    const stars = [];
    const count = [430, 300, 180][layer];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rng.range(0, SECTOR_WIDTH), y: rng.range(0, SECTOR_HEIGHT),
        size: rng.range(0.6, 1 + layer * 0.9), twinkle: rng.range(0, Math.PI * 2),
      });
    }
    layers.push(stars);
  }
  return layers;
}

function makeBelts(rng, systemId) {
  if (systemId % 3 === 1) return [];
  const belts = [];
  const count = rng.int(1, 2);
  for (let i = 0; i < count; i++) {
    belts.push({
      x: rng.range(500, SECTOR_WIDTH - 500), y: rng.range(400, SECTOR_HEIGHT - 400),
      radiusX: rng.range(220, 380), radiusY: rng.range(70, 130),
      seed: rng.int(1, 999999),
    });
  }
  return belts;
}

// Place the 8 artifacts and the 8 star charts at specific sites.
// Charts sit at colonies and anomalies so the route outward is earned
// by docking and probing, and one chart waits in the home systems.
function placeArtifactsAndCharts(rng, systems) {
  const artifactSystems = [1, 3, 4, 5, 7, 8, 10, 11];
  ARTIFACTS.forEach((artifact, index) => {
    const system = systems[artifactSystems[index]];
    const candidates = [];
    system.planets.forEach((planet) => planet.sites.forEach((site) => {
      if (site.type === 'ruins' || site.type === 'anomaly') candidates.push(site);
    }));
    const site = candidates.length ? rng.pick(candidates)
      : system.planets[0].sites[0];
    site.artifactId = artifact.id;
    if (site.type !== 'ruins' && site.type !== 'anomaly') site.type = 'ruins';
    site.name = `${artifact.name} Site`;
  });

  const chartSystems = [0, 1, 2, 4, 5, 6, 8, 9];
  chartSystems.forEach((systemId) => {
    const system = systems[systemId];
    const candidates = [];
    system.planets.forEach((planet) => planet.sites.forEach((site) => {
      if ((site.type === 'colony' || site.type === 'anomaly') && !site.artifactId) {
        candidates.push(site);
      }
    }));
    if (candidates.length) rng.pick(candidates).hasChart = true;
  });
}

// Every system needs a colony dock, or a stranded ship has no way home.
function guaranteeColony(rng, system) {
  const hasColony = system.planets.some((planet) =>
    planet.sites.some((site) => site.type === 'colony'));
  if (hasColony) return;
  const planet = rng.pick(system.planets);
  const site = planet.sites[0];
  site.type = 'colony';
  site.name = rng.pick(SITE_NAME_PARTS.colony);
}

export function generateGalaxy(seed) {
  const rng = createRng(seed);
  // Deal planet types from a shuffled deck so all seven types show
  // up across the 52 planets instead of clustering by chance.
  const deckCards = [];
  while (deckCards.length < 52) deckCards.push(...PLANET_TYPES);
  const shuffledDeck = rng.shuffle(deckCards.slice(0, 52));
  let deckIndex = 0;
  const typeDeck = { next: () => shuffledDeck[deckIndex++ % shuffledDeck.length] };
  const systems = SYSTEM_NAMES.map((name, id) => {
    const system = {
      id,
      name,
      mapX: SYSTEM_POSITIONS[id][0] + rng.range(-14, 14),
      mapY: SYSTEM_POSITIONS[id][1] + rng.range(-12, 12),
      charted: id < 4,
      starSeed: rng.int(1, 999999),
      stormSeed: rng.int(1, 999999),
      planets: [],
      belts: [],
      starfield: [],
    };
    system.planets = makePlanets(rng, system, PLANETS_PER_SYSTEM[id], typeDeck);
    system.belts = makeBelts(rng, id);
    system.starfield = makeStarfield(rng.fork(`stars-${id}`));
    guaranteeColony(rng, system);
    return system;
  });
  placeArtifactsAndCharts(rng, systems);

  const totalPlanets = systems.reduce((sum, s) => sum + s.planets.length, 0);
  const totalSites = systems.reduce(
    (sum, s) => sum + s.planets.reduce((n, p) => n + p.sites.length, 0), 0);
  return {
    seed, systems, edges: SYSTEM_EDGES, wormholes: WORMHOLE_PAIRS,
    totalPlanets, totalSites, totalArtifacts: ARTIFACTS.length,
  };
}

// Jump fuel cost between two systems, before the Chart Drive discount.
// Wormhole pairs are flat-fee shortcuts across the map.
export function baseJumpCost(galaxy, fromId, toId) {
  const wormhole = galaxy.wormholes.some(([a, b]) =>
    (a === fromId && b === toId) || (a === toId && b === fromId));
  if (wormhole) return 6;
  const from = galaxy.systems[fromId];
  const to = galaxy.systems[toId];
  const distance = Math.hypot(from.mapX - to.mapX, from.mapY - to.mapY);
  return Math.max(5, Math.round(distance / 16));
}

export function systemsConnected(galaxy, fromId, toId) {
  const edge = galaxy.edges.some(([a, b]) =>
    (a === fromId && b === toId) || (a === toId && b === fromId));
  const wormhole = galaxy.wormholes.some(([a, b]) =>
    (a === fromId && b === toId) || (a === toId && b === fromId));
  return edge || wormhole;
}

export function findPlanet(galaxy, planetId) {
  for (const system of galaxy.systems) {
    const planet = system.planets.find((p) => p.id === planetId);
    if (planet) return planet;
  }
  return null;
}

export function artifactById(artifactId) {
  return ARTIFACTS.find((a) => a.id === artifactId) || null;
}

// ---- route maths: what a chart actually saves ----

// Every system one jump away from a system, lanes first, then
// wormholes when they are allowed. Route planning and the chart
// consequence lines all walk the map through this one door.
export function jumpNeighbours(galaxy, systemId, useWormholes = true) {
  const neighbours = [];
  galaxy.edges.forEach(([a, b]) => {
    if (a === systemId) neighbours.push(b);
    if (b === systemId) neighbours.push(a);
  });
  if (useWormholes) {
    galaxy.wormholes.forEach(([a, b]) => {
      if (a === systemId) neighbours.push(b);
      if (b === systemId) neighbours.push(a);
    });
  }
  return neighbours;
}

// The cheapest multi-hop route between two systems, by Dijkstra
// over the jump graph. The caller prices each hop (base costs by
// default, the ship's Chart Drive prices when it passes its own
// cost function), so a quoted saving is the saving this ship
// would really bank. Returns { fuel, hops, path } or null.
export function shortestRoute(galaxy, fromId, toId, options = {}) {
  const useWormholes = options.wormholes !== false;
  const blockedId = options.blockedId === undefined ? null : options.blockedId;
  // A jump needs a charted target, so a route the ship could
  // really fly today only steps on charted systems. Callers
  // quoting a chart's consequence pass chartedOnly; callers
  // pricing the whole map leave it off.
  const chartedOnly = options.chartedOnly === true;
  const costOf = options.costOf || ((a, b) => baseJumpCost(galaxy, a, b));
  if (fromId === toId) return { fuel: 0, hops: 0, path: [fromId] };
  const distance = new Map([[fromId, 0]]);
  const cameFrom = new Map();
  const open = new Set(galaxy.systems.map((system) => system.id));
  while (open.size > 0) {
    let current = null;
    let best = Infinity;
    open.forEach((id) => {
      const d = distance.has(id) ? distance.get(id) : Infinity;
      if (d < best) {
        best = d;
        current = id;
      }
    });
    if (current === null || best === Infinity) break;
    open.delete(current);
    if (current === toId) break;
    jumpNeighbours(galaxy, current, useWormholes).forEach((next) => {
      if (next === blockedId || !open.has(next)) return;
      if (chartedOnly && !galaxy.systems[next].charted) return;
      const candidate = best + costOf(current, next);
      if (candidate < (distance.has(next) ? distance.get(next) : Infinity)) {
        distance.set(next, candidate);
        cameFrom.set(next, current);
      }
    });
  }
  if (!distance.has(toId)) return null;
  const path = [toId];
  let cursor = toId;
  while (cursor !== fromId) {
    cursor = cameFrom.get(cursor);
    path.unshift(cursor);
  }
  return { fuel: distance.get(toId), hops: path.length - 1, path };
}

// What the wormholes save on one route: the lane-only price
// minus the wormhole price. Zero when no wormhole helps.
export function wormholeSaving(galaxy, fromId, toId, options = {}) {
  const lanes = shortestRoute(galaxy, fromId, toId, { ...options, wormholes: false });
  const shortcut = shortestRoute(galaxy, fromId, toId, { ...options, wormholes: true });
  if (!lanes || !shortcut) return 0;
  return Math.max(0, lanes.fuel - shortcut.fuel);
}
