/**
 * Unit Callout Effects Engine (36x32 Native Pixel Art + 8-Frame Sequences)
 * Compact, sharp, white comic-style cloud callouts with a slanted arrow pointing to a unit's head.
 */
import { ColorRGBA, PixelGrid, hex } from './pixel';

export const CALLOUT_W = 36;
export const CALLOUT_H = 32;

// Pixel inside the 36x32 frame where the slanted arrow tip points (aimed at unit's head)
export const CALLOUT_TIP_ANCHOR = { x: 4, y: 26 };

export type CalloutEffectKind = 'taunted' | 'angry' | 'stunned';

export interface CalloutEffectDef {
  id: string;
  name: string;
  category: 'callout';
  effectKind: CalloutEffectKind;
  sourceUnitId: 'knight' | 'barbarian' | 'rzr' | 'mage';
  sourceUnitName: string;
  abilityName: string;
  trigger: string;
  targetDescription: string;
  anchor: { x: number; y: number };
  framesPerAnim: number;
  cellW: number;
  cellH: number;
  summary: string;
  designSpecs: string[];
  frameLabels: string[];
  drawFn: (frame: number) => HTMLCanvasElement;
}

const CALLOUT_PAL = {
  outline: hex('#161922'),
  white: hex('#ffffff'),
  whiteSoft: hex('#f8fafc'),
  shade: hex('#cbd5e1'),
  redBright: hex('#ff3b3b'),
  redCore: hex('#ef4444'),
  redDeep: hex('#b91c1c'),
  redGlint: hex('#fca5a5'),
  goldCore: hex('#fde047'),
  goldMid: hex('#f59e0b'),
  goldTrail: hex('#fef08a'),
  goldDim: hex('#d97706'),
};

function fillSharpTriangle(
  grid: PixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  col: ColorRGBA
): void {
  const minX = Math.floor(Math.min(x0, x1, x2));
  const maxX = Math.ceil(Math.max(x0, x1, x2));
  const minY = Math.floor(Math.min(y0, y1, y2));
  const maxY = Math.ceil(Math.max(y0, y1, y2));

  const edge = (ax: number, ay: number, bx: number, by: number, px: number, py: number) =>
    (px - ax) * (by - ay) - (py - ay) * (bx - ax);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const w0 = edge(x0, y0, x1, y1, x, y);
      const w1 = edge(x1, y1, x2, y2, x, y);
      const w2 = edge(x2, y2, x0, y0, x, y);
      const hasNeg = w0 < 0 || w1 < 0 || w2 < 0;
      const hasPos = w0 > 0 || w1 > 0 || w2 > 0;
      if (!(hasNeg && hasPos)) {
        grid.set(x, y, col);
      }
    }
  }
}

