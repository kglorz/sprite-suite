/**
 * Procedural 8-Directional Mage (AoE Controller) Pixel Art Sprite Engine (100x100 Native + 8-Frame System)
 * Calibrated strictly to the Royal Knight's 100x100 chibi pixel art style, proportions,
 * #161922 outer outline, value-ramp shading, shared lift/float/drop/move mechanics, and ground shadow.
 *
 * Character Spec (AoE Controller):
 * - Big purple witch hat with a cream brim edge and an orange-brown band with a square gold buckle
 * - Long wavy red hair cascading over purple collar, cape & shoulders
 * - Purple robe & purple cape with cream trim, purple collar, brown belt, slim brown boots
 * - Prop: twisted wooden staff topped with a lavender orb
 * - Idle: staff held upright, orb glowing softly, witch hat tip swaying
 * - Attack: staff flick that launches a small fire bolt (bolt not drawn)
 * - Super (Glacial Nova): raises the staff high, orb turns frost blue, slams staff down; cold mist around character
 * - Passive (Fiery Cascade): orb wrapped in orange flames, fiery embers cascade backward like a trail, unique flicker per frame
 */

import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, PixelGrid, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import { drawMageGlacialMist, mirrorCanvasX } from './spriteVfx';

const MAGE_PAL = {
  outline: hex('#161922'),
  // Long wavy red hair
  hairHi: hex('#fca5a5'),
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
  lit = true
) {
  const p = MAGE_PAL;
  const dx = tipX - rootX;
  const dy = tipY - rootY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.max(8, Math.ceil(len * 1.6));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const hw = halfWidthPx * (1 - t * 0.72);
    const wave = Math.sin(t * Math.PI * 2.1 + wavePhase) * waveAmp * Math.sin(t * Math.PI);
    const cx = rootX + dx * t + nx * wave;
    const cy = rootY + dy * t + ny * wave;
    const wSteps = Math.max(1, Math.ceil(hw * 2.1));
    for (let j = -wSteps; j <= wSteps; j++) {
      const u = j / wSteps;
      const px = Math.round(cx + nx * u * hw);
      const py = Math.round(cy + ny * u * hw);
      const col =
        t < 0.14
          ? p.hairDark
          : Math.abs(u) < 0.34 && lit
          ? p.hairHi
          : lit
          ? p.hairLit
          : p.hairMid;
      g.set(px, py, col);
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
    const steps = Math.max(4, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 0.95));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const r = (r0 + (r1 - r0) * t) * scaleR;
      const shOff = thickMode === 'grab' ? 0.4 : 0.25;
      g.ellipse(cx + shOff, cy + shOff, r + 0.14, r + 0.14, sleeveDark);
      g.ellipse(cx, cy, r, r, sleeveMid);
      if (hasCuff && t >= 0.72 && t <= 0.88) {
        g.ellipse(cx, cy, r * 0.96, r * 0.96, shaded ? p.creamMid : p.creamLit);
      } else if (!shaded) {
        g.set(cx - 0.3 * scaleR, cy - 0.3 * scaleR, sleeveLit);
      }
    }
  };

  drawSeg(sx0, sy0, ex0, ey0, 1.25, 1.2, false);
  drawSeg(ex0, ey0, hx0, hy0, 1.2, 1.05, true);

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

  // Twisted wooden staff running from bottom tip past hand up to cradle prongs
  const botX = handX - ux * belowLen;
  const botY = handY - uy * belowLen;
  const topX = handX + ux * aboveLen;
  const topY = handY + uy * aboveLen;

  const totalLen = aboveLen + belowLen;
  const steps = Math.max(12, Math.ceil(totalLen * 3.4));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const twist = Math.sin(t * Math.PI * 2.4) * 0.42;
    const sx = botX + (topX - botX) * t + px * twist;
    const sy = botY + (topY - botY) * t + py * twist;
    const sxp = fg.sx(sx);
    const syp = fg.sy(sy);
    const r = t > 0.88 ? 1.35 : 1.1;
    g.ellipse(sxp + 0.25, syp + 0.25, r, r, p.staffDark);
    g.ellipse(sxp, syp, r * 0.85, r * 0.85, shaded ? p.staffDark : p.staffMid);
    if (!shaded && i % 2 === 0) {
      g.set(sxp - 0.35, syp - 0.25, p.staffLit);
    }
  }

  // Forked wooden cradle prongs clutching the orb at staff head
  const orbX = topX + ux * 1.15;
  const orbY = topY + uy * 1.15;
  fg.line(topX - px * 0.35, topY - py * 0.35, orbX - px * 1.1 + ux * 0.2, orbY - py * 1.1 + uy * 0.2, p.staffDark);
  fg.line(topX + px * 0.35, topY + py * 0.35, orbX + px * 1.1 + ux * 0.2, orbY + py * 1.1 + uy * 0.2, p.staffMid);

  // Orb palette (lavender default, frost blue for Glacial Nova, fiery orange for Fiery Cascade)
  const cDark = orbMode === 'frost' ? p.frostDark : orbMode === 'fire' ? p.fireDark : p.orbDark;
  const cMid = orbMode === 'frost' ? p.frostMid : orbMode === 'fire' ? p.fireMid : p.orbMid;
  const cLit = orbMode === 'frost' ? p.frostLit : orbMode === 'fire' ? p.fireLit : p.orbLit;
  const cHi = orbMode === 'frost' ? p.frostHi : orbMode === 'fire' ? p.fireHi : p.orbHi;

  const ox = fg.sx(orbX);
  const oy = fg.sy(orbY);
  const orbR = orbMode === 'lavender' ? 4.35 : 4.7;
  g.ellipse(ox, oy, orbR, orbR, cDark);
  g.ellipse(ox - 0.35, oy - 0.35, orbR * 0.82, orbR * 0.82, cMid);
  g.ellipse(ox - 0.75, oy - 0.85, orbR * 0.56, orbR * 0.56, cLit);
  g.ellipse(ox - 1.1, oy - 1.2, orbR * 0.32, orbR * 0.32, cHi);
  g.set(ox - 1.35, oy - 1.45, p.orbCore);

  return { orbX, orbY };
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
  const brimY = fg.sy(hy - 1.65);
  const brimX = fg.sx(hx + (base === 'E' ? 0.25 : base === 'W' ? -0.25 : base === 'SE' || base === 'NE' ? 0.2 * fSign : 0));

  const brimRx = base === 'E' || base === 'W' ? 16.5 : base === 'SE' || base === 'NE' ? 17.5 : 18.2;
  const brimRy = base === 'N' || base === 'S' ? 5.1 : 5.4;

  // Big purple witch hat brim + distinct cream brim edge
  g.ellipse(brimX, brimY + 0.5, brimRx + 0.8, brimRy + 0.8, p.creamDark);
  g.ellipse(brimX, brimY + 0.15, brimRx + 0.5, brimRy + 0.5, p.creamLit);
  g.ellipse(brimX, brimY - 0.15, brimRx - 0.9, brimRy - 0.95, p.purpleDark);
  g.ellipse(brimX - 0.5, brimY - 0.45, brimRx - 2.3, brimRy - 1.45, p.purpleMid);

  // Tall curved purple witch hat cone with swaying tip
  const tipLeanBase =
    base === 'S'
      ? -6.0
      : base === 'N'
      ? 5.8
      : base === 'E'
      ? -8.0
      : base === 'W'
      ? 8.0
      : base === 'SE'
      ? -7.2 * fSign
      : -6.5 * fSign;
  const tipX = brimX + tipLeanBase + hatSway * 3.8;
  const tipY = brimY - 21.0 + Math.abs(hatSway) * 1.4;
  const midX = brimX + tipLeanBase * 0.22 + hatSway * 1.4;
  const midY = brimY - 12.2;

  const coneSteps = 22;
  for (let i = 0; i <= coneSteps; i++) {
    const t = i / coneSteps;
    const mt = 1 - t;
    const cx = mt * mt * brimX + 2 * mt * t * midX + t * t * tipX;
    const cy = mt * mt * (brimY - 1.8) + 2 * mt * t * midY + t * t * tipY;
    const rx = Math.max(0.85, 10.6 * (1 - t * 0.92));
    const ry = Math.max(0.75, 4.0 * (1 - t * 0.82));

    // Orange-brown hat band around lower cone (t = 0.08..0.24)
    const isBand = t >= 0.08 && t <= 0.25;
    if (isBand) {
      g.ellipse(cx, cy + 0.3, rx + 0.2, ry * 0.95, p.bandDark);
      g.ellipse(cx, cy, rx, ry * 0.88, p.bandMid);
      g.ellipse(cx - rx * 0.2, cy - 0.25, rx * 0.52, ry * 0.5, p.bandLit);
    } else {
      g.ellipse(cx, cy + 0.35, rx, ry, p.purpleDark);
      g.ellipse(cx, cy, rx * 0.88, ry * 0.85, p.purpleMid);
      if (t < 0.85) {
        g.ellipse(cx - rx * 0.22, cy - 0.3, rx * 0.48, ry * 0.48, p.purpleLit);
      }
      if (t > 0.25 && t < 0.72) {
        g.set(cx - rx * 0.28, cy - 0.5, p.purpleHi);
      }
    }
  }

  // Sharp curved tip point
  g.ellipse(tipX, tipY, 1.35, 1.15, p.purpleDark);
  g.set(tipX - 0.3, tipY - 0.3, p.purpleLit);

  // Crisp square gold buckle centered on the orange-brown hat band (visible on front & side views)
  if (base !== 'N') {
    const bkX =
      base === 'S'
        ? brimX
        : base === 'E'
        ? brimX + 5.8
        : base === 'W'
        ? brimX - 5.8
        : base === 'SE'
        ? brimX + 3.6 * fSign
        : brimX + 4.4 * fSign;
    const bkY = brimY - 4.8;
    const bw = base === 'E' || base === 'W' ? 3.2 : 4.6;
    const bh = 4.2;
    g.rect(bkX - bw / 2, bkY - bh / 2, bw, bh, p.goldDark);
    g.rect(bkX - bw / 2 + 0.5, bkY - bh / 2 + 0.4, bw - 1.0, bh - 0.9, p.goldLit);
    // Inner square cutout showing orange-brown band inside buckle
    if (bw >= 4.0) {
      g.rect(bkX - 0.9, bkY - 0.9, 1.8, 1.8, p.bandDark);
    }
    g.set(bkX - bw / 2 + 0.7, bkY - bh / 2 + 0.5, p.goldHi);
  }
}

