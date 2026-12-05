/**
 * Procedural 8-Directional Wolf Barbarian Pixel Art Sprite Engine (100x100 Native + 8-Frame System)
 * Strictly matches the Royal Knight's 100x100 chibi pixel art style, proportions,
 * #161922 outer outline, value-ramp shading, and ground shadow.
 *
 * Refined 100x100 Details:
 * - Sculpted brown wolf-head hood with inner-shaded round ears, wolf snout ridge, and curved ivory fangs
 * - Refined expressive face with sclera/iris eyes, furrowed brows, nose bridge, diagonal red scar,
 *   snarling teeth / wide roaring jaw, and layered grey beard locks
 * - Bare muscular chest with sculpted pectorals & stitched brown diagonal leather strap
 * - Scalloped fur-trimmed brown belt with engraved round bronze buckle
 * - Shaggy fur-cuffed brown boots
 * - Prop: Big bevel-edged grey steel greataxe held in the right hand
 * - All 10 standard 8-frame animations across 8 directions
 */

import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import {
  drawAngryRoarCallout,
  drawBarbarianMoveFlameWisps,
  drawBarbarianRageFlames,
  drawMeleeSwipeArc,
  mirrorCanvasX,
} from './spriteVfx';

const BARB_PAL = {
  outline: hex('#161922'),
  // Brown wolf-head helmet, pointed ears, snout & ivory fangs
  wolfHi: hex('#b5764c'),
  wolfLit: hex('#8a5230'),
  wolfMid: hex('#66391e'),
  wolfDark: hex('#452411'),
  wolfNose: hex('#1e1310'),
  wolfNoseHi: hex('#593b2e'),
  earInner: hex('#2b160a'),
  earPink: hex('#7c4638'),
  fangWhite: hex('#f8fafc'),
  fangShade: hex('#cbd5e1'),
  scarRed: hex('#d94654'),
  scarHi: hex('#f27e89'),
  // Bare muscular chest & smoothed face
  skinHi: hex('#f7cfb0'),
  skinSoft: hex('#eab288'),
  skinLit: hex('#dc9e72'),
  skinShadow: hex('#b87850'),
  skinMid: hex('#a66742'),
  skinDark: hex('#7d472b'),
  eyeWhite: hex('#f3eee8'),
  eyeDark: hex('#1c1926'),
  mouthDark: hex('#281114'),
  tongueRed: hex('#b93848'),
  snarlWhite: hex('#f8fafc'),
  // Grey beard
  beardHi: hex('#eef2f6'),
  beardLit: hex('#cbd5e1'),
  beardMid: hex('#94a3b8'),
  beardDark: hex('#5b667d'),
  // Brown diagonal strap & belt
  strapLit: hex('#9e603a'),
  strapDark: hex('#693b20'),
  beltLit: hex('#7d4827'),
  beltDark: hex('#4f2b16'),
  buckleLit: hex('#eab846'),
  buckleDark: hex('#9c7018'),
  // Fluffy fur trim & fur boots
  furHi: hex('#f5f1e8'),
  furLit: hex('#dcd5c7'),
  furMid: hex('#a8a092'),
  pantsMid: hex('#4b5366'),
  pantsDark: hex('#343a48'),
  bootLit: hex('#693b20'),
  bootDark: hex('#3b2214'),
  // Big grey axe
  axeEdge: hex('#f8fafc'),
  axeLit: hex('#c4cfdf'),
  axeMid: hex('#8f9cb3'),
  axeDark: hex('#5b667d'),
  haftLit: hex('#945936'),
  haftDark: hex('#4f2b16'),
  // FX
  rageOuter: [185, 28, 28, 185] as ColorRGBA,
  rageMid: [220, 38, 38, 215] as ColorRGBA,
  rageSpark: [254, 202, 202, 235] as ColorRGBA,
  steamHi: [248, 250, 252, 215] as ColorRGBA,
  steamMid: [203, 213, 225, 165] as ColorRGBA,
  superGlowOuter: [245, 158, 11, 165] as ColorRGBA,
  superGlowCore: [254, 240, 138, 225] as ColorRGBA,
  superSwipeCore: [241, 245, 249, 235] as ColorRGBA,
  superSwipeTrail: [251, 146, 60, 180] as ColorRGBA,
  slashFlash: [241, 245, 249, 225] as ColorRGBA,
  dustLit: [226, 232, 240, 210] as ColorRGBA,
  dustMid: [148, 163, 184, 170] as ColorRGBA,
  surpriseGold: [250, 204, 21, 240] as ColorRGBA,
};

function drawBarbarianAxe(
  fg: ScaledPixelGrid,
  hx: number,
  hy: number,
  dirX: number,
  dirY: number,
  haftLen = 10,
  headScale = 1.0
) {
  const b = BARB_PAL;
  const mag = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / mag;
  const uy = dirY / mag;
  const px = -uy;
  const py = ux;

  // Iron pommel cap
  fg.set(hx - ux * 1.5, hy - uy * 1.5, b.axeMid);

  // Hardwood haft with grip wrap near hand
  for (let d = -1.0; d <= haftLen; d += 0.25) {
    const col = d < 1.8 ? b.haftDark : d % 1.4 < 0.7 ? b.haftLit : b.strapDark;
    fg.set(hx + ux * d, hy + uy * d, col);
  }

  // Big curved double-bit waraxe head near tip of haft
  const headCenter = haftLen - 1.6;
  const cx = hx + ux * headCenter;
  const cy = hy + uy * headCenter;

  // Riveted iron socket collar
  fg.set(cx, cy, b.axeDark);
  fg.set(cx + ux * 0.8, cy + uy * 0.8, b.axeLit);

  // Curved crescent double-sided waraxe blades with swept horns & bright curved edge
  const wMin = -2.45 * headScale;
  const wMax = 2.7 * headScale;
  const wMid = 0.12 * headScale;
  const wSpan = 2.6 * headScale;
  for (const side of [-1, 1]) {
    for (let w = wMin; w <= wMax; w += 0.22) {
      const u = (w - wMid) / wSpan;
      const tMax = (3.02 - 0.92 * u * u) * headScale;
      const hornFrac = Math.max(0, (Math.abs(w) - 0.82 * headScale) / (1.88 * headScale));
      const tMin = (0.45 + 1.64 * Math.pow(hornFrac, 1.32)) * headScale;
      if (tMax < tMin) continue;

      for (let t = tMin; t <= tMax; t += 0.22) {
        const pxPos = cx + px * (t * side) + ux * w;
        const pyPos = cy + py * (t * side) + uy * w;
        const edgeDist = tMax - t;
        const isEdge = edgeDist <= 0.52 * headScale;
        const isBevel = edgeDist <= 1.02 * headScale && !isEdge;
        const col = isEdge
          ? b.axeEdge
          : isBevel
          ? b.axeLit
          : w > 0.2
          ? b.axeLit
          : w > -0.8
          ? b.axeMid
          : b.axeDark;
        fg.set(pxPos, pyPos, col);
      }
    }
  }

  // Top spike on haft end
  fg.set(hx + ux * (haftLen + 0.85), hy + uy * (haftLen + 0.85), b.axeEdge);
}

interface BarbPoseOpts {
  legL?: number;
  legR?: number;
  axeWindup?: number;
  attackFrame?: number;
  chestPound?: boolean;
  rageFace?: boolean;
  roarPose?: boolean;
  dangling?: boolean;
  oneHandGrab?: boolean;
  dangleSway?: number;
  armsUp?: boolean;
  squash?: boolean;
  stretch?: boolean;
  faceMood?: 'normal' | 'surprised' | 'scared';
  spinSpinYaw?: number;
}

interface AttackAxePose {
  hx: number;
  hy: number;
  dx: number;
  dy: number;
  len: number;
  behind: boolean;
}

function getBarbarianBaseAttackPose(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  flipLookX: boolean,
  bx: number,
  cy: number,
  kFrame: number
): AttackAxePose {
  if (base === 'S') {
    switch (kFrame) {
      case 0:
        return { hx: bx - 5, hy: cy, dx: -0.7, dy: -0.8, len: 10, behind: false };
      case 1:
        return { hx: bx - 5, hy: cy - 2, dx: -0.95, dy: -0.35, len: 10, behind: false };
      case 2:
        return { hx: bx - 4, hy: cy - 1, dx: -0.75, dy: 0.55, len: 10, behind: false };
      case 3:
        return { hx: bx - 1, hy: cy + 2, dx: 0.25, dy: 1.0, len: 9, behind: false };
      case 4:
        return { hx: bx + 3, hy: cy + 2, dx: 0.9, dy: 0.45, len: 9, behind: false };
      default:
        return { hx: bx - 4, hy: cy + 2, dx: -0.4, dy: -0.9, len: 10, behind: false };
    }
  }
  if (base === 'SE' && flipLookX) {
    switch (kFrame) {
      case 0:
        return { hx: bx - 4, hy: cy, dx: -0.15, dy: -1.0, len: 10, behind: false };
      case 1:
        return { hx: bx + 1, hy: cy - 4, dx: 0.85, dy: -0.55, len: 10, behind: true };
      case 2:
        return { hx: bx - 3, hy: cy - 2, dx: -0.7, dy: -0.7, len: 10, behind: false };
      case 3:
        return { hx: bx - 3, hy: cy + 1, dx: -0.85, dy: 0.65, len: 9, behind: false };
      case 4:
        return { hx: bx - 2, hy: cy + 2, dx: -0.25, dy: 0.95, len: 8, behind: false };
      default:
        return { hx: bx - 4, hy: cy + 2, dx: -0.35, dy: -0.95, len: 10, behind: false };
    }
  }
  if (base === 'SE') {
    switch (kFrame) {
      case 0:
        return { hx: bx - 5, hy: cy, dx: -0.65, dy: -0.8, len: 10, behind: false };
      case 1:
        return { hx: bx - 5, hy: cy - 2, dx: -0.95, dy: -0.4, len: 10, behind: false };
      case 2:
        return { hx: bx - 1, hy: cy - 2, dx: 0.75, dy: -0.65, len: 10, behind: false };
      case 3:
        return { hx: bx + 2, hy: cy + 1, dx: 0.85, dy: 0.65, len: 9, behind: false };
      case 4:
        return { hx: bx + 1, hy: cy + 2, dx: 0.3, dy: 0.95, len: 8, behind: false };
      default:
        return { hx: bx - 3, hy: cy + 2, dx: -0.35, dy: -0.95, len: 10, behind: false };
    }
  }
  if (base === 'E') {
    switch (kFrame) {
      case 0:
        return { hx: bx, hy: cy, dx: -0.25, dy: -1.0, len: 10, behind: false };
      case 1:
        return { hx: bx - 2, hy: cy - 1, dx: -0.75, dy: -0.7, len: 10, behind: false };
      case 2:
        return { hx: bx + 1, hy: cy - 2, dx: 0.75, dy: -0.7, len: 10, behind: false };
      case 3:
        return { hx: bx + 2, hy: cy, dx: 1.0, dy: 0.15, len: 9, behind: false };
      case 4:
        return { hx: bx + 2, hy: cy + 2, dx: 0.75, dy: 0.7, len: 9, behind: false };
      default:
        return { hx: bx + 2, hy: cy + 2, dx: 0.55, dy: -0.85, len: 10, behind: false };
    }
  }
  if (base === 'W') {
    switch (kFrame) {
      case 0:
        return { hx: bx, hy: cy, dx: 0.25, dy: -1.0, len: 10, behind: true };
      case 1:
        return { hx: bx + 2, hy: cy - 1, dx: 0.75, dy: -0.7, len: 10, behind: true };
      case 2:
        return { hx: bx - 1, hy: cy - 2, dx: -0.75, dy: -0.7, len: 10, behind: true };
      case 3:
        return { hx: bx - 3, hy: cy, dx: -1.0, dy: 0.15, len: 10, behind: true };
      case 4:
        return { hx: bx - 2, hy: cy + 2, dx: -0.75, dy: 0.7, len: 10, behind: true };
      default:
        return { hx: bx - 1.5, hy: cy + 2, dx: -0.65, dy: -0.85, len: 10.5, behind: true };
    }
  }
  if (base === 'NE' && flipLookX) {
    switch (kFrame) {
      case 0:
        return { hx: bx + 5, hy: cy + 1, dx: 0.65, dy: -0.75, len: 9, behind: true };
      case 1:
        return { hx: bx + 5, hy: cy, dx: 0.95, dy: -0.2, len: 9, behind: true };
      case 2:
        return { hx: bx + 3, hy: cy - 3, dx: 0.1, dy: -1.0, len: 10, behind: true };
      case 3:
        return { hx: bx - 4, hy: cy - 2, dx: -0.85, dy: -0.65, len: 10, behind: true };
      case 4:
        return { hx: bx - 5, hy: cy - 1, dx: -0.95, dy: -0.1, len: 9, behind: false };
      default:
        return { hx: bx + 4, hy: cy + 1, dx: 0.35, dy: -0.95, len: 10, behind: true };
    }
  }
  if (base === 'NE') {
    switch (kFrame) {
      case 0:
        return { hx: bx + 5, hy: cy + 1, dx: 0.65, dy: -0.75, len: 9, behind: true };
      case 1:
        return { hx: bx + 5, hy: cy + 2, dx: 0.95, dy: 0.25, len: 9, behind: true };
      case 2:
        return { hx: bx + 5, hy: cy - 1, dx: 0.8, dy: -0.6, len: 10, behind: true };
      case 3:
        return { hx: bx + 4, hy: cy - 3, dx: 0.6, dy: -0.85, len: 10, behind: true };
      case 4:
        return { hx: bx - 3, hy: cy - 4, dx: -0.6, dy: -0.85, len: 9, behind: true };
      default:
        return { hx: bx + 4, hy: cy + 1, dx: 0.4, dy: -0.9, len: 10, behind: true };
    }
  }
  switch (kFrame) {
    case 0:
      return { hx: bx + 5, hy: cy + 1, dx: 0.65, dy: -0.75, len: 9, behind: true };
    case 1:
      return { hx: bx + 5, hy: cy - 1, dx: 0.95, dy: -0.4, len: 9, behind: true };
    case 2:
      return { hx: bx + 5, hy: cy - 3, dx: 0.5, dy: -0.9, len: 10, behind: true };
    case 3:
      return { hx: bx - 3, hy: cy - 5, dx: -0.45, dy: -0.95, len: 9, behind: true };
    case 4:
      return { hx: bx - 5, hy: cy - 2, dx: -0.9, dy: -0.4, len: 9, behind: true };
    default:
      return { hx: bx + 4, hy: cy + 1, dx: 0.4, dy: -0.9, len: 10, behind: true };
  }
}

