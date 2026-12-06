/**
 * Procedural 8-Directional Projectile Sprite Engine (64x64 Native + 8-Frame System)
 * Phases:
 * 1. LAUNCH  - muzzle/bowstring release flare & rapid acceleration
 * 2. FLIGHT  - aerodynamic cruise loop with fletching flutter / aura trail
 * 3. IMPACT  - target contact flash, splinter/spark burst & shockwave
 * 4. DEFLECT - shield ricochet spark spray & tumbling rebound
 */

import { Direction8, DIRECTION_MAP } from './directions';
import { ColorRGBA, ScaledPixelGrid, hex } from './pixel';

export const PROJECTILE_SIZE = 64;

export type ProjectileAnimState = 'launch' | 'flight' | 'impact' | 'deflect';

export const PROJECTILE_ANIM_META: {
  id: ProjectileAnimState;
  label: string;
  summary: string;
  frameLabels: string[];
}[] = [
  {
    id: 'launch',
    label: '1. LAUNCH',
    summary: 'Initial release burst, muzzle/bowstring flash, and rapid acceleration out of origin.',
    frameLabels: [
      'Origin Spark',
      'String Snap',
      'Surge Thrust',
      'Wake Form',
      'Clearance',
      'Streak Lock',
      'Full Velocity',
      'Cruise Entry',
    ],
  },
  {
    id: 'flight',
    label: '2. FLIGHT',
    summary: 'Seamless 8-frame airborne cruise loop with wind-slip trails, shimmer, and spin/flutter.',
    frameLabels: [
      'Cruise 1',
      'Slipstream',
      'Glint Rise',
      'Mid Glide',
      'Cruise 2',
      'Wake Pulse',
      'Glint Fade',
      'Loop Ready',
    ],
  },
  {
    id: 'impact',
    label: '3. IMPACT',
    summary: 'Target strike flash, directional shockwave ring, and scattering spark/splinter debris.',
    frameLabels: [
      'Strike Touch',
      'White Flash',
      'Shock Peak',
      'Shard Burst',
      'Scatter Out',
      'Ember Drift',
      'Smoke Fade',
      'Dissipate',
    ],
  },
  {
    id: 'deflect',
    label: '4. DEFLECT',
    summary: 'Barrier/shield ricochet with cyan-gold deflection sparks and tumbling spin rebound.',
    frameLabels: [
      'Barrier Touch',
      'Deflect Flash',
      'Ricochet Kick',
      'Spin Back 1',
      'Spin Back 2',
      'Tumble Away',
      'Spark Trail',
      'Fade Out',
    ],
  },
];

export interface ProjectileDef {
  id: string;
  name: string;
  sourceUnit: string;
  abilityName: string;
  behavior:
    | 'Single Target'
    | 'Piercing Line'
    | 'Deflectable Bolt'
    | 'Spinning Kunai'
    | 'AoE Ember Bolt'
    | 'Chain Lightning Bolt';
  speedPxPerSec: number;
  rangeHexes: number;
  damage: number;
  cellW: number;
  cellH: number;
  framesPerAnim: number;
  primaryColor: string;
  accentColor: string;
  description: string;
  designSpecs: string[];
  drawFn: (dir: Direction8, state: ProjectileAnimState, frame: number) => HTMLCanvasElement;
}

const PROJ_PAL = {
  outline: hex('#161922'),
  woodDark: hex('#7c2d12'),
  woodMid: hex('#b45309'),
  woodLit: hex('#d97706'),
  woodHi: hex('#f59e0b'),
  creamHi: hex('#fffbeb'),
  creamLit: hex('#fef3c7'),
  creamMid: hex('#fde68a'),
  steelHi: hex('#f8fafc'),
  steelMid: hex('#cbd5e1'),
  steelDark: hex('#64748b'),
  goldHi: hex('#fef9c3'),
  goldLit: hex('#fde047'),
  goldMid: hex('#facc15'),
  goldDark: hex('#ca8a04'),
  amberLit: hex('#fbbf24'),
  emeraldGlow: [74, 222, 128, 225] as ColorRGBA,
  goldTrail: [253, 224, 71, 180] as ColorRGBA,
  goldCore: [254, 249, 195, 245] as ColorRGBA,
  windWhite: [248, 250, 252, 200] as ColorRGBA,
  windSoft: [203, 213, 225, 130] as ColorRGBA,
  cyanHi: [214, 244, 255, 240] as ColorRGBA,
  cyanRim: [56, 189, 248, 215] as ColorRGBA,
  navyDark: hex('#1e2238'),
  navyMid: hex('#334155'),
  crimsonHi: hex('#fca5a5'),
  crimsonLit: hex('#ef4444'),
  crimsonDark: hex('#991b1b'),
  shadowSmoke: [79, 70, 229, 175] as ColorRGBA,
  shadowDeep: [49, 46, 129, 145] as ColorRGBA,
  shadowBright: [165, 180, 252, 215] as ColorRGBA,
  fireCore: hex('#fef9c3'),
  fireLit: hex('#fde047'),
  fireMid: hex('#f97316'),
  fireDark: hex('#c2410c'),
  fireGlow: [251, 146, 60, 220] as ColorRGBA,
  fireTrail: [234, 88, 12, 175] as ColorRGBA,
  plasmaCore: hex('#ffffff'),
  plasmaWhite: hex('#e0fffe'),
  plasmaLight: hex('#5eead4'),
  plasmaBright: hex('#2dd4bf'),
  plasmaDeep: hex('#0f766e'),
  plasmaGlow: [45, 212, 191, 215] as ColorRGBA,
  plasmaTrail: [20, 184, 166, 170] as ColorRGBA,
  zapYellow: hex('#cffafe'),
  zapGold: hex('#67e8f9'),
  zapCyan: hex('#22d3ee'),
  zapGlow: [34, 211, 238, 235] as ColorRGBA,
  zapTrail: [6, 182, 212, 198] as ColorRGBA,
};

