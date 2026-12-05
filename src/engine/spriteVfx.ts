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

function drawSmallRedWisp(
  target: DrawTarget,
  baseX: number,
  baseY: number,
  driftX: number,
  height: number,
  phase: number,
  maxHalfW = 0.55
): void {
  const grid = target instanceof ScaledPixelGrid ? target.grid : target;
  const s = target instanceof ScaledPixelGrid ? target.scale : 1;
  const hPx = Math.max(5, Math.round(height * s));

  for (let i = 0; i < hPx; i++) {
    const t = i / hPx;
    const curve = Math.sin(t * Math.PI * 1.45 + phase) * 0.45 * s;
    const px = Math.round((baseX + driftX * t) * s + curve);
    const py = Math.round(baseY * s - i);

    // Slim teardrop profile: thin root -> modest belly -> sharp 1px wisp tip
    const profile =
      t < 0.25
        ? 0.45 + (t / 0.25) * 0.55
        : Math.max(0.15, 1 - (t - 0.25) / 0.75);
    const halfW = Math.max(0, Math.round(profile * maxHalfW * s));

    for (let dx = -halfW; dx <= halfW; dx++) {
      const isEdge = halfW > 0 && Math.abs(dx) === halfW;
      const col = isEdge
        ? RAGE_AURA_PAL.outer
        : t >= 0.15 && t <= 0.42 && Math.abs(dx) === 0
        ? RAGE_AURA_PAL.core
        : t < 0.65
        ? RAGE_AURA_PAL.bright
        : RAGE_AURA_PAL.mid;
      grid.blend(px + dx, py, col);
    }
  }
}

/**
 * Small, discrete curling red rage wisps & tiny floating embers around the Barbarian,
 * matching the clean non-bulky red wisp aura style from the reference sprite sheet.
 */