function getBarbarianAttackAxePose(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  flipLookX: boolean,
  bx: number,
  cy: number,
  frame: number
): AttackAxePose {
  const lerpPose = (a: AttackAxePose, b: AttackAxePose, t: number): AttackAxePose => ({
    hx: a.hx + (b.hx - a.hx) * t,
    hy: a.hy + (b.hy - a.hy) * t,
    dx: a.dx + (b.dx - a.dx) * t,
    dy: a.dy + (b.dy - a.dy) * t,
    len: a.len + (b.len - a.len) * t,
    behind: t < 0.5 ? a.behind : b.behind,
  });

  const p0 = getBarbarianBaseAttackPose(base, flipLookX, bx, cy, 0);
  const p1 = getBarbarianBaseAttackPose(base, flipLookX, bx, cy, 1);
  const p2 = getBarbarianBaseAttackPose(base, flipLookX, bx, cy, 2);
  const p3 = getBarbarianBaseAttackPose(base, flipLookX, bx, cy, 3);
  const p4 = getBarbarianBaseAttackPose(base, flipLookX, bx, cy, 4);
  const p5 = getBarbarianBaseAttackPose(base, flipLookX, bx, cy, 5);

  switch (frame) {
    case 0:
      return lerpPose(p5, p0, 0.55);
    case 1:
      return p0;
    case 2:
      return p1;
    case 3:
      return p2;
    case 4:
      return p3;
    case 5:
      return p4;
    case 6:
      return lerpPose(p4, p5, 0.55);
    default:
      return p5;
  }
}

function drawWolfEar(
  g: ScaledPixelGrid['grid'],
  baseCx: number,
  baseY: number,
  tipX: number,
  tipY: number,
  baseHalfW: number,
  litEdgeSign: -1 | 1,
  showInner: boolean
) {
  const b = BARB_PAL;
  const steps = Math.max(4, Math.round(baseY - tipY));
  for (let row = 0; row <= steps; row++) {
    const t = row / steps;
    const cy = Math.round(baseY - row);
    const cx = baseCx + (tipX - baseCx) * t;
    const halfW = Math.max(0.4, baseHalfW * (1 - t * 0.92));
    const xStart = Math.round(cx - halfW);
    const xEnd = Math.round(cx + halfW);
    for (let x = xStart; x <= xEnd; x++) {
      const rel = halfW > 0.5 ? (x - cx) / halfW : 0;
      const isLitRim = litEdgeSign > 0 ? rel >= 0.45 : rel <= -0.45;
      const isOuter = Math.abs(rel) >= 0.55;
      let col = isLitRim ? b.wolfHi : isOuter ? b.wolfMid : b.wolfLit;
      if (showInner && t >= 0.12 && t <= 0.72 && Math.abs(rel) < 0.48) {
        col = t < 0.34 ? b.earPink : b.earInner;
      }
      g.set(x, cy, col);
    }
  }
}

function drawWolfFang(
  g: ScaledPixelGrid['grid'],
  centerX: number,
  topY: number,
  length: number,
  topHalfW: number,
  shadeSide: number,
  curveX = 0
) {
  const b = BARB_PAL;
  const steps = Math.max(3, Math.round(length));
  for (let row = 0; row <= steps; row++) {
    const t = row / steps;
    const cy = Math.round(topY + row);
    const cx = centerX + curveX * t * t;
    const halfW = Math.max(0.25, topHalfW * (1 - Math.pow(t, 0.85)));
    const xStart = Math.round(cx - halfW);
    const xEnd = Math.round(cx + halfW);
    for (let x = xStart; x <= xEnd; x++) {
      const isShaded =
        t < 0.85 &&
        halfW >= 0.8 &&
        (shadeSide < 0 ? x <= Math.round(cx - halfW * 0.35) : x >= Math.round(cx + halfW * 0.35));
      g.set(x, cy, isShaded ? b.fangShade : b.fangWhite);
    }
  }
}

function drawWolfFurSpike(
  g: ScaledPixelGrid['grid'],
  baseCx: number,
  baseCy: number,
  tipX: number,
  tipY: number,
  baseHalfW: number,
  baseCol: ColorRGBA,
  litCol: ColorRGBA,
  droopY = 0
) {
  const dx = tipX - baseCx;
  const dy = tipY - baseCy;
  const dist = Math.hypot(dx, dy) || 1;
  const steps = Math.max(3, Math.ceil(dist * 1.5));
  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy;
  const py = ux;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = baseCx + dx * t;
    const cy = baseCy + dy * t + droopY * t * t;
    const hw = Math.max(0.25, baseHalfW * (1 - t * 0.88));
    for (let w = -hw; w <= hw; w += 0.5) {
      const col = w < 0 && t > 0.15 ? litCol : baseCol;
      g.set(Math.round(cx + px * w), Math.round(cy + py * w), col);
    }
  }
}

function drawWolfPeltXMark(g: ScaledPixelGrid['grid'], cx: number, cy: number, angry: boolean) {
  const b = BARB_PAL;
  const col = angry ? b.scarHi : b.scarRed;
  g.line(cx - 1.5, cy - 1.5, cx + 1.5, cy + 1.5, col);
  g.line(cx - 1.5, cy + 1.5, cx + 1.5, cy - 1.5, col);
  g.set(cx, cy, b.scarRed);
}

