/**
 * Procedural 8-Directional Elven Archer Pixel Art Sprite Engine (100x100 Native + 8-Frame System)
 * Calibrated strictly to the Royal Knight's 100x100 chibi pixel art style, proportions,
 * #161922 outer outline, value-ramp shading, shared lift/float/drop/move mechanics, and ground shadow.
 *
 * Character Spec (Sustained Line DPS):
 * - Blonde elf with long flowing golden-blonde hair, pointed elf ears & a green leaf accessory in her hair
 * - Forest-green cloak & tunic with soft cream trim
 * - Brown leather belt with a crisp round gold buckle & slim cuffed brown boots
 * - Leather quiver with 3 cream-feathered arrows strapped on her back
 * - Prop: curved wooden longbow in warm orange-brown with cream bowstring
 * - Idle: bow lowered, one arrow held in hand, long hair bobbing
 * - Attack: draws bow, aims, releases cleanly (no arrow in the air)
 * - Super (Tri-Piercing Volley): draws 3 arrows at once, holds, fires them in a narrow fan
 * - Passive (Rapid Rhythm): draws & re-nocks faster each frame (frame 1 slow -> frame 8 blur),
 *   small speed lines & growing yellow wisp aura across stacks 1..4, resetting on loop
 */

import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, PixelGrid, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import { drawArcherRapidWispAura, mirrorCanvasX } from './spriteVfx';

const ARCHER_PAL = {
  outline: hex('#161922'),
  // Blonde long hair
  hairHi: hex('#fef9c3'),
  hairLit: hex('#fde047'),
  hairMid: hex('#eab308'),
  hairDark: hex('#a16207'),
  // Fair elf skin & pointed ears
  skinHi: hex('#fde8d7'),
  skinLit: hex('#f5cfb6'),
  skinMid: hex('#d9a786'),
  skinDark: hex('#a87455'),
  eyeWhite: hex('#f8fafc'),
  eyeIris: hex('#16a34a'),
  eyeDark: hex('#14241c'),
  // Green leaf hair accessory
  leafHi: hex('#86efac'),
  leafLit: hex('#22c55e'),
  leafMid: hex('#15803d'),
  leafDark: hex('#14532d'),
  // Green cloak & tunic with cream trim
  greenHi: hex('#4ade80'),
  greenLit: hex('#22a34a'),
  greenMid: hex('#15803d'),
  greenDark: hex('#0f4c29'),
  cloakDeep: hex('#0a361d'),
  creamHi: hex('#fffbeb'),
  creamLit: hex('#fef3c7'),
  creamMid: hex('#e7d8b5'),
  creamDark: hex('#b5a27d'),
  // Leggings, brown belt with round gold buckle & brown boots
  leggingsLit: hex('#1e4d38'),
  leggingsDark: hex('#122c21'),
  beltLit: hex('#8a4e2b'),
  beltDark: hex('#4f2914'),
  goldHi: hex('#fef08a'),
  goldLit: hex('#facc15'),
  goldDark: hex('#a16207'),
  bootLit: hex('#965732'),
  bootMid: hex('#6e3d20'),
  bootDark: hex('#422211'),
  bootCuff: hex('#b57147'),
  // Back quiver & wooden longbow in orange-brown
  quiverLit: hex('#9a5d38'),
  quiverDark: hex('#573119'),
  bowHi: hex('#fdba74'),
  bowLit: hex('#ea7828'),
  bowMid: hex('#c25114'),
  bowDark: hex('#7c2d12'),
  bowString: hex('#fef3c7'),
  arrowShaft: hex('#d97706'),
  arrowTipHi: hex('#f8fafc'),
  arrowTipMid: hex('#94a3b8'),
  // VFX
  releaseFlash: [254, 249, 195, 235] as ColorRGBA,
  fanStreakCore: [255, 255, 255, 245] as ColorRGBA,
  fanStreakGold: [253, 224, 71, 215] as ColorRGBA,
  fanStreakGreen: [74, 222, 128, 175] as ColorRGBA,
  blurGhost: [254, 240, 138, 135] as ColorRGBA,
  dustLit: [226, 232, 240, 210] as ColorRGBA,
  dustMid: [148, 163, 184, 170] as ColorRGBA,
  surpriseGold: [250, 204, 21, 240] as ColorRGBA,
};

interface ArcherPoseOpts {
  legL?: number;
  legR?: number;
  hairBob?: number;
  cloakSway?: number;
  bowMode?: 'lowered' | 'raise' | 'aim' | 'release' | 'triAim' | 'triRelease';
  drawPull?: number; // 0..1
  motionBlur?: boolean;
  dangling?: boolean;
  oneHandGrab?: boolean;
  dangleSway?: number;
  armsUp?: boolean;
  squash?: boolean;
  stretch?: boolean;
  faceMood?: 'normal' | 'surprised' | 'scared';
}

function drawBlondeHairLock(
  g: PixelGrid,
  rootX: number,
  rootY: number,
  tipX: number,
  tipY: number,
  halfWidthPx: number,
  lit = true
) {
  const p = ARCHER_PAL;
  const dx = tipX - rootX;
  const dy = tipY - rootY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.max(6, Math.ceil(len * 1.5));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const hw = halfWidthPx * (1 - t * 0.8);
    const cx = rootX + dx * t;
    const cy = rootY + dy * t;
    const wSteps = Math.max(1, Math.ceil(hw * 2.1));
    for (let j = -wSteps; j <= wSteps; j++) {
      const u = j / wSteps;
      const px = Math.round(cx + nx * u * hw);
      const py = Math.round(cy + ny * u * hw);
      const col =
        t < 0.16
          ? p.hairDark
          : Math.abs(u) < 0.36 && lit
          ? p.hairHi
          : lit
          ? p.hairLit
          : p.hairMid;
      g.set(px, py, col);
    }
  }
}

function drawPointedElfEar(
  fg: ScaledPixelGrid,
  rootX: number,
  rootY: number,
  dirSign: -1 | 1,
  shaded = false
) {
  const p = ARCHER_PAL;
  const g = fg.grid;
  const rx = fg.sx(rootX);
  const ry = fg.sy(rootY);
  const outer = shaded ? p.skinDark : p.skinMid;
  const inner = shaded ? p.skinMid : p.skinLit;
  const tip = shaded ? p.skinLit : p.skinHi;

  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    const ex = rx + dirSign * i * 1.05;
    const ey = ry - t * 2.8;
    const halfH = Math.max(0.45, 2.3 * (1 - t * 0.85));
    g.ellipse(ex, ey, 0.9, halfH, outer);
    if (halfH > 1.0) {
      g.ellipse(ex, ey - 0.25, 0.7, halfH * 0.55, inner);
    }
  }
  g.set(Math.round(rx + dirSign * 7.5), Math.round(ry - 2.8), tip);
}

function drawGreenLeafAccessory(fg: ScaledPixelGrid, lx: number, ly: number, dirSign: -1 | 1) {
  const p = ARCHER_PAL;
  const g = fg.grid;
  const x0 = fg.sx(lx);
  const y0 = fg.sy(ly);
  // Two small overlapping stylized elf leaves + tiny gold clasp pin
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const px = x0 + dirSign * (t * 4.5);
    const py = y0 - t * 2.2;
    const r = Math.max(0.55, Math.sin(t * Math.PI) * 1.9);
    g.ellipse(px, py + 0.3, r, r * 0.8, p.leafDark);
    g.ellipse(px, py, r * 0.85, r * 0.65, t < 0.55 ? p.leafLit : p.leafHi);
  }
  // Tiny companion sprout leaf angled slightly downward
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const px = x0 + dirSign * (t * 3.1);
    const py = y0 + t * 1.6;
    const r = Math.max(0.45, Math.sin(t * Math.PI) * 1.35);
    g.ellipse(px, py, r, r * 0.75, p.leafMid);
  }
  g.ellipse(x0, y0, 1.0, 1.0, p.goldLit);
}

function drawArcherArm(
  fg: ScaledPixelGrid,
  shX: number,
  shY: number,
  hx: number,
  hy: number,
  elbowOffset: number,
  shaded = false
) {
  const p = ARCHER_PAL;
  const g = fg.grid;
  const elX = shX + (hx - shX) * 0.48 + elbowOffset * 0.5;
  const elY = shY + (hy - shY) * 0.48 + 0.45;

  const sx0 = fg.sx(shX);
  const sy0 = fg.sy(shY);
  const ex0 = fg.sx(elX);
  const ey0 = fg.sy(elY);
  const hx0 = fg.sx(hx);
  const hy0 = fg.sy(hy);

  const sleeveDark = shaded ? p.cloakDeep : p.greenDark;
  const sleeveMid = shaded ? p.greenDark : p.greenMid;
  const sleeveLit = shaded ? p.greenMid : p.greenLit;

  const drawSeg = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, hasCuff: boolean) => {
    const steps = Math.max(4, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 0.95));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const r = r0 + (r1 - r0) * t;
      g.ellipse(cx + 0.25, cy + 0.25, r + 0.1, r + 0.1, sleeveDark);
      g.ellipse(cx, cy, r, r, sleeveMid);
      if (hasCuff && t >= 0.68 && t <= 0.85) {
        g.ellipse(cx, cy, r * 0.95, r * 0.95, shaded ? p.creamMid : p.creamLit);
      } else if (!shaded) {
        g.set(cx - 0.3, cy - 0.3, sleeveLit);
      }
    }
  };

  drawSeg(sx0, sy0, ex0, ey0, 1.25, 1.15, false);
  drawSeg(ex0, ey0, hx0, hy0, 1.15, 0.98, true);

  // Hand
  const hDark = shaded ? p.skinDark : p.skinMid;
  const hLit = shaded ? p.skinMid : p.skinLit;
  g.ellipse(hx0 + 0.15, hy0 + 0.15, 1.35, 1.3, hDark);
  g.ellipse(hx0, hy0, 1.2, 1.15, hLit);
  if (!shaded) g.set(hx0 - 0.3, hy0 - 0.3, p.skinHi);
}

