/**
 * Shared Pixel Art VFX & Aura Helpers for AutoBattler Units (100x100 Native + 8-Frame Support)
 */
import { Direction8, DIRECTION_MAP } from './directions';
import { ColorRGBA, PixelGrid, SPRITE_SIZE, ScaledPixelGrid } from './pixel';

export type DrawTarget = PixelGrid | ScaledPixelGrid;

export function mirrorCanvasX(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    ctx.translate(src.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0);
    ctx.restore();
  }
  return c;
}

export function isShieldAuraBehind(dir: Direction8): boolean {
  return dir === 'N' || dir === 'NE' || dir === 'NW';
}

const VFX_PAL = {
  barrierRim: [72, 199, 255, 235] as ColorRGBA,
  barrierHi: [214, 244, 255, 240] as ColorRGBA,
  barrierFill: [56, 189, 248, 68] as ColorRGBA,
  surpriseGold: [250, 204, 21, 240] as ColorRGBA,
  swipeCore: [255, 255, 255, 245] as ColorRGBA,
  swipeMid: [186, 230, 253, 210] as ColorRGBA,
  swipeTrail: [96, 165, 250, 145] as ColorRGBA,
};

export function drawBlueBarrierBubble(
  target: DrawTarget,
  cx: number,
  cy: number,
  rx = 12,
  ry = 13,
  shimmerTick = 0
): void {
  target.ellipse(cx, cy, rx - 1, ry - 1, VFX_PAL.barrierFill, true);
  target.ring(cx, cy, rx, ry, 1.15, VFX_PAL.barrierRim, true);

  const pulse = shimmerTick % 2 === 0 ? 0 : 0.8;
  target.set(cx - rx * 0.55, cy - ry * 0.55 + pulse, VFX_PAL.barrierHi);
  target.set(cx - rx * 0.45, cy - ry * 0.65, VFX_PAL.barrierHi);
  target.set(cx - rx * 0.3, cy - ry * 0.72, VFX_PAL.barrierHi);
  target.set(cx + rx * 0.5, cy + ry * 0.45, VFX_PAL.barrierHi);
}

export function drawBarrierBreakCanvas(w = SPRITE_SIZE, h = SPRITE_SIZE): HTMLCanvasElement {
  const g = new ScaledPixelGrid(w, h);
  const cx = 16;
  const cy = 16;
  const shards = [
    [-10, -8, -13, -11],
    [10, -8, 13, -11],
    [-12, 1, -15, 2],
    [12, 1, 15, 2],
    [-8, 9, -11, 12],
    [8, 9, 11, 12],
    [0, -12, 0, -15],
  ];
  for (const [x0, y0, x1, y1] of shards) {
    g.line(cx + x0, cy + y0, cx + x1, cy + y1, VFX_PAL.barrierHi);
    g.set(cx + x1, cy + y1, VFX_PAL.barrierRim);
  }
  return g.toCanvas();
}

