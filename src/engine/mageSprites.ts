/**
 * Procedural 8-Directional Mage (AoE Controller) Pixel Art Sprite Engine (100x100 Native + 8-Frame System)
 * Calibrated strictly to the Royal Knight's 100x100 chibi pixel art style, proportions,
 * #161922 outer outline, value-ramp shading, shared lift/float/drop/move mechanics, and ground shadow.
 *
 * Character Spec (AoE Controller):
 * - Big purple witch hat with a cream brim edge and an orange-brown band with a square gold buckle
 * - Long wavy red hair cascading over purple collar & shoulders
 * - Purple robe with cream trim, purple collar, brown belt, slim brown boots
 * - Prop: twisted wooden staff topped with a lavender orb
 * - Idle: staff held upright, orb glowing softly, witch hat tip swaying
 * - Attack: staff flick that launches a small fire bolt (bolt not drawn)
 * - Super (Glacial Nova): raises the staff high, orb turns frost blue, slams staff down; cold mist around character
 * - Passive (Fiery Cascade): orb wrapped in orange flames, fiery embers cascade backward like a trail, unique flicker per frame
 */

import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, PixelGrid, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import { drawMageGlacialShards, mirrorCanvasX } from './spriteVfx';

const MAGE_PAL = {
  outline: hex('#161922'),
  // Long wavy red hair (rich crimson cel-shaded ramp matching Archer/Assassin saturation)
  hairHi: hex('#f87171'),
  hairLit: hex('#ef4444'),
  hairMid: hex('#dc2626'),
  hairDark: hex('#991b1b'),
  hairDeep: hex('#691111'),
  // Fair mage skin & expressive eyes
  skinHi: hex('#fde8d7'),
  skinLit: hex('#f5cfb6'),
  skinMid: hex('#d9a786'),
  skinDark: hex('#a87455'),
  eyeWhite: hex('#f8fafc'),
  eyeIris: hex('#9333ea'),
  eyeDark: hex('#1e1b2e'),
  // Big purple witch hat, purple collar, purple robe & cape
  purpleHi: hex('#c084fc'),
  purpleLit: hex('#9333ea'),
  purpleMid: hex('#7e22ce'),
  purpleDark: hex('#581c87'),
  purpleDeep: hex('#3b0764'),
  // Cream trim & brim edge
  creamHi: hex('#fffbeb'),
  creamLit: hex('#fef3c7'),
  creamMid: hex('#e7d8b5'),
  creamDark: hex('#b5a27d'),
  // Orange-brown hat band & square gold buckle
  bandLit: hex('#ea7828'),
  bandMid: hex('#c25114'),
  bandDark: hex('#7c2d12'),
  goldHi: hex('#fef08a'),
  goldLit: hex('#facc15'),
  goldDark: hex('#a16207'),
  // Brown belt & brown boots
  beltLit: hex('#8a4e2b'),
  beltDark: hex('#4f2914'),
  bootLit: hex('#965732'),
  bootMid: hex('#6e3d20'),
  bootDark: hex('#422211'),
  bootCuff: hex('#b57147'),
  // Twisted wooden staff
  staffLit: hex('#9a5d38'),
  staffMid: hex('#6e3d20'),
  staffDark: hex('#422211'),
  // Lavender orb (default)
  orbCore: hex('#ffffff'),
  orbHi: hex('#f3e8ff'),
  orbLit: hex('#d8b4fe'),
  orbMid: hex('#a855f7'),
  orbDark: hex('#6b21a8'),
  // Frost blue orb (Glacial Nova)
  frostHi: hex('#e0f2fe'),
  frostLit: hex('#7dd3fc'),
  frostMid: hex('#38bdf8'),
  frostDark: hex('#0284c7'),
  // Fiery orb (Fiery Cascade)
  fireHi: hex('#fef08a'),
  fireLit: hex('#fb923c'),
  fireMid: hex('#f97316'),
  fireDark: hex('#c2410c'),
  // VFX
  orbGlowIdle: [216, 180, 254, 115] as ColorRGBA,
  orbGlowCore: [243, 232, 255, 175] as ColorRGBA,
  flickCore: [255, 255, 224, 240] as ColorRGBA,
  flickOrange: [249, 115, 22, 225] as ColorRGBA,
  flickAmber: [251, 146, 60, 195] as ColorRGBA,
  dustLit: [226, 232, 240, 210] as ColorRGBA,
  dustMid: [148, 163, 184, 170] as ColorRGBA,
  surpriseGold: [250, 204, 21, 240] as ColorRGBA,
};

type OrbMode = 'lavender' | 'frost' | 'fire';

interface MagePoseOpts {
  legL?: number;
  legR?: number;
  hairBob?: number;
  hatSway?: number;
  cloakSway?: number;
  staffMode?: 'upright' | 'flickWindup' | 'flickCast' | 'flickRecover' | 'novaRaise' | 'novaHold' | 'novaSlam' | 'cascade';
  orbMode?: OrbMode;
  orbPulse?: number; // 0..1
  dangling?: boolean;
  oneHandGrab?: boolean;
  dangleSway?: number;
  armsUp?: boolean;
  squash?: boolean;
  stretch?: boolean;
  faceMood?: 'normal' | 'surprised' | 'scared';
  deferHat?: boolean;
}

function drawWavyRedHairLock(
  g: PixelGrid,
  rootX: number,
  rootY: number,
  tipX: number,
  tipY: number,
  halfWidthPx: number,
  waveAmp: number,
  wavePhase: number,
  lit = true,
  taper = 0.76,
  waveSign = 1
) {
  const p = MAGE_PAL;
  const dx = tipX - rootX;
  const dy = tipY - rootY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.max(8, Math.ceil(len * 1.8));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const hw = Math.max(0.75, halfWidthPx * (1 - t * taper));
    const wave = Math.sin(t * Math.PI * 1.8 + wavePhase) * waveAmp * waveSign * Math.sin(t * Math.PI);
    const cx = rootX + dx * t + nx * wave;
    const cy = rootY + dy * t + ny * wave;
    // Smooth cel-shaded lock body with dark under-edge and clean directional highlight
    g.ellipse(cx + 0.35, cy + 0.35, hw, hw * 0.9, p.hairDark);
    g.ellipse(cx, cy, hw * 0.88, hw * 0.82, lit ? p.hairMid : p.hairDark);
    if (lit && t > 0.14 && t < 0.88) {
      g.ellipse(cx - 0.35, cy - 0.25, hw * 0.56, hw * 0.52, p.hairLit);
      if (t > 0.22 && t < 0.62) {
        g.ellipse(cx - 0.45, cy - 0.35, hw * 0.28, hw * 0.28, p.hairHi);
      }
    }
  }
}

function drawMageArm(
  fg: ScaledPixelGrid,
  shX: number,
  shY: number,
  hx: number,
  hy: number,
  elbowOffset: number,
  shaded = false,
  thickMode: 'normal' | 'dangle' | 'grab' = 'normal'
) {
  const p = MAGE_PAL;
  const g = fg.grid;
  const elX = shX + (hx - shX) * 0.48 + elbowOffset * 0.5;
  const elY = shY + (hy - shY) * 0.48 + 0.45;

  const sx0 = fg.sx(shX);
  const sy0 = fg.sy(shY);
  const ex0 = fg.sx(elX);
  const ey0 = fg.sy(elY);
  const hx0 = fg.sx(hx);
  const hy0 = fg.sy(hy);

  const sleeveDark = shaded ? p.purpleDeep : p.purpleDark;
  const sleeveMid = shaded ? p.purpleDark : p.purpleMid;
  const sleeveLit = shaded ? p.purpleMid : p.purpleLit;

  const scaleR = thickMode === 'grab' ? 1.85 : thickMode === 'dangle' ? 1.32 : 1.0;

  const drawSeg = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, hasCuff: boolean) => {
    const steps = Math.max(5, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.1));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const r = (r0 + (r1 - r0) * t) * scaleR;
      const shOff = thickMode === 'grab' ? 0.4 : 0.25;
      g.ellipse(cx + shOff, cy + shOff, r + 0.16, r + 0.16, sleeveDark);
      g.ellipse(cx, cy, r, r, sleeveMid);
      if (hasCuff && t >= 0.68 && t <= 0.92) {
        g.ellipse(cx, cy, r * 1.04, r * 1.04, shaded ? p.creamMid : p.creamLit);
        g.ellipse(cx - 0.15, cy - 0.15, r * 0.8, r * 0.8, shaded ? p.creamDark : p.creamHi);
      } else if (!shaded) {
        g.set(cx - 0.3 * scaleR, cy - 0.3 * scaleR, sleeveLit);
      }
    }
  };

  // Flowing wizard bell sleeves scaled cleanly to Elf-sized proportions
  drawSeg(sx0, sy0, ex0, ey0, 1.35, 1.5, false);
  drawSeg(ex0, ey0, hx0, hy0, 1.5, 2.0, true);

  const hDark = shaded ? p.skinDark : p.skinMid;
  const hLit = shaded ? p.skinMid : p.skinLit;
  const handScale = thickMode === 'grab' ? 1.75 : thickMode === 'dangle' ? 1.28 : 1.0;
  g.ellipse(hx0 + 0.15 * handScale, hy0 + 0.15 * handScale, 1.35 * handScale, 1.3 * handScale, hDark);
  g.ellipse(hx0, hy0, 1.2 * handScale, 1.15 * handScale, hLit);
  if (!shaded) g.set(hx0 - 0.3 * handScale, hy0 - 0.3 * handScale, p.skinHi);
}