function drawSharpCloudWithSlantedArrow(
  grid: PixelGrid,
  ox: number,
  oy: number,
  variant: 'taunted' | 'angry',
  compact = false
): void {
  const w = CALLOUT_PAL.white;

  // Sharp scalloped cloud lobes (pure white interior; 1px outline applied afterward)
  if (variant === 'taunted') {
    // Upper peak & crisp flanking cloud lobes
    grid.rect(16 + ox, 3 + oy + (compact ? 1 : 0), 8, 3, w);
    grid.rect(14 + ox, 4 + oy + (compact ? 1 : 0), 12, 3, w);
    grid.rect(11 + ox, 6 + oy, 18, 8, w);
    grid.rect(9 + ox, 8 + oy, 22, 5, w);
    // Sharp outer corner points so cloud edges read crisp, never blobby
    grid.set(8 + ox, 10 + oy, w);
    grid.set(8 + ox, 11 + oy, w);
    grid.set(31 + ox, 9 + oy, w);
    grid.set(31 + ox, 10 + oy, w);
    // Crisp scalloped bottom lobes
    grid.rect(11 + ox, 14 + oy, 6, 2, w);
    grid.rect(17 + ox, 14 + oy, 7, 3 - (compact ? 1 : 0), w);
    grid.rect(24 + ox, 14 + oy, 5, 2, w);
  } else {
    // Angry cloud: slightly taller spiked/scalloped crown giving breathing room for rotated anger mark
    grid.rect(16 + ox, 2 + oy + (compact ? 1 : 0), 8, 3, w);
    grid.set(19 + ox, 1 + oy + (compact ? 1 : 0), w);
    grid.set(20 + ox, 1 + oy + (compact ? 1 : 0), w);
    grid.rect(12 + ox, 4 + oy, 16, 3, w);
    grid.rect(10 + ox, 6 + oy, 20, 8, w);
    grid.rect(8 + ox, 8 + oy, 24, 5, w);
    // Sharp side spikes
    grid.set(7 + ox, 9 + oy, w);
    grid.set(32 + ox, 9 + oy, w);
    grid.set(10 + ox, 5 + oy, w);
    grid.set(29 + ox, 5 + oy, w);
    // Crisp scalloped bottom base
    grid.rect(11 + ox, 14 + oy, 6, 2, w);
    grid.rect(17 + ox, 14 + oy, 7, 3 - (compact ? 1 : 0), w);
    grid.rect(24 + ox, 14 + oy, 5, 2, w);
  }

  // Sharp slanted arrow pointing diagonally down-left toward the unit's head (tip near 5, 25)
  fillSharpTriangle(
    grid,
    12 + ox,
    15 + oy,
    17 + ox,
    15 + oy,
    5,
    25,
    w
  );

  // Subtle 1px cool rim along bottom cloud edge before outlining for crisp depth
  for (let x = 11 + ox; x <= 28 + ox; x++) {
    const yy = x >= 17 + ox && x <= 23 + ox ? 16 + oy - (compact ? 1 : 0) : 15 + oy;
    if (x > 16 + ox || x < 12 + ox) {
      grid.set(x, yy, CALLOUT_PAL.shade);
    }
  }

  // Razor-sharp 1px dark outline around the entire cloud + slanted arrow
  grid.outline(CALLOUT_PAL.outline, 1);
}

const tauntedCache = new Map<number, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..7) of the Taunted Callout Effect:
 * Small, white, sharp cloud with a slanted arrow pointing to the unit's head and a bold red "!".
 */
export function drawTauntedCalloutEffect(rawFrame: number): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const cached = tauntedCache.get(frame);
  if (cached) return cached;

  const grid = new PixelGrid(CALLOUT_W, CALLOUT_H);

  // Crisp 8-frame alert bob & bounce sequence
  const offsets: Array<{ ox: number; oy: number; compact?: boolean; flare?: boolean }> = [
    { ox: 0, oy: 2, compact: true },
    { ox: 0, oy: -1, flare: true },
    { ox: 0, oy: 0 },
    { ox: 0, oy: -1, flare: true },
    { ox: 0, oy: 0 },
    { ox: 1, oy: -1, flare: true },
    { ox: 0, oy: 0 },
    { ox: 0, oy: 1 },
  ];
  const st = offsets[frame];
  drawSharpCloudWithSlantedArrow(grid, st.ox, st.oy, 'taunted', st.compact);

  // Bold red exclamation point centered inside the white cloud
  const ex = 19 + st.ox;
  const ey = 5 + st.oy + (st.compact ? 1 : 0);
  const core = st.flare ? CALLOUT_PAL.redBright : CALLOUT_PAL.redCore;

  // Tapered sharp "!" stem (3px top -> 2px lower)
  grid.rect(ex, ey, 3, 2, core);
  grid.rect(ex, ey + 2, 2, 3, core);
  grid.set(ex + 2, ey + 2, CALLOUT_PAL.redDeep);
  grid.set(ex + 1, ey + 4, CALLOUT_PAL.redDeep);
  if (st.flare) {
    grid.set(ex, ey, CALLOUT_PAL.redGlint);
  }
  // Sharp square exclamation dot
  grid.rect(ex, ey + 6, 2, 2, core);
  grid.set(ex + 1, ey + 7, CALLOUT_PAL.redDeep);

  const canvas = grid.toCanvas();
  tauntedCache.set(frame, canvas);
  return canvas;
}