function drawCreamFeatheredArrow(
  fg: ScaledPixelGrid,
  nockX: number,
  nockY: number,
  dirX: number,
  dirY: number,
  len = 7.2,
  glowTip = false
) {
  const p = ARCHER_PAL;
  const mag = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / mag;
  const uy = dirY / mag;
  const px = -uy;
  const py = ux;

  // Cream fletching feathers at nock end
  fg.set(nockX + px * 0.55, nockY + py * 0.55, p.creamHi);
  fg.set(nockX - px * 0.55, nockY - py * 0.55, p.creamLit);
  fg.set(nockX + ux * 0.7 + px * 0.45, nockY + uy * 0.7 + py * 0.45, p.creamLit);
  fg.set(nockX + ux * 0.7 - px * 0.45, nockY + uy * 0.7 - py * 0.45, p.creamMid);

  // Wooden shaft
  for (let d = 0.2; d <= len - 1.1; d += 0.32) {
    fg.set(nockX + ux * d, nockY + uy * d, p.arrowShaft);
  }

  // Broadhead steel/gold tip
  const tipX = nockX + ux * len;
  const tipY = nockY + uy * len;
  fg.set(tipX - ux * 0.9, tipY - uy * 0.9, p.arrowTipMid);
  fg.set(tipX - ux * 0.45 + px * 0.38, tipY - uy * 0.45 + py * 0.38, glowTip ? p.goldLit : p.arrowTipHi);
  fg.set(tipX - ux * 0.45 - px * 0.38, tipY - uy * 0.45 - py * 0.38, glowTip ? p.goldLit : p.arrowTipMid);
  fg.set(tipX, tipY, glowTip ? p.goldHi : p.arrowTipHi);
}

function drawWoodenLongbow(
  fg: ScaledPixelGrid,
  bowHx: number,
  bowHy: number,
  aimDx: number,
  aimDy: number,
  drawHx: number,
  drawHy: number,
  opts: {
    bowScale?: number;
    bowCurveSign?: -1 | 1;
    drawPull?: number;
    nockedCount?: 0 | 1 | 3;
    stringTwang?: number;
    glowTips?: boolean;
  }
) {
  const p = ARCHER_PAL;
  const mag = Math.hypot(aimDx, aimDy) || 1;
  const ux = aimDx / mag;
  const uy = aimDy / mag;
  // Perpendicular vector along the longbow limbs
  const px = -uy;
  const py = ux;
  const halfSpan = (opts.bowScale ?? 1) * 5.2;
  const pull = opts.drawPull ?? 0;

  // Bow tips flex slightly back when drawn
  const flexBack = pull * 0.95;
  const upperTipX = bowHx + px * halfSpan - ux * (1.8 + flexBack);
  const upperTipY = bowHy + py * halfSpan - uy * (1.8 + flexBack);
  const lowerTipX = bowHx - px * halfSpan - ux * (1.8 + flexBack);
  const lowerTipY = bowHy - py * halfSpan - uy * (1.8 + flexBack);

  // Bowstring (either snapped straight/twanged or pulled into V-shape to draw hand)
  const strMidX =
    pull > 0.05
      ? drawHx
      : (upperTipX + lowerTipX) * 0.5 + ux * (opts.stringTwang ?? 0);
  const strMidY =
    pull > 0.05
      ? drawHy
      : (upperTipY + lowerTipY) * 0.5 + uy * (opts.stringTwang ?? 0);

  fg.line(upperTipX, upperTipY, strMidX, strMidY, p.bowString);
  fg.line(lowerTipX, lowerTipY, strMidX, strMidY, p.bowString);

  // Curved orange-brown wooden longbow stave (quadratic Bezier through bow hand)
  const ctrlX = bowHx + ux * 1.1;
  const ctrlY = bowHy + uy * 1.1;
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const bx = mt * mt * lowerTipX + 2 * mt * t * ctrlX + t * t * upperTipX;
    const by = mt * mt * lowerTipY + 2 * mt * t * ctrlY + t * t * upperTipY;
    const isGrip = Math.abs(t - 0.5) < 0.1;
    const col = isGrip
      ? p.beltDark
      : t > 0.25 && t < 0.78
      ? p.bowLit
      : p.bowMid;
    fg.set(bx - ux * 0.35, by - uy * 0.35, p.bowDark);
    fg.set(bx, by, col);
    if (!isGrip) {
      fg.set(bx + ux * 0.3, by + uy * 0.3, p.bowHi);
    }
  }

  // Nocked arrow(s) on the drawn string
  const count = opts.nockedCount ?? 0;
  if (count === 1) {
    drawCreamFeatheredArrow(
      fg,
      strMidX,
      strMidY,
      bowHx - strMidX + ux * 1.5,
      bowHy - strMidY + uy * 1.5,
      6.8 + (1 - pull) * 0.4,
      opts.glowTips
    );
  } else if (count === 3) {
    const fanAngles = [-0.21, 0, 0.21];
    const baseA = Math.atan2(bowHy - strMidY + uy * 1.5, bowHx - strMidX + ux * 1.5);
    for (const deltaA of fanAngles) {
      const a = baseA + deltaA;
      drawCreamFeatheredArrow(
        fg,
        strMidX,
        strMidY,
        Math.cos(a),
        Math.sin(a),
        7.0,
        opts.glowTips
      );
    }
  }
}

function drawBackQuiver(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  torsoY: number,
  flipLookX: boolean,
  fullView: boolean
) {
  const p = ARCHER_PAL;
  const fSign = flipLookX ? -1 : 1;

  if (fullView) {
    // N / NE / NW back view: diagonal quiver strapped prominently across cloak with 3 cream-feathered arrows
    const qDir = base === 'N' ? 1 : fSign;
    const botX = bx - 2.2 * qDir;
    const botY = torsoY + 1.8;
    const topX = bx + 2.6 * qDir;
    const topY = torsoY - 3.2;

    // 3 cream-feathered arrow tails poking cleanly out top of quiver
    for (const offset of [-0.95, 0, 0.95]) {
      const fx = topX + qDir * 1.1 + offset * 0.7;
      const fy = topY - 1.5 + Math.abs(offset) * 0.35;
      fg.line(topX, topY, fx, fy, p.arrowShaft);
      fg.ellipse(fx, fy - 0.35, 0.85, 0.65, p.creamHi);
      fg.set(fx + 0.2, fy, p.creamMid);
    }

    // Leather quiver body & rim
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const qx = botX + (topX - botX) * t;
      const qy = botY + (topY - botY) * t;
      const r = 0.75 + t * 0.35;
      fg.ellipse(qx + 0.2, qy + 0.2, r, r, p.quiverDark);
      fg.ellipse(qx, qy, r * 0.82, r * 0.82, p.quiverLit);
    }
    fg.ellipse(topX, topY, 1.25, 0.85, p.creamLit);
    return;
  }

  // Front/side views (S, SE, SW, E, W): angled quiver top + 3 cream-feathered fletchings peeking over shoulder
  const qx =
    base === 'S'
      ? bx + 3.4
      : base === 'SE'
      ? bx - 3.1 * fSign
      : base === 'E'
      ? bx - 2.7
      : bx + 2.7;
  const qy = torsoY - 2.3;
  const leanX =
    base === 'S'
      ? 1.1
      : base === 'SE'
      ? -1.2 * fSign
      : base === 'E'
      ? -1.2
      : 1.2;

  for (const spread of [-0.9, 0, 0.9]) {
    const fx = qx + leanX * 1.2 + spread * 0.8;
    const fy = qy - 1.9 + Math.abs(spread) * 0.3;
    fg.line(qx, qy, fx, fy, p.arrowShaft);
    fg.ellipse(fx, fy - 0.3, 0.8, 0.6, p.creamHi);
    fg.set(fx + 0.2, fy, p.creamMid);
  }
  fg.ellipse(qx, qy, 1.25, 1.15, p.quiverDark);
  fg.ellipse(qx - 0.15, qy - 0.15, 0.95, 0.85, p.quiverLit);
  fg.line(qx - 0.8, qy - 0.7, qx + 0.8, qy - 0.7, p.creamLit);
}

