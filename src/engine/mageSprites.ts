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

  const scaleR = thickMode === 'grab' ? 2.15 : thickMode === 'dangle' ? 1.6 : 1.28;

  const drawSeg = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, hasCuff: boolean) => {
    const steps = Math.max(5, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.15));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const r = (r0 + (r1 - r0) * t) * scaleR;
      const shOff = thickMode === 'grab' ? 0.45 : 0.3;
      g.ellipse(cx + shOff, cy + shOff, r + 0.2, r + 0.2, sleeveDark);
      g.ellipse(cx, cy, r, r, sleeveMid);
      if (hasCuff && t >= 0.68 && t <= 0.92) {
        g.ellipse(cx, cy, r * 1.05, r * 1.05, shaded ? p.creamMid : p.creamLit);
        g.ellipse(cx - 0.2, cy - 0.2, r * 0.82, r * 0.82, shaded ? p.creamDark : p.creamHi);
      } else if (!shaded) {
        g.set(cx - 0.35 * scaleR, cy - 0.35 * scaleR, sleeveLit);
      }
    }
  };

  // Flowing wizard bell sleeves (tapers smoothly at shoulder, flares majestically toward wide draped cuff)
  drawSeg(sx0, sy0, ex0, ey0, 1.85, 2.05, false);
  drawSeg(ex0, ey0, hx0, hy0, 2.05, 2.65, true);

  const hDark = shaded ? p.skinDark : p.skinMid;
  const hLit = shaded ? p.skinMid : p.skinLit;
  const handScale = thickMode === 'grab' ? 2.05 : thickMode === 'dangle' ? 1.48 : 1.3;
  g.ellipse(hx0 + 0.15 * handScale, hy0 + 0.15 * handScale, 1.65 * handScale, 1.55 * handScale, hDark);
  g.ellipse(hx0, hy0, 1.45 * handScale, 1.38 * handScale, hLit);
  if (!shaded) g.set(hx0 - 0.35 * handScale, hy0 - 0.35 * handScale, p.skinHi);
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
  const steps = Math.max(16, Math.ceil(totalLen * 3.8));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const twist = Math.sin(t * Math.PI * 2.0) * 0.32;
    const sx = botX + (topX - botX) * t + px * twist;
    const sy = botY + (topY - botY) * t + py * twist;
    const sxp = fg.sx(sx);
    const syp = fg.sy(sy);
    const r = t > 0.88 ? 1.6 : 1.35;
    g.ellipse(sxp + 0.3, syp + 0.3, r, r, p.staffDark);
    g.ellipse(sxp, syp, r * 0.85, r * 0.85, shaded ? p.staffDark : p.staffMid);
    if (!shaded) {
      g.set(sxp - 0.38, syp - 0.28, p.staffLit);
    }
  }

  // Forked wooden cradle prongs clutching the orb at staff head
  const orbX = topX + ux * 1.3;
  const orbY = topY + uy * 1.3;
  fg.line(topX - px * 0.45, topY - py * 0.45, orbX - px * 1.3 + ux * 0.25, orbY - py * 1.3 + uy * 0.25, p.staffDark);
  fg.line(topX + px * 0.45, topY + py * 0.45, orbX + px * 1.3 + ux * 0.25, orbY + py * 1.3 + uy * 0.25, p.staffMid);

  // Orb palette (lavender default, frost blue for Glacial Nova, fiery orange for Fiery Cascade)
  const cDark = orbMode === 'frost' ? p.frostDark : orbMode === 'fire' ? p.fireDark : p.orbDark;
  const cMid = orbMode === 'frost' ? p.frostMid : orbMode === 'fire' ? p.fireMid : p.orbMid;
  const cLit = orbMode === 'frost' ? p.frostLit : orbMode === 'fire' ? p.fireLit : p.orbLit;
  const cHi = orbMode === 'frost' ? p.frostHi : orbMode === 'fire' ? p.fireHi : p.orbHi;

  const ox = fg.sx(orbX);
  const oy = fg.sy(orbY);
  const orbR = orbMode === 'lavender' ? 5.2 : 5.6;
  g.ellipse(ox, oy, orbR, orbR, cDark);
  g.ellipse(ox - 0.35, oy - 0.35, orbR * 0.84, orbR * 0.84, cMid);
  g.ellipse(ox - 0.8, oy - 0.9, orbR * 0.58, orbR * 0.58, cLit);
  g.ellipse(ox - 1.2, oy - 1.3, orbR * 0.34, orbR * 0.34, cHi);
  g.set(ox - 1.45, oy - 1.55, p.orbCore);

  return { orbX, orbY };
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
  const fSign = flipLookX ? -1 : 1;
  const brimY = fg.sy(hy - 1.55);
  const brimX = fg.sx(hx + (base === 'E' ? -0.2 : base === 'W' ? 0.2 : base === 'SE' ? -0.05 * fSign : 0));
  const brimRx = base === 'E' || base === 'W' ? 19.0 : base === 'SE' ? 20.2 : 21.4;

  // Back/underside rim wrapping behind cheeks and back hair (dips much lower over the back of the head)
  const steps = 28;
  const backDroop = (u: number) => {
    if (base === 'S') return u * u * 3.2 + 2.2;
    if (base === 'SE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return backWeight * 6.8 + (1 - backWeight) * 0.3 + (1 - u * u) * 1.0;
    }
    const pDir = base === 'E' ? 1 : -1;
    const backWeight = (1 - u * pDir) * 0.5;
    return backWeight * 7.8 - 0.2 + (1 - u * u) * 1.3;
  };
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * 2 - 1;
    const bx = brimX + u * (brimRx - 2.0);
    const by = brimY + backDroop(u) + 1.25;
    g.ellipse(bx, by + 0.6, 2.7, 1.5, p.creamDark);
  }
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * 2 - 1;
    const bx = brimX + u * (brimRx - 2.0);
    const by = brimY + backDroop(u) + 1.25;
    g.ellipse(bx, by, 2.45, 1.3, p.purpleDeep);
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
  const fSign = flipLookX ? -1 : 1;
  const brimY = fg.sy(hy - 1.45);
  const brimX = fg.sx(hx + (base === 'E' ? -0.2 : base === 'W' ? 0.2 : base === 'SE' || base === 'NE' ? -0.05 * fSign : 0));

  const brimRx = base === 'E' || base === 'W' ? 19.0 : base === 'SE' || base === 'NE' ? 20.2 : 21.4;

  const brimArchY = (u: number): number => {
    if (base === 'S') {
      return brimY - 4.5 + u * u * 6.8;
    }
    if (base === 'N') {
      return brimY + 8.2 - u * u * 7.6;
    }
    if (base === 'SE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return brimY - 4.2 + backWeight * 9.6 + u * u * 0.7;
    }
    if (base === 'NE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return brimY + 3.8 + backWeight * 5.1 - u * u * 4.6;
    }
    const pDir = base === 'E' ? 1 : -1;
    const backWeight = (1 - u * pDir) * 0.5;
    return brimY - 4.4 + backWeight * 11.2 + (1 - u * u) * 1.5;
  };

  const innerHoleY = (u: number): number => {
    if (base === 'S') {
      return brimY - 0.2 + u * u * 2.8;
    }
    if (base === 'SE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return brimY - 0.3 + backWeight * 5.2 + u * u * 0.5;
    }
    const pDir = base === 'E' ? 1 : -1;
    const backWeight = (1 - u * pDir) * 0.5;
    return brimY - 0.5 + backWeight * 6.5;
  };

  const isBackView = base === 'N' || base === 'NE';

  const drawBrimFlange = (mode: 'backCream' | 'front') => {
    const brimSteps = 30;
    if (mode === 'backCream') {
      for (let i = 0; i <= brimSteps; i++) {
        const u = (i / brimSteps) * 2 - 1;
        const cx = brimX + u * (brimRx - 3.0);
        const cy = brimArchY(u) - 1.0;
        g.ellipse(cx, cy, 2.4, 1.05, p.purpleDark);
      }
      for (let i = 0; i <= brimSteps; i++) {
        const u = (i / brimSteps) * 2 - 1;
        const cx = brimX + u * (brimRx - 3.0);
        const cy = brimArchY(u) - 1.2;
        g.ellipse(cx - 0.35, cy, 2.05, 0.85, p.purpleMid);
      }
      for (let i = 0; i <= brimSteps; i++) {
        const u = (i / brimSteps) * 2 - 1;
        const cx = brimX + u * (brimRx - 2.4);
        const cy = brimArchY(u);
        g.ellipse(cx, cy + 0.32, 2.5, 0.9, p.creamDark);
      }
      for (let i = 0; i <= brimSteps; i++) {
        const u = (i / brimSteps) * 2 - 1;
        const cx = brimX + u * (brimRx - 2.4);
        const cy = brimArchY(u);
        g.ellipse(cx, cy - 0.06, 2.4, 0.78, p.creamLit);
      }
      return;
    }

    for (let i = 0; i <= brimSteps; i++) {
      const u = (i / brimSteps) * 2 - 1;
      const cx = brimX + u * (brimRx - 3.0);
      const cy = brimArchY(u) - 0.85;
      g.ellipse(cx, cy, 2.4, 1.0, p.purpleDark);
    }
    for (let i = 0; i <= brimSteps; i++) {
      const u = (i / brimSteps) * 2 - 1;
      if (Math.abs(u) > 0.35 || base !== 'S') {
        const cx = brimX + u * (brimRx - 3.0);
        const cy = brimArchY(u) - 1.05;
        g.ellipse(cx - 0.35, cy, 2.05, 0.78, p.purpleMid);
      }
    }
    for (let i = 0; i <= brimSteps; i++) {
      const u = (i / brimSteps) * 2 - 1;
      const cx = brimX + u * (brimRx - 2.4);
      const cy = brimArchY(u);
      g.ellipse(cx, cy + 0.3, 2.5, 0.92, p.creamDark);
    }
    for (let i = 0; i <= brimSteps; i++) {
      const u = (i / brimSteps) * 2 - 1;
      const cx = brimX + u * (brimRx - 2.4);
      const cy = brimArchY(u);
      g.ellipse(cx, cy - 0.1, 2.4, 0.82, p.creamLit);
    }
  };

  if (!isBackView) {
    const innerSteps = 30;
    for (let i = 0; i <= innerSteps; i++) {
      const u = (i / innerSteps) * 2 - 1;
      const topY = brimArchY(u) - 0.1;
      const botY = innerHoleY(u);
      if (botY <= topY + 0.3) continue;
      const cx = brimX + u * (brimRx - 3.1);
      const midY = (topY + botY) * 0.5;
      const hh = (botY - topY) * 0.5 + 0.3;
      g.ellipse(cx, midY, 2.35, hh, p.purpleDeep);
    }
  }

  // 2. Full skull-width purple witch hat crown & rounded tall curved cone slanting back over the nape
  const tipLeanBase =
    base === 'S'
      ? -6.6
      : base === 'N'
      ? 5.2
      : base === 'E'
      ? -15.8
      : base === 'W'
      ? 15.8
      : base === 'SE'
      ? -13.2 * fSign
      : -13.8 * fSign;
  const coneBaseX =
    base === 'E'
      ? brimX - 1.5
      : base === 'W'
      ? brimX + 1.5
      : base === 'SE'
      ? brimX - 1.0 * fSign
      : base === 'NE'
      ? brimX - 0.8 * fSign
      : brimX;
  const coneBaseY =
    base === 'S'
      ? brimY - 4.2
      : base === 'SE'
      ? brimY - 1.6
      : base === 'E' || base === 'W'
      ? brimY - 1.1
      : base === 'NE'
      ? brimY + 1.35
      : brimY + 1.55;
  const tipX = coneBaseX + tipLeanBase + hatSway * 3.4;
  const tipY =
    coneBaseY -
    (base === 'S' ? 14.8 : base === 'SE' ? 14.2 : base === 'E' || base === 'W' ? 13.5 : base === 'NE' ? 13.4 : 13.6) +
    Math.abs(hatSway) * 1.2;
  const midX = coneBaseX + tipLeanBase * 0.44 + hatSway * 1.4;
  const midY = coneBaseY - (isBackView ? 8.6 : 8.8);

  const coneSlopeOffset = (u: number): number => {
    if (base === 'S') {
      return (u * u - 0.25) * 3.6;
    }
    if (base === 'N') {
      return (1 - u * u) * 6.0 - 2.1;
    }
    if (base === 'SE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return (backWeight - 0.5) * 8.0 + u * u * 0.4;
    }
    if (base === 'NE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return (backWeight - 0.5) * 4.4 + (1 - u * u) * 3.9 - 1.1;
    }
    const pDir = base === 'E' ? 1 : -1;
    const backWeight = (1 - u * pDir) * 0.5;
    return (backWeight - 0.5) * 9.6 + (1 - u * u) * 1.2 - 0.4;
  };

  const baseRx = base === 'E' || base === 'W' ? 13.8 : base === 'SE' || base === 'NE' ? 14.6 : 15.2;
  const conePoint = (t: number) => {
    const mt = 1 - t;
    const cx = mt * mt * coneBaseX + 2 * mt * t * midX + t * t * tipX;
    const cy = mt * mt * coneBaseY + 2 * mt * t * midY + t * t * tipY;
    const rx = Math.max(0.95, baseRx * (1 - t * 0.91));
    const ry = Math.max(0.85, (isBackView ? 1.7 : 1.55) * (1 - t * 0.58));
    return { cx, cy, rx, ry };
  };

  const coneSteps = 30;
  const uSteps = 18;
  for (let i = 0; i <= coneSteps; i++) {
    const t = i / coneSteps;
    const { cx, cy, rx, ry } = conePoint(t);
    const slopeScale = Math.max(0, 1 - t * 1.05);
    const subSteps = Math.max(4, Math.round(uSteps * (1 - t * 0.65)));

    for (let j = 0; j <= subSteps; j++) {
      const u = (j / subSteps) * 2 - 1;
      const px = cx + u * rx * 0.92;
      const py = cy + coneSlopeOffset(u) * slopeScale;
      const segRx = Math.max(1.0, (rx * 1.05) / subSteps + 0.65);

      g.ellipse(px, py + 0.35, segRx, ry, p.purpleDark);
      g.ellipse(px - rx * 0.04, py, segRx * 0.92, ry * 0.84, p.purpleMid);
      if (t < 0.86 && u > -0.75 && u < 0.35) {
        g.ellipse(px - 0.35, py - 0.2, segRx * 0.74, ry * 0.48, p.purpleLit);
      }
    }
  }

  g.ellipse(tipX, tipY, 1.55, 1.35, p.purpleDark);
  g.ellipse(tipX - 0.3, tipY - 0.25, 1.0, 0.88, p.purpleLit);

  // Slanted orange-brown hat band
  for (let i = 0; i <= 4; i++) {
    const t = 0.08 + (i / 4) * 0.09;
    const { cx, cy, rx, ry } = conePoint(t);
    const slopeScale = 1 - t * 1.05;
    for (let j = 0; j <= 20; j++) {
      const u = (j / 20) * 2 - 1;
      const px = cx + u * (rx * 0.94);
      const py = cy + coneSlopeOffset(u) * slopeScale;
      g.ellipse(px, py + 0.25, 1.6, ry * 0.65, p.bandDark);
      g.ellipse(px, py, 1.5, ry * 0.55, p.bandMid);
      if (i >= 2 && u > -0.7 && u < 0.45) {
        g.ellipse(px - 0.25, py - 0.15, 1.15, ry * 0.32, p.bandLit);
      }
    }
  }

  drawBrimFlange(isBackView ? 'backCream' : 'front');

  if (base !== 'N') {
    const bandT = 0.135;
    const { cx: bandCx, cy: bandCy, rx: bandRx } = conePoint(bandT);
    const uBk =
      base === 'S'
        ? 0
        : base === 'E'
        ? 0.58
        : base === 'W'
        ? -0.58
        : base === 'SE'
        ? 0.34 * fSign
        : 0.44 * fSign;
    const slopeScale = 1 - bandT * 1.05;
    const bkX = bandCx + uBk * (bandRx * 0.94);
    const bkY = bandCy + coneSlopeOffset(uBk) * slopeScale;
    const dSlope =
      ((coneSlopeOffset(Math.min(1, uBk + 0.15)) - coneSlopeOffset(Math.max(-1, uBk - 0.15))) * slopeScale) /
      (Math.max(0.15, (Math.min(1, uBk + 0.15) - Math.max(-1, uBk - 0.15)) * (bandRx * 0.94)));
    const bw = base === 'E' || base === 'W' ? 3.8 : 5.0;
    const bh = base === 'S' ? 3.2 : 3.6;
    const hw = bw * 0.5;
    const hh = bh * 0.5;

    for (let dx = -Math.ceil(hw); dx <= Math.ceil(hw); dx += 0.5) {
      if (Math.abs(dx) > hw) continue;
      const yShift = dx * dSlope;
      for (let dy = -Math.ceil(hh); dy <= Math.ceil(hh); dy += 0.5) {
        if (Math.abs(dy) > hh) continue;
        const innerX = Math.abs(dx) <= hw - 0.65 && Math.abs(dy) <= hh - 0.55;
        const hole = bw >= 4.2 && Math.abs(dx) <= 0.9 && Math.abs(dy) <= 0.9;
        const col = hole ? p.bandDark : innerX ? p.goldLit : p.goldDark;
        g.set(bkX + dx, bkY + dy + yShift, col);
      }
    }
    g.set(bkX - hw + 0.7, bkY - hh + 0.5 - (hw - 0.7) * dSlope, p.goldHi);
  }
}

