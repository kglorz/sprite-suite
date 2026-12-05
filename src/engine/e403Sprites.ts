/**
 * Procedural 8-Directional E-403 Sprite Engine (Machines Faction · Pill-Bug / Armadillo Vanguard)
 * Matches the dark slate-teal & glowing cyan/teal mechanical reference aesthetic:
 * - Armored pill-bug / armadillo machine whose big, thick, domed shell of overlapping padded
 *   (quilted, cushioned) plates IS the shield
 * - Stubby thick legs underneath
 * - Tiny head with one wide teal visor slit tucked low at the front of the shell
 * - Glowing teal lines in the plate seams; wide, low, and chunky; no separate shield or weapon
 */
import { Direction8, DIRECTION_MAP } from './directions';
import { AnimState } from './directionalSprites';
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import { drawRedBarrierBubble, mirrorCanvasX } from './spriteVfx';

const E403_PAL = {
  outline: hex('#0a131a'),
  shellDeep: hex('#0e212b'),
  shellDark: hex('#16313e'),
  shellMid: hex('#234c5d'),
  shellLit: hex('#32677c'),
  shellHi: hex('#4f8fa3'),
  shellRim: hex('#73b7c4'),
  seamDark: hex('#0b1a22'),
  jointDark: hex('#101d26'),
  jointMid: hex('#1c3644'),
  visorBezel: hex('#08131a'),
  tealCore: hex('#e0fffe'),
  tealBright: hex('#5eead4'),
  tealLit: hex('#2dd4bf'),
  tealGlow: hex('#14b8a6'),
  tealDeep: hex('#0f766e'),
  tealDim: hex('#115e59'),
  sparkWhite: [255, 255, 255, 250] as ColorRGBA,
  sparkTeal: [94, 234, 212, 245] as ColorRGBA,
  sparkGold: [253, 224, 71, 240] as ColorRGBA,
  steamHi: [236, 254, 255, 225] as ColorRGBA,
  steamMid: [165, 243, 252, 180] as ColorRGBA,
  alarmRedBright: [254, 202, 202, 245] as ColorRGBA,
  alarmRedMid: [239, 68, 68, 235] as ColorRGBA,
  alarmRedOuter: [220, 38, 38, 180] as ColorRGBA,
  dustLit: [203, 213, 225, 210] as ColorRGBA,
  dustMid: [100, 116, 139, 170] as ColorRGBA,
  barrierRim: [239, 68, 68, 240] as ColorRGBA,
  barrierHi: [254, 202, 202, 245] as ColorRGBA,
  surpriseGold: [251, 191, 36, 245] as ColorRGBA,
};

interface E403Pose {
  padSquash?: number;
  padFlare?: number;
  curledBall?: number; // 0..1 curls tight into pill-bug sphere for Super
  bodyGlow?: number; // 0..1 intense teal shell glow in Super
  tealPulse?: number; // 0..1
  rockTilt?: number; // -1 (rock back on back legs) .. +1 (ram forward)
  alarmFlash?: boolean;
  visorWide?: boolean;
  dangling?: boolean;
  oneHandGrab?: boolean;
  dangleSway?: number;
  squash?: boolean;
  stretch?: boolean;
}

function getTealTone(pulse: number, bodyGlow = 0): { core: ColorRGBA; mid: ColorRGBA; dim: ColorRGBA } {
  const b = Math.min(1, Math.max(0, pulse + bodyGlow * 0.7));
  if (b > 0.72) {
    return {
      core: E403_PAL.tealCore,
      mid: E403_PAL.tealBright,
      dim: E403_PAL.tealLit,
    };
  }
  if (b > 0.36) {
    return {
      core: E403_PAL.tealBright,
      mid: E403_PAL.tealGlow,
      dim: E403_PAL.tealDeep,
    };
  }
  return {
    core: E403_PAL.tealLit,
    mid: E403_PAL.tealDeep,
    dim: E403_PAL.tealDim,
  };
}