function drawBackHairAndCloak(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  cy: number,
  cloakShift: number,
  hairBob: number,
  flipLookX: boolean
) {
  const p = ARCHER_PAL;
  const fSign = flipLookX ? -1 : 1;

  // Cloak cape behind torso (strictly anchored to shoulders on every angle, matching fixed Knight cape)
  if (base === 'E') {
    fg.rect(bx - 5 - cloakShift, cy - 2, 4 + cloakShift, 5.2, p.cloakDeep);
    fg.rect(bx - 4 - cloakShift, cy - 2, 3 + cloakShift, 4.4, p.greenDark);
    fg.line(bx - 4.5 - cloakShift, cy + 2.7, bx - 1.5, cy + 2.7, p.creamMid);
  } else if (base === 'W') {
    fg.rect(bx + 1, cy - 2, 4 + cloakShift, 5.2, p.cloakDeep);
    fg.rect(bx + 1, cy - 2, 3 + cloakShift, 4.4, p.greenDark);
    fg.line(bx + 1.5, cy + 2.7, bx + 4.5 + cloakShift, cy + 2.7, p.creamMid);
  } else if (base === 'SE') {
    const xPos = flipLookX ? bx + 2 : bx - 5 - cloakShift;
    fg.rect(xPos, cy - 2, 3.2 + cloakShift, 5.2, p.cloakDeep);
    fg.rect(xPos + (flipLookX ? 0 : 0.4), cy - 2, 2.5 + cloakShift, 4.4, p.greenDark);
    fg.line(xPos, cy + 2.7, xPos + 2.8 + cloakShift, cy + 2.7, p.creamMid);
  } else if (base === 'S') {
    // Subtle shoulder cloak peeking cleanly behind left & right hips with cream edge
    fg.rect(bx - 5.1, cy - 1.5, 2.2, 4.4, p.cloakDeep);
    fg.rect(bx + 2.9, cy - 1.5, 2.2, 4.4, p.cloakDeep);
    fg.set(bx - 4.6, cy + 2.5, p.creamMid);
    fg.set(bx + 4.5, cy + 2.5, p.creamMid);
  }

  // Long flowing golden-blonde back hair locks falling behind shoulders on front/side views
  if (base === 'S') {
    fg.ellipse(bx - 3.6, cy - 1.5 + hairBob * 0.5, 1.7, 2.6, p.hairMid);
    fg.ellipse(bx + 3.6, cy - 1.5 + hairBob * 0.5, 1.7, 2.6, p.hairMid);
    fg.set(bx - 4.3, cy + 0.8 + hairBob, p.hairLit);
    fg.set(bx + 4.3, cy + 0.8 + hairBob, p.hairLit);
  } else if (base === 'SE') {
    fg.ellipse(bx - 2.9 * fSign, cy - 1.4 + hairBob * 0.5, 1.8, 2.7, p.hairMid);
    fg.set(bx - 3.6 * fSign, cy + 0.9 + hairBob, p.hairLit);
  } else if (base === 'E' || base === 'W') {
    const pDir = base === 'E' ? 1 : -1;
    fg.ellipse(bx - 2.3 * pDir, cy - 1.4 + hairBob * 0.5, 1.9, 2.7, p.hairMid);
    fg.set(bx - 3.0 * pDir, cy + 1.0 + hairBob, p.hairLit);
  }
}