function drawShieldDeflectSparks(
  target: DrawTarget,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  ax: number,
  ay: number,
  maxW: number,
  topY: number,
  sparkPhase: 1 | 2
): void {
  const gold = VFX_PAL.surpriseGold;
  const white = VFX_PAL.swipeCore;
  const cyan = VFX_PAL.barrierHi;

  if (base === 'E') {
    if (sparkPhase === 1) {
      target.set(ax + 2, ay - 1, white);
      target.set(ax + 3, ay - 1, gold);
      target.line(ax + 3, ay - 2, ax + 5, ay - 4, gold);
      target.set(ax + 6, ay - 5, white);
      target.line(ax + 3, ay + 1, ax + 5, ay + 3, gold);
      target.set(ax + 6, ay + 4, cyan);
      target.set(ax + 5, ay - 1, cyan);
    } else {
      target.set(ax + 6, ay - 4, cyan);
      target.set(ax + 8, ay - 3, gold);
      target.set(ax + 7, ay + 4, gold);
      target.set(ax + 8, ay + 5, cyan);
      target.set(ax + 6, ay + 1, white);
    }
    return;
  }

  if (base === 'W') {
    if (sparkPhase === 1) {
      target.set(ax - 2, ay - 1, white);
      target.set(ax - 3, ay - 1, gold);
      target.line(ax - 3, ay - 2, ax - 5, ay - 4, gold);
      target.set(ax - 6, ay - 5, white);
      target.line(ax - 3, ay + 1, ax - 5, ay + 3, gold);
      target.set(ax - 6, ay + 4, cyan);
      target.set(ax - 5, ay - 1, cyan);
    } else {
      target.set(ax - 6, ay - 4, cyan);
      target.set(ax - 8, ay - 3, gold);
      target.set(ax - 7, ay + 4, gold);
      target.set(ax - 8, ay + 5, cyan);
      target.set(ax - 6, ay + 1, white);
    }
    return;
  }

  if (base === 'S') {
    if (sparkPhase === 1) {
      target.set(ax, ay - 1, white);
      target.set(ax + 1, ay, gold);
      target.line(ax + 3, ay - 1, ax + 5, ay - 3, gold);
      target.set(ax + 6, ay - 4, white);
      target.line(ax - 3, ay - 2, ax - 5, ay - 4, gold);
      target.set(ax - 6, ay - 5, cyan);
      target.line(ax + 4, ay + 2, ax + 6, ay + 4, gold);
      target.line(ax - 4, ay + 1, ax - 6, ay + 3, gold);
    } else {
      target.set(ax + 7, ay - 2, gold);
      target.set(ax + 9, ay, cyan);
      target.set(ax + 8, ay + 5, gold);
      target.set(ax - 7, ay - 3, gold);
      target.set(ax - 8, ay - 1, cyan);
      target.set(ax - 8, ay + 4, gold);
    }
    return;
  }

  if (base === 'SE') {
    if (sparkPhase === 1) {
      target.set(ax + 2, ay - 1, white);
      target.set(ax + 3, ay - 1, gold);
      target.line(ax + 3, ay - 2, ax + 5, ay - 4, gold);
      target.set(ax + 6, ay - 5, white);
      target.line(ax + 4, ay, ax + 6, ay + 1, gold);
      target.line(ax + 2, ay + 3, ax + 4, ay + 5, gold);
      target.set(ax + 5, ay + 6, cyan);
    } else {
      target.set(ax + 7, ay - 3, gold);
      target.set(ax + 8, ay - 1, cyan);
      target.set(ax + 7, ay + 2, gold);
      target.set(ax + 6, ay + 6, cyan);
    }
    return;
  }

  if (sparkPhase === 1) {
    target.line(ax + maxW + 1, ay - 3, ax + maxW + 3, ay - 5, gold);
    target.set(ax + maxW + 3, ay - 5, white);
    target.line(ax - maxW - 1, ay - 2, ax - maxW - 3, ay - 4, gold);
    target.set(ax + 1, ay + topY - 1, cyan);
    target.set(ax + 2, ay + topY - 2, gold);
  } else {
    target.set(ax + maxW + 4, ay - 3, gold);
    target.set(ax - maxW - 4, ay - 2, cyan);
    target.set(ax + 3, ay + topY - 3, gold);
  }
}