function drawProjThin1PxLine(
  g: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  col: ColorRGBA
): void {
  let ix0 = Math.round(g.sx(x0));
  let iy0 = Math.round(g.sy(y0));
  const ix1 = Math.round(g.sx(x1));
  const iy1 = Math.round(g.sy(y1));
  const dx = Math.abs(ix1 - ix0);
  const sx = ix0 < ix1 ? 1 : -1;
  const dy = -Math.abs(iy1 - iy0);
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx + dy;
  while (true) {
    g.grid.blend(ix0, iy0, col);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      ix0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function drawProjTaperedWindSeg(
  g: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  halfW0: number,
  halfW1: number,
  col: ColorRGBA,
  visited: Set<number>
): void {
  if (Math.max(halfW0, halfW1) <= 0.56) {
    drawProjThin1PxLine(g, x0, y0, x1, y1, col);
    return;
  }
  const px0 = g.sx(x0);
  const py0 = g.sy(y0);
  const px1 = g.sx(x1);
  const py1 = g.sy(y1);
  const dx = px1 - px0;
  const dy = py1 - py0;
  const len = Math.hypot(dx, dy);
  if (len < 0.1) return;
  const ux = dx / len;
  const uy = dy / len;
  const maxW = Math.max(halfW0, halfW1) + 1.2;
  const minX = Math.max(0, Math.floor(Math.min(px0, px1) - maxW));
  const maxX = Math.min(g.grid.w - 1, Math.ceil(Math.max(px0, px1) + maxW));
  const minY = Math.max(0, Math.floor(Math.min(py0, py1) - maxW));
  const maxY = Math.min(g.grid.h - 1, Math.ceil(Math.max(py0, py1) + maxW));
  const gw = g.grid.w;
  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const rx = px - px0;
      const ry = py - py0;
      const clamped = Math.max(0, Math.min(len, rx * ux + ry * uy));
      const t = clamped / len;
      const hw = halfW0 + (halfW1 - halfW0) * t;
      if (Math.hypot(rx - ux * clamped, ry - uy * clamped) <= hw) {
        const key = py * gw + px;
        if (visited.has(key)) continue;
        visited.add(key);
        g.grid.blend(px, py, col);
      }
    }
  }
}

function renderArrowBody(
  fg: ScaledPixelGrid,
  cx: number,
  cy: number,
  ux: number,
  uy: number,
  len: number,
  isPiercing: boolean,
  flutterOffset = 0
): void {
  const px = -uy;
  const py = ux;
  const nockX = cx - ux * (len * 0.5);
  const nockY = cy - uy * (len * 0.5);
  const tipX = cx + ux * (len * 0.5);
  const tipY = cy + uy * (len * 0.5);

  const fletchSpread = (isPiercing ? 1.95 : 1.75) + flutterOffset * 0.25;
  if (isPiercing) {
    const pureW: ColorRGBA = [255, 255, 255, 255];
    const minShade: ColorRGBA = [232, 240, 248, 240];

    // Thicker pure white arrow shaft with no feathered tail (merges straight into the streak)
    const shaftSteps = 26;
    for (let i = 0; i <= shaftSteps; i++) {
      const t = i / shaftSteps;
      const sx = nockX + (tipX - nockX) * t * 0.8;
      const sy = nockY + (tipY - nockY) * t * 0.8;
      fg.set(sx + px * 0.55, sy + py * 0.55, pureW);
      fg.set(sx + px * 0.25, sy + py * 0.25, pureW);
      fg.set(sx, sy, pureW);
      fg.set(sx - px * 0.25, sy - py * 0.25, pureW);
      fg.set(sx - px * 0.55, sy - py * 0.55, minShade);
    }

    const headBaseX = tipX - ux * 4.4;
    const headBaseY = tipY - uy * 4.4;
    const barbBackX = headBaseX - ux * 0.7;
    const barbBackY = headBaseY - uy * 0.7;
    for (const w of [2.45, 2.0, 1.5, 1.0, 0.5]) {
      const bx = w > 1.8 ? barbBackX : headBaseX;
      const by = w > 1.8 ? barbBackY : headBaseY;
      fg.line(bx + px * w, by + py * w, tipX, tipY, pureW);
      fg.line(bx - px * w, by - py * w, tipX, tipY, pureW);
    }
    fg.line(headBaseX, headBaseY, tipX, tipY, pureW);
    fg.set(tipX, tipY, pureW);
    return;
  }

  fg.line(
    nockX,
    nockY,
    nockX - ux * 1.6 + px * fletchSpread,
    nockY - uy * 1.6 + py * fletchSpread,
    PROJ_PAL.creamHi
  );
  fg.line(
    nockX,
    nockY,
    nockX - ux * 1.6 - px * fletchSpread,
    nockY - uy * 1.6 - py * fletchSpread,
    PROJ_PAL.creamLit
  );
  fg.line(
    nockX + ux * 1.25,
    nockY + uy * 1.25,
    nockX - ux * 0.25 + px * (fletchSpread * 0.9),
    nockY - uy * 0.25 + py * (fletchSpread * 0.9),
    PROJ_PAL.creamMid
  );
  fg.line(
    nockX + ux * 1.25,
    nockY + uy * 1.25,
    nockX - ux * 0.25 - px * (fletchSpread * 0.9),
    nockY - uy * 0.25 - py * (fletchSpread * 0.9),
    PROJ_PAL.creamMid
  );

  // Thicker wooden shaft with top highlight & dark underside
  const shaftSteps = 26;
  for (let i = 0; i <= shaftSteps; i++) {
    const t = i / shaftSteps;
    const sx = nockX + (tipX - nockX) * t * 0.82;
    const sy = nockY + (tipY - nockY) * t * 0.82;
    fg.set(sx + px * 0.5, sy + py * 0.5, PROJ_PAL.woodLit);
    fg.set(sx + px * 0.22, sy + py * 0.22, PROJ_PAL.woodMid);
    fg.set(sx, sy, PROJ_PAL.woodMid);
    fg.set(sx - px * 0.22, sy - py * 0.22, PROJ_PAL.woodMid);
    fg.set(sx - px * 0.5, sy - py * 0.5, PROJ_PAL.woodDark);
  }

  // Broader steel arrowhead
  const headBaseX = tipX - ux * 3.0;
  const headBaseY = tipY - uy * 3.0;
  fg.line(headBaseX + px * 1.95, headBaseY + py * 1.95, tipX, tipY, PROJ_PAL.steelHi);
  fg.line(headBaseX - px * 1.95, headBaseY - py * 1.95, tipX, tipY, PROJ_PAL.steelMid);
  fg.line(headBaseX + px * 1.2, headBaseY + py * 1.2, tipX, tipY, PROJ_PAL.steelHi);
  fg.line(headBaseX - px * 1.2, headBaseY - py * 1.2, tipX, tipY, PROJ_PAL.steelDark);
  fg.line(headBaseX + px * 0.55, headBaseY + py * 0.55, tipX - ux * 0.4, tipY - uy * 0.4, PROJ_PAL.steelHi);
  fg.line(headBaseX - px * 0.55, headBaseY - py * 0.55, tipX - ux * 0.4, tipY - uy * 0.4, PROJ_PAL.steelDark);
  fg.line(headBaseX, headBaseY, tipX, tipY, PROJ_PAL.steelMid);
  fg.set(tipX, tipY, PROJ_PAL.steelHi);
}