export function drawBarbarianRageFlames(
  bg: DrawTarget,
  fgOverlay: DrawTarget,
  cx: number,
  cy: number,
  frame: number
): void {
  const f = ((frame % 8) + 8) % 8;
  const bobL = Math.sin((f / 8) * Math.PI * 2) * 0.6;
  const bobR = Math.cos((f / 8) * Math.PI * 2) * 0.6;

  // Lower-side slim red wisps hugging the outer legs/hips
  drawSmallRedWisp(
    bg,
    cx - 6.8,
    cy + 7.4 + bobL * 0.5,
    -1.0,
    3.6 + (f % 3) * 0.45,
    f * 0.85,
    0.58
  );
  drawSmallRedWisp(
    bg,
    cx + 6.9,
    cy + 7.2 - bobR * 0.5,
    1.1,
    3.5 + ((f + 1) % 3) * 0.45,
    f * 0.85 + 2.1,
    0.58
  );

  // Mid/shoulder-height small detached curling wisps on left & right flanks
  drawSmallRedWisp(
    bg,
    cx - 8.1,
    cy + 1.8 - bobL,
    -0.9,
    3.1 + ((f + 2) % 3) * 0.4,
    f * 0.95 + 1.1,
    0.48
  );
  drawSmallRedWisp(
    bg,
    cx + 8.1,
    cy + 1.4 + bobR,
    0.9,
    3.0 + (f % 3) * 0.4,
    f * 0.95 + 3.4,
    0.48
  );

  // Upper wolf-hood edge small wisp tongues (alternating sides subtly)
  drawSmallRedWisp(
    bg,
    cx - 6.7,
    cy - 4.4 - ((f % 4) * 0.35),
    -0.7,
    2.4 + (f % 2) * 0.5,
    f * 0.7 + 0.4,
    0.4
  );
  drawSmallRedWisp(
    bg,
    cx + 6.6,
    cy - 4.2 - (((f + 2) % 4) * 0.35),
    0.7,
    2.4 + ((f + 1) % 2) * 0.5,
    f * 0.7 + 2.8,
    0.4
  );

  // Subtle 1-2 subtle foreground curl accents near the ankles/hips & tiny crisp rising embers
  fgOverlay.blend(cx - 5.9, cy + 6.2 + bobL * 0.4, RAGE_AURA_PAL.bright);
  fgOverlay.blend(cx + 5.9, cy + 6.0 - bobR * 0.4, RAGE_AURA_PAL.bright);

  const emberRiseL = (f % 4) * 0.85;
  const emberRiseR = ((f + 2) % 4) * 0.85;
  fgOverlay.blend(cx - 8.6, cy - 1.5 - emberRiseL, RAGE_AURA_PAL.wispBright);
  fgOverlay.blend(cx + 8.7, cy - 2.0 - emberRiseR, RAGE_AURA_PAL.core);
  bg.blend(cx - 7.6, cy - 7.8 - ((f + 1) % 3) * 0.7, RAGE_AURA_PAL.bright);
  bg.blend(cx + 7.5, cy - 7.4 - ((f + 3) % 3) * 0.7, RAGE_AURA_PAL.wispOuter);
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

/**
 * Heavy open crescent slash smear trailing behind the Barbarian's horizontal
 * spinning axe (strictly an open directional tail arc — never a closed circle).
 */
export function drawHeavyAxeSpinSmear(
  bgAura: DrawTarget,
  fx: DrawTarget,
  cx: number,
  cy: number,
  axeAngle: number,
  sweepRad = 2.05,
  tiltY = 0.36
): void {
  const steps = 44;
  const rMid = 11.4;
  const pureWhite: ColorRGBA = [255, 255, 255, 242];
  const iceWhite: ColorRGBA = [241, 245, 249, 210];
  const steelMid: ColorRGBA = [203, 213, 225, 165];
  const slateTrail: ColorRGBA = [148, 163, 184, 110];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0 = trailing tail, 1 = leading axe head
    // Trail sits behind axeAngle in counter-clockwise spin (+delta)
    const a = axeAngle + (1 - u) * sweepRad;
    const isFront = Math.sin(a) >= -0.08;
    const target = isFront ? fx : bgAura;

    const taper = Math.pow(u, 0.85) * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.62);
    const halfSpan = 0.25 + taper * 2.15;
    const rOuter = rMid + halfSpan;
    const rInner = rMid - halfSpan * 0.72;

    for (let r = rInner; r <= rOuter; r += 0.32) {
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r * tiltY;
      const col =
        u > 0.62 && r >= rOuter - 0.85
          ? pureWhite
          : u > 0.4 && r >= rOuter - 1.5
          ? iceWhite
          : r >= rInner + 0.75
          ? steelMid
          : slateTrail;
      target.blend(px, py, col);
    }
  }

  // Crisp directional speed-line flecks streaming off the leading edge
  const back1 = axeAngle + sweepRad * 0.36;
  const back2 = axeAngle + sweepRad * 0.68;
  const t1 = Math.sin(back1) >= 0 ? fx : bgAura;
  const t2 = Math.sin(back2) >= 0 ? fx : bgAura;
  t1.blend(cx + Math.cos(back1) * 14.0, cy + Math.sin(back1) * 14.0 * tiltY, pureWhite);
  t1.blend(cx + Math.cos(back1 + 0.14) * 13.7, cy + Math.sin(back1 + 0.14) * 13.7 * tiltY, iceWhite);
  t2.blend(cx + Math.cos(back2) * 12.6, cy + Math.sin(back2) * 12.6 * tiltY, steelMid);
}

const YELLOW_WISP_PAL = {
  outer: [202, 138, 4, 185] as ColorRGBA,
  mid: [234, 179, 8, 220] as ColorRGBA,
  bright: [250, 204, 21, 235] as ColorRGBA,
  core: [254, 249, 195, 245] as ColorRGBA,
  speedWhite: [254, 252, 232, 225] as ColorRGBA,
  speedGold: [253, 224, 71, 205] as ColorRGBA,
};