function drawRefinedBarbarianFace(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  hy: number,
  hTilt: number,
  opts: BarbPoseOpts,
  flipLookX: boolean
) {
  const b = BARB_PAL;
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const hpx = fg.sx(bx);
  const hpy = fg.sy(hy + hTilt);
  const angry = opts.rageFace || opts.roarPose;
  const scared = opts.faceMood === 'scared';

  const napeDrop = (opts.stretch ? 3 : 0) + (hTilt < 0 ? 2 : 0);

  if (base === 'S') {
    // Shaggy curved wolf-fur locks framing the sides of the jaw & neck
    g.ellipse(hpx - 9.8, hpy + 0.5, 3.8, 5.2, b.wolfDark);
    g.ellipse(hpx + 9.8, hpy + 0.5, 3.8, 5.2, b.wolfDark);
    g.ellipse(hpx - 9.4, hpy - 1.5, 3.2, 4.0, b.wolfMid);
    g.ellipse(hpx + 9.4, hpy - 1.5, 3.2, 4.0, b.wolfMid);
    drawWolfFurSpike(g, hpx - 10, hpy - 6, hpx - 13.5, hpy - 3, 2.4, b.wolfMid, b.wolfLit, 1.5);
    drawWolfFurSpike(g, hpx + 10, hpy - 6, hpx + 13.5, hpy - 3, 2.4, b.wolfMid, b.wolfLit, 1.5);
    drawWolfFurSpike(g, hpx - 10, hpy - 1, hpx - 13, hpy + 3, 2.5, b.wolfMid, b.wolfHi, 1.5);
    drawWolfFurSpike(g, hpx + 10, hpy - 1, hpx + 13, hpy + 3, 2.5, b.wolfMid, b.wolfHi, 1.5);
    drawWolfFurSpike(g, hpx - 8.5, hpy + 3, hpx - 10, hpy + 7.5, 2.3, b.wolfDark, b.wolfMid, 1.0);
    drawWolfFurSpike(g, hpx + 8.5, hpy + 3, hpx + 10, hpy + 7.5, 2.3, b.wolfDark, b.wolfMid, 1.0);

    // Smooth rounded face with deep wolf-visor shadow cast across where the eyes would be
    g.ellipse(hpx, hpy + 0.6, 7.2, 4.8, b.skinLit);
    g.ellipse(hpx, hpy + 1.8, 5.2, 2.8, b.skinSoft);
    g.ellipse(hpx, hpy - 2.0, 7.4, 3.0, b.skinShadow);
    g.ellipse(hpx - 3.4, hpy - 1.0, 2.5, 1.7, b.skinShadow);
    g.ellipse(hpx + 3.4, hpy - 1.0, 2.5, 1.7, b.skinShadow);
    g.ellipse(hpx, hpy - 3.1, 7.3, 2.4, b.skinMid);
    g.ellipse(hpx, hpy - 3.8, 7.2, 2.1, b.skinDark);
    g.ellipse(hpx - 3.5, hpy - 2.1, 2.4, 1.5, b.skinDark);
    g.ellipse(hpx + 3.5, hpy - 2.1, 2.4, 1.5, b.skinDark);
    g.ellipse(hpx, hpy - 2.6, 2.3, 1.8, b.skinDark);
    g.ellipse(hpx, hpy + 1.1, 1.4, 1.1, b.skinHi);
    g.set(hpx, hpy + 2.1, b.skinShadow);

    // Cheek scar beneath fangs
    g.line(hpx - 6, hpy + 1, hpx - 3, hpy + 3, b.scarRed);
    g.set(hpx - 5, hpy + 2, angry ? b.scarHi : b.scarRed);

    // Reference-style wolf muzzle: wide upper snout bridge at brow level + curved jaw arch + black nose
    g.ellipse(hpx, hpy - 8.4, 5.4, 3.6, b.wolfLit);
    g.ellipse(hpx, hpy - 9.4, 4.2, 2.4, b.wolfHi);
    g.ellipse(hpx, hpy - 6.0, 4.2, 2.0, b.wolfMid);
    g.line(hpx - 9, hpy - 5.2, hpx - 3, hpy - 4.6, b.wolfDark);
    g.line(hpx + 3, hpy - 4.6, hpx + 9, hpy - 5.2, b.wolfDark);
    g.ellipse(hpx, hpy - 5.6, 2.1, 1.4, b.wolfNose);
    g.set(hpx - 1, hpy - 6.4, b.wolfNoseHi);
    drawWolfPeltXMark(g, hpx - 8.5, hpy - 7.5, Boolean(angry));

    // Strictly TWO wolf helmet fangs hanging from the upper jaw
    drawWolfFang(g, hpx - 6.4, hpy - 5.2, 7.6, 1.65, -1, 0.7);
    drawWolfFang(g, hpx + 6.4, hpy - 5.2, 7.6, 1.65, 1, -0.7);

    // Smoothened layered grey beard
    g.ellipse(hpx, hpy + 7.2, 8.2, 4.8, b.beardDark);
    g.ellipse(hpx, hpy + 6.4, 7.6, 4.2, b.beardMid);
    g.ellipse(hpx, hpy + 5.6, 6.4, 3.3, b.beardLit);
    g.ellipse(hpx - 2.6, hpy + 3.6, 2.6, 1.4, b.beardHi);
    g.ellipse(hpx + 2.6, hpy + 3.6, 2.6, 1.4, b.beardHi);
    g.ellipse(hpx, hpy + 7.6, 2.4, 2.4, b.beardHi);

    if (opts.roarPose) {
      g.ellipse(hpx, hpy + 4.4, 3.6, 2.6, b.mouthDark);
      g.ellipse(hpx, hpy + 5.4, 2.0, 1.2, b.tongueRed);
      g.set(hpx - 2, hpy + 3, b.snarlWhite);
      g.set(hpx + 2, hpy + 3, b.snarlWhite);
      g.set(hpx - 2, hpy + 6, b.snarlWhite);
      g.set(hpx + 2, hpy + 6, b.snarlWhite);
    } else if (opts.rageFace) {
      g.ellipse(hpx, hpy + 3.8, 3.2, 1.3, b.mouthDark);
      g.line(hpx - 2, hpy + 4, hpx + 2, hpy + 4, b.snarlWhite);
    } else if (scared) {
      g.ellipse(hpx, hpy + 4.2, 1.8, 2.0, b.mouthDark);
    } else {
      g.line(hpx - 2, hpy + 3.6, hpx + 2, hpy + 3.6, b.skinDark);
    }
  } else if (base === 'SE') {
    const fCenter = hpx + 2 * fSign;

    // Swept-back shaggy wolf mane covering the back & side of the neck (matches reference outline)
    g.ellipse(hpx - 7.4 * fSign, hpy + 2.6 + napeDrop * 0.4, 5.4, 6.8 + napeDrop * 0.4, b.wolfDark);
    g.ellipse(hpx - 7.4 * fSign, hpy - 0.2 + napeDrop * 0.3, 4.8, 5.6, b.wolfMid);
    g.ellipse(hpx - 6.8 * fSign, hpy - 2.6, 3.6, 4.0, b.wolfLit);
    drawWolfFurSpike(g, hpx - 9.5 * fSign, hpy - 5.5, hpx - 14.5 * fSign, hpy - 2.5, 2.4, b.wolfMid, b.wolfLit, 1.8);
    drawWolfFurSpike(g, hpx - 9.5 * fSign, hpy + 0.2, hpx - 14.2 * fSign, hpy + 4.0, 2.6, b.wolfMid, b.wolfHi, 1.8);
    drawWolfFurSpike(g, hpx - 7.2 * fSign, hpy + 6.0 + napeDrop * 0.5, hpx - 10.2 * fSign, hpy + 10.5 + napeDrop * 0.5, 2.4, b.wolfDark, b.wolfMid, 1.2);
    drawWolfPeltXMark(g, hpx - 6.5 * fSign, hpy - 6.8, Boolean(angry));

    // Smooth 3/4 face with deep wolf-visor shadow cast across where the eyes would be
    g.ellipse(fCenter, hpy + 0.5, 6.2, 4.4, b.skinLit);
    g.ellipse(fCenter + 1 * fSign, hpy + 1.5, 4.4, 2.7, b.skinSoft);
    g.ellipse(fCenter, hpy - 1.9, 6.2, 2.8, b.skinShadow);
    g.ellipse(fCenter + 0.6 * fSign, hpy - 1.0, 4.8, 1.7, b.skinShadow);
    g.ellipse(fCenter, hpy - 3.0, 6.0, 2.2, b.skinMid);
    g.ellipse(fCenter, hpy - 3.7, 5.8, 2.0, b.skinDark);
    g.ellipse(fCenter - 2.4 * fSign, hpy - 2.0, 2.2, 1.5, b.skinDark);
    g.ellipse(fCenter + 2.3 * fSign, hpy - 2.0, 2.3, 1.5, b.skinDark);
    g.ellipse(fCenter + 1.5 * fSign, hpy + 1.1, 1.3, 1.1, b.skinHi);
    g.set(fCenter + 2.0 * fSign, hpy + 2.1, b.skinShadow);

    g.line(fCenter - 4 * fSign, hpy + 1, fCenter - 2 * fSign, hpy + 3, b.scarRed);
    g.set(fCenter - 3 * fSign, hpy + 2, angry ? b.scarHi : b.scarRed);

    // Pronounced forward-projecting 3/4 wolf muzzle & nose for SE / SW
    for (let dx = 1; dx <= 15; dx++) {
      const t = (dx - 1) / 14;
      const top = Math.round(hpy - 11.6 + t * 3.4);
      const bot = Math.round(hpy - 4.6 - t * 1.1);
      for (let y = top; y <= bot; y++) {
        const col = y <= top + 1 ? b.wolfHi : y >= bot - 1 ? b.wolfMid : b.wolfLit;
        g.set(hpx + dx * fSign, y, col);
      }
    }
    g.line(hpx + 2 * fSign, hpy - 11.4, hpx + 11 * fSign, hpy - 9.2, b.wolfHi);
    g.line(fCenter - 6 * fSign, hpy - 4.8, hpx + 13.2 * fSign, hpy - 5.4, b.wolfDark);
    g.ellipse(hpx + 14.2 * fSign, hpy - 7.1, 2.2, 1.45, b.wolfNose);
    g.set(hpx + 13.3 * fSign, hpy - 7.8, b.wolfNoseHi);
    g.set(hpx + 14.3 * fSign, hpy - 7.8, b.wolfNoseHi);

    // Strictly TWO wolf helmet fangs hanging from the upper jaw
    drawWolfFang(g, hpx + 10.6 * fSign, hpy - 5.2, 7.6, 1.65, fSign, -0.55 * fSign);
    drawWolfFang(g, hpx - 3.8 * fSign, hpy - 5.4, 7.6, 1.65, -fSign, 0.55 * fSign);

    // Smoothened layered grey beard
    g.ellipse(fCenter, hpy + 7.0, 7.2, 4.5, b.beardDark);
    g.ellipse(fCenter + 0.5 * fSign, hpy + 6.2, 6.6, 3.9, b.beardMid);
    g.ellipse(fCenter + 1.0 * fSign, hpy + 5.4, 5.4, 3.1, b.beardLit);
    g.ellipse(fCenter + 2.0 * fSign, hpy + 3.6, 2.4, 1.3, b.beardHi);
    g.ellipse(fCenter - 1.5 * fSign, hpy + 4.0, 2.0, 1.2, b.beardHi);
    g.ellipse(fCenter + 0.5 * fSign, hpy + 7.4, 2.2, 2.2, b.beardHi);

    if (opts.roarPose) {
      g.ellipse(fCenter + fSign, hpy + 4.2, 3.0, 2.4, b.mouthDark);
      g.ellipse(fCenter + fSign, hpy + 5.2, 1.8, 1.1, b.tongueRed);
      g.set(fCenter + 2 * fSign, hpy + 3, b.snarlWhite);
      g.set(fCenter + 2 * fSign, hpy + 6, b.snarlWhite);
    } else if (opts.rageFace) {
      g.ellipse(fCenter + fSign, hpy + 3.8, 2.8, 1.2, b.mouthDark);
      g.line(fCenter - 1, hpy + 4, fCenter + 2, hpy + 4, b.snarlWhite);
    } else if (scared) {
      g.ellipse(fCenter + fSign, hpy + 4.2, 1.6, 1.8, b.mouthDark);
    } else {
      g.line(fCenter, hpy + 3.6, fCenter + 2 * fSign, hpy + 3.6, b.skinDark);
    }
  } else if (base === 'E' || base === 'W') {
    const pDir: -1 | 1 = base === 'E' ? 1 : -1;

    // Reference-exact swept-back shaggy wolf mane covering the back of the head & neck
    g.ellipse(hpx - 5.4 * pDir, hpy + 2.8 + napeDrop * 0.5, 7.2, 8.2 + napeDrop * 0.5, b.wolfDark);
    g.ellipse(hpx - 5.0 * pDir, hpy - 0.2 + napeDrop * 0.3, 6.8, 6.8, b.wolfMid);
    g.ellipse(hpx - 6.6 * pDir, hpy + 3.6 + napeDrop * 0.4, 5.2, 5.2, b.wolfMid);
    g.ellipse(hpx - 4.0 * pDir, hpy - 3.6, 5.2, 4.2, b.wolfLit);
    g.ellipse(hpx - 4.8 * pDir, hpy + 2.4 + napeDrop * 0.3, 4.0, 3.8, b.wolfLit);
    drawWolfFurSpike(g, hpx - 9.5 * pDir, hpy - 6.5, hpx - 15.0 * pDir, hpy - 3.5, 2.5, b.wolfMid, b.wolfLit, 2.0);
    drawWolfFurSpike(g, hpx - 9.5 * pDir, hpy - 0.5, hpx - 14.8 * pDir, hpy + 3.5, 2.7, b.wolfMid, b.wolfHi, 2.2);
    drawWolfFurSpike(g, hpx - 8.2 * pDir, hpy + 5.5 + napeDrop * 0.4, hpx - 12.2 * pDir, hpy + 10.0 + napeDrop * 0.4, 2.6, b.wolfDark, b.wolfMid, 1.5);
    drawWolfFurSpike(g, hpx - 3.5 * pDir, hpy + 8.5 + napeDrop * 0.6, hpx - 5.5 * pDir, hpy + 12.8 + napeDrop * 0.6, 2.6, b.wolfDark, b.wolfMid, 0.8);
    drawWolfPeltXMark(g, hpx - 3.5 * pDir, hpy - 6.8, Boolean(angry));

    // Smooth profile face tucked cleanly beneath horizontal wolf jaw with shadowed upper eye region
    g.ellipse(hpx + 4.4 * pDir, hpy + 0.5, 5.0, 4.1, b.skinLit);
    g.ellipse(hpx + 5.8 * pDir, hpy + 1.3, 3.4, 2.4, b.skinSoft);
    g.ellipse(hpx + 4.6 * pDir, hpy - 1.8, 4.9, 2.4, b.skinShadow);
    g.ellipse(hpx + 4.6 * pDir, hpy - 2.9, 4.7, 2.0, b.skinMid);
    g.ellipse(hpx + 4.6 * pDir, hpy - 3.6, 4.5, 1.8, b.skinDark);
    g.ellipse(hpx + 5.6 * pDir, hpy - 1.9, 2.4, 1.4, b.skinDark);
    g.ellipse(hpx + 9.2 * pDir, hpy + 1.0, 1.4, 1.1, b.skinHi);
    g.set(hpx + 9 * pDir, hpy + 2.0, b.skinShadow);

    g.line(hpx + 2 * pDir, hpy + 1, hpx + 4 * pDir, hpy + 3, b.scarRed);
    g.set(hpx + 3 * pDir, hpy + 2, angry ? b.scarHi : b.scarRed);

    // Reference-picture horizontal projecting wolf muzzle + dark nose tip at brow height
    for (let dx = 1; dx <= 13; dx++) {
      const t = (dx - 1) / 12;
      const top = Math.round(hpy - 11.8 + t * 3.0);
      const bot = Math.round(hpy - 4.8 - t * 0.8);
      for (let y = top; y <= bot; y++) {
        const col = y <= top + 1 ? b.wolfHi : y >= bot - 1 ? b.wolfMid : b.wolfLit;
        g.set(hpx + dx * pDir, y, col);
      }
    }
    g.line(hpx + 1 * pDir, hpy - 4.8, hpx + 11 * pDir, hpy - 5.2, b.wolfDark);
    g.ellipse(hpx + 13.0 * pDir, hpy - 7.2, 1.9, 1.4, b.wolfNose);
    g.set(hpx + 12.2 * pDir, hpy - 7.8, b.wolfNoseHi);

    // Strictly TWO wolf helmet fangs framing the shadowed eye & cheek
    drawWolfFang(g, hpx + 10.6 * pDir, hpy - 5.2, 7.6, 1.65, pDir, -0.55 * pDir);
    drawWolfFang(g, hpx + 3.0 * pDir, hpy - 5.2, 7.2, 1.55, -pDir, 0.25 * pDir);

    // Smoothened profile grey beard
    g.ellipse(hpx + 4.5 * pDir, hpy + 6.8, 5.2, 4.3, b.beardDark);
    g.ellipse(hpx + 5.2 * pDir, hpy + 5.9, 4.6, 3.6, b.beardMid);
    g.ellipse(hpx + 5.8 * pDir, hpy + 5.2, 3.6, 2.8, b.beardLit);
    g.ellipse(hpx + 6.5 * pDir, hpy + 3.6, 2.0, 1.2, b.beardHi);
    g.ellipse(hpx + 5.5 * pDir, hpy + 7.2, 1.8, 2.0, b.beardHi);

    if (opts.roarPose) {
      g.ellipse(hpx + 6.5 * pDir, hpy + 4.0, 2.4, 2.1, b.mouthDark);
      g.ellipse(hpx + 7.0 * pDir, hpy + 4.9, 1.4, 1.0, b.tongueRed);
      g.set(hpx + 8 * pDir, hpy + 3, b.snarlWhite);
    } else if (opts.rageFace) {
      g.ellipse(hpx + 6.5 * pDir, hpy + 3.6, 2.2, 1.1, b.mouthDark);
      g.line(hpx + 5 * pDir, hpy + 4, hpx + 8 * pDir, hpy + 4, b.snarlWhite);
    } else if (scared) {
      g.ellipse(hpx + 6.5 * pDir, hpy + 4.0, 1.4, 1.6, b.mouthDark);
    } else {
      g.line(hpx + 6 * pDir, hpy + 3.5, hpx + 8 * pDir, hpy + 3.5, b.skinDark);
    }
  } else if (base === 'NE') {
    // NE / NW: 45-degree away tilt with reference-style wolf muzzle, two fangs, red X & shaggy back mane
    const fDir: -1 | 1 = flipLookX ? -1 : 1;

    g.ellipse(hpx + 7.2 * fDir, hpy + 0.1, 2.8, 3.5, b.skinLit);
    g.ellipse(hpx + 7.4 * fDir, hpy - 1.6, 2.6, 1.6, b.skinShadow);
    g.ellipse(hpx + 7.4 * fDir, hpy - 2.4, 2.5, 1.6, b.skinDark);
    g.set(hpx + 8 * fDir, hpy + 1, b.scarRed);
    g.ellipse(hpx + 6.4 * fDir, hpy + 5.8, 3.4, 3.4, b.beardDark);
    g.ellipse(hpx + 7.3 * fDir, hpy + 5.0, 2.8, 2.8, b.beardMid);
    g.ellipse(hpx + 8.0 * fDir, hpy + 4.4, 2.0, 2.0, b.beardLit);
    g.set(hpx + 8 * fDir, hpy + 4, b.beardHi);

    // Bushy wolf-pelt mane draped over the back & side of the neck with short curved fur locks
    g.ellipse(hpx - 2.0 * fDir, hpy + 3.2 + napeDrop * 0.5, 11.0, 8.2 + napeDrop * 0.5, b.wolfDark);
    g.ellipse(hpx - 5.2 * fDir, hpy + 2.4 + napeDrop * 0.4, 6.8, 6.2, b.wolfMid);
    g.ellipse(hpx + 1.5 * fDir, hpy + 2.8 + napeDrop * 0.4, 6.0, 5.8, b.wolfMid);
    g.ellipse(hpx - 2.5 * fDir, hpy - 1.0, 7.6, 5.4, b.wolfMid);
    g.ellipse(hpx - 4.0 * fDir, hpy - 2.2, 4.8, 3.8, b.wolfLit);
    g.ellipse(hpx - 1.5 * fDir, hpy + 3.6 + napeDrop * 0.3, 5.2, 3.8, b.wolfLit);
    g.ellipse(hpx - 2.5 * fDir, hpy - 5.0, 4.2, 2.2, b.wolfHi);

    drawWolfFurSpike(g, hpx - 8 * fDir, hpy - 6, hpx - 13.5 * fDir, hpy - 3, 2.5, b.wolfMid, b.wolfLit, 1.8);
    drawWolfFurSpike(g, hpx - 9 * fDir, hpy + 0, hpx - 13.8 * fDir, hpy + 4, 2.7, b.wolfMid, b.wolfHi, 1.8);
    drawWolfFurSpike(g, hpx - 6 * fDir, hpy + 7.5 + napeDrop * 0.5, hpx - 9.0 * fDir, hpy + 11.8 + napeDrop * 0.5, 2.6, b.wolfDark, b.wolfMid, 1.0);
    drawWolfFurSpike(g, hpx - 1 * fDir, hpy + 9.0 + napeDrop * 0.6, hpx - 2 * fDir, hpy + 13.0 + napeDrop * 0.6, 2.7, b.wolfDark, b.wolfLit, 0.6);
    drawWolfFurSpike(g, hpx + 4 * fDir, hpy + 7.5 + napeDrop * 0.5, hpx + 4 * fDir, hpy + 11.4 + napeDrop * 0.5, 2.4, b.wolfDark, b.wolfMid, 0.8);
    drawWolfPeltXMark(g, hpx - 2.5 * fDir, hpy - 6.5, Boolean(angry));

    // Projecting wolf muzzle & dark nose tip silhouetted horizontally
    for (let dx = 4; dx <= 13; dx++) {
      const t = (dx - 4) / 9;
      const top = Math.round(hpy - 11.5 + t * 2.5);
      const bot = Math.round(hpy - 4.8 - t * 0.7);
      for (let y = top; y <= bot; y++) {
        const col = y <= top + 1 ? b.wolfHi : y >= bot - 1 ? b.wolfMid : b.wolfLit;
        g.set(hpx + dx * fDir, y, col);
      }
    }
    g.ellipse(hpx + 12.8 * fDir, hpy - 7.0, 1.8, 1.3, b.wolfNose);
    g.set(hpx + 12.0 * fDir, hpy - 7.6, b.wolfNoseHi);

    // Two curved wolf fangs hanging under the protruding muzzle
    drawWolfFang(g, hpx + 11.0 * fDir, hpy - 5.2, 7.2, 1.55, fDir, -0.5 * fDir);
    drawWolfFang(g, hpx + 6.2 * fDir, hpy - 5.2, 5.8, 1.3, fDir, 0);
  } else {
    // N: pure back view — thick bushy wolf-pelt mane completely covering the neck with short curved locks
    g.ellipse(hpx, hpy + 3.2 + napeDrop * 0.5, 12.2, 8.2 + napeDrop * 0.5, b.wolfDark);
    g.ellipse(hpx - 5.4, hpy + 2.8 + napeDrop * 0.4, 7.0, 6.6, b.wolfMid);
    g.ellipse(hpx + 5.4, hpy + 2.8 + napeDrop * 0.4, 7.0, 6.6, b.wolfMid);
    g.ellipse(hpx, hpy + 1.2 + napeDrop * 0.3, 9.4, 6.8, b.wolfMid);
    g.ellipse(hpx - 3.5, hpy - 1.2, 5.2, 4.4, b.wolfLit);
    g.ellipse(hpx + 3.5, hpy - 1.2, 5.2, 4.4, b.wolfLit);
    g.ellipse(hpx, hpy - 3.5, 6.2, 3.6, b.wolfLit);
    g.ellipse(hpx, hpy + 4.4 + napeDrop * 0.3, 5.8, 4.2, b.wolfLit);
    g.ellipse(hpx, hpy - 5.2, 4.0, 2.0, b.wolfHi);

    drawWolfFurSpike(g, hpx - 10, hpy - 6, hpx - 14, hpy - 3, 2.5, b.wolfMid, b.wolfLit, 1.6);
    drawWolfFurSpike(g, hpx + 10, hpy - 6, hpx + 14, hpy - 3, 2.5, b.wolfMid, b.wolfLit, 1.6);
    drawWolfFurSpike(g, hpx - 10, hpy + 1, hpx - 14, hpy + 4.5, 2.6, b.wolfDark, b.wolfMid, 1.4);
    drawWolfFurSpike(g, hpx + 10, hpy + 1, hpx + 14, hpy + 4.5, 2.6, b.wolfDark, b.wolfMid, 1.4);
    drawWolfFurSpike(g, hpx - 6, hpy + 8.5 + napeDrop * 0.5, hpx - 8, hpy + 12.2 + napeDrop * 0.5, 2.7, b.wolfDark, b.wolfLit, 0.8);
    drawWolfFurSpike(g, hpx, hpy + 9.2 + napeDrop * 0.6, hpx, hpy + 13.2 + napeDrop * 0.6, 2.9, b.wolfMid, b.wolfLit, 0.6);
    drawWolfFurSpike(g, hpx + 6, hpy + 8.5 + napeDrop * 0.5, hpx + 8, hpy + 12.2 + napeDrop * 0.5, 2.7, b.wolfDark, b.wolfLit, 0.8);
  }
}