const angryCache = new Map<number, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..7) of the Angry Callout Effect:
 * Small, white, sharp cloud with a slanted arrow pointing to the roaring/overclocked head
 * and an accurately rotated pulsing 4-corner red anger mark (💢).
 */
export function drawAngryCalloutEffect(rawFrame: number): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const cached = angryCache.get(frame);
  if (cached) return cached;

  const grid = new PixelGrid(CALLOUT_W, CALLOUT_H);

  const offsets: Array<{ ox: number; oy: number; compact?: boolean; throb?: boolean }> = [
    { ox: 0, oy: 2, compact: true },
    { ox: 0, oy: -1, throb: true },
    { ox: 0, oy: 0 },
    { ox: 1, oy: -1, throb: true },
    { ox: 0, oy: 0 },
    { ox: -1, oy: -1, throb: true },
    { ox: 0, oy: 0 },
    { ox: 0, oy: 1 },
  ];
  const st = offsets[frame];
  drawSharpCloudWithSlantedArrow(grid, st.ox, st.oy, 'angry', st.compact);

  // Accurately rotated (~28°) 4-quadrant red anger mark centered inside the white cloud
  const icx = 19.5 + st.ox;
  const icy = 9.0 + st.oy + (st.compact ? 1 : 0);
  const red = st.throb ? CALLOUT_PAL.redBright : CALLOUT_PAL.redCore;
  const deep = CALLOUT_PAL.redDeep;
  const rotAng = 0.49 + (st.throb ? 0.05 : 0); // ~28-31 deg tilt matching classic rotated 💢
  const cosA = Math.cos(rotAng);
  const sinA = Math.sin(rotAng);
  const gap = 1.45;
  const arm = st.throb ? 2.7 : 2.15;

  const rotPt = (lx: number, ly: number): [number, number] => [
    Math.round(icx + lx * cosA - ly * sinA),
    Math.round(icy + lx * sinA + ly * cosA),
  ];

  const quadrants: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];

  for (const [sx, sy] of quadrants) {
    const [vx, vy] = rotPt(sx * gap, sy * gap);
    const [ax, ay] = rotPt(sx * (gap + arm), sy * (gap * 0.72));
    const [bx, by] = rotPt(sx * (gap * 0.72), sy * (gap + arm));
    grid.line(ax, ay, vx, vy, red);
    grid.line(vx, vy, bx, by, red);
    grid.set(vx, vy, deep);
  }

  if (st.throb) {
    const [gx, gy] = rotPt(-gap - 0.5, -gap - 0.5);
    grid.set(gx, gy, CALLOUT_PAL.redGlint);
  }

  const canvas = grid.toCanvas();
  angryCache.set(frame, canvas);
  return canvas;
}

const stunnedCache = new Map<number, HTMLCanvasElement>();

function drawFourPointStar(
  grid: PixelGrid,
  cx: number,
  cy: number,
  large: boolean
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);

  if (large) {
    // 1px dark contrast backing around the 5x5 star arms
    const darkOffsets: Array<[number, number]> = [
      [0, -3],
      [0, 3],
      [-3, 0],
      [3, 0],
      [-1, -2],
      [1, -2],
      [-2, -1],
      [2, -1],
      [-2, 1],
      [2, 1],
      [-1, 2],
      [1, 2],
    ];
    for (const [dx, dy] of darkOffsets) {
      grid.set(x + dx, y + dy, CALLOUT_PAL.outline);
    }

    // Crisp golden 4-point star with white sparkle core
    grid.set(x, y - 2, CALLOUT_PAL.goldMid);
    grid.set(x, y + 2, CALLOUT_PAL.goldMid);
    grid.set(x - 2, y, CALLOUT_PAL.goldMid);
    grid.set(x + 2, y, CALLOUT_PAL.goldMid);
    grid.rect(x - 1, y - 1, 3, 3, CALLOUT_PAL.goldCore);
    grid.set(x, y, CALLOUT_PAL.white);
  } else {
    // Back-orbit 3x3 compact warm gold star with dark backing
    grid.set(x, y - 2, CALLOUT_PAL.outline);
    grid.set(x, y + 2, CALLOUT_PAL.outline);
    grid.set(x - 2, y, CALLOUT_PAL.outline);
    grid.set(x + 2, y, CALLOUT_PAL.outline);
    grid.set(x, y - 1, CALLOUT_PAL.goldMid);
    grid.set(x, y + 1, CALLOUT_PAL.goldMid);
    grid.set(x - 1, y, CALLOUT_PAL.goldMid);
    grid.set(x + 1, y, CALLOUT_PAL.goldMid);
    grid.set(x, y, CALLOUT_PAL.goldCore);
  }
}