function drawBackHairAndCape(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  cy: number,
  cloakShift: number,
  hairBob: number,
  flipLookX: boolean
) {
  const p = MAGE_PAL;
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const bob = hairBob * 1.4;

  // Flowing purple cape behind torso with cream trim edge
  if (base === 'E') {
    fg.rect(bx - 4.9 - cloakShift, cy - 1.4, 4.0 + cloakShift, 5.2, p.purpleDeep);
    fg.rect(bx - 4.3 - cloakShift, cy - 1.4, 3.2 + cloakShift, 4.4, p.purpleDark);
    fg.line(bx - 4.7 - cloakShift, cy + 3.5, bx - 1.2, cy + 3.5, p.creamLit);
    drawWavyRedHairLock(g, fg.sx(bx - 1.6), fg.sy(cy - 3.6), fg.sx(bx - 3.6 - cloakShift * 0.4), fg.sy(cy + 2.4 + bob * 0.4), 2.5, 1.8, 0.3, true);
  } else if (base === 'W') {
    fg.rect(bx + 0.9, cy - 1.4, 4.0 + cloakShift, 5.2, p.purpleDeep);
    fg.rect(bx + 1.1, cy - 1.4, 3.2 + cloakShift, 4.4, p.purpleDark);
    fg.line(bx + 1.2, cy + 3.5, bx + 4.7 + cloakShift, cy + 3.5, p.creamLit);
    drawWavyRedHairLock(g, fg.sx(bx + 1.6), fg.sy(cy - 3.6), fg.sx(bx + 3.6 + cloakShift * 0.4), fg.sy(cy + 2.4 + bob * 0.4), 2.5, 1.8, 0.3, true);
  } else if (base === 'SE') {
    const xPos = flipLookX ? bx + 1.6 : bx - 4.6 - cloakShift;
    fg.rect(xPos, cy - 1.4, 3.1 + cloakShift, 5.1, p.purpleDeep);
    fg.rect(xPos + (flipLookX ? 0 : 0.4), cy - 1.4, 2.4 + cloakShift, 4.3, p.purpleDark);
    fg.line(xPos, cy + 3.4, xPos + 2.9 + cloakShift, cy + 3.4, p.creamLit);
    drawWavyRedHairLock(
      g,
      fg.sx(bx - 2.4 * fSign),
      fg.sy(cy - 3.5),
      fg.sx(bx - 3.6 * fSign),
      fg.sy(cy + 2.2 + bob * 0.4),
      2.3,
      1.6,
      0.5,
      true
    );
  } else if (base === 'S') {
    // Purple cape peeking cleanly left & right behind robe hips with cream edge
    fg.rect(bx - 5.4, cy - 1.4, 2.4, 5.0, p.purpleDeep);
    fg.rect(bx + 3.0, cy - 1.4, 2.4, 5.0, p.purpleDeep);
    fg.line(bx - 5.2, cy + 3.3, bx - 3.4, cy + 3.3, p.creamMid);
    fg.line(bx + 3.4, cy + 3.3, bx + 5.2, cy + 3.3, p.creamMid);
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
  const bob = hairBob * 1.7;
  const surprised = opts.faceMood === 'surprised' || opts.faceMood === 'scared';

  if (base === 'S') {
    // Long wavy red hair framing left & right behind/beside face down past shoulders
    drawWavyRedHairLock(g, hpx - 7.0, hpy - 2.0, hpx - 10.2, hpy + 14.5 + bob, 2.8, 2.2, 0.2, false);
    drawWavyRedHairLock(g, hpx + 7.0, hpy - 2.0, hpx + 10.2, hpy + 14.5 + bob, 2.8, 2.2, 1.8, false);
    drawWavyRedHairLock(g, hpx - 6.6, hpy - 1.0, hpx - 9.0, hpy + 11.2 + bob, 2.3, 1.8, 0.9, true);
    drawWavyRedHairLock(g, hpx + 6.6, hpy - 1.0, hpx + 9.0, hpy + 11.2 + bob, 2.3, 1.8, 2.5, true);

    // Sculpted hair crown (flatter sides, less balloon-round)
    g.squircle(hpx, hpy - 2.0, 9.8, 7.6, p.hairMid, 2.9);
    g.squircle(hpx, hpy - 3.3, 8.6, 5.6, p.hairLit, 2.8);

    // Sculpted fair face with defined cheek planes & tapered chin
    g.taperedJaw(hpx, hpy - 2.4, 7.4, 3.6, 8.8, p.skinMid);
    g.taperedJaw(hpx, hpy - 2.2, 6.9, 3.2, 8.2, p.skinLit);
    g.taperedJaw(hpx, hpy + 0.2, 5.4, 2.6, 5.1, p.skinHi);

    // Expressive violet mage eyes + brows
    const eyeY = hpy + 1.5;
    const eyeH = surprised ? 4 : 3;
    g.line(hpx - 5, eyeY - 2, hpx - 2, eyeY - 2, p.hairDark);
    g.line(hpx + 2, eyeY - 2, hpx + 5, eyeY - 2, p.hairDark);
    g.rect(hpx - 5, eyeY - 1, 3, eyeH, p.eyeWhite);
    g.rect(hpx - 4, eyeY - 1, 2, eyeH, p.eyeIris);
    g.set(hpx - 3, eyeY, p.eyeDark);
    g.set(hpx - 4, eyeY - 1, p.eyeWhite);

    g.rect(hpx + 2, eyeY - 1, 3, eyeH, p.eyeWhite);
    g.rect(hpx + 2, eyeY - 1, 2, eyeH, p.eyeIris);
    g.set(hpx + 3, eyeY, p.eyeDark);
    g.set(hpx + 2, eyeY - 1, p.eyeWhite);

    // Subtle cheek blush & mouth
    g.set(hpx - 5, eyeY + 3, p.skinMid);
    g.set(hpx + 5, eyeY + 3, p.skinMid);
    if (surprised) {
      g.ellipse(hpx, hpy + 5.1, 1.3, 1.4, p.skinDark);
    } else {
      g.line(hpx - 1, hpy + 5.0, hpx + 1, hpy + 5.0, p.skinDark);
    }

    // Swept red bangs & front wavy cheek locks
    drawWavyRedHairLock(g, hpx - 6.2, hpy - 4.4, hpx - 7.8, hpy + 6.4, 1.9, 1.1, 0.4, true);
    drawWavyRedHairLock(g, hpx + 6.2, hpy - 4.4, hpx + 7.8, hpy + 6.4, 1.9, 1.1, 2.0, true);
    drawWavyRedHairLock(g, hpx - 3.4, hpy - 5.2, hpx - 5.0, hpy - 0.4, 1.8, 0.7, 0.1, true);
    drawWavyRedHairLock(g, hpx + 1.8, hpy - 5.2, hpx + 4.2, hpy - 0.5, 1.8, 0.7, 1.2, true);
  } else if (base === 'SE') {
    const backDir = -fSign;
    drawWavyRedHairLock(g, hpx + backDir * 3.2, hpy - 1.8, hpx + backDir * 9.0, hpy + 14.0 + bob, 3.0, 2.2, 0.6, false);
    drawWavyRedHairLock(g, hpx + backDir * 2.3, hpy - 1.5, hpx + backDir * 6.8, hpy + 15.2 + bob, 2.6, 2.0, 2.2, true);

    g.squircle(hpx - 0.5 * fSign, hpy - 2.0, 9.4, 7.6, p.hairMid, 2.9);
    g.squircle(hpx - 0.3 * fSign, hpy - 3.3, 8.2, 5.6, p.hairLit, 2.8);

    const fCx = hpx + 2.8 * fSign;
    g.taperedJaw(fCx + 0.4 * fSign, hpy - 2.2, 6.4, 3.0, 8.6, p.skinMid);
    g.taperedJaw(fCx + 0.5 * fSign, hpy - 2.0, 5.9, 2.6, 8.0, p.skinLit);
    g.taperedJaw(fCx + 0.7 * fSign, hpy + 0.2, 4.4, 2.0, 4.8, p.skinHi);

    const eyeY = hpy + 1.4;
    const eyeH = surprised ? 4 : 3;
    const nearEyeX = fCx + 2.3 * fSign;
    const farEyeX = fCx - 2.9 * fSign;
    g.line(nearEyeX - 1.4, eyeY - 2, nearEyeX + 1.4, eyeY - 2, p.hairDark);
    g.line(farEyeX - 1.4, eyeY - 2, farEyeX + 1.4, eyeY - 2, p.hairDark);
    g.rect(nearEyeX - 1.4, eyeY - 1, 2.8, eyeH, p.eyeWhite);
    g.rect(nearEyeX - (flipLookX ? 1.4 : 0), eyeY - 1, 1.6, eyeH, p.eyeIris);
    g.set(nearEyeX - (flipLookX ? 0.9 : -0.4), eyeY - 1, p.eyeWhite);
    g.rect(farEyeX - 1.4, eyeY - 1, 2.8, eyeH, p.eyeWhite);
    g.rect(farEyeX - (flipLookX ? 1.4 : 0), eyeY - 1, 1.6, eyeH, p.eyeIris);
    g.set(farEyeX - (flipLookX ? 0.9 : -0.4), eyeY - 1, p.eyeWhite);

    if (surprised) {
      g.ellipse(fCx + 1.1 * fSign, hpy + 5.0, 1.1, 1.3, p.skinDark);
    } else {
      g.line(fCx + 0.2 * fSign, hpy + 4.9, fCx + 1.7 * fSign, hpy + 4.9, p.skinDark);
    }

    drawWavyRedHairLock(g, hpx - 3.3 * fSign, hpy - 4.2, hpx - 4.9 * fSign, hpy + 9.4 + bob * 0.5, 2.1, 1.4, 0.9, true);
    drawWavyRedHairLock(g, fCx - 1.4 * fSign, hpy - 5.2, fCx - 3.0 * fSign, hpy - 0.3, 1.8, 0.7, 0.3, true);
  } else if (base === 'E' || base === 'W') {
    const pDir = base === 'E' ? 1 : -1;
    drawWavyRedHairLock(g, hpx - 2.6 * pDir, hpy - 2.0, hpx - 7.8 * pDir, hpy + 14.5 + bob, 3.0, 2.3, 0.4, false);
    drawWavyRedHairLock(g, hpx - 1.7 * pDir, hpy - 1.5, hpx - 5.4 * pDir, hpy + 15.0 + bob, 2.5, 1.9, 2.0, true);

    g.squircle(hpx - 1.2 * pDir, hpy - 2.0, 8.8, 7.4, p.hairMid, 2.9);
    g.squircle(hpx - 0.8 * pDir, hpy - 3.3, 7.6, 5.5, p.hairLit, 2.8);

    const fCx = hpx + 4.7 * pDir;
    g.taperedJaw(fCx - 0.6 * pDir, hpy - 2.2, 4.9, 2.3, 8.4, p.skinMid);
    g.taperedJaw(fCx - 0.6 * pDir, hpy - 2.0, 4.5, 2.0, 7.9, p.skinLit);

    const eyeY = hpy + 1.4;
    const eyeX = fCx + 0.3 * pDir;
    g.line(eyeX - 1.3, eyeY - 2, eyeX + 1.3, eyeY - 2, p.hairDark);
    g.rect(eyeX - 1.3, eyeY - 1, 2.6, surprised ? 4 : 3, p.eyeWhite);
    g.rect(eyeX + (pDir > 0 ? -0.1 : -1.2), eyeY - 1, 1.4, surprised ? 4 : 3, p.eyeIris);
    g.set(eyeX + (pDir > 0 ? 0 : -0.9), eyeY - 1, p.eyeWhite);

    drawWavyRedHairLock(g, hpx - 1.0 * pDir, hpy - 4.0, hpx - 2.2 * pDir, hpy + 7.2, 2.0, 1.2, 0.7, true);
  } else if (base === 'NE') {
    const backDir = -fSign;
    g.squircle(hpx - 0.4 * fSign, hpy - 1.9, 9.6, 7.7, p.hairMid, 2.9);
    g.squircle(hpx - 0.5 * fSign, hpy - 3.3, 8.2, 5.7, p.hairLit, 2.8);
    drawWavyRedHairLock(g, hpx + backDir * 2.4, hpy - 1.8, hpx + backDir * 7.5, hpy + 14.8 + bob, 3.1, 2.3, 0.3, false);
    drawWavyRedHairLock(g, hpx, hpy - 1.8, hpx + backDir * 2.8, hpy + 16.0 + bob, 3.4, 2.2, 1.6, true);
    drawWavyRedHairLock(g, hpx - backDir * 3.5, hpy - 1.5, hpx - backDir * 4.9, hpy + 12.2 + bob, 2.5, 1.8, 2.8, false);
  } else {
    g.squircle(hpx, hpy - 1.9, 10.2, 7.8, p.hairMid, 2.9);
    g.squircle(hpx, hpy - 3.3, 8.8, 5.8, p.hairLit, 2.8);
    drawWavyRedHairLock(g, hpx - 5.2, hpy - 1.8, hpx - 7.1, hpy + 14.5 + bob, 3.0, 2.1, 0.2, false);
    drawWavyRedHairLock(g, hpx - 1.5, hpy - 1.8, hpx - 2.3, hpy + 16.2 + bob, 3.4, 2.3, 1.5, true);
    drawWavyRedHairLock(g, hpx + 2.1, hpy - 1.8, hpx + 2.7, hpy + 16.0 + bob, 3.3, 2.2, 2.9, true);
    drawWavyRedHairLock(g, hpx + 5.3, hpy - 1.8, hpx + 7.2, hpy + 14.2 + bob, 2.9, 2.1, 4.1, false);
  }

  // Big purple witch hat on top of head with cream brim edge & orange-brown band + gold buckle
  drawWitchHat(fg, base, hx, hy + hTilt, hatSway, flipLookX);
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
      ? bx + 4.9
      : base === 'N'
      ? bx - 4.9
      : base === 'E'
      ? bx + 3.4
      : base === 'W'
      ? bx - 3.4
      : bx + 4.5 * fSign;
  const freeHxBase =
    base === 'S'
      ? bx - 4.7
      : base === 'N'
      ? bx + 4.7
      : base === 'E'
      ? bx - 2.6
      : base === 'W'
      ? bx + 2.6
      : bx - 4.0 * fSign;

  const isNorth = base === 'N' || base === 'NE';

  if (mode === 'novaRaise' || mode === 'novaHold') {
    // Glacial Nova frames 0-3: raises the twisted staff high overhead!
    const liftY = mode === 'novaHold' ? torsoY - 5.4 : torsoY - 4.1;
    const raiseHx =
      base === 'S'
        ? bx + 3.2
        : base === 'N'
        ? bx - 3.2
        : base === 'E'
        ? bx + 2.2
        : base === 'W'
        ? bx - 2.2
        : bx + 3.0 * fSign;
    return {
      staffHx: raiseHx,
      staffHy: liftY,
      dirX: base === 'E' ? 0.12 : base === 'W' ? -0.12 : 0.05 * fSign,
      dirY: -1.0,
      aboveLen: 4.9,
      belowLen: 5.5,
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
        ? bx + 4.2
        : base === 'N'
        ? bx - 4.2
        : base === 'E'
        ? bx + 4.4
        : base === 'W'
        ? bx - 4.4
        : bx + 4.8 * fSign;
    return {
      staffHx: slamX,
      staffHy: torsoY + 1.8,
      dirX: base === 'E' ? 0.22 : base === 'W' ? -0.22 : 0.14 * fSign,
      dirY: -0.98,
      aboveLen: 6.2,
      belowLen: 4.5,
      freeHx: freeHxBase,
      freeHy: torsoY + 1.4,
      staffBehind: isNorth,
      freeBehind: isNorth,
    };
  }

  if (mode === 'flickWindup') {
    return {
      staffHx: staffHxBase - fwdX * 0.9,
      staffHy: torsoY + 0.1,
      dirX: -fwdX * 0.35 + (base === 'S' ? 0.2 : base === 'N' ? -0.2 : 0),
      dirY: -0.94,
      aboveLen: 5.8,
      belowLen: 4.8,
      freeHx: freeHxBase,
      freeHy: torsoY + 1.2,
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
      staffHx: staffHxBase + fwdX * 1.4,
      staffHy: torsoY + 0.4 + fwdY * 0.5,
      dirX: flickDx,
      dirY: flickDy,
      aboveLen: 6.1,
      belowLen: 4.6,
      freeHx: freeHxBase - fwdX * 0.4,
      freeHy: torsoY + 1.4,
      staffBehind: isNorth,
      freeBehind: isNorth,
    };
  }

  if (mode === 'flickRecover') {
    return {
      staffHx: staffHxBase + fwdX * 0.5,
      staffHy: torsoY + 0.8,
      dirX: fwdX * 0.35,
      dirY: -0.93,
      aboveLen: 5.8,
      belowLen: 4.8,
      freeHx: freeHxBase,
      freeHy: torsoY + 1.4,
      staffBehind: isNorth,
      freeBehind: isNorth,
    };
  }

  if (mode === 'cascade') {
    // Fiery Cascade: staff braced slightly forward so orange flames & embers trail backward off orb
    const leanX =
      base === 'S'
        ? 0.18
        : base === 'N'
        ? -0.18
        : base === 'E'
        ? 0.42
        : base === 'W'
        ? -0.42
        : 0.36 * fSign;
    return {
      staffHx: staffHxBase + (base === 'E' ? 0.8 : base === 'W' ? -0.8 : 0.4 * fSign),
      staffHy: torsoY + 0.7,
      dirX: leanX,
      dirY: -0.92,
      aboveLen: 6.2,
      belowLen: 4.6,
      freeHx: freeHxBase,
      freeHy: torsoY + 1.0,
      staffBehind: isNorth,
      freeBehind: isNorth,
    };
  }

  // Default upright idle/move stance: staff held upright beside Mage
  return {
    staffHx: staffHxBase,
    staffHy: torsoY + 1.1,
    dirX: base === 'S' ? 0.08 : base === 'N' ? -0.08 : base === 'E' ? 0.14 : base === 'W' ? -0.14 : 0.12 * fSign,
    dirY: -0.99,
    aboveLen: 6.1,
    belowLen: 4.9,
    freeHx: freeHxBase,
    freeHy: torsoY + 1.5,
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
  const legTopY = torsoY + 2.4;
  const orbMode: OrbMode = opts.orbMode ?? 'lavender';

  const staffPose = getMageStaffPose(base, bx, torsoY, opts, flipLookX);
  const shLeftX = base === 'E' || base === 'W' ? bx - 0.5 : bx - 3.6;
  const shRightX = base === 'E' || base === 'W' ? bx + 0.5 : bx + 3.6;
  const shY = torsoY - 1.0;

  const staffIsViewerLeft = staffPose.staffHx <= bx;
  const staffShX = staffIsViewerLeft ? shLeftX : shRightX;
  const freeShX = staffIsViewerLeft ? shRightX : shLeftX;

  const isNorthView = base === 'N' || base === 'NE';
  const outSign = base === 'E' ? 1 : base === 'W' ? -1 : leftOnViewerLeft ? 1 : -1;
  const grabOffShX =
    base === 'E' ? bx + 0.5 : base === 'W' ? bx - 0.5 : leftOnViewerLeft ? bx + 3.6 : bx - 3.6;
  const grabOffHandX = grabOffShX + legSwing * 1.25 + outSign * 0.7;
  const grabOffHandY = cy + 3.8;
  const grabStaffHx = grabOffHandX + outSign * 0.2 + sw * 0.45;
  const grabStaffHy = grabOffHandY + 0.35;

  let trackedOrb: { orbX: number; orbY: number } = {
    orbX: staffPose.staffHx + staffPose.dirX * (staffPose.aboveLen + 1.15),
    orbY: staffPose.staffHy + staffPose.dirY * (staffPose.aboveLen + 1.15),
  };

  // 1. BACK CAPE & LONG WAVY RED HAIR TIPS BEHIND BODY
  drawBackHairAndCape(fg, base, bx, torsoY, cloakShift, hairBob, flipLookX);

  // 2. BACK-LAYER ARMS / TWISTED STAFF (drawn before feet & body in N/NE/NW)
  if (grab && isNorthView) {
    drawMageArm(fg, grabOffShX, shY, grabOffHandX, grabOffHandY, outSign * 0.35, true, 'dangle');
    trackedOrb = drawTwistedMageStaff(
      fg,
      grabStaffHx,
      grabStaffHy,
      outSign * 0.65 + sw * 0.45,
      0.76,
      5.2,
      3.8,
      orbMode,
      true
    );
  } else if (opts.armsUp && isNorthView) {
    drawMageArm(fg, bx - 3.6, shY, bx - 5.2, torsoY - 6.3, -0.5, true);
    drawMageArm(fg, bx + 3.6, shY, bx + 5.2, torsoY - 6.3, 0.5, true);
    trackedOrb = drawTwistedMageStaff(fg, bx + 5.2, torsoY - 6.3, 0.45, -0.88, 4.8, 4.2, orbMode, true);
  } else if (!grab && !opts.armsUp) {
    if (staffPose.staffBehind) {
      drawMageArm(fg, staffShX, shY, staffPose.staffHx, staffPose.staffHy, staffIsViewerLeft ? -0.45 : 0.45, true);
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
      drawMageArm(fg, freeShX, shY, staffPose.freeHx, staffPose.freeHy, staffIsViewerLeft ? 0.45 : -0.45, true);
    }
  }

  // 3. SLIM BROWN BOOTS PEEKING BELOW ROBE HEM
  if (opts.dangling) {
    const legEnd = grab ? 5 : 6;
    if (base === 'S' || base === 'N') {
      fg.rect(bx - 3 + legSwing, cy + 3.2, 2, legEnd - 2.3, p.bootCuff);
      fg.rect(bx - 3 + legSwing, cy + legEnd, 2, 1.4, p.bootDark);
      fg.rect(bx + 2 + legSwing, cy + 3.2, 2, legEnd - 2.3, p.bootCuff);
      fg.rect(bx + 2 + legSwing, cy + legEnd, 2, 1.4, p.bootDark);
    } else if (base === 'W') {
      fg.rect(bx + legSwing, cy + 3.2, 2, legEnd - 2.3, p.bootDark);
      fg.rect(bx + legSwing, cy + legEnd, 2, 1.4, p.bootDark);
      fg.rect(bx - 3 + legSwing, cy + 3.2, 2, legEnd - 2.3, p.bootCuff);
      fg.rect(bx - 3 + legSwing, cy + legEnd, 2, 1.4, p.bootMid);
    } else {
      fg.rect(bx - 2 + legSwing, cy + 3.2, 2, legEnd - 2.3, p.bootDark);
      fg.rect(bx - 2 + legSwing, cy + legEnd, 2, 1.4, p.bootDark);
      fg.rect(bx + 1 + legSwing, cy + 3.2, 2, legEnd - 2.3, p.bootCuff);
      fg.rect(bx + 1 + legSwing, cy + legEnd, 2, 1.4, p.bootMid);
    }
  } else if (opts.squash) {
    fg.rect(bx - 3.4, legTopY + 0.8, 2, 0.7, p.bootCuff);
    fg.rect(bx - 3.4, legTopY + 1.4, 2, 1.3, p.bootMid);
    fg.rect(bx + 1.7, legTopY + 0.8, 2, 0.7, p.bootCuff);
    fg.rect(bx + 1.7, legTopY + 1.4, 2, 1.3, p.bootDark);
  } else if (base === 'S' || base === 'N') {
    const lFootY = Math.min(26.5, legTopY + 2.8 + Math.min(0, legL));
    const rFootY = Math.min(26.5, legTopY + 2.8 + Math.min(0, legR));
    fg.rect(bx - 3, lFootY - 1.1, 2, 0.7, p.bootCuff);
    fg.rect(bx - 3, lFootY - 0.5, 2, 1.3, p.bootMid);
    fg.rect(bx + 2, rFootY - 1.1, 2, 0.7, p.bootCuff);
    fg.rect(bx + 2, rFootY - 0.5, 2, 1.3, p.bootDark);
  } else if (base === 'W') {
    const lx = bx - 3 + legL;
    const rx = bx + legR;
    fg.rect(rx, legTopY + 1.6, 2, 1.3, p.bootDark);
    fg.rect(lx, legTopY + 1.1, 2, 0.6, p.bootCuff);
    fg.rect(lx, legTopY + 1.6, 2, 1.3, p.bootMid);
    fg.set(lx - 0.6, legTopY + 2.4, p.bootLit);
  } else {
    const lx = bx - 2 + legL;
    const rx = bx + 1 + legR;
    fg.rect(lx, legTopY + 1.6, 2, 1.3, p.bootDark);
    fg.rect(rx, legTopY + 1.1, 2, 0.6, p.bootCuff);
    fg.rect(rx, legTopY + 1.6, 2, 1.3, p.bootMid);
    fg.set(rx + 1.6, legTopY + 2.4, p.bootLit);
  }

  // 4. PURPLE ROBE WITH CREAM TRIM, BROWN BELT & PURPLE COLLAR
  const robeH = opts.squash ? 3.0 : opts.stretch ? 3.8 : 3.5;
  if (base === 'S' || base === 'N') {
    const robeW = opts.squash ? 5.2 : 4.7;
    fg.ellipse(bx, torsoY + 1.0, robeW, robeH, p.purpleDark);
    fg.ellipse(bx, torsoY + 0.5, robeW - 0.4, robeH - 0.25, p.purpleMid);
    fg.ellipse(bx - 0.5, torsoY - 0.3, robeW - 1.5, robeH - 1.3, p.purpleLit);
    // Cream bottom robe trim
    fg.line(bx - robeW + 0.8, torsoY + 3.6, bx + robeW - 0.8, torsoY + 3.6, p.creamLit);
    if (base === 'S') {
      // Cream vertical front robe lapel & center trim
      fg.line(bx - 0.3, torsoY - 1.4, bx - 0.3, torsoY + 3.5, p.creamHi);
      fg.line(bx + 0.3, torsoY - 1.4, bx + 0.3, torsoY + 3.5, p.creamMid);
    }
    // Brown belt over purple robe
    fg.rect(bx - 4.1, torsoY + 1.0, 8.2, 0.9, p.beltLit);
    fg.line(bx - 3.9, torsoY + 1.7, bx + 3.9, torsoY + 1.7, p.beltDark);
    if (base === 'S') {
      fg.rect(bx - 0.7, torsoY + 1.05, 1.4, 0.85, p.beltDark);
    }
  } else if (base === 'SE' || base === 'NE') {
    const fSign = flipLookX ? -1 : 1;
    fg.ellipse(bx, torsoY + 1.0, 4.4, robeH, p.purpleDark);
    fg.ellipse(bx + 0.3 * fSign, torsoY + 0.5, 4.0, robeH - 0.25, p.purpleMid);
    fg.ellipse(bx - 0.2 * fSign, torsoY - 0.3, 2.8, 2.0, p.purpleLit);
    fg.line(bx - 3.6, torsoY + 3.6, bx + 3.6, torsoY + 3.6, p.creamLit);
    if (base === 'SE') {
      fg.line(bx + 1.3 * fSign, torsoY - 1.3, bx + 1.5 * fSign, torsoY + 3.5, p.creamHi);
    }
    fg.rect(bx - 3.7, torsoY + 1.0, 7.4, 0.9, p.beltLit);
    fg.line(bx - 3.5, torsoY + 1.7, bx + 3.5, torsoY + 1.7, p.beltDark);
  } else {
    const pDir = base === 'E' ? 1 : -1;
    fg.ellipse(bx, torsoY + 1.0, 3.8, robeH, p.purpleDark);
    fg.ellipse(bx + 0.3 * pDir, torsoY + 0.5, 3.4, robeH - 0.25, p.purpleMid);
    fg.ellipse(bx + 0.2 * pDir, torsoY - 0.3, 2.4, 2.0, p.purpleLit);
    fg.line(bx - 3.1, torsoY + 3.6, bx + 3.1, torsoY + 3.6, p.creamLit);
    if (base === 'E' || base === 'W') {
      fg.line(bx + 2.4 * pDir, torsoY - 1.2, bx + 2.6 * pDir, torsoY + 3.5, p.creamHi);
    }
    fg.rect(bx - 3.2, torsoY + 1.0, 6.4, 0.9, p.beltLit);
    fg.line(bx - 3.0, torsoY + 1.7, bx + 3.0, torsoY + 1.7, p.beltDark);
  }

  // N / NE back purple cape with crisp cream trim edge
  if (base === 'N' || base === 'NE') {
    const cw = base === 'N' ? 4.6 : 4.2;
    fg.ellipse(bx, torsoY + 0.7 + hairBob * 0.15, cw, 3.1, p.purpleDark);
    fg.ellipse(bx, torsoY + 0.2, cw - 0.6, 2.4, p.purpleMid);
    fg.grid.line(
      fg.sx(bx - cw + 0.9),
      fg.sy(torsoY + 3.45),
      fg.sx(bx + cw - 0.9),
      fg.sy(torsoY + 3.45),
      p.creamLit
    );
  }

  // Regal purple collar around neck & shoulders
  const collarY = torsoY - 1.85 + stretchOffset * 0.45;
  fg.ellipse(bx, collarY, base === 'E' || base === 'W' ? 3.7 : 4.5, 1.25, p.purpleDeep);
  fg.ellipse(bx, collarY - 0.15, base === 'E' || base === 'W' ? 3.1 : 3.8, 0.85, p.purpleLit);
  fg.line(bx - 2.4, collarY - 0.55, bx + 2.4, collarY - 0.55, p.purpleHi);

  // 5. LONG WAVY RED HAIR + FACE + BIG PURPLE WITCH HAT WITH CREAM BRIM, ORANGE-BROWN BAND & GOLD BUCKLE
  const headY = torsoY - 5.1 + stretchOffset + headDrop;
  const hTilt = opts.faceMood === 'surprised' || opts.faceMood === 'scared' ? -1 : drooping ? 1 : 0;
  drawMageHead(fg, base, bx, headY, hTilt, hairBob, hatSway, opts, flipLookX);

  // 6. FOREGROUND ARMS & TWISTED WOODEN STAFF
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
      base === 'E' ? bx - 0.5 : base === 'W' ? bx + 0.5 : leftOnViewerLeft ? bx - 3.6 : bx + 3.6;
    drawMageArm(fg, grabShoulderX, shY - 0.5, handX, handY, 0, base === 'E', 'grab');

    if (!isNorthView) {
      drawMageArm(fg, grabOffShX, shY, grabOffHandX, grabOffHandY, outSign * 0.35, false, 'dangle');
      trackedOrb = drawTwistedMageStaff(
        fg,
        grabStaffHx,
        grabStaffHy,
        outSign * 0.65 + sw * 0.45,
        0.76,
        5.2,
        3.8,
        orbMode,
        false
      );
    }
  } else if (opts.armsUp) {
    if (!isNorthView) {
      drawMageArm(fg, bx - 3.6, shY, bx - 5.2, torsoY - 6.3, -0.5, false);
      drawMageArm(fg, bx + 3.6, shY, bx + 5.2, torsoY - 6.3, 0.5, false);
      trackedOrb = drawTwistedMageStaff(fg, bx + 5.2, torsoY - 6.3, 0.45, -0.88, 4.8, 4.2, orbMode, false);
    }
  } else {
    if (!staffPose.staffBehind) {
      const staffShaded =
        base === 'SE' && ((staffIsViewerLeft && flipLookX) || (!staffIsViewerLeft && !flipLookX));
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
    }
    if (!staffPose.freeBehind) {
      const freeShaded =
        base === 'SE' && ((!staffIsViewerLeft && flipLookX) || (staffIsViewerLeft && !flipLookX));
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
  let shadowRx = 5.6;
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
      shadowRx = 6.6;
      shadowAlpha = 88;
    } else if (frame === 1) {
      offX = -2;
      offY = -1;
      pose.stretch = true;
      shadowRx = 5.0;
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
      shadowRx = 7.4;
      shadowAlpha = 98;
    } else if (frame === 6) {
      offX = 3;
      offY = -0.8;
      pose.stretch = true;
      shadowRx = 5.8;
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
      shadowRx = 6.2;
      shadowAlpha = 96;
    } else if (frame === 1) {
      offY = -1.1;
      pose.stretch = true;
      pose.staffMode = 'novaRaise';
      pose.hatSway = -0.35;
      shadowRx = 5.1;
      shadowAlpha = 74;
    } else if (frame === 2) {
      offY = -2.4;
      pose.stretch = true;
      pose.staffMode = 'novaHold';
      pose.hatSway = -0.4;
      pose.cloakSway = 0.55;
      shadowRx = 4.4;
      shadowAlpha = 56;
    } else if (frame >= 3 && frame <= 8) {
      const hoverFloat = [0, 0, 0, -3.1, -3.4, -3.2, -3.45, -3.25, -2.9][frame];
      offY = hoverFloat;
      pose.staffMode = 'novaHold';
      pose.stretch = frame <= 5;
      pose.hatSway = frame % 2 === 0 ? -0.45 : -0.18;
      pose.cloakSway = 0.65;
      shadowRx = 4.0;
      shadowAlpha = 46;
    } else if (frame === 9) {
      offY = -1.1;
      pose.staffMode = 'upright';
      pose.hatSway = 0.25;
      pose.cloakSway = 0.6;
      shadowRx = 5.1;
      shadowAlpha = 72;
    } else if (frame === 10) {
      offY = 0.75;
      pose.squash = true;
      pose.staffMode = 'upright';
      pose.hatSway = 0.35;
      pose.cloakSway = 0.45;
      shadowRx = 6.5;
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
      shadowRx = 6.8;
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
      shadowRx = 7.2;
      shadowAlpha = 96;
    } else if (frame === 4) {
      offY = -0.2;
      shadowRx = 6.0;
      shadowAlpha = 82;
    } else if (frame === 5) {
      offY = -1.0;
      pose.stretch = true;
      shadowRx = 5.4;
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
      fg.ellipse(11.4, 24.4, 2.6, 2.1, p.hairLit);
      // Fallen purple witch hat + cream brim + orange band + dimmed lavender orb staff
      fg.ellipse(9.5, 25.3, 3.2, 1.3, p.creamLit);
      fg.ellipse(8.2, 24.4, 1.9, 1.6, p.purpleDark);
      fg.set(9.1, 24.8, p.goldLit);
      drawTwistedMageStaff(fg, 19.2, 25.7, 0.85, 0.45, 2.8, 2.2, 'lavender', false);
    } else if (frame === 4) {
      fg.ellipse(15.6, 26.1, 6.0, 2.1, p.purpleDark);
      fg.line(12.6, 26.2, 18.5, 26.2, p.creamMid);
      fg.ellipse(11.9, 25.4, 2.5, 1.8, p.hairMid);
      fg.ellipse(9.8, 26.0, 2.8, 1.1, p.purpleDark);
      fg.set(10.0, 25.8, p.goldDark);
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

  // Subtle frost-arcane levitation shimmer under boots ONLY while levitating during Glacial Nova (super frames 1-5)
  if (showSuperHoverGlow) {
    bgAura.ellipse(16 + dx, GROUND_Y - 0.3, shadowRx * 0.8, 1.2, [125, 211, 252, 75], true);
  }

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

  // SUPER (Glacial Nova) VFX: levitating frost-blue orb charge + swirling cold mist while awaiting nova
  if (state === 'super') {
    drawMageGlacialMist(bgAura, fx, acx, acy, GROUND_Y, orbX, orbY, frame);
  }

  // LIFT surprise glint on Frame 2 (0-indexed 1)
  if (state === 'lift' && frame === 1) {
    const gx = 16 + dx;
    const gy = Math.max(1, BASE_CY + dy - 16.5);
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