function drawTwistedMageStaff(
  fg: ScaledPixelGrid,
  handX: number,
  handY: number,
  dirX: number,
  dirY: number,
  aboveLen: number,
  belowLen: number,
  orbMode: OrbMode,
  shaded = false
): { orbX: number; orbY: number } {
  const p = MAGE_PAL;
  const g = fg.grid;
  const mag = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / mag;
  const uy = dirY / mag;
  const px = -uy;
  const py = ux;

  // Sturdy twisted wooden staff running from bottom tip past hand up to cradle prongs
  const botX = handX - ux * belowLen;
  const botY = handY - uy * belowLen;
  const topX = handX + ux * aboveLen;
  const topY = handY + uy * aboveLen;

  const totalLen = aboveLen + belowLen;
  const steps = Math.max(15, Math.ceil(totalLen * 3.8));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const twist = Math.sin(t * Math.PI * 2.0) * 0.28;
    const sx = botX + (topX - botX) * t + px * twist;
    const sy = botY + (topY - botY) * t + py * twist;
    const sxp = fg.sx(sx);
    const syp = fg.sy(sy);
    const r = t > 0.88 ? 1.35 : 1.15;
    g.ellipse(sxp + 0.25, syp + 0.25, r, r, p.staffDark);
    g.ellipse(sxp, syp, r * 0.85, r * 0.85, shaded ? p.staffDark : p.staffMid);
    if (!shaded) {
      g.set(sxp - 0.35, syp - 0.25, p.staffLit);
    }
  }

  // Forked wooden cradle prongs clutching the orb at staff head
  const orbX = topX + ux * 1.15;
  const orbY = topY + uy * 1.15;
  fg.line(topX - px * 0.4, topY - py * 0.4, orbX - px * 1.1 + ux * 0.2, orbY - py * 1.1 + uy * 0.2, p.staffDark);
  fg.line(topX + px * 0.4, topY + py * 0.4, orbX + px * 1.1 + ux * 0.2, orbY + py * 1.1 + uy * 0.2, p.staffMid);

  // Orb palette (lavender default, frost blue for Glacial Nova, fiery orange for Fiery Cascade)
  const cDark = orbMode === 'frost' ? p.frostDark : orbMode === 'fire' ? p.fireDark : p.orbDark;
  const cMid = orbMode === 'frost' ? p.frostMid : orbMode === 'fire' ? p.fireMid : p.orbMid;
  const cLit = orbMode === 'frost' ? p.frostLit : orbMode === 'fire' ? p.fireLit : p.orbLit;
  const cHi = orbMode === 'frost' ? p.frostHi : orbMode === 'fire' ? p.fireHi : p.orbHi;

  const ox = fg.sx(orbX);
  const oy = fg.sy(orbY);
  const orbR = orbMode === 'lavender' ? 4.35 : 4.75;
  g.ellipse(ox, oy, orbR, orbR, cDark);
  g.ellipse(ox - 0.3, oy - 0.3, orbR * 0.84, orbR * 0.84, cMid);
  g.ellipse(ox - 0.7, oy - 0.8, orbR * 0.58, orbR * 0.58, cLit);
  g.ellipse(ox - 1.0, oy - 1.1, orbR * 0.34, orbR * 0.34, cHi);
  g.set(ox - 1.25, oy - 1.35, p.orbCore);

  return { orbX, orbY };
}

function getWitchHatMetrics(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  hx: number,
  hy: number,
  flipLookX: boolean,
  fg: ScaledPixelGrid
) {
  const fSign = flipLookX ? -1 : 1;
  const pDir = base === 'E' ? 1 : -1;
  const brimX = fg.sx(
    hx + (base === 'E' ? -0.25 : base === 'W' ? 0.25 : base === 'SE' || base === 'NE' ? -0.08 * fSign : 0)
  );
  const brimY = fg.sy(hy - 1.15);
  const brimRx = base === 'E' || base === 'W' ? 15.8 : base === 'SE' || base === 'NE' ? 16.5 : 17.0;
  const brimRy = base === 'N' ? 6.6 : base === 'NE' ? 6.2 : base === 'E' || base === 'W' ? 5.4 : 5.1;

  // Parametric brim arch (front/lower edge in S/SE/E/W vs tilted elliptical rim in N/NE)
  const brimFrontY = (u: number): number => {
    const wave = Math.cos(u * Math.PI) * 0.7;
    if (base === 'S') {
      return brimY - 2.9 + u * u * 5.2 + wave * 0.4;
    }
    if (base === 'SE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return brimY - 2.6 + backWeight * 6.8 + u * u * 1.4;
    }
    if (base === 'E' || base === 'W') {
      const backWeight = (1 - u * pDir) * 0.5;
      return brimY - 2.5 + backWeight * 7.6 + (1 - u * u) * 0.9;
    }
    if (base === 'NE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return brimY + 1.8 + backWeight * 3.8 + (1 - u * u) * 3.2;
    }
    // N: round curved back brim draping across the back of the head
    return brimY + 1.4 + (1 - u * u) * 5.4;
  };

  const brimBackY = (u: number): number => {
    if (base === 'S') {
      return brimY + 2.4 + (1 - u * u) * 2.8;
    }
    if (base === 'SE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return brimY + 1.1 + backWeight * 4.2 + (1 - u * u) * 1.8;
    }
    if (base === 'E' || base === 'W') {
      const backWeight = (1 - u * pDir) * 0.5;
      return brimY + 0.8 + backWeight * 4.8 + (1 - u * u) * 1.9;
    }
    if (base === 'NE') {
      return brimY + 0.6 - (1 - u * u) * 4.4;
    }
    return brimY + 0.6 - (1 - u * u) * 4.8;
  };

  return { fSign, pDir, brimX, brimY, brimRx, brimRy, brimFrontY, brimBackY };
}

function drawWitchHatBack(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  hx: number,
  hy: number,
  flipLookX: boolean
) {
  if (base === 'N' || base === 'NE') return;
  const p = MAGE_PAL;
  const g = fg.grid;
  const { brimX, brimRx, brimFrontY, brimBackY } = getWitchHatMetrics(base, hx, hy, flipLookX, fg);

  // Fill the rounded rear underside cavity of the circular brim behind hair, ears & cheeks
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * 2 - 1;
    const x = brimX + u * (brimRx - 0.8);
    const yTop = brimFrontY(u);
    const yBot = brimBackY(u);
    const yMin = Math.min(yTop, yBot);
    const yMax = Math.max(yTop, yBot);
    const midY = (yMin + yMax) * 0.5;
    const hh = Math.max(1.2, (yMax - yMin) * 0.5 + 0.8);
    g.ellipse(x, midY + 0.5, 1.8, hh + 0.4, p.creamDark);
    g.ellipse(x, midY, 1.65, hh, p.purpleDeep);
  }
}

