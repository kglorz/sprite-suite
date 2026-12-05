/**
 * Unit Status Effects Engine (100x100 Native Pixel Art + 8-Frame Layered BG/FG Overlays)
 * Layered behind-unit (bg) and in-front-of-unit (fg) status overlays scaled identically to units (SPRITE_SIZE = 100).
 */
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid } from './pixel';

export const STATUS_SIZE = SPRITE_SIZE;

export type StatusEffectKind = 'frozen' | 'paralyzed';

export interface StatusEffectLayerSprites {
  bg: HTMLCanvasElement;
  fg: HTMLCanvasElement;
}

export interface StatusEffectDef {
  id: string;
  name: string;
  category: 'status';
  effectKind: StatusEffectKind;
  sourceUnitId: 'mage' | 'z4p';
  sourceUnitName: string;
  abilityName: string;
  trigger: string;
  targetDescription: string;
  framesPerAnim: number;
  cellW: number;
  cellH: number;
  summary: string;
  designSpecs: string[];
  frameLabels: string[];
  drawLayeredFn: (frame: number) => StatusEffectLayerSprites;
  drawFn: (frame: number) => HTMLCanvasElement;
}

const ICE_PAL = {
  rimDeep: [2, 132, 199, 222] as ColorRGBA,
  rimMid: [125, 211, 252, 232] as ColorRGBA,
  rimHi: [240, 249, 255, 248] as ColorRGBA,
  bgDeep: [14, 165, 233, 86] as ColorRGBA,
  bgSoft: [56, 189, 248, 66] as ColorRGBA,
  bgRidge: [186, 230, 253, 138] as ColorRGBA,
  fgGlassCenter: [125, 211, 252, 56] as ColorRGBA,
  fgGlassLeft: [224, 242, 254, 92] as ColorRGBA,
  fgGlassRight: [14, 165, 233, 84] as ColorRGBA,
  fgFrostBase: [186, 230, 253, 112] as ColorRGBA,
  glintWhite: [255, 255, 255, 238] as ColorRGBA,
  glintCyan: [186, 230, 253, 190] as ColorRGBA,
  floorFrost: [56, 189, 248, 72] as ColorRGBA,
  floorFrostRim: [186, 230, 253, 115] as ColorRGBA,
  outlineDark: [12, 74, 110, 220] as ColorRGBA,
};

const PARALYZE_PAL = {
  auraDeep: [8, 145, 178, 148] as ColorRGBA,   // #0891b2
  auraMid: [6, 182, 212, 200] as ColorRGBA,    // #06b6d4
  boltCyan: [34, 211, 238, 240] as ColorRGBA,  // #22d3ee
  boltHi: [103, 232, 249, 248] as ColorRGBA,   // #67e8f9
  webArc: [56, 189, 248, 224] as ColorRGBA,    // #38bdf8 spiderweb bridge
  boltWhite: [255, 255, 255, 255] as ColorRGBA,
  groundGlow: [34, 211, 238, 92] as ColorRGBA,
};

const frozenLayerCache = new Map<number, StatusEffectLayerSprites>();
const frozenCombinedCache = new Map<number, HTMLCanvasElement>();

function getIceBlockHorizontalBounds(y: number): [number, number] | null {
  // Faceted crystal-block silhouette spanning blueprint y = 3..29 around a unit
  if (y < 3 || y > 29) return null;
  if (y < 4) return [12.0, 20.0];
  if (y < 6) {
    const t = (y - 4) / 2;
    return [12.0 - t * 4.2, 20.0 + t * 4.2];
  }
  if (y < 8) {
    const t = (y - 6) / 2;
    return [7.8 - t * 1.6, 24.2 + t * 1.6];
  }
  if (y <= 26) {
    return [6.2, 25.8];
  }
  const t = (y - 26) / 3;
  return [6.2 + t * 1.6, 25.8 - t * 1.6];
}

/**
 * Frozen Status Effect (8 frames, 100x100 native):
 * Translucent faceted block of ice encasing the unit (bg behind unit, fg translucent glass + bevels in front).
 */