export function drawE403Directional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const p = E403_PAL;
  const W = SPRITE_SIZE;
  const H = SPRITE_SIZE;

  const shadowGrid = new ScaledPixelGrid(W, H);
  const bgFx = new ScaledPixelGrid(W, H);
  const fg = new ScaledPixelGrid(W, H);
  const fx = new ScaledPixelGrid(W, H);

  const BASE_CY = 21.6;
  const GROUND_Y = 27.3;

  let offX = 0;
  let offY = 0;
  let whiteFlash = false;
  let shadowRx = 8.4;
  let shadowAlpha = 104;
  const pose: E403Pose = {};

  if (state === 'idle') {
    // Planted wide, shell plates settling and breathing, teal seams pulsing slowly
    const settleMap = [0, 0.25, 0.45, 0.35, 0.05, -0.2, -0.15, 0];
    const pulseMap = [0.25, 0.4, 0.6, 0.82, 0.9, 0.7, 0.48, 0.3];
    offY = settleMap[frame] * 0.45;
    pose.padSquash = settleMap[frame];
    pose.tealPulse = pulseMap[frame];
  } else if (state === 'move') {
    // {HOP FLAVOR}: heavy thud hop, shell plates jiggle, dust puff on landing
    if (frame === 0) {
      offX = -2.0;
      offY = 1.1;
      pose.squash = true;
      pose.padSquash = 0.85;
      shadowRx = 9.0;
      shadowAlpha = 110;
    } else if (frame === 1) {
      offX = -1.0;
      offY = -0.8;
      pose.stretch = true;
      pose.padSquash = -0.55;
      shadowRx = 7.4;
      shadowAlpha = 86;
    } else if (frame === 2) {
      offX = 0.2;
      offY = -2.3;
      pose.dangling = true;
      pose.padSquash = -0.3;
      shadowRx = 6.2;
      shadowAlpha = 66;
    } else if (frame === 3) {
      offX = 1.4;
      offY = -2.6;
      pose.dangling = true;
      pose.padSquash = 0.15;
      shadowRx = 5.8;
      shadowAlpha = 58;
    } else if (frame === 4) {
      offX = 2.0;
      offY = -0.6;
      pose.dangling = true;
      pose.padSquash = -0.2;
      shadowRx = 7.4;
      shadowAlpha = 84;
    } else if (frame === 5) {
      // Heavy thud!
      offX = 2.3;
      offY = 1.9;
      pose.squash = true;
      pose.padSquash = 1.35;
      shadowRx = 10.4;
      shadowAlpha = 128;
    } else if (frame === 6) {
      // Shell plates jiggle on rebound
      offX = 2.4;
      offY = 0.2;
      pose.stretch = true;
      pose.padSquash = -0.85;
      shadowRx = 8.8;
      shadowAlpha = 106;
    } else {
      offX = 2.2;
      offY = 0.2;
      pose.padSquash = 0.42;
      shadowRx = 8.4;
      shadowAlpha = 102;
    }
    pose.tealPulse = 0.48;
  } else if (state === 'attack') {
    // {ATTACK}: body bump: rocks back on its back legs (0-1), rams whole shell forward (2-4), rocks back (5-7)
    if (frame === 0) {
      offX = -0.9;
      offY = 0.2;
      pose.rockTilt = -0.55;
      pose.tealPulse = 0.45;
    } else if (frame === 1) {
      offX = -2.1;
      offY = 0.35;
      pose.rockTilt = -1.0;
      pose.squash = true;
      pose.padSquash = 0.55;
      pose.tealPulse = 0.68;
    } else if (frame === 2) {
      offX = 0.9;
      offY = -0.25;
      pose.rockTilt = 0.45;
      pose.tealPulse = 0.85;
    } else if (frame === 3) {
      // Rams whole domed shell forward!
      offX = 3.9;
      offY = 0.4;
      pose.rockTilt = 1.0;
      pose.squash = true;
      pose.padSquash = 0.75;
      pose.tealPulse = 1.0;
      shadowRx = 9.5;
    } else if (frame === 4) {
      offX = 4.2;
      offY = 0.6;
      pose.rockTilt = 0.85;
      pose.padSquash = -0.45;
      pose.tealPulse = 0.92;
      shadowRx = 9.2;
    } else if (frame === 5) {
      // Rocks back from impact
      offX = 1.5;
      offY = -0.2;
      pose.rockTilt = -0.65;
      pose.padSquash = 0.45;
      pose.tealPulse = 0.6;
    } else if (frame === 6) {
      offX = -0.7;
      offY = 0.15;
      pose.rockTilt = -0.35;
      pose.padSquash = -0.2;
      pose.tealPulse = 0.45;
    } else {
      offX = 0;
      offY = 0;
      pose.rockTilt = 0;
      pose.tealPulse = 0.35;
    }
  } else if (state === 'passive') {
    // {PASSIVE} Provocation:
    // Frames 0..3 (1 to 4): small sparks bounce off the shell
    // Frame 4 (5): vents steam from the seams
    // Frames 5..6 (6 and 7): red alarm pulse ring along the ground
    // Frame 7 (8): back to guard
    if (frame <= 3) {
      offX = frame % 2 === 1 ? -0.4 : 0.2;
      offY = frame % 2 === 1 ? 0.55 : 0.25;
      pose.squash = true;
      pose.padSquash = frame % 2 === 1 ? 0.65 : 0.35;
      pose.tealPulse = 0.65;
      shadowRx = 8.7;
    } else if (frame === 4) {
      offY = -0.35;
      pose.stretch = true;
      pose.padFlare = 0.35;
      pose.tealPulse = 0.92;
    } else if (frame === 5 || frame === 6) {
      offY = 0.65;
      pose.squash = true;
      pose.padSquash = 0.5;
      pose.alarmFlash = true;
      pose.tealPulse = 1.0;
      shadowRx = 9.0;
    } else {
      offY = 0;
      pose.tealPulse = 0.4;
    }
  } else if (state === 'super') {
    // {SUPER} Aegis Barrier (12 frames):
    // Curls tight into a ball, plates flare slightly, shell glows teal, barrier shimmers over whole body and holds
    if (frame === 0) {
      offY = 0.5;
      pose.squash = true;
      pose.curledBall = 0.35;
      pose.tealPulse = 0.6;
    } else if (frame === 1) {
      offY = 0.3;
      pose.curledBall = 0.72;
      pose.bodyGlow = 0.35;
      pose.tealPulse = 0.82;
      shadowRx = 8.0;
    } else if (frame === 2) {
      offY = -0.2;
      pose.curledBall = 1.0;
      pose.padFlare = 0.35;
      pose.bodyGlow = 0.65;
      pose.tealPulse = 0.95;
      shadowRx = 7.4;
    } else if (frame === 3) {
      offY = -0.6;
      pose.curledBall = 1.0;
      pose.padFlare = 0.85;
      pose.bodyGlow = 0.92;
      pose.tealPulse = 1.0;
      shadowRx = 7.2;
    } else if (frame === 4) {
      offY = -0.7;
      pose.curledBall = 1.0;
      pose.padFlare = 1.1;
      pose.bodyGlow = 1.0;
      pose.tealPulse = 1.0;
      shadowRx = 7.2;
    } else if (frame === 5) {
      offY = -0.5;
      pose.curledBall = 1.0;
      pose.padFlare = 0.95;
      pose.bodyGlow = 0.95;
      pose.tealPulse = 1.0;
      shadowRx = 7.2;
    } else if (frame <= 9) {
      offY = -0.4;
      pose.curledBall = 1.0;
      pose.padFlare = 0.65;
      pose.bodyGlow = 0.82;
      pose.tealPulse = 0.92;
      shadowRx = 7.3;
    } else {
      offY = frame === 10 ? -0.15 : 0.1;
      pose.curledBall = frame === 10 ? 0.85 : 0.65;
      pose.padFlare = frame === 10 ? 0.4 : 0.25;
      pose.bodyGlow = 0.65;
      pose.tealPulse = 0.8;
      shadowRx = 7.6;
    }
  } else if (state === 'hit') {
    if (frame === 0) {
      offX = -0.9;
      offY = -0.3;
    } else if (frame === 1 || frame === 2) {
      offX = -2.0;
      offY = -0.6;
      whiteFlash = true;
      pose.padSquash = 0.55;
    } else if (frame === 3) {
      offX = -2.0;
      pose.padSquash = 0.4;
    } else if (frame === 4) {
      offX = -1.3;
      offY = 0.4;
    } else if (frame === 5) {
      offX = -0.7;
    } else if (frame === 6) {
      offX = -0.3;
    }
    pose.tealPulse = 0.25;
  } else if (state === 'lift') {
    if (frame === 0) {
      offY = 0;
    } else if (frame === 1) {
      offY = -0.6;
      pose.visorWide = true;
    } else if (frame === 2) {
      offY = -1.2;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.visorWide = true;
      shadowRx = 7.2;
      shadowAlpha = 84;
    } else if (frame === 3) {
      offY = -1.7;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.visorWide = true;
      shadowRx = 6.6;
      shadowAlpha = 74;
    } else if (frame === 4) {
      offY = -2.2;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -0.8;
      pose.visorWide = true;
      shadowRx = 5.8;
      shadowAlpha = 64;
    } else if (frame === 5) {
      offY = -2.6;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 0.8;
      shadowRx = 5.2;
      shadowAlpha = 54;
    } else if (frame === 6) {
      offY = -2.8;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -0.4;
      shadowRx = 4.8;
      shadowAlpha = 48;
    } else {
      offY = -2.8;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 0;
      shadowRx = 4.8;
      shadowAlpha = 46;
    }
    pose.tealPulse = 0.55;
  } else if (state === 'float') {
    const swayMap = [-0.85, -0.8, -0.4, 0, 0.85, 0.8, 0.4, 0];
    const bobMap = [0, -0.7, -0.9, -0.3, 0.7, 0.9, 0.3, 0];
    offX = 0;
    offY = -2.0 + bobMap[frame];
    pose.dangling = true;
    pose.oneHandGrab = true;
    pose.dangleSway = swayMap[frame];
    pose.tealPulse = 0.48;
    shadowRx = 5.0;
    shadowAlpha = 48;
  } else if (state === 'drop') {
    if (frame === 0) {
      offY = -2.8;
      pose.dangling = true;
      pose.oneHandGrab = true;
      shadowRx = 4.8;
      shadowAlpha = 48;
    } else if (frame === 1) {
      offY = -2.2;
      pose.visorWide = true;
      pose.dangling = true;
      shadowRx = 5.8;
      shadowAlpha = 64;
    } else if (frame === 2) {
      offY = -1.2;
      pose.visorWide = true;
      pose.dangling = true;
      shadowRx = 6.8;
      shadowAlpha = 82;
    } else if (frame === 3) {
      offY = 2.0;
      pose.squash = true;
      pose.padSquash = 1.3;
      shadowRx = 10.6;
      shadowAlpha = 126;
    } else if (frame === 4) {
      offY = 0.4;
      pose.stretch = true;
      pose.padSquash = -0.75;
      shadowRx = 8.8;
      shadowAlpha = 104;
    } else if (frame === 5) {
      offY = -0.7;
      pose.padSquash = 0.45;
      shadowRx = 8.0;
      shadowAlpha = 94;
    } else {
      offY = 0;
      pose.padSquash = frame === 6 ? -0.2 : 0;
    }
    pose.tealPulse = 0.5;
  }

  // DEATH ANIMATION (8 frames): heavy pill-bug shell collapses flat & powers down
  if (state === 'death') {
    const flipLookX = dir === 'SW' || dir === 'NW';
    const staggerBack = (delta: number) => (dir === 'W' || flipLookX ? 16 + delta : 16 - delta);
    shadowGrid.ellipse(16, GROUND_Y, frame >= 3 ? 10.4 : 8.4, 2.5, [10, 16, 22, 102], true);

    if (frame === 0) {
      drawStandingE403(fg, fx, base, staggerBack(0.6), BASE_CY + 0.4, { rockTilt: -0.6, tealPulse: 0.35 }, flipLookX);
    } else if (frame === 1) {
      drawStandingE403(fg, fx, base, staggerBack(1.3), BASE_CY + 1.5, { rockTilt: -0.9, squash: true, tealPulse: 0.15 }, flipLookX);
    } else if (frame === 2) {
      drawStandingE403(fg, fx, base, staggerBack(2.0), BASE_CY + 2.5, { squash: true, tealPulse: 0.05 }, flipLookX);
    } else if (frame === 3) {
      // Domed pill-bug shell crashes down onto the ground
      fg.ellipse(16, 24.4, 8.8, 4.0, p.shellDark);
      fg.ellipse(16, 23.6, 7.6, 3.2, p.shellMid);
      fg.ellipse(15.6, 22.8, 5.8, 2.2, p.shellLit);
      fg.line(10.0, 23.5, 22.0, 23.5, p.tealDim);
      fg.line(11.4, 22.0, 20.6, 22.0, p.tealDim);
      fg.rect(10.4, 25.0, 3.6, 1.5, p.visorBezel);
      fg.line(10.8, 25.6, 13.4, 25.6, p.tealDeep);
      fx.ellipse(7.5, GROUND_Y - 1, 2.8, 1.5, p.dustLit, true);
      fx.ellipse(24.5, GROUND_Y - 1, 2.8, 1.5, p.dustLit, true);
    } else if (frame === 4) {
      fg.ellipse(16, 25.2, 8.5, 3.3, p.shellDeep);
      fg.ellipse(16, 24.6, 7.0, 2.5, p.shellDark);
      fg.line(11.0, 24.5, 21.0, 24.5, p.seamDark);
      fg.line(12.2, 23.2, 19.8, 23.2, p.tealDim);
    } else if (frame === 5) {
      fg.ellipse(16, 25.7, 7.6, 2.8, p.shellDeep);
      fg.ellipse(16, 25.2, 6.0, 2.0, p.shellDark);
      fg.line(11.8, 25.1, 20.2, 25.1, p.seamDark);
      fg.scaleAlpha(0.9);
    } else if (frame === 6) {
      fg.ellipse(16, 26.0, 6.6, 2.4, p.shellDeep);
      fg.ellipse(16, 25.6, 5.0, 1.7, p.shellDark);
      fg.set(14.5, 25.2, p.tealDim);
      fg.scaleAlpha(0.8);
    } else {
      fg.ellipse(16, 26.3, 5.6, 2.0, p.shellDeep);
      fg.ellipse(16, 26.0, 4.0, 1.4, p.shellDark);
      fg.scaleAlpha(0.68);
    }

    fg.outline(p.outline);
    const out = shadowGrid.toCanvas();
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.drawImage(fg.toCanvas(), 0, 0);
      ctx.drawImage(fx.toCanvas(), 0, 0);
    }
    return (dir === 'W' || info.isFlippedX) && frame >= 3 ? mirrorCanvasX(out) : out;
  }

  const isLateralMotion = state === 'float';
  const rad = (info.degrees * Math.PI) / 180;
  const dirForwardX = isLateralMotion
    ? 1
    : base === 'N' || base === 'S'
    ? 0
    : Math.sign(Math.cos(rad));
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

  shadowGrid.ellipse(16 + dx, GROUND_Y, shadowRx, 2.3, [10, 16, 22, shadowAlpha], true);

  const flipLookX = dir === 'SW' || dir === 'NW';
  drawStandingE403(fg, fx, base, 16 + dx, BASE_CY + dy, pose, flipLookX);

  if (whiteFlash) {
    fg.applyFlash([255, 255, 255, 255], 0.92);
  }

  fg.outline(p.outline);

  const cx = 16 + dx;
  const cy = BASE_CY + dy;

  // ATTACK VFX: Shell-ram impact shockwave (frames 3 & 4)
  if (state === 'attack' && (frame === 3 || frame === 4)) {
    const bumpX = cx + dirForwardX * (frame === 3 ? 7.6 : 8.6);
    const bumpY = cy + dirForwardY * 3.8 + 0.4;
    const shockCol: ColorRGBA = frame === 3 ? p.sparkWhite : p.sparkTeal;
    const rimCol: ColorRGBA = frame === 3 ? p.sparkTeal : p.tealBright;
    if (frame === 3) {
      fx.ring(bumpX, bumpY, 3.2, 3.5, 1.15, shockCol, true);
      fx.ring(bumpX + dirForwardX * 1.1, bumpY, 4.9, 5.2, 0.9, rimCol, true);
    } else {
      fx.ring(bumpX, bumpY, 5.3, 5.5, 0.95, rimCol, true);
      fx.set(bumpX + dirForwardX * 2.5, bumpY - 2.4, p.sparkTeal);
      fx.set(bumpX + dirForwardX * 2.5, bumpY + 2.4, p.sparkTeal);
    }
  }

  // PASSIVE VFX (Provocation):
  // Frames 0..3: small sparks bounce off the shell
  // Frame 4: vents steam from the seams
  // Frames 5..6: red alarm pulse ring along the ground
  if (state === 'passive') {
    const fSign = flipLookX ? -1 : 1;

    if (frame <= 3) {
      let impactX = cx;
      let impactY = cy - 1.2;
      let ox = 1;
      if (base === 'S') {
        impactX = cx + (frame % 2 === 0 ? -2.4 : 2.6);
        impactY = cy - (frame <= 1 ? 2.8 : 0.8);
        ox = frame % 2 === 0 ? -1 : 1;
      } else if (base === 'SE') {
        impactX = cx + 3.6 * fSign;
        impactY = cy - (frame % 2 === 0 ? 2.6 : 0.8);
        ox = fSign;
      } else if (base === 'E') {
        impactX = cx + 5.0;
        impactY = cy - (frame % 2 === 0 ? 2.4 : 0.8);
        ox = 1;
      } else if (base === 'W') {
        impactX = cx - 5.0;
        impactY = cy - (frame % 2 === 0 ? 2.4 : 0.8);
        ox = -1;
      } else {
        impactX = cx + (frame % 2 === 0 ? -5.8 : 5.8);
        impactY = cy - 1.8;
        ox = frame % 2 === 0 ? -1 : 1;
      }

      const bounce = (frame % 2) * 1.4;
      fx.line(impactX - 1.4, impactY - 1.4, impactX + 1.4, impactY + 1.4, p.sparkWhite);
      fx.line(impactX - 1.4, impactY + 1.4, impactX + 1.4, impactY - 1.4, p.sparkGold);
      fx.grid.rect(Math.round(impactX * fx.scale), Math.round(impactY * fx.scale), 2, 2, p.sparkWhite);
      fx.grid.rect(
        Math.round((impactX + ox * (2.1 + bounce)) * fx.scale),
        Math.round((impactY - 2.3 - bounce * 0.5) * fx.scale),
        2,
        2,
        p.sparkGold
      );
      fx.grid.rect(
        Math.round((impactX + ox * (2.6 + bounce)) * fx.scale),
        Math.round((impactY + 1.8 + bounce * 0.4) * fx.scale),
        2,
        2,
        p.sparkTeal
      );
      fx.set(impactX + ox * 1.5, impactY - 3.0, p.sparkWhite);
    } else if (frame === 4) {
      // Frame 5 (0-indexed 4): vents pressurized steam from the shell seams!
      const ventY = cy - 4.8;
      fx.ellipse(cx - 5.2, ventY - 1.2, 2.0, 1.5, p.steamHi, true);
      fx.ellipse(cx - 7.0, ventY - 3.0, 1.5, 1.2, p.steamMid, true);
      fx.ellipse(cx + 5.2, ventY - 1.2, 2.0, 1.5, p.steamHi, true);
      fx.ellipse(cx + 7.0, ventY - 3.0, 1.5, 1.2, p.steamMid, true);
      fx.ellipse(cx, ventY - 3.8, 1.7, 1.25, p.steamHi, true);
      fx.set(cx - 8.2, ventY - 4.4, p.steamMid);
      fx.set(cx + 8.2, ventY - 4.4, p.steamMid);
    } else if (frame === 5 || frame === 6) {
      // Frames 6 & 7 (0-indexed 5 & 6): red alarm pulse ring along the ground
      const ringRx = frame === 5 ? 10.2 : 14.0;
      const ringRy = frame === 5 ? 3.3 : 4.6;
      const ringCol = frame === 5 ? p.alarmRedBright : p.alarmRedMid;
      const outerCol = frame === 5 ? p.alarmRedMid : p.alarmRedOuter;
      bgFx.ring(16, GROUND_Y - 0.1, ringRx, ringRy, 1.25, outerCol, true);
      bgFx.ring(16, GROUND_Y - 0.1, Math.max(5, ringRx - 1.3), Math.max(2, ringRy - 0.5), 0.9, ringCol, true);

      const hy = cy - 7.8;
      fx.line(cx - 2.6, hy - 0.5, cx - 4.5, hy - 2.0, ringCol);
      fx.line(cx + 2.6, hy - 0.5, cx + 4.5, hy - 2.0, ringCol);
      fx.set(cx, hy - 2.4, p.alarmRedBright);
    }
  }

  // SUPER VFX (12-frame Aegis Barrier):
  // Curls tight into ball + shell glows teal (2..5), then shimmering red barrier holds (6..11)
  if (state === 'super') {
    const ballCy = BASE_CY - 1.8 + dy;
    if (frame >= 2 && frame <= 5) {
      const pulseR = frame === 2 ? 9.2 : frame === 3 ? 11.0 : frame === 4 ? 12.2 : 11.4;
      const pulseCol: ColorRGBA =
        frame === 4 ? [94, 234, 212, 185] : [20, 184, 166, 145];
      bgFx.ring(cx, ballCy, pulseR, pulseR - 0.6, 1.3, pulseCol, true);
      if (frame >= 3) {
        // Teal energy wisps flaring off the curled orb like the reference
        fx.set(cx - 8.2, ballCy - 3.2, p.tealCore);
        fx.set(cx + 8.2, ballCy - 3.2, p.tealCore);
        fx.set(cx, ballCy - 8.8, p.tealBright);
      }
    } else if (frame >= 6) {
      drawRedBarrierBubble(fx, cx, ballCy, 12.8, 12.2, frame);
      if (frame % 2 === 0) {
        fx.line(cx - 5.2, ballCy - 10.4, cx - 1.8, ballCy - 11.5, p.barrierHi);
      } else {
        fx.line(cx + 2.0, ballCy - 11.3, cx + 5.5, ballCy - 10.1, p.barrierHi);
      }
    }
  }

  // LIFT surprise glint on Frame 2 (0-indexed 1)
  if (state === 'lift' && frame === 1) {
    const gx = 16 + dx;
    const gy = Math.max(1.5, BASE_CY + dy - 11.5);
    fx.line(gx, gy, gx, gy + 2, p.surpriseGold);
    fx.set(gx, gy + 3, p.surpriseGold);
  }

  // MOVE (frame 5-6, heavy thud) & DROP (frame 3-4) landing dust puffs
  if (
    (state === 'move' && (frame === 5 || frame === 6)) ||
    (state === 'drop' && (frame === 3 || frame === 4))
  ) {
    const primary = (state === 'move' && frame === 5) || (state === 'drop' && frame === 3);
    if (primary) {
      fx.ellipse(6.4, GROUND_Y - 1.1, 2.9, 1.6, p.dustLit, true);
      fx.ellipse(25.6, GROUND_Y - 1.1, 2.9, 1.6, p.dustLit, true);
      fx.ellipse(16, GROUND_Y + 0.6, 3.4, 1.1, p.dustMid, true);
      fx.set(4.5, GROUND_Y - 3.0, p.dustMid);
      fx.set(27.5, GROUND_Y - 3.0, p.dustMid);
    } else {
      fx.ellipse(5.5, GROUND_Y - 1.5, 2.1, 1.1, p.dustMid, true);
      fx.ellipse(26.5, GROUND_Y - 1.5, 2.1, 1.1, p.dustMid, true);
    }
  }

  const out = shadowGrid.toCanvas();
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.drawImage(bgFx.toCanvas(), 0, 0);
    ctx.drawImage(fg.toCanvas(), 0, 0);
    ctx.drawImage(fx.toCanvas(), 0, 0);
  }
  return out;
}

