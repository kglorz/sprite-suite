/**
 * Procedural 8-Directional RZR Sprite Engine (Machines Faction · Floating Saw-Core Droid)
 * Matches the dark slate-teal & glowing cyan/teal floating mechanical reference aesthetic:
 * - Floating armored droid (dark slate-teal upper & lower chassis hovering on a teal thruster)
 * - Police-style red alarm beacon mounted as its head — dormant/dark normally, ONLY glows & sweeps
 *   like a flashing police siren when Frenzy (PASSIVE) is active
 * - Rotating circular sawblade mounted horizontally inside its middle torso gap that rotates when attacking
 * - During SUPER, upper body and lower body separate vertically while the middle sawblade expands
 *   outwards wide and spins rapidly
 */
import { Direction8, DIRECTION_MAP } from './directions';
import { AnimState } from './directionalSprites';
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import { mirrorCanvasX } from './spriteVfx';

const RZR_PAL = {
  outline: hex('#0a131a'),
  shellDeep: hex('#0d1f29'),
  shellDark: hex('#16313e'),
  shellMid: hex('#234b5c'),
  shellLit: hex('#32677c'),
  shellHi: hex('#4f8fa3'),
  seamLine: hex('#0b1a22'),
  jointDark: hex('#0f1d27'),
  // Teal glow & hover thruster colors
  tealCore: hex('#e0fffe'),
  tealBright: hex('#5eead4'),
  tealLit: hex('#2dd4bf'),
  tealGlow: hex('#14b8a6'),
  tealDeep: hex('#0f766e'),
  // Torso sawblade steel
  sawEdge: hex('#e2e8f0'),
  sawLit: hex('#94a3b8'),
  sawMid: hex('#64748b'),
  sawDark: hex('#334155'),
  // Red alarm head (dormant vs active police siren)
  sirenDark: hex('#3b0a0a'),
  sirenGlass: hex('#5c1111'),
  sirenRim: hex('#7f1d1d'),
  redCore: hex('#fff1f2'),
  redBright: hex('#fca5a5'),
  redLit: hex('#ef4444'),
  redDeep: hex('#b91c1c'),
  // VFX
  hoverCore: [224, 255, 254, 225] as ColorRGBA,
  hoverTeal: [45, 212, 191, 175] as ColorRGBA,
  sawBlurTeal: [45, 212, 191, 210] as ColorRGBA,
  sawBlurWhite: [236, 254, 255, 235] as ColorRGBA,
  sirenBeamRed: [239, 68, 68, 175] as ColorRGBA,
  sirenBeamBright: [254, 202, 202, 225] as ColorRGBA,
  steamHi: [236, 254, 255, 225] as ColorRGBA,
  steamMid: [165, 243, 252, 180] as ColorRGBA,
  sparkWhite: [255, 255, 255, 250] as ColorRGBA,
  sparkTeal: [94, 234, 212, 245] as ColorRGBA,
  dustLit: [203, 213, 225, 210] as ColorRGBA,
  dustMid: [100, 116, 139, 170] as ColorRGBA,
  surpriseGold: [250, 204, 21, 240] as ColorRGBA,
};

interface RzrPose {
  splitGap?: number; // 0 = assembled torso, >0 = upper & lower bodies separate vertically
  sawRadius?: number; // base ~6.4, expands to ~12.2 during Super
  sawPhase?: number; // rotation angle of middle torso sawblade
  sawBlur?: number; // 0..1 spinning blur intensity
  sawActive?: boolean; // teeth spin & glow when attacking/frenzy/super
  sirenActive?: boolean; // ONLY true when Frenzy (passive) is active!
  sirenSweep?: number; // -1..1 police light sweep angle
  sirenBright?: number; // 0..1 strobe flash intensity
  hoverFlame?: number; // 0..1.2 thruster intensity
  tealPulse?: number; // 0..1
  leanFwd?: number;
  leanBack?: number;
  squash?: boolean;
  stretch?: boolean;
  oneHandGrab?: boolean;
  dangling?: boolean;
  dangleSway?: number;
}

function getTealTone(pulse: number): { core: ColorRGBA; mid: ColorRGBA; dim: ColorRGBA } {
  const b = Math.min(1, Math.max(0, pulse));
  if (b > 0.72) {
    return { core: RZR_PAL.tealCore, mid: RZR_PAL.tealBright, dim: RZR_PAL.tealLit };
  }
  if (b > 0.36) {
    return { core: RZR_PAL.tealBright, mid: RZR_PAL.tealGlow, dim: RZR_PAL.tealDeep };
  }
  return { core: RZR_PAL.tealLit, mid: RZR_PAL.tealDeep, dim: RZR_PAL.tealDeep };
}

