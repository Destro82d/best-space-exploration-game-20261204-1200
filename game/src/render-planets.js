// render-planets.js — drawing planets as places, not dots: a shaded
// sphere with a terminator, surface features per planet type, rings
// and moons where the planet has them, and a thin atmosphere rim.

import { createRng } from './rng.js';

const TYPE_PALETTES = {
  verdant: { base: '#2e7d4f', light: '#7ed492', dark: '#17452c', accent: '#b8e6c8' },
  desert: { base: '#c98a3d', light: '#f0c078', dark: '#7a4a1e', accent: '#ffe3ae' },
  ice: { base: '#a8d4e8', light: '#eef8ff', dark: '#5d8fb0', accent: '#ffffff' },
  volcanic: { base: '#4a2c28', light: '#8a4a38', dark: '#1f1210', accent: '#ff7a3c' },
  ocean: { base: '#1d5fa8', light: '#5db4e8', dark: '#0d2f5e', accent: '#cfeeff' },
  gas: { base: '#c9a86a', light: '#ecd9a8', dark: '#8a6f3f', accent: '#fff3d0' },
  barren: { base: '#8a8578', light: '#c4beb0', dark: '#4c483e', accent: '#e8e2d4' },
};

function drawSurfaceFeatures(ctx, planet, x, y, radius, palette) {
  const rng = createRng(planet.seed);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();

  if (planet.type === 'gas') {
    // Clean horizontal bands: alternating light and base tones with
    // a soft dark seam between them, then one storm oval with a
    // pale rim. No stray swirl marks — the bands themselves carry
    // the motion, so the giant reads at thumbnail size.
    for (let i = 0; i < 9; i++) {
      const bandY = y - radius + (i / 9) * radius * 2;
      ctx.fillStyle = i % 2 ? palette.light : palette.base;
      ctx.globalAlpha = 0.6;
      ctx.fillRect(x - radius, bandY, radius * 2, radius * 0.24);
      ctx.fillStyle = palette.dark;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(x - radius, bandY + radius * 0.2, radius * 2, radius * 0.045);
    }
    // Gentle wave along two band boundaries, drawn in the band's
    // own tones so it shades rather than scribbles.
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = palette.dark;
    ctx.lineWidth = Math.max(2, radius * 0.035);
    [-0.32, 0.38].forEach((offset) => {
      ctx.beginPath();
      ctx.moveTo(x - radius, y + offset * radius);
      ctx.bezierCurveTo(x - radius * 0.3, y + (offset - 0.07) * radius,
        x + radius * 0.3, y + (offset + 0.07) * radius, x + radius, y + offset * radius);
      ctx.stroke();
    });
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#e88a5a';
    ctx.beginPath();
    ctx.ellipse(x + radius * 0.25, y + radius * 0.18, radius * 0.3, radius * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff3d0';
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = Math.max(1.5, radius * 0.03);
    ctx.beginPath();
    ctx.ellipse(x + radius * 0.25, y + radius * 0.18, radius * 0.3, radius * 0.16, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (planet.type === 'verdant') {
    ctx.fillStyle = palette.light;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.ellipse(x + rng.range(-0.6, 0.6) * radius, y + rng.range(-0.55, 0.55) * radius,
        rng.range(0.18, 0.4) * radius, rng.range(0.1, 0.22) * radius,
        rng.range(0, Math.PI), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#1d5fa8';
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(x + rng.range(-0.6, 0.6) * radius, y + rng.range(-0.5, 0.5) * radius,
        rng.range(0.15, 0.3) * radius, rng.range(0.08, 0.16) * radius, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(x + rng.range(-0.7, 0.7) * radius, y + rng.range(-0.7, 0.7) * radius,
        rng.range(0.2, 0.38) * radius, radius * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (planet.type === 'desert') {
    ctx.strokeStyle = palette.light;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = Math.max(2, radius * 0.05);
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      const startY = y - radius * 0.7 + i * radius * 0.26;
      ctx.moveTo(x - radius, startY);
      ctx.bezierCurveTo(x - radius * 0.3, startY - radius * 0.12,
        x + radius * 0.3, startY + radius * 0.12, x + radius, startY);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = palette.dark;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(x + rng.range(-0.6, 0.6) * radius, y + rng.range(-0.6, 0.6) * radius,
        rng.range(0.05, 0.1) * radius, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (planet.type === 'ice') {
    ctx.strokeStyle = palette.accent;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = Math.max(1.5, radius * 0.03);
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      let cx = x + rng.range(-0.7, 0.7) * radius;
      let cy = y + rng.range(-0.7, 0.7) * radius;
      ctx.moveTo(cx, cy);
      for (let step = 0; step < 3; step++) {
        cx += rng.range(-0.25, 0.25) * radius;
        cy += rng.range(-0.25, 0.25) * radius;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = palette.dark;
    ctx.beginPath();
    ctx.ellipse(x, y - radius * 0.85, radius * 0.7, radius * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (planet.type === 'volcanic') {
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = Math.max(2, radius * 0.045);
    ctx.shadowColor = '#ff7a3c';
    ctx.shadowBlur = radius * 0.12;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      let cx = x + rng.range(-0.65, 0.65) * radius;
      let cy = y + rng.range(-0.65, 0.65) * radius;
      ctx.moveTo(cx, cy);
      for (let step = 0; step < 3; step++) {
        cx += rng.range(-0.22, 0.22) * radius;
        cy += rng.range(-0.22, 0.22) * radius;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffb03c';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(x + rng.range(-0.6, 0.6) * radius, y + rng.range(-0.6, 0.6) * radius,
        rng.range(0.04, 0.08) * radius, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (planet.type === 'ocean') {
    ctx.strokeStyle = palette.light;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = Math.max(2, radius * 0.04);
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(x + rng.range(-0.4, 0.4) * radius, y + rng.range(-0.4, 0.4) * radius,
        rng.range(0.15, 0.35) * radius, rng.range(0, 2), rng.range(2.5, 5));
      ctx.stroke();
    }
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#3f9e63';
    ctx.beginPath();
    ctx.ellipse(x - radius * 0.3, y - radius * 0.15, radius * 0.22, radius * 0.13, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(x + rng.range(-0.7, 0.7) * radius, y + rng.range(-0.6, 0.6) * radius,
        rng.range(0.18, 0.32) * radius, radius * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Barren: craters with lit rims.
    for (let i = 0; i < 9; i++) {
      const cx = x + rng.range(-0.65, 0.65) * radius;
      const cy = y + rng.range(-0.65, 0.65) * radius;
      const cr = rng.range(0.06, 0.16) * radius;
      ctx.fillStyle = palette.dark;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.light;
      ctx.lineWidth = Math.max(1.5, cr * 0.25);
      ctx.beginPath();
      ctx.arc(cx, cy, cr, Math.PI * 0.9, Math.PI * 1.9);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Ring geometry shared by the back and front passes: three bands
// tilted together, wide enough to read as a ring system at a
// glance. The outer band reaches 1.67 radii from the centre.
const RING_BANDS = [
  { rx: 1.32, ry: 0.36, width: 0.1, alpha: 0.55 },
  { rx: 1.5, ry: 0.42, width: 0.07, alpha: 0.8 },
  { rx: 1.67, ry: 0.48, width: 0.045, alpha: 0.45 },
];

function drawRingBands(ctx, x, y, radius, palette, fromAngle, toAngle, alphaScale = 1) {
  ctx.save();
  ctx.strokeStyle = palette.accent;
  RING_BANDS.forEach((band) => {
    ctx.globalAlpha = Math.min(1, band.alpha * alphaScale);
    ctx.lineWidth = radius * band.width;
    ctx.beginPath();
    ctx.ellipse(x, y, radius * band.rx, radius * band.ry, -0.18, fromAngle, toAngle);
    ctx.stroke();
  });
  ctx.restore();
}

function drawRings(ctx, x, y, radius, palette) {
  drawRingBands(ctx, x, y, radius, palette, Math.PI, Math.PI * 2);
}

function drawRingsFront(ctx, x, y, radius, palette) {
  // The front band crosses the night side, so it draws brighter
  // to hold its edge against the terminator shadow.
  drawRingBands(ctx, x, y, radius, palette, 0, Math.PI, 1.18);
}

// Gas giants always show their rings; other worlds show theirs
// only when the galaxy gave them a ring system.
export function planetShowsRings(planet) {
  return planet.hasRings || planet.type === 'gas';
}

function drawMoons(ctx, planet, x, y, radius, time, moonAngle = null) {
  const rng = createRng(planet.seed + 77);
  for (let i = 0; i < planet.moonCount; i++) {
    // Orbit well outside the rings (outer band 1.67 radii) with a
    // shallow squash, so a moon never crosses the disc or sits on
    // the ring band: closest approach stays beyond 1.85 radii.
    // A caller may pin the first moon's angle (the survey panel
    // parks it upper-left, clear of rings, scan ring and text).
    const orbit = radius * (2.35 + i * 0.55);
    const angle = moonAngle !== null
      ? moonAngle + i * 2.1
      : rng.range(0, Math.PI * 2) + time * (0.05 + i * 0.02);
    const mx = x + Math.cos(angle) * orbit;
    const my = y + Math.sin(angle) * orbit * 0.8;
    const moonRadius = Math.max(5, radius * 0.14);
    const gradient = ctx.createRadialGradient(
      mx - moonRadius * 0.4, my - moonRadius * 0.4, moonRadius * 0.2,
      mx, my, moonRadius);
    gradient.addColorStop(0, '#e8e2d4');
    gradient.addColorStop(1, '#6a6558');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(mx, my, moonRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,20,40,0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

// The one planet-drawing entry point, used by the sector view, the
// survey panel and the starmap thumbnails alike.
export function drawPlanet(ctx, planet, x, y, radius, time, options = {}) {
  const palette = TYPE_PALETTES[planet.type];
  if (planetShowsRings(planet)) drawRings(ctx, x, y, radius, palette);

  const gradient = ctx.createRadialGradient(
    x - radius * 0.45, y - radius * 0.45, radius * 0.15, x, y, radius * 1.05);
  gradient.addColorStop(0, palette.light);
  gradient.addColorStop(0.55, palette.base);
  gradient.addColorStop(1, palette.dark);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  drawSurfaceFeatures(ctx, planet, x, y, radius, palette);

  // Terminator: the night side, soft-edged.
  const shadow = ctx.createLinearGradient(x - radius * 0.2, y, x + radius, y);
  shadow.addColorStop(0, 'rgba(2,4,12,0)');
  shadow.addColorStop(0.65, 'rgba(2,4,12,0.35)');
  shadow.addColorStop(1, 'rgba(2,4,12,0.78)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  // Atmosphere rim on the lit edge.
  ctx.strokeStyle = palette.accent;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = Math.max(1.5, radius * 0.03);
  ctx.beginPath();
  ctx.arc(x, y, radius - 1, Math.PI * 0.75, Math.PI * 1.55);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // A soft specular glint where the starlight lands.
  const glint = ctx.createRadialGradient(
    x - radius * 0.42, y - radius * 0.42, 2, x - radius * 0.42, y - radius * 0.42, radius * 0.5);
  glint.addColorStop(0, 'rgba(255,255,255,0.28)');
  glint.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glint;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  if (planetShowsRings(planet)) drawRingsFront(ctx, x, y, radius, palette);
  if (options.moons !== false) {
    drawMoons(ctx, planet, x, y, radius, time,
      options.moonAngle !== undefined ? options.moonAngle : null);
  }
}

export function planetPalette(type) {
  return TYPE_PALETTES[type];
}