export function drawHeaterShieldAuraShape(
  target: DrawTarget,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  frame: number,
  isHitFlash = false,
  sparkPhase: 0 | 1 | 2 = 0
): void {
  const pulse = frame === 2 || frame === 3 || frame === 4;
  const activeSparkPhase: 0 | 1 | 2 =
    sparkPhase > 0 ? sparkPhase : isHitFlash ? 1 : 0;
  const rimCol: ColorRGBA = isHitFlash
    ? [255, 255, 255, 255]
    : pulse
    ? VFX_PAL.barrierHi
    : VFX_PAL.barrierRim;
  const fillCol: ColorRGBA = isHitFlash
    ? [186, 230, 253, 150]
    : pulse
    ? [56, 189, 248, 108]
    : [56, 189, 248, 84];
  const emblemCol: ColorRGBA = isHitFlash
    ? [255, 255, 255, 210]
    : [214, 244, 255, pulse ? 155 : 115];

  if (base === 'E') {
    const sx = cx + 6;
    const sy = cy + 1;
    for (let dy = -6; dy <= 7; dy += 0.5) {
      const bow = dy <= 1 ? (dy === -6 ? 1 : 2) : dy <= 4 ? 1 : 0;
      const xMin = sx - 1;
      const xMax = sx + bow;
      for (let x = xMin; x <= xMax; x += 0.5) {
        const isEdge = x >= xMax - 0.25 || dy <= -5.75 || dy >= 6.75;
        target.blend(x, sy + dy, isEdge ? rimCol : fillCol);
      }
    }
    if (activeSparkPhase === 1 || activeSparkPhase === 2) {
      drawShieldDeflectSparks(target, base, sx, sy, 2, -6, activeSparkPhase);
    }
    return;
  }

  if (base === 'W') {
    const sx = cx - 6;
    const sy = cy + 1;
    for (let dy = -6; dy <= 7; dy += 0.5) {
      const bow = dy <= 1 ? (dy === -6 ? 1 : 2) : dy <= 4 ? 1 : 0;
      const xMin = sx - bow;
      const xMax = sx + 1;
      for (let x = xMin; x <= xMax; x += 0.5) {
        const isEdge = x <= xMin + 0.25 || dy <= -5.75 || dy >= 6.75;
        target.blend(x, sy + dy, isEdge ? rimCol : fillCol);
      }
    }
    if (activeSparkPhase === 1 || activeSparkPhase === 2) {
      drawShieldDeflectSparks(target, base, sx, sy, 2, -6, activeSparkPhase);
    }
    return;
  }

  const maxW =
    base === 'S'
      ? 6
      : base === 'SE' || base === 'NE'
      ? 5
      : 4;
  const ax =
    base === 'S' || base === 'N'
      ? cx
      : base === 'SE'
      ? cx + 3
      : cx + 4;
  const ay = base === 'NE' ? cy : cy + 1;
  const topY = base === 'N' ? -5 : -6;
  const botY = base === 'N' ? 6 : 7;

  for (let dy = topY; dy <= botY; dy += 0.45) {
    let rowHalfW = maxW;
    if (dy <= topY + 0.35) {
      rowHalfW = Math.max(1, maxW - 1);
    } else if (dy > 0) {
      const t = dy / botY;
      rowHalfW = Math.max(0.2, maxW * (1 - Math.pow(t, 1.45)));
    }

    for (let dx = -rowHalfW; dx <= rowHalfW; dx += 0.45) {
      const isBorder =
        dy <= topY + 0.35 || dy >= botY - 0.35 || Math.abs(dx) >= rowHalfW - 0.35;
      const isEmblem =
        !isBorder &&
        ((Math.abs(dx) <= 0.4 && dy >= -3 && dy <= 4) ||
          (Math.abs(dy + 1) <= 0.45 && Math.abs(dx) <= Math.max(1, maxW - 2)));
      target.blend(
        ax + dx,
        ay + dy,
        isBorder ? rimCol : isEmblem ? emblemCol : fillCol
      );
    }
  }

  if (activeSparkPhase === 1 || activeSparkPhase === 2) {
    drawShieldDeflectSparks(target, base, ax, ay, maxW, topY, activeSparkPhase);
  }
}

const shieldAuraSpriteCache = new Map<string, HTMLCanvasElement>();
export function drawShieldAuraSprite(
  dir: Direction8,
  frame = 1,
  isHitFlash = false,
  sparkPhase: 0 | 1 | 2 = 0
): HTMLCanvasElement {
  const f = frame % 2 === 0 ? 2 : 1;
  const sp: 0 | 1 | 2 = sparkPhase > 0 ? sparkPhase : isHitFlash ? 1 : 0;
  const key = `100_${dir}_${f}_${isHitFlash ? 1 : 0}_${sp}`;
  const cached = shieldAuraSpriteCache.get(key);
  if (cached) return cached;

  const info = DIRECTION_MAP[dir];
  const g = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  drawHeaterShieldAuraShape(g, info.baseSide, 16, 17, f, isHitFlash, sp);
  const raw = g.toCanvas();
  const out = info.isFlippedX ? mirrorCanvasX(raw) : raw;
  shieldAuraSpriteCache.set(key, out);
  return out;
}

/**
 * Crescent melee slash swipe animation for 8-frame ATTACK (frame 4 impact & frame 5 follow-through)
 */