function drawBarbArm(
  fg: ScaledPixelGrid,
  shX: number,
  shY: number,
  elX: number,
  elY: number,
  hx: number,
  hy: number,
  shaded = false
) {
  const b = BARB_PAL;
  const g = fg.grid;
  const sx0 = fg.sx(shX);
  const sy0 = fg.sy(shY);
  const ex0 = fg.sx(elX);
  const ey0 = fg.sy(elY);
  const hx0 = fg.sx(hx);
  const hy0 = fg.sy(hy);

  const midCol = shaded ? b.skinDark : b.skinMid;
  const litCol = shaded ? b.skinMid : b.skinLit;
  const hiCol = shaded ? b.skinLit : b.skinSoft;

  // Slim smooth upper arm (matching Knight's ~1 virtual px arm thickness)
  const upperSteps = Math.max(4, Math.ceil(Math.hypot(ex0 - sx0, ey0 - sy0) * 0.9));
  for (let i = 0; i <= upperSteps; i++) {
    const t = i / upperSteps;
    const cx = sx0 + (ex0 - sx0) * t;
    const cy = sy0 + (ey0 - sy0) * t;
    g.ellipse(cx + 0.25, cy + 0.3, 1.5, 1.45, midCol);
    g.ellipse(cx, cy, 1.35, 1.3, litCol);
    if (!shaded) g.set(cx - 0.4, cy - 0.4, hiCol);
  }

  // Smooth forearm tapering to wrist (no bulky bracer lumps)
  const foreSteps = Math.max(4, Math.ceil(Math.hypot(hx0 - ex0, hy0 - ey0) * 0.9));
  for (let i = 0; i <= foreSteps; i++) {
    const t = i / foreSteps;
    const cx = ex0 + (hx0 - ex0) * t;
    const cy = ey0 + (hy0 - ey0) * t;
    const r = 1.4 - t * 0.18;
    g.ellipse(cx + 0.25, cy + 0.25, r + 0.1, r + 0.05, midCol);
    g.ellipse(cx, cy, r, r - 0.05, litCol);
    if (!shaded && t < 0.7) g.set(cx - 0.35, cy - 0.35, hiCol);
  }

  // Compact rounded chibi hand/fist (matching Knight's hand scale)
  g.ellipse(hx0 + 0.2, hy0 + 0.2, 1.5, 1.45, midCol);
  g.ellipse(hx0, hy0, 1.45, 1.4, litCol);
  g.set(hx0 - 0.4, hy0 - 0.4, shaded ? b.skinLit : b.skinHi);
}

function drawArmToHand(
  fg: ScaledPixelGrid,
  shX: number,
  shY: number,
  hx: number,
  hy: number,
  outerSign: number,
  shaded = false
) {
  const elX = shX + (hx - shX) * 0.48 + outerSign * 0.7;
  const elY = shY + (hy - shY) * 0.48 + 0.45;
  drawBarbArm(fg, shX, shY, elX, elY, hx, hy, shaded);
}

function drawBarbAxeGripHand(
  fg: ScaledPixelGrid,
  hx: number,
  hy: number,
  shaded = false
) {
  const b = BARB_PAL;
  const g = fg.grid;
  const hx0 = fg.sx(hx);
  const hy0 = fg.sy(hy);
  const midCol = shaded ? b.skinDark : b.skinMid;
  const litCol = shaded ? b.skinMid : b.skinLit;
  const hiCol = shaded ? b.skinLit : b.skinHi;
  g.ellipse(hx0 + 0.2, hy0 + 0.2, 1.55, 1.5, midCol);
  g.ellipse(hx0, hy0, 1.45, 1.4, litCol);
  g.set(hx0 - 0.4, hy0 - 0.4, hiCol);
  g.set(hx0 + 0.4, hy0 - 0.2, hiCol);
}