/**
 * Renders 1 frame (0..7) of the Stunned Callout Effect:
 * Typical spinning stunned animation with 3 golden 4-point stars orbiting in 3D perspective above the unit's head.
 */
export function drawStunnedCalloutEffect(rawFrame: number): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const cached = stunnedCache.get(frame);
  if (cached) return cached;

  const grid = new PixelGrid(CALLOUT_W, CALLOUT_H);

  const cx = 18;
  const bobY = frame % 4 === 1 || frame % 4 === 2 ? -1 : 0;
  const cy = 15 + bobY;
  const rx = 11.5;
  const ry = 4.2;
  const baseAng = (frame / 8) * Math.PI * 2;

  // Faint elliptical dizzy motion swirl arc connecting the orbiting stars
  const arcSteps = 44;
  for (let i = 0; i < arcSteps; i++) {
    const a = (i / arcSteps) * Math.PI * 2;
    const ax = Math.round(cx + Math.cos(a) * rx);
    const ay = Math.round(cy + Math.sin(a) * ry);
    if ((i + frame * 2) % 3 !== 0) {
      grid.blend(
        ax,
        ay,
        Math.sin(a) >= 0 ? [254, 240, 138, 125] : [245, 158, 11, 75]
      );
    }
  }

  // Build 3 evenly spaced orbiting stars and sort back-to-front by Y depth
  const stars = [0, 1, 2].map((idx) => {
    const ang = baseAng + (idx * Math.PI * 2) / 3;
    const sx = cx + Math.cos(ang) * rx;
    const sy = cy + Math.sin(ang) * ry;
    const trailAng = ang - 0.38;
    const tx = cx + Math.cos(trailAng) * rx;
    const ty = cy + Math.sin(trailAng) * ry;
    const trailAng2 = ang - 0.68;
    const t2x = cx + Math.cos(trailAng2) * rx;
    const t2y = cy + Math.sin(trailAng2) * ry;
    return {
      ang,
      sx,
      sy,
      tx,
      ty,
      t2x,
      t2y,
      isFront: Math.sin(ang) > -0.1,
    };
  });

  stars.sort((a, b) => a.sy - b.sy);

  for (const st of stars) {
    // Trailing motion-blur sparkle dots behind each star
    grid.set(Math.round(st.t2x), Math.round(st.t2y), CALLOUT_PAL.goldDim);
    grid.set(Math.round(st.tx), Math.round(st.ty), CALLOUT_PAL.goldTrail);
    drawFourPointStar(grid, st.sx, st.sy, st.isFront);
  }

  const canvas = grid.toCanvas();
  stunnedCache.set(frame, canvas);
  return canvas;
}

export function getCalloutAnchor(kind: CalloutEffectKind): { x: number; y: number } {
  if (kind === 'stunned') {
    return { x: 18, y: 26 };
  }
  return CALLOUT_TIP_ANCHOR;
}