export function drawMeleeSwipeArc(
  fx: DrawTarget,
  dir: Direction8,
  cx: number,
  cy: number,
  frame: number
): void {
  const centerAngle = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
  const anchorX = cx + Math.cos(centerAngle) * 2;
  const anchorY = cy + Math.sin(centerAngle) * 2;
  const swingSign = dir === 'E' || dir === 'SE' ? 1 : -1;

  if (frame === 4) {
    const spread = 1.25;
    const steps = 42;
    const radius = 12.0;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = centerAngle + swingSign * (-spread + u * spread * 2);
      const thickness = Math.sin(u * Math.PI);
      const rOuter = radius + thickness * 2.2;
      const rInner = radius - thickness * 2.2;
      for (let r = rInner; r <= rOuter; r += 0.35) {
        const px = anchorX + Math.cos(a) * r;
        const py = anchorY + Math.sin(a) * r;
        const col =
          r >= rOuter - 0.8
            ? ([255, 255, 255, 255] as ColorRGBA)
            : r >= rOuter - 1.7
            ? VFX_PAL.swipeCore
            : r >= rInner + 1.0
            ? VFX_PAL.swipeMid
            : VFX_PAL.swipeTrail;
        fx.blend(px, py, col);
      }
    }
    const tipA1 = centerAngle + swingSign * spread * 1.02;
    const tipA2 = centerAngle + swingSign * spread * 0.88;
    fx.set(anchorX + Math.cos(tipA1) * 15, anchorY + Math.sin(tipA1) * 15, [255, 255, 255, 255] as ColorRGBA);
    fx.set(anchorX + Math.cos(tipA2) * 14, anchorY + Math.sin(tipA2) * 14, [250, 204, 21, 240] as ColorRGBA);
  } else if (frame === 5) {
    const startA = centerAngle - swingSign * 0.15;
    const endA = centerAngle + swingSign * 1.3;
    const steps = 28;
    const radius = 12.5;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = startA + u * (endA - startA);
      const px = anchorX + Math.cos(a) * radius;
      const py = anchorY + Math.sin(a) * radius;
      fx.blend(px, py, u > 0.5 ? VFX_PAL.swipeCore : VFX_PAL.swipeMid);
      fx.blend(
        anchorX + Math.cos(a) * (radius - 1.5),
        anchorY + Math.sin(a) * (radius - 1.5),
        VFX_PAL.swipeTrail
      );
    }
  }
}

const RAGE_AURA_PAL = {
  outer: [153, 27, 27, 190] as ColorRGBA,
  mid: [220, 38, 38, 220] as ColorRGBA,
  bright: [239, 68, 68, 230] as ColorRGBA,
  core: [254, 202, 202, 235] as ColorRGBA,
  wispOuter: [185, 28, 28, 170] as ColorRGBA,
  wispBright: [248, 113, 113, 215] as ColorRGBA,
};

function drawRageAuraStreak(
  target: DrawTarget,
  tipAnchorX: number,
  inwardX: number,
  baseY: number,
  height: number,
  swayDir: number,
  phase: number
): void {
  const grid = target instanceof ScaledPixelGrid ? target.grid : target;
  const s = target instanceof ScaledPixelGrid ? target.scale : 1;
  const hPx = Math.max(8, Math.round(height * s));

  for (let i = 0; i < hPx; i++) {
    const t = i / hPx;
    // Curve inward toward the barbarian's body at the bottom (t: 0..0.42),
    // then flare around the sides and taper into flickering crimson tongues.
    const bellyT = Math.min(1, t / 0.42);
    const bellyBlend = Math.sin(bellyT * (Math.PI / 2));
    const upperTaper = t > 0.55 ? (t - 0.55) / 0.45 : 0;
    const baseCurveX =
      inwardX + (tipAnchorX - inwardX) * bellyBlend - swayDir * upperTaper * 1.1;
    const wave =
      t < 0.25
        ? 0
        : Math.sin((t - 0.25) * Math.PI * 1.8 + phase) * swayDir * (0.95 * s) * (1 - upperTaper * 0.35);

    const px = Math.round(baseCurveX * s + wave);
    const py = Math.round(baseY * s - i);

    const widthProfile =
      t < 0.14
        ? 0.55 + (t / 0.14) * 0.65
        : t < 0.45
        ? 1.2
        : Math.max(0.25, 1.2 * (1 - (t - 0.45) / 0.55));
    const halfW = Math.max(0, Math.round(widthProfile * s * 0.95));

    for (let dx = -halfW; dx <= halfW; dx++) {
      const isEdge = halfW > 0 && Math.abs(dx) === halfW;
      const col = isEdge
        ? RAGE_AURA_PAL.outer
        : t < 0.32
        ? RAGE_AURA_PAL.core
        : t < 0.68
        ? RAGE_AURA_PAL.bright
        : RAGE_AURA_PAL.mid;
      grid.blend(px + dx, py, col);
    }
  }
}

/**
 * Flickering crimson/scarlet red rage aura around the Barbarian:
 * curved inward at the bottom toward the character's body/legs, flaring upward into tongues.
 */