export function drawFrozenStatusSprites(rawFrame: number): StatusEffectLayerSprites {
  const frame = ((rawFrame % 8) + 8) % 8;
  const cached = frozenLayerCache.get(frame);
  if (cached) return cached;

  const bg = new ScaledPixelGrid(STATUS_SIZE, STATUS_SIZE);
  const fg = new ScaledPixelGrid(STATUS_SIZE, STATUS_SIZE);

  // 1. Background frost pool & translucent back-wall ice prism behind the unit
  bg.ellipse(16, 28.4, 11.4, 2.8, ICE_PAL.floorFrost, true);
  bg.ring(16, 28.4, 11.4, 2.8, 0.7, ICE_PAL.floorFrostRim, true);

  for (let y = 3; y <= 29; y += 0.32) {
    const span = getIceBlockHorizontalBounds(y);
    if (!span) continue;
    const [xL, xR] = span;
    for (let x = xL; x <= xR; x += 0.32) {
      const col = x < 15.5 ? ICE_PAL.bgSoft : ICE_PAL.bgDeep;
      bg.set(x, y, col);
    }
  }

  // Internal back-wall faceted prism lines visible behind the encased unit
  bg.line(12.2, 4.2, 11.2, 26.5, ICE_PAL.bgRidge);
  bg.line(20.0, 4.2, 21.2, 26.5, ICE_PAL.bgRidge);
  bg.line(7.8, 7.0, 24.2, 12.2, ICE_PAL.bgRidge);

  // 2. Foreground translucent ice block facets & specular sheen over the unit
  const glintShift = (frame / 8) * 32 - 8;
  for (let y = 3; y <= 29; y += 0.32) {
    const span = getIceBlockHorizontalBounds(y);
    if (!span) continue;
    const [xL, xR] = span;
    const isTopBevel = y < 7.2;
    const isBottomFrost = y > 24.6;
    for (let x = xL; x <= xR; x += 0.32) {
      // Sweeping diagonal frost highlight band
      const diagCoord = (x - 6) * 0.8 + (y - 4) * 0.65;
      const inGlint = Math.abs(diagCoord - glintShift) < 1.35 && y > 5 && y < 26;

      let col: ColorRGBA;
      if (inGlint) {
        col = [240, 249, 255, 112];
      } else if (isTopBevel) {
        col = x < 16.5 ? ICE_PAL.fgGlassLeft : ICE_PAL.fgGlassCenter;
      } else if (isBottomFrost) {
        col = ICE_PAL.fgFrostBase;
      } else if (x < xL + 2.4) {
        col = ICE_PAL.fgGlassLeft;
      } else if (x > xR - 2.6) {
        col = ICE_PAL.fgGlassRight;
      } else {
        col = ICE_PAL.fgGlassCenter;
      }
      fg.set(x, y, col);
    }
  }

  // Crisp bevel facet lines & sharp polygonal crystal border on fg
  const outlinePts: Array<[number, number, number, number, ColorRGBA]> = [
    [12.0, 3.2, 20.0, 3.2, ICE_PAL.rimHi],
    [12.0, 3.2, 7.8, 6.0, ICE_PAL.rimHi],
    [7.8, 6.0, 6.2, 8.0, ICE_PAL.rimHi],
    [6.2, 8.0, 6.2, 26.0, ICE_PAL.rimMid],
    [6.2, 26.0, 7.8, 28.8, ICE_PAL.outlineDark],
    [7.8, 28.8, 24.2, 28.8, ICE_PAL.outlineDark],
    [24.2, 28.8, 25.8, 26.0, ICE_PAL.rimDeep],
    [25.8, 26.0, 25.8, 8.0, ICE_PAL.rimDeep],
    [25.8, 8.0, 24.2, 6.0, ICE_PAL.rimMid],
    [24.2, 6.0, 20.0, 3.2, ICE_PAL.rimMid],
  ];
  for (const [x0, y0, x1, y1, col] of outlinePts) {
    fg.line(x0, y0, x1, y1, col);
    fg.line(x0, y0 + 0.35, x1, y1 + 0.35, col);
  }

  // Front facet crease lines defining 3D chamfered crystal planes
  fg.line(8.2, 7.5, 23.8, 7.5, ICE_PAL.rimMid);
  fg.line(9.0, 7.8, 8.4, 25.8, ICE_PAL.rimHi);
  fg.line(23.0, 7.8, 23.6, 25.8, ICE_PAL.rimDeep);
  fg.line(8.4, 25.8, 23.6, 25.8, ICE_PAL.rimMid);

  // Sharp jagged ice fracture cracks on upper-right & lower-left glass pane
  fg.line(18.5, 8.2, 21.8, 11.2, ICE_PAL.glintCyan);
  fg.line(21.8, 11.2, 20.2, 13.5, ICE_PAL.glintWhite);
  fg.line(7.2, 18.6, 10.4, 21.2, ICE_PAL.glintCyan);
  fg.line(10.4, 21.2, 8.8, 23.4, ICE_PAL.glintWhite);

  // Corner ice-shard spurs jutting from base
  fg.line(6.2, 26.2, 4.4, 28.2, ICE_PAL.rimMid);
  fg.line(4.4, 28.2, 6.8, 28.6, ICE_PAL.outlineDark);
  fg.line(25.8, 25.8, 27.6, 28.0, ICE_PAL.rimDeep);
  fg.line(27.6, 28.0, 25.0, 28.5, ICE_PAL.outlineDark);

  // Subtle floating frost sparkles pulsing outside the crystal block
  const sparklePhase = frame % 4;
  const sparkles: Array<[number, number]> = [
    [5.0, 10.5 - sparklePhase * 0.4],
    [27.0, 13.5 + (sparklePhase % 2) * 0.6],
    [15.8, 2.0 + (sparklePhase === 1 || sparklePhase === 2 ? -0.4 : 0)],
  ];
  sparkles.forEach(([sx, sy], idx) => {
    const bright = (frame + idx) % 2 === 0;
    fg.set(sx, sy, bright ? ICE_PAL.glintWhite : ICE_PAL.glintCyan);
    if (bright) {
      fg.set(sx - 0.5, sy, ICE_PAL.glintCyan);
      fg.set(sx + 0.5, sy, ICE_PAL.glintCyan);
    }
  });

  const result = { bg: bg.toCanvas(), fg: fg.toCanvas() };
  frozenLayerCache.set(frame, result);
  return result;
}