function drawWitchHat(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  hx: number,
  hy: number,
  hatSway: number,
  flipLookX: boolean
) {
  const p = MAGE_PAL;
  const g = fg.grid;
  const { fSign, pDir, brimX, brimY, brimRx, brimRy, brimFrontY } = getWitchHatMetrics(
    base,
    hx,
    hy,
    flipLookX,
    fg
  );
  const isBackView = base === 'N' || base === 'NE';

  const drawRoundEllipticalBrimDisc = () => {
    // Back views (N, NE): draw the full round 3D oval brim disc shaded radially from upper-left
    const discCy = brimY + 0.8;
    const steps = 42;
    // Outer cream under-edge & main cream brim trim
    for (let i = 0; i <= steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      const u = Math.cos(th);
      const v = Math.sin(th);
      const wave = Math.cos(u * Math.PI * 1.5) * 0.55;
      const rx = brimRx;
      const ry = brimRy;
      const cx = brimX + u * rx;
      const cy = discCy + v * ry + (v > 0 ? wave * 0.45 : -wave * 0.2);
      g.ellipse(cx, cy + 0.55, 1.9, 1.25, p.creamDark);
    }
    // Filled purple felt brim disc with radial 3D dome shading
    for (let ring = 1.0; ring >= 0.35; ring -= 0.08) {
      for (let i = 0; i <= steps; i++) {
        const th = (i / steps) * Math.PI * 2;
        const u = Math.cos(th);
        const v = Math.sin(th);
        const wave = Math.cos(u * Math.PI * 1.5) * 0.55;
        const cx = brimX + u * (brimRx - 1.1) * ring;
        const cy = discCy + v * (brimRy - 0.75) * ring + (v > 0 ? wave * 0.4 * ring : 0);
        const isCreamRim = ring > 0.92;
        const lit = -u * 0.55 - v * 0.45;
        const col = isCreamRim
          ? lit > 0.15
            ? p.creamHi
            : p.creamLit
          : ring < 0.52
          ? p.purpleDeep
          : lit > 0.38
          ? p.purpleLit
          : lit > -0.15
          ? p.purpleMid
          : p.purpleDark;
        g.ellipse(cx, cy, 1.85, 1.25, col);
      }
    }
  };

  const drawFrontCurvedBrim = () => {
    const brimSteps = 38;
    // 1. Shaded inner underside cavity arching cleanly over brow/hair
    for (let i = 0; i <= brimSteps; i++) {
      const u = (i / brimSteps) * 2 - 1;
      const cx = brimX + u * (brimRx - 1.4);
      const archY = brimFrontY(u);
      const innerSpan = (1 - u * u * 0.65) * 2.1;
      g.ellipse(cx, archY + innerSpan * 0.55, 1.9, Math.max(0.85, innerSpan * 0.6), p.purpleDeep);
    }

    // 2. Rounded rolled upper brim surface wrapping smoothly from side wings up over the front
    for (let i = 0; i <= brimSteps; i++) {
      const u = (i / brimSteps) * 2 - 1;
      const cx = brimX + u * (brimRx - 1.2);
      const cy = brimFrontY(u) - 0.75;
      const sideWidth = base === 'S' ? 1.1 + u * u * 0.9 : 1.25 + (1 - Math.abs(u)) * 0.5;
      const lit = -u * 0.65;
      g.ellipse(cx, cy + 0.35, 2.0, sideWidth, p.purpleDark);
      g.ellipse(cx - 0.25, cy - 0.15, 1.85, sideWidth * 0.8, lit > 0.22 ? p.purpleLit : p.purpleMid);
      if (lit > 0.35) {
        g.ellipse(cx - 0.4, cy - 0.45, 1.2, sideWidth * 0.45, p.purpleHi);
      }
    }

    // 3. Crisp cream outer brim rim (bottom shadow + bright upper cream lip)
    for (let i = 0; i <= brimSteps; i++) {
      const u = (i / brimSteps) * 2 - 1;
      const cx = brimX + u * (brimRx - 0.6);
      const cy = brimFrontY(u) + 0.3;
      g.ellipse(cx, cy + 0.38, 1.95, 0.82, p.creamDark);
      g.ellipse(cx, cy - 0.08, 1.85, 0.72, u < 0.2 ? p.creamHi : p.creamLit);
    }
  };

  if (isBackView) {
    drawRoundEllipticalBrimDisc();
  }

  // 2. PLUMP ROUNDED DOME CROWN + GRACEFULLY CURVED WITCH POINT
  const tipLeanBase =
    base === 'S'
      ? -6.0
      : base === 'N'
      ? 4.8
      : base === 'E'
      ? -12.8
      : base === 'W'
      ? 12.8
      : base === 'SE'
      ? -11.2 * fSign
      : -11.4 * fSign;

  const coneBaseX =
    base === 'E'
      ? brimX - 1.1
      : base === 'W'
      ? brimX + 1.1
      : base === 'SE'
      ? brimX - 0.7 * fSign
      : base === 'NE'
      ? brimX - 0.55 * fSign
      : brimX;

  const coneBaseY =
    base === 'S'
      ? brimY - 3.3
      : base === 'SE'
      ? brimY - 2.1
      : base === 'E' || base === 'W'
      ? brimY - 1.8
      : base === 'NE'
      ? brimY - 0.2
      : brimY + 0.4;

  const hatHeight =
    base === 'S' ? 16.0 : base === 'SE' ? 15.6 : base === 'E' || base === 'W' ? 15.2 : base === 'NE' ? 15.4 : 15.6;

  // Keep lower dome upright and plump (`midX` near `coneBaseX`), bending smoothly in the upper half!
  const midX = coneBaseX + tipLeanBase * 0.22 + hatSway * 1.1;
  const midY = coneBaseY - hatHeight * 0.66;
  const tipX = coneBaseX + tipLeanBase + hatSway * 2.8;
  const tipY = coneBaseY - hatHeight + 1.2 + Math.abs(hatSway) * 0.85;

  const baseRx = base === 'E' || base === 'W' ? 10.4 : base === 'SE' || base === 'NE' ? 10.8 : 11.2;

  const coneSlopeOffset = (u: number): number => {
    if (base === 'S') {
      // Gentle convex bowl sitting comfortably inside the brim arch
      return (1 - u * u) * 1.6 - 0.35;
    }
    if (base === 'N') {
      // Rounded lower crown curving cleanly across the back brim disc
      return (1 - u * u) * 3.2 - 0.8;
    }
    if (base === 'SE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return (backWeight - 0.5) * 4.4 + (1 - u * u) * 1.4;
    }
    if (base === 'NE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return (backWeight - 0.5) * 3.0 + (1 - u * u) * 2.6 - 0.5;
    }
    const backWeight = (1 - u * pDir) * 0.5;
    return (backWeight - 0.5) * 5.2 + (1 - u * u) * 1.5;
  };

  const conePoint = (t: number) => {
    const mt = 1 - t;
    const cx = mt * mt * coneBaseX + 2 * mt * t * midX + t * t * tipX;
    const cy = mt * mt * coneBaseY + 2 * mt * t * midY + t * t * tipY;
    // Plump rounded bell-dome profile at base tapering smoothly into curved witch tip
    const dome = Math.cos(Math.min(1, t * 1.12) * (Math.PI * 0.44));
    const taper = 1 - Math.pow(t, 1.5) * 0.93;
    const rx = Math.max(0.85, baseRx * (0.48 * dome + 0.52 * taper));
    const ry = Math.max(0.85, (isBackView ? 1.75 : 1.65) * (1 - t * 0.5));
    return { cx, cy, rx, ry };
  };

  const leanSign = tipLeanBase === 0 ? -1 : Math.sign(tipLeanBase);
  const coneSteps = 44;
  for (let i = 0; i <= coneSteps; i++) {
    const t = i / coneSteps;
    const { cx, cy, rx, ry } = conePoint(t);
    const slopeScale = Math.max(0, 1 - t * 0.95);
    const subSteps = Math.max(6, Math.round(rx * 1.8));

    for (let j = 0; j <= subSteps; j++) {
      const u = (j / subSteps) * 2 - 1;
      const px = cx + u * rx * 0.94;
      const py = cy + coneSlopeOffset(u) * slopeScale;
      const segRx = Math.max(0.95, (rx * 1.05) / subSteps + 0.65);

      // 3D cylindrical/spherical surface normal shading with upper-left light
      const nx = u;
      const nz = Math.sqrt(Math.max(0.02, 1 - u * u));
      const ny = -0.58 * (1 - t * 0.55);
      const nLen = Math.hypot(nx, ny, nz) || 1;
      let ndotl = ((nx * -0.52 + ny * -0.58 + nz * 0.62) / nLen);

      // Soft felt bend crease shadow where the cone bends over the plump dome
      if (t >= 0.36 && t <= 0.60 && u * leanSign > 0.05) {
        const creaseBand = 1 - Math.abs(t - 0.48) / 0.12;
        ndotl -= creaseBand * 0.36 * Math.min(1, u * leanSign * 1.4);
      }
      // Ambient occlusion shadow just above the band
      if (t >= 0.19 && t <= 0.25) {
        ndotl -= 0.22;
      }

      const col =
        ndotl > 0.60 && t < 0.72
          ? p.purpleHi
          : ndotl > 0.28
          ? p.purpleLit
          : ndotl > -0.06
          ? p.purpleMid
          : ndotl > -0.38
          ? p.purpleDark
          : p.purpleDeep;

      g.ellipse(px, py, segRx, ry, col);
    }
  }

  // Soft rounded felt tip
  g.ellipse(tipX, tipY, 1.3, 1.15, p.purpleDark);
  g.ellipse(tipX - 0.25, tipY - 0.25, 0.85, 0.75, p.purpleLit);

  // 3. 3D Curved Orange-Brown Hat Band hugging the plump dome base
  for (let i = 0; i <= 5; i++) {
    const t = 0.065 + (i / 5) * 0.10;
    const { cx, cy, rx, ry } = conePoint(t);
    const slopeScale = 1 - t * 0.95;
    for (let j = 0; j <= 24; j++) {
      const u = (j / 24) * 2 - 1;
      const px = cx + u * (rx * 0.96);
      const py = cy + coneSlopeOffset(u) * slopeScale;
      const col = u > 0.42 ? p.bandDark : u > -0.35 ? p.bandMid : p.bandLit;
      g.ellipse(px, py, 1.45, ry * 0.56, col);
    }
  }

  // Draw the front curved brim AFTER the dome base on front/side views so the crown sits snugly inside the brim bowl
  if (!isBackView) {
    drawFrontCurvedBrim();
  }

  // 4. Crisp Square Gold Buckle contoured along the round band
  if (base !== 'N') {
    const bandT = 0.12;
    const { cx: bandCx, cy: bandCy, rx: bandRx } = conePoint(bandT);
    const uBk =
      base === 'S'
        ? 0
        : base === 'E'
        ? 0.56
        : base === 'W'
        ? -0.56
        : base === 'SE'
        ? 0.34 * fSign
        : 0.44 * fSign;
    const slopeScale = 1 - bandT * 0.95;
    const bkX = bandCx + uBk * (bandRx * 0.96);
    const bkY = bandCy + coneSlopeOffset(uBk) * slopeScale;
    const dSlope =
      ((coneSlopeOffset(Math.min(1, uBk + 0.15)) - coneSlopeOffset(Math.max(-1, uBk - 0.15))) * slopeScale) /
      Math.max(0.15, (Math.min(1, uBk + 0.15) - Math.max(-1, uBk - 0.15)) * (bandRx * 0.96));
    const bw = base === 'E' || base === 'W' ? 3.2 : 4.2;
    const bh = base === 'S' ? 2.8 : 3.1;
    const hw = bw * 0.5;
    const hh = bh * 0.5;

    for (let dx = -Math.ceil(hw); dx <= Math.ceil(hw); dx += 0.5) {
      if (Math.abs(dx) > hw) continue;
      const yShift = dx * dSlope;
      for (let dy = -Math.ceil(hh); dy <= Math.ceil(hh); dy += 0.5) {
        if (Math.abs(dy) > hh) continue;
        const innerX = Math.abs(dx) <= hw - 0.55 && Math.abs(dy) <= hh - 0.5;
        const hole = bw >= 3.8 && Math.abs(dx) <= 0.75 && Math.abs(dy) <= 0.75;
        const col = hole ? p.bandDark : innerX ? p.goldLit : p.goldDark;
        g.set(bkX + dx, bkY + dy + yShift, col);
      }
    }
    g.set(bkX - hw + 0.6, bkY - hh + 0.45 - (hw - 0.6) * dSlope, p.goldHi);
  }
}

function drawBackHairBehindTorso(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  cy: number,
  headAnchorY: number,
  hairSway: number,
  hairBob: number,
  flipLookX: boolean
) {
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const hpx = fg.sx(bx);
  const hpy = fg.sy(headAnchorY);
  const bob = hairBob * 1.0;

  // Long wavy red hair flowing strictly BEHIND torso, belt, collar & boots on front/side views
  if (base === 'E' || base === 'W') {
    const pDir = base === 'E' ? 1 : -1;
    const waveSign = base === 'E' ? -1 : 1;
    drawWavyRedHairLock(g, hpx - 2.8 * pDir, hpy - 1.6, hpx - 12.6 * pDir - hairSway * 1.0, hpy + 19.6 + bob, 3.4, 1.15, 0.35, false, 0.48, waveSign);
    drawWavyRedHairLock(g, hpx - 2.0 * pDir, hpy - 1.4, hpx - 10.6 * pDir - hairSway * 0.9, hpy + 20.8 + bob, 3.1, 1.05, 1.05, true, 0.50, waveSign);
    drawWavyRedHairLock(g, hpx - 3.6 * pDir, hpy - 1.2, hpx - 14.2 * pDir - hairSway * 1.2, hpy + 17.6 + bob, 2.8, 0.95, 0.7, true, 0.52, waveSign);
  } else if (base === 'SE') {
    const backDir = -fSign;
    drawWavyRedHairLock(g, hpx + backDir * 3.0, hpy - 2.2, hpx + backDir * 11.4 - hairSway * 0.9, hpy + 18.4 + bob, 3.2, 1.35, 0.6, false, 0.54);
    drawWavyRedHairLock(g, hpx + backDir * 4.8, hpy - 2.4, hpx + backDir * 14.4 - hairSway * 1.1, hpy + 19.4 + bob, 3.0, 1.2, 1.6, true, 0.54);
    drawWavyRedHairLock(g, hpx + backDir * 2.0, hpy - 1.6, hpx + backDir * 9.6 - hairSway * 0.8, hpy + 20.6 + bob, 2.8, 1.1, 2.2, true, 0.56);
  } else if (base === 'S') {
    drawWavyRedHairLock(g, fg.sx(bx - 3.6), fg.sy(cy - 3.2), fg.sx(bx - 4.7), fg.sy(cy + 1.7 + bob * 0.35), 2.6, 1.0, 0.4, false);
    drawWavyRedHairLock(g, fg.sx(bx + 3.6), fg.sy(cy - 3.2), fg.sx(bx + 4.7), fg.sy(cy + 1.7 + bob * 0.35), 2.6, 1.0, 2.0, false);
  }
}