function drawStandingBarbarian(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  opts: BarbPoseOpts,
  flipLookX = false
) {
  const b = BARB_PAL;
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const legL = opts.legL ?? 0;
  const legR = opts.legR ?? 0;
  const axeWindup = opts.axeWindup ?? 0;
  const stretchOffset = opts.stretch ? -1 : 0;
  const squashOffset = opts.squash ? 1 : 0;
  const grab = Boolean(opts.oneHandGrab);
  const sw = opts.dangleSway ?? 0;
  const kickPhase = opts.dangling && !opts.armsUp ? sw : 0;

  const leftOnViewerLeft = base === 'N' || base === 'NE';
  const hangDx = grab ? (base === 'E' || base === 'W' ? 0 : leftOnViewerLeft ? 1 : -1) : 0;
  const bodySway = opts.dangling ? sw : 0;
  const legSwing = opts.dangling ? sw * 2 : 0;
  const headDrop = grab ? 1 : 0;
  const bx = cx + hangDx + bodySway;

  // 1. FUR-CUFFED BOOTS & LEGS (visible pants aligned cleanly above centered fur cuffs)
  if (opts.dangling) {
    const legEnd = grab ? 5 : 6;
    if (base === 'S' || base === 'N') {
      const lKick = kickPhase > 0 ? -1 : 0;
      const rKick = kickPhase < 0 ? -1 : 0;
      fg.rect(bx - 3 + legSwing, cy + 3, 2, Math.max(1.8, legEnd - 3 + lKick), b.pantsMid);
      fg.rect(bx - 3.5 + legSwing, cy + 4.6 + lKick, 3, 1.4, b.furLit);
      fg.set(bx - 3 + legSwing, cy + 4.6 + lKick, b.furHi);
      fg.rect(bx - 3 + legSwing, cy + 6 + lKick, 2, 1, b.bootDark);

      fg.rect(bx + 2 + legSwing, cy + 3, 2, Math.max(1.8, legEnd - 3 + rKick), b.pantsMid);
      fg.rect(bx + 1.5 + legSwing, cy + 4.6 + rKick, 3, 1.4, b.furLit);
      fg.set(bx + 2 + legSwing, cy + 4.6 + rKick, b.furHi);
      fg.rect(bx + 2 + legSwing, cy + 6 + rKick, 2, 1, b.bootDark);
    } else if (base === 'W') {
      fg.rect(bx + legSwing, cy + 3, 2, 2.2, b.pantsDark);
      fg.rect(bx - 0.5 + legSwing, cy + 4.6, 3, 1.4, b.furMid);
      fg.rect(bx + legSwing, cy + 6, 2, 1, b.bootDark);
      fg.rect(bx - 3 + legSwing, cy + 3, 2, 2.2, b.pantsMid);
      fg.rect(bx - 3.5 + legSwing, cy + 4.6, 3, 1.4, b.furLit);
      fg.rect(bx - 3 + legSwing, cy + 6, 2, 1, b.bootLit);
    } else if (base === 'NE' && flipLookX) {
      fg.rect(bx - 2 + legSwing, cy + 2.6, 2, 2.2, b.pantsDark);
      fg.rect(bx - 2.5 + legSwing, cy + 4.2, 3, 1.4, b.furMid);
      fg.rect(bx - 2 + legSwing, cy + 5.6, 2, 1, b.bootDark);
      fg.rect(bx + 1 + legSwing, cy + 3, 2, 2.2, b.pantsMid);
      fg.rect(bx + 0.5 + legSwing, cy + 4.6, 3, 1.4, b.furLit);
      fg.rect(bx + 1 + legSwing, cy + 6, 2, 1, b.bootLit);
    } else {
      fg.rect(bx - 2 + legSwing, cy + 3, 2, 2.2, b.pantsDark);
      fg.rect(bx - 2.5 + legSwing, cy + 4.6, 3, 1.4, b.furMid);
      fg.rect(bx - 2 + legSwing, cy + 6, 2, 1, b.bootDark);
      fg.rect(bx + 1 + legSwing, cy + 3, 2, 2.2, b.pantsMid);
      fg.rect(bx + 0.5 + legSwing, cy + 4.6, 3, 1.4, b.furLit);
      fg.rect(bx + 1 + legSwing, cy + 6, 2, 1, b.bootLit);
    }
  } else if (opts.squash) {
    fg.rect(bx - 3.5, cy + 3.2, 2.5, 1.4, b.pantsMid);
    fg.rect(bx - 4, cy + 4.2, 3, 1.3, b.furLit);
    fg.rect(bx - 3.5, cy + 5.2, 2.5, 1, b.bootDark);
    fg.rect(bx + 2, cy + 3.2, 2.5, 1.4, b.pantsMid);
    fg.rect(bx + 1.5, cy + 4.2, 3, 1.3, b.furLit);
    fg.rect(bx + 2, cy + 5.2, 2.5, 1, b.bootDark);
  } else if (base === 'S' || base === 'N') {
    const lFootY = cy + 6 + Math.min(0, legL);
    const rFootY = cy + 6 + Math.min(0, legR);
    fg.rect(bx - 3, cy + 3.0, 2, 2.0, b.pantsMid);
    fg.rect(bx - 3.5, lFootY - 1.4, 3, 1.4, b.furLit);
    fg.set(bx - 2.5, lFootY - 1.4, b.furHi);
    fg.rect(bx - 3, lFootY, 2, 1, b.bootDark);

    fg.rect(bx + 2, cy + 3.0, 2, 2.0, b.pantsMid);
    fg.rect(bx + 1.5, rFootY - 1.4, 3, 1.4, b.furLit);
    fg.set(bx + 2.5, rFootY - 1.4, b.furHi);
    fg.rect(bx + 2, rFootY, 2, 1, b.bootDark);
  } else if (base === 'W') {
    const lx = bx - 3 + legL;
    const rx = bx + legR;
    fg.rect(rx, cy + 3.0, 2, 2.0, b.pantsDark);
    fg.rect(rx - 0.5, cy + 4.6, 3, 1.4, b.furMid);
    fg.rect(rx, cy + 6, 2, 1, b.bootDark);

    fg.rect(lx, cy + 3.0, 2, 2.0, b.pantsMid);
    fg.rect(lx - 0.5, cy + 4.6, 3, 1.4, b.furLit);
    fg.set(lx + 0.5, cy + 4.6, b.furHi);
    fg.rect(lx, cy + 6, 2, 1, b.bootLit);
  } else if (base === 'NE') {
    // 45-degree rear-diagonal stance centered under torso/belt: trailing near foot lower/lit, leading far foot higher/shaded
    const nearX = bx + (flipLookX ? 1 + legR : -2 + legL);
    const farX = bx + (flipLookX ? -2 + legL : 1 + legR);
    fg.rect(farX, cy + 2.6, 2, 2.0, b.pantsDark);
    fg.rect(farX - 0.5, cy + 4.2, 3, 1.4, b.furMid);
    fg.rect(farX, cy + 5.6, 2, 1, b.bootDark);

    fg.rect(nearX, cy + 3.0, 2, 2.0, b.pantsMid);
    fg.rect(nearX - 0.5, cy + 4.6, 3, 1.4, b.furLit);
    fg.set(nearX + 0.5, cy + 4.6, b.furHi);
    fg.rect(nearX, cy + 6, 2, 1, b.bootLit);
  } else {
    const lx = bx - 2 + legL;
    const rx = bx + 1 + legR;
    fg.rect(lx, cy + 3.0, 2, 2.0, b.pantsDark);
    fg.rect(lx - 0.5, cy + 4.6, 3, 1.4, b.furMid);
    fg.rect(lx, cy + 6, 2, 1, b.bootDark);

    fg.rect(rx, cy + 3.0, 2, 2.0, b.pantsMid);
    fg.rect(rx - 0.5, cy + 4.6, 3, 1.4, b.furLit);
    fg.set(rx + 0.5, cy + 4.6, b.furHi);
    fg.rect(rx, cy + 6, 2, 1, b.bootLit);
  }

  // 2. ARMS & AXE BEHIND TORSO (far-side left arm in E / SE / NW, and right arm+axe in N / NE / W)
  const attackPose =
    opts.attackFrame !== undefined
      ? getBarbarianAttackAxePose(base, flipLookX, bx, cy, opts.attackFrame)
      : null;

  // Far-side unarmed left arm rendered behind torso so it naturally peeks out in 3/4 & profile views
  if (!grab && !opts.chestPound && opts.spinSpinYaw === undefined) {
    if (base === 'E') {
      if (opts.armsUp) {
        drawBarbArm(fg, bx + 1.0, cy - 1, bx + 2.6, cy - 2.6, bx + 3.2, cy - 4.6, true);
      } else if (opts.dangling) {
        drawBarbArm(fg, bx + 1.0, cy - 1, bx + 2.6, cy + 0.5, bx + 3.6 + sw * 0.5, cy + 2.0, true);
      } else {
        drawBarbArm(
          fg,
          bx + 1.0,
          cy - 1 + squashOffset,
          bx + 2.8,
          cy + 0.6 + squashOffset,
          bx + 4.0 + legL * 0.5,
          cy + 1.9 + squashOffset,
          true
        );
      }
    } else if (base === 'SE' && !flipLookX) {
      if (opts.armsUp) {
        drawBarbArm(fg, bx + 3.4, cy - 1, bx + 4.4, cy - 2.6, bx + 4.0, cy - 4.4, true);
      } else if (opts.dangling) {
        drawBarbArm(fg, bx + 3.4, cy - 1, bx + 4.3, cy + 0.5, bx + 4.3 + sw * 0.4, cy + 2.2, true);
      } else {
        drawBarbArm(
          fg,
          bx + 3.4,
          cy - 1 + squashOffset,
          bx + 4.4,
          cy + 0.6 + squashOffset,
          bx + 4.2 + legL * 0.4,
          cy + 2.3 + squashOffset,
          true
        );
      }
    } else if (base === 'NE' && flipLookX) {
      if (opts.armsUp) {
        drawBarbArm(fg, bx - 3.3, cy - 1, bx - 4.4, cy - 2.6, bx - 4.0, cy - 4.4, true);
      } else if (opts.dangling) {
        drawBarbArm(fg, bx - 3.3, cy - 1, bx - 4.2, cy + 0.5, bx - 4.1 + sw * 0.4, cy + 2.2, true);
      } else {
        drawBarbArm(
          fg,
          bx - 3.3,
          cy - 1 + squashOffset,
          bx - 4.3,
          cy + 0.6 + squashOffset,
          bx - 4.0 + legL * 0.4,
          cy + 2.3 + squashOffset,
          true
        );
      }
    }
  }

  if (attackPose && attackPose.behind) {
    const shX =
      base === 'W' ? bx - 0.6 : base === 'N' || base === 'NE' ? bx + 3.4 : bx - 3.6;
    const outSign = base === 'W' ? -1 : base === 'N' || base === 'NE' ? 1 : -1;
    const isShadedAxe = base === 'W' || (base === 'SE' && flipLookX) || (base === 'NE' && !flipLookX);
    drawArmToHand(fg, shX, cy - 1 + squashOffset, attackPose.hx, attackPose.hy, outSign, isShadedAxe);
    drawBarbarianAxe(fg, attackPose.hx, attackPose.hy, attackPose.dx, attackPose.dy, attackPose.len);
    drawBarbAxeGripHand(fg, attackPose.hx, attackPose.hy, isShadedAxe);
  } else if (!attackPose && opts.spinSpinYaw === undefined && (base === 'N' || base === 'NE' || base === 'W')) {
    if (base === 'W') {
      if (opts.armsUp) {
        drawBarbArm(fg, bx - 0.8, cy - 1, bx - 1.6, cy - 2.2, bx - 2.6, cy - 3.2, true);
        drawBarbarianAxe(fg, bx - 2.6, cy - 3.2, -0.45, -1, 8);
        drawBarbAxeGripHand(fg, bx - 2.6, cy - 3.2, true);
      } else if (opts.dangling && opts.oneHandGrab) {
        drawBarbArm(fg, bx - 0.8, cy - 1, bx - 1.4 + sw * 0.4, cy + 0.6, bx - 2.2 + legSwing, cy + 1.8, true);
        drawBarbarianAxe(fg, bx - 2.2 + legSwing, cy + 1.8, -0.25, 1, 7);
        drawBarbAxeGripHand(fg, bx - 2.2 + legSwing, cy + 1.8, true);
      } else if (opts.dangling) {
        drawBarbArm(fg, bx - 0.8, cy - 1, bx - 1.4, cy + 0.8, bx - 2.8, cy + 0.7, true);
        drawBarbarianAxe(fg, bx - 2.8, cy + 0.7, -0.62, -1, 10.5);
        drawBarbAxeGripHand(fg, bx - 2.8, cy + 0.7, true);
      } else {
        const swX = cx - 3.0;
        const swY = cy + 0.6 - axeWindup + squashOffset;
        drawBarbArm(fg, bx - 0.6, cy - 1 + squashOffset, bx - 1.4, cy + 0.8 + squashOffset, swX, swY, true);
        drawBarbarianAxe(fg, swX, swY, -0.62, -1, 10.5);
        drawBarbAxeGripHand(fg, swX, swY, true);
      }
    } else {
      const shX = bx + 3.4;
      const swX = base === 'NE' && !flipLookX ? bx + 5.0 : bx + 5.4;
      const axeDx = base === 'NE' ? (flipLookX ? 0.2 : 0.55) : 0.3;
      const shadedAxe = base === 'NE' && !flipLookX;
      if (opts.armsUp) {
        drawBarbArm(fg, shX, cy - 1, shX + 1.0, cy - 2.2, swX, cy - 3.2, shadedAxe);
        drawBarbarianAxe(fg, swX, cy - 3.2, axeDx, -1, 8);
        drawBarbAxeGripHand(fg, swX, cy - 3.2, shadedAxe);
      } else if (opts.dangling && opts.oneHandGrab) {
        drawBarbArm(fg, shX, cy - 1, shX + 0.9, cy + 0.6, swX + sw, cy + 1.5, shadedAxe);
        drawBarbarianAxe(fg, swX + sw, cy + 1.5, 0.25, 1, 7);
        drawBarbAxeGripHand(fg, swX + sw, cy + 1.5, shadedAxe);
      } else {
        const swY = cy + 0.5 - axeWindup + squashOffset;
        drawBarbArm(fg, shX, cy - 1 + squashOffset, shX + 1.1, cy + 0.8 + squashOffset, swX, swY, shadedAxe);
        drawBarbarianAxe(fg, swX, swY, axeDx, -1, 10);
        drawBarbAxeGripHand(fg, swX, swY, shadedAxe);
      }
    }
  }

  // 3. BARE MUSCULAR CHEST & SHOULDERS
  const isSideProfile = base === 'E' || base === 'W';
  const isDiagBack = base === 'NE';
  const torsoW = (isSideProfile ? 3.2 : isDiagBack ? 3.8 : 4.4) + (opts.squash ? 1.0 : 0);
  const torsoH = opts.squash ? 2.2 : opts.stretch ? 3.2 : 2.8;
  fg.ellipse(bx, cy - 0.4 + squashOffset * 0.5, torsoW, torsoH, b.skinMid);
  fg.ellipse(
    bx - (isDiagBack ? 0.6 * fSign : 0),
    cy - 0.8 + squashOffset * 0.5,
    torsoW - 1.1,
    torsoH - 0.8,
    b.skinLit
  );
  if (base === 'S' || base === 'SE') {
    fg.set(bx, cy - 1 + squashOffset, b.skinDark);
    fg.set(bx - 1, cy - 1 + squashOffset, b.skinHi);
    fg.set(bx + 1, cy - 1 + squashOffset, b.skinHi);
    const cpx = fg.sx(bx);
    const cpy = fg.sy(cy + squashOffset);
    g.line(cpx, cpy - 5, cpx, cpy + 2, b.skinDark);
    g.line(cpx - 4, cpy - 1, cpx - 1, cpy - 1, b.skinDark);
    g.line(cpx + 1, cpy - 1, cpx + 4, cpy - 1, b.skinDark);
  }

  const heaveY = opts.rageFace ? -2 : -1;
  if (!isSideProfile) {
    const pSpread = opts.squash ? 5 : isDiagBack ? 3.5 : 4;
    const leftY = grab ? -2 : heaveY;
    const rightY = grab ? 0 : heaveY;
    if (isDiagBack) {
      fg.ellipse(bx - pSpread * fSign, cy + heaveY + squashOffset, 1.8, 1.5, b.skinLit);
      fg.ellipse(bx + pSpread * fSign, cy + heaveY - 0.3 + squashOffset, 1.5, 1.3, b.skinMid);
    } else {
      fg.ellipse(bx - pSpread, cy + (leftOnViewerLeft ? leftY : rightY) + squashOffset, 1.8, 1.5, b.skinLit);
      fg.ellipse(bx + pSpread, cy + (leftOnViewerLeft ? rightY : leftY) + squashOffset, 1.8, 1.5, b.skinMid);
    }
  } else {
    fg.ellipse(bx, cy + (grab ? -2 : heaveY) + squashOffset, 2.0, 1.6, b.skinLit);
  }

  // 4. STITCHED BROWN DIAGONAL LEATHER STRAP ACROSS CHEST/BACK
  if (base === 'S') {
    fg.line(bx - 3, cy - 3 + squashOffset, bx + 3, cy + 1 + squashOffset, b.strapDark);
    fg.line(bx - 2, cy - 3 + squashOffset, bx + 3, cy + squashOffset, b.strapLit);
    g.rect(fg.sx(bx - 1), fg.sy(cy - 1.5 + squashOffset), 3, 3, b.buckleLit);
  } else if (base === 'SE') {
    if (flipLookX) {
      fg.line(bx - 3, cy - 3 + squashOffset, bx + 2, cy + 1 + squashOffset, b.strapDark);
      fg.set(bx - 1, cy - 1 + squashOffset, b.strapLit);
    } else {
      fg.line(bx - 3, cy - 3 + squashOffset, bx + 3, cy + 1 + squashOffset, b.strapDark);
      fg.set(bx, cy - 1 + squashOffset, b.strapLit);
    }
  } else if (base === 'E') {
    fg.line(bx - 2, cy - 3 + squashOffset, bx + 3, cy + 1 + squashOffset, b.strapDark);
    fg.set(bx, cy - 1 + squashOffset, b.strapLit);
  } else if (base === 'W') {
    fg.line(bx + 2, cy - 3 + squashOffset, bx - 3, cy + 1 + squashOffset, b.strapDark);
    fg.set(bx, cy - 1 + squashOffset, b.strapLit);
  } else if (base === 'N') {
    fg.line(bx + 3, cy - 3 + squashOffset, bx - 3, cy + 1 + squashOffset, b.strapDark);
    fg.set(bx + 1, cy - 1 + squashOffset, b.strapLit);
  } else {
    fg.line(bx + 3 * fSign, cy - 3 + squashOffset, bx - 3 * fSign, cy + 1 + squashOffset, b.strapDark);
    fg.line(bx + 2 * fSign, cy - 3 + squashOffset, bx - 2 * fSign, cy + squashOffset, b.strapLit);
  }

  // 5. FUR-TRIMMED BROWN BELT WITH ENGRAVED ROUND BRONZE BUCKLE
  const beltY = cy + 1 + squashOffset;
  const bx0 = isSideProfile ? bx - 3 : bx - 4;
  const bw = isSideProfile ? 7 : 9;
  fg.rect(bx0, beltY, bw, 1, b.furLit);
  for (let fx = bx0; fx < bx0 + bw; fx += 1.5) {
    fg.set(fx, beltY, b.furHi);
  }
  fg.rect(bx0, beltY + 1, bw, 2, b.beltLit);
  fg.line(bx0, beltY + 2, bx0 + bw - 1, beltY + 2, b.beltDark);
  if (base !== 'N' && base !== 'NE') {
    const buckleX =
      base === 'S' ? bx : base === 'SE' ? bx + fSign : base === 'W' ? bx - 1.5 : bx + 1.5;
    fg.ellipse(buckleX, beltY + 1.5, 1.35, 1.35, b.buckleLit);
    g.ellipse(fg.sx(buckleX), fg.sy(beltY + 1.5), 2, 2, b.buckleDark);
    g.set(fg.sx(buckleX) - 1, fg.sy(beltY + 1.5) - 1, b.fangWhite);
  }

  // 6. CHEST POUND ARM
  if (opts.chestPound) {
    if (base === 'W') {
      drawBarbArm(fg, bx + 0.4, cy - 1, bx + 1.1, cy + 0.5, bx - 1.2, cy - 0.6, false);
    } else if (base === 'E') {
      drawBarbArm(fg, bx + 0.7, cy - 1, bx + 2.0, cy + 0.4, bx + 1.8, cy - 0.8, true);
    } else if (base === 'N' || base === 'NE') {
      drawBarbArm(fg, bx - 3.4, cy - 1, bx - 4.2, cy + 0.4, bx - 2.6, cy - 0.5, base === 'NE' && flipLookX);
    } else {
      drawBarbArm(fg, bx + 3.5, cy - 1, bx + 4.3, cy + 0.5, bx + 1.6, cy - 0.8, base === 'SE' && !flipLookX);
    }
  }

  // 7. REFINED 100x100 HEAD: WOLF-HEAD HELMET & SMOOTH FACE + GREY BEARD
  const hy = cy - 6 + stretchOffset + squashOffset + headDrop;
  const hTilt = opts.faceMood === 'surprised' || opts.roarPose ? -1 : 0;
  const hpx = fg.sx(bx);
  const hpy = fg.sy(hy + hTilt);

  const headShiftX = isDiagBack ? 1.5 * fSign : base === 'SE' ? -1.0 * fSign : 0;
  const crownRx = isDiagBack ? 11.4 : base === 'SE' ? 11.4 : 12.6;
  g.ellipse(hpx + headShiftX, hpy - 10.2, crownRx, 6.4, b.wolfMid);
  g.ellipse(hpx + headShiftX * 0.8, hpy - 11.4, crownRx - 2.2, 4.8, b.wolfLit);
  g.ellipse(hpx + headShiftX * 0.6, hpy - 13.4, 6.6, 2.6, b.wolfHi);

  // Pointed triangular lupine wolf ears
  if (base === 'E') {
    drawWolfEar(g, hpx - 5, hpy - 14, hpx - 7, hpy - 23, 3.5, -1, false);
    drawWolfEar(g, hpx + 1.5, hpy - 14, hpx + 1.5, hpy - 22, 3.3, 1, true);
  } else if (base === 'W') {
    drawWolfEar(g, hpx + 5, hpy - 14, hpx + 7, hpy - 23, 3.5, 1, false);
    drawWolfEar(g, hpx - 1.5, hpy - 14, hpx - 1.5, hpy - 22, 3.3, -1, true);
  } else if (base === 'SE') {
    drawWolfEar(g, hpx - 8.5 * fSign, hpy - 14, hpx - 11.5 * fSign, hpy - 24, 3.5, -fSign as -1 | 1, true);
    drawWolfEar(g, hpx + 5.8 * fSign, hpy - 14, hpx + 8.2 * fSign, hpy - 24, 3.4, fSign as -1 | 1, true);
  } else if (base === 'NE') {
    drawWolfEar(g, hpx - 5 * fSign, hpy - 14, hpx - 10 * fSign, hpy - 24, 3.5, -fSign as -1 | 1, false);
    drawWolfEar(g, hpx + 5 * fSign, hpy - 14, hpx + 8 * fSign, hpy - 22, 3.1, fSign as -1 | 1, false);
  } else if (base === 'N') {
    drawWolfEar(g, hpx - 9, hpy - 14, hpx - 12, hpy - 24, 3.6, -1, false);
    drawWolfEar(g, hpx + 9, hpy - 14, hpx + 12, hpy - 24, 3.6, 1, false);
  } else {
    drawWolfEar(g, hpx - 9, hpy - 14, hpx - 12, hpy - 24, 3.6, -1, true);
    drawWolfEar(g, hpx + 9, hpy - 14, hpx + 12, hpy - 24, 3.6, 1, true);
  }

  drawRefinedBarbarianFace(fg, base, bx, hy, hTilt, opts, flipLookX);

  // 8. RAISED LEFT-HAND GRABBED ARM
  if (grab) {
    const handY = Math.max(1, cy - 15);
    const handX =
      base === 'E'
        ? cx - 1
        : base === 'W'
        ? cx + 1
        : leftOnViewerLeft
        ? cx + hangDx - 5
        : cx + hangDx + 4;
    const shoulderX =
      base === 'E' ? bx - 0.5 : base === 'W' ? bx + 0.5 : leftOnViewerLeft ? bx - 3.4 : bx + 3.4;
    drawBarbArm(
      fg,
      shoulderX,
      cy - 1.5,
      (shoulderX + handX) * 0.5 + (base === 'E' || leftOnViewerLeft ? -0.4 : 0.4),
      (cy - 1.5 + handY) * 0.5,
      handX,
      handY,
      base === 'E'
    );
  }

  // 9. FOREGROUND ARMS & AXE (smooth Knight-sized arms)
  if (!grab && !opts.chestPound && opts.spinSpinYaw === undefined) {
    if (base === 'S') {
      if (opts.armsUp) {
        drawBarbArm(fg, bx + 3.5, cy - 1, bx + 4.6, cy - 2.6, bx + 4.4, cy - 4.4, false);
      } else if (opts.dangling) {
        drawBarbArm(fg, bx + 3.5, cy - 1, bx + 4.6, cy + 0.4, bx + 4.7 + sw * 0.5, cy + 2.0, false);
      } else {
        drawBarbArm(
          fg,
          bx + 3.5,
          cy - 1 + squashOffset,
          bx + 4.7,
          cy + 0.7 + squashOffset,
          bx + 4.4 + legL * 0.4,
          cy + 2.3 + squashOffset,
          false
        );
      }
    } else if (base === 'SE' && flipLookX) {
      if (opts.armsUp) {
        drawBarbArm(fg, bx + 3.5, cy - 1, bx + 4.5, cy - 2.6, bx + 4.2, cy - 4.4, false);
      } else if (opts.dangling) {
        drawBarbArm(fg, bx + 3.5, cy - 1, bx + 4.5, cy + 0.4, bx + 4.5 + sw * 0.5, cy + 2.0, false);
      } else {
        drawBarbArm(
          fg,
          bx + 3.5,
          cy - 1 + squashOffset,
          bx + 4.6,
          cy + 0.7 + squashOffset,
          bx + 4.3 + legL * 0.4,
          cy + 2.3 + squashOffset,
          false
        );
      }
    } else if (base === 'W') {
      if (opts.armsUp) {
        drawBarbArm(fg, bx + 0.4, cy - 1, bx + 1.4, cy - 2.6, bx + 0.6, cy - 4.4, false);
      } else if (opts.dangling) {
        drawBarbArm(fg, bx + 0.4, cy - 1, bx + 1.3, cy + 0.5, bx + 0.7 + sw * 0.5, cy + 2.2, false);
      } else {
        drawBarbArm(
          fg,
          bx + 0.4,
          cy - 1 + squashOffset,
          bx + 1.5,
          cy + 0.7 + squashOffset,
          bx + 0.2 - legL * 0.4,
          cy + 2.3 + squashOffset,
          false
        );
      }
    } else if (base === 'N' || (base === 'NE' && !flipLookX)) {
      if (opts.armsUp) {
        drawBarbArm(fg, bx - 3.4, cy - 1, bx - 4.5, cy - 2.6, bx - 4.2, cy - 4.4, false);
      } else if (opts.dangling) {
        drawBarbArm(fg, bx - 3.4, cy - 1, bx - 4.4, cy + 0.5, bx - 4.5 + sw * 0.5, cy + 2.0, false);
      } else {
        drawBarbArm(
          fg,
          bx - 3.4,
          cy - 1 + squashOffset,
          bx - 4.5,
          cy + 0.7 + squashOffset,
          bx - 4.2 + legL * 0.4,
          cy + 2.3 + squashOffset,
          false
        );
      }
    }
  }

  if (opts.spinSpinYaw !== undefined) {
    const angle = (opts.spinSpinYaw * Math.PI) / 2.2;
    const ax = Math.cos(angle);
    const ay = Math.sin(angle);
    drawBarbArm(fg, bx - ax * 1.1, cy - 1, bx - ax * 2.3, cy - ay * 1.4, bx - ax * 3.4, cy - ay * 2.2, true);
    drawBarbArm(fg, bx + ax * 1.0, cy - 1, bx + ax * 2.3, cy + ay * 1.4, bx + ax * 3.4, cy + ay * 2.6, false);
    drawBarbarianAxe(fg, bx + ax * 3.3, cy + ay * 2.6, ax, ay, 9, 1.15);
    drawBarbAxeGripHand(fg, bx + ax * 3.3, cy + ay * 2.6, false);
  } else if (opts.armsUp) {
    if (base === 'E') {
      drawBarbArm(fg, bx + 0.4, cy - 1, bx + 1.4, cy - 2.0, bx + 2.4, cy - 3.0, false);
      drawBarbarianAxe(fg, bx + 2.4, cy - 3.0, 0.45, -1, 8);
      drawBarbAxeGripHand(fg, bx + 2.4, cy - 3.0, false);
    } else if (base !== 'N' && base !== 'NE' && base !== 'W') {
      const isSw = base === 'SE' && flipLookX;
      drawBarbArm(fg, bx - 3.5, cy - 1, bx - 4.5, cy - 2.2, bx - 5.2, cy - 3.2, isSw);
      drawBarbarianAxe(fg, bx - 5.2, cy - 3.2, -0.3, -1, 8);
      drawBarbAxeGripHand(fg, bx - 5.2, cy - 3.2, isSw);
    }
  } else if (grab) {
    if (base === 'S') {
      drawBarbArm(fg, bx - 3.5, cy - 1, bx - 4.5, cy + 0.5, bx - 5.4 + legSwing, cy + 1.7, false);
      drawBarbarianAxe(fg, bx - 5.4 + legSwing, cy + 1.7, -0.25, 1, 7);
      drawBarbAxeGripHand(fg, bx - 5.4 + legSwing, cy + 1.7, false);
    } else if (base === 'SE') {
      drawBarbArm(fg, bx - 3.5, cy - 1, bx - 4.3, cy + 0.5, bx - 4.8 + legSwing, cy + 1.7, flipLookX);
      drawBarbarianAxe(fg, bx - 4.8 + legSwing, cy + 1.7, -0.25, 1, 7);
      drawBarbAxeGripHand(fg, bx - 4.8 + legSwing, cy + 1.7, flipLookX);
    } else if (base === 'E') {
      drawBarbArm(fg, bx + 0.4, cy - 1, bx + 0.2, cy + 0.6, bx + 2.0 + legSwing, cy + 1.7, false);
      drawBarbarianAxe(fg, bx + 2.0 + legSwing, cy + 1.7, 0.25, 1, 7);
      drawBarbAxeGripHand(fg, bx + 2.0 + legSwing, cy + 1.7, false);
    }
  } else if (opts.dangling) {
    if (base === 'S') {
      drawBarbArm(fg, bx - 3.5, cy - 1, bx - 4.6, cy + 0.7, bx - 5.6, cy + 0.6, false);
      drawBarbarianAxe(fg, bx - 5.6, cy + 0.6, -0.32, -1, 10);
      drawBarbAxeGripHand(fg, bx - 5.6, cy + 0.6, false);
    } else if (base === 'SE') {
      drawBarbArm(fg, bx - 3.5, cy - 1, bx - 4.4, cy + 0.7, bx - 5.2, cy + 0.6, flipLookX);
      drawBarbarianAxe(fg, bx - 5.2, cy + 0.6, -0.32, -1, 10);
      drawBarbAxeGripHand(fg, bx - 5.2, cy + 0.6, flipLookX);
    } else if (base === 'E') {
      drawBarbArm(fg, bx + 0.4, cy - 1, bx - 0.3, cy + 0.7, bx + 2.3, cy + 0.6, false);
      drawBarbarianAxe(fg, bx + 2.3, cy + 0.6, 0.5, -1, 10);
      drawBarbAxeGripHand(fg, bx + 2.3, cy + 0.6, false);
    }
  } else if (attackPose && !attackPose.behind) {
    const shX = base === 'E' ? bx + 0.4 : base === 'N' || base === 'NE' ? bx + 3.4 : bx - 3.5;
    const outSign = base === 'E' ? 0.4 : base === 'N' || base === 'NE' ? 0.8 : -0.8;
    const isShadedAxe = base === 'SE' && flipLookX;
    drawArmToHand(fg, shX, cy - 1, attackPose.hx, attackPose.hy, outSign, isShadedAxe);
    drawBarbarianAxe(
      fg,
      attackPose.hx,
      attackPose.hy,
      attackPose.dx,
      attackPose.dy,
      attackPose.len,
      opts.attackFrame === 3 || opts.attackFrame === 4 ? 1.15 : 1.0
    );
    drawBarbAxeGripHand(fg, attackPose.hx, attackPose.hy, isShadedAxe);
  } else if (!attackPose) {
    if (base === 'S') {
      const sx = cx - 5.8;
      const sy = cy + 0.4 - axeWindup + squashOffset;
      drawBarbArm(fg, bx - 3.5, cy - 1 + squashOffset, bx - 4.7, cy + 0.8 + squashOffset, sx, sy, false);
      drawBarbarianAxe(fg, sx, sy, -0.3, -1, 10);
      drawBarbAxeGripHand(fg, sx, sy, false);
    } else if (base === 'SE') {
      const sx = cx - 5.3;
      const sy = cy + 0.5 - axeWindup + squashOffset;
      drawBarbArm(fg, bx - 3.5, cy - 1 + squashOffset, bx - 4.5, cy + 0.8 + squashOffset, sx, sy, flipLookX);
      drawBarbarianAxe(fg, sx, sy, -0.34, -1, 10);
      drawBarbAxeGripHand(fg, sx, sy, flipLookX);
    } else if (base === 'E') {
      const sx = cx + 2.3;
      const sy = cy + 0.6 - axeWindup + squashOffset;
      drawBarbArm(fg, bx + 0.4, cy - 1 + squashOffset, bx - 0.3, cy + 0.8 + squashOffset, sx, sy, false);
      drawBarbarianAxe(fg, sx, sy, 0.5, -1, 10);
      drawBarbAxeGripHand(fg, sx, sy, false);
    }
  }
}