function drawSmallYellowWisp(
  target: DrawTarget,
  baseX: number,
  baseY: number,
  driftX: number,
  height: number,
  phase: number,
  maxHalfW = 0.48
): void {
  const grid = target instanceof ScaledPixelGrid ? target.grid : target;
  const s = target instanceof ScaledPixelGrid ? target.scale : 1;
  const hPx = Math.max(4, Math.round(height * s));

  for (let i = 0; i < hPx; i++) {
    const t = i / hPx;
    const curve = Math.sin(t * Math.PI * 1.45 + phase) * 0.42 * s;
    const px = Math.round((baseX + driftX * t) * s + curve);
    const py = Math.round(baseY * s - i);

    const profile =
      t < 0.25
        ? 0.45 + (t / 0.25) * 0.55
        : Math.max(0.14, 1 - (t - 0.25) / 0.75);
    const halfW = Math.max(0, Math.round(profile * maxHalfW * s));

    for (let dx = -halfW; dx <= halfW; dx++) {
      const isEdge = halfW > 0 && Math.abs(dx) === halfW;
      const col = isEdge
        ? YELLOW_WISP_PAL.outer
        : t >= 0.14 && t <= 0.45 && Math.abs(dx) === 0
        ? YELLOW_WISP_PAL.core
        : t < 0.65
        ? YELLOW_WISP_PAL.bright
        : YELLOW_WISP_PAL.mid;
      grid.blend(px + dx, py, col);
    }
  }
}

/**
 * Rapid Rhythm growing yellow wisp aura & small speed lines (stacks 1..4).
 */