function drawMageHead(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  hx: number,
  hy: number,
  hTilt: number,
  hairBob: number,
  hatSway: number,
  opts: MagePoseOpts,
  flipLookX: boolean
) {
  const p = MAGE_PAL;
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const hpx = fg.sx(hx);
  const hpy = fg.sy(hy + hTilt);
  const bob = hairBob * 1.0;
  const surprised = opts.faceMood === 'surprised' || opts.faceMood === 'scared';

  // Back brim layer behind head & hair so head sits cleanly INSIDE the witch hat cavity
  drawWitchHatBack(fg, base, hx, hy + hTilt, flipLookX);

  if (base === 'S') {
    // Long wavy red hair emerging cleanly from under the brim and framing shoulders (Elf-matched scale)
    drawWavyRedHairLock(g, hpx - 9.0, hpy - 2.5, hpx - 11.6, hpy + 13.8 + bob, 2.9, 1.35, 0.2, false);
    drawWavyRedHairLock(g, hpx + 9.0, hpy - 2.5, hpx + 11.6, hpy + 13.8 + bob, 2.9, 1.35, 1.8, false);
    drawWavyRedHairLock(g, hpx - 8.2, hpy - 1.8, hpx - 10.2, hpy + 10.2 + bob, 2.4, 1.1, 0.9, true);
    drawWavyRedHairLock(g, hpx + 8.2, hpy - 1.8, hpx + 10.2, hpy + 10.2 + bob, 2.4, 1.1, 2.5, true);

    // Lower hair crown tucked strictly below the brim opening
    g.squircle(hpx, hpy - 1.2, 12.2, 7.0, p.hairMid, 2.9);
    g.squircle(hpx, hpy - 2.0, 10.6, 5.2, p.hairLit, 2.8);

    // Sculpted fair face matching Elf's exact chibi proportions & tapered chin
    g.taperedJaw(hpx, hpy - 3.0, 9.4, 4.5, 10.7, p.skinMid);
    g.taperedJaw(hpx, hpy - 2.7, 8.8, 4.0, 10.0, p.skinLit);
    g.taperedJaw(hpx, hpy + 0.25, 6.8, 3.2, 6.2, p.skinHi);

    // Expressive violet mage eyes + crisp brows (matched to Elf eye scale)
    const eyeY = hpy + 1.8;
    const eyeH = surprised ? 4.5 : 3.5;
    g.line(hpx - 6.2, eyeY - 2.4, hpx - 2.5, eyeY - 2.4, p.hairDark);
    g.line(hpx + 2.5, eyeY - 2.4, hpx + 6.2, eyeY - 2.4, p.hairDark);
    g.rect(hpx - 6.2, eyeY - 1.2, 3.8, eyeH, p.eyeWhite);
    g.rect(hpx - 4.9, eyeY - 1.2, 2.4, eyeH, p.eyeIris);
    g.set(hpx - 3.8, eyeY, p.eyeDark);
    g.set(hpx - 5.0, eyeY - 1.2, p.eyeWhite);

    g.rect(hpx + 2.5, eyeY - 1.2, 3.8, eyeH, p.eyeWhite);
    g.rect(hpx + 2.5, eyeY - 1.2, 2.4, eyeH, p.eyeIris);
    g.set(hpx + 3.8, eyeY, p.eyeDark);
    g.set(hpx + 2.5, eyeY - 1.2, p.eyeWhite);

    // Subtle cheek blush & smile/surprise mouth
    g.set(hpx - 6.2, eyeY + 3.6, p.skinMid);
    g.set(hpx + 6.2, eyeY + 3.6, p.skinMid);
    if (surprised) {
      g.ellipse(hpx, hpy + 6.1, 1.6, 1.7, p.skinDark);
    } else {
      g.line(hpx - 1.3, hpy + 6.0, hpx + 1.3, hpy + 6.0, p.skinDark);
    }

    // Swept red bangs & cheek locks emerging neatly out from inside the shaded inner rim
    drawWavyRedHairLock(g, hpx - 8.0, hpy - 3.8, hpx - 9.4, hpy + 4.4, 2.1, 0.8, 0.4, true);
    drawWavyRedHairLock(g, hpx + 8.0, hpy - 3.8, hpx + 9.4, hpy + 4.4, 2.1, 0.8, 2.0, true);
    drawWavyRedHairLock(g, hpx - 4.8, hpy - 4.2, hpx - 7.4, hpy - 0.8, 2.0, 0.5, 0.1, true);
    drawWavyRedHairLock(g, hpx + 2.6, hpy - 4.2, hpx + 5.8, hpy - 0.9, 2.0, 0.5, 1.2, true);
  } else if (base === 'SE') {
    g.squircle(hpx - 0.6 * fSign, hpy - 1.2, 11.4, 7.0, p.hairMid, 2.9);
    g.squircle(hpx - 0.4 * fSign, hpy - 2.0, 10.0, 5.2, p.hairLit, 2.8);

    const fCx = hpx + 3.4 * fSign;
    g.taperedJaw(fCx + 0.5 * fSign, hpy - 2.7, 8.0, 3.7, 10.5, p.skinMid);
    g.taperedJaw(fCx + 0.6 * fSign, hpy - 2.5, 7.4, 3.2, 9.8, p.skinLit);
    g.taperedJaw(fCx + 0.9 * fSign, hpy + 0.25, 5.5, 2.5, 5.9, p.skinHi);

    const eyeY = hpy + 1.7;
    const eyeH = surprised ? 4.5 : 3.5;
    const nearEyeX = fCx + 2.9 * fSign;
    const farEyeX = fCx - 3.4 * fSign;

    g.line(nearEyeX - 1.7, eyeY - 2.4, nearEyeX + 1.7, eyeY - 2.4, p.hairDark);
    g.line(farEyeX - 1.7, eyeY - 2.4, farEyeX + 1.7, eyeY - 2.4, p.hairDark);

    for (const ex of [nearEyeX, farEyeX]) {
      g.rect(ex - 1.7, eyeY - 1.2, 3.5, eyeH, p.eyeWhite);
      g.rect(ex + (flipLookX ? -1.7 : -0.3), eyeY - 1.2, 2.1, eyeH, p.eyeIris);
      g.set(ex + (flipLookX ? -0.7 : 0.6), eyeY, p.eyeDark);
      g.set(ex + (flipLookX ? -1.1 : 0.1), eyeY - 1.2, p.eyeWhite);
    }

    g.set(nearEyeX + 0.6 * fSign, eyeY + 3.6, p.skinMid);
    g.set(farEyeX - 0.5 * fSign, eyeY + 3.6, p.skinMid);
    if (surprised) {
      g.ellipse(fCx + 1.2 * fSign, hpy + 6.0, 1.35, 1.6, p.skinDark);
    } else {
      g.line(fCx + 0.15 * fSign, hpy + 5.9, fCx + 2.0 * fSign, hpy + 5.9, p.skinDark);
    }

    // Cheek lock tucked strictly above collar so hair stays behind torso in SE/SW
    drawWavyRedHairLock(g, hpx - 4.6 * fSign, hpy - 3.8, hpx - 6.0 * fSign, hpy + 4.3 + bob * 0.25, 2.0, 0.7, 0.9, true);
    drawWavyRedHairLock(g, fCx - 2.1 * fSign, hpy - 4.5, fCx - 4.4 * fSign, hpy - 1.9, 1.7, 0.4, 0.3, true);
    drawWavyRedHairLock(g, fCx + 1.5 * fSign, hpy - 4.5, fCx + 3.8 * fSign, hpy - 2.1, 1.6, 0.35, 1.1, true);
  } else if (base === 'E' || base === 'W') {
    const pDir = base === 'E' ? 1 : -1;
    const waveSign = base === 'E' ? -1 : 1;

    g.squircle(hpx - 1.5 * pDir, hpy - 1.2, 10.8, 7.0, p.hairMid, 2.9);
    g.squircle(hpx - 1.0 * pDir, hpy - 2.0, 9.4, 5.2, p.hairLit, 2.8);

    const fCx = hpx + 5.7 * pDir;
    g.taperedJaw(fCx - 0.75 * pDir, hpy - 2.7, 6.1, 2.9, 10.3, p.skinMid);
    g.taperedJaw(fCx - 0.75 * pDir, hpy - 2.5, 5.6, 2.5, 9.7, p.skinLit);

    const eyeY = hpy + 1.7;
    const eyeX = fCx + 0.4 * pDir;
    g.line(eyeX - 1.6, eyeY - 2.4, eyeX + 1.6, eyeY - 2.4, p.hairDark);
    g.rect(eyeX - 1.6, eyeY - 1.2, 3.2, surprised ? 4.5 : 3.5, p.eyeWhite);
    g.rect(eyeX + (pDir > 0 ? -0.1 : -1.5), eyeY - 1.2, 1.75, surprised ? 4.5 : 3.5, p.eyeIris);
    g.set(eyeX + (pDir > 0 ? 0.6 : -0.6), eyeY, p.eyeDark);
    g.set(eyeX + (pDir > 0 ? 0 : -1.1), eyeY - 1.2, p.eyeWhite);

    drawWavyRedHairLock(g, hpx - 1.4 * pDir, hpy - 3.8, hpx - 2.5 * pDir, hpy + 4.4, 2.0, 0.7, 0.7, true, 0.76, waveSign);
    drawWavyRedHairLock(g, fCx - 1.4 * pDir, hpy - 4.2, fCx + 1.8 * pDir, hpy - 1.2, 1.9, 0.45, 0.2, true, 0.76, waveSign);
  } else if (base === 'NE') {
    const backDir = -fSign;
    g.squircle(hpx - 0.5 * fSign, hpy - 1.2, 11.4, 7.2, p.hairMid, 2.9);
    g.squircle(hpx - 0.6 * fSign, hpy - 2.0, 10.0, 5.4, p.hairLit, 2.8);
    drawWavyRedHairLock(g, hpx + backDir * 1.2, hpy - 1.3, hpx + backDir * 3.0, hpy + 20.0 + bob, 4.9, 0.85, 0.8, false, 0.40);
    drawWavyRedHairLock(g, hpx + backDir * 4.0, hpy - 1.6, hpx + backDir * 7.2, hpy + 19.5 + bob, 3.7, 1.15, 0.4, false, 0.50);
    drawWavyRedHairLock(g, hpx + backDir * 1.5, hpy - 1.8, hpx + backDir * 3.4, hpy + 21.6 + bob, 3.8, 1.1, 1.0, true, 0.52);
    drawWavyRedHairLock(g, hpx - backDir * 1.4, hpy - 1.6, hpx - backDir * 0.6, hpy + 20.5 + bob, 3.5, 1.05, 1.5, true, 0.52);
    drawWavyRedHairLock(g, hpx - backDir * 3.6, hpy - 1.4, hpx - backDir * 4.0, hpy + 18.4 + bob, 3.1, 0.95, 2.0, true, 0.54);
  } else {
    g.squircle(hpx, hpy - 1.2, 12.0, 7.2, p.hairMid, 2.9);
    g.squircle(hpx, hpy - 2.0, 10.6, 5.4, p.hairLit, 2.8);
    drawWavyRedHairLock(g, hpx, hpy - 1.2, hpx, hpy + 20.0 + bob, 5.0, 0.85, 1.1, false, 0.36);
    drawWavyRedHairLock(g, hpx - 4.8, hpy - 1.6, hpx - 6.0, hpy + 19.2 + bob, 3.9, 1.1, 0.4, false, 0.48);
    drawWavyRedHairLock(g, hpx + 4.8, hpy - 1.6, hpx + 6.0, hpy + 19.2 + bob, 3.9, 1.1, 2.0, false, 0.48);
    drawWavyRedHairLock(g, hpx - 2.8, hpy - 1.8, hpx - 3.4, hpy + 21.0 + bob, 3.8, 1.1, 0.7, true, 0.52);
    drawWavyRedHairLock(g, hpx + 0.5, hpy - 1.8, hpx + 0.6, hpy + 21.6 + bob, 3.9, 1.0, 1.3, true, 0.52);
    drawWavyRedHairLock(g, hpx + 3.2, hpy - 1.8, hpx + 3.8, hpy + 20.6 + bob, 3.7, 1.1, 2.2, true, 0.52);
  }

  if (!opts.deferHat) {
    drawWitchHat(fg, base, hx, hy + hTilt, hatSway, flipLookX);
  }
}