function drawArcherHead(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  hx: number,
  hy: number,
  hTilt: number,
  hairBob: number,
  opts: ArcherPoseOpts,
  flipLookX: boolean
) {
  const p = ARCHER_PAL;
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const hpx = fg.sx(hx);
  const hpy = fg.sy(hy + hTilt);
  const surprised = opts.faceMood === 'surprised' || opts.faceMood === 'scared';

  if (base === 'S') {
    // Pointed elf ears peeking cleanly left & right
    drawPointedElfEar(fg, hx - 4.2, hy + 0.3 + hTilt, -1, false);
    drawPointedElfEar(fg, hx + 4.2, hy + 0.3 + hTilt, 1, false);

    // Compact Knight-proportioned head & blonde crown
    g.ellipse(hpx, hpy - 1.8, 12.2, 10.0, p.hairMid);
    g.ellipse(hpx, hpy - 3.5, 10.8, 7.6, p.hairLit);
    g.ellipse(hpx, hpy - 6.0, 7.2, 3.6, p.hairHi);

    // Smooth fair elf face
    g.ellipse(hpx, hpy + 1.8, 8.6, 6.4, p.skinMid);
    g.ellipse(hpx, hpy + 1.4, 8.1, 5.9, p.skinLit);
    g.ellipse(hpx, hpy + 2.4, 6.4, 3.8, p.skinHi);

    // Expressive emerald elf eyes + clean brows
    const eyeY = hpy + 1.6;
    const eyeH = surprised ? 4 : 3;
    g.line(hpx - 6, eyeY - 2, hpx - 3, eyeY - 2, p.hairDark);
    g.line(hpx + 3, eyeY - 2, hpx + 6, eyeY - 2, p.hairDark);
    g.rect(hpx - 6, eyeY - 1, 4, eyeH, p.eyeWhite);
    g.rect(hpx - 5, eyeY - 1, 2, eyeH, p.eyeIris);
    g.set(hpx - 4, eyeY, p.eyeDark);
    g.set(hpx - 5, eyeY - 1, p.eyeWhite);

    g.rect(hpx + 2, eyeY - 1, 4, eyeH, p.eyeWhite);
    g.rect(hpx + 3, eyeY - 1, 2, eyeH, p.eyeIris);
    g.set(hpx + 4, eyeY, p.eyeDark);
    g.set(hpx + 3, eyeY - 1, p.eyeWhite);

    // Subtle rosy cheeks & smile/surprise mouth
    g.set(hpx - 6, eyeY + 3, p.skinMid);
    g.set(hpx + 6, eyeY + 3, p.skinMid);
    if (surprised) {
      g.ellipse(hpx, hpy + 5.3, 1.4, 1.5, p.skinDark);
    } else {
      g.line(hpx - 1, hpy + 5.2, hpx + 1, hpy + 5.2, p.skinDark);
    }

    // Layered golden-blonde bangs & long cheek-framing hair locks (bobbing softly)
    drawBlondeHairLock(g, hpx - 7.4, hpy - 4.0, hpx - 10.6, hpy + 5.2 + hairBob * 1.5, 2.2, false);
    drawBlondeHairLock(g, hpx + 7.4, hpy - 4.0, hpx + 10.6, hpy + 5.2 + hairBob * 1.5, 2.2, false);
    drawBlondeHairLock(g, hpx - 4.6, hpy - 6.8, hpx - 6.8, hpy - 0.5, 2.1, true);
    drawBlondeHairLock(g, hpx - 0.8, hpy - 7.3, hpx - 2.6, hpy - 1.2, 2.1, true);
    drawBlondeHairLock(g, hpx + 2.8, hpy - 7.1, hpx + 5.2, hpy - 0.8, 2.0, true);

    // Crisp green leaf accessory tucked on left temple of hair
    drawGreenLeafAccessory(fg, hx - 3.3, hy - 2.4 + hTilt, -1);
  } else if (base === 'SE') {
    // Far ear slightly tucked, near pointed elf ear crisp on cheek side
    drawPointedElfEar(fg, hx - 3.8 * fSign, hy + 0.3 + hTilt, (-fSign) as -1 | 1, false);

    g.ellipse(hpx - 0.5 * fSign, hpy - 1.8, 11.4, 9.8, p.hairMid);
    g.ellipse(hpx - 0.3 * fSign, hpy - 3.4, 10.0, 7.4, p.hairLit);
    g.ellipse(hpx - 0.5 * fSign, hpy - 5.9, 6.6, 3.4, p.hairHi);

    const fCx = hpx + 3.0 * fSign;
    g.ellipse(fCx + 0.4 * fSign, hpy + 1.6, 7.5, 6.1, p.skinMid);
    g.ellipse(fCx + 0.5 * fSign, hpy + 1.3, 7.0, 5.6, p.skinLit);
    g.ellipse(fCx + 0.8 * fSign, hpy + 2.3, 5.2, 3.5, p.skinHi);

    const eyeY = hpy + 1.5;
    const eyeH = surprised ? 4 : 3;
    const nearEyeX = fCx + 2.5 * fSign;
    const farEyeX = fCx - 3.2 * fSign;
    g.line(nearEyeX - 1.5, eyeY - 2, nearEyeX + 1.5, eyeY - 2, p.hairDark);
    g.line(farEyeX - 1.5, eyeY - 2, farEyeX + 1.5, eyeY - 2, p.hairDark);
    g.rect(nearEyeX - 1.5, eyeY - 1, 3, eyeH, p.eyeWhite);
    g.rect(nearEyeX - (flipLookX ? 1.5 : 0), eyeY - 1, 1.8, eyeH, p.eyeIris);
    g.set(nearEyeX - (flipLookX ? 1.0 : -0.5), eyeY - 1, p.eyeWhite);
    g.rect(farEyeX - 1.5, eyeY - 1, 3, eyeH, p.eyeWhite);
    g.rect(farEyeX - (flipLookX ? 1.5 : 0), eyeY - 1, 1.8, eyeH, p.eyeIris);
    g.set(farEyeX - (flipLookX ? 1.0 : -0.5), eyeY - 1, p.eyeWhite);

    if (surprised) {
      g.ellipse(fCx + 1.2 * fSign, hpy + 5.2, 1.2, 1.4, p.skinDark);
    } else {
      g.line(fCx + 0.2 * fSign, hpy + 5.1, fCx + 1.8 * fSign, hpy + 5.1, p.skinDark);
    }

    drawBlondeHairLock(g, hpx - 6.0 * fSign, hpy - 3.8, hpx - 8.6 * fSign, hpy + 5.6 + hairBob * 1.5, 2.3, false);
    drawBlondeHairLock(g, fCx - 1.8 * fSign, hpy - 6.8, fCx - 3.5 * fSign, hpy - 0.5, 2.1, true);
    drawBlondeHairLock(g, fCx + 2.2 * fSign, hpy - 6.5, fCx + 4.4 * fSign, hpy - 1.0, 1.9, true);

    drawGreenLeafAccessory(fg, hx - 2.6 * fSign, hy - 2.3 + hTilt, (-fSign) as -1 | 1);
  } else if (base === 'E' || base === 'W') {
    const pDir = base === 'E' ? 1 : -1;
    drawPointedElfEar(fg, hx - 2.0 * pDir, hy + 0.3 + hTilt, (-pDir) as -1 | 1, false);

    g.ellipse(hpx - 1.2 * pDir, hpy - 1.8, 10.6, 9.6, p.hairMid);
    g.ellipse(hpx - 0.8 * pDir, hpy - 3.5, 9.2, 7.2, p.hairLit);
    g.ellipse(hpx - 1.0 * pDir, hpy - 5.9, 6.0, 3.3, p.hairHi);

    const fCx = hpx + 5.1 * pDir;
    g.ellipse(fCx - 0.8 * pDir, hpy + 1.6, 5.8, 5.9, p.skinMid);
    g.ellipse(fCx - 0.8 * pDir, hpy + 1.3, 5.4, 5.5, p.skinLit);

    const eyeY = hpy + 1.5;
    const eyeX = fCx + 0.3 * pDir;
    g.line(eyeX - 1.4, eyeY - 2, eyeX + 1.4, eyeY - 2, p.hairDark);
    g.rect(eyeX - 1.4, eyeY - 1, 2.8, surprised ? 4 : 3, p.eyeWhite);
    g.rect(eyeX + (pDir > 0 ? -0.1 : -1.3), eyeY - 1, 1.5, surprised ? 4 : 3, p.eyeIris);
    g.set(eyeX + (pDir > 0 ? 0 : -1.0), eyeY - 1, p.eyeWhite);

    drawBlondeHairLock(g, hpx - 5.6 * pDir, hpy - 3.2, hpx - 8.2 * pDir, hpy + 6.4 + hairBob * 1.5, 2.5, false);
    drawBlondeHairLock(g, fCx - 1.4 * pDir, hpy - 6.4, fCx + 1.8 * pDir, hpy - 1.2, 1.9, true);

    drawGreenLeafAccessory(fg, hx - 2.2 * pDir, hy - 2.3 + hTilt, (-pDir) as -1 | 1);
  } else if (base === 'NE') {
    drawPointedElfEar(fg, hx + 3.8 * fSign, hy + 0.2 + hTilt, fSign as -1 | 1, false);
    drawPointedElfEar(fg, hx - 4.0 * fSign, hy + 0.2 + hTilt, (-fSign) as -1 | 1, true);

    // Blonde hair flowing down back & cheek peek
    fg.ellipse(hx + 2.8 * fSign, hy + 0.2 + hTilt, 1.3, 1.8, p.skinMid);
    g.ellipse(hpx - 0.4 * fSign, hpy - 1.6, 11.4, 9.8, p.hairMid);
    g.ellipse(hpx - 0.5 * fSign, hpy - 3.3, 9.8, 7.2, p.hairLit);
    g.ellipse(hpx - 0.8 * fSign, hpy - 5.8, 6.4, 3.3, p.hairHi);
    drawBlondeHairLock(g, hpx - 4.0 * fSign, hpy + 1.0, hpx - 5.5 * fSign, hpy + 10.5 + hairBob * 1.5, 2.8, false);
    drawBlondeHairLock(g, hpx + 1.5 * fSign, hpy + 1.5, hpx + 1.0 * fSign, hpy + 10.0 + hairBob * 1.5, 2.6, true);
    drawGreenLeafAccessory(fg, hx - 2.4 * fSign, hy - 2.2 + hTilt, (-fSign) as -1 | 1);
  } else {
    // N: back of head with long golden-blonde hair locks cascading smoothly over cloak
    drawPointedElfEar(fg, hx - 4.3, hy + 0.2 + hTilt, -1, false);
    drawPointedElfEar(fg, hx + 4.3, hy + 0.2 + hTilt, 1, false);

    g.ellipse(hpx, hpy - 1.6, 12.2, 10.0, p.hairMid);
    g.ellipse(hpx, hpy - 3.4, 10.6, 7.4, p.hairLit);
    g.ellipse(hpx, hpy - 5.9, 6.8, 3.4, p.hairHi);
    drawBlondeHairLock(g, hpx - 5.5, hpy + 1.0, hpx - 6.8, hpy + 10.5 + hairBob * 1.5, 2.6, false);
    drawBlondeHairLock(g, hpx, hpy + 1.5, hpx, hpy + 11.2 + hairBob * 1.5, 2.8, true);
    drawBlondeHairLock(g, hpx + 5.5, hpy + 1.0, hpx + 6.8, hpy + 10.5 + hairBob * 1.5, 2.6, false);
    drawGreenLeafAccessory(fg, hx - 3.2, hy - 2.1 + hTilt, -1);
  }
}

interface BowHandPose {
  bowHx: number;
  bowHy: number;
  aimDx: number;
  aimDy: number;
  drawHx: number;
  drawHy: number;
  bowBehind: boolean;
  drawBehind: boolean;
  drawPull: number;
  nockedCount: 0 | 1 | 3;
  heldIdleArrow: boolean;
  stringTwang: number;
  glowTips: boolean;
}