export function drawBarbarianDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number
): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const b = BARB_PAL;
  const W = SPRITE_SIZE;
  const H = SPRITE_SIZE;

  const shadowGrid = new ScaledPixelGrid(W, H);
  const fg = new ScaledPixelGrid(W, H);
  const fx = new ScaledPixelGrid(W, H);
  const bgAura = new ScaledPixelGrid(W, H);

  const BASE_CY = 20;
  const GROUND_Y = 27;

  let offX = 0;
  let offY = 0;
  let whiteFlash = false;
  let shadowRx = 6.2;
  let shadowAlpha = 95;
  const pose: BarbPoseOpts = {};

  if (state === 'idle') {
    const bobMap = [0, 0, -0.5, -1, -1, -0.5, 0, 0];
    offY = bobMap[frame];
    pose.axeWindup = frame === 3 || frame === 4 ? 0.35 : 0;
  } else if (state === 'move') {
    // 8-frame hopping leap matching Knight + trailing red rage aura wisps
    if (frame === 0) {
      offX = -3;
      offY = 1;
      pose.squash = true;
      shadowRx = 7.2;
      shadowAlpha = 90;
    } else if (frame === 1) {
      offX = -2;
      offY = -1;
      pose.stretch = true;
      shadowRx = 5.4;
      shadowAlpha = 70;
    } else if (frame === 2) {
      offX = -0.5;
      offY = -3.2;
      pose.stretch = true;
      pose.dangling = true;
      shadowRx = 4.2;
      shadowAlpha = 50;
    } else if (frame === 3) {
      offX = 1.2;
      offY = -4.2;
      pose.stretch = true;
      pose.dangling = true;
      shadowRx = 3.5;
      shadowAlpha = 38;
    } else if (frame === 4) {
      offX = 2.0;
      offY = -1.6;
      pose.dangling = true;
      shadowRx = 5.2;
      shadowAlpha = 68;
    } else if (frame === 5) {
      offX = 2.4;
      offY = 2;
      pose.squash = true;
      shadowRx = 8.5;
      shadowAlpha = 110;
    } else if (frame === 6) {
      offX = 3;
      offY = -1;
      pose.stretch = true;
      shadowRx = 6.0;
      shadowAlpha = 80;
    } else {
      offX = 3;
      offY = 0;
    }
  } else if (state === 'attack') {
    pose.attackFrame = frame;
    if (frame === 0) {
      offX = -0.5;
      pose.axeWindup = 0.5;
    } else if (frame === 1) {
      offX = -1.2;
      pose.axeWindup = 1.2;
    } else if (frame === 2) {
      offX = -2;
      pose.axeWindup = 2;
    } else if (frame === 3) {
      offX = 2;
    } else if (frame === 4) {
      offX = 3;
    } else if (frame === 5) {
      offX = 2.2;
    } else if (frame === 6) {
      offX = 1;
    }
  } else if (state === 'hit') {
    if (frame === 0) {
      offX = -1;
      offY = -0.5;
    } else if (frame === 1 || frame === 2) {
      offX = -2.2;
      offY = -1;
      whiteFlash = true;
    } else if (frame === 3) {
      offX = -2.2;
    } else if (frame === 4) {
      offX = -1.6;
      offY = 0.5;
    } else if (frame === 5) {
      offX = -1;
    } else if (frame === 6) {
      offX = -0.4;
    }
  } else if (state === 'passive') {
    // Frame 0: roar activation + angry-icon callout; Frames 1-7: heaving snarl, chest pound (frame 3), flickering red rage aura
    if (frame === 0) {
      offY = -1;
      pose.roarPose = true;
      pose.rageFace = true;
      pose.stretch = true;
      pose.axeWindup = 1;
    } else {
      const heaveBob = [0, -0.5, -1, -1, 0, -1, -0.5, 0];
      offY = heaveBob[frame];
      pose.rageFace = true;
      pose.chestPound = frame === 3;
      pose.axeWindup = frame >= 2 && frame <= 4 ? 1 : 0;
    }
  } else if (state === 'super') {
    // 8-frame 360 rotation whirlwind spin
    if (frame === 0) {
      offY = 1;
      pose.squash = true;
    } else if (frame === 1) {
      offY = 0;
      pose.axeWindup = 1;
    } else if (frame === 2) {
      offY = -0.5;
      pose.axeWindup = 1.6;
    } else if (frame === 3) {
      offY = -2;
      pose.stretch = true;
      pose.spinSpinYaw = 0;
    } else if (frame === 4) {
      offY = 0;
      pose.spinSpinYaw = 1.25;
    } else if (frame === 5) {
      offY = 0;
      pose.spinSpinYaw = 2.45;
    } else if (frame === 6) {
      offY = 0;
      pose.spinSpinYaw = 3.55;
    } else {
      offY = 0;
    }
  } else if (state === 'lift') {
    if (frame === 0) {
      offY = 0;
    } else if (frame === 1) {
      offY = -0.8;
      pose.faceMood = 'surprised';
    } else if (frame === 2) {
      offY = -1.2;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.faceMood = 'surprised';
      shadowRx = 5.4;
      shadowAlpha = 80;
    } else if (frame === 3) {
      offY = -1.8;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.faceMood = 'surprised';
      shadowRx = 5.0;
      shadowAlpha = 72;
    } else if (frame === 4) {
      offY = -2.2;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -1;
      pose.faceMood = 'surprised';
      shadowRx = 4.6;
      shadowAlpha = 68;
    } else if (frame === 5) {
      offY = -2.8;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 1;
      shadowRx = 4.0;
      shadowAlpha = 55;
    } else if (frame === 6) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -0.5;
      shadowRx = 3.6;
      shadowAlpha = 48;
    } else {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 0;
      shadowRx = 3.5;
      shadowAlpha = 45;
    }
  } else if (state === 'float') {
    const swayMap = [-1, -1, -0.5, 0, 1, 1, 0.5, 0];
    const bobMap = [0, -0.8, -1, -0.4, 0.8, 1, 0.4, 0];
    offY = -2 + bobMap[frame];
    pose.dangling = true;
    pose.oneHandGrab = true;
    pose.dangleSway = swayMap[frame];
    pose.rageFace = true;
    shadowRx = 3.6;
    shadowAlpha = 45;
  } else if (state === 'drop') {
    if (frame === 0) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      shadowRx = 3.5;
      shadowAlpha = 45;
    } else if (frame === 1) {
      offY = -2.5;
      pose.armsUp = true;
      pose.faceMood = 'surprised';
      pose.dangling = true;
      shadowRx = 4.2;
      shadowAlpha = 58;
    } else if (frame === 2) {
      offY = -1.6;
      pose.armsUp = true;
      pose.faceMood = 'scared';
      pose.dangling = true;
      shadowRx = 5.0;
      shadowAlpha = 74;
    } else if (frame === 3) {
      offY = 2;
      pose.squash = true;
      shadowRx = 7.8;
      shadowAlpha = 105;
    } else if (frame === 4) {
      offY = 0.5;
      shadowRx = 6.8;
      shadowAlpha = 95;
    } else if (frame === 5) {
      offY = -1;
      pose.stretch = true;
      shadowRx = 5.8;
      shadowAlpha = 85;
    }
  }

  // DEATH ANIMATION (8 frames)
  if (state === 'death') {
    const flipLookX = dir === 'SW' || dir === 'NW';
    const staggerBack = (delta: number) => (dir === 'W' || flipLookX ? 16 + delta : 16 - delta);
    shadowGrid.ellipse(16, GROUND_Y, frame >= 3 ? 9 : 6.5, 2.5, [12, 14, 20, 95], true);

    if (frame === 0) {
      drawStandingBarbarian(fg, base, staggerBack(0.5), BASE_CY + 0.5, { legL: -0.5 }, flipLookX);
    } else if (frame === 1) {
      drawStandingBarbarian(fg, base, staggerBack(1), BASE_CY + 2.2, { legL: 0.5, legR: -0.5 }, flipLookX);
    } else if (frame === 2) {
      drawStandingBarbarian(fg, base, staggerBack(2), BASE_CY + 4.2, { legL: 1, legR: -1 }, flipLookX);
    } else if (frame === 3) {
      fg.rect(12, 23, 5, 4, b.skinMid);
      fg.line(13, 23, 16, 26, b.strapDark);
      fg.ellipse(10, 24, 3.4, 2.8, b.wolfMid);
      fg.set(9, 21, b.wolfDark);
      fg.rect(11, 25, 3, 2, b.beardLit);
      fg.rect(17, 24, 3, 2, b.furLit);
      drawBarbarianAxe(fg, 19, 27, 1, 0, 6);
    } else if (frame === 4) {
      fg.ellipse(15, 26, 6.5, 2.4, b.skinDark);
      fg.rect(13, 25, 4, 2, b.beltDark);
      fg.ellipse(10, 26, 2.8, 2.4, b.wolfMid);
      fg.set(10, 27, b.beardMid);
      drawBarbarianAxe(fg, 17, 28, 1, 0, 5);
    } else if (frame === 5) {
      fg.ellipse(15, 26.5, 5.8, 2.2, b.skinDark);
      fg.ellipse(12, 26, 2.7, 2.2, b.wolfMid);
      fg.rect(16, 26, 3, 2, b.furMid);
      fg.scaleAlpha(0.9);
    } else if (frame === 6) {
      fg.ellipse(15, 27, 5.2, 2.0, b.wolfDark);
      fg.ellipse(13, 26, 2.6, 2.0, b.wolfMid);
      fg.rect(16, 26, 3, 2, b.furMid);
      fg.scaleAlpha(0.8);
    } else {
      fg.ellipse(15, 27, 4.4, 1.8, b.wolfDark);
      fg.ellipse(14, 26, 2.2, 1.6, b.wolfMid);
      fg.set(17, 26, b.axeMid);
      fg.scaleAlpha(0.68);
    }

    fg.outline(b.outline);
    const out = shadowGrid.toCanvas();
    out.getContext('2d')?.drawImage(fg.toCanvas(), 0, 0);
    return (dir === 'W' || info.isFlippedX) && frame >= 3 ? mirrorCanvasX(out) : out;
  }

  const isLateralMotion = state === 'float';
  const rad = (info.degrees * Math.PI) / 180;
  const dirForwardX = isLateralMotion ? 1 : base === 'N' || base === 'S' ? 0 : Math.sign(Math.cos(rad));
  const dirForwardY = isLateralMotion
    ? 0
    : base === 'S'
    ? 1
    : base === 'N'
    ? -1
    : base === 'E' || base === 'W'
    ? 0
    : base === 'SE'
    ? 0.5
    : -0.5;
  const dx = offX * dirForwardX;
  const dy = offY + (isLateralMotion ? 0 : offX * dirForwardY * 0.45);

  shadowGrid.ellipse(16 + dx, GROUND_Y, shadowRx, 2.1, [12, 14, 20, shadowAlpha], true);

  const flipLookX = dir === 'SW' || dir === 'NW';
  const spinDirOrder: Direction8[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
  const effectiveDir =
    state === 'super' && frame >= 3 && frame <= 6
      ? spinDirOrder[(spinDirOrder.indexOf(dir) + (frame - 2) * 2) % spinDirOrder.length]
      : dir;
  const effectiveBase = DIRECTION_MAP[effectiveDir].baseSide;
  const effectiveFlip = effectiveDir === 'SW' || effectiveDir === 'NW';

  drawStandingBarbarian(fg, effectiveBase, 16 + dx, BASE_CY + dy, pose, effectiveFlip);

  if (whiteFlash) {
    fg.applyFlash([255, 255, 255, 255], 0.92);
  }

  fg.outline(b.outline);

  // ATTACK VFX (frame 3 burst, frames 4-5 melee swipe arc)
  if (state === 'attack') {
    if (frame === 3) {
      const bashX = base === 'N' || base === 'S' ? 16 : flipLookX || base === 'W' ? 9 : 23;
      const bashY = base === 'N' ? 11 : base === 'S' ? 23 : 18;
      fx.ring(bashX, bashY, 4.0, 4.0, 1.1, b.slashFlash, true);
    } else if (frame === 4 || frame === 5) {
      drawMeleeSwipeArc(fx, dir, 16 + dx, BASE_CY + dy, frame);
    }
  }

  // MOVE VFX: trailing red rage aura wisps
  if (state === 'move') {
    drawBarbarianMoveFlameWisps(
      fx,
      16 + dx,
      BASE_CY + dy,
      -dirForwardX,
      -dirForwardY,
      frame
    );
  }

  // PASSIVE VFX: Frame 0 roar + angry callout; Frames 1-7 flickering red rage aura + steam puffs
  if (state === 'passive') {
    const cx = 16 + dx;
    const cy = BASE_CY - 2 + dy;
    if (frame === 0) {
      fx.line(cx - 5, cy - 11, cx - 7, cy - 13, b.rageSpark);
      fx.line(cx + 5, cy - 11, cx + 7, cy - 13, b.rageSpark);
      fx.set(cx, cy - 13, b.rageSpark);
      fx.ellipse(cx - 5, cy - 9, 1.8, 1.2, b.steamHi, true);
      fx.ellipse(cx + 5, cy - 9, 1.8, 1.2, b.steamHi, true);
      const calloutOnRight = base === 'S' || base === 'SE';
      drawAngryRoarCallout(fx, calloutOnRight ? 22 : 1, 1, calloutOnRight ? -1 : 1);
      bgAura.set(cx - 5.2, cy + 7.5, b.rageMid);
      bgAura.set(cx + 5.2, cy + 7.5, b.rageMid);
      bgAura.set(cx - 7.4, cy + 5.6, b.rageSpark);
      bgAura.set(cx + 7.4, cy + 5.6, b.rageSpark);
    } else {
      drawBarbarianRageFlames(bgAura, fx, cx, cy, frame);
      if (frame === 3) {
        fx.set(cx - 2, cy, b.rageSpark);
        fx.set(cx + 2, cy, b.rageSpark);
        fx.set(cx, cy - 1, b.rageSpark);
      }
      const steamRise = frame % 3;
      fx.ellipse(cx - 6, cy - 8 - steamRise, 1.8, 1.2, b.steamHi, true);
      fx.set(cx - 7, cy - 10 - steamRise, b.steamMid);
      fx.ellipse(cx + 6, cy - 7 - ((frame + 1) % 3), 1.8, 1.2, b.steamHi, true);
      fx.set(cx + 7, cy - 9 - ((frame + 1) % 3), b.steamMid);
    }
  }

  // SUPER VFX: glow & 360 swipe tightly around character
  if (state === 'super') {
    const cx = 16 + dx;
    const cy = BASE_CY - 2 + dy;
    if (frame === 0) {
      bgAura.ring(cx, cy, 5.5, 4.5, 1.0, b.superGlowOuter, true);
    } else if (frame === 1) {
      bgAura.ring(cx, cy, 7.0, 6.0, 1.2, b.superGlowOuter, true);
    } else if (frame === 2) {
      bgAura.ring(cx, cy, 9.2, 8.2, 1.4, b.superGlowOuter, true);
      fx.set(cx - 6, cy - 5, b.superGlowCore);
      fx.set(cx + 6, cy - 5, b.superGlowCore);
    } else if (frame === 3) {
      bgAura.ring(cx, cy, 10.5, 9.5, 1.5, b.superGlowCore, true);
      fx.ellipse(cx, cy, 5, 4, [251, 146, 60, 70], true);
    } else if (frame >= 4 && frame <= 6) {
      bgAura.ring(cx, cy + 1, 11.5, 9.5, 1.7, b.superSwipeTrail, true);
      fx.ring(cx, cy + 1, 10.5, 8.5, 1.4, b.superSwipeCore, true);
      fx.set(cx + (frame % 2 === 0 ? 9 : -9), cy - 4, b.superGlowCore);
      fx.set(cx + (frame % 2 === 0 ? -9 : 9), cy + 5, b.superGlowCore);
    } else {
      bgAura.ring(cx, cy + 1, 8.5, 7.0, 1.0, b.superGlowOuter, true);
    }
  }

  // LIFT surprise glint on Frame 2 (0-indexed 1)
  if (state === 'lift' && frame === 1) {
    const gx = 16 + dx;
    const gy = Math.max(1, BASE_CY + dy - 15);
    fx.line(gx, gy, gx, gy + 2, b.surpriseGold);
    fx.set(gx, gy + 3, b.surpriseGold);
  }

  // DROP (frame 3) & MOVE (frame 5) landing dust puffs
  if ((state === 'drop' && (frame === 3 || frame === 4)) || (state === 'move' && (frame === 5 || frame === 6))) {
    const primary = (state === 'drop' && frame === 3) || (state === 'move' && frame === 5);
    if (primary) {
      fx.ellipse(8, GROUND_Y - 1, 2.5, 1.5, b.dustLit, true);
      fx.ellipse(24, GROUND_Y - 1, 2.5, 1.5, b.dustLit, true);
      fx.set(6, GROUND_Y - 3, b.dustMid);
      fx.set(26, GROUND_Y - 3, b.dustMid);
      fx.set(10, GROUND_Y + 1, b.dustMid);
      fx.set(22, GROUND_Y + 1, b.dustMid);
    } else {
      fx.set(6, GROUND_Y - 2, b.dustMid);
      fx.set(26, GROUND_Y - 2, b.dustMid);
    }
  }

  const out = shadowGrid.toCanvas();
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.drawImage(bgAura.toCanvas(), 0, 0);
    ctx.drawImage(fg.toCanvas(), 0, 0);
    ctx.drawImage(fx.toCanvas(), 0, 0);
  }
  return out;
}