interface StaffHandPose {
  staffHx: number;
  staffHy: number;
  dirX: number;
  dirY: number;
  aboveLen: number;
  belowLen: number;
  freeHx: number;
  freeHy: number;
  staffBehind: boolean;
  freeBehind: boolean;
}

function getMageStaffPose(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  torsoY: number,
  opts: MagePoseOpts,
  flipLookX: boolean
): StaffHandPose {
  const mode = opts.staffMode ?? 'upright';
  const isSW = base === 'SE' && flipLookX;
  const isNW = base === 'NE' && flipLookX;
  const isSouthish = base === 'S' || base === 'SE'; // S, SE, SW all have anatomical LEFT on viewer's RIGHT

  // Forward direction vector in screen space for flicks/casts
  const fwdX =
    base === 'S'
      ? 0.08
      : base === 'N'
      ? -0.08
      : base === 'E'
      ? 1.0
      : base === 'W'
      ? -1.0
      : isSW
      ? -0.90
      : base === 'SE'
      ? 0.90
      : isNW
      ? -0.88
      : 0.88;
  const fwdY =
    base === 'S'
      ? 0.98
      : base === 'N'
      ? -0.98
      : base === 'E' || base === 'W'
      ? 0.08
      : base === 'SE'
      ? 0.44
      : -0.46;

  // Anatomical LEFT hand always holds the staff (aside from floating grab pose):
  // - S:   viewer RIGHT (+4.8), front
  // - SE:  viewer RIGHT (+4.4), far/behind torso & hat brim
  // - SW:  viewer RIGHT (+3.6), near/front of torso & hair
  // - E:   far side (+3.6), behind torso/head
  // - W:   near side (-3.6), in front of torso
  // - N:   viewer LEFT (-4.8), behind torso/back-hair & hat
  // - NE:  viewer LEFT (-4.4), far/behind torso & hat
  // - NW:  viewer LEFT (-4.3), near silhouette edge (in front of torso/hair, behind deferred hat)
  const staffHxBase =
    base === 'S'
      ? bx + 4.8
      : isSW
      ? bx + 3.6
      : base === 'SE'
      ? bx + 4.4
      : base === 'E'
      ? bx + 3.6
      : base === 'W'
      ? bx - 3.6
      : base === 'N'
      ? bx - 4.8
      : isNW
      ? bx - 4.3
      : bx - 4.4;

  const freeHxBase =
    base === 'S'
      ? bx - 4.6
      : isSW
      ? bx - 4.0
      : base === 'SE'
      ? bx - 3.6
      : base === 'E'
      ? bx + 0.4
      : base === 'W'
      ? bx - 2.2
      : base === 'N'
      ? bx + 4.6
      : isNW
      ? bx + 4.0
      : bx + 3.8;

  const staffBehind = base === 'N' || (base === 'NE' && !isNW) || base === 'E' || (base === 'SE' && !isSW);
  const freeBehind = base === 'N' || isNW || base === 'W' || isSW;
  const sideOutSign = isSouthish ? 1 : base === 'E' ? 1 : -1;

  if (mode === 'novaRaise' || mode === 'novaHold') {
    // Glacial Nova frames 0-8: raises left hand & twisted staff high overhead outside brim
    const liftY = mode === 'novaHold' ? torsoY - 5.2 : torsoY - 4.1;
    const raiseHx =
      base === 'S'
        ? bx + 4.4
        : isSW
        ? bx + 4.6
        : base === 'SE'
        ? bx + 4.9
        : base === 'E'
        ? bx + 3.4
        : base === 'W'
        ? bx - 3.0
        : base === 'N'
        ? bx - 4.8
        : bx - 5.0;
    const raiseDirX =
      base === 'S'
        ? 0.24
        : base === 'SE'
        ? 0.28
        : base === 'E'
        ? 0.34
        : base === 'W'
        ? -0.32
        : base === 'N'
        ? -0.25
        : -0.34;
    return {
      staffHx: raiseHx,
      staffHy: liftY,
      dirX: raiseDirX,
      dirY: -0.95,
      aboveLen: 5.4,
      belowLen: 4.5,
      freeHx: freeHxBase,
      freeHy: torsoY - 1.9,
      staffBehind,
      freeBehind,
    };
  }

  if (mode === 'novaSlam') {
    const slamX =
      base === 'S'
        ? bx + 4.5
        : isSW
        ? bx + 3.8
        : base === 'SE'
        ? bx + 4.6
        : base === 'E'
        ? bx + 4.1
        : base === 'W'
        ? bx - 4.1
        : bx - 4.5;
    return {
      staffHx: slamX,
      staffHy: torsoY + 1.8,
      dirX: sideOutSign * 0.20,
      dirY: -0.98,
      aboveLen: 5.3,
      belowLen: 3.7,
      freeHx: freeHxBase,
      freeHy: torsoY + 1.4,
      staffBehind,
      freeBehind,
    };
  }

  if (mode === 'flickWindup') {
    const windDx = isSW ? 0.50 : -fwdX * 0.32 + sideOutSign * 0.18;
    const windHx = isSW ? bx + 4.4 : staffHxBase - fwdX * 0.7;
    return {
      staffHx: windHx,
      staffHy: torsoY + 0.15,
      dirX: windDx,
      dirY: -0.90,
      aboveLen: 5.2,
      belowLen: 3.9,
      freeHx: freeHxBase,
      freeHy: torsoY + 1.3,
      staffBehind,
      freeBehind,
    };
  }

  if (mode === 'flickCast') {
    // Forward staff flick in target direction while keeping face unobstructed
    const castHx = isSW
      ? bx + 1.5
      : base === 'NE' && !isNW
      ? bx - 4.7
      : staffHxBase + fwdX * 1.1;
    const castHy = isSW
      ? torsoY + 0.85
      : base === 'NE' && !isNW
      ? torsoY - 0.15
      : torsoY + 0.4 + fwdY * 0.45;
    const flickDx =
      base === 'S'
        ? 0.35
        : base === 'N'
        ? -0.30
        : base === 'E'
        ? 0.78
        : base === 'W'
        ? -0.78
        : isSW
        ? -0.88
        : base === 'SE'
        ? 0.78
        : isNW
        ? -0.76
        : -0.28;
    const flickDy =
      base === 'S'
        ? -0.45
        : isSW
        ? -0.47
        : base === 'N' || (base === 'NE' && !isNW)
        ? -0.95
        : -0.62;
    return {
      staffHx: castHx,
      staffHy: castHy,
      dirX: flickDx,
      dirY: flickDy,
      aboveLen: 5.3,
      belowLen: 3.8,
      freeHx: freeHxBase - fwdX * 0.3,
      freeHy: torsoY + 1.4,
      staffBehind,
      freeBehind,
    };
  }

  if (mode === 'flickRecover') {
    const recHx = isSW ? bx + 3.1 : base === 'NE' && !isNW ? bx - 4.6 : staffHxBase + fwdX * 0.4;
    const recDx = isSW ? 0.16 : base === 'NE' && !isNW ? -0.42 : fwdX * 0.35 + sideOutSign * 0.15;
    return {
      staffHx: recHx,
      staffHy: torsoY + 0.85,
      dirX: recDx,
      dirY: -0.93,
      aboveLen: 5.2,
      belowLen: 3.9,
      freeHx: freeHxBase,
      freeHy: torsoY + 1.3,
      staffBehind,
      freeBehind,
    };
  }

  if (mode === 'cascade') {
    const casHx = isSW ? bx + 2.6 : base === 'NE' && !isNW ? bx - 4.6 : staffHxBase + fwdX * 0.6;
    const leanX =
      base === 'S'
        ? 0.54
        : base === 'N'
        ? -0.54
        : base === 'E'
        ? 0.60
        : base === 'W'
        ? -0.60
        : isSW
        ? -0.78
        : base === 'SE'
        ? 0.58
        : isNW
        ? -0.58
        : -0.52;
    const leanY = isSW ? -0.62 : -0.83;
    return {
      staffHx: casHx,
      staffHy: torsoY + 0.75,
      dirX: leanX,
      dirY: leanY,
      aboveLen: 5.3,
      belowLen: 3.9,
      freeHx: freeHxBase,
      freeHy: torsoY + 1.1,
      staffBehind,
      freeBehind,
    };
  }

  // Default angled idle/move stance: left hand holds twisted staff cleanly outside head/hat & hair
  return {
    staffHx: staffHxBase,
    staffHy: torsoY + 0.8,
    dirX: sideOutSign * (base === 'E' || base === 'W' ? 0.46 : 0.48),
    dirY: -0.88,
    aboveLen: 5.3,
    belowLen: 4.0,
    freeHx: freeHxBase,
    freeHy: torsoY + 1.4,
    staffBehind,
    freeBehind,
  };
}