function drawBackHairBehindTorso(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  cy: number,
  hairSway: number,
  hairBob: number,
  flipLookX: boolean
) {
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const bob = hairBob * 1.1;

  // Long wavy red hair flowing freely behind torso & shoulders (no cape)
  if (base === 'E') {
    drawWavyRedHairLock(g, fg.sx(bx - 2.2), fg.sy(cy - 4.4), fg.sx(bx - 5.5 - hairSway * 0.45), fg.sy(cy + 2.2 + bob * 0.45), 4.0, 1.25, 0.25, false, 0.48, -1);
    drawWavyRedHairLock(g, fg.sx(bx - 1.5), fg.sy(cy - 4.1), fg.sx(bx - 4.5 - hairSway * 0.4), fg.sy(cy + 1.95 + bob * 0.45), 3.5, 1.1, 0.7, true, 0.52, -1);
  } else if (base === 'W') {
    drawWavyRedHairLock(g, fg.sx(bx + 2.2), fg.sy(cy - 4.4), fg.sx(bx + 5.5 + hairSway * 0.45), fg.sy(cy + 2.2 + bob * 0.45), 4.0, 1.25, 0.25, false, 0.48, 1);
    drawWavyRedHairLock(g, fg.sx(bx + 1.5), fg.sy(cy - 4.1), fg.sx(bx + 4.5 + hairSway * 0.4), fg.sy(cy + 1.95 + bob * 0.45), 3.5, 1.1, 0.7, true, 0.52, 1);
  } else if (base === 'SE') {
    drawWavyRedHairLock(
      g,
      fg.sx(bx - 3.0 * fSign),
      fg.sy(cy - 4.3),
      fg.sx(bx - 5.6 * fSign),
      fg.sy(cy + 2.2 + bob * 0.45),
      3.8,
      1.3,
      0.3,
      true,
      0.52
    );
  } else if (base === 'S') {
    drawWavyRedHairLock(g, fg.sx(bx - 4.2), fg.sy(cy - 3.5), fg.sx(bx - 5.6), fg.sy(cy + 2.3 + bob * 0.4), 3.2, 1.2, 0.4, false);
    drawWavyRedHairLock(g, fg.sx(bx + 4.2), fg.sy(cy - 3.5), fg.sx(bx + 5.6), fg.sy(cy + 2.3 + bob * 0.4), 3.2, 1.2, 2.0, false);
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
  const bob = hairBob * 1.2;
  const surprised = opts.faceMood === 'surprised' || opts.faceMood === 'scared';

  // Back brim layer behind head & hair so head sits cleanly INSIDE the witch hat cavity
  drawWitchHatBack(fg, base, hx, hy + hTilt, flipLookX);

  if (base === 'S') {
    // Long wavy red hair emerging cleanly from under the tilted-back brim and framing shoulders
    drawWavyRedHairLock(g, hpx - 10.4, hpy - 2.8, hpx - 13.8, hpy + 16.5 + bob, 3.5, 1.65, 0.2, false);
    drawWavyRedHairLock(g, hpx + 10.4, hpy - 2.8, hpx + 13.8, hpy + 16.5 + bob, 3.5, 1.65, 1.8, false);
    drawWavyRedHairLock(g, hpx - 9.4, hpy - 2.0, hpx - 11.8, hpy + 12.2 + bob, 2.8, 1.35, 0.9, true);
    drawWavyRedHairLock(g, hpx + 9.4, hpy - 2.0, hpx + 11.8, hpy + 12.2 + bob, 2.8, 1.35, 2.5, true);

    // Lower hair crown tucked strictly below the lifted front rim opening
    g.squircle(hpx, hpy - 1.0, 13.2, 7.6, p.hairMid, 2.9);
    g.squircle(hpx, hpy - 1.8, 11.5, 5.8, p.hairLit, 2.8);

    // Sculpted fair face matching Archer's & Knight's full chibi proportions & tapered chin
    g.taperedJaw(hpx, hpy - 2.8, 10.4, 4.8, 11.6, p.skinMid);
    g.taperedJaw(hpx, hpy - 2.4, 9.7, 4.3, 10.8, p.skinLit);
    g.taperedJaw(hpx, hpy + 0.4, 7.5, 3.4, 6.8, p.skinHi);

    // Expressive violet mage eyes + crisp brows
    const eyeY = hpy + 2.0;
    const eyeH = surprised ? 4.5 : 3.6;
    g.line(hpx - 7.0, eyeY - 2.6, hpx - 2.8, eyeY - 2.6, p.hairDark);
    g.line(hpx + 2.8, eyeY - 2.6, hpx + 7.0, eyeY - 2.6, p.hairDark);
    g.rect(hpx - 6.8, eyeY - 1.3, 4.2, eyeH, p.eyeWhite);
    g.rect(hpx - 5.4, eyeY - 1.3, 2.6, eyeH, p.eyeIris);
    g.set(hpx - 4.2, eyeY, p.eyeDark);
    g.set(hpx - 5.6, eyeY - 1.3, p.eyeWhite);

    g.rect(hpx + 2.6, eyeY - 1.3, 4.2, eyeH, p.eyeWhite);
    g.rect(hpx + 2.8, eyeY - 1.3, 2.6, eyeH, p.eyeIris);
    g.set(hpx + 4.2, eyeY, p.eyeDark);
    g.set(hpx + 2.8, eyeY - 1.3, p.eyeWhite);

    // Subtle cheek blush & smile/surprise mouth
    g.set(hpx - 6.8, eyeY + 3.8, p.skinMid);
    g.set(hpx + 6.8, eyeY + 3.8, p.skinMid);
    if (surprised) {
      g.ellipse(hpx, hpy + 6.6, 1.8, 1.9, p.skinDark);
    } else {
      g.line(hpx - 1.5, hpy + 6.5, hpx + 1.5, hpy + 6.5, p.skinDark);
    }

    // Swept red bangs & cheek locks emerging neatly out from inside the shaded inner rim
    drawWavyRedHairLock(g, hpx - 9.0, hpy - 4.0, hpx - 10.6, hpy + 5.2, 2.4, 0.9, 0.4, true);
    drawWavyRedHairLock(g, hpx + 9.0, hpy - 4.0, hpx + 10.6, hpy + 5.2, 2.4, 0.9, 2.0, true);
    drawWavyRedHairLock(g, hpx - 5.2, hpy - 4.4, hpx - 8.2, hpy - 0.7, 2.3, 0.6, 0.1, true);
    drawWavyRedHairLock(g, hpx + 2.8, hpy - 4.4, hpx + 6.4, hpy - 0.8, 2.3, 0.6, 1.2, true);
  } else if (base === 'SE') {
    const backDir = -fSign;
    drawWavyRedHairLock(g, hpx + backDir * 4.4, hpy - 2.5, hpx + backDir * 11.6, hpy + 21.5 + bob, 3.8, 1.6, 0.6, false, 0.56);
    drawWavyRedHairLock(g, hpx + backDir * 2.8, hpy - 2.1, hpx + backDir * 8.8, hpy + 23.0 + bob, 3.4, 1.45, 2.0, true, 0.56);

    g.squircle(hpx - 0.7 * fSign, hpy - 1.0, 12.6, 7.6, p.hairMid, 2.9);
    g.squircle(hpx - 0.5 * fSign, hpy - 1.8, 11.0, 5.8, p.hairLit, 2.8);

    const fCx = hpx + 3.6 * fSign;
    g.taperedJaw(fCx + 0.4 * fSign, hpy - 2.6, 9.2, 4.2, 11.4, p.skinMid);
    g.taperedJaw(fCx + 0.5 * fSign, hpy - 2.3, 8.5, 3.7, 10.6, p.skinLit);
    g.taperedJaw(fCx + 0.8 * fSign, hpy + 0.4, 6.4, 2.8, 6.4, p.skinHi);

    const eyeY = hpy + 1.9;
    const eyeH = surprised ? 4.5 : 3.6;
    const nearEyeX = fCx + 3.2 * fSign;
    const farEyeX = fCx - 3.4 * fSign;

    g.line(nearEyeX - 1.9, eyeY - 2.6, nearEyeX + 1.9, eyeY - 2.6, p.hairDark);
    g.line(farEyeX - 1.9, eyeY - 2.6, farEyeX + 1.9, eyeY - 2.6, p.hairDark);

    for (const ex of [nearEyeX, farEyeX]) {
      g.rect(ex - 2.0, eyeY - 1.3, 4.0, eyeH, p.eyeWhite);
      g.rect(ex + (flipLookX ? -2.0 : -0.5), eyeY - 1.3, 2.5, eyeH, p.eyeIris);
      g.set(ex + (flipLookX ? -0.8 : 0.7), eyeY, p.eyeDark);
      g.set(ex + (flipLookX ? -1.3 : 0.1), eyeY - 1.3, p.eyeWhite);
    }

    g.set(nearEyeX + 0.7 * fSign, eyeY + 3.8, p.skinMid);
    g.set(farEyeX - 0.6 * fSign, eyeY + 3.8, p.skinMid);
    if (surprised) {
      g.ellipse(fCx + 1.1 * fSign, hpy + 6.6, 1.5, 1.8, p.skinDark);
    } else {
      g.line(fCx - 0.2 * fSign, hpy + 6.5, fCx + 1.9 * fSign, hpy + 6.5, p.skinDark);
    }

    drawWavyRedHairLock(g, hpx - 5.0 * fSign, hpy - 4.0, hpx - 6.4 * fSign, hpy + 7.5 + bob * 0.4, 2.3, 0.95, 0.9, true);
    drawWavyRedHairLock(g, fCx - 2.4 * fSign, hpy - 4.8, fCx - 5.0 * fSign, hpy - 2.0, 1.9, 0.45, 0.3, true);
    drawWavyRedHairLock(g, fCx + 1.6 * fSign, hpy - 4.8, fCx + 4.3 * fSign, hpy - 2.2, 1.8, 0.4, 1.1, true);
  } else if (base === 'E' || base === 'W') {
    const pDir = base === 'E' ? 1 : -1;
    const waveSign = base === 'E' ? -1 : 1;
    drawWavyRedHairLock(g, hpx - 3.2 * pDir, hpy - 1.7, hpx - 11.2 * pDir, hpy + 23.5 + bob, 4.2, 1.3, 0.35, false, 0.48, waveSign);
    drawWavyRedHairLock(g, hpx - 2.3 * pDir, hpy - 1.5, hpx - 8.8 * pDir, hpy + 24.5 + bob, 3.8, 1.2, 1.05, true, 0.50, waveSign);

    g.squircle(hpx - 1.7 * pDir, hpy - 1.0, 11.8, 7.6, p.hairMid, 2.9);
    g.squircle(hpx - 1.1 * pDir, hpy - 1.8, 10.2, 5.8, p.hairLit, 2.8);

    const fCx = hpx + 6.5 * pDir;
    g.taperedJaw(fCx - 0.85 * pDir, hpy - 2.6, 7.0, 3.3, 11.2, p.skinMid);
    g.taperedJaw(fCx - 0.85 * pDir, hpy - 2.3, 6.4, 2.8, 10.5, p.skinLit);

    const eyeY = hpy + 1.9;
    const eyeX = fCx + 0.5 * pDir;
    g.line(eyeX - 1.8, eyeY - 2.6, eyeX + 1.8, eyeY - 2.6, p.hairDark);
    g.rect(eyeX - 1.8, eyeY - 1.3, 3.6, surprised ? 4.5 : 3.6, p.eyeWhite);
    g.rect(eyeX + (pDir > 0 ? -0.1 : -1.7), eyeY - 1.3, 2.0, surprised ? 4.5 : 3.6, p.eyeIris);
    g.set(eyeX + (pDir > 0 ? 0.7 : -0.7), eyeY, p.eyeDark);
    g.set(eyeX + (pDir > 0 ? 0 : -1.2), eyeY - 1.3, p.eyeWhite);

    drawWavyRedHairLock(g, hpx - 1.5 * pDir, hpy - 4.0, hpx - 2.6 * pDir, hpy + 6.5, 2.4, 0.9, 0.7, true, 0.76, waveSign);
    drawWavyRedHairLock(g, fCx - 1.6 * pDir, hpy - 4.4, fCx + 2.1 * pDir, hpy - 1.2, 2.2, 0.5, 0.2, true, 0.76, waveSign);
  } else if (base === 'NE') {
    const backDir = -fSign;
    g.squircle(hpx - 0.6 * fSign, hpy - 1.0, 12.8, 8.2, p.hairMid, 2.9);
    g.squircle(hpx - 0.7 * fSign, hpy - 1.8, 11.0, 6.2, p.hairLit, 2.8);
    drawWavyRedHairLock(g, hpx + backDir * 1.4, hpy - 1.4, hpx + backDir * 3.5, hpy + 24.2 + bob, 6.0, 1.0, 0.8, false, 0.38);
    drawWavyRedHairLock(g, hpx + backDir * 4.8, hpy - 1.8, hpx + backDir * 8.6, hpy + 23.5 + bob, 4.4, 1.4, 0.4, false, 0.50);
    drawWavyRedHairLock(g, hpx + backDir * 1.8, hpy - 2.0, hpx + backDir * 4.1, hpy + 26.0 + bob, 4.6, 1.3, 1.0, true, 0.52);
    drawWavyRedHairLock(g, hpx - backDir * 1.6, hpy - 1.8, hpx - backDir * 0.7, hpy + 24.8 + bob, 4.2, 1.25, 1.5, true, 0.52);
    drawWavyRedHairLock(g, hpx - backDir * 4.3, hpy - 1.6, hpx - backDir * 4.8, hpy + 22.2 + bob, 3.8, 1.15, 2.0, true, 0.54);
  } else {
    g.squircle(hpx, hpy - 1.0, 13.2, 8.2, p.hairMid, 2.9);
    g.squircle(hpx, hpy - 1.8, 11.6, 6.2, p.hairLit, 2.8);
    drawWavyRedHairLock(g, hpx, hpy - 1.2, hpx, hpy + 24.0 + bob, 6.2, 0.95, 1.1, false, 0.35);
    drawWavyRedHairLock(g, hpx - 5.8, hpy - 1.7, hpx - 7.2, hpy + 23.0 + bob, 4.8, 1.35, 0.4, false, 0.48);
    drawWavyRedHairLock(g, hpx + 5.8, hpy - 1.7, hpx + 7.2, hpy + 23.0 + bob, 4.8, 1.35, 2.0, false, 0.48);
    drawWavyRedHairLock(g, hpx - 3.4, hpy - 2.0, hpx - 4.1, hpy + 25.2 + bob, 4.6, 1.3, 0.7, true, 0.52);
    drawWavyRedHairLock(g, hpx + 0.6, hpy - 2.0, hpx + 0.7, hpy + 26.0 + bob, 4.7, 1.15, 1.3, true, 0.52);
    drawWavyRedHairLock(g, hpx + 3.8, hpy - 2.0, hpx + 4.5, hpy + 24.8 + bob, 4.5, 1.3, 2.2, true, 0.52);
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
  const fSign = flipLookX ? -1 : 1;
  const mode = opts.staffMode ?? 'upright';

  // Forward direction vector for flicks/casts
  const fwdX =
    base === 'S'
      ? 0.1
      : base === 'N'
      ? -0.1
      : base === 'E'
      ? 1.0
      : base === 'W'
      ? -1.0
      : base === 'SE'
      ? 0.9 * fSign
      : 0.88 * fSign;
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

  // Canonical hand side holding staff (viewer right on S, front/right on 3/4, front side on E/W)
  const staffHxBase =
    base === 'S'
      ? bx + 5.8
      : base === 'N'
      ? bx - 5.8
      : base === 'E'
      ? bx + 4.4
      : base === 'W'
      ? bx - 4.4
      : bx + 5.4 * fSign;
  const freeHxBase =
    base === 'S'
      ? bx - 5.4
      : base === 'N'
      ? bx + 5.4
      : base === 'E'
      ? bx - 2.8
      : base === 'W'
      ? bx + 2.8
      : bx - 4.7 * fSign;

  const isNorth = base === 'N' || base === 'NE';

  if (mode === 'novaRaise' || mode === 'novaHold') {
    // Glacial Nova frames 0-3: raises the twisted staff high overhead!
    const liftY = mode === 'novaHold' ? torsoY - 5.8 : torsoY - 4.4;
    const raiseHx =
      base === 'S'
        ? bx + 4.2
        : base === 'N'
        ? bx - 4.2
        : base === 'E'
        ? bx + 3.0
        : base === 'W'
        ? bx - 3.0
        : bx + 4.0 * fSign;
    return {
      staffHx: raiseHx,
      staffHy: liftY,
      dirX: base === 'E' ? 0.12 : base === 'W' ? -0.12 : 0.05 * fSign,
      dirY: -1.0,
      aboveLen: 5.6,
      belowLen: 5.4,
      freeHx: freeHxBase,
      freeHy: torsoY - 2.2,
      staffBehind: false, // Raised high overhead so frost-blue orb shines visibly on all views!
      freeBehind: isNorth,
    };
  }

  if (mode === 'novaSlam') {
    // Glacial Nova frames 4-7: slams the staff firmly downward to the ground!
    const slamX =
      base === 'S'
        ? bx + 5.2
        : base === 'N'
        ? bx - 5.2
        : base === 'E'
        ? bx + 5.0
        : base === 'W'
        ? bx - 5.0
        : bx + 5.4 * fSign;
    return {
      staffHx: slamX,
      staffHy: torsoY + 2.0,
      dirX: base === 'E' ? 0.22 : base === 'W' ? -0.22 : 0.14 * fSign,
      dirY: -0.98,
      aboveLen: 6.2,
      belowLen: 4.2,
      freeHx: freeHxBase,
      freeHy: torsoY + 1.6,
      staffBehind: isNorth,
      freeBehind: isNorth,
    };
  }

  if (mode === 'flickWindup') {
    return {
      staffHx: staffHxBase - fwdX * 1.0,
      staffHy: torsoY + 0.1,
      dirX: -fwdX * 0.35 + (base === 'S' ? 0.2 : base === 'N' ? -0.2 : 0),
      dirY: -0.94,
      aboveLen: 6.0,
      belowLen: 4.5,
      freeHx: freeHxBase,
      freeHy: torsoY + 1.4,
      staffBehind: isNorth,
      freeBehind: isNorth,
    };
  }

  if (mode === 'flickCast') {
    // Crisp forward staff flick launching fire bolt (bolt not drawn)
    const flickDx =
      base === 'S'
        ? 0.35
        : base === 'N'
        ? -0.25
        : base === 'E'
        ? 0.78
        : base === 'W'
        ? -0.78
        : 0.68 * fSign;
    const flickDy = base === 'S' ? -0.45 : base === 'N' ? -0.92 : -0.62;
    return {
      staffHx: staffHxBase + fwdX * 1.6,
      staffHy: torsoY + 0.4 + fwdY * 0.5,
      dirX: flickDx,
      dirY: flickDy,
      aboveLen: 6.3,
      belowLen: 4.4,
      freeHx: freeHxBase - fwdX * 0.4,
      freeHy: torsoY + 1.6,
      staffBehind: isNorth,
      freeBehind: isNorth,
    };
  }

  if (mode === 'flickRecover') {
    return {
      staffHx: staffHxBase + fwdX * 0.6,
      staffHy: torsoY + 0.9,
      dirX: fwdX * 0.35,
      dirY: -0.93,
      aboveLen: 6.0,
      belowLen: 4.5,
      freeHx: freeHxBase,
      freeHy: torsoY + 1.5,
      staffBehind: isNorth,
      freeBehind: isNorth,
    };
  }

  if (mode === 'cascade') {
    // Fiery Cascade: staff angled forward so orange flames & embers trail backward off orb
    const leanX =
      base === 'S'
        ? 0.54
        : base === 'N'
        ? -0.54
        : base === 'E'
        ? 0.60
        : base === 'W'
        ? -0.60
        : 0.56 * fSign;
    return {
      staffHx: staffHxBase + (base === 'E' ? 0.9 : base === 'W' ? -0.9 : 0.45 * fSign),
      staffHy: torsoY + 0.8,
      dirX: leanX,
      dirY: -0.83,
      aboveLen: 6.2,
      belowLen: 4.5,
      freeHx: freeHxBase,
      freeHy: torsoY + 1.2,
      staffBehind: isNorth,
      freeBehind: isNorth,
    };
  }

  // Default angled idle/move stance: staff held diagonally at a comfortable caster angle
  return {
    staffHx: staffHxBase,
    staffHy: torsoY + 0.9,
    dirX: base === 'S' ? 0.50 : base === 'N' ? -0.50 : base === 'E' ? 0.54 : base === 'W' ? -0.54 : 0.52 * fSign,
    dirY: -0.86,
    aboveLen: 6.2,
    belowLen: 4.6,
    freeHx: freeHxBase,
    freeHy: torsoY + 1.6,
    staffBehind: isNorth,
    freeBehind: isNorth,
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

  const torsoY = cy - 0.2 + squashOffset;
  const legTopY = torsoY + 2.4;
  const orbMode: OrbMode = opts.orbMode ?? 'lavender';

  const staffPose = getMageStaffPose(base, bx, torsoY, opts, flipLookX);
  const shLeftX = base === 'E' || base === 'W' ? bx - 0.7 : bx - 4.2;
  const shRightX = base === 'E' || base === 'W' ? bx + 0.7 : bx + 4.2;
  const shY = torsoY - 1.2;

  const staffIsViewerLeft = staffPose.staffHx <= bx;
  const staffShX = staffIsViewerLeft ? shLeftX : shRightX;
  const freeShX = staffIsViewerLeft ? shRightX : shLeftX;

  const isNorthView = base === 'N' || base === 'NE';
  const outSign = base === 'E' ? 1 : base === 'W' ? -1 : leftOnViewerLeft ? 1 : -1;
  const grabOffShX =
    base === 'E' ? bx + 0.7 : base === 'W' ? bx - 0.7 : leftOnViewerLeft ? bx + 4.2 : bx - 4.2;
  const grabOffHandX = grabOffShX + legSwing * 1.25 + outSign * 0.7;
  const grabOffHandY = cy + 4.2;
  const grabStaffHx = grabOffHandX + outSign * 0.2 + sw * 0.45;
  const grabStaffHy = grabOffHandY + 0.35;

  let trackedOrb: { orbX: number; orbY: number } = {
    orbX: staffPose.staffHx + staffPose.dirX * (staffPose.aboveLen + 1.1),
    orbY: staffPose.staffHy + staffPose.dirY * (staffPose.aboveLen + 1.1),
  };

  // 1. LONG WAVY RED HAIR FLOWING BEHIND TORSO
  drawBackHairBehindTorso(fg, base, bx, torsoY, cloakShift, hairBob, flipLookX);

  // 2. BACK-LAYER ARMS / TWISTED STAFF (skipped when hair must stay strictly behind the hands)

  // 3. SLIM TIGHTS & CUFFED BROWN BOOTS (Knight/Archer 2-unit leg & boot proportions)
  if (opts.dangling) {
    const legEnd = grab ? 6.0 : 7.2;
    if (base === 'S' || base === 'N') {
      fg.rect(bx - 3.4 + legSwing, cy + 3, 2.2, legEnd - 2.2, p.purpleDark);
      fg.rect(bx - 3.4 + legSwing, cy + legEnd - 0.6, 2.2, 0.7, p.bootCuff);
      fg.rect(bx - 3.4 + legSwing, cy + legEnd, 2.4, 1.3, p.bootDark);
      fg.rect(bx + 2.0 + legSwing, cy + 3, 2.2, legEnd - 2.2, p.purpleDeep);
      fg.rect(bx + 2.0 + legSwing, cy + legEnd - 0.6, 2.2, 0.7, p.bootCuff);
      fg.rect(bx + 2.0 + legSwing, cy + legEnd, 2.4, 1.3, p.bootDark);
    } else if (base === 'W') {
      fg.rect(bx + legSwing, cy + 3, 2.2, legEnd - 2.2, p.purpleDeep);
      fg.rect(bx + legSwing, cy + legEnd, 2.4, 1.3, p.bootDark);
      fg.rect(bx - 3.4 + legSwing, cy + 3, 2.2, legEnd - 2.2, p.purpleDark);
      fg.rect(bx - 3.4 + legSwing, cy + legEnd - 0.6, 2.2, 0.7, p.bootCuff);
      fg.rect(bx - 3.4 + legSwing, cy + legEnd, 2.4, 1.3, p.bootMid);
    } else {
      fg.rect(bx - 2.4 + legSwing, cy + 3, 2.2, legEnd - 2.2, p.purpleDeep);
      fg.rect(bx - 2.4 + legSwing, cy + legEnd, 2.4, 1.3, p.bootDark);
      fg.rect(bx + 1.2 + legSwing, cy + 3, 2.2, legEnd - 2.2, p.purpleDark);
      fg.rect(bx + 1.2 + legSwing, cy + legEnd - 0.6, 2.2, 0.7, p.bootCuff);
      fg.rect(bx + 1.2 + legSwing, cy + legEnd, 2.4, 1.3, p.bootMid);
    }
  } else if (opts.squash) {
    fg.rect(bx - 3.6, legTopY, 2.2, 2.2, p.purpleDark);
    fg.rect(bx - 3.6, legTopY + 1.6, 2.2, 0.7, p.bootCuff);
    fg.rect(bx - 3.6, legTopY + 2.2, 2.4, 1.3, p.bootMid);
    fg.rect(bx + 1.8, legTopY, 2.2, 2.2, p.purpleDeep);
    fg.rect(bx + 1.8, legTopY + 1.6, 2.2, 0.7, p.bootCuff);
    fg.rect(bx + 1.8, legTopY + 2.2, 2.4, 1.3, p.bootDark);
  } else if (base === 'S' || base === 'N') {
    const lFootY = Math.min(27.0, legTopY + 4.2 + Math.min(0, legL));
    const rFootY = Math.min(27.0, legTopY + 4.2 + Math.min(0, legR));
    fg.rect(bx - 3.4, legTopY, 2.2, Math.max(1.5, lFootY - legTopY - 1.2), p.purpleDark);
    fg.rect(bx - 3.4, lFootY - 1.3, 2.2, 0.7, p.bootCuff);
    fg.rect(bx - 3.4, lFootY - 0.6, 2.4, 1.2, p.bootMid);
    fg.set(bx - 3.4, lFootY + 0.3, p.bootLit);

    fg.rect(bx + 1.8, legTopY, 2.2, Math.max(1.5, rFootY - legTopY - 1.2), p.purpleDeep);
    fg.rect(bx + 1.8, rFootY - 1.3, 2.2, 0.7, p.bootCuff);
    fg.rect(bx + 1.8, rFootY - 0.6, 2.4, 1.2, p.bootDark);
  } else if (base === 'W') {
    const lFootY = Math.min(27.0, legTopY + 4.2 + Math.min(0, legL));
    const rFootY = Math.min(27.0, legTopY + 4.2 + Math.min(0, legR));
    const lx = bx - 3.2 + legL;
    const rx = bx + 0.8 + legR;
    fg.rect(rx, legTopY, 2.2, Math.max(1.5, rFootY - legTopY - 1.2), p.purpleDeep);
    fg.rect(rx, rFootY - 1.3, 2.2, 0.7, p.bootCuff);
    fg.rect(rx, rFootY - 0.6, 2.3, 1.2, p.bootDark);

    fg.rect(lx, legTopY, 2.2, Math.max(1.5, lFootY - legTopY - 1.2), p.purpleDark);
    fg.rect(lx, lFootY - 1.3, 2.2, 0.7, p.bootCuff);
    fg.rect(lx, lFootY - 0.6, 2.4, 1.2, p.bootMid);
    fg.set(lx - 0.5, lFootY + 0.2, p.bootLit);
  } else {
    const lFootY = Math.min(27.0, legTopY + 4.2 + Math.min(0, legL));
    const rFootY = Math.min(27.0, legTopY + 4.2 + Math.min(0, legR));
    const lx = bx - 2.8 + legL;
    const rx = bx + 1.2 + legR;
    fg.rect(lx, legTopY, 2.2, Math.max(1.5, lFootY - legTopY - 1.2), p.purpleDeep);
    fg.rect(lx, lFootY - 1.3, 2.2, 0.7, p.bootCuff);
    fg.rect(lx, lFootY - 0.6, 2.3, 1.2, p.bootDark);

    fg.rect(rx, legTopY, 2.2, Math.max(1.5, rFootY - legTopY - 1.2), p.purpleDark);
    fg.rect(rx, rFootY - 1.3, 2.2, 0.7, p.bootCuff);
    fg.rect(rx, rFootY - 0.6, 2.4, 1.2, p.bootMid);
    fg.set(rx + 1.8, rFootY + 0.2, p.bootLit);
  }

  // 4. GRAND FLOWING WIZARD ROBE WITH CRISP CREAM TRIM, WIDE LEATHER WAISTBELT & FITTED COLLAR
  const robeH = opts.squash ? 2.8 : opts.stretch ? 3.8 : 3.5;
  if (base === 'S' || base === 'N') {
    const robeW = opts.squash ? 6.2 : 5.5;
    fg.ellipse(bx, torsoY + 0.35, robeW, robeH, p.purpleDark);
    fg.ellipse(bx, torsoY - 0.05, robeW - 0.4, robeH - 0.3, p.purpleMid);
    fg.ellipse(bx - 0.6, torsoY - 0.65, robeW - 1.8, robeH - 1.3, p.purpleLit);
    // Crisp 2px cream trim right at bottom edge of robe hem
    g.line(fg.sx(bx - robeW + 0.9), fg.sy(torsoY + 3.4), fg.sx(bx + robeW - 0.9), fg.sy(torsoY + 3.4), p.creamLit);
    g.line(fg.sx(bx - robeW + 1.2), fg.sy(torsoY + 3.7), fg.sx(bx + robeW - 1.2), fg.sy(torsoY + 3.7), p.creamMid);
    if (base === 'S') {
      // Crisp cream V-neck trim & subtle front robe seam
      g.line(fg.sx(bx - 1.8), fg.sy(torsoY - 1.8), fg.sx(bx), fg.sy(torsoY - 0.2), p.creamLit);
      g.line(fg.sx(bx + 1.8), fg.sy(torsoY - 1.8), fg.sx(bx), fg.sy(torsoY - 0.2), p.creamLit);
      g.line(fg.sx(bx), fg.sy(torsoY - 0.1), fg.sx(bx), fg.sy(torsoY + 3.35), p.creamMid);
    }
    // Wide brown belt wrapping around purple robe waist (S and N)
    fg.rect(bx - 5.0, torsoY + 1.2, 10.0, 1.2, p.beltLit);
    fg.rect(bx - 4.9, torsoY + 1.9, 9.8, 0.4, p.beltDark);
    if (base === 'S') {
      fg.rect(bx - 0.9, torsoY + 1.2, 1.8, 1.15, p.goldDark);
      fg.rect(bx - 0.5, torsoY + 1.4, 1.0, 0.75, p.goldLit);
    }
  } else if (base === 'SE' || base === 'NE') {
    const fSign = flipLookX ? -1 : 1;
    const robeW = opts.squash ? 5.6 : 4.9;
    fg.ellipse(bx, torsoY + 0.35, robeW, robeH, p.purpleDark);
    fg.ellipse(bx + 0.4 * fSign, torsoY - 0.05, robeW - 0.4, robeH - 0.3, p.purpleMid);
    fg.ellipse(bx - 0.3 * fSign, torsoY - 0.65, robeW - 1.6, robeH - 1.3, p.purpleLit);
    g.line(fg.sx(bx - robeW + 0.8), fg.sy(torsoY + 3.4), fg.sx(bx + robeW - 0.8), fg.sy(torsoY + 3.4), p.creamLit);
    g.line(fg.sx(bx - robeW + 1.1), fg.sy(torsoY + 3.7), fg.sx(bx + robeW - 1.1), fg.sy(torsoY + 3.7), p.creamMid);
    if (base === 'SE') {
      g.line(fg.sx(bx + 1.5 * fSign), fg.sy(torsoY - 1.4), fg.sx(bx + 1.7 * fSign), fg.sy(torsoY + 3.35), p.creamMid);
    }
    fg.rect(bx - 4.4, torsoY + 1.2, 8.8, 1.2, p.beltLit);
    fg.rect(bx - 4.3, torsoY + 1.9, 8.6, 0.4, p.beltDark);
    if (base === 'SE') {
      fg.rect(bx + 0.9 * fSign, torsoY + 1.2, 1.5, 1.15, p.goldDark);
      fg.rect(bx + 1.2 * fSign, torsoY + 1.4, 0.8, 0.75, p.goldLit);
    }
  } else {
    const pDir = base === 'E' ? 1 : -1;
    const robeW = opts.squash ? 5.0 : 4.4;
    fg.ellipse(bx, torsoY + 0.35, robeW, robeH, p.purpleDark);
    fg.ellipse(bx + 0.4 * pDir, torsoY - 0.05, robeW - 0.4, robeH - 0.3, p.purpleMid);
    fg.ellipse(bx + 0.3 * pDir, torsoY - 0.65, robeW - 1.6, robeH - 1.3, p.purpleLit);
    g.line(fg.sx(bx - robeW + 0.8), fg.sy(torsoY + 3.4), fg.sx(bx + robeW - 0.8), fg.sy(torsoY + 3.4), p.creamLit);
    g.line(fg.sx(bx - robeW + 1.1), fg.sy(torsoY + 3.7), fg.sx(bx + robeW - 1.1), fg.sy(torsoY + 3.7), p.creamMid);
    if (base === 'E' || base === 'W') {
      g.line(fg.sx(bx + 2.5 * pDir), fg.sy(torsoY - 1.2), fg.sx(bx + 2.6 * pDir), fg.sy(torsoY + 3.35), p.creamMid);
    }
    fg.rect(bx - 3.8, torsoY + 1.2, 7.6, 1.2, p.beltLit);
    fg.rect(bx - 3.7, torsoY + 1.9, 7.4, 0.4, p.beltDark);
  }

  // Fitted purple robe collar (no cape)
  const collarY = torsoY - 2.1 + stretchOffset * 0.5;
  fg.ellipse(bx, collarY, base === 'E' || base === 'W' ? 3.6 : 4.4, 1.15, p.purpleDark);
  fg.ellipse(bx, collarY - 0.2, base === 'E' || base === 'W' ? 3.0 : 3.7, 0.85, p.purpleMid);

  // 5. LONG WAVY RED HAIR + FACE (+ HAT ON FRONT/SIDE VIEWS)
  const headY = torsoY - 5.9 + stretchOffset + headDrop;
  const hTilt = opts.faceMood === 'surprised' || opts.faceMood === 'scared' ? -1 : drooping ? 1 : 0;
  const deferHat = isNorthView;
  drawMageHead(fg, base, bx, headY, hTilt, hairBob, hatSway, { ...opts, deferHat }, flipLookX);

  // 6. FOREGROUND ARMS, HANDS & TWISTED WOODEN STAFF (drawn AFTER all hair so hands always render in front of hair)
  if (grab) {
    const handY = Math.max(1, cy - 15);
    const handX =
      base === 'E'
        ? cx - 1
        : base === 'W'
        ? cx + 1
        : leftOnViewerLeft
        ? cx + hangDx - 5.4
        : cx + hangDx + 5.4;
    const grabShoulderX =
      base === 'E' ? bx - 0.7 : base === 'W' ? bx + 0.7 : leftOnViewerLeft ? bx - 4.2 : bx + 4.2;
    drawMageArm(fg, grabShoulderX, shY - 0.5, handX, handY, 0, base === 'E', 'grab');

    drawMageArm(fg, grabOffShX, shY, grabOffHandX, grabOffHandY, outSign * 0.35, isNorthView, 'dangle');
    trackedOrb = drawTwistedMageStaff(
      fg,
      grabStaffHx,
      grabStaffHy,
      outSign * 0.65 + sw * 0.45,
      0.76,
      5.4,
      3.9,
      orbMode,
      isNorthView
    );
  } else if (opts.armsUp) {
    drawMageArm(fg, bx - 4.2, shY, bx - 5.8, torsoY - 6.8, -0.5, isNorthView);
    drawMageArm(fg, bx + 4.2, shY, bx + 5.8, torsoY - 6.8, 0.5, isNorthView);
    trackedOrb = drawTwistedMageStaff(fg, bx + 5.8, torsoY - 6.8, 0.45, -0.88, 5.2, 4.2, orbMode, isNorthView);
  } else {
    const staffShaded =
      isNorthView ||
      (base === 'SE' && ((staffIsViewerLeft && flipLookX) || (!staffIsViewerLeft && !flipLookX)));
    drawMageArm(
      fg,
      staffShX,
      shY,
      staffPose.staffHx,
      staffPose.staffHy,
      staffIsViewerLeft ? -0.45 : 0.45,
      staffShaded
    );
    trackedOrb = drawTwistedMageStaff(
      fg,
      staffPose.staffHx,
      staffPose.staffHy,
      staffPose.dirX,
      staffPose.dirY,
      staffPose.aboveLen,
      staffPose.belowLen,
      orbMode,
      staffShaded
    );

    const freeShaded =
      isNorthView ||
      (base === 'SE' && ((!staffIsViewerLeft && flipLookX) || (staffIsViewerLeft && !flipLookX)));
    drawMageArm(
      fg,
      freeShX,
      shY,
      staffPose.freeHx,
      staffPose.freeHy,
      staffIsViewerLeft ? 0.45 : -0.45,
      freeShaded
    );
  }

  // On back views (N, NE, NW), draw the witch hat over head & nape after side hands unless arms are raised overhead
  if (deferHat && !opts.armsUp && opts.staffMode !== 'novaRaise' && opts.staffMode !== 'novaHold') {
    drawWitchHat(fg, base, bx, headY + hTilt, hatSway, flipLookX);
  } else if (deferHat && (opts.armsUp || opts.staffMode === 'novaRaise' || opts.staffMode === 'novaHold')) {
    drawWitchHat(fg, base, bx, headY + hTilt, hatSway, flipLookX);
    // Re-draw raised staff & hands above the hat crown when raised overhead
    if (opts.armsUp) {
      drawMageArm(fg, bx - 4.2, shY, bx - 5.8, torsoY - 6.8, -0.5, true);
      drawMageArm(fg, bx + 4.2, shY, bx + 5.8, torsoY - 6.8, 0.5, true);
      trackedOrb = drawTwistedMageStaff(fg, bx + 5.8, torsoY - 6.8, 0.45, -0.88, 5.2, 4.2, orbMode, true);
    } else {
      drawMageArm(fg, staffShX, shY, staffPose.staffHx, staffPose.staffHy, staffIsViewerLeft ? -0.45 : 0.45, false);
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
  }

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
  let shadowRx = 7.0;
  let shadowAlpha = 88;
  let showSuperHoverGlow = false;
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
    // Default 8-frame hopping leap across hexes
    pose.hairBob = frame >= 1 && frame <= 4 ? 0.55 : -0.2;
    pose.hatSway = frame >= 1 && frame <= 5 ? -0.55 : 0.2;
    pose.cloakSway = frame >= 1 && frame <= 5 ? 1.0 : 0.3;
    pose.staffMode = 'upright';
    pose.orbMode = 'lavender';
    if (frame === 0) {
      offX = -3;
      offY = 1;
      pose.squash = true;
      shadowRx = 8.0;
      shadowAlpha = 88;
    } else if (frame === 1) {
      offX = -2;
      offY = -1;
      pose.stretch = true;
      shadowRx = 6.4;
      shadowAlpha = 68;
    } else if (frame === 2) {
      offX = -0.5;
      offY = -3.2;
      pose.stretch = true;
      pose.dangling = true;
      shadowRx = 5.2;
      shadowAlpha = 48;
    } else if (frame === 3) {
      offX = 1.2;
      offY = -4.2;
      pose.stretch = true;
      pose.dangling = true;
      shadowRx = 4.6;
      shadowAlpha = 36;
    } else if (frame === 4) {
      offX = 2.0;
      offY = -1.6;
      pose.dangling = true;
      shadowRx = 6.4;
      shadowAlpha = 65;
    } else if (frame === 5) {
      offX = 2.4;
      offY = 1.8;
      pose.squash = true;
      shadowRx = 8.8;
      shadowAlpha = 98;
    } else if (frame === 6) {
      offX = 3;
      offY = -0.8;
      pose.stretch = true;
      shadowRx = 7.2;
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
    showSuperHoverGlow = frame >= 1 && frame <= 9;
    if (frame === 0) {
      offY = 0.7;
      pose.squash = true;
      pose.staffMode = 'novaRaise';
      pose.hatSway = -0.2;
      shadowRx = 7.8;
      shadowAlpha = 96;
    } else if (frame === 1) {
      offY = -1.1;
      pose.stretch = true;
      pose.staffMode = 'novaRaise';
      pose.hatSway = -0.35;
      shadowRx = 6.5;
      shadowAlpha = 74;
    } else if (frame === 2) {
      offY = -2.4;
      pose.stretch = true;
      pose.staffMode = 'novaHold';
      pose.hatSway = -0.4;
      pose.cloakSway = 0.55;
      shadowRx = 5.6;
      shadowAlpha = 56;
    } else if (frame >= 3 && frame <= 8) {
      const hoverFloat = [0, 0, 0, -3.1, -3.4, -3.2, -3.45, -3.25, -2.9][frame];
      offY = hoverFloat;
      pose.staffMode = 'novaHold';
      pose.stretch = frame <= 5;
      pose.hatSway = frame % 2 === 0 ? -0.45 : -0.18;
      pose.cloakSway = 0.65;
      shadowRx = 5.2;
      shadowAlpha = 46;
    } else if (frame === 9) {
      offY = -1.1;
      pose.staffMode = 'upright';
      pose.hatSway = 0.25;
      pose.cloakSway = 0.6;
      shadowRx = 6.5;
      shadowAlpha = 72;
    } else if (frame === 10) {
      offY = 0.75;
      pose.squash = true;
      pose.staffMode = 'upright';
      pose.hatSway = 0.35;
      pose.cloakSway = 0.45;
      shadowRx = 8.2;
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
      shadowRx = 8.2;
      shadowAlpha = 98;
    } else if (frame === 1) {
      offY = -0.4;
      pose.faceMood = 'surprised';
    } else if (frame === 2) {
      offY = -1.2;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.faceMood = 'surprised';
      shadowRx = 6.6;
      shadowAlpha = 78;
    } else if (frame === 3) {
      offY = -1.8;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.faceMood = 'surprised';
      shadowRx = 6.0;
      shadowAlpha = 70;
    } else if (frame === 4) {
      offY = -2.2;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -1;
      pose.faceMood = 'surprised';
      shadowRx = 5.5;
      shadowAlpha = 65;
    } else if (frame === 5) {
      offY = -2.8;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 1;
      shadowRx = 4.8;
      shadowAlpha = 52;
    } else if (frame === 6) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -0.5;
      shadowRx = 4.4;
      shadowAlpha = 46;
    } else if (frame === 7) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 0;
      shadowRx = 4.4;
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
    shadowRx = 4.4;
    shadowAlpha = 44;
  } else if (state === 'drop') {
    pose.cloakSway = frame === 1 || frame === 2 ? 1.1 : 0.4;
    if (frame === 0) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      shadowRx = 4.4;
      shadowAlpha = 44;
    } else if (frame === 1) {
      offY = -2.5;
      pose.armsUp = true;
      pose.faceMood = 'surprised';
      pose.dangling = true;
      pose.hatSway = -0.55;
      shadowRx = 5.2;
      shadowAlpha = 56;
    } else if (frame === 2) {
      offY = -1.6;
      pose.armsUp = true;
      pose.faceMood = 'scared';
      pose.dangling = true;
      pose.hatSway = 0.55;
      shadowRx = 6.2;
      shadowAlpha = 72;
    } else if (frame === 3) {
      offY = 1.6;
      pose.squash = true;
      shadowRx = 8.8;
      shadowAlpha = 96;
    } else if (frame === 4) {
      offY = -0.2;
      shadowRx = 7.6;
      shadowAlpha = 82;
    } else if (frame === 5) {
      offY = -1.0;
      pose.stretch = true;
      shadowRx = 6.8;
      shadowAlpha = 78;
    } else {
      offY = 0;
    }
  }

  // DEATH ANIMATION (8 frames)
  if (state === 'death') {
    const flipLookX = dir === 'SW' || dir === 'NW';
    const staggerBack = (delta: number) => (dir === 'W' || flipLookX ? 16 + delta : 16 - delta);
    shadowGrid.ellipse(16, GROUND_Y, frame >= 3 ? 8.8 : 5.8, 2.1, [12, 14, 20, 95], true);

    if (frame === 0) {
      drawStandingMage(fg, base, staggerBack(0.5), BASE_CY + 0.8, { legL: -0.5 }, flipLookX);
    } else if (frame === 1) {
      drawStandingMage(fg, base, staggerBack(1.1), BASE_CY + 2.0, { legL: 0.5, legR: -0.5, hairBob: 0.6, hatSway: -0.6 }, flipLookX);
    } else if (frame === 2) {
      drawStandingMage(fg, base, staggerBack(2.0), BASE_CY + 3.8, { legL: 1, legR: -1, squash: true, hatSway: -0.8 }, flipLookX);
    } else if (frame === 3) {
      fg.ellipse(15.2, 25.0, 5.5, 2.5, p.purpleMid);
      fg.line(12.2, 25.2, 18.2, 25.2, p.creamLit);
      fg.ellipse(11.1, 24.1, 3.2, 2.6, p.hairLit);
      // Fallen purple witch hat + cream brim + orange band + dimmed lavender orb staff
      fg.ellipse(9.2, 25.2, 3.6, 1.5, p.creamLit);
      fg.ellipse(7.9, 24.2, 2.2, 1.8, p.purpleDark);
      fg.set(8.8, 24.7, p.goldLit);
      drawTwistedMageStaff(fg, 19.2, 25.7, 0.85, 0.45, 2.8, 2.2, 'lavender', false);
    } else if (frame === 4) {
      fg.ellipse(15.6, 26.1, 6.0, 2.1, p.purpleDark);
      fg.line(12.6, 26.2, 18.5, 26.2, p.creamMid);
      fg.ellipse(11.7, 25.2, 3.1, 2.3, p.hairMid);
      fg.ellipse(9.5, 25.9, 3.1, 1.25, p.purpleDark);
      fg.set(9.8, 25.7, p.goldDark);
      fg.line(18.5, 26.5, 22.0, 26.6, p.staffMid);
      fg.ellipse(22.4, 26.6, 0.9, 0.9, p.orbMid);
    } else if (frame === 5) {
      fg.ellipse(15.6, 26.5, 5.4, 1.9, p.purpleDark);
      fg.ellipse(12.4, 25.9, 2.3, 1.6, p.hairMid);
      fg.ellipse(15.6, 26.4, 2.6, 0.9, p.creamMid);
      fg.ellipse(21.6, 26.7, 0.75, 0.75, p.orbDark);
    } else if (frame === 6) {
      fg.ellipse(15.6, 26.8, 4.7, 1.7, p.purpleDeep);
      fg.ellipse(13.0, 26.1, 2.1, 1.4, p.hairDark);
    } else {
      fg.ellipse(15.6, 27.0, 4.0, 1.5, p.purpleDeep);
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
    const gy = Math.max(1, BASE_CY + dy - 13.8);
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