function renderBoltBody(
  fg: ScaledPixelGrid,
  cx: number,
  cy: number,
  ux: number,
  uy: number,
  len: number
): void {
  const px = -uy;
  const py = ux;
  const tailX = cx - ux * (len * 0.5);
  const tailY = cy - uy * (len * 0.5);
  const tipX = cx + ux * (len * 0.5);
  const tipY = cy + uy * (len * 0.5);

  // Brass rear fins
  fg.line(tailX, tailY, tailX - ux * 1.2 + px * 1.5, tailY - uy * 1.2 + py * 1.5, PROJ_PAL.goldDark);
  fg.line(tailX, tailY, tailX - ux * 1.2 - px * 1.5, tailY - uy * 1.2 - py * 1.5, PROJ_PAL.goldDark);

  // Heavy amber-gold core shaft
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const sx = tailX + (tipX - tailX) * t * 0.78;
    const sy = tailY + (tipY - tailY) * t * 0.78;
    fg.set(sx + px * 0.45, sy + py * 0.45, PROJ_PAL.amberLit);
    fg.set(sx - px * 0.45, sy - py * 0.45, PROJ_PAL.woodDark);
    fg.set(sx, sy, PROJ_PAL.goldHi);
  }

  // Broad crystal-amber bolt head
  const collarX = tipX - ux * 2.8;
  const collarY = tipY - uy * 2.8;
  fg.line(collarX + px * 1.6, collarY + py * 1.6, collarX - px * 1.6, collarY - py * 1.6, PROJ_PAL.woodLit);
  fg.line(collarX + px * 1.4, collarY + py * 1.4, tipX, tipY, PROJ_PAL.goldHi);
  fg.line(collarX - px * 1.4, collarY - py * 1.4, tipX, tipY, PROJ_PAL.amberLit);
  fg.line(collarX, collarY, tipX - ux * 0.4, tipY - uy * 0.4, PROJ_PAL.goldHi);
}

function renderDaggerBody(
  fg: ScaledPixelGrid,
  cx: number,
  cy: number,
  ux: number,
  uy: number,
  len: number
): void {
  const px = -uy;
  const py = ux;
  const hiltX = cx - ux * (len * 0.45);
  const hiltY = cy - uy * (len * 0.45);
  const tipX = cx + ux * (len * 0.52);
  const tipY = cy + uy * (len * 0.52);
  const guardX = hiltX + ux * 2.6;
  const guardY = hiltY + uy * 2.6;

  // Pommel & dark leather grip
  fg.ellipse(hiltX, hiltY, 0.85, 0.85, PROJ_PAL.crimsonLit);
  fg.line(hiltX, hiltY, guardX, guardY, PROJ_PAL.navyDark);

  // Crimson silk tassel trailing behind hilt
  fg.line(
    hiltX,
    hiltY,
    hiltX - ux * 2.1 + px * 0.9,
    hiltY - uy * 2.1 + py * 0.9,
    PROJ_PAL.crimsonLit
  );
  fg.set(hiltX - ux * 2.5 + px * 1.2, hiltY - uy * 2.5 + py * 1.2, PROJ_PAL.crimsonHi);

  // Crossguard
  fg.line(guardX + px * 1.7, guardY + py * 1.7, guardX - px * 1.7, guardY - py * 1.7, PROJ_PAL.navyMid);

  // Silver dagger blade with crimson edge glint
  fg.line(guardX + px * 0.95, guardY + py * 0.95, tipX, tipY, PROJ_PAL.steelHi);
  fg.line(guardX - px * 0.95, guardY - py * 0.95, tipX, tipY, PROJ_PAL.steelDark);
  fg.line(guardX, guardY, tipX - ux * 0.3, tipY - uy * 0.3, PROJ_PAL.steelMid);
  fg.set(guardX + ux * 2.5 + px * 0.7, guardY + uy * 2.5 + py * 0.7, PROJ_PAL.crimsonLit);
  fg.set(tipX - ux * 1.1 + px * 0.4, tipY - uy * 1.1 + py * 0.4, PROJ_PAL.crimsonHi);
}

function renderFireBoltBody(
  fg: ScaledPixelGrid,
  cx: number,
  cy: number,
  ux: number,
  uy: number,
  frame = 0
): void {
  const px = -uy;
  const py = ux;
  const flick = Math.sin(frame * 1.55) * 0.65;
  const flickB = Math.cos(frame * 1.9) * 0.55;
  // Larger blazing fireball head + multi-tongue flickering orange flame tail
  fg.ellipse(cx + ux * 1.4, cy + uy * 1.4, 3.1, 2.9, PROJ_PAL.fireDark);
  fg.ellipse(cx + ux * 1.8, cy + uy * 1.8, 2.35, 2.2, PROJ_PAL.fireMid);
  fg.ellipse(cx + ux * 2.1, cy + uy * 2.1, 1.55, 1.5, PROJ_PAL.fireLit);
  fg.ellipse(cx + ux * 2.3, cy + uy * 2.3, 0.85, 0.85, PROJ_PAL.fireCore);

  fg.line(cx + ux * 0.4 + px * 0.85, cy + uy * 0.4 + py * 0.85, cx - ux * 5.2 + px * (0.9 + flick), cy - uy * 5.2 + py * (0.9 + flick), PROJ_PAL.fireDark);
  fg.line(cx + ux * 0.4 - px * 0.85, cy + uy * 0.4 - py * 0.85, cx - ux * 5.0 - px * (0.9 - flickB), cy - uy * 5.0 - py * (0.9 - flickB), PROJ_PAL.fireDark);
  fg.line(cx + ux * 0.9, cy + uy * 0.9, cx - ux * 5.6 + px * flick, cy - uy * 5.6 + py * flick, PROJ_PAL.fireMid);
  fg.line(cx + ux * 0.8, cy + uy * 0.8, cx - ux * 3.8 - px * flick * 0.6, cy - uy * 3.8 - py * flick * 0.6, PROJ_PAL.fireLit);
}

