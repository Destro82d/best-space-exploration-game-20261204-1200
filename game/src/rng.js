// rng.js — seeded pseudo-random numbers for Starlane Survey.
// The whole galaxy is generated from one seed, so a survey run is
// reproducible: the same ?seed= always builds the same star systems,
// planets, sites and hidden artifacts.

// Turn any seed value (number or short text) into a 32-bit integer.
export function hashSeedValue(value) {
  const text = String(value);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// Mulberry32: a small, fast, well-distributed generator.
export function createRng(seed) {
  let state = hashSeedValue(seed) || 1;
  function nextFloat() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next: nextFloat,
    range(min, max) {
      return min + nextFloat() * (max - min);
    },
    int(min, max) {
      return Math.floor(min + nextFloat() * (max - min + 1));
    },
    pick(list) {
      return list[Math.floor(nextFloat() * list.length)];
    },
    chance(probability) {
      return nextFloat() < probability;
    },
    // Fisher–Yates shuffle on a copy, for dealing out planet types.
    shuffle(list) {
      const copy = [...list];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(nextFloat() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
    // A child generator with its own stream, for per-planet features.
    fork(label) {
      return createRng(hashSeedValue(seed) ^ hashSeedValue(label));
    },
  };
}

// Clamp a number into a range; used by physics and rendering alike.
export function clampNumber(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

// Linear interpolation, for camera easing and colour blends.
export function lerpNumber(a, b, t) {
  return a + (b - a) * t;
}