function drawTorsoSawDisc(
  fg: ScaledPixelGrid,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  phase: number,
  blur: number,
  active: boolean,
  teal: { core: ColorRGBA; mid: ColorRGBA; dim: ColorRGBA }
) {
  const p = RZR_PAL;
  // Perspective horizontal/tilted saw disc tucked in mid-torso
  fg.ellipse(cx, cy, rx * 0.92, ry * 0.92, p.sawDark);
  fg.ellipse(cx, cy - 0.15, rx * 0.76, ry * 0.76, active ? p.sawLit : p.sawMid);
  fg.ellipse(cx, cy - 0.2, rx * 0.48, ry * 0.48, p.shellDeep);

  // Rotating serrated teeth around horizontal ellipse
  const teethCount = rx > 8 ? 14 : 10;
  for (let t = 0; t < teethCount; t++) {
    const ang = phase + (t / teethCount) * Math.PI * 2;
    const tipRx = rx + 0.65;
    const tipRy = ry + 0.35;
    const baseRx = rx * 0.82;
    const baseRy = ry * 0.82;
    const tx = cx + Math.cos(ang) * tipRx;
    const ty = cy + Math.sin(ang) * tipRy;
    const bx = cx + Math.cos(ang - 0.14) * baseRx;
    const by = cy + Math.sin(ang - 0.14) * baseRy;
    const toothCol = active ? (blur > 0.5 ? p.tealBright : p.sawEdge) : p.sawLit;
    fg.line(bx, by, tx, ty, toothCol);
    if (active) {
      fg.set(tx, ty, blur > 0.35 ? p.tealCore : p.sawEdge);
    }
  }

  // Spinning blur arcs when rotating fast in Attack / Frenzy / Super
  if (blur > 0.18) {
    const ringAlpha = Math.min(240, Math.round(85 + blur * 155));
    fg.ring(cx, cy, rx + 0.55, ry + 0.3, 0.5 + blur * 0.35, [94, 234, 212, ringAlpha], true);
    if (blur > 0.48) {
      for (let s = 0; s < 3; s++) {
        const a0 = phase * 1.4 + (s * Math.PI * 2) / 3;
        for (let u = 0; u <= 6; u++) {
          const a = a0 + (u / 6) * 0.9;
          fg.blend(
            cx + Math.cos(a) * (rx + 0.9),
            cy + Math.sin(a) * (ry + 0.45),
            u > 3 ? p.sawBlurWhite : p.sawBlurTeal
          );
        }
      }
    }
  }

  // Glowing inner rotor ring
  fg.ring(cx, cy, rx * 0.44, ry * 0.44, 0.4, active ? teal.core : teal.dim, true);
}