function renderPlasmaLaserBody(
  fg: ScaledPixelGrid,
  cx: number,
  cy: number,
  ux: number,
  uy: number,
  len: number,
  frame = 0
): void {
  const s = fg.scale;
  const halfLen = len * 0.5;
  const tipA = halfLen;
  const tailA = -halfLen;
  const pad = halfLen + 2.4;
  const pxMin = Math.max(0, Math.floor((cx - pad) * s));
  const pxMax = Math.min(fg.grid.w - 1, Math.ceil((cx + pad) * s));
  const pyMin = Math.max(0, Math.floor((cy - pad) * s));
  const pyMax = Math.min(fg.grid.h - 1, Math.ceil((cy + pad) * s));

  for (let py = pyMin; py <= pyMax; py++) {
    const by = (py + 0.5) / s;
    for (let px = pxMin; px <= pxMax; px++) {
      const bx = (px + 0.5) / s;
      const dx = bx - cx;
      const dy = by - cy;
      const along = dx * ux + dy * uy;
      const perp = Math.abs(-dx * uy + dy * ux);
      if (along < tailA - 0.5 || along > tipA + 0.5) continue;

      // Tapered razor nose at tipA and tail taper at tailA
      const tNorm = (along - tailA) / Math.max(1, tipA - tailA);
      const env =
        along > tipA - 2.4
          ? Math.max(0, (tipA - along) / 2.4)
          : along < tailA + 2.0
          ? Math.max(0.25, (along - tailA) / 2.0)
          : 1.0;

      // Subtle ion pulse nodes moving along the beam
      const pulse = 1 + 0.22 * Math.sin(tNorm * 9 - frame * 1.4);
      const coreW = 0.44 * env * (along > tipA - 1.2 ? 1.0 : pulse * 0.92);
      const midW = 0.95 * env * pulse;
      const rimW = 1.32 * env;

      if (perp <= coreW) {
        fg.grid.set(px, py, along > tipA - 3.2 ? PROJ_PAL.plasmaCore : PROJ_PAL.plasmaWhite);
      } else if (perp <= midW) {
        fg.grid.set(px, py, PROJ_PAL.plasmaLight);
      } else if (perp <= rimW) {
        fg.grid.set(px, py, PROJ_PAL.plasmaBright);
      } else if (perp <= rimW + 0.3 && along > tailA + 1.0 && along < tipA - 0.1) {
        fg.grid.set(px, py, PROJ_PAL.plasmaDeep);
      }
    }
  }
}

function renderLightningBoltBody(
  fg: ScaledPixelGrid,
  fx: ScaledPixelGrid,
  cx: number,
  cy: number,
  ux: number,
  uy: number,
  len: number,
  frame = 0
): void {
  const px = -uy;
  const py = ux;
  const halfLen = len * 0.5;
  const segs = 6;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const isEnd = i === 0 || i === segs;
    const sCurve = Math.sin(t * Math.PI * 1.8 + frame * 1.4) * 0.72;
    const zig = (i % 2 === 0 ? 1 : -1) * 0.55;
    const env = isEnd ? 0 : Math.sin(t * Math.PI);
    const offset = (sCurve + zig) * 1.1 * env;
    pts.push({
      x: cx + ux * (-halfLen + len * t) + px * offset,
      y: cy + uy * (-halfLen + len * t) + py * offset,
    });
  }

  for (let i = 0; i < segs; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    // Electric-cyan bloom hugging variable-width white core
    fg.line(a.x + px * 0.65, a.y + py * 0.65, b.x + px * 0.65, b.y + py * 0.65, PROJ_PAL.zapTrail);
    fg.line(a.x - px * 0.65, a.y - py * 0.65, b.x - px * 0.65, b.y - py * 0.65, PROJ_PAL.zapTrail);
    fg.line(a.x + px * 0.3, a.y + py * 0.3, b.x + px * 0.3, b.y + py * 0.3, PROJ_PAL.zapCyan);
    fg.line(a.x - px * 0.3, a.y - py * 0.3, b.x - px * 0.3, b.y - py * 0.3, PROJ_PAL.zapCyan);
    fg.line(a.x, a.y, b.x, b.y, PROJ_PAL.plasmaCore);

    // Chiseled triangular elbow barb + hairline spiderweb chord tendril at bends
    if (i > 0 && i < segs - 1) {
      const pPrev = pts[i - 1];
      const barbSide = (a.x - cx) * px + (a.y - cy) * py >= 0 ? 1 : -1;
      const tipBx = a.x + px * barbSide * 1.15 - ux * 0.45;
      const tipBy = a.y + py * barbSide * 1.15 - uy * 0.45;
      fx.line(a.x, a.y, tipBx, tipBy, PROJ_PAL.zapGlow);
      fg.line(a.x, a.y, (a.x + tipBx) * 0.55, (a.y + tipBy) * 0.55, PROJ_PAL.plasmaCore);
      // Hairline spiderweb tendril bridging across the bend
      fx.line(
        (pPrev.x + a.x) * 0.5,
        (pPrev.y + a.y) * 0.5,
        (a.x + b.x) * 0.5,
        (a.y + b.y) * 0.5,
        PROJ_PAL.zapGold
      );
    }
  }

  // Tapered needle tip + subtle cyan-white spark motes around impact nose
  const tipX = cx + ux * (halfLen + 0.65);
  const tipY = cy + uy * (halfLen + 0.65);
  fx.ellipse(tipX, tipY, 0.95, 0.95, PROJ_PAL.zapGlow, true);
  fx.set(tipX, tipY, PROJ_PAL.plasmaCore);
  fx.blend(tipX + px * 1.25 - ux * 0.8, tipY + py * 1.25 - uy * 0.8, PROJ_PAL.zapYellow);
  fx.blend(tipX - px * 1.15 - ux * 1.1, tipY - py * 1.15 - uy * 1.1, PROJ_PAL.zapGold);
}