export const CALLOUT_EFFECTS: CalloutEffectDef[] = [
  {
    id: 'taunted_callout',
    name: 'Taunted Callout (!)',
    category: 'callout',
    effectKind: 'taunted',
    sourceUnitId: 'knight',
    sourceUnitName: 'Royal Knight',
    abilityName: 'Provocation (Taunt Status)',
    trigger: 'Unit Taunted by Provocation',
    targetDescription: 'Above Taunted Enemy Head',
    anchor: CALLOUT_TIP_ANCHOR,
    framesPerAnim: 8,
    cellW: CALLOUT_W,
    cellH: CALLOUT_H,
    summary:
      'Small, crisp white cloud callout with a slanted arrow pointing directly to a taunted unit’s head and a bold red exclamation mark that pops and pulses while taunted.',
    designSpecs: [
      '36×32 crisp 1:1 native pixel art anchored by its slanted arrow tip to the target head',
      'Sharp scalloped pure-white cloud silhouette with a 1px #161922 comic outline',
      'Slanted diagonal pointer arrow clearly indicating the affected unit',
      'High-contrast crimson "!" exclamation mark with 8-frame alert pop & micro-pulse',
    ],
    frameLabels: [
      'Pop In',
      'Alert Snap',
      'Settle',
      'Pulse Up',
      'Hold',
      'Jitter!',
      'Settle',
      'Loop Dip',
    ],
    drawFn: (frame) => drawTauntedCalloutEffect(frame),
  },
  {
    id: 'angry_callout',
    name: 'Angry Callout (💢)',
    category: 'callout',
    effectKind: 'angry',
    sourceUnitId: 'barbarian',
    sourceUnitName: 'Wolf Barbarian · RZR',
    abilityName: 'Wolfblood Rage / Frenzy (Passive)',
    trigger: 'Barbarian & RZR Passive Activation',
    targetDescription: 'Above Roaring / Overclocked Head',
    anchor: CALLOUT_TIP_ANCHOR,
    framesPerAnim: 8,
    cellW: CALLOUT_W,
    cellH: CALLOUT_H,
    summary:
      'Small, sharp white cloud callout with a slanted arrow and an accurately angled 4-corner red anger mark triggered when Wolf Barbarian activates Wolfblood Rage or RZR activates Frenzy.',
    designSpecs: [
      '36×32 crisp 1:1 native pixel art anchored above-right of Barbarian & RZR heads',
      'Sharp spiked white cloud silhouette with a 1px #161922 outline & slanted arrow',
      'Tilted ~28° 4-quadrant crimson anger mark (💢) that flares outward on passive peaks',
      '8-frame furious throb & jitter loop synced with Wolfblood Rage and Frenzy windup',
    ],
    frameLabels: [
      'Pop In',
      'Fury Flare',
      'Hold',
      'Throb Peak',
      'Hold',
      'Rage Jitter',
      'Settle',
      'Loop Dip',
    ],
    drawFn: (frame) => drawAngryCalloutEffect(frame),
  },
  {
    id: 'stunned_callout',
    name: 'Stunned Callout (💫)',
    category: 'callout',
    effectKind: 'stunned',
    sourceUnitId: 'knight',
    sourceUnitName: 'All Units (Dizzy Stun)',
    abilityName: 'Spinning Dizzy Stars',
    trigger: 'Unit Stunned / Knocked Dizzy',
    targetDescription: 'Centered Above Stunned Head',
    anchor: { x: 18, y: 26 },
    framesPerAnim: 8,
    cellW: CALLOUT_W,
    cellH: CALLOUT_H,
    summary:
      'Classic spinning stunned callout with 3 golden 4-pointed pixel stars orbiting smoothly in a 3D perspective ring above a stunned unit’s head.',
    designSpecs: [
      '36×32 crisp 1:1 native pixel art bottom-center anchored directly over unit head',
      '3 golden 4-point stars with #161922 pixel contrast backing and white cores',
      'Depth-scaled foreground (5×5) & background (3×3) stars orbiting a dizzy swirl ring',
      'Smooth 8-frame 360° rotational loop with trailing motion-blur sparkle dots',
    ],
    frameLabels: [
      'Orbit 0°',
      'Orbit 45°',
      'Orbit 90°',
      'Orbit 135°',
      'Orbit 180°',
      'Orbit 225°',
      'Orbit 270°',
      'Orbit 315°',
    ],
    drawFn: (frame) => drawStunnedCalloutEffect(frame),
  },
];

export function makeCalloutEffectSheet(effect: CalloutEffectDef): HTMLCanvasElement {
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