export function drawBarbarianRageFlames(
  bg: DrawTarget,
  fgOverlay: DrawTarget,
  cx: number,
  cy: number,
  frame: number
): void {
  const f = ((frame % 8) + 8) % 8;

  // Curved bottom energy cradle hugging the lower body/boots and sweeping upward into the sides
  const arcSteps = 26;
  const flickerShift = f % 2 === 0 ? 0 : 0.35;
  for (let i = 0; i <= arcSteps; i++) {
    const u = (i / arcSteps) * 2 - 1; // -1 (left hip) -> 0 (lower body center) -> +1 (right hip)
    const curveY = cy + 8.6 - u * u * 3.8 + Math.sin(u * 3 + f * 0.9) * 0.28;
    const curveX = cx + u * 8.4;
    bg.blend(curveX, curveY, RAGE_AURA_PAL.mid);
    bg.blend(curveX, curveY - 0.7, RAGE_AURA_PAL.bright);
    bg.blend(curveX, curveY + 0.6, RAGE_AURA_PAL.outer);
    if (Math.abs(u) > 0.32 && Math.abs(u) < 0.88) {
      fgOverlay.blend(curveX, curveY - 0.35 + flickerShift * 0.4, RAGE_AURA_PAL.mid);
    }
  }

  // Streaks curve from inward lower-body anchors out around the silhouette and rise upward
  const streaks: Array<{
    tipDx: number;
    inwardDx: number;
    dy: number;
    h: number;
    sway: number;
    phase: number;
  }> = [
    { tipDx: -9.0, inwardDx: -5.2, dy: 6.2, h: 10.5 + ((f + 0) % 3) * 1.6, sway: -1, phase: f * 0.9 },
    { tipDx: 9.0, inwardDx: 5.2, dy: 6.2, h: 10.5 + ((f + 2) % 3) * 1.6, sway: 1, phase: f * 1.0 + 1.0 },
    { tipDx: -7.0, inwardDx: -3.4, dy: 7.6, h: 13.0 + ((f + 1) % 4) * 1.4, sway: -1, phase: f * 0.8 + 2.1 },
    { tipDx: 7.0, inwardDx: 3.4, dy: 7.6, h: 13.0 + ((f + 3) % 4) * 1.4, sway: 1, phase: f * 0.85 + 0.5 },
    { tipDx: -4.0, inwardDx: -1.6, dy: 8.3, h: 15.0 + (f % 3) * 1.5, sway: -1, phase: f * 1.1 + 1.6 },
    { tipDx: 4.0, inwardDx: 1.6, dy: 8.3, h: 15.0 + ((f + 1) % 3) * 1.5, sway: 1, phase: f * 1.1 + 2.7 },
    { tipDx: 0, inwardDx: 0, dy: 5.5, h: 15.5 + (f % 4) * 1.3, sway: f % 2 === 0 ? 1 : -1, phase: f * 1.2 },
  ];

  for (const s of streaks) {
    drawRageAuraStreak(bg, cx + s.tipDx, cx + s.inwardDx, cy + s.dy, s.h, s.sway, s.phase);
  }

  // Foreground curved lower-body wrap highlights & rising crimson sparks
  const lFlick = f % 2 === 0 ? 0 : -0.7;
  const rFlick = f % 2 === 0 ? -0.7 : 0;
  fgOverlay.blend(cx - 6.8, cy + 6.4 + lFlick, RAGE_AURA_PAL.bright);
  fgOverlay.blend(cx - 5.0, cy + 7.6 + lFlick, RAGE_AURA_PAL.core);
  fgOverlay.blend(cx + 6.8, cy + 6.4 + rFlick, RAGE_AURA_PAL.bright);
  fgOverlay.blend(cx + 5.0, cy + 7.6 + rFlick, RAGE_AURA_PAL.core);

  fgOverlay.blend(cx - 7.8, cy - 4 - (f % 4) * 0.8, RAGE_AURA_PAL.core);
  fgOverlay.blend(cx + 7.8, cy - 3 - ((f + 2) % 4) * 0.8, RAGE_AURA_PAL.core);
  fgOverlay.blend(cx + (f % 2 === 0 ? -3.5 : 3.5), cy - 10.5 - (f % 3) * 0.7, RAGE_AURA_PAL.bright);
}