function drawProjectileSprite(
  kind:
    | 'archer_arrow'
    | 'piercing_arrow'
    | 'tower_bolt'
    | 'shadow_dagger'
    | 'fire_bolt'
    | 'plasma_laser'
    | 'lightning_bolt',
  dir: Direction8,
  state: ProjectileAnimState,
  rawFrame: number
): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const info = DIRECTION_MAP[dir];
  const rad = (info.degrees * Math.PI) / 180;
  const dirUx = Math.cos(rad);
  const dirUy = Math.sin(rad);
  const px = -dirUy;
  const py = dirUx;

  const bg = new ScaledPixelGrid(PROJECTILE_SIZE, PROJECTILE_SIZE, 32);
  const fg = new ScaledPixelGrid(PROJECTILE_SIZE, PROJECTILE_SIZE, 32);
  const fx = new ScaledPixelGrid(PROJECTILE_SIZE, PROJECTILE_SIZE, 32);

  const isPiercing = kind === 'piercing_arrow';
  const isBolt = kind === 'tower_bolt';
  const isDagger = kind === 'shadow_dagger';
  const isFireBolt = kind === 'fire_bolt';
  const isPlasma = kind === 'plasma_laser';
  const isZapBolt = kind === 'lightning_bolt';
  const baseLen = isPlasma
    ? 14.2
    : isZapBolt
    ? 12.8
    : isPiercing
    ? 13.5
    : isBolt
    ? 12.2
    : isDagger
    ? 11.4
    : isFireBolt
    ? 11.4
    : 12.6;

  const drawBody = (cx: number, cy: number, ux: number, uy: number, flutter = 0) => {
    if (isZapBolt) {
      renderLightningBoltBody(fg, fx, cx, cy, ux, uy, baseLen, frame);
    } else if (isPlasma) {
      renderPlasmaLaserBody(fg, cx, cy, ux, uy, baseLen, frame);
    } else if (isFireBolt) {
      renderFireBoltBody(fg, cx, cy, ux, uy, frame);
    } else if (isBolt) {
      renderBoltBody(fg, cx, cy, ux, uy, baseLen);
    } else if (isDagger) {
      renderDaggerBody(fg, cx, cy, ux, uy, baseLen);
    } else {
      renderArrowBody(fg, cx, cy, ux, uy, baseLen, isPiercing, flutter);
    }
  };

  if (state === 'launch') {
    // Frame 0-1: origin flash/twang, Frame 2-7: accelerates cleanly across cell
    const travel = [-3.5, -2.5, -1.2, 0.2, 1.4, 2.2, 1.5, 0.6][frame];
    const cx = 16 + dirUx * travel;
    const cy = 16 + dirUy * travel;

    const isAnyArrow = kind === 'archer_arrow' || isPiercing;
    if (frame <= 3 && !isAnyArrow) {
      const originX = 16 - dirUx * 4.5;
      const originY = 16 - dirUy * 4.5;
      const span = 2.6 - frame * 0.45;
      const col = isDagger
        ? PROJ_PAL.shadowBright
        : isZapBolt
        ? PROJ_PAL.zapGlow
        : isPlasma
        ? PROJ_PAL.plasmaGlow
        : isFireBolt
        ? PROJ_PAL.fireGlow
        : isBolt
        ? PROJ_PAL.goldCore
        : PROJ_PAL.windWhite;
      fx.line(originX - px * span, originY - py * span, originX + px * span, originY + py * span, col);
      fx.blend(originX + dirUx * (1.2 + frame * 0.9), originY + dirUy * (1.2 + frame * 0.9), col);
      if ((isPlasma || isZapBolt) && frame <= 2) {
        fx.ring(
          originX,
          originY,
          1.4 + frame * 0.55,
          1.4 + frame * 0.55,
          0.45,
          isZapBolt ? PROJ_PAL.zapGlow : PROJ_PAL.plasmaGlow,
          true
        );
      }
    }

    drawBody(cx, cy, dirUx, dirUy, frame % 2 === 0 ? 0.5 : -0.3);

    // Slipstream wake straight off bow (thicker clean streak on arrows, zero bow-tip wind bar)
    if (frame >= (isAnyArrow ? 1 : 2)) {
      const wakeCol = isDagger
        ? PROJ_PAL.shadowSmoke
        : isZapBolt
        ? PROJ_PAL.zapTrail
        : isPlasma
        ? PROJ_PAL.plasmaTrail
        : isFireBolt
        ? PROJ_PAL.fireTrail
        : isBolt
        ? PROJ_PAL.goldTrail
        : isPiercing
        ? ([255, 255, 255, 235] as ColorRGBA)
        : PROJ_PAL.windSoft;
      const tailX = cx - dirUx * (baseLen * 0.52);
      const tailY = cy - dirUy * (baseLen * 0.52);
      const wakeLen = 2.8 + frame * 0.7;
      bg.line(tailX, tailY, tailX - dirUx * wakeLen, tailY - dirUy * wakeLen, wakeCol);
      if (isAnyArrow) {
        bg.line(
          tailX + px * 0.35,
          tailY + py * 0.35,
          tailX - dirUx * wakeLen + px * 0.35,
          tailY - dirUy * wakeLen + py * 0.35,
          wakeCol
        );
        bg.line(
          tailX - px * 0.35,
          tailY - py * 0.35,
          tailX - dirUx * wakeLen - px * 0.35,
          tailY - dirUy * wakeLen - py * 0.35,
          wakeCol
        );
      }
    }
  } else if (state === 'flight') {
    const glideOsc = Math.sin((frame / 8) * Math.PI * 2) * 0.7;
    const cx = 16 + dirUx * glideOsc;
    const cy = 16 + dirUy * glideOsc;

    if (isDagger) {
      // Spinning kunai/dagger along its flight direction
      const spinAngle = rad + (frame / 8) * Math.PI * 2;
      drawBody(cx, cy, Math.cos(spinAngle), Math.sin(spinAngle));
      // Trailing indigo shadow wisps
      for (let i = 0; i < 3; i++) {
        const dist = 5.5 + i * 2.3 + ((frame + i) % 2) * 0.8;
        const wx = cx - dirUx * dist + px * Math.sin(frame + i * 2.1) * 1.2;
        const wy = cy - dirUy * dist + py * Math.sin(frame + i * 2.1) * 1.2;
        bg.blend(wx, wy, i === 0 ? PROJ_PAL.shadowBright : PROJ_PAL.shadowSmoke);
      }
    } else {
      const flutter = Math.sin((frame / 8) * Math.PI * 4) * 0.8;
      drawBody(cx, cy, dirUx, dirUy, flutter);

      // Speed slipstream lines & glowing trail
      const tailX = cx - dirUx * (baseLen * 0.52);
      const tailY = cy - dirUy * (baseLen * 0.52);
      const trailLen = isZapBolt ? 7.6 : isPlasma ? 8.2 : isPiercing ? 8.2 : isBolt ? 6.2 : isFireBolt ? 5.8 : 5.0;
      const trailCol = isZapBolt
        ? PROJ_PAL.zapTrail
        : isPlasma
        ? PROJ_PAL.plasmaTrail
        : isBolt
        ? PROJ_PAL.goldTrail
        : isFireBolt
        ? PROJ_PAL.fireTrail
        : PROJ_PAL.windSoft;

      if (isPiercing) {
        // Thick solid pure white center arrow streak trailing behind the nock
        const coreWhite: ColorRGBA = [255, 255, 255, 240];
        const edgeWhite: ColorRGBA = [232, 240, 248, 210];
        bg.line(tailX, tailY, tailX - dirUx * trailLen, tailY - dirUy * trailLen, coreWhite);
        bg.line(
          tailX + px * 0.42,
          tailY + py * 0.42,
          tailX - dirUx * (trailLen * 0.92) + px * 0.25,
          tailY - dirUy * (trailLen * 0.92) + py * 0.25,
          coreWhite
        );
        bg.line(
          tailX - px * 0.42,
          tailY - py * 0.42,
          tailX - dirUx * (trailLen * 0.92) - px * 0.25,
          tailY - dirUy * (trailLen * 0.92) - py * 0.25,
          edgeWhite
        );

        // Rotating helical wind vortex starting thick right below the bottom of the arrowhead
        // and gradually thinning down to 1px toward the trailing end of the streak
        const headCollarX = cx + dirUx * (baseLen * 0.5 - 4.7);
        const headCollarY = cy + dirUy * (baseLen * 0.5 - 4.7);
        const endX = tailX - dirUx * (trailLen * 0.92);
        const endY = tailY - dirUy * (trailLen * 0.92);
        const segs = 22;
        const bgVisited = new Set<number>();
        const fxVisited = new Set<number>();
        for (let s = 0; s < segs; s++) {
          const u0 = s / segs; // 0 = arrowhead bottom (thick), 1 = trailing end (thin)
          const u1 = (s + 1) / segs;
          const headWeight0 = 1 - u0;
          const headWeight1 = 1 - u1;
          const fadeOut = Math.min(1, headWeight0 / 0.24);
          const p0 = u0 * Math.PI * 2.8 + (frame / 8) * Math.PI * 2;
          const p1 = u1 * Math.PI * 2.8 + (frame / 8) * Math.PI * 2;
          const r0 = 0.78 + Math.pow(headWeight0, 0.76) * 1.85;
          const r1 = 0.78 + Math.pow(headWeight1, 0.76) * 1.85;
          const hw0 = 0.25 + Math.pow(headWeight0, 1.55) * 1.65;
          const hw1 = 0.25 + Math.pow(headWeight1, 1.55) * 1.65;
          const avgCos = (Math.cos(p0) + Math.cos(p1)) * 0.5;
          const sx0 = headCollarX + (endX - headCollarX) * u0 + px * Math.sin(p0) * r0;
          const sy0 = headCollarY + (endY - headCollarY) * u0 + py * Math.sin(p0) * r0;
          const sx1 = headCollarX + (endX - headCollarX) * u1 + px * Math.sin(p1) * r1;
          const sy1 = headCollarY + (endY - headCollarY) * u1 + py * Math.sin(p1) * r1;
          if (avgCos < 0) {
            drawProjTaperedWindSeg(bg, sx0, sy0, sx1, sy1, hw0, hw1, [208, 222, 240, Math.round((95 + headWeight0 * 90) * fadeOut)], bgVisited);
          } else {
            drawProjTaperedWindSeg(fx, sx0, sy0, sx1, sy1, hw0, hw1, [255, 255, 255, Math.round((170 + headWeight0 * 85) * fadeOut)], fxVisited);
          }
        }

        // Thin 1px curved air-warp streamlines clearing the wider solid white arrowhead
        const warpStart = baseLen * 0.5 - 4.35;
        const warpSpan = baseLen * 0.78;
        for (const side of [-1, 1]) {
          for (let ws = 0; ws < 8; ws++) {
            const wt0 = ws / 8;
            const wt1 = (ws + 1) / 8;
            const a0 = warpStart - wt0 * warpSpan;
            const a1 = warpStart - wt1 * warpSpan;
            const w0 = (1.35 + Math.sin(wt0 * Math.PI * 0.85) * 1.25) * side;
            const w1 = (1.35 + Math.sin(wt1 * Math.PI * 0.85) * 1.25) * side;
            drawProjThin1PxLine(
              fx,
              cx + dirUx * a0 + px * w0,
              cy + dirUy * a0 + py * w0,
              cx + dirUx * a1 + px * w1,
              cy + dirUy * a1 + py * w1,
              [255, 255, 255, Math.round(185 - wt0 * 90)]
            );
          }
        }

        // Thin 1px rotating wind ring wrapping around the thicker arrow shaft below the arrowhead
        const rSteps = 12;
        for (let rs = 0; rs < rSteps; rs++) {
          const th0 = (rs / rSteps) * Math.PI * 2 + (frame / 8) * Math.PI * 2;
          const th1 = ((rs + 1) / rSteps) * Math.PI * 2 + (frame / 8) * Math.PI * 2;
          const avgCos = (Math.cos(th0) + Math.cos(th1)) * 0.5;
          const x0 = cx + dirUx * (-1.1 + Math.cos(th0) * 0.45) + px * Math.sin(th0) * 2.25;
          const y0 = cy + dirUy * (-1.1 + Math.cos(th0) * 0.45) + py * Math.sin(th0) * 2.25;
          const x1 = cx + dirUx * (-1.1 + Math.cos(th1) * 0.45) + px * Math.sin(th1) * 2.25;
          const y1 = cy + dirUy * (-1.1 + Math.cos(th1) * 0.45) + py * Math.sin(th1) * 2.25;
          if (avgCos >= 0) {
            drawProjThin1PxLine(fx, x0, y0, x1, y1, [255, 255, 255, 215]);
          } else {
            drawProjThin1PxLine(bg, x0, y0, x1, y1, [226, 236, 248, 120]);
          }
        }
      } else {
        bg.line(
          tailX,
          tailY,
          tailX - dirUx * (trailLen + (frame % 2) * 1.2),
          tailY - dirUy * (trailLen + (frame % 2) * 1.2),
          trailCol
        );

        if (isPlasma) {
          // Subtle pulsing ion containment rings along the plasma laser bolt
          const ringOff = 1.6 - (frame % 4) * 1.1;
          fx.ring(
            cx + dirUx * ringOff,
            cy + dirUy * ringOff,
            1.4 + (frame % 2) * 0.25,
            1.4 + (frame % 2) * 0.25,
            0.35,
            PROJ_PAL.plasmaBright,
            true
          );
        }

        const slipOff = 1.6 + (frame % 3) * 0.35;
        const slipShift = (frame % 4) * 0.9;
        fx.blend(
          cx - dirUx * (1.5 + slipShift) + px * slipOff,
          cy - dirUy * (1.5 + slipShift) + py * slipOff,
          isZapBolt
            ? [255, 255, 255, 245]
            : isPlasma
            ? PROJ_PAL.plasmaGlow
            : isFireBolt
            ? PROJ_PAL.fireGlow
            : PROJ_PAL.windWhite
        );
        fx.blend(
          cx - dirUx * (3.2 + slipShift) - px * slipOff,
          cy - dirUy * (3.2 + slipShift) - py * slipOff,
          isZapBolt
            ? PROJ_PAL.zapGlow
            : isPlasma
            ? PROJ_PAL.plasmaCore
            : isFireBolt
            ? PROJ_PAL.goldCore
            : isBolt
            ? PROJ_PAL.goldCore
            : PROJ_PAL.windSoft
        );
      }
    }
  } else if (state === 'impact') {
    const hitX = 16 + dirUx * 2.2;
    const hitY = 16 + dirUy * 2.2;

    if (frame <= 2) {
      // Initial strike & white flash
      const shift = -2.2 + frame * 1.4;
      drawBody(16 + dirUx * shift, 16 + dirUy * shift, dirUx, dirUy, 0);
      if (frame === 1) {
        fg.applyFlash([255, 255, 255, 255], 0.88);
      }
    } else if (frame <= 4 && !isFireBolt && !isPlasma && !isZapBolt) {
      // Broken shaft stub recoil
      const stubX = hitX - dirUx * (frame === 3 ? 2.5 : 4.0);
      const stubY = hitY - dirUy * (frame === 3 ? 2.5 : 4.0);
      fg.line(
        stubX - dirUx * 2.6,
        stubY - dirUy * 2.6,
        stubX + dirUx * 1.4,
        stubY + dirUy * 1.4,
        isDagger ? PROJ_PAL.steelMid : isPiercing ? PROJ_PAL.windWhite : PROJ_PAL.woodMid
      );
    }

    // Expanding radial impact burst + directional sparks
    const burstR = 1.8 + frame * 1.35;
    const coreCol: ColorRGBA =
      frame <= 2
        ? [255, 255, 255, 245]
        : isDagger
        ? PROJ_PAL.shadowBright
        : isZapBolt
        ? PROJ_PAL.zapGlow
        : isPlasma
        ? PROJ_PAL.plasmaGlow
        : isFireBolt
        ? PROJ_PAL.fireGlow
        : isPiercing
        ? [255, 255, 255, Math.max(40, 235 - frame * 26)]
        : isBolt
        ? PROJ_PAL.goldCore
        : [253, 224, 71, Math.max(40, 235 - frame * 26)];

    if (frame >= 1 && frame <= 5) {
      fx.ring(hitX, hitY, burstR, burstR, 1.1, coreCol, true);
    }

    const sparkCol: ColorRGBA = isDagger
      ? [239, 68, 68, Math.max(30, 240 - frame * 28)]
      : isZapBolt
      ? [96, 165, 250, Math.max(35, 248 - frame * 26)]
      : isPlasma
      ? [94, 234, 212, Math.max(35, 245 - frame * 26)]
      : isFireBolt
      ? [249, 115, 22, Math.max(35, 245 - frame * 26)]
      : isPiercing
      ? [226, 236, 248, Math.max(30, 240 - frame * 28)]
      : [251, 191, 36, Math.max(30, 240 - frame * 28)];

    const rayAngles = [-0.9, -0.35, 0.35, 0.9, Math.PI - 0.5, Math.PI + 0.5];
    const spread = 2.0 + frame * 1.45;
    for (const da of rayAngles) {
      const a = rad + da;
      const rx = hitX + Math.cos(a) * spread;
      const ry = hitY + Math.sin(a) * spread;
      fx.blend(rx, ry, sparkCol);
      if (frame >= 1 && frame <= 4) {
        fx.blend(hitX + Math.cos(a) * (spread - 1.2), hitY + Math.sin(a) * (spread - 1.2), coreCol);
      }
    }
  } else {
    // DEFLECT: bounces backward off barrier with cyan & gold shield sparks
    const hitX = 16 + dirUx * 2.5;
    const hitY = 16 + dirUy * 2.5;

    if (frame === 0) {
      drawBody(16, 16, dirUx, dirUy);
    } else {
      const backDist = frame * 1.35;
      const bounceAngle = rad + Math.PI + (frame - 1) * 0.65;
      const bx = 16 - dirUx * backDist + px * Math.sin(frame * 0.7) * 2.2;
      const by = 16 - dirUy * backDist + py * Math.sin(frame * 0.7) * 2.2;
      drawBody(bx, by, Math.cos(bounceAngle), Math.sin(bounceAngle));
      if (frame === 1) {
        fg.applyFlash([214, 244, 255, 255], 0.85);
      }
      if (frame >= 5) {
        fg.scaleAlpha(Math.max(0.25, 1 - (frame - 4) * 0.2));
      }
    }

    // Cyan barrier crescent & gold deflection sparks at point of impact
    if (frame <= 4) {
      const arcR = 4.5 + frame * 0.6;
      for (let i = -4; i <= 4; i++) {
        const a = rad + i * 0.22;
        fx.blend(
          hitX + Math.cos(a) * arcR * 0.4,
          hitY + Math.sin(a) * arcR * 0.4,
          frame <= 1 ? PROJ_PAL.cyanHi : PROJ_PAL.cyanRim
        );
      }
    }
    const deflectSpread = 1.6 + frame * 1.35;
    for (const da of [-1.25, -0.75, 0.75, 1.25]) {
      const a = rad + Math.PI + da;
      fx.blend(
        hitX + Math.cos(a) * deflectSpread,
        hitY + Math.sin(a) * deflectSpread,
        frame % 2 === 0 ? PROJ_PAL.goldCore : PROJ_PAL.cyanHi
      );
    }
  }

  if (!isPiercing) {
    fg.outline(PROJ_PAL.outline);
  }

  const out = bg.toCanvas();
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.drawImage(fg.toCanvas(), 0, 0);
    ctx.drawImage(fx.toCanvas(), 0, 0);
  }
  return out;
}