function drawStandingE403(
  fg: ScaledPixelGrid,
  fx: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  opts: E403Pose,
  flipLookX = false
) {
  const fSign = flipLookX ? -1 : 1;
  const p = E403_PAL;
  const g = fg.grid;

  const padSquash = opts.padSquash ?? 0;
  const padFlare = opts.padFlare ?? 0;
  const curled = opts.curledBall ?? 0;
  const bodyGlow = opts.bodyGlow ?? 0;
  const teal = getTealTone(opts.tealPulse ?? 0.45, bodyGlow);
  const visorMain = opts.alarmFlash ? E403_PAL.alarmRedMid : teal.mid;
  const visorCore = opts.alarmFlash ? E403_PAL.alarmRedBright : teal.core;

  const squashY = (opts.squash ? 0.85 : 0) + (opts.stretch ? -0.55 : 0);
  const grab = Boolean(opts.oneHandGrab);
  const sw = opts.dangleSway ?? 0;
  const bodySway = opts.dangling ? sw : 0;
  const legSwing = opts.dangling ? sw * 1.4 : 0;
  const rock = opts.rockTilt ?? 0;
  const isSide = base === 'E' || base === 'W';

  const bx = cx + bodySway;

  // SUPER CURLED BALL MODE (armadillo/pill-bug rolls tight into a glowing teal armored sphere like reference!)
  if (curled > 0.65) {
    const ballCy = cy - 1.6;
    const rX = 7.4 + padFlare * 0.95;
    const rY = 7.0 + padFlare * 0.85;

    // Bright glowing teal core aura peeking between flared overlapping armor plates
    fg.ellipse(bx, ballCy, rX, rY, bodyGlow > 0.55 ? teal.core : teal.mid);
    fg.ellipse(bx, ballCy, rX - 0.8, rY - 0.8, p.shellDeep);

    // Curved overlapping pill-bug armor bands wrapping the curled ball
    const bands = [-3.8, -1.3, 1.3, 3.8];
    bands.forEach((bOff, idx) => {
      const bandY = ballCy + bOff * (1 + padFlare * 0.14);
      const halfW = Math.max(3.2, Math.sqrt(Math.max(1, rX * rX - bOff * bOff)) - 0.5);
      fg.ellipse(bx, bandY, halfW, 1.55, idx % 2 === 0 ? p.shellMid : p.shellLit);
      fg.line(bx - halfW * 0.75, bandY - 0.8, bx + halfW * 0.75, bandY - 0.8, p.shellHi);
      // Glowing teal plate seam line
      fg.line(bx - halfW * 0.88, bandY + 0.9, bx + halfW * 0.88, bandY + 0.9, teal.core);
    });

    // Quilted vertical cushion notches along the curled plates
    for (const qx of [-3.5, 0, 3.5]) {
      fg.line(bx + qx, ballCy - 4.6, bx + qx, ballCy + 4.6, p.seamDark);
    }

    // Center glowing teal visor slit peeking through the curled armor (like the eye in image_47ffdfb0.png!)
    if (base !== 'N' && base !== 'NE') {
      const vShift = base === 'S' ? 0 : base === 'SE' ? 1.5 * fSign : base === 'E' ? 2.6 : -2.6;
      fg.ellipse(bx + vShift, ballCy + 0.2, 3.2, 1.4, p.visorBezel);
      fg.line(bx + vShift - 2.4, ballCy + 0.2, bx + vShift + 2.4, ballCy + 0.2, teal.core);
      fg.ellipse(bx + vShift, ballCy + 0.2, 1.1, 0.8, teal.core);
    }

    // Orbiting flared dark-teal armor shards when bodyGlow peaks (homage to image_47ffdfb0.png)
    if (padFlare > 0.35) {
      const flareDist = 8.4 + padFlare * 1.4;
      fx.line(bx - flareDist, ballCy - 3.6, bx - flareDist + 1.1, ballCy - 1.4, p.shellLit);
      fx.line(bx + flareDist, ballCy - 3.6, bx + flareDist - 1.1, ballCy - 1.4, p.shellLit);
      fx.line(bx - flareDist + 0.6, ballCy + 2.2, bx - flareDist + 1.8, ballCy + 4.2, p.shellMid);
      fx.line(bx + flareDist - 0.6, ballCy + 2.2, bx + flareDist - 1.8, ballCy + 4.2, p.shellMid);
    }
    return;
  }

  // 1. STUBBY THICK LEGS UNDERNEATH THE DOMED PILL-BUG SHELL
  const footY = cy + 5.6;
  const legTopY = cy + 2.2 + squashY * 0.45;
  const drawStubbyLeg = (lx: number, topY: number, botY: number, bright: boolean) => {
    const col = bright ? p.shellMid : p.shellDark;
    const edge = bright ? p.shellLit : p.shellMid;
    const swayX = opts.dangling ? legSwing : 0;
    const liftY = opts.dangling ? -0.4 : 0;
    fg.rect(lx - 1.1 + swayX, topY + liftY, 2.2, Math.max(1.8, botY - topY), p.shellDeep);
    fg.rect(lx - 0.9 + swayX, topY + 0.3 + liftY, 1.8, Math.max(1.4, botY - topY - 0.3), col);
    fg.line(lx - 0.7 + swayX, topY + 0.4 + liftY, lx + 0.6 + swayX, topY + 0.4 + liftY, edge);
    // Chunky broad mechanical foot pad
    fg.rect(lx - 1.3 + swayX, botY + liftY, 2.6, 1.25, p.jointDark);
    fg.set(lx + swayX, topY + 1.5 + liftY, teal.mid);
  };

  // Rock-back / body-bump leg articulation: back legs compress & front lift when rocking back
  const frontLift = rock < 0 ? rock * 1.1 : 0;
  const backLift = rock > 0 ? -rock * 0.7 : 0;

  if (base === 'S' || base === 'N') {
    // Wide planted outer & inner pairs of stubby legs
    drawStubbyLeg(bx - 6.0, legTopY, footY, base === 'S');
    drawStubbyLeg(bx - 2.6, legTopY + 0.2, footY + 0.1, base === 'S');
    drawStubbyLeg(bx + 2.6, legTopY + 0.2, footY + 0.1, base === 'S');
    drawStubbyLeg(bx + 6.0, legTopY, footY, base === 'S');
  } else if (base === 'E') {
    // 3 stubby thick legs visible along right-facing profile
    drawStubbyLeg(bx - 5.2, legTopY + backLift * 0.4, footY + backLift, false);
    drawStubbyLeg(bx - 0.2, legTopY, footY + 0.1, true);
    drawStubbyLeg(bx + 4.8, legTopY + frontLift * 0.4, footY + frontLift, true);
  } else if (base === 'W') {
    drawStubbyLeg(bx + 5.2, legTopY + backLift * 0.4, footY + backLift, false);
    drawStubbyLeg(bx + 0.2, legTopY, footY + 0.1, true);
    drawStubbyLeg(bx - 4.8, legTopY + frontLift * 0.4, footY + frontLift, true);
  } else {
    // SE / SW / NE / NW
    drawStubbyLeg(bx - 5.4 * fSign, legTopY + backLift * 0.3, footY + backLift, false);
    drawStubbyLeg(bx - 0.6 * fSign, legTopY + 0.2, footY + 0.2, true);
    drawStubbyLeg(bx + 4.6 * fSign, legTopY + frontLift * 0.3, footY + frontLift, base === 'SE');
  }

  // 2. BIG, THICK, DOMED PILL-BUG / ARMADILLO SHELL MADE OF OVERLAPPING QUILTED PADDED PLATES
  // Wide, low, chunky silhouette — the entire domed shell IS the shield!
  const shellW = (isSide ? 8.8 : base === 'SE' || base === 'NE' ? 8.6 : 8.5) + (opts.squash ? 0.55 : 0) + padFlare * 0.55;
  const shellH = (opts.squash ? 5.9 : 6.4) + padSquash * 0.32;
  const rockShiftY = rock * (base === 'N' ? 0.4 : -0.4);
  const shellCy = cy - 1.2 + squashY * 0.5 + padSquash * 0.25 + rockShiftY;

  // Dark underside rim shadow + deep chassis core
  fg.ellipse(bx, shellCy + 1.0, shellW + 0.2, shellH * 0.72, p.shellDeep);
  // Main big domed shell silhouette
  fg.ellipse(bx, shellCy, shellW, shellH, p.shellDark);
  fg.ellipse(bx, shellCy - 0.4, shellW - 0.7, shellH - 0.6, p.shellMid);

  // Overlapping padded/quilted horizontal pill-bug plates from top crown down to shell skirt!
  // Plus glowing teal lines tucked cleanly into every overlapping plate seam!
  const shellTop = shellCy - shellH + 0.8;
  const shellBot = shellCy + shellH - 1.2;
  const numPlates = 4;
  const plateStep = (shellBot - shellTop) / numPlates;

  for (let i = 0; i < numPlates; i++) {
    const pTop = shellTop + i * plateStep;
    const pMidY = pTop + plateStep * 0.48;
    const relY = (pMidY - shellCy) / shellH;
    const rowSpan = Math.max(3.0, shellW * Math.sqrt(Math.max(0.18, 1 - relY * relY * 0.82)) - 0.4);
    const jiggle = padSquash * (i % 2 === 0 ? 0.18 : -0.14);

    // Padded convex plate ridge (cushioned/quilted look in native 100x100 pixels)
    fg.ellipse(bx, pMidY + jiggle, rowSpan, plateStep * 0.56, i === 0 ? p.shellHi : p.shellLit);
    fg.line(bx - rowSpan * 0.78, pTop + 0.35 + jiggle, bx + rowSpan * 0.78, pTop + 0.35 + jiggle, p.shellRim);

    // Quilted vertical cushion dividers on each overlapping band
    const px = fg.sx(bx);
    const py = fg.sy(pMidY + jiggle);
    const pw = Math.round(rowSpan * fg.scale);
    const cols = isSide ? 3 : 4;
    for (let c = 1; c < cols; c++) {
      const divX = Math.round(px - pw * 0.76 + (c / cols) * (pw * 1.52));
      g.line(divX, py - 3, divX, py + 3, p.seamDark);
      g.line(divX + 1, py - 2, divX + 1, py + 2, p.shellHi);
    }

    // Glowing teal line inside each overlapping seam!
    const seamY = pTop + plateStep - 0.15 + jiggle;
    const seamHalfW = rowSpan * 0.92;
    fg.line(bx - seamHalfW, seamY, bx + seamHalfW, seamY, p.seamDark);
    fg.line(bx - seamHalfW * 0.86, seamY + 0.25, bx + seamHalfW * 0.86, seamY + 0.25, teal.mid);
    if (i === 1 || i === 2) {
      fg.line(bx - seamHalfW * 0.45, seamY + 0.25, bx + seamHalfW * 0.45, seamY + 0.25, teal.core);
    }
  }

  // Lower armored shell skirt rim + side teal trim dots
  fg.ellipse(bx, shellCy + shellH - 1.3, shellW * 0.9, 1.3, p.shellDark);
  fg.line(bx - shellW * 0.72, shellCy + shellH - 0.9, bx + shellW * 0.72, shellCy + shellH - 0.9, teal.dim);

  // 3. TINY HEAD WITH ONE WIDE TEAL VISOR SLIT TUCKED LOW AT THE FRONT OF THE SHELL
  if (base !== 'N' && base !== 'NE') {
    const headShiftX =
      base === 'S'
        ? 0
        : base === 'SE'
        ? 3.2 * fSign
        : base === 'E'
        ? 6.1
        : -6.1;
    const headX = bx + headShiftX;
    const headY = cy + 2.3 + squashY * 0.55 - (rock > 0 ? 0.3 : 0);
    const headW = isSide ? 2.8 : 4.2;
    const headH = 2.0;

    // Tiny armored hood tucked snugly under the lower front rim of the shell
    fg.ellipse(headX, headY, headW, headH, p.shellDark);
    fg.ellipse(headX, headY - 0.3, headW - 0.5, headH - 0.5, p.shellLit);

    const hx = fg.sx(headX);
    const hy = fg.sy(headY);
    const vH = opts.visorWide ? 4 : 3;

    if (base === 'S') {
      g.rect(hx - 9, hy - 1, 19, 5, p.visorBezel);
      g.rect(hx - 8, hy, 17, vH - 1, visorMain);
      g.rect(hx - 5, hy, 11, vH, visorCore);
    } else if (base === 'SE') {
      const s = fSign;
      g.rect(hx - 7 + s, hy - 1, 15, 5, p.visorBezel);
      g.rect(hx - 6 + s, hy, 13, vH - 1, visorMain);
      g.rect(hx - 3 + s, hy, 7, vH, visorCore);
    } else if (base === 'E') {
      g.rect(hx - 1, hy - 1, 8, 5, p.visorBezel);
      g.rect(hx, hy, 7, vH - 1, visorMain);
      g.rect(hx + 2, hy, 4, vH, visorCore);
    } else {
      g.rect(hx - 7, hy - 1, 8, 5, p.visorBezel);
      g.rect(hx - 7, hy, 7, vH - 1, visorMain);
      g.rect(hx - 6, hy, 4, vH, visorCore);
    }
  } else {
    // Rear tail-skirt seam & twin low exhaust vents on N / NE / NW
    fg.rect(bx - 3.6, cy + 1.8 + squashY * 0.5, 2.2, 1.4, p.visorBezel);
    fg.rect(bx + 1.4, cy + 1.8 + squashY * 0.5, 2.2, 1.4, p.visorBezel);
    fg.set(bx - 2.5, cy + 2.4 + squashY * 0.5, opts.alarmFlash ? visorCore : teal.core);
    fg.set(bx + 2.5, cy + 2.4 + squashY * 0.5, opts.alarmFlash ? visorCore : teal.core);
  }

  // 4. CURSOR GRAB HOOK OVERHEAD (when carried in Lift / Float / Drop)
  if (grab) {
    const topY = shellCy - shellH;
    const handY = Math.max(1.5, topY - 4.2);
    fg.line(bx, topY + 0.5, bx, handY + 2, p.shellMid);
    fg.rect(bx - 1.2, handY, 2.4, 2.0, p.shellHi);
  }
}