const barbFlameSpriteCache = new Map<number, { bg: HTMLCanvasElement; fg: HTMLCanvasElement }>();
export function drawBarbarianRageFlameSprites(frame: number): {
  bg: HTMLCanvasElement;
  fg: HTMLCanvasElement;
} {
  const f = ((frame % 8) + 8) % 8;
  const cached = barbFlameSpriteCache.get(f);
  if (cached) return cached;

  const bg = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const fg = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  drawBarbarianRageFlames(bg, fg, 16, 18, f);
  const out = { bg: bg.toCanvas(), fg: fg.toCanvas() };
  barbFlameSpriteCache.set(f, out);
  return out;
}

/**
 * Trailing red rage aura wisps left behind when the enraged Barbarian moves.
 */
export function drawBarbarianMoveFlameWisps(
  fx: DrawTarget,
  cx: number,
  cy: number,
  trailX: number,
  trailY: number,
  frame: number
): void {
  const f = ((frame % 8) + 8) % 8;
  const tx = trailX === 0 && trailY === 0 ? -1 : trailX;
  const ty = trailY;

  const wispOffsets = [
    { step: 6, dy: 4 - (f % 3) * 0.7, col: RAGE_AURA_PAL.wispBright, core: true },
    { step: 8.8, dy: 2 - ((f + 1) % 3) * 0.8, col: RAGE_AURA_PAL.wispOuter, core: false },
    { step: 11.2, dy: -0.5 - (f % 4) * 0.7, col: RAGE_AURA_PAL.bright, core: false },
  ];

  for (const w of wispOffsets) {
    const wx = cx + tx * w.step;
    const wy = cy + ty * (w.step * 0.45) + w.dy;
    fx.blend(wx, wy, w.col);
    fx.blend(wx + Math.sign(tx || -1) * 0.8, wy - 0.8, RAGE_AURA_PAL.wispOuter);
    if (w.core) {
      fx.blend(wx, wy - 0.8, RAGE_AURA_PAL.core);
    }
  }
}

/**
 * Crisp floating callout bubble with the classic 4-corner red anger mark
 * shown on the Barbarian's roar activation frames.
 */
export function drawAngryRoarCallout(
  fx: DrawTarget,
  vx: number,
  vy: number,
  tailDir: -1 | 1 = -1
): void {
  const grid = fx instanceof ScaledPixelGrid ? fx.grid : fx;
  const s = fx instanceof ScaledPixelGrid ? fx.scale : 1;
  const x = Math.round(vx * s);
  const y = Math.round(vy * s);
  const bw = Math.round(8.5 * s); // ~27px at 100x100
  const bh = Math.round(7.2 * s); // ~22px at 100x100

  const border: ColorRGBA = [220, 38, 38, 255];
  const fill: ColorRGBA = [254, 242, 242, 252];
  const red: ColorRGBA = [220, 38, 38, 255];
  const hiRed: ColorRGBA = [239, 68, 68, 255];

  // Outer bubble with rounded corners
  grid.rect(x + 2, y, bw - 4, 2, border);
  grid.rect(x, y + 2, bw, bh - 4, border);
  grid.rect(x + 2, y + bh - 2, bw - 4, 2, border);
  grid.rect(x + 2, y + 2, bw - 4, bh - 4, fill);

  // Pointer tail pointing toward roaring head
  const tailX = tailDir < 0 ? x + Math.round(bw * 0.25) : x + Math.round(bw * 0.72);
  grid.rect(tailX - 2, y + bh - 2, 5, 3, fill);
  grid.line(tailX - 3, y + bh, tailX, y + bh + 4, border);
  grid.line(tailX + 3, y + bh, tailX, y + bh + 4, border);
  grid.set(tailX, y + bh + 2, fill);
  grid.set(tailX, y + bh + 1, fill);

  // Crisp 4-quadrant angry mark icon inside bubble
  const icx = x + Math.floor(bw / 2);
  const icy = y + Math.floor(bh / 2);
  const rIn = Math.max(2, Math.round(s * 0.7));
  const rOut = Math.max(4, Math.round(s * 1.9));
  const corners: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [cxDir, cyDir] of corners) {
    grid.line(icx + cxDir * rOut, icy + cyDir * rIn, icx + cxDir * rIn, icy + cyDir * rIn, red);
    grid.line(icx + cxDir * rIn, icy + cyDir * rIn, icx + cxDir * rIn, icy + cyDir * rOut, red);
    grid.set(icx + cxDir * (rIn + 1), icy + cyDir * (rIn + 1), hiRed);
  }
}