const spriteCache = new Map<string, HTMLCanvasElement>();

function drawCachedProjectile(
  kind:
    | 'archer_arrow'
    | 'piercing_arrow'
    | 'tower_bolt'
    | 'shadow_dagger'
    | 'fire_bolt'
    | 'plasma_laser'
    | 'lightning_bolt',
  dir: Direction8,
  state: ProjectileAnimState,
  frame: number
): HTMLCanvasElement {
  const f = ((frame % 8) + 8) % 8;
  const key = `v2_${kind}_${dir}_${state}_${f}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;
  const out = drawProjectileSprite(kind, dir, state, f);
  spriteCache.set(key, out);
  return out;
}

export const PROJECTILES: ProjectileDef[] = [
  {
    id: 'archer_arrow',
    name: 'Cream-Feathered Arrow',
    sourceUnit: 'Elven Archer',
    abilityName: 'Longbow Shot',
    behavior: 'Single Target',
    speedPxPerSec: 380,
    rangeHexes: 4,
    damage: 64,
    cellW: PROJECTILE_SIZE,
    cellH: PROJECTILE_SIZE,
    framesPerAnim: 8,
    primaryColor: '#d97706',
    accentColor: '#fef3c7',
    description:
      'Standard wooden longbow arrow with cream-feathered fletching and a forged steel broadhead tip.',
    designSpecs: [
      '64×64 native cell with crisp 2px #161922 dark outline',
      'Warm orange-brown wooden shaft with top bevel highlight',
      'Double-vane cream fletching feathers that flutter in flight',
      'Forged steel broadhead with bright edge highlight & shield-deflect ricochet',
    ],
    drawFn: (dir, state, frame) => drawCachedProjectile('archer_arrow', dir, state, frame),
  },
  {
    id: 'piercing_arrow',
    name: 'Air-Piercing Arrow',
    sourceUnit: 'Elven Archer',
    abilityName: 'Tri-Piercing Volley',
    behavior: 'Piercing Line',
    speedPxPerSec: 410,
    rangeHexes: 5,
    damage: 105,
    cellW: PROJECTILE_SIZE,
    cellH: PROJECTILE_SIZE,
    framesPerAnim: 8,
    primaryColor: '#ffffff',
    accentColor: '#e2e8f0',
    description:
      'Pure white air-piercing arrow fired in a narrow 3-arrow fan during Tri-Piercing Volley, leaving crisp white slipstream streaks.',
    designSpecs: [
      'Pure white razor-sharp spearhead, slim shaft, and swept fletching with minimal shading',
      'Clean white wind slipstream wake with subtle cool-white bevel contrast',
      'Pierces through multiple frontline enemies along its trajectory',
      'Crisp white launch glint and expanding air-burst ring on impact',
    ],
    drawFn: (dir, state, frame) => drawCachedProjectile('piercing_arrow', dir, state, frame),
  },
  {
    id: 'tower_bolt',
    name: 'Aegis Test Bolt',
    sourceUnit: 'Arena Deflection',
    abilityName: 'Shield Test Volley',
    behavior: 'Deflectable Bolt',
    speedPxPerSec: 380,
    rangeHexes: 6,
    damage: 70,
    cellW: PROJECTILE_SIZE,
    cellH: PROJECTILE_SIZE,
    framesPerAnim: 8,
    primaryColor: '#fbbf24',
    accentColor: '#38bdf8',
    description:
      'Heavy amber-gold energy bolt used to test Knight barrier absorption and frontal projectile deflection.',
    designSpecs: [
      'Thick brass-collared shaft with bright amber-gold crystal core',
      'Glowing golden-white tip for instant readability across hex tiles',
      'Triggers cyan-gold shield spark spray when deflected by Royal Knight',
      'Balanced 64×64 silhouette matching arena combat scale',
    ],
    drawFn: (dir, state, frame) => drawCachedProjectile('tower_bolt', dir, state, frame),
  },
  {
    id: 'shadow_dagger',
    name: 'Shadow Throwing Dagger',
    sourceUnit: 'Shadow Assassin',
    abilityName: 'Phantom Kunai',
    behavior: 'Spinning Kunai',
    speedPxPerSec: 430,
    rangeHexes: 3,
    damage: 74,
    cellW: PROJECTILE_SIZE,
    cellH: PROJECTILE_SIZE,
    framesPerAnim: 8,
    primaryColor: '#e2e8f0',
    accentColor: '#ef4444',
    description:
      'Spinning silver rogue dagger trailing a crimson silk ribbon and dark-indigo Vanish smoke wisps.',
    designSpecs: [
      'Charcoal-navy wrapped hilt with trailing crimson silk tassel',
      'Double-edged silver blade with signature crimson edge glint',
      '360° aerodynamic spin across all 8 flight frames',
      'Indigo shadow-smoke wake and crimson-violet strike burst on impact',
    ],
    drawFn: (dir, state, frame) => drawCachedProjectile('shadow_dagger', dir, state, frame),
  },
  {
    id: 'fire_bolt',
    name: 'Fire Bolt',
    sourceUnit: 'Arcane Mage',
    abilityName: 'Fire Bolt',
    behavior: 'AoE Ember Bolt',
    speedPxPerSec: 360,
    rangeHexes: 3,
    damage: 58,
    cellW: PROJECTILE_SIZE,
    cellH: PROJECTILE_SIZE,
    framesPerAnim: 8,
    primaryColor: '#f97316',
    accentColor: '#fde047',
    description:
      'Blazing fireball bolt launched with a crisp staff flick from the Mage orb, splashing Fiery Cascade flames to nearby hexes.',
    designSpecs: [
      'Blazing amber-orange fireball head with radiant white-hot core',
      'Multi-tongue flickering flame tail dancing across 8 flight frames',
      'Ignites a fiery impact burst and spreads Fiery Cascade embers to adjacent hexes',
      'Balanced 64×64 silhouette calibrated to Arcane Mage range 3 combat',
    ],
    drawFn: (dir, state, frame) => drawCachedProjectile('fire_bolt', dir, state, frame),
  },
  {
    id: 'plasma_laser',
    name: 'Plasma Laser Bolt',
    sourceUnit: '==>',
    abilityName: 'Plasma Focus Shot',
    behavior: 'Single Target',
    speedPxPerSec: 440,
    rangeHexes: 4,
    damage: 64,
    cellW: PROJECTILE_SIZE,
    cellH: PROJECTILE_SIZE,
    framesPerAnim: 8,
    primaryColor: '#2dd4bf',
    accentColor: '#e0fffe',
    description:
      'High-velocity teal-cyan plasma laser bolt discharged from ==>\'s chevron muzzle lens with a razor-sharp white-hot core and pulsing ion rings.',
    designSpecs: [
      '64×64 native cell with crisp white-hot core inside a glowing #2dd4bf cyan plasma jacket',
      'Clean tapered spearhead laser tip with pulsing ion rings trailing in flight',
      'Muzzle ring flash on launch and teal-white plasma burst upon target impact',
      'Ricochets with cyan-gold shield sparks when deflected by front-row barriers',
    ],
    drawFn: (dir, state, frame) => drawCachedProjectile('plasma_laser', dir, state, frame),
  },
  {
    id: 'lightning_bolt',
    name: 'Drone Lightning Bolt',
    sourceUnit: 'Z4P',
    abilityName: 'Twin Drone Arc Shot',
    behavior: 'Chain Lightning Bolt',
    speedPxPerSec: 420,
    rangeHexes: 3,
    damage: 38,
    cellW: PROJECTILE_SIZE,
    cellH: PROJECTILE_SIZE,
    framesPerAnim: 8,
    primaryColor: '#22d3ee',
    accentColor: '#ffffff',
    description:
      'S-curved spiked white-and-cyan lightning bolt fired alternately from Z4P\'s left and right floating diamond drones to trigger Chain Lightning on impact.',
    designSpecs: [
      '64×64 native cell with spiked chiseled elbows and variable-width white lightning core',
      'Tight electric-cyan (#22d3ee / #06b6d4) bloom, hairline spiderweb sub-arcs, and needle-tip motes',
      'Lens discharge ring on launch and multi-prong cyan-white spark burst on target impact',
      'Ricochets with cyan-gold shield sparks when intercepted by barrier shields',
    ],
    drawFn: (dir, state, frame) => drawCachedProjectile('lightning_bolt', dir, state, frame),
  },
];

export function makeProjectile8DirectionSheet(
  proj: ProjectileDef,
  state: ProjectileAnimState = 'flight'
): HTMLCanvasElement {
  const directions: Direction8[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const cellW = proj.cellW;
  const cellH = proj.cellH;
  const cols = proj.framesPerAnim;
  const sheet = document.createElement('canvas');
  sheet.width = cellW * cols;
  sheet.height = cellH * directions.length;
  const ctx = sheet.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    directions.forEach((dir, row) => {
      for (let frame = 0; frame < cols; frame++) {
        const frameCanvas = proj.drawFn(dir, state, frame);
        ctx.drawImage(frameCanvas, frame * cellW, row * cellH);
      }
    });
  }
  return sheet;
}