export function drawRzrDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const p = RZR_PAL;
  const W = SPRITE_SIZE;
  const H = SPRITE_SIZE;

  const shadowGrid = new ScaledPixelGrid(W, H);
  const bgFx = new ScaledPixelGrid(W, H);
  const fg = new ScaledPixelGrid(W, H);
  const fx = new ScaledPixelGrid(W, H);

  const BASE_CY = 18.2; // Floating droid hovers nicely above ground shadow
  const GROUND_Y = 27.3;

  let offX = 0;
  let offY = 0;
  let shakeX = 0;
  let shakeY = 0;
  let whiteFlash = false;
  let shadowRx = 6.8;
  let shadowAlpha = 84;
  const pose: RzrPose = {
    splitGap: 0,
    sawRadius: 6.35,
    sawPhase: 0.25,
    sawBlur: 0,
    sawActive: false,
    sirenActive: false,
    hoverFlame: 0.75,
    tealPulse: 0.55,
  };

  if (state === 'idle') {
    // Smooth hovering bob, sawblade idling quietly inside sphere equator, alarm head dark/dormant
    const hoverBob = [0, -0.45, -0.8, -0.5, 0.1, 0.45, 0.25, 0];
    const pulseMap = [0.35, 0.5, 0.72, 0.85, 0.78, 0.58, 0.42, 0.35];
    offY = hoverBob[frame];
    pose.hoverFlame = 0.68 + (frame % 2) * 0.16;
    pose.tealPulse = pulseMap[frame];
    pose.sawPhase = 0.35; // Stationary until attacking/super/frenzy
  } else if (state === 'move') {
    // Floating sphere banks forward, hops/surges with bright thruster flare
    if (frame === 0) {
      offX = -1.8;
      offY = 0.6;
      pose.leanBack = 0.6;
      pose.hoverFlame = 0.55;
    } else if (frame === 1) {
      offX = -0.8;
      offY = -0.7;
      pose.leanFwd = 0.5;
      pose.hoverFlame = 1.0;
    } else if (frame === 2) {
      offX = 0.6;
      offY = -2.1;
      pose.leanFwd = 1.0;
      pose.hoverFlame = 1.15;
      shadowRx = 5.4;
      shadowAlpha = 60;
    } else if (frame === 3) {
      offX = 1.8;
      offY = -2.4;
      pose.leanFwd = 1.1;
      pose.hoverFlame = 1.15;
      shadowRx = 5.0;
      shadowAlpha = 54;
    } else if (frame === 4) {
      offX = 2.4;
      offY = -0.9;
      pose.leanFwd = 0.7;
      pose.hoverFlame = 0.95;
    } else if (frame === 5) {
      offX = 2.5;
      offY = 1.1;
      pose.squash = true;
      pose.hoverFlame = 0.85;
      shadowRx = 8.4;
      shadowAlpha = 104;
    } else if (frame === 6) {
      offX = 2.3;
      offY = -0.2;
      pose.stretch = true;
      pose.hoverFlame = 0.75;
    } else {
      offX = 2.0;
      offY = 0;
    }
    pose.tealPulse = 0.68;
  } else if (state === 'attack') {
    // Middle torso sawblade spins up and rotates rapidly as the sphere darts & cleaves forward!
    const spinCurve = [0.6, 1.7, 3.2, 5.4, 7.9, 10.2, 11.8, 12.6];
    pose.sawPhase = spinCurve[frame];
    pose.sawActive = true;
    if (frame === 0) {
      offX = -1.1;
      offY = 0.2;
      pose.leanBack = 0.7;
      pose.sawBlur = 0.35;
      pose.sawRadius = 6.7;
    } else if (frame === 1) {
      offX = -1.9;
      offY = 0.4;
      pose.leanBack = 1.0;
      pose.sawBlur = 0.62;
      pose.sawRadius = 7.2;
    } else if (frame === 2) {
      offX = -0.4;
      offY = -0.3;
      pose.leanFwd = 0.6;
      pose.sawBlur = 0.85;
      pose.sawRadius = 7.6;
    } else if (frame === 3) {
      // Mid-torso sawblade slashes forward at peak RPM!
      offX = 3.2;
      offY = 0.1;
      pose.leanFwd = 1.2;
      pose.sawBlur = 1.0;
      pose.sawRadius = 8.1;
      pose.hoverFlame = 1.15;
      shadowRx = 8.0;
    } else if (frame === 4) {
      offX = 3.7;
      offY = 0.3;
      pose.leanFwd = 1.25;
      pose.sawBlur = 1.0;
      pose.sawRadius = 8.1;
      pose.hoverFlame = 1.1;
    } else if (frame === 5) {
      offX = 2.2;
      offY = 0;
      pose.leanFwd = 0.65;
      pose.sawBlur = 0.75;
      pose.sawRadius = 7.3;
    } else if (frame === 6) {
      offX = 0.7;
      pose.sawBlur = 0.38;
      pose.sawRadius = 6.6;
    } else {
      offX = 0;
      pose.sawBlur = 0.12;
      pose.sawRadius = 6.35;
    }
    pose.tealPulse = 0.9;
  } else if (state === 'passive') {
    // {PASSIVE} Frenzy:
    // - ONLY here does the red alarm head glow & flash like a police siren!
    // - Steam vents (frames 1..5)
    // - Torso sawblade spins faster each frame
    const cumulativeSpin = [0.4, 1.1, 2.1, 3.5, 5.4, 7.8, 10.7, 14.2];
    const blurProgression = [0.24, 0.36, 0.5, 0.64, 0.78, 0.9, 0.97, 1.0];
    const sirenSweeps = [-1.0, -0.35, 0.4, 1.0, 0.55, -0.25, -0.95, 0.25];
    const sirenFlashes = [1.0, 0.35, 1.0, 0.3, 1.0, 0.4, 1.0, 0.95];
    offY = frame % 2 === 0 ? 0.35 : -0.45;
    pose.sirenActive = true;
    pose.sirenSweep = sirenSweeps[frame];
    pose.sirenBright = sirenFlashes[frame];
    pose.sawActive = true;
    pose.sawPhase = cumulativeSpin[frame];
    pose.sawBlur = blurProgression[frame];
    pose.sawRadius = 6.7 + (frame / 7) * 0.9;
    pose.hoverFlame = 1.05;
    pose.tealPulse = 0.55 + (frame / 7) * 0.45;
  } else if (state === 'super') {
    // {SUPER} (12 frames):
    // Upper hemisphere and lower hemisphere separate vertically while the middle sawblade
    // expands outwards wide and spins rapidly!
    const spinCurve = [0.8, 2.0, 3.8, 6.2, 9.2, 12.6, 16.2, 19.9, 23.6, 27.1, 30.0, 31.8];
    const gapCurve = [0.3, 1.4, 2.9, 4.1, 4.7, 4.9, 4.9, 4.7, 4.0, 2.6, 1.1, 0.2];
    const radCurve = [6.4, 7.3, 8.9, 10.7, 11.9, 12.3, 12.3, 11.9, 11.0, 9.4, 7.5, 6.4];
    const blurCurve = [0.35, 0.55, 0.78, 0.94, 1.0, 1.0, 1.0, 1.0, 0.92, 0.72, 0.45, 0.2];

    pose.splitGap = gapCurve[frame];
    pose.sawRadius = radCurve[frame];
    pose.sawPhase = spinCurve[frame];
    pose.sawBlur = blurCurve[frame];
    pose.sawActive = true;
    pose.hoverFlame = frame >= 3 && frame <= 8 ? 1.2 : 0.85;
    pose.tealPulse = frame >= 3 && frame <= 8 ? 1.0 : 0.72;

    if (frame <= 2) {
      offY = -0.3 * frame;
    } else if (frame <= 8) {
      offY = -0.8;
      if (frame >= 4 && frame <= 7) {
        const jx = [-0.7, 0.7, -0.6, 0.6];
        const jy = [-0.4, 0.4, -0.3, 0.3];
        shakeX = jx[frame - 4];
        shakeY = jy[frame - 4];
      }
      shadowRx = 9.2;
      shadowAlpha = 98;
    } else {
      offY = -0.2;
    }
  } else if (state === 'hit') {
    if (frame === 0) {
      offX = -0.9;
      offY = -0.3;
    } else if (frame === 1 || frame === 2) {
      offX = -2.0;
      offY = -0.6;
      whiteFlash = true;
    } else if (frame === 3) {
      offX = -2.0;
    } else if (frame === 4) {
      offX = -1.3;
      offY = 0.4;
    } else if (frame === 5) {
      offX = -0.7;
    } else if (frame === 6) {
      offX = -0.3;
    }
    pose.hoverFlame = 0.35;
    pose.tealPulse = 0.25;
  } else if (state === 'lift') {
    if (frame === 0) {
      offY = 0;
    } else if (frame === 1) {
      offY = -0.7;
    } else if (frame === 2) {
      offY = -1.3;
      pose.stretch = true;
      pose.oneHandGrab = true;
      shadowRx = 5.6;
      shadowAlpha = 70;
    } else if (frame === 3) {
      offY = -1.8;
      pose.stretch = true;
      pose.oneHandGrab = true;
      shadowRx = 5.2;
      shadowAlpha = 62;
    } else if (frame === 4) {
      offY = -2.3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -0.85;
      shadowRx = 4.6;
      shadowAlpha = 54;
    } else if (frame === 5) {
      offY = -2.7;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 0.85;
      shadowRx = 4.3;
      shadowAlpha = 48;
    } else if (frame === 6) {
      offY = -2.9;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -0.4;
      shadowRx = 4.0;
      shadowAlpha = 44;
    } else {
      offY = -2.9;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 0;
      shadowRx = 4.0;
      shadowAlpha = 42;
    }
    pose.hoverFlame = 0.45;
  } else if (state === 'float') {
    const swayMap = [-0.9, -0.8, -0.4, 0, 0.9, 0.8, 0.4, 0];
    const bobMap = [0, -0.7, -0.9, -0.3, 0.7, 0.9, 0.3, 0];
    offX = 0;
    offY = -2.0 + bobMap[frame];
    pose.dangling = true;
    pose.oneHandGrab = true;
    pose.dangleSway = swayMap[frame];
    pose.hoverFlame = 0.4;
    shadowRx = 4.2;
    shadowAlpha = 44;
  } else if (state === 'drop') {
    if (frame === 0) {
      offY = -2.9;
      pose.dangling = true;
      pose.oneHandGrab = true;
      shadowRx = 4.0;
      shadowAlpha = 44;
    } else if (frame === 1) {
      offY = -2.2;
      pose.dangling = true;
      shadowRx = 4.8;
      shadowAlpha = 56;
    } else if (frame === 2) {
      offY = -1.2;
      pose.dangling = true;
      shadowRx = 5.6;
      shadowAlpha = 70;
    } else if (frame === 3) {
      offY = 2.0;
      pose.squash = true;
      pose.hoverFlame = 1.15;
      shadowRx = 9.0;
      shadowAlpha = 110;
    } else if (frame === 4) {
      offY = 0.2;
      pose.stretch = true;
      pose.hoverFlame = 0.95;
      shadowRx = 7.4;
      shadowAlpha = 88;
    } else if (frame === 5) {
      offY = -0.8;
      shadowRx = 6.6;
      shadowAlpha = 80;
    } else {
      offY = 0;
    }
  }

  // DEATH ANIMATION (8 frames): thruster sputters out and sphere drops onto the floor
  if (state === 'death') {
    const flipLookX = dir === 'SW' || dir === 'NW';
    const staggerBack = (delta: number) => (dir === 'W' || flipLookX ? 16 + delta : 16 - delta);
    shadowGrid.ellipse(16, GROUND_Y, frame >= 3 ? 8.2 : 6.4, 2.2, [10, 16, 22, 92], true);

    if (frame === 0) {
      drawFloatingRzr(fg, fx, bgFx, base, staggerBack(0.6), BASE_CY + 0.8, { leanBack: 0.5, hoverFlame: 0.4, tealPulse: 0.3 }, flipLookX);
    } else if (frame === 1) {
      drawFloatingRzr(fg, fx, bgFx, base, staggerBack(1.2), BASE_CY + 2.4, { leanBack: 0.9, squash: true, hoverFlame: 0.15, tealPulse: 0.15 }, flipLookX);
    } else if (frame === 2) {
      drawFloatingRzr(fg, fx, bgFx, base, staggerBack(1.8), BASE_CY + 4.4, { squash: true, hoverFlame: 0, tealPulse: 0.05 }, flipLookX);
    } else if (frame === 3) {
      // Sphere lands heavily on the ground, dimmed with dormant dark-red alarm dome
      drawFloatingRzr(fg, fx, bgFx, base, staggerBack(2.0), 21.6, { squash: true, hoverFlame: 0, tealPulse: 0.08, sawRadius: 5.9 }, flipLookX);
      fx.ellipse(8.8, GROUND_Y - 1, 2.4, 1.3, p.dustLit, true);
      fx.ellipse(23.2, GROUND_Y - 1, 2.4, 1.3, p.dustLit, true);
    } else if (frame === 4) {
      drawFloatingRzr(fg, fx, bgFx, base, staggerBack(2.0), 22.0, { squash: true, hoverFlame: 0, tealPulse: 0.02, sawRadius: 5.7 }, flipLookX);
    } else if (frame === 5) {
      drawFloatingRzr(fg, fx, bgFx, base, staggerBack(2.0), 22.2, { squash: true, hoverFlame: 0, tealPulse: 0, sawRadius: 5.5 }, flipLookX);
      fg.scaleAlpha(0.85);
    } else if (frame === 6) {
      drawFloatingRzr(fg, fx, bgFx, base, staggerBack(2.0), 22.4, { squash: true, hoverFlame: 0, tealPulse: 0, sawRadius: 5.4 }, flipLookX);
      fg.scaleAlpha(0.7);
    } else {
      drawFloatingRzr(fg, fx, bgFx, base, staggerBack(2.0), 22.6, { squash: true, hoverFlame: 0, tealPulse: 0, sawRadius: 5.3 }, flipLookX);
      fg.scaleAlpha(0.55);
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
  const dx = offX * dirForwardX + shakeX;
  const dy = offY + (isLateralMotion ? 0 : offX * dirForwardY * 0.45) + shakeY;

  shadowGrid.ellipse(16 + offX * dirForwardX, GROUND_Y, shadowRx, 2.2, [10, 16, 22, shadowAlpha], true);

  const flipLookX = dir === 'SW' || dir === 'NW';
  drawFloatingRzr(fg, fx, bgFx, base, 16 + dx, BASE_CY + dy, pose, flipLookX);

  if (whiteFlash) {
    fg.applyFlash([255, 255, 255, 255], 0.92);
  }

  fg.outline(p.outline);

  const cx = 16 + dx;
  const cy = BASE_CY + dy;

  // ATTACK VFX: Wide horizontal torso saw-slash arc around sphere (frames 3..5)
  if (state === 'attack' && (frame === 3 || frame === 4 || frame === 5)) {
    const fSign = flipLookX ? -1 : 1;
    const sweepCenterAng =
      base === 'S'
        ? Math.PI * 0.5
        : base === 'N'
        ? -Math.PI * 0.5
        : base === 'E'
        ? 0
        : base === 'W'
        ? Math.PI
        : base === 'SE'
        ? (flipLookX ? Math.PI * 0.75 : Math.PI * 0.25)
        : (flipLookX ? -Math.PI * 0.75 : -Math.PI * 0.25);
    const alphaScale = frame === 3 ? 0.95 : frame === 4 ? 1.0 : 0.65;
    const rSweep = frame === 3 ? 11.2 : frame === 4 ? 12.2 : 11.4;
    const a0 = sweepCenterAng - 1.35 * fSign;
    const a1 = sweepCenterAng + 1.35 * fSign;
    for (let i = 0; i <= 18; i++) {
      const u = i / 18;
      const a = a0 + (a1 - a0) * u;
      const sx = cx + Math.cos(a) * rSweep;
      const sy = cy + 0.5 + Math.sin(a) * (rSweep * 0.52);
      if (sx < 0.8 || sx > 31.2 || sy < 0.8 || sy > 31.2) continue;
      const col: ColorRGBA =
        u > 0.35 && u < 0.75
          ? [224, 255, 254, Math.round(240 * alphaScale)]
          : [45, 212, 191, Math.round(210 * alphaScale)];
      fx.ellipse(sx, sy, 0.85, 0.65, col, true);
    }
  }

  // PASSIVE VFX (Frenzy):
  // - Police alarm red head beam sweeps & flashes (handled inside drawFloatingRzr)
  // - Steam vents (frames 1..5)
  if (state === 'passive') {
    if (frame >= 1 && frame <= 5) {
      const rise = (frame - 1) * 1.1;
      const ventY = cy - 4.0 - rise * 0.55;
      const sAlpha = frame === 5 ? 0.65 : 1.0;
      const hi: ColorRGBA = [p.steamHi[0], p.steamHi[1], p.steamHi[2], Math.round(p.steamHi[3] * sAlpha)];
      const mid: ColorRGBA = [p.steamMid[0], p.steamMid[1], p.steamMid[2], Math.round(p.steamMid[3] * sAlpha)];
      fx.ellipse(cx - 4.8 - rise * 0.35, ventY - 0.8, 1.8, 1.35, hi, true);
      fx.ellipse(cx - 6.6 - rise * 0.45, ventY - 2.6, 1.4, 1.05, mid, true);
      fx.ellipse(cx + 4.8 + rise * 0.35, ventY - 0.8, 1.8, 1.35, hi, true);
      fx.ellipse(cx + 6.6 + rise * 0.45, ventY - 2.6, 1.4, 1.05, mid, true);
    }
  }

  // SUPER VFX: Expanding shockwave ring while separated upper & lower hemispheres spin the huge sawblade
  if (state === 'super' && frame >= 3 && frame <= 10) {
    const pulse = frame <= 6 ? 1.0 : Math.max(0.25, 1.0 - (frame - 6) * 0.2);
    const ringR = Math.min(14.5, (pose.sawRadius ?? 10) + 1.4);
    fx.ring(cx, cy + 0.4, ringR, ringR * 0.42, 0.9, [94, 234, 212, Math.round(215 * pulse)], true);
    if (frame >= 4 && frame <= 8) {
      fx.set(cx - ringR, cy + 0.4, p.sparkWhite);
      fx.set(cx + ringR, cy + 0.4, p.sparkWhite);
    }
  }

  // LIFT surprise glint
  if (state === 'lift' && frame === 1) {
    const gx = 16 + dx;
    const gy = Math.max(1.5, BASE_CY + dy - 11.5);
    fx.line(gx, gy, gx, gy + 2, p.surpriseGold);
    fx.set(gx, gy + 3, p.surpriseGold);
  }

  // DROP landing dust puffs
  if (
    (state === 'move' && (frame === 5 || frame === 6)) ||
    (state === 'drop' && (frame === 3 || frame === 4))
  ) {
    const primary = (state === 'move' && frame === 5) || (state === 'drop' && frame === 3);
    if (primary) {
      fx.ellipse(7.2, GROUND_Y - 1.1, 2.5, 1.4, p.dustLit, true);
      fx.ellipse(24.8, GROUND_Y - 1.1, 2.5, 1.4, p.dustLit, true);
      fx.ellipse(16, GROUND_Y + 0.5, 3.0, 1.0, p.dustMid, true);
    } else {
      fx.ellipse(6.2, GROUND_Y - 1.5, 1.8, 1.0, p.dustMid, true);
      fx.ellipse(25.8, GROUND_Y - 1.5, 1.8, 1.0, p.dustMid, true);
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

function drawSphereHemisphere(
  fg: ScaledPixelGrid,
  cx: number,
  anchorY: number,
  rx: number,
  ry: number,
  isTop: boolean,
  teal: { core: ColorRGBA; mid: ColorRGBA; dim: ColorRGBA }
) {
  const p = RZR_PAL;
  const s = fg.scale;
  const cxPx = cx * s;
  const cyPx = anchorY * s;
  const rxPx = rx * s;
  const ryPx = ry * s;
  const yCut = Math.round(cyPx);

  const x0 = Math.floor(cxPx - rxPx - 1);
  const x1 = Math.ceil(cxPx + rxPx + 1);
  const y0 = isTop ? Math.floor(cyPx - ryPx - 1) : yCut;
  const y1 = isTop ? yCut : Math.ceil(cyPx + ryPx + 1);

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const nx = (px - cxPx) / rxPx;
      const ny = (py - cyPx) / ryPx;
      const r2 = nx * nx + ny * ny;
      if (r2 > 1.0) continue;

      const nz = Math.sqrt(Math.max(0, 1.0 - r2));
      // 3D spherical lighting from top-left-front
      const ndotl = nx * -0.44 + ny * -0.58 + nz * 0.68;

      let col: ColorRGBA;
      if (Math.abs(ny) < 0.085) {
        // Crisp equatorial saw-slot bezel
        col = r2 > 0.72 ? p.shellDeep : p.seamLine;
      } else if (ndotl > 0.66 && r2 < 0.78) {
        col = p.shellHi;
      } else if (ndotl > 0.42) {
        col = p.shellLit;
      } else if (ndotl > 0.14) {
        col = p.shellMid;
      } else if (ndotl > -0.18) {
        col = p.shellDark;
      } else {
        col = p.shellDeep;
      }

      // Subtle curved teal rim gleam near outer silhouette edge (matching image_47ffdfb0.png)
      if (r2 > 0.84 && ny < 0.2 && nx * -0.3 + ny * -0.5 > 0.05) {
        col = teal.dim;
      }
      fg.grid.set(px, py, col);
    }
  }
}

function drawFloatingRzr(
  fg: ScaledPixelGrid,
  fx: ScaledPixelGrid,
  bgFx: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  opts: RzrPose,
  flipLookX = false
) {
  const fSign = flipLookX ? -1 : 1;
  const p = RZR_PAL;

  const teal = getTealTone(opts.tealPulse ?? 0.55);
  const splitGap = opts.splitGap ?? 0;
  const sawRadius = opts.sawRadius ?? 6.35;
  const sawPhase = opts.sawPhase ?? 0.25;
  const sawBlur = opts.sawBlur ?? 0;
  const sawActive = Boolean(opts.sawActive);
  const hoverFlame = opts.hoverFlame ?? 0.75;

  const leanShift =
    (opts.leanFwd ?? 0) * (base === 'W' || flipLookX ? -0.9 : base === 'E' || base === 'SE' ? 0.9 : 0) -
    (opts.leanBack ?? 0) * (base === 'W' || flipLookX ? -0.8 : base === 'E' || base === 'SE' ? 0.8 : 0);
  const grab = Boolean(opts.oneHandGrab);
  const sw = opts.dangleSway ?? 0;
  const bodySway = opts.dangling ? sw : 0;
  const bx = cx + bodySway + leanShift;
  const isSide = base === 'E' || base === 'W';

  // Pure sphere dimensions (no side fins or wings!)
  const rx = 6.2 + (opts.squash ? 0.55 : opts.stretch ? -0.4 : 0);
  const ry = 6.2 + (opts.squash ? -0.45 : opts.stretch ? 0.45 : 0);

  // Upper & lower hemispheres meet cleanly at equator midY, and separate vertically during Super
  const midY = cy + 0.4;
  const seamHalf = 0.2 + splitGap * 0.55;
  const topAnchorY = midY - seamHalf;
  const botAnchorY = midY + seamHalf;

  // 1. HOVER THRUSTER PLASMA PLUME BELOW LOWER SPHERE POLE (matching image_47ffdfb0.png!)
  if (hoverFlame > 0.08) {
    const flameY = botAnchorY + ry + 0.1;
    const fLen = 1.9 + hoverFlame * 2.1;
    bgFx.ellipse(bx, flameY + fLen * 0.35, 2.4 * hoverFlame, fLen * 0.65, p.hoverTeal, true);
    fx.ellipse(bx, flameY + 0.45, 1.7 * hoverFlame, 1.2 * hoverFlame, p.hoverCore, true);
    fx.ellipse(bx, flameY + fLen * 0.45, 1.0 * hoverFlame, fLen * 0.55, p.hoverTeal, true);
  }

  // 2. LOWER HEMISPHERE OF THE SPHERE
  drawSphereHemisphere(fg, bx, botAnchorY, rx, ry, false, teal);

  // When separated during Super, draw the circular interior deck of the lower hemisphere & central spindle
  if (splitGap > 0.35) {
    fg.ellipse(bx, botAnchorY, rx * 0.96, rx * 0.25, p.shellDeep);
    fg.ring(bx, botAnchorY, rx * 0.72, rx * 0.18, 0.35, teal.mid, true);
    fg.rect(bx - 1.0, topAnchorY, 2.0, botAnchorY - topAnchorY, teal.mid);
    fg.line(bx, topAnchorY, bx, botAnchorY, teal.core);
  }

  // 3. MIDDLE TORSO ROTATING SAWBLADE (seated inside the sphere's equator; spins on Attack/Frenzy, expands wide on Super!)
  drawTorsoSawDisc(
    fg,
    bx,
    midY,
    sawRadius,
    sawRadius * (isSide ? 0.32 : 0.36),
    sawPhase,
    sawBlur,
    sawActive || splitGap > 0.35,
    teal
  );

  // 4. UPPER HEMISPHERE OF THE SPHERE
  if (splitGap > 0.35) {
    // Underside cutaway face visible under lifted upper hemisphere
    fg.ellipse(bx, topAnchorY + 0.2, rx * 0.96, rx * 0.24, p.shellDeep);
    fg.ring(bx, topAnchorY + 0.2, rx * 0.68, rx * 0.16, 0.35, teal.dim, true);
  }
  drawSphereHemisphere(fg, bx, topAnchorY, rx, ry, true, teal);

  // Glowing teal optic/core eye on the front curvature of the sphere (matching image_47ffdfb0.png)
  const eyeY = topAnchorY - ry * 0.34;
  if (base !== 'N' && base !== 'NE') {
    const vShift = base === 'S' ? 0 : base === 'SE' ? 2.1 * fSign : base === 'E' ? 4.0 : -4.0;
    const vW = isSide ? 1.55 : base === 'SE' ? 2.3 : 2.8;
    const vH = isSide ? 1.15 : 1.25;
    fg.ellipse(bx + vShift, eyeY, vW + 0.45, vH + 0.35, p.shellDeep);
    fg.ellipse(bx + vShift, eyeY, vW, vH, teal.mid);
    fg.ellipse(bx + vShift, eyeY, vW * 0.62, vH * 0.62, teal.core);
    fg.set(bx + vShift - vW * 0.2, eyeY - 0.3, p.tealCore);
  } else {
    // Rear vent slit when facing N / NE / NW
    const vShift = base === 'N' ? 0 : 1.6 * fSign;
    fg.ellipse(bx + vShift, eyeY, 2.0, 0.65, p.shellDeep);
    fg.line(bx + vShift - 1.5, eyeY, bx + vShift + 1.5, eyeY, teal.dim);
  }

  // 5. RED ALARM HEAD ON TOP POLE OF THE SPHERE
  // Dormant deep dark red housing normally; ONLY glows & sweeps like a police siren during Frenzy!
  const headX = bx;
  const headY = topAnchorY - ry - 0.85;

  // Metallic siren collar seated on the sphere crown
  fg.rect(headX - 1.9, headY + 0.6, 3.8, 1.0, p.shellDeep);
  fg.line(headX - 1.5, headY + 0.6, headX + 1.5, headY + 0.6, p.shellHi);

  if (opts.sirenActive) {
    const bright = opts.sirenBright ?? 1.0;
    const sweep = opts.sirenSweep ?? 0;
    const domeCol = bright > 0.65 ? p.redLit : p.redDeep;
    const coreCol = bright > 0.65 ? p.redCore : p.redBright;
    fg.ellipse(headX, headY - 0.45, 1.85, 1.75, domeCol);
    fg.ellipse(headX + sweep * 0.45, headY - 0.6, 0.95, 1.05, coreCol);

    // Police siren rotating light beams & pulsing halo!
    const haloAlpha = Math.round(90 + bright * 130);
    bgFx.ellipse(headX, headY - 0.5, 4.4, 3.6, [239, 68, 68, haloAlpha], true);
    if (bright > 0.55) {
      const bDir = sweep >= 0 ? 1 : -1;
      fx.line(headX, headY - 0.5, headX + bDir * 6.4, headY - 2.4, p.sirenBeamRed);
      fx.line(headX, headY - 0.5, headX + bDir * 6.8, headY + 0.5, p.sirenBeamRed);
      fx.line(headX, headY - 0.5, headX + bDir * 4.8, headY - 1.0, p.sirenBeamBright);
      fx.line(headX, headY - 0.5, headX - bDir * 3.8, headY - 1.4, [239, 68, 68, 120]);
      fx.ellipse(headX, headY - 0.5, 1.2, 1.1, p.sirenBeamBright, true);
    }
  } else {
    // Dormant unlit police-alarm dome (dark glassy ruby — does NOT glow outside Frenzy!)
    fg.ellipse(headX, headY - 0.45, 1.8, 1.7, p.sirenDark);
    fg.ellipse(headX - 0.2, headY - 0.65, 1.25, 1.2, p.sirenGlass);
    fg.set(headX - 0.5, headY - 1.15, p.sirenRim);
  }

  // 6. CURSOR GRAB HOOK OVERHEAD (when carried)
  if (grab) {
    const handY = Math.max(1.2, headY - 3.8);
    fg.line(headX, headY - 1.8, headX, handY + 1.8, p.shellMid);
    fg.rect(headX - 1.1, handY, 2.2, 1.8, p.shellHi);
  }
}