export function drawArcherRapidWispAura(
  bg: DrawTarget,
  fxOverlay: DrawTarget,
  cx: number,
  cy: number,
  stackLevel: number,
  frame: number
): void {
  const stack = Math.max(1, Math.min(4, Math.round(stackLevel)));
  const f = ((frame % 8) + 8) % 8;
  const bobL = Math.sin((f / 8) * Math.PI * 2) * 0.55;
  const bobR = Math.cos((f / 8) * Math.PI * 2) * 0.55;
  const scaleBoost = (stack - 1) * 0.55;

  // Stack 1+: Lower slim yellow wisps beside ankles/cloak hem
  drawSmallYellowWisp(
    bg,
    cx - 5.9,
    cy + 7.1 + bobL * 0.4,
    -0.85,
    2.1 + scaleBoost + (f % 2) * 0.35,
    f * 0.9,
    0.34 + stack * 0.055
  );
  drawSmallYellowWisp(
    bg,
    cx + 6.0,
    cy + 7.0 - bobR * 0.4,
    0.85,
    2.0 + scaleBoost + ((f + 1) % 2) * 0.35,
    f * 0.9 + 2.1,
    0.34 + stack * 0.055
  );

  // Stack 2+: Mid-flank curling yellow wisps
  if (stack >= 2) {
    drawSmallYellowWisp(
      bg,
      cx - 7.3,
      cy + 1.8 - bobL * 0.7,
      -0.8,
      2.3 + (stack - 2) * 0.55 + (f % 3) * 0.3,
      f * 1.05 + 1.1,
      0.36 + stack * 0.045
    );
    drawSmallYellowWisp(
      bg,
      cx + 7.4,
      cy + 1.5 + bobR * 0.7,
      0.8,
      2.2 + (stack - 2) * 0.55 + ((f + 1) % 3) * 0.3,
      f * 1.05 + 3.2,
      0.36 + stack * 0.045
    );
  }

  // Stack 3+: Upper hair/cloak-edge curling wisps + ankle foreground sparks
  if (stack >= 3) {
    drawSmallYellowWisp(
      bg,
      cx - 6.3,
      cy - 4.0 - (f % 3) * 0.3,
      -0.7,
      2.1 + (stack - 3) * 0.55 + (f % 2) * 0.4,
      f * 0.8 + 0.5,
      0.38
    );
    drawSmallYellowWisp(
      bg,
      cx + 6.4,
      cy - 3.8 - ((f + 2) % 3) * 0.3,
      0.7,
      2.1 + (stack - 3) * 0.55 + ((f + 1) % 2) * 0.4,
      f * 0.8 + 2.7,
      0.38
    );
    fxOverlay.blend(cx - 5.4, cy + 5.8 + bobL * 0.3, YELLOW_WISP_PAL.bright);
    fxOverlay.blend(cx + 5.4, cy + 5.6 - bobR * 0.3, YELLOW_WISP_PAL.bright);
  }

  // Stack 4: Peak luminous outer wisps & glowing golden core embers
  if (stack >= 4) {
    drawSmallYellowWisp(
      fxOverlay,
      cx - 8.2,
      cy + 4.4 + bobL * 0.5,
      -1.0,
      2.4 + (f % 2) * 0.45,
      f * 1.2 + 0.3,
      0.34
    );
    drawSmallYellowWisp(
      fxOverlay,
      cx + 8.3,
      cy + 4.1 - bobR * 0.5,
      1.0,
      2.4 + ((f + 1) % 2) * 0.45,
      f * 1.2 + 2.5,
      0.34
    );
    fxOverlay.blend(cx - 7.8, cy - 6.6 - (f % 3) * 0.6, YELLOW_WISP_PAL.core);
    fxOverlay.blend(cx + 7.8, cy - 6.4 - ((f + 1) % 3) * 0.6, YELLOW_WISP_PAL.core);
  }

  // Small vertical/crisp speed lines growing in number & length per stack
  const speedSlots: Array<[number, number, number]> = [
    [-7.6, -2.5, 1.8],
    [7.7, -3.2, 1.8],
    [-8.6, 2.2, 2.1],
    [8.7, 1.9, 2.1],
    [-6.6, -7.2, 2.0],
    [6.7, -7.0, 2.0],
    [-9.3, -1.0, 2.3],
  ];
  const lineCount = Math.min(speedSlots.length, 1 + stack * 1 + (stack >= 3 ? 1 : 0) + (stack >= 4 ? 1 : 0));
  for (let i = 0; i < lineCount; i++) {
    const [ox, oy, len] = speedSlots[i];
    const jitter = ((f + i * 2) % 3) * 0.7;
    const x0 = cx + ox;
    const y0 = cy + oy - jitter;
    const x1 = x0;
    const y1 = y0 - len - (stack - 1) * 0.25;
    fxOverlay.line(x0, y0, x1, y1, i % 2 === 0 ? YELLOW_WISP_PAL.speedWhite : YELLOW_WISP_PAL.speedGold);
  }

  // Rising golden embers
  fxOverlay.blend(cx - 6.8, cy - 0.8 - (f % 4) * 0.75, YELLOW_WISP_PAL.core);
  if (stack >= 2) {
    bg.blend(cx + 7.1, cy - 1.5 - ((f + 2) % 4) * 0.75, YELLOW_WISP_PAL.speedGold);
  }
}

const archerWispSpriteCache = new Map<string, { bg: HTMLCanvasElement; fg: HTMLCanvasElement }>();
export function drawArcherRapidWispSprites(
  stackLevel: number,
  frame: number
): { bg: HTMLCanvasElement; fg: HTMLCanvasElement } {
  const stack = Math.max(1, Math.min(4, Math.round(stackLevel)));
  const f = ((frame % 8) + 8) % 8;
  const key = `${stack}_${f}`;
  const cached = archerWispSpriteCache.get(key);
  if (cached) return cached;

  const bg = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const fg = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  drawArcherRapidWispAura(bg, fg, 16, 18, stack, f);
  const out = { bg: bg.toCanvas(), fg: fg.toCanvas() };
  archerWispSpriteCache.set(key, out);
  return out;
}