const paralyzedLayerCache = new Map<number, StatusEffectLayerSprites>();
const paralyzedCombinedCache = new Map<number, HTMLCanvasElement>();

/**
 * Paralyzed Status Effect (8 frames, 100x100 native):
 * Crackling 3D electric lightning ring surrounding the unit (bg behind torso, fg in front of torso).
 */
export function drawParalyzedStatusSprites(rawFrame: number): StatusEffectLayerSprites {
  const frame = ((rawFrame % 8) + 8) % 8;
  const cached = paralyzedLayerCache.get(frame);
  if (cached) return cached;

  const bg = new ScaledPixelGrid(STATUS_SIZE, STATUS_SIZE);
  const fg = new ScaledPixelGrid(STATUS_SIZE, STATUS_SIZE);

  const cx = 16.0;
  const cy = 17.5 + (frame % 2 === 1 ? -0.35 : 0.2);
  const rx = 11.8;
  const ry = 4.6;
  const tilt = 0.14 * (frame % 4 < 2 ? 1 : -1); // Subtle alternating tilt wobble
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const rotOffset = (frame / 8) * Math.PI * 2;

  // Faint ground static reflection ring behind feet
  bg.ring(16, 27.6, 10.4, 2.6, 0.7, PARALYZE_PAL.groundGlow, true);

  // Sample closed 3D ring perimeter and split depth at sin(a) < 0 (bg) vs sin(a) >= 0 (fg)
  const steps = 112;
  const getRingPt = (a: number, radiusScale = 1, jagAmp = 0.85) => {
    const wave =
      Math.sin(a * 7 + rotOffset * 2) * jagAmp * 0.55 +
      Math.cos(a * 11 - rotOffset * 3) * jagAmp * 0.45;
    const lx = Math.cos(a) * (rx * radiusScale + wave);
    const ly = Math.sin(a) * (ry * radiusScale + wave * 0.45);
    return {
      x: cx + lx * cosT - ly * sinT,
      y: cy + lx * sinT + ly * cosT,
      isFront: Math.sin(a) >= -0.05,
    };
  };

  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * Math.PI * 2;
    const a1 = ((i + 1) / steps) * Math.PI * 2;
    const p0 = getRingPt(a0, 1.0, 0.95);
    const p1 = getRingPt(a1, 1.0, 0.95);
    const target = p0.isFront ? fg : bg;

    // Luminous electric-cyan outer bloom wrapping pure white core
    target.blend(p0.x, p0.y - 0.72, PARALYZE_PAL.auraDeep);
    target.blend(p0.x, p0.y + 0.72, PARALYZE_PAL.auraDeep);
    target.blend(p0.x, p0.y - 0.36, PARALYZE_PAL.auraMid);
    target.blend(p0.x, p0.y + 0.36, PARALYZE_PAL.auraMid);
    target.line(p0.x, p0.y, p1.x, p1.y, PARALYZE_PAL.boltCyan);

    if ((i + frame) % 3 !== 0) {
      target.blend(p0.x, p0.y, PARALYZE_PAL.boltHi);
    }
    if ((i + frame * 2) % 3 === 0 || (i + frame) % 4 === 0) {
      target.line(p0.x, p0.y, p1.x, p1.y, PARALYZE_PAL.boltWhite);
    }

    // Chiseled triangular elbow spurs & spiderweb chord arcs along sharp ring kinks
    if ((i + frame * 3) % 14 === 0) {
      const spurDir = i % 2 === 0 ? 1.55 : -1.35;
      const sx = p0.x + Math.cos(a0) * spurDir;
      const sy = p0.y + Math.sin(a0) * spurDir * 0.58 - 0.65;
      target.line(p0.x, p0.y, sx, sy, PARALYZE_PAL.boltCyan);
      target.line(p0.x, p0.y, (p0.x + sx) * 0.5, (p0.y + sy) * 0.5, PARALYZE_PAL.boltWhite);
      const pChord = getRingPt(a0 + 0.28, 0.94, 0.45);
      target.line(p0.x, p0.y, pChord.x, pChord.y, PARALYZE_PAL.webArc);
    }
  }

  // Secondary thinner crackling outer spiderweb halo
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    if ((i + frame * 3) % 5 >= 3) continue;
    const p0 = getRingPt(a, 1.09, 1.2);
    const p1 = getRingPt(a + 0.12, 1.03, 1.2);
    const target = p0.isFront ? fg : bg;
    target.line(p0.x, p0.y, p1.x, p1.y, PARALYZE_PAL.webArc);
  }

  // 3 orbiting high-voltage nodes snapping chiseled spiked whip forks upward & outward
  for (let n = 0; n < 3; n++) {
    const nodeAng = rotOffset + (n * Math.PI * 2) / 3;
    const pt = getRingPt(nodeAng, 1.0, 0.35);
    const target = pt.isFront ? fg : bg;
    target.rect(pt.x - 0.85, pt.y - 0.85, 1.8, 1.8, PARALYZE_PAL.auraMid);
    target.set(pt.x, pt.y, PARALYZE_PAL.boltWhite);

    const dirSign = pt.x >= cx ? 1 : -1;
    const midY = pt.y - 1.25;
    const spikeY = pt.y - (2.6 + ((frame + n) % 2) * 1.0);
    target.line(pt.x, pt.y, pt.x + dirSign * 1.65, midY, PARALYZE_PAL.boltCyan);
    target.line(pt.x, pt.y, pt.x + dirSign * 1.35, midY, PARALYZE_PAL.boltWhite);
    target.line(
      pt.x + dirSign * 1.35,
      midY,
      pt.x + dirSign * 0.25,
      spikeY,
      PARALYZE_PAL.boltWhite
    );
    // Hairline inner spiderweb tendril across the elbow
    target.line(pt.x, pt.y, pt.x + dirSign * 0.35, spikeY * 0.5 + pt.y * 0.5, PARALYZE_PAL.webArc);
  }

  // Quick upper-shoulder spiked whip arc + subtle static motes
  if (frame % 2 === 0) {
    fg.line(10.2, 9.4, 8.1, 7.6, PARALYZE_PAL.boltCyan);
    fg.line(8.1, 7.6, 9.7, 5.8, PARALYZE_PAL.boltWhite);
    fg.blend(7.4, 27.2, PARALYZE_PAL.boltHi);
    fg.blend(24.5, 28.0, PARALYZE_PAL.boltWhite);
  } else {
    fg.line(21.8, 9.6, 23.9, 7.8, PARALYZE_PAL.boltCyan);
    fg.line(23.9, 7.8, 22.3, 6.0, PARALYZE_PAL.boltWhite);
    fg.blend(8.6, 28.2, PARALYZE_PAL.boltWhite);
    fg.blend(23.2, 27.0, PARALYZE_PAL.boltHi);
  }

  const result = { bg: bg.toCanvas(), fg: fg.toCanvas() };
  paralyzedLayerCache.set(frame, result);
  return result;
}