function getArcherBowPose(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  torsoY: number,
  opts: ArcherPoseOpts,
  flipLookX: boolean
): BowHandPose {
  const fSign = flipLookX ? -1 : 1;
  const mode = opts.bowMode ?? 'lowered';
  const pull = opts.drawPull ?? 0;

  // Canonical forward aim vector for each facing
  const aimDx =
    base === 'S'
      ? -0.26
      : base === 'N'
      ? 0.28
      : base === 'E'
      ? 1.0
      : base === 'W'
      ? -1.0
      : base === 'SE'
      ? 0.9 * fSign
      : 0.88 * fSign;
  const aimDy =
    base === 'S'
      ? 0.96
      : base === 'N'
      ? -0.96
      : base === 'E' || base === 'W'
      ? 0.0
      : base === 'SE'
      ? 0.44
      : -0.47;

  if (mode === 'lowered') {
    // Bow lowered comfortably in bow hand + single arrow in draw hand
    if (base === 'S') {
      return {
        bowHx: bx - 4.7,
        bowHy: torsoY + 1.4,
        aimDx: -0.78,
        aimDy: 0.62,
        drawHx: bx + 4.6,
        drawHy: torsoY + 1.5,
        bowBehind: false,
        drawBehind: false,
        drawPull: 0,
        nockedCount: 0,
        heldIdleArrow: true,
        stringTwang: 0,
        glowTips: false,
      };
    }
    if (base === 'SE') {
      return {
        bowHx: bx + 4.3 * fSign,
        bowHy: torsoY + 1.3,
        aimDx: 0.82 * fSign,
        aimDy: 0.57,
        drawHx: bx - 4.1 * fSign,
        drawHy: torsoY + 1.6,
        bowBehind: false,
        drawBehind: false,
        drawPull: 0,
        nockedCount: 0,
        heldIdleArrow: true,
        stringTwang: 0,
        glowTips: false,
      };
    }
    if (base === 'E' || base === 'W') {
      const pDir = base === 'E' ? 1 : -1;
      return {
        bowHx: bx + 3.8 * pDir,
        bowHy: torsoY + 1.4,
        aimDx: 0.85 * pDir,
        aimDy: 0.52,
        drawHx: bx - 1.4 * pDir,
        drawHy: torsoY + 1.8,
        bowBehind: false,
        drawBehind: true,
        drawPull: 0,
        nockedCount: 0,
        heldIdleArrow: true,
        stringTwang: 0,
        glowTips: false,
      };
    }
    if (base === 'NE') {
      return {
        bowHx: bx + 4.3 * fSign,
        bowHy: torsoY + 1.1,
        aimDx: 0.85 * fSign,
        aimDy: 0.52,
        drawHx: bx - 4.0 * fSign,
        drawHy: torsoY + 1.5,
        bowBehind: false,
        drawBehind: true,
        drawPull: 0,
        nockedCount: 0,
        heldIdleArrow: true,
        stringTwang: 0,
        glowTips: false,
      };
    }
    // N
    return {
      bowHx: bx - 4.6,
      bowHy: torsoY + 1.2,
      aimDx: -0.82,
      aimDy: 0.57,
      drawHx: bx + 4.5,
      drawHy: torsoY + 1.4,
      bowBehind: true,
      drawBehind: true,
      drawPull: 0,
      nockedCount: 0,
      heldIdleArrow: true,
      stringTwang: 0,
      glowTips: false,
    };
  }

  // Raised aiming / drawing / releasing pose
  const isTri = mode === 'triAim' || mode === 'triRelease';
  const isRelease = mode === 'release' || mode === 'triRelease';
  const bowRaiseY = torsoY - 1.1;
  const bowHx =
    base === 'S'
      ? bx - 4.1
      : base === 'N'
      ? bx + 4.2
      : base === 'E'
      ? bx + 5.2
      : base === 'W'
      ? bx - 5.2
      : bx + 4.7 * fSign;
  const bowHy =
    base === 'S'
      ? bowRaiseY + 0.8
      : base === 'N'
      ? bowRaiseY - 0.5
      : bowRaiseY;

  const anchorBack = isRelease ? 1.8 : 1.0 + pull * 3.1;
  const drawHx =
    base === 'S'
      ? bx + 2.6 + pull * 1.3
      : base === 'N'
      ? bx - 2.6 - pull * 1.1
      : bowHx - aimDx * anchorBack;
  const drawHy =
    base === 'S'
      ? bowRaiseY - 0.3 - pull * 0.4
      : base === 'N'
      ? bowRaiseY - 0.5
      : bowHy - aimDy * anchorBack - 0.2;

  return {
    bowHx,
    bowHy,
    aimDx,
    aimDy,
    drawHx,
    drawHy,
    bowBehind: base === 'N',
    drawBehind: base === 'N' || base === 'NE',
    drawPull: isRelease ? 0 : pull,
    nockedCount: isRelease ? 0 : mode === 'raise' ? 1 : isTri ? 3 : 1,
    heldIdleArrow: false,
    stringTwang: isRelease ? 0.9 : 0,
    glowTips: isTri && pull >= 0.85,
  };
}