function drawStandingMage(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  opts: MagePoseOpts,
  flipLookX = false
): { orbX: number; orbY: number } {
  const p = MAGE_PAL;
  const g = fg.grid;
  const legL = opts.legL ?? 0;
  const legR = opts.legR ?? 0;
  const hairBob = opts.hairBob ?? 0;
  const hatSway = opts.hatSway ?? 0;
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
  const orbMode: OrbMode = opts.orbMode ?? 'lavender';

  const staffPose = getMageStaffPose(base, bx, torsoY, opts, flipLookX);
  const isSW = base === 'SE' && flipLookX;
  const isNW = base === 'NE' && flipLookX;
  const isNorthView = base === 'N' || base === 'NE';

  const headY = torsoY - 5.75 + stretchOffset + headDrop;
  const hTilt = opts.faceMood === 'surprised' || opts.faceMood === 'scared' ? -1 : drooping ? 1 : 0;

  // Explicit anatomical shoulders & elbow bends (so E/W near vs far shoulders stay locked accurately)
  const staffShX =
    base === 'E'
      ? bx + 0.8
      : base === 'W'
      ? bx + 0.3
      : base === 'N' || base === 'NE'
      ? bx - 3.5
      : bx + 3.5;
  const freeShX =
    base === 'E'
      ? bx - 0.3
      : base === 'W'
      ? bx - 0.8
      : base === 'N' || base === 'NE'
      ? bx + 3.5
      : bx - 3.5;
  const staffElbow =
    base === 'E' ? 0.35 : base === 'W' ? -0.35 : base === 'N' || base === 'NE' ? -0.45 : 0.45;
  const freeElbow = -staffElbow;
  const shY = torsoY - 1.0;

  // Left-handed drop pose (armsUp) hand targets & depth flags
  const armsUpLeftHx =
    base === 'E' ? bx + 2.4 : base === 'W' ? bx - 2.4 : base === 'N' || base === 'NE' ? bx - 4.9 : bx + 4.9;
  const armsUpRightHx =
    base === 'E' ? bx - 1.6 : base === 'W' ? bx + 1.6 : base === 'N' || base === 'NE' ? bx + 4.9 : bx - 4.9;
  const armsUpLeftHy = base === 'E' || base === 'W' ? torsoY - 6.0 : torsoY - 6.3;
  const armsUpRightHy = base === 'E' || base === 'W' ? torsoY - 5.8 : torsoY - 6.3;
  const armsUpStaffDirX =
    base === 'S' || base === 'SE' || base === 'E' ? 0.45 : -0.45;
  const armsUpLeftBehind = staffPose.staffBehind;
  const armsUpRightBehind = staffPose.freeBehind;

  const outSign = base === 'E' ? 1 : base === 'W' ? -1 : leftOnViewerLeft ? 1 : -1;
  const grabOffShX =
    base === 'E' ? bx + 0.5 : base === 'W' ? bx - 0.5 : leftOnViewerLeft ? bx + 3.5 : bx - 3.5;
  const grabOffHandX = grabOffShX + legSwing * 1.25 + outSign * 0.65;
  const grabOffHandY = cy + 3.8;
  const grabStaffHx = grabOffHandX + outSign * 0.2 + sw * 0.45;
  const grabStaffHy = grabOffHandY + 0.35;

  let trackedOrb: { orbX: number; orbY: number } = {
    orbX: staffPose.staffHx + staffPose.dirX * (staffPose.aboveLen + 1.0),
    orbY: staffPose.staffHy + staffPose.dirY * (staffPose.aboveLen + 1.0),
  };

  // 1. LONG WAVY RED HAIR FLOWING BEHIND TORSO
  drawBackHairBehindTorso(fg, base, bx, torsoY, headY + hTilt, cloakShift, hairBob, flipLookX);

  // 2. BACK-LAYER ARMS & TWISTED STAFF (far-side limbs rendered cleanly behind legs, torso, back-hair & hat)
  if (!grab) {
    if (opts.armsUp) {
      if (armsUpLeftBehind) {
        drawMageArm(fg, staffShX, shY, armsUpLeftHx, armsUpLeftHy, staffElbow, true);
        trackedOrb = drawTwistedMageStaff(fg, armsUpLeftHx, armsUpLeftHy, armsUpStaffDirX, -0.88, 4.6, 3.7, orbMode, true);
      }
      if (armsUpRightBehind) {
        drawMageArm(fg, freeShX, shY, armsUpRightHx, armsUpRightHy, freeElbow, true);
      }
    } else {
      if (staffPose.staffBehind) {
        drawMageArm(fg, staffShX, shY, staffPose.staffHx, staffPose.staffHy, staffElbow, true);
        trackedOrb = drawTwistedMageStaff(
          fg,
          staffPose.staffHx,
          staffPose.staffHy,
          staffPose.dirX,
          staffPose.dirY,
          staffPose.aboveLen,
          staffPose.belowLen,
          orbMode,
          true
        );
      }
      if (staffPose.freeBehind) {
        drawMageArm(fg, freeShX, shY, staffPose.freeHx, staffPose.freeHy, freeElbow, true);
      }
    }
  }

  // 3. SLIM TIGHTS & CUFFED BROWN BOOTS (Exact Elf 2-unit leg & boot proportions)
  if (opts.dangling) {
    const legEnd = grab ? 5 : 6;
    if (base === 'S' || base === 'N') {
      fg.rect(bx - 3 + legSwing, cy + 3, 2, legEnd - 2.3, p.purpleDark);
      fg.rect(bx - 3 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx - 3 + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
      fg.rect(bx + 2 + legSwing, cy + 3, 2, legEnd - 2.3, p.purpleDeep);
      fg.rect(bx + 2 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx + 2 + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
    } else if (base === 'W') {
      fg.rect(bx + legSwing, cy + 3, 2, legEnd - 2.3, p.purpleDeep);
      fg.rect(bx + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
      fg.rect(bx - 3 + legSwing, cy + 3, 2, legEnd - 2.3, p.purpleDark);
      fg.rect(bx - 3 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx - 3 + legSwing, cy + legEnd, 2, 1.3, p.bootMid);
    } else {
      fg.rect(bx - 2 + legSwing, cy + 3, 2, legEnd - 2.3, p.purpleDeep);
      fg.rect(bx - 2 + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
      fg.rect(bx + 1 + legSwing, cy + 3, 2, legEnd - 2.3, p.purpleDark);
      fg.rect(bx + 1 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx + 1 + legSwing, cy + legEnd, 2, 1.3, p.bootMid);
    }
  } else if (opts.squash) {
    fg.rect(bx - 3.5, legTopY, 2, 1.8, p.purpleDark);
    fg.rect(bx - 3.5, legTopY + 1.3, 2, 0.6, p.bootCuff);
    fg.rect(bx - 3.5, legTopY + 1.8, 2, 1.2, p.bootMid);
    fg.rect(bx + 1.8, legTopY, 2, 1.8, p.purpleDeep);
    fg.rect(bx + 1.8, legTopY + 1.3, 2, 0.6, p.bootCuff);
    fg.rect(bx + 1.8, legTopY + 1.8, 2, 1.2, p.bootDark);
  } else if (base === 'S' || base === 'N') {
    const lFootY = Math.min(26.4, legTopY + 2.8 + Math.min(0, legL));
    const rFootY = Math.min(26.4, legTopY + 2.8 + Math.min(0, legR));
    fg.rect(bx - 3, legTopY, 2, Math.max(1.5, lFootY - legTopY - 0.9), p.purpleDark);
    fg.rect(bx - 3, lFootY - 1.1, 2, 0.7, p.bootCuff);
    fg.rect(bx - 3, lFootY - 0.5, 2, 1.3, p.bootMid);

    fg.rect(bx + 2, legTopY, 2, Math.max(1.5, rFootY - legTopY - 0.9), p.purpleDeep);
    fg.rect(bx + 2, rFootY - 1.1, 2, 0.7, p.bootCuff);
    fg.rect(bx + 2, rFootY - 0.5, 2, 1.3, p.bootDark);
  } else if (base === 'W') {
    const lx = bx - 3 + legL;
    const rx = bx + legR;
    fg.rect(rx, legTopY, 2, 2.0, p.purpleDeep);
    fg.rect(rx, legTopY + 1.7, 2, 1.3, p.bootDark);
    fg.rect(lx, legTopY, 2, 2.0, p.purpleDark);
    fg.rect(lx, legTopY + 1.2, 2, 0.6, p.bootCuff);
    fg.rect(lx, legTopY + 1.7, 2, 1.3, p.bootMid);
    fg.set(lx - 0.6, legTopY + 2.5, p.bootLit);
  } else {
    const lx = bx - 2 + legL;
    const rx = bx + 1 + legR;
    fg.rect(lx, legTopY, 2, 2.0, p.purpleDeep);
    fg.rect(lx, legTopY + 1.7, 2, 1.3, p.bootDark);
    fg.rect(rx, legTopY, 2, 2.0, p.purpleDark);
    fg.rect(rx, legTopY + 1.2, 2, 0.6, p.bootCuff);
    fg.rect(rx, legTopY + 1.7, 2, 1.3, p.bootMid);
    fg.set(rx + 1.6, legTopY + 2.5, p.bootLit);
  }

  // 4. FLOWING WIZARD ROBE WITH CRISP CREAM TRIM, LEATHER WAISTBELT & COLLAR (Elf-calibrated size)
  const robeH = opts.squash ? 2.6 : opts.stretch ? 3.3 : 3.0;
  if (base === 'S' || base === 'N') {
    const robeW = opts.squash ? 5.0 : 4.4;
    fg.ellipse(bx, torsoY + 0.4, robeW, robeH + 0.15, p.purpleDark);
    fg.ellipse(bx, torsoY + 0.05, robeW - 0.35, robeH - 0.15, p.purpleMid);
    fg.ellipse(bx - 0.5, torsoY - 0.55, robeW - 1.5, robeH - 1.1, p.purpleLit);
    // Crisp cream trim right at bottom edge of robe hem
    g.line(fg.sx(bx - robeW + 0.7), fg.sy(torsoY + 2.65), fg.sx(bx + robeW - 0.7), fg.sy(torsoY + 2.65), p.creamLit);
    g.line(fg.sx(bx - robeW + 0.9), fg.sy(torsoY + 2.9), fg.sx(bx + robeW - 0.9), fg.sy(torsoY + 2.9), p.creamMid);
    if (base === 'S') {
      // Crisp cream V-neck trim & subtle front robe seam
      g.line(fg.sx(bx - 1.5), fg.sy(torsoY - 1.6), fg.sx(bx), fg.sy(torsoY - 0.1), p.creamLit);
      g.line(fg.sx(bx + 1.5), fg.sy(torsoY - 1.6), fg.sx(bx), fg.sy(torsoY - 0.1), p.creamLit);
      g.line(fg.sx(bx), fg.sy(torsoY - 0.05), fg.sx(bx), fg.sy(torsoY + 2.6), p.creamMid);
    }
    // Brown belt wrapping around purple robe waist (S and N)
    fg.rect(bx - 4.0, torsoY + 1.15, 8.0, 0.95, p.beltLit);
    fg.rect(bx - 3.9, torsoY + 1.75, 7.8, 0.35, p.beltDark);
    if (base === 'S') {
      fg.rect(bx - 0.75, torsoY + 1.15, 1.5, 0.95, p.goldDark);
      fg.rect(bx - 0.4, torsoY + 1.3, 0.8, 0.65, p.goldLit);
    }
  } else if (base === 'SE' || base === 'NE') {
    const fSign = flipLookX ? -1 : 1;
    const robeW = opts.squash ? 4.6 : 4.1;
    fg.ellipse(bx, torsoY + 0.4, robeW, robeH + 0.15, p.purpleDark);
    fg.ellipse(bx + 0.3 * fSign, torsoY + 0.05, robeW - 0.35, robeH - 0.15, p.purpleMid);
    fg.ellipse(bx - 0.25 * fSign, torsoY - 0.55, robeW - 1.4, robeH - 1.1, p.purpleLit);
    g.line(fg.sx(bx - robeW + 0.65), fg.sy(torsoY + 2.65), fg.sx(bx + robeW - 0.65), fg.sy(torsoY + 2.65), p.creamLit);
    g.line(fg.sx(bx - robeW + 0.85), fg.sy(torsoY + 2.9), fg.sx(bx + robeW - 0.85), fg.sy(torsoY + 2.9), p.creamMid);
    if (base === 'SE') {
      g.line(fg.sx(bx + 1.2 * fSign), fg.sy(torsoY - 1.2), fg.sx(bx + 1.4 * fSign), fg.sy(torsoY + 2.6), p.creamMid);
    }
    fg.rect(bx - 3.6, torsoY + 1.15, 7.2, 0.95, p.beltLit);
    fg.rect(bx - 3.5, torsoY + 1.75, 7.0, 0.35, p.beltDark);
    if (base === 'SE') {
      fg.rect(bx + 0.75 * fSign, torsoY + 1.15, 1.3, 0.95, p.goldDark);
      fg.rect(bx + 1.0 * fSign, torsoY + 1.3, 0.7, 0.65, p.goldLit);
    }
  } else {
    const pDir = base === 'E' ? 1 : -1;
    const robeW = opts.squash ? 4.1 : 3.6;
    fg.ellipse(bx, torsoY + 0.4, robeW, robeH + 0.15, p.purpleDark);
    fg.ellipse(bx + 0.3 * pDir, torsoY + 0.05, robeW - 0.35, robeH - 0.15, p.purpleMid);
    fg.ellipse(bx + 0.25 * pDir, torsoY - 0.55, robeW - 1.3, robeH - 1.1, p.purpleLit);
    g.line(fg.sx(bx - robeW + 0.65), fg.sy(torsoY + 2.65), fg.sx(bx + robeW - 0.65), fg.sy(torsoY + 2.65), p.creamLit);
    g.line(fg.sx(bx - robeW + 0.85), fg.sy(torsoY + 2.9), fg.sx(bx + robeW - 0.85), fg.sy(torsoY + 2.9), p.creamMid);
    if (base === 'E' || base === 'W') {
      g.line(fg.sx(bx + 2.0 * pDir), fg.sy(torsoY - 1.0), fg.sx(bx + 2.1 * pDir), fg.sy(torsoY + 2.6), p.creamMid);
    }
    fg.rect(bx - 3.1, torsoY + 1.15, 6.2, 0.95, p.beltLit);
    fg.rect(bx - 3.0, torsoY + 1.75, 6.0, 0.35, p.beltDark);
  }

  // Fitted purple robe collar (no cape)
  const collarY = torsoY - 1.9 + stretchOffset * 0.5;
  fg.ellipse(bx, collarY, base === 'E' || base === 'W' ? 3.4 : 4.0, 1.05, p.purpleDark);
  fg.ellipse(bx, collarY - 0.15, base === 'E' || base === 'W' ? 2.8 : 3.3, 0.75, p.purpleMid);

  // 5. LONG WAVY RED HAIR + FACE (+ HAT ON FRONT/SIDE VIEWS)
  const deferHat = isNorthView;
  drawMageHead(fg, base, bx, headY, hTilt, hairBob, hatSway, { ...opts, deferHat }, flipLookX);

  // 6. FOREGROUND ARMS, HANDS & TWISTED WOODEN STAFF (near-side limbs drawn in front of torso & hair)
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
    drawMageArm(fg, grabShoulderX, shY - 0.5, handX, handY, 0, base === 'E', 'grab');

    drawMageArm(fg, grabOffShX, shY, grabOffHandX, grabOffHandY, outSign * 0.35, isNorthView, 'dangle');
    trackedOrb = drawTwistedMageStaff(
      fg,
      grabStaffHx,
      grabStaffHy,
      outSign * 0.65 + sw * 0.45,
      0.76,
      4.7,
      3.5,
      orbMode,
      isNorthView
    );
  } else if (opts.armsUp) {
    if (!armsUpLeftBehind) {
      drawMageArm(fg, staffShX, shY, armsUpLeftHx, armsUpLeftHy, staffElbow, false);
      trackedOrb = drawTwistedMageStaff(fg, armsUpLeftHx, armsUpLeftHy, armsUpStaffDirX, -0.88, 4.6, 3.7, orbMode, false);
    }
    if (!armsUpRightBehind) {
      drawMageArm(fg, freeShX, shY, armsUpRightHx, armsUpRightHy, freeElbow, false);
    }
  } else {
    if (!staffPose.staffBehind) {
      drawMageArm(fg, staffShX, shY, staffPose.staffHx, staffPose.staffHy, staffElbow, false);
      trackedOrb = drawTwistedMageStaff(
        fg,
        staffPose.staffHx,
        staffPose.staffHy,
        staffPose.dirX,
        staffPose.dirY,
        staffPose.aboveLen,
        staffPose.belowLen,
        orbMode,
        false
      );
    }
    if (!staffPose.freeBehind) {
      drawMageArm(fg, freeShX, shY, staffPose.freeHx, staffPose.freeHy, freeElbow, false);
    }
  }

  // 7. On back views (N, NE, NW), draw the witch hat over head, nape & upper shoulders so brim overlaps cleanly
  if (deferHat) {
    drawWitchHat(fg, base, bx, headY + hTilt, hatSway, flipLookX);
  }

  void isSW;
  void isNW;
  return trackedOrb;
}

export function drawMageDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const p = MAGE_PAL;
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
  const pose: MagePoseOpts = {};

  if (state === 'idle') {
    // Grounded default stance: staff held upright, orb glowing softly, witch hat tip swaying
    const bobMap = [0, 0, -0.45, -0.8, -0.8, -0.45, 0, 0];
    const swayMap = [0, 0.38, 0.72, 0.42, 0, -0.38, -0.72, -0.42];
    const pulseMap = [0.35, 0.55, 0.85, 1.0, 0.9, 0.65, 0.45, 0.35];
    offY = bobMap[frame];
    pose.hatSway = swayMap[frame];
    pose.hairBob = swayMap[frame] * 0.45;
    pose.cloakSway = frame >= 2 && frame <= 5 ? 0.35 : 0;
    pose.staffMode = 'upright';
    pose.orbMode = 'lavender';
    pose.orbPulse = pulseMap[frame];
  } else if (state === 'move') {
    // Default 8-frame hopping leap across hexes (Elf-matched shadow scale)
    pose.hairBob = frame >= 1 && frame <= 4 ? 0.55 : -0.2;
    pose.hatSway = frame >= 1 && frame <= 5 ? -0.55 : 0.2;
    pose.cloakSway = frame >= 1 && frame <= 5 ? 1.0 : 0.3;
    pose.staffMode = 'upright';
    pose.orbMode = 'lavender';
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
      offY = 1.8;
      pose.squash = true;
      shadowRx = 8.0;
      shadowAlpha = 98;
    } else if (frame === 6) {
      offX = 3;
      offY = -0.8;
      pose.stretch = true;
      shadowRx = 5.6;
      shadowAlpha = 78;
    } else {
      offX = 3;
      offY = 0;
    }
  } else if (state === 'attack' || state === 'passive') {
    // Grounded staff flick launching fire bolt (passive uses identical attack animation since flames spread to nearby hexes)
    pose.orbMode = frame >= 1 && frame <= 4 ? 'fire' : 'lavender';
    if (frame === 0 || frame === 1) {
      offX = frame === 0 ? -0.4 : -0.8;
      offY = -0.2;
      pose.staffMode = 'flickWindup';
      pose.hatSway = -0.35;
    } else if (frame === 2 || frame === 3) {
      offX = frame === 2 ? 0.5 : 0.9;
      offY = 0.2;
      pose.staffMode = 'flickCast';
      pose.hatSway = 0.55;
      pose.cloakSway = 0.6;
    } else if (frame === 4 || frame === 5) {
      offX = 0.3;
      offY = 0;
      pose.staffMode = 'flickRecover';
      pose.hatSway = 0.2;
    } else {
      pose.staffMode = 'upright';
    }
  } else if (state === 'super') {
    // 12-frame Glacial Nova: gather -> rise -> levitate mid-air awaiting nova (frames 3..8) -> descend & land cleanly (frames 9..11)
    pose.orbMode = frame <= 10 ? 'frost' : 'lavender';
    if (frame === 0) {
      offY = 0.7;
      pose.squash = true;
      pose.staffMode = 'novaRaise';
      pose.hatSway = -0.2;
      shadowRx = 6.8;
      shadowAlpha = 96;
    } else if (frame === 1) {
      offY = -1.1;
      pose.stretch = true;
      pose.staffMode = 'novaRaise';
      pose.hatSway = -0.35;
      shadowRx = 5.6;
      shadowAlpha = 74;
    } else if (frame === 2) {
      offY = -2.4;
      pose.stretch = true;
      pose.staffMode = 'novaHold';
      pose.hatSway = -0.4;
      pose.cloakSway = 0.55;
      shadowRx = 4.8;
      shadowAlpha = 56;
    } else if (frame >= 3 && frame <= 8) {
      const hoverFloat = [0, 0, 0, -3.1, -3.4, -3.2, -3.45, -3.25, -2.9][frame];
      offY = hoverFloat;
      pose.staffMode = 'novaHold';
      pose.stretch = frame <= 5;
      pose.hatSway = frame % 2 === 0 ? -0.45 : -0.18;
      pose.cloakSway = 0.65;
      shadowRx = 4.4;
      shadowAlpha = 46;
    } else if (frame === 9) {
      offY = -1.1;
      pose.staffMode = 'upright';
      pose.hatSway = 0.25;
      pose.cloakSway = 0.6;
      shadowRx = 5.6;
      shadowAlpha = 72;
    } else if (frame === 10) {
      offY = 0.75;
      pose.squash = true;
      pose.staffMode = 'upright';
      pose.hatSway = 0.35;
      pose.cloakSway = 0.45;
      shadowRx = 7.4;
      shadowAlpha = 98;
    } else {
      offY = 0;
      pose.staffMode = 'upright';
    }
  } else if (state === 'hit') {
    pose.staffMode = 'upright';
    if (frame === 0) {
      offX = -1;
      offY = -0.3;
    } else if (frame === 1 || frame === 2) {
      offX = -2.2;
      offY = -0.7;
      whiteFlash = true;
    } else if (frame === 3) {
      offX = -2.2;
      offY = 0.2;
    } else if (frame === 4) {
      offX = -1.6;
      offY = 0.5;
    } else if (frame === 5) {
      offX = -1;
      offY = 0.1;
    } else if (frame === 6) {
      offX = -0.4;
      offY = 0;
    }
  } else if (state === 'lift') {
    pose.staffMode = 'upright';
    pose.hairBob = 0.4;
    pose.hatSway = frame >= 3 ? -0.4 : 0.25;
    if (frame === 0) {
      offY = 1;
      pose.squash = true;
      shadowRx = 7.0;
      shadowAlpha = 98;
    } else if (frame === 1) {
      offY = -0.4;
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
    pose.dangling = true;
    pose.oneHandGrab = true;
    pose.dangleSway = swayMap[frame];
    pose.hatSway = swayMap[frame] * 0.85;
    pose.hairBob = swayMap[frame] * 0.45;
    pose.cloakSway = 0.6;
    pose.orbPulse = 0.5;
    shadowRx = 3.5;
    shadowAlpha = 44;
  } else if (state === 'drop') {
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
      pose.hatSway = -0.55;
      shadowRx = 4.0;
      shadowAlpha = 56;
    } else if (frame === 2) {
      offY = -1.6;
      pose.armsUp = true;
      pose.faceMood = 'scared';
      pose.dangling = true;
      pose.hatSway = 0.55;
      shadowRx = 4.8;
      shadowAlpha = 72;
    } else if (frame === 3) {
      offY = 1.6;
      pose.squash = true;
      shadowRx = 7.4;
      shadowAlpha = 96;
    } else if (frame === 4) {
      offY = -0.2;
      shadowRx = 6.5;
      shadowAlpha = 82;
    } else if (frame === 5) {
      offY = -1.0;
      pose.stretch = true;
      shadowRx = 5.6;
      shadowAlpha = 78;
    } else {
      offY = 0;
    }
  }

  // DEATH ANIMATION (8 frames)
  if (state === 'death') {
    const flipLookX = dir === 'SW' || dir === 'NW';
    const staggerBack = (delta: number) => (dir === 'W' || flipLookX ? 16 + delta : 16 - delta);
    shadowGrid.ellipse(16, GROUND_Y, frame >= 3 ? 8.5 : 5.8, 2.1, [12, 14, 20, 95], true);

    if (frame === 0) {
      drawStandingMage(fg, base, staggerBack(0.5), BASE_CY + 0.8, { legL: -0.5 }, flipLookX);
    } else if (frame === 1) {
      drawStandingMage(fg, base, staggerBack(1.1), BASE_CY + 2.0, { legL: 0.5, legR: -0.5, hairBob: 0.6, hatSway: -0.6 }, flipLookX);
    } else if (frame === 2) {
      drawStandingMage(fg, base, staggerBack(2.0), BASE_CY + 3.8, { legL: 1, legR: -1, squash: true, hatSway: -0.8 }, flipLookX);
    } else if (frame === 3) {
      fg.ellipse(15.0, 25.0, 5.2, 2.5, p.purpleMid);
      fg.line(12.2, 25.2, 17.8, 25.2, p.creamLit);
      fg.ellipse(11.1, 24.1, 3.0, 2.5, p.hairLit);
      // Fallen purple witch hat + cream brim + orange band + dimmed lavender orb staff
      fg.ellipse(9.2, 25.2, 3.2, 1.35, p.creamLit);
      fg.ellipse(8.0, 24.2, 2.0, 1.65, p.purpleDark);
      fg.set(8.8, 24.7, p.goldLit);
      drawTwistedMageStaff(fg, 19.0, 25.7, 0.85, 0.45, 2.5, 2.0, 'lavender', false);
    } else if (frame === 4) {
      fg.ellipse(15.5, 26.1, 5.8, 2.1, p.purpleDark);
      fg.line(12.8, 26.2, 18.2, 26.2, p.creamMid);
      fg.ellipse(11.8, 25.2, 2.9, 2.2, p.hairMid);
      fg.ellipse(9.6, 25.9, 2.8, 1.15, p.purpleDark);
      fg.set(9.8, 25.7, p.goldDark);
      fg.line(18.3, 26.5, 21.6, 26.6, p.staffMid);
      fg.ellipse(22.0, 26.6, 0.85, 0.85, p.orbMid);
    } else if (frame === 5) {
      fg.ellipse(15.5, 26.5, 5.2, 1.9, p.purpleDark);
      fg.ellipse(12.4, 25.9, 2.2, 1.6, p.hairMid);
      fg.ellipse(15.5, 26.4, 2.5, 0.9, p.creamMid);
      fg.ellipse(21.2, 26.7, 0.75, 0.75, p.orbDark);
    } else if (frame === 6) {
      fg.ellipse(15.5, 26.8, 4.6, 1.7, p.purpleDeep);
      fg.ellipse(13.0, 26.1, 2.0, 1.4, p.hairDark);
    } else {
      fg.ellipse(15.5, 27.0, 4.0, 1.5, p.purpleDeep);
      fg.ellipse(13.8, 26.3, 1.8, 1.1, p.hairDeep);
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
  const { orbX, orbY } = drawStandingMage(fg, base, 16 + dx, BASE_CY + dy, pose, flipLookX);
  if (whiteFlash) {
    fg.applyFlash([255, 255, 255, 255], 0.92);
  }
  fg.outline(p.outline);

  const acx = 16 + dx;
  const acy = BASE_CY + dy;
  const fwdAngle = (info.degrees * Math.PI) / 180;
  const fwdX = Math.cos(fwdAngle);
  const fwdY = Math.sin(fwdAngle);

  // IDLE FLAVOR VFX: Soft glowing lavender orb pulse
  if (state === 'idle' || (state === 'float' && frame % 2 === 0)) {
    const glowR = 2.0 + (pose.orbPulse ?? 0.5) * 0.85;
    bgAura.ellipse(orbX, orbY, glowR, glowR, p.orbGlowIdle, true);
    fx.ring(orbX, orbY, glowR * 0.72, glowR * 0.72, 0.55, p.orbGlowCore, true);
  }

  // ATTACK & PASSIVE VFX: Tiny staff-flick fire spark at the orb (passive shares attack animation as flames spread to nearby hexes)
  if (state === 'attack' || state === 'passive') {
    if (frame === 1) {
      fx.ellipse(orbX, orbY, 1.5, 1.5, p.flickAmber, true);
    } else if (frame === 2 || frame === 3) {
      const len = frame === 2 ? 2.4 : 3.2;
      fx.ellipse(orbX, orbY, 2.0, 2.0, p.flickOrange, true);
      fx.line(
        orbX + fwdX * 0.9,
        orbY + fwdY * 0.7,
        orbX + fwdX * len,
        orbY + fwdY * len * 0.78,
        p.flickCore
      );
      fx.blend(orbX + fwdX * (len + 0.6), orbY + fwdY * (len + 0.5) * 0.78, p.flickOrange);
    } else if (frame === 4) {
      fx.blend(orbX + fwdX * 1.4, orbY + fwdY * 1.1, p.flickAmber);
    }
  }

  // SUPER (Glacial Nova) VFX: levitating frost-blue orb charge + circling ice shards while casting nova
  if (state === 'super') {
    drawMageGlacialShards(bgAura, fx, acx, acy, GROUND_Y, orbX, orbY, frame);
  }

  // LIFT surprise glint on Frame 2 (0-indexed 1)
  if (state === 'lift' && frame === 1) {
    const gx = 16 + dx;
    const gy = Math.max(1, BASE_CY + dy - 17.5);
    fx.line(gx, gy, gx, gy + 2, p.surpriseGold);
    fx.set(gx, gy + 3, p.surpriseGold);
  }

  // MOVE (frame 5) & DROP (frame 3-4) landing dust puffs
  if ((state === 'move' && frame === 5) || (state === 'drop' && (frame === 3 || frame === 4))) {
    const primary = state === 'move' || frame === 3;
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