export function getStatusEffectLayeredSprites(
  kind: StatusEffectKind,
  rawFrame: number
): StatusEffectLayerSprites {
  return kind === 'frozen'
    ? drawFrozenStatusSprites(rawFrame)
    : drawParalyzedStatusSprites(rawFrame);
}

function combineLayers(layers: StatusEffectLayerSprites): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = STATUS_SIZE;
  out.height = STATUS_SIZE;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(layers.bg, 0, 0);
    ctx.drawImage(layers.fg, 0, 0);
  }
  return out;
}

export function drawFrozenStatusCombined(rawFrame: number): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const cached = frozenCombinedCache.get(frame);
  if (cached) return cached;
  const c = combineLayers(drawFrozenStatusSprites(frame));
  frozenCombinedCache.set(frame, c);
  return c;
}

export function drawParalyzedStatusCombined(rawFrame: number): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const cached = paralyzedCombinedCache.get(frame);
  if (cached) return cached;
  const c = combineLayers(drawParalyzedStatusSprites(frame));
  paralyzedCombinedCache.set(frame, c);
  return c;
}

export const STATUS_EFFECTS: StatusEffectDef[] = [
  {
    id: 'frozen_status',
    name: 'Frozen Ice Block',
    category: 'status',
    effectKind: 'frozen',
    sourceUnitId: 'mage',
    sourceUnitName: 'Arcane Mage',
    abilityName: 'Glacial Nova (Super)',
    trigger: 'Enemy Hit by Glacial Nova',
    targetDescription: 'Encases Affected Enemy Unit',
    framesPerAnim: 8,
    cellW: STATUS_SIZE,
    cellH: STATUS_SIZE,
    summary:
      'Translucent faceted ice crystal block that encases enemies hit by Arcane Mage’s Glacial Nova, splitting into back frost walls and front specular ice panes so the frozen unit remains visible inside.',
    designSpecs: [
      '100×100 unit-aligned BG/FG layered sprite overlay matching 1:1 unit bounds',
      'Translucent cyan-white front glass facets keep the encased unit silhouette readable',
      'Beveled 3D crystal ridges, jagged fracture lines, and ground frost base',
      '8-frame sweeping diagonal specular frost glint & drifting ice sparkles',
    ],
    frameLabels: [
      'Encase Glint 1',
      'Frost Sweep 2',
      'Prism Sheen 3',
      'Crack Spark 4',
      'Glint Peak 5',
      'Ice Shimmer 6',
      'Crystal Fade 7',
      'Frost Cycle 8',
    ],
    drawLayeredFn: (frame) => drawFrozenStatusSprites(frame),
    drawFn: (frame) => drawFrozenStatusCombined(frame),
  },
  {
    id: 'paralyzed_status',
    name: 'Paralyzed Lightning Ring',
    category: 'status',
    effectKind: 'paralyzed',
    sourceUnitId: 'z4p',
    sourceUnitName: 'Z4P',
    abilityName: 'Thunder Signal (Super)',
    trigger: 'Enemy Hit by Thunder Signal',
    targetDescription: 'Surrounds Paralyzed Enemy Unit',
    framesPerAnim: 8,
    cellW: STATUS_SIZE,
    cellH: STATUS_SIZE,
    summary:
      'High-voltage 3D lightning ring that surrounds enemies hit by Z4P’s Thunder Signal, looping behind and in front of the unit with orbiting electric nodes and crackling static arcs.',
    designSpecs: [
      '100×100 unit-aligned BG/FG depth-split electric ring wrapping around unit torso',
      'Jagged pure-white (#ffffff) spiked lightning filament wrapped in electric-cyan (#22d3ee) bloom',
      '3 orbiting voltage nodes snapping spiked arcs & spiderweb sub-tendrils around the perimeter',
      '8-frame high-frequency surge loop with shoulder static flicks & base motes',
    ],
    frameLabels: [
      'Surge Loop 1',
      'Tilt Snap 2',
      'Arc Spike 3',
      'Orbit Charge 4',
      'Surge Loop 5',
      'Tilt Snap 6',
      'Arc Spike 7',
      'Static Discharge 8',
    ],
    drawLayeredFn: (frame) => drawParalyzedStatusSprites(frame),
    drawFn: (frame) => drawParalyzedStatusCombined(frame),
  },
];

export function makeStatusEffectSheet(effect: StatusEffectDef): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = effect.cellW * effect.framesPerAnim;
  sheet.height = effect.cellH;
  const ctx = sheet.getContext('2d');
  if (!ctx) return sheet;
  ctx.imageSmoothingEnabled = false;

  for (let f = 0; f < effect.framesPerAnim; f++) {
    const cell = effect.drawFn(f);
    ctx.drawImage(cell, f * effect.cellW, 0);
  }
  return sheet;
}