function drawStandingArcher(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  opts: ArcherPoseOpts,
  flipLookX = false
) {
  const p = ARCHER_PAL;
  const fSign = flipLookX ? -1 : 1;
  const legL = opts.legL ?? 0;
  const legR = opts.legR ?? 0;
  const hairBob = opts.hairBob ?? 0;
  const cloakShift = opts.cloakSway ?? 0;
  const stretchOffset = opts.stretch ? -1 : 0;
  const squashOffset = opts.squash ? 1 : 0;
  const grab = Boolean(opts.oneHandGrab);
  const sw = opts.dangleSway ?? 0;
  const drooping = Boolean(opts.dangling && !opts.armsUp && opts.faceMood !== 'surprised');
  const leftOnViewerLeft = base === 'N' || base === 'NE';
  const hangDx = grab ? (base === 'E' || base === 'W' ? 0 : leftOnViewerLeft ? 1 : -1) : 0;
  const bodySway = opts.dangling ? sw : 0;
  const legSwing = opts.dangling ? sw * 2 : 0;
  const headDrop = drooping ? 2 : grab ? 1 : 0;
  const bx = cx + hangDx + bodySway;

  const torsoY = cy + squashOffset;
  const legTopY = torsoY + 2.3;

  // 1. BACK CLOAK CAPE & LONG BLONDE BACK HAIR
  drawBackHairAndCloak(fg, base, bx, torsoY, cloakShift, hairBob, flipLookX);

  // 2. SLIM LEGS & CUFFED BROWN BOOTS (Knight 2-unit leg width)
  if (opts.dangling) {
    const legEnd = grab ? 5 : 6;
    if (base === 'S' || base === 'N') {
      fg.rect(bx - 3 + legSwing, cy + 3, 2, legEnd - 2.3, p.leggingsLit);
      fg.rect(bx - 3 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx - 3 + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
      fg.rect(bx + 2 + legSwing, cy + 3, 2, legEnd - 2.3, p.leggingsDark);
      fg.rect(bx + 2 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx + 2 + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
    } else if (base === 'W') {
      fg.rect(bx + legSwing, cy + 3, 2, legEnd - 2.3, p.leggingsDark);
      fg.rect(bx + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
      fg.rect(bx - 3 + legSwing, cy + 3, 2, legEnd - 2.3, p.leggingsLit);
      fg.rect(bx - 3 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx - 3 + legSwing, cy + legEnd, 2, 1.3, p.bootMid);
    } else {
      fg.rect(bx - 2 + legSwing, cy + 3, 2, legEnd - 2.3, p.leggingsDark);
      fg.rect(bx - 2 + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
      fg.rect(bx + 1 + legSwing, cy + 3, 2, legEnd - 2.3, p.leggingsLit);
      fg.rect(bx + 1 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx + 1 + legSwing, cy + legEnd, 2, 1.3, p.bootMid);
    }
  } else if (opts.squash) {
    fg.rect(bx - 3.5, legTopY, 2, 1.8, p.leggingsLit);
    fg.rect(bx - 3.5, legTopY + 1.3, 2, 0.6, p.bootCuff);
    fg.rect(bx - 3.5, legTopY + 1.8, 2, 1.2, p.bootMid);
    fg.rect(bx + 1.8, legTopY, 2, 1.8, p.leggingsDark);
    fg.rect(bx + 1.8, legTopY + 1.3, 2, 0.6, p.bootCuff);
    fg.rect(bx + 1.8, legTopY + 1.8, 2, 1.2, p.bootDark);
  } else if (base === 'S' || base === 'N') {
    const lFootY = Math.min(26.4, legTopY + 2.8 + Math.min(0, legL));
    const rFootY = Math.min(26.4, legTopY + 2.8 + Math.min(0, legR));
    fg.rect(bx - 3, legTopY, 2, Math.max(1.5, lFootY - legTopY - 0.9), p.leggingsLit);
    fg.rect(bx - 3, lFootY - 1.1, 2, 0.7, p.bootCuff);
    fg.rect(bx - 3, lFootY - 0.5, 2, 1.3, p.bootMid);

    fg.rect(bx + 2, legTopY, 2, Math.max(1.5, rFootY - legTopY - 0.9), p.leggingsDark);
    fg.rect(bx + 2, rFootY - 1.1, 2, 0.7, p.bootCuff);
    fg.rect(bx + 2, rFootY - 0.5, 2, 1.3, p.bootDark);
  } else if (base === 'W') {
    const lx = bx - 3 + legL;
    const rx = bx + legR;
    fg.rect(rx, legTopY, 2, 2.0, p.leggingsDark);
    fg.rect(rx, legTopY + 1.7, 2, 1.3, p.bootDark);
    fg.rect(lx, legTopY, 2, 2.0, p.leggingsLit);
    fg.rect(lx, legTopY + 1.2, 2, 0.6, p.bootCuff);
    fg.rect(lx, legTopY + 1.7, 2, 1.3, p.bootMid);
    fg.set(lx - 0.6, legTopY + 2.5, p.bootLit);
  } else {
    const lx = bx - 2 + legL;
    const rx = bx + 1 + legR;
    fg.rect(lx, legTopY, 2, 2.0, p.leggingsDark);
    fg.rect(lx, legTopY + 1.7, 2, 1.3, p.bootDark);
    fg.rect(rx, legTopY, 2, 2.0, p.leggingsLit);
    fg.rect(rx, legTopY + 1.2, 2, 0.6, p.bootCuff);
    fg.rect(rx, legTopY + 1.7, 2, 1.3, p.bootMid);
    fg.set(rx + 1.6, legTopY + 2.5, p.bootLit);
  }

  // Front-view quiver arrow tails peeking over shoulder behind torso
  if (base !== 'N' && base !== 'NE') {
    drawBackQuiver(fg, base, bx, torsoY, flipLookX, false);
  }

  const bowPose = getArcherBowPose(base, bx, torsoY, opts, flipLookX);
  const shLeftX = base === 'E' || base === 'W' ? bx - 0.5 : bx - 3.5;
  const shRightX = base === 'E' || base === 'W' ? bx + 0.5 : bx + 3.5;
  const shY = torsoY - 1.0;

  // Bow shoulder vs draw shoulder assignment (never crosses)
  const bowIsViewerLeft = bowPose.bowHx <= bx;
  const bowShX = bowIsViewerLeft ? shLeftX : shRightX;
  const drawShX = bowIsViewerLeft ? shRightX : shLeftX;

  // 3. BACK-LAYER ARMS / BOW
  if (!grab && !opts.armsUp) {
    if (bowPose.bowBehind) {
      drawArcherArm(fg, bowShX, shY, bowPose.bowHx, bowPose.bowHy, bowIsViewerLeft ? -0.5 : 0.5, true);
      drawWoodenLongbow(fg, bowPose.bowHx, bowPose.bowHy, bowPose.aimDx, bowPose.aimDy, bowPose.drawHx, bowPose.drawHy, {
        drawPull: bowPose.drawPull,
        nockedCount: bowPose.nockedCount,
        stringTwang: bowPose.stringTwang,
        glowTips: bowPose.glowTips,
      });
    }
    if (bowPose.drawBehind) {
      drawArcherArm(fg, drawShX, shY, bowPose.drawHx, bowPose.drawHy, bowIsViewerLeft ? 0.5 : -0.5, true);
      if (bowPose.heldIdleArrow) {
        drawCreamFeatheredArrow(fg, bowPose.drawHx, bowPose.drawHy, bowIsViewerLeft ? 0.35 : -0.35, 0.94, 5.2);
      }
    }
  }

  // 4. FOREST-GREEN TUNIC WITH CREAM TRIM & BROWN BELT WITH ROUND GOLD BUCKLE
  const torsoH = opts.squash ? 2.6 : opts.stretch ? 3.3 : 3.0;
  if (base === 'S' || base === 'N') {
    const torsoW = opts.squash ? 4.9 : 4.3;
    fg.ellipse(bx, torsoY + 0.5, torsoW, torsoH + 0.2, p.greenDark);
    fg.ellipse(bx, torsoY + 0.1, torsoW - 0.3, torsoH - 0.1, p.greenMid);
    fg.ellipse(bx - 0.5, torsoY - 0.6, torsoW - 1.4, torsoH - 1.2, p.greenLit);
    // Tunic cream bottom trim
    fg.line(bx - 3.6, torsoY + 2.4, bx + 3.6, torsoY + 2.4, p.creamLit);
    if (base === 'S') {
      // Cream V-neck tunic trim & shoulder cloak drape
      fg.line(bx - 2.0, torsoY - 1.8, bx, torsoY + 0.2, p.creamHi);
      fg.line(bx + 2.0, torsoY - 1.8, bx, torsoY + 0.2, p.creamHi);
    }
    // Brown belt & round gold buckle
    fg.rect(bx - 3.9, torsoY + 1.3, 7.8, 0.9, p.beltLit);
    fg.line(bx - 3.7, torsoY + 2.0, bx + 3.7, torsoY + 2.0, p.beltDark);
    if (base === 'S') {
      fg.ellipse(bx, torsoY + 1.75, 1.05, 1.05, p.goldDark);
      fg.ellipse(bx, torsoY + 1.65, 0.78, 0.78, p.goldLit);
      fg.set(bx - 0.3, torsoY + 1.45, p.goldHi);
    }
  } else if (base === 'SE' || base === 'NE') {
    const faceSign = fSign;
    fg.ellipse(bx, torsoY + 0.5, 4.1, torsoH + 0.2, p.greenDark);
    fg.ellipse(bx + 0.3 * faceSign, torsoY + 0.1, 3.8, torsoH - 0.1, p.greenMid);
    fg.ellipse(bx - 0.2 * faceSign, torsoY - 0.6, 2.7, 1.7, p.greenLit);
    fg.line(bx - 3.2, torsoY + 2.4, bx + 3.2, torsoY + 2.4, p.creamLit);
    if (base === 'SE') {
      fg.line(bx - 0.8 * faceSign, torsoY - 1.7, bx + 1.1 * faceSign, torsoY + 0.2, p.creamHi);
    }
    fg.rect(bx - 3.5, torsoY + 1.3, 7.0, 0.9, p.beltLit);
    fg.line(bx - 3.3, torsoY + 2.0, bx + 3.3, torsoY + 2.0, p.beltDark);
    if (base === 'SE') {
      const bkX = bx + 1.2 * faceSign;
      fg.ellipse(bkX, torsoY + 1.75, 0.95, 0.95, p.goldDark);
      fg.ellipse(bkX, torsoY + 1.65, 0.7, 0.7, p.goldLit);
      fg.set(bkX - 0.25, torsoY + 1.45, p.goldHi);
    }
  } else {
    const pDir = base === 'E' ? 1 : -1;
    fg.ellipse(bx, torsoY + 0.5, 3.5, torsoH + 0.2, p.greenDark);
    fg.ellipse(bx + 0.3 * pDir, torsoY + 0.1, 3.2, torsoH - 0.1, p.greenMid);
    fg.ellipse(bx + 0.2 * pDir, torsoY - 0.6, 2.3, 1.7, p.greenLit);
    fg.line(bx - 2.9, torsoY + 2.4, bx + 2.9, torsoY + 2.4, p.creamLit);
    fg.rect(bx - 3.1, torsoY + 1.3, 6.2, 0.9, p.beltLit);
    fg.line(bx - 2.9, torsoY + 2.0, bx + 2.9, torsoY + 2.0, p.beltDark);
    const bkX = bx + 1.8 * pDir;
    fg.ellipse(bkX, torsoY + 1.75, 0.85, 0.85, p.goldDark);
    fg.ellipse(bkX, torsoY + 1.65, 0.62, 0.62, p.goldLit);
  }

  // N / NE back cloak & diagonal quiver strapped on cloak
  if (base === 'N' || base === 'NE') {
    const cw = base === 'N' ? 4.4 : 4.0;
    fg.ellipse(bx, torsoY + 0.4 + hairBob * 0.15, cw, 2.8, p.greenDark);
    fg.ellipse(bx, torsoY - 0.1, cw - 0.6, 2.2, p.greenMid);
    fg.line(bx - cw + 0.8, torsoY + 2.4, bx + cw - 0.8, torsoY + 2.4, p.creamLit);
    drawBackQuiver(fg, base, bx, torsoY, flipLookX, true);
  }

  // Green cloak mantle drape over shoulders with cream edge trim
  const collarY = torsoY - 1.9 + stretchOffset * 0.5;
  fg.ellipse(bx, collarY, base === 'E' || base === 'W' ? 3.5 : 4.2, 1.15, p.greenDark);
  fg.line(bx - 3.4, collarY + 0.6, bx + 3.4, collarY + 0.6, p.creamLit);

  // 5. BLONDE ELF HEAD + POINTED EARS + GREEN LEAF HAIR ACCESSORY
  const headY = torsoY - 5.1 + stretchOffset + headDrop;
  const hTilt = opts.faceMood === 'surprised' || opts.faceMood === 'scared' ? -1 : drooping ? 1 : 0;
  drawArcherHead(fg, base, bx, headY, hTilt, hairBob, opts, flipLookX);

  // 6. FOREGROUND ARMS, WOODEN LONGBOW & QUIVER ARROWS
  if (grab) {
    const handY = Math.max(1, cy - 15);
    const handX =
      base === 'E'
        ? cx - 1
        : base === 'W'
        ? cx + 1
        : leftOnViewerLeft
        ? cx + hangDx - 4.5
        : cx + hangDx + 4.5;
    const grabShoulderX =
      base === 'E' ? bx - 0.5 : base === 'W' ? bx + 0.5 : leftOnViewerLeft ? bx - 3.5 : bx + 3.5;
    drawArcherArm(fg, grabShoulderX, shY - 0.5, handX, handY, 0, base === 'E');

    const offShX =
      base === 'E' ? bx + 0.5 : base === 'W' ? bx - 0.5 : leftOnViewerLeft ? bx + 3.5 : bx - 3.5;
    const offHandX = offShX + legSwing + (base === 'E' ? 1.0 : base === 'W' ? -1.0 : leftOnViewerLeft ? 0.5 : -0.5);
    const offHandY = cy + 2.5;
    drawArcherArm(fg, offShX, shY, offHandX, offHandY, 0.3, false);
    drawWoodenLongbow(fg, offHandX, offHandY, base === 'W' ? -0.45 : 0.45, 0.88, offHandX, offHandY, {
      bowScale: 0.9,
      drawPull: 0,
      nockedCount: 0,
    });
  } else if (opts.armsUp) {
    drawArcherArm(fg, bx - 3.5, shY, bx - 5.1, torsoY - 6.5, -0.5, false);
    drawArcherArm(fg, bx + 3.5, shY, bx + 5.1, torsoY - 6.5, 0.5, false);
    drawWoodenLongbow(fg, bx - 5.1, torsoY - 6.5, -0.5, -0.86, bx - 5.1, torsoY - 6.5, {
      bowScale: 0.92,
      drawPull: 0,
      nockedCount: 0,
    });
  } else {
    if (!bowPose.bowBehind) {
      const bowShaded = base === 'SE' && ((bowIsViewerLeft && flipLookX) || (!bowIsViewerLeft && !flipLookX));
      drawArcherArm(fg, bowShX, shY, bowPose.bowHx, bowPose.bowHy, bowIsViewerLeft ? -0.5 : 0.5, bowShaded);
      drawWoodenLongbow(fg, bowPose.bowHx, bowPose.bowHy, bowPose.aimDx, bowPose.aimDy, bowPose.drawHx, bowPose.drawHy, {
        drawPull: bowPose.drawPull,
        nockedCount: bowPose.nockedCount,
        stringTwang: bowPose.stringTwang,
        glowTips: bowPose.glowTips,
      });
    }
    if (!bowPose.drawBehind) {
      const drawShaded = base === 'SE' && ((!bowIsViewerLeft && flipLookX) || (bowIsViewerLeft && !flipLookX));
      drawArcherArm(fg, drawShX, shY, bowPose.drawHx, bowPose.drawHy, bowIsViewerLeft ? 0.5 : -0.5, drawShaded);
      if (bowPose.heldIdleArrow) {
        drawCreamFeatheredArrow(fg, bowPose.drawHx, bowPose.drawHy, bowIsViewerLeft ? 0.35 : -0.35, 0.94, 5.2);
      }
    }
  }
}

export function drawArcherDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number
): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const p = ARCHER_PAL;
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
  let shadowRx = 5.8;
  let shadowAlpha = 90;
  const pose: ArcherPoseOpts = {};

  if (state === 'idle') {
    // Bow lowered, one arrow in hand, long blonde hair bobbing gently
    const bobMap = [0, 0, -0.45, -0.9, -0.9, -0.45, 0, 0];
    const hairBobMap = [0, 0.25, 0.45, 0.1, -0.25, -0.45, -0.15, 0];
    offY = bobMap[frame];
    pose.hairBob = hairBobMap[frame];
    pose.cloakSway = frame >= 2 && frame <= 5 ? 0.4 : 0;
    pose.bowMode = 'lowered';
  } else if (state === 'move') {
    // Knight-calibrated 8-frame hopping leap
    pose.hairBob = frame >= 1 && frame <= 4 ? 0.55 : -0.2;
    pose.cloakSway = frame >= 1 && frame <= 5 ? 1.0 : 0.3;
    pose.bowMode = 'lowered';
    if (frame === 0) {
      offX = -3;
      offY = 1;
      pose.squash = true;
      shadowRx = 6.8;
      shadowAlpha = 88;
    } else if (frame === 1) {
      offX = -2;
      offY = -1;
      pose.stretch = true;
      shadowRx = 5.2;
      shadowAlpha = 68;
    } else if (frame === 2) {
      offX = -0.5;
      offY = -3.2;
      pose.stretch = true;
      pose.dangling = true;
      shadowRx = 4.0;
      shadowAlpha = 48;
    } else if (frame === 3) {
      offX = 1.2;
      offY = -4.2;
      pose.stretch = true;
      pose.dangling = true;
      shadowRx = 3.4;
      shadowAlpha = 36;
    } else if (frame === 4) {
      offX = 2.0;
      offY = -1.6;
      pose.dangling = true;
      shadowRx = 5.0;
      shadowAlpha = 65;
    } else if (frame === 5) {
      offX = 2.4;
      offY = 2;
      pose.squash = true;
      shadowRx = 8.0;
      shadowAlpha = 105;
    } else if (frame === 6) {
      offX = 3;
      offY = -1;
      pose.stretch = true;
      shadowRx = 5.6;
      shadowAlpha = 78;
    } else {
      offX = 3;
      offY = 0;
    }
  } else if (state === 'attack') {
    // Draws bow, aims, releases (no arrow in the air)
    if (frame === 0) {
      pose.bowMode = 'raise';
      pose.drawPull = 0.2;
    } else if (frame === 1) {
      offX = -0.4;
      pose.bowMode = 'aim';
      pose.drawPull = 0.55;
    } else if (frame === 2) {
      offX = -0.7;
      pose.bowMode = 'aim';
      pose.drawPull = 0.88;
      pose.squash = true;
    } else if (frame === 3) {
      offX = -0.8;
      pose.bowMode = 'aim';
      pose.drawPull = 1.0;
      pose.squash = true;
    } else if (frame === 4) {
      // Release! String snaps forward, no arrow in air
      offX = 0.3;
      pose.bowMode = 'release';
      pose.hairBob = -0.4;
    } else if (frame === 5) {
      offX = 0.1;
      pose.bowMode = 'release';
    } else if (frame === 6) {
      pose.bowMode = 'lowered';
    } else {
      pose.bowMode = 'lowered';
    }
  } else if (state === 'super') {
    // Tri-Piercing Volley: draws 3 arrows at once, holds, fires in narrow fan
    if (frame === 0) {
      pose.bowMode = 'triAim';
      pose.drawPull = 0.35;
      pose.squash = true;
    } else if (frame === 1) {
      offX = -0.6;
      pose.bowMode = 'triAim';
      pose.drawPull = 0.78;
      pose.squash = true;
    } else if (frame === 2) {
      offX = -1.0;
      pose.bowMode = 'triAim';
      pose.drawPull = 1.0;
      pose.squash = true;
    } else if (frame === 3) {
      offX = -1.0;
      pose.bowMode = 'triAim';
      pose.drawPull = 1.0;
      pose.squash = true;
    } else if (frame === 4) {
      // Volley Fire!
      offX = 0.6;
      pose.bowMode = 'triRelease';
      pose.hairBob = -0.5;
    } else if (frame === 5) {
      offX = 0.3;
      pose.bowMode = 'triRelease';
    } else if (frame === 6) {
      pose.bowMode = 'lowered';
    } else {
      pose.bowMode = 'lowered';
    }
  } else if (state === 'passive') {
    // Rapid Rhythm: accelerates from slow draw (frame 0-1, stack 1) to blur speed (frame 6-7, stack 4), resetting on loop
    pose.squash = frame % 2 === 1;
    pose.cloakSway = 0.25 + Math.floor(frame / 2) * 0.25;
    if (frame === 0) {
      // Slow deliberate draw (Stack 1)
      pose.bowMode = 'aim';
      pose.drawPull = 0.65;
    } else if (frame === 1) {
      // Stack 1 release
      pose.bowMode = 'release';
    } else if (frame === 2) {
      // Quick re-nock draw (Stack 2)
      pose.bowMode = 'aim';
      pose.drawPull = 0.9;
    } else if (frame === 3) {
      // Stack 2 snap release
      pose.bowMode = 'release';
    } else if (frame === 4) {
      // Rapid full draw (Stack 3)
      pose.bowMode = 'aim';
      pose.drawPull = 1.0;
      pose.hairBob = 0.3;
    } else if (frame === 5) {
      // Stack 3 rapid burst release
      pose.bowMode = 'release';
      pose.motionBlur = true;
    } else if (frame === 6) {
      // Stack 4 peak blur rapid volley
      pose.bowMode = 'aim';
      pose.drawPull = 1.0;
      pose.motionBlur = true;
      pose.hairBob = 0.5;
    } else {
      // Frame 8 (idx 7): Peak blur snap easing to reset loop cleanly
      pose.bowMode = 'release';
      pose.motionBlur = true;
      pose.hairBob = -0.35;
    }
  } else if (state === 'hit') {
    pose.bowMode = 'lowered';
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
  } else if (state === 'lift') {
    pose.bowMode = 'lowered';
    pose.hairBob = 0.4;
    if (frame === 1) {
      offY = -0.8;
      pose.faceMood = 'surprised';
    } else if (frame === 2) {
      offY = -1.2;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.faceMood = 'surprised';
      shadowRx = 5.2;
      shadowAlpha = 78;
    } else if (frame === 3) {
      offY = -1.8;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.faceMood = 'surprised';
      shadowRx = 4.8;
      shadowAlpha = 70;
    } else if (frame === 4) {
      offY = -2.2;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -1;
      pose.faceMood = 'surprised';
      shadowRx = 4.4;
      shadowAlpha = 65;
    } else if (frame === 5) {
      offY = -2.8;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 1;
      shadowRx = 3.8;
      shadowAlpha = 52;
    } else if (frame === 6) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -0.5;
      shadowRx = 3.5;
      shadowAlpha = 46;
    } else if (frame === 7) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 0;
      shadowRx = 3.4;
      shadowAlpha = 44;
    }
  } else if (state === 'float') {
    const swayMap = [-1, -1, -0.5, 0, 1, 1, 0.5, 0];
    const bobMap = [0, -0.8, -1, -0.4, 0.8, 1, 0.4, 0];
    offY = -2 + bobMap[frame];
    pose.bowMode = 'lowered';
    pose.dangling = true;
    pose.oneHandGrab = true;
    pose.dangleSway = swayMap[frame];
    pose.hairBob = swayMap[frame] * 0.4;
    pose.cloakSway = 0.6;
    shadowRx = 3.5;
    shadowAlpha = 44;
  } else if (state === 'drop') {
    pose.bowMode = 'lowered';
    pose.cloakSway = frame === 1 || frame === 2 ? 1.1 : 0.4;
    if (frame === 0) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      shadowRx = 3.4;
      shadowAlpha = 44;
    } else if (frame === 1) {
      offY = -2.5;
      pose.armsUp = true;
      pose.faceMood = 'surprised';
      pose.dangling = true;
      shadowRx = 4.0;
      shadowAlpha = 56;
    } else if (frame === 2) {
      offY = -1.6;
      pose.armsUp = true;
      pose.faceMood = 'scared';
      pose.dangling = true;
      shadowRx = 4.8;
      shadowAlpha = 72;
    } else if (frame === 3) {
      offY = 2;
      pose.squash = true;
      shadowRx = 7.4;
      shadowAlpha = 100;
    } else if (frame === 4) {
      offY = 0.5;
      shadowRx = 6.5;
      shadowAlpha = 92;
    } else if (frame === 5) {
      offY = -1;
      pose.stretch = true;
      shadowRx = 5.6;
      shadowAlpha = 82;
    }
  }

  // DEATH ANIMATION (8 frames)
  if (state === 'death') {
    const flipLookX = dir === 'SW' || dir === 'NW';
    const staggerBack = (delta: number) => (dir === 'W' || flipLookX ? 16 + delta : 16 - delta);
    shadowGrid.ellipse(16, GROUND_Y, frame >= 3 ? 8.5 : 5.8, 2.2, [12, 14, 20, 95], true);

    if (frame === 0) {
      drawStandingArcher(fg, base, staggerBack(0.5), BASE_CY + 0.4, { legL: -0.5 }, flipLookX);
    } else if (frame === 1) {
      drawStandingArcher(fg, base, staggerBack(1.1), BASE_CY + 2.0, { legL: 0.5, legR: -0.5, hairBob: 0.6 }, flipLookX);
    } else if (frame === 2) {
      drawStandingArcher(fg, base, staggerBack(2.0), BASE_CY + 4.0, { legL: 1, legR: -1, squash: true }, flipLookX);
    } else if (frame === 3) {
      fg.ellipse(15, 25, 5.2, 2.5, p.greenMid);
      fg.ellipse(11.4, 24.4, 2.7, 2.2, p.hairLit);
      fg.set(10.5, 23.4, p.leafLit);
      fg.line(13.5, 25.0, 17.5, 25.0, p.creamLit);
      drawWoodenLongbow(fg, 19.5, 26.2, 0.4, 0.9, 19.5, 26.2, { bowScale: 0.85 });
    } else if (frame === 4) {
      fg.ellipse(15.5, 26.1, 5.8, 2.1, p.greenDark);
      fg.ellipse(12.0, 25.4, 2.6, 1.9, p.hairLit);
      fg.set(11.2, 24.6, p.leafMid);
      fg.line(14, 26.2, 17.5, 26.2, p.creamMid);
      drawCreamFeatheredArrow(fg, 19.2, 27.0, 1, 0, 4.5);
    } else if (frame === 5) {
      fg.ellipse(15.5, 26.5, 5.2, 1.9, p.greenDark);
      fg.ellipse(12.4, 25.9, 2.3, 1.7, p.hairMid);
      fg.ellipse(15.5, 26.4, 2.5, 0.9, p.creamMid);
    } else if (frame === 6) {
      fg.ellipse(15.5, 26.8, 4.6, 1.7, p.cloakDeep);
      fg.ellipse(13.0, 26.1, 2.1, 1.5, p.hairMid);
    } else {
      fg.ellipse(15.5, 27.0, 4.0, 1.5, p.cloakDeep);
      fg.ellipse(13.8, 26.3, 1.8, 1.2, p.hairDark);
      fg.set(17.5, 26.5, p.bowMid);
    }

    fg.outline(p.outline);
    if (frame === 5) fg.scaleAlpha(0.88);
    else if (frame === 6) fg.scaleAlpha(0.75);
    else if (frame === 7) fg.scaleAlpha(0.6);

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
  drawStandingArcher(fg, base, 16 + dx, BASE_CY + dy, pose, flipLookX);
  if (whiteFlash) {
    fg.applyFlash([255, 255, 255, 255], 0.92);
  }
  fg.outline(p.outline);

  const acx = 16 + dx;
  const acy = BASE_CY + dy;
  const fwdAngle = (info.degrees * Math.PI) / 180;
  const bowAnchorX = acx + Math.cos(fwdAngle) * 5.2;
  const bowAnchorY = acy - 0.8 + Math.sin(fwdAngle) * 2.8;

  // ATTACK VFX: Tiny bowstring release twang spark right at the bow (strictly no arrow in air)
  if (state === 'attack' && frame === 4) {
    const px = -Math.sin(fwdAngle);
    const py = Math.cos(fwdAngle);
    fx.line(
      bowAnchorX - px * 2.2,
      bowAnchorY - py * 2.2,
      bowAnchorX + px * 2.2,
      bowAnchorY + py * 2.2,
      p.releaseFlash
    );
    fx.set(bowAnchorX + Math.cos(fwdAngle) * 1.4, bowAnchorY + Math.sin(fwdAngle) * 1.4, p.fanStreakCore);
  }

  // SUPER VFX (Tri-Piercing Volley): Charge glints on hold frames + 3 narrow fan streaks on release!
  if (state === 'super') {
    if (frame === 2 || frame === 3) {
      const tipX = bowAnchorX + Math.cos(fwdAngle) * 2.4;
      const tipY = bowAnchorY + Math.sin(fwdAngle) * 1.6;
      fx.blend(tipX, tipY, p.fanStreakCore);
      fx.blend(tipX + Math.cos(fwdAngle + 0.24) * 1.5, tipY + Math.sin(fwdAngle + 0.24) * 1.2, p.fanStreakGold);
      fx.blend(tipX + Math.cos(fwdAngle - 0.24) * 1.5, tipY + Math.sin(fwdAngle - 0.24) * 1.2, p.fanStreakGold);
    } else if (frame === 4 || frame === 5) {
      const fanOffsets = [-0.21, 0, 0.21];
      const rStart = frame === 4 ? 1.2 : 3.2;
      const rEnd = frame === 4 ? 7.8 : 9.8;
      for (const da of fanOffsets) {
        const a = fwdAngle + da;
        const x0 = bowAnchorX + Math.cos(a) * rStart;
        const y0 = bowAnchorY + Math.sin(a) * rStart * 0.72;
        const x1 = bowAnchorX + Math.cos(a) * rEnd;
        const y1 = bowAnchorY + Math.sin(a) * rEnd * 0.72;
        fx.line(x0, y0, x1, y1, frame === 4 ? p.fanStreakCore : p.fanStreakGold);
        fx.blend(x1, y1, p.fanStreakGreen);
      }
    }
  }

  // PASSIVE VFX (Rapid Rhythm): Growing yellow wisp aura & small speed lines (Stacks 1..4 across 8 frames, resetting on loop)
  if (state === 'passive') {
    const stackLevel = Math.min(4, 1 + Math.floor(frame / 2)); // 0-1: 1, 2-3: 2, 4-5: 3, 6-7: 4
    drawArcherRapidWispAura(bgAura, fx, acx, acy - 1.5, stackLevel, frame);

    // Motion blur afterimage streaks around bow arm in high-tempo frames 5-7
    if (pose.motionBlur) {
      const px = -Math.sin(fwdAngle);
      const py = Math.cos(fwdAngle);
      fx.line(
        bowAnchorX - px * 2.5,
        bowAnchorY - py * 2.5,
        bowAnchorX + px * 2.5,
        bowAnchorY + py * 2.5,
        p.blurGhost
      );
      fx.blend(bowAnchorX + Math.cos(fwdAngle) * 2.4, bowAnchorY + Math.sin(fwdAngle) * 1.8, p.fanStreakCore);
    }
  }

  // LIFT surprise glint on Frame 2 (0-indexed 1)
  if (state === 'lift' && frame === 1) {
    const gx = 16 + dx;
    const gy = Math.max(1, BASE_CY + dy - 14.5);
    fx.line(gx, gy, gx, gy + 2, p.surpriseGold);
    fx.set(gx, gy + 3, p.surpriseGold);
  }

  // DROP (frame 3) & MOVE (frame 5) landing dust puffs
  if ((state === 'drop' && (frame === 3 || frame === 4)) || (state === 'move' && (frame === 5 || frame === 6))) {
    const primary = (state === 'drop' && frame === 3) || (state === 'move' && frame === 5);
    if (primary) {
      fx.ellipse(8, GROUND_Y - 1, 2.5, 1.5, p.dustLit, true);
      fx.ellipse(24, GROUND_Y - 1, 2.5, 1.5, p.dustLit, true);
      fx.set(6, GROUND_Y - 3, p.dustMid);
      fx.set(26, GROUND_Y - 3, p.dustMid);
      fx.set(10, GROUND_Y + 1, p.dustMid);
      fx.set(22, GROUND_Y + 1, p.dustMid);
    } else {
      fx.set(6, GROUND_Y - 2, p.dustMid);
      fx.set(26, GROUND_Y - 2, p.dustMid);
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
