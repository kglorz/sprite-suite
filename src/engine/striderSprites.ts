/**
 * Procedural 8-Directional `==>` (Plasma Laser Strider) Sprite Engine (Machines Faction · Ranger)
 * Anatomy:
 * - Tall, long-legged strider (6 slender multi-jointed heron/tripod angled legs with articulated feet)
 * - Long horizontal body that IS the laser gun: sleek chevron/arrow-shaped (`==>`) hull pointing
 *   strictly along `facing`, ending in a big glowing teal-cyan muzzle lens + tiny sensor eye nearby
 *   (no head, no arms, no held weapon)
 * - Back-mounted Plasma Rig: clear glass cylinder tank with induction coils, feed pipes, and 4 clear
 *   fill-level notches holding bubbling teal-cyan plasma that powers the laser
 * Animations:
 * - IDLE (8f): Tall stance swaying slightly on long legs, plasma bubbling low (1 notch), soft lens glow
 * - MOVE / HOP (8f): Long springy stride bending & pushing off into a high arc, plasma sloshing in rig
 * - ATTACK (8f): Legs lower body, barrel aims, plasma jumps +1 notch & flows to muzzle, lens flares bright + recoil (no beam)
 * - SUPER (12f Tri-Piercing Volley): Wide locked stance, rig fills to 4 notches, barrel splits into 3 lens barrels,
 *   all 3 charge/hold/flare in narrow fan (lit lenses only, no beams), plasma drops back to low
 * - PASSIVE (8f Rapid Rhythm): Clear stepped notch charge: f1=1, f3=2, f5=3, f7=4 full & overflowing w/ steam, f8 holds full
 * - HIT (8f): Rocks back on long legs, plasma sloshes, rig flickers & sparks
 * - DEATH (8f): Legs buckle one by one, hull drops, glass rig cracks, plasma leaks & fades, lens goes dark
 * - LIFT / FLOAT / DROP (8f): Domed UFO droid hovers overhead pulling the strider in its tractor beam
 */
import { Direction8, DIRECTION_MAP } from './directions';
import { AnimState } from './directionalSprites';
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import { drawMachineUfoAndBeam } from './machineUfo';
import { mirrorCanvasX } from './spriteVfx';

const STRIDER_PAL = {
  outline: hex('#0a131a'),
  // Machines faction dark slate-teal hull armor
  hullAbyss: hex('#0a1921'),
  hullDeep: hex('#0e212b'),
  hullDark: hex('#16313e'),
  hullMid: hex('#234c5d'),
  hullLit: hex('#32677c'),
  hullHi: hex('#4f8fa3'),
  hullRim: hex('#73b7c4'),
  // Leg struts & joints
  legDark: hex('#10232d'),
  legMid: hex('#234656'),
  legLit: hex('#3d7084'),
  legJoint: hex('#649fb3'),
  // Copper/steel coils & pipes on plasma rig
  coilDark: hex('#451a03'),
  coilMid: hex('#92400e'),
  coilLit: hex('#d97706'),
  coilHi: hex('#fbbf24'),
  pipeDark: hex('#1e293b'),
  pipeMid: hex('#475569'),
  pipeLit: hex('#94a3b8'),
  // Glass tank
  glassBg: [10, 26, 36, 175] as ColorRGBA,
  glassRim: [165, 243, 252, 165] as ColorRGBA,
  glassSpec: [236, 254, 255, 215] as ColorRGBA,
  notchMark: [148, 163, 184, 220] as ColorRGBA,
  notchLit: [224, 255, 254, 240] as ColorRGBA,
  // Glowing teal-cyan plasma & muzzle lens
  tealDim: hex('#115e59'),
  tealDeep: hex('#0f766e'),
  tealMid: hex('#14b8a6'),
  tealBright: hex('#2dd4bf'),
  tealLight: hex('#5eead4'),
  tealCore: hex('#e0fffe'),
  whiteCore: hex('#ffffff'),
  // Sparks, steam, dust, surprise
  sparkGold: [253, 224, 71, 248] as ColorRGBA,
  sparkOrange: [249, 115, 22, 240] as ColorRGBA,
  steamHi: [236, 254, 255, 220] as ColorRGBA,
  steamMid: [165, 243, 252, 160] as ColorRGBA,
  dustLit: [203, 213, 225, 205] as ColorRGBA,
  dustMid: [100, 116, 139, 160] as ColorRGBA,
  surpriseGold: [251, 191, 36, 245] as ColorRGBA,
  whiteFlash: [255, 255, 255, 255] as ColorRGBA,
};

export interface StriderRenderOptions {
  hideCarryUfo?: boolean;
  /** Optional 1..4 combat Rapid Rhythm plasma level override */
  rapidStacks?: number;
}

interface StriderPose {
  /** Horizontal body shift along facing (recoil < 0, thrust > 0) */
  alongOffset?: number;
  /** Screen X/Y body shift */
  offX?: number;
  offY?: number;
  /** Base height of horizontal gun body above ground (lower = crouched, higher = tall) */
  bodyHeight?: number;
  /** Pitch angle of barrel (radians: + pitches nose up, - pitches nose down) */
  pitchRad?: number;
  /** Roll/sway tilt on legs */
  swayX?: number;
  /** Leg stance spread multiplier (1.0 = normal, 1.38 = wide locked Super stance) */
  stanceSpread?: number;
  /** Leg bend boost for hop/crouch/landing */
  kneeBend?: number;
  /** Leg air tuck factor (0 = planted, 1 = springy mid-air leap) */
  airFactor?: number;
  /** Plasma tank fill level in notches (0..4.35, 1=low, 4=full, >4=overflowing) */
  plasmaLevel: number;
  /** Slosh tilt inside glass plasma tank (-1..1) */
  sloshTilt?: number;
  /** Whether plasma is flowing down pipe to muzzle */
  pipeFlow?: number;
  /** Muzzle lens glow intensity (0 = dark, 0.45 = soft idle, 1.0 = bright charge, 1.5 = peak flare!) */
  lensGlow: number;
  /** Sensor eye glow (0 = dark, 1 = active, 1.5 = alert) */
  eyeGlow?: number;
  /** Super: split barrel into 3 lens barrels (0 = closed single hull, 0..1 = split open!) */
  splitAmount?: number;
  /** Rig flicker dim factor (hit) */
  rigFlicker?: boolean;
  /** Steam burst from pipes (passive frame 7-8) */
  steamBurst?: number;
  /** Electrical sparks on rig/hull (hit/death) */
  hitSparks?: number;
  /** White flash hurt frame */
  whiteFlash?: boolean;
  /** Buckling progress for death (0..1) */
  buckleStage?: number;
  /** Glass crack & leaking plasma stage (0..1) */
  glassCrack?: number;
  /** Leg dangling sway during lift/float */
  dangling?: boolean;
  dangleSway?: number;
  lookUp?: boolean;
  shadowRx?: number;
  shadowAlpha?: number;
}

function hash01(a: number, b: number, c: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Draws a crisp slender articulated heron/strider leg segment (`hip -> knee -> foot`)
 * directly with a clean 1px dark rim + metallic slate core and teal/steel knee hinge.
 */
function drawStriderLeg(
  g: ScaledPixelGrid,
  hipX: number,
  hipY: number,
  kneeX: number,
  kneeY: number,
  footX: number,
  footY: number,
  isNearSide: boolean,
  buckled = false,
  alphaScale = 1.0
): void {
  const p = STRIDER_PAL;
  const tint = (c: ColorRGBA): ColorRGBA =>
    alphaScale >= 0.99
      ? c
      : [c[0], c[1], c[2], Math.max(18, Math.round(c[3] * alphaScale))];

  const drawThinLimb = (x0: number, y0: number, x1: number, y1: number, coreCol: ColorRGBA) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.15) return;
    const ux = dx / dist;
    const uy = dy / dist;
    const px = -uy;
    const py = ux;
    // Outer crisp dark rim
    g.line(x0 + px * 0.34, y0 + py * 0.34, x1 + px * 0.34, y1 + py * 0.34, tint(p.outline));
    g.line(x0 - px * 0.34, y0 - py * 0.34, x1 - px * 0.34, y1 - py * 0.34, tint(p.outline));
    // Slender core strut
    g.line(x0, y0, x1, y1, tint(coreCol));
  };

  const upperCol = isNearSide ? p.legLit : p.legMid;
  const lowerCol = isNearSide ? p.legMid : p.legDark;

  drawThinLimb(hipX, hipY, kneeX, kneeY, upperCol);
  drawThinLimb(kneeX, kneeY, footX, footY, lowerCol);

  // Articulated knee joint rivet
  g.ellipse(kneeX, kneeY, 0.62, 0.62, tint(p.outline));
  g.set(kneeX, kneeY, tint(isNearSide ? p.legJoint : p.legLit));

  // Compact two-toed strider foot pad
  if (!buckled) {
    g.line(footX - 0.85, footY + 0.15, footX + 0.85, footY + 0.15, tint(p.outline));
    g.set(footX, footY - 0.1, tint(isNearSide ? p.hullLit : p.hullDark));
  } else {
    g.set(footX, footY, tint(p.legDark));
  }
}

/**
 * Draws the sleek chevron-shaped (`==>`) horizontal laser-gun hull, split side barrels (Super),
 * big glowing muzzle lens, small sensor eye near the lens, and back-mounted 4-notch plasma rig!
 */
function drawStriderGunAndRig(
  fg: ScaledPixelGrid,
  fx: ScaledPixelGrid,
  bx: number,
  by: number,
  dirRad: number,
  pose: StriderPose,
  frame: number
): void {
  const p = STRIDER_PAL;
  const ux = Math.cos(dirRad);
  const uy = Math.sin(dirRad);
  const rx = -uy;
  const ry = ux;

  // Isometric horizontal ground projection helpers
  const isoX = (along: number, side: number): number => bx + ux * along + rx * side;
  const isoY = (along: number, side: number, up: number): number =>
    by + uy * along * 0.56 + ry * side * 0.56 - up - Math.sin(pose.pitchRad ?? 0) * along * 0.35;

  const split = pose.splitAmount ?? 0;

  // Helper to draw a sleek chevron laser barrel (main hull OR split side wing-barrel)
  const drawBarrelBody = (
    alongMin: number,
    alongMax: number,
    sideCenter: number,
    barrelYaw: number,
    halfW: number,
    halfH: number,
    isWing: boolean,
    lensIntensity: number
  ) => {
    const bux = Math.cos(dirRad + barrelYaw);
    const buy = Math.sin(dirRad + barrelYaw);
    const brx = -buy;
    const bry = bux;
    const bPtX = (a: number, s: number) => bx + ux * 0 + rx * sideCenter + bux * a + brx * s;
    const bPtY = (a: number, s: number, u: number) =>
      by + ry * sideCenter * 0.56 + buy * a * 0.56 + bry * s * 0.56 - u - Math.sin(pose.pitchRad ?? 0) * a * 0.35;

    // Tapered chevron hull (`==>`) spine slices from tail to muzzle
    const steps = isWing ? 14 : 26;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = alongMin + (alongMax - alongMin) * t;
      // Chevron profile: notched rear tail flare (t < 0.2), narrow central fuselage,
      // wide swept chevron shoulder (t ~ 0.68), tapering sharply to the muzzle nose (t = 1)
      let wScale = 1.0;
      let hScale = 1.0;
      if (t < 0.16) {
        wScale = 1.15 - t * 1.4;
        hScale = 0.92 - t * 0.6;
      } else if (t < 0.55) {
        wScale = 0.88 + (t - 0.16) * 0.25;
        hScale = 0.85 + (t - 0.16) * 0.35;
      } else if (t < 0.72) {
        // Chevron arrow wings jut outward cleanly!
        const wt = (t - 0.55) / 0.17;
        wScale = 0.98 + wt * 0.42;
        hScale = 0.98 + wt * 0.16;
      } else {
        // Taper forward toward the circular lens housing
        const nt = (t - 0.72) / 0.28;
        wScale = 1.4 - nt * 0.76;
        hScale = 1.14 - nt * 0.36;
      }

      const w = halfW * wScale;
      const h = halfH * hScale;
      const cx = bPtX(a, 0);
      const cy = bPtY(a, 0, 0);

      // Draw hull cross-section ellipse in screen space oriented to lateral width & vertical height
      const scrRx = Math.max(0.55, Math.abs(brx) * w + Math.abs(bux) * 0.45);
      const scrRy = Math.max(0.55, h + Math.abs(bry) * w * 0.42);
      const col =
        t > 0.72
          ? p.hullLit
          : t > 0.54
          ? p.hullHi
          : i % 5 === 0
          ? p.hullDark
          : p.hullMid;
      fg.ellipse(cx, cy, scrRx, scrRy, col);

      // Crisp upper armor bevel ridge along the spine
      if (t > 0.1 && t < 0.92) {
        fg.set(cx, cy - scrRy * 0.62, t > 0.56 ? p.hullRim : p.hullHi);
      }
      // Subtle glowing teal conduit channel feeding forward from tank to muzzle
      if (!isWing && t > 0.28 && t < 0.94 && (pose.pipeFlow ?? 0) > 0.1) {
        const flowPulse = Math.abs(t - ((frame * 0.18) % 1)) < 0.22;
        const glowCol =
          (pose.pipeFlow ?? 0) > 0.75 || flowPulse ? p.tealCore : p.tealBright;
        fg.set(cx, cy + scrRy * 0.08, glowCol);
      }
    }

    // Rear chevron notch wing-fins (tail end of `==>`)
    if (!isWing) {
      for (const sgn of [-1, 1]) {
        const finTipX = bPtX(alongMin - 1.25, sgn * halfW * 1.42);
        const finTipY = bPtY(alongMin - 1.25, sgn * halfW * 1.42, 0.45);
        const finRootX = bPtX(alongMin + 1.2, sgn * halfW * 0.75);
        const finRootY = bPtY(alongMin + 1.2, sgn * halfW * 0.75, 0.2);
        fg.line(finTipX, finTipY, finRootX, finRootY, p.hullLit);
        fg.line(finTipX, finTipY + 0.4, finRootX, finRootY + 0.4, p.hullDeep);
      }
    }

    // Swept chevron arrow blades framing the front muzzle (`>`)
    for (const sgn of [-1, 1]) {
      const shX = bPtX(alongMin + (alongMax - alongMin) * 0.66, sgn * halfW * 1.45);
      const shY = bPtY(alongMin + (alongMax - alongMin) * 0.66, sgn * halfW * 1.45, 0.15);
      const tipX = bPtX(alongMax - 0.55, sgn * halfW * 0.65);
      const tipY = bPtY(alongMax - 0.55, sgn * halfW * 0.65, 0);
      fg.line(shX, shY, tipX, tipY, p.hullHi);
      fg.line(shX, shY + 0.5, tipX, tipY + 0.5, p.hullDark);
    }

    // BIG GLOWING MUZZLE LENS at the nose of the barrel!
    const lensX = bPtX(alongMax + 0.15, 0);
    const lensY = bPtY(alongMax + 0.15, 0, 0);
    const lensRx = Math.max(0.85, (isWing ? 1.05 : 1.45) * (0.68 + Math.abs(buy) * 0.32));
    const lensRy = isWing ? 1.05 : 1.42;

    // Dark gunmetal lens collar bezel
    fg.ellipse(lensX, lensY, lensRx + 0.45, lensRy + 0.45, p.hullAbyss);
    if (lensIntensity <= 0.04) {
      // Dead / powered-off lens
      fg.ellipse(lensX, lensY, lensRx, lensRy, p.tealDim);
    } else {
      const outerCol = lensIntensity >= 0.85 ? p.tealBright : p.tealDeep;
      const midCol = lensIntensity >= 0.7 ? p.tealLight : p.tealMid;
      fg.ellipse(lensX, lensY, lensRx, lensRy, outerCol);
      fg.ellipse(lensX + bux * 0.18, lensY + buy * 0.1, lensRx * 0.65, lensRy * 0.65, midCol);
      if (lensIntensity >= 0.55) {
        fg.ellipse(
          lensX + bux * 0.25,
          lensY + buy * 0.12,
          lensRx * 0.36,
          lensRy * 0.36,
          lensIntensity >= 1.1 ? p.whiteCore : p.tealCore
        );
      }

      // Crisp muzzle flare halo ring (NO beam — strictly the glowing lens flare!)
      if (lensIntensity >= 1.05) {
        const ringR = (isWing ? 1.75 : 2.35) * Math.min(1.45, lensIntensity);
        fx.ring(lensX, lensY, ringR, ringR * 0.85, 0.48, [94, 234, 212, 200], true);
        fx.ellipse(
          lensX + bux * 0.3,
          lensY + buy * 0.15,
          lensRx * 0.75,
          lensRy * 0.75,
          [224, 255, 254, 225],
          true
        );
        // Tiny electric cross-glints at muzzle lens
        const sp = isWing ? 1.8 : 2.5;
        fx.line(lensX - brx * sp, lensY - bry * sp * 0.7, lensX + brx * sp, lensY + bry * sp * 0.7, [255, 255, 255, 225]);
      }
    }

    // Small sensor light EYE tucked cleanly beside/above the muzzle collar (only on main hull)
    if (!isWing) {
      const eyeX = bPtX(alongMax - 1.5, halfW * 0.62);
      const eyeY = bPtY(alongMax - 1.5, halfW * 0.62, halfH * 0.72);
      const eyeLvl = pose.eyeGlow ?? 1.0;
      if (eyeLvl > 0.05) {
        fg.set(eyeX, eyeY, p.outline);
        fg.set(eyeX, eyeY, eyeLvl >= 1.2 ? p.whiteCore : p.tealCore);
      } else {
        fg.set(eyeX, eyeY, p.hullAbyss);
      }
    }
  };

  // 1. Split side barrels (drawn first/around center hull during Super!)
  if (split > 0.06) {
    const sideOffset = split * 2.55;
    const fanYaw = split * 0.18;
    const wingLens = pose.lensGlow;
    for (const sgn of [-1, 1]) {
      drawBarrelBody(-2.6, 5.4, sgn * sideOffset, sgn * fanYaw, 0.95, 0.95, true, wingLens);
    }
  }

  // 2. Main horizontal chevron laser-gun hull (`==>`)
  drawBarrelBody(-5.4, 5.8, 0, 0, 1.48, 1.38, false, pose.lensGlow);

  // 3. BACK-MOUNTED PLASMA RIG (glass cylinder tank + 4 notches + copper coils + feed pipes)
  const rigAlong = -1.1;
  const rigBaseX = isoX(rigAlong, 0);
  const rigBaseY = isoY(rigAlong, 0, 1.35);
  const tankW = 1.95; // cylinder half-width in bp
  const tankH = 4.65; // cylinder height in bp (~14.5px tall so 4 fill notches read ultra-clearly!)
  const tankBotY = rigBaseY - 0.55;
  const tankTopY = tankBotY - tankH;

  // Rear/side feed pipes connecting plasma rig down into the barrel
  fg.line(rigBaseX - 1.4, tankBotY - 0.4, isoX(rigAlong + 1.8, -0.5), by - 0.4, p.pipeDark);
  fg.line(rigBaseX + 1.4, tankBotY - 0.4, isoX(rigAlong - 1.5, 0.5), by - 0.4, p.pipeMid);
  if ((pose.pipeFlow ?? 0) > 0.2) {
    fg.set(rigBaseX - 0.9, tankBotY + 0.1, p.tealBright);
    fg.set(isoX(rigAlong + 0.8, 0), by - 0.8, p.tealCore);
  }

  // Bottom & top copper/steel induction coil base collars
  fg.ellipse(rigBaseX, tankBotY, tankW + 0.45, 0.72, p.coilDark);
  fg.ellipse(rigBaseX, tankBotY - 0.25, tankW + 0.3, 0.55, p.coilLit);

  // Clear Glass Tank body + glowing teal-cyan plasma inside (4 notches!)
  const fillRaw = pose.rigFlicker && frame % 2 === 1 ? Math.max(0.4, pose.plasmaLevel * 0.45) : pose.plasmaLevel;
  const fillClamped = Math.max(0, Math.min(4.35, fillRaw));
  const slosh = pose.sloshTilt ?? 0;
  const glassCrack = pose.glassCrack ?? 0;
  const s = fg.scale;
  const gxMin = Math.floor((rigBaseX - tankW) * s);
  const gxMax = Math.ceil((rigBaseX + tankW) * s);
  const gyTop = Math.floor(tankTopY * s);
  const gyBot = Math.ceil(tankBotY * s);

  for (let py = gyTop; py <= gyBot; py++) {
    const byPx = (py + 0.5) / s;
    const normH = (tankBotY - byPx) / tankH; // 0 at bottom .. 1 at top
    for (let px = gxMin; px <= gxMax; px++) {
      const bxPx = (px + 0.5) / s;
      const nx = (bxPx - rigBaseX) / tankW; // -1..1
      if (Math.abs(nx) > 1) continue;

      const localSurface = fillClamped / 4 + nx * slosh * 0.18;
      const inGlassRim = Math.abs(nx) > 0.78;
      const inGlassSpec = nx > -0.58 && nx < -0.25 && normH > 0.08 && normH < 0.92;

      if (normH <= localSurface && fillClamped > 0.05) {
        // Inside glowing teal-cyan plasma!
        const hotBoost = fillClamped >= 3.85 ? 1 : 0;
        const nearTop = normH > localSurface - 0.12;
        const bubble =
          hash01(Math.floor(px / 2), Math.floor(py / 2) + frame, 17) > (hotBoost ? 0.76 : 0.87);
        let col: ColorRGBA;
        if (bubble || (nearTop && hotBoost)) {
          col = p.whiteCore;
        } else if (nearTop || Math.abs(nx) < 0.25) {
          col = hotBoost ? p.tealCore : p.tealLight;
        } else if (Math.abs(nx) < 0.65) {
          col = hotBoost ? p.tealLight : p.tealBright;
        } else {
          col = p.tealMid;
        }
        fg.grid.set(px, py, col);
      } else {
        // Empty glass chamber upper portion
        fg.grid.set(px, py, inGlassRim ? p.glassRim : p.glassBg);
      }

      // Vertical curved specular glass highlight on left face
      if (inGlassSpec && (normH > localSurface || frame % 2 === 0)) {
        fg.grid.blend(px, py, [236, 254, 255, normH <= localSurface ? 115 : 155]);
      }

      // Cracked glass fracture lines during Death!
      if (glassCrack > 0.15) {
        const crackLine =
          Math.abs(nx - (normH - 0.45) * 1.1) < 0.14 ||
          (glassCrack > 0.5 && Math.abs(nx + (normH - 0.6) * 0.9) < 0.13);
        if (crackLine && normH > 0.12 && normH < 0.9) {
          fg.grid.set(px, py, p.outline);
        }
      }
    }
  }

  // **4 VERY CLEAR FILL-LEVEL NOTCH MARKERS** along both outer rims of the glass tank!
  for (let n = 1; n <= 4; n++) {
    const ny = tankBotY - (tankH * n) / 4;
    const isReached = fillClamped >= n - 0.1;
    const tickCol = isReached ? p.notchLit : p.notchMark;
    // Left & right crisp calibration notch bars (2px ticks)
    fg.line(rigBaseX - tankW - 0.35, ny, rigBaseX - tankW + 0.5, ny, p.outline);
    fg.line(rigBaseX + tankW - 0.5, ny, rigBaseX + tankW + 0.35, ny, p.outline);
    fg.set(rigBaseX - tankW + 0.22, ny, tickCol);
    fg.set(rigBaseX + tankW - 0.22, ny, tickCol);
  }

  // Induction coil rings wrapping mid & top of tank
  const midCoilY = tankBotY - tankH * 0.5;
  fg.line(rigBaseX - tankW - 0.2, midCoilY, rigBaseX + tankW + 0.2, midCoilY, p.coilMid);
  fg.set(rigBaseX - 0.4, midCoilY, p.coilHi);

  // Top metallic cap + glowing pressure valve dome
  fg.ellipse(rigBaseX, tankTopY, tankW + 0.42, 0.72, p.coilDark);
  fg.ellipse(rigBaseX, tankTopY - 0.22, tankW + 0.25, 0.52, p.pipeLit);
  fg.ellipse(
    rigBaseX,
    tankTopY - 0.6,
    0.82,
    0.45,
    fillClamped >= 3.85 ? p.tealCore : fillClamped >= 1.9 ? p.tealBright : p.pipeMid
  );

  // Overflowing plasma flare + steaming pipe puffs (Passive frames 7-8 / overloaded rig)
  if (fillClamped > 4.02) {
    fx.ellipse(rigBaseX, tankTopY - 0.85, 1.55, 0.85, [94, 234, 212, 185], true);
    fx.set(rigBaseX, tankTopY - 1.15, p.whiteCore);
  }
  if ((pose.steamBurst ?? 0) > 0.15) {
    const st = pose.steamBurst ?? 1;
    for (let sIdx = 0; sIdx < 4; sIdx++) {
      const side = sIdx % 2 === 0 ? -1 : 1;
      const sx = rigBaseX + side * (2.3 + ((frame + sIdx) % 3) * 0.75);
      const sy = tankTopY + 1.1 - ((frame + sIdx * 2) % 4) * 0.85;
      fx.ellipse(sx, sy, 0.85 * st, 0.6 * st, sIdx % 2 === 0 ? p.steamHi : p.steamMid, true);
    }
  }

  // Electrical hit / malfunction sparks
  if ((pose.hitSparks ?? 0) > 0.1) {
    const count = Math.round(pose.hitSparks ?? 4);
    for (let k = 0; k < count; k++) {
      const a = hash01(k, frame, 41) * Math.PI * 2;
      const r = 2.2 + hash01(k, frame, 53) * 3.8;
      fx.set(
        rigBaseX + Math.cos(a) * r,
        by - 2.2 + Math.sin(a) * r * 0.65,
        k % 2 === 0 ? p.sparkGold : p.sparkOrange
      );
    }
  }
}

const spriteCache = new Map<string, HTMLCanvasElement>();

export function drawStriderDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number,
  options?: StriderRenderOptions
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const hideCarryUfo = options?.hideCarryUfo ?? false;
  const rapidStacks = options?.rapidStacks ?? 0;

  const key = `strider_v1_${dir}_${state}_${frame}${hideCarryUfo ? '_noufo' : ''}${
    rapidStacks > 0 ? `_r${rapidStacks}` : ''
  }`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const p = STRIDER_PAL;

  const shadowGrid = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const bgFx = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const backLegs = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const fg = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const frontLegs = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const lightFx = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const ufoLayer = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);

  const GROUND_Y = 27.3;
  const CX = 16;
  // Canonical facing angle mapped onto baseSide so W/SW/NW can reuse mirrored E/SE/NE if desired,
  // or compute directly using base (E, SE, S, NE, N) then mirrorCanvasX when isFlippedX!
  const baseDirRad = (DIRECTION_MAP[base].degrees * Math.PI) / 180;
  const fwdX = Math.cos(baseDirRad);
  const fwdY = Math.sin(baseDirRad);

  const pose: StriderPose = {
    bodyHeight: 15.0, // Tall heron strider stance!
    plasmaLevel: rapidStacks > 0 ? Math.min(4.1, 0.85 + rapidStacks * 0.8) : 1.05,
    lensGlow: 0.45,
    eyeGlow: 1.0,
    stanceSpread: 1.0,
    kneeBend: 0,
    airFactor: 0,
    shadowRx: 5.8,
    shadowAlpha: 72,
  };

  if (state === 'idle') {
    const theta = (frame / 8) * Math.PI * 2;
    pose.offY = Math.sin(theta) * 0.42;
    pose.swayX = Math.cos(theta) * 0.35;
    pose.plasmaLevel = (rapidStacks > 0 ? Math.min(4.1, 0.85 + rapidStacks * 0.8) : 1.02) + Math.sin(theta * 2) * 0.1;
    pose.lensGlow = 0.44 + Math.sin(theta) * 0.12;
    pose.eyeGlow = frame === 4 ? 0.55 : 1.0;
  } else if (state === 'move') {
    // Long springy heron stride: bend & push off -> high graceful arc -> plasma sloshes -> springy land
    if (frame === 0) {
      pose.bodyHeight = 12.6;
      pose.kneeBend = 1.45;
      pose.alongOffset = -0.6;
      pose.sloshTilt = -0.35;
      pose.pitchRad = -0.06;
    } else if (frame === 1) {
      pose.bodyHeight = 14.8;
      pose.offY = -0.8;
      pose.kneeBend = 0.35;
      pose.alongOffset = 0.5;
      pose.airFactor = 0.3;
      pose.sloshTilt = -0.65;
      pose.pitchRad = 0.14;
    } else if (frame === 2) {
      pose.bodyHeight = 16.5;
      pose.offY = -3.0;
      pose.alongOffset = 1.1;
      pose.airFactor = 0.85;
      pose.sloshTilt = -0.4;
      pose.pitchRad = 0.12;
      pose.shadowRx = 4.2;
      pose.shadowAlpha = 46;
    } else if (frame === 3) {
      pose.bodyHeight = 16.8;
      pose.offY = -3.9;
      pose.alongOffset = 1.3;
      pose.airFactor = 1.0;
      pose.sloshTilt = 0.25;
      pose.pitchRad = 0.04;
      pose.shadowRx = 3.6;
      pose.shadowAlpha = 38;
    } else if (frame === 4) {
      pose.bodyHeight = 15.8;
      pose.offY = -2.4;
      pose.alongOffset = 1.0;
      pose.airFactor = 0.72;
      pose.sloshTilt = 0.72;
      pose.pitchRad = -0.1;
      pose.shadowRx = 4.4;
      pose.shadowAlpha = 50;
    } else if (frame === 5) {
      pose.bodyHeight = 12.4;
      pose.kneeBend = 1.6;
      pose.alongOffset = 0.4;
      pose.sloshTilt = 0.85;
      pose.pitchRad = -0.08;
      pose.shadowRx = 6.8;
      pose.shadowAlpha = 86;
    } else if (frame === 6) {
      pose.bodyHeight = 14.3;
      pose.kneeBend = 0.45;
      pose.sloshTilt = -0.38;
      pose.pitchRad = 0.03;
    } else {
      pose.bodyHeight = 15.0;
      pose.sloshTilt = 0.12;
    }
  } else if (state === 'attack') {
    // Legs lower body, barrel aims, plasma jumps +1 notch & flows to lens, lens flares bright + recoil (NO beam!)
    if (frame === 0) {
      pose.bodyHeight = 13.8;
      pose.kneeBend = 0.7;
      pose.stanceSpread = 1.12;
      pose.plasmaLevel = 1.25;
      pose.lensGlow = 0.55;
    } else if (frame === 1) {
      pose.bodyHeight = 12.6;
      pose.kneeBend = 1.25;
      pose.stanceSpread = 1.2;
      pose.plasmaLevel = 1.75;
      pose.pipeFlow = 0.45;
      pose.lensGlow = 0.78;
    } else if (frame === 2) {
      pose.bodyHeight = 12.2;
      pose.kneeBend = 1.35;
      pose.stanceSpread = 1.24;
      pose.plasmaLevel = 2.05; // Jumped up one notch!
      pose.pipeFlow = 0.85;
      pose.lensGlow = 1.05;
    } else if (frame === 3) {
      pose.bodyHeight = 12.2;
      pose.kneeBend = 1.35;
      pose.stanceSpread = 1.24;
      pose.plasmaLevel = 2.1;
      pose.pipeFlow = 1.0;
      pose.lensGlow = 1.25;
    } else if (frame === 4) {
      // Lens flares intensely bright with crisp barrel recoil!
      pose.bodyHeight = 12.4;
      pose.kneeBend = 1.25;
      pose.stanceSpread = 1.24;
      pose.alongOffset = -1.45; // Recoil kick!
      pose.pitchRad = 0.09;
      pose.plasmaLevel = 1.65;
      pose.sloshTilt = -0.45;
      pose.pipeFlow = 1.0;
      pose.lensGlow = 1.5;
    } else if (frame === 5) {
      pose.bodyHeight = 12.8;
      pose.kneeBend = 1.05;
      pose.stanceSpread = 1.2;
      pose.alongOffset = -0.95;
      pose.pitchRad = 0.05;
      pose.plasmaLevel = 1.35;
      pose.sloshTilt = 0.28;
      pose.pipeFlow = 0.5;
      pose.lensGlow = 1.2;
    } else if (frame === 6) {
      pose.bodyHeight = 14.0;
      pose.kneeBend = 0.45;
      pose.stanceSpread = 1.1;
      pose.alongOffset = -0.25;
      pose.plasmaLevel = 1.1;
      pose.lensGlow = 0.72;
    } else {
      pose.bodyHeight = 15.0;
      pose.plasmaLevel = 1.05;
      pose.lensGlow = 0.5;
    }
  } else if (state === 'super') {
    // 12f Tri-Piercing Volley: wide stance -> rig fills to top -> 3 split lens barrels -> charge/hold/flare -> drop low
    if (frame <= 1) {
      pose.bodyHeight = frame === 0 ? 13.6 : 12.4;
      pose.kneeBend = frame === 0 ? 0.8 : 1.35;
      pose.stanceSpread = frame === 0 ? 1.18 : 1.38;
      pose.plasmaLevel = frame === 0 ? 1.8 : 2.9;
      pose.splitAmount = frame === 0 ? 0.15 : 0.45;
      pose.pipeFlow = 0.5;
      pose.lensGlow = 0.7;
    } else if (frame <= 4) {
      pose.bodyHeight = 12.0;
      pose.kneeBend = 1.45;
      pose.stanceSpread = 1.42;
      pose.plasmaLevel = frame === 2 ? 3.85 : 4.25; // Fills all the way to the top!
      pose.splitAmount = frame === 2 ? 0.82 : 1.0; // Splits cleanly into 3 lens barrels!
      pose.pipeFlow = 0.95;
      pose.lensGlow = 0.88 + (frame - 2) * 0.22;
      pose.eyeGlow = 1.45;
    } else if (frame === 5) {
      // Hold at peak full charge right before release
      pose.bodyHeight = 12.0;
      pose.kneeBend = 1.45;
      pose.stanceSpread = 1.42;
      pose.plasmaLevel = 4.3;
      pose.splitAmount = 1.0;
      pose.pipeFlow = 1.0;
      pose.lensGlow = 1.28;
      pose.eyeGlow = 1.5;
    } else if (frame >= 6 && frame <= 8) {
      // All 3 lenses fire in narrow fan (lit flared lenses + recoil, NO beams!)
      const rec = frame === 6 ? -1.45 : frame === 7 ? -1.05 : -0.55;
      pose.bodyHeight = 12.1;
      pose.kneeBend = 1.4;
      pose.stanceSpread = 1.42;
      pose.alongOffset = rec;
      pose.pitchRad = frame === 6 ? 0.1 : 0.05;
      pose.plasmaLevel = frame === 6 ? 3.1 : frame === 7 ? 2.1 : 1.35; // Drops back down!
      pose.sloshTilt = frame === 6 ? -0.55 : 0.35;
      pose.splitAmount = 1.0;
      pose.pipeFlow = 1.0;
      pose.lensGlow = frame === 6 ? 1.55 : frame === 7 ? 1.45 : 1.15;
    } else {
      // Frames 9..11: Plasma drops back to low, side barrels fold shut, stand tall
      const closeT = (frame - 9) / 2;
      pose.bodyHeight = 12.6 + closeT * 2.4;
      pose.kneeBend = 1.1 - closeT * 1.1;
      pose.stanceSpread = 1.36 - closeT * 0.36;
      pose.plasmaLevel = 1.05;
      pose.splitAmount = Math.max(0, 0.72 - closeT * 0.72);
      pose.lensGlow = 0.78 - closeT * 0.32;
    }
  } else if (state === 'passive') {
    // Rapid Rhythm: f1 (idx 0)=1 notch, f3 (idx 2)=2 notches, f5 (idx 4)=3 notches, f7 (idx 6)=4 full overflowing + steam, f8 (idx 7)=holds full!
    const fillByFrame = [1.0, 1.48, 2.0, 2.55, 3.05, 3.65, 4.35, 4.18];
    const lensByFrame = [0.5, 0.62, 0.75, 0.88, 1.02, 1.16, 1.45, 1.35];
    pose.plasmaLevel = fillByFrame[frame];
    pose.lensGlow = lensByFrame[frame];
    pose.pipeFlow = Math.min(1, 0.25 + frame * 0.12);
    pose.bodyHeight = 14.6 - (frame >= 6 ? 0.6 : 0);
    pose.kneeBend = frame >= 6 ? 0.35 : 0.1;
    pose.steamBurst = frame === 6 ? 1.15 : frame === 7 ? 0.92 : frame === 5 ? 0.45 : 0;
    pose.eyeGlow = frame >= 5 ? 1.4 : 1.0;
  } else if (state === 'hit') {
    // Rocks back on legs, plasma sloshes, rig flickers, sparks
    const rock = frame <= 1 ? -1.45 : frame <= 3 ? -1.0 : frame <= 5 ? -0.45 : 0;
    pose.alongOffset = rock * 0.8;
    pose.swayX = rock * 0.4;
    pose.pitchRad = frame <= 3 ? 0.22 : 0.06;
    pose.bodyHeight = frame <= 2 ? 14.0 : 14.8;
    pose.kneeBend = frame <= 3 ? 0.55 : 0.15;
    pose.whiteFlash = frame === 1 || frame === 2;
    pose.sloshTilt = frame <= 2 ? -0.9 : frame <= 4 ? 0.85 : -0.4;
    pose.rigFlicker = frame >= 1 && frame <= 5;
    pose.hitSparks = frame <= 5 ? 6 : 2;
    pose.lensGlow = frame === 2 || frame === 4 ? 0.15 : 0.5;
  } else if (state === 'death') {
    // Legs buckle one by one -> body drops -> glass cracks -> plasma leaks & fades -> lens goes dark
    if (frame <= 1) {
      pose.buckleStage = frame === 0 ? 0.22 : 0.52;
      pose.bodyHeight = frame === 0 ? 12.2 : 8.8;
      pose.kneeBend = frame === 0 ? 1.5 : 2.4;
      pose.pitchRad = frame === 0 ? 0.14 : -0.18;
      pose.sloshTilt = frame === 0 ? -0.75 : 0.85;
      pose.rigFlicker = true;
      pose.hitSparks = 5;
      pose.lensGlow = frame === 0 ? 0.4 : 0.2;
      pose.eyeGlow = 0.5;
    } else if (frame <= 3) {
      pose.buckleStage = frame === 2 ? 0.85 : 1.0;
      pose.bodyHeight = frame === 2 ? 4.6 : 2.3;
      pose.pitchRad = -0.1;
      pose.glassCrack = frame === 2 ? 0.45 : 0.9;
      pose.plasmaLevel = frame === 2 ? 0.95 : 0.6;
      pose.hitSparks = 3;
      pose.lensGlow = 0.08;
      pose.eyeGlow = 0;
      pose.shadowRx = 7.4;
    } else {
      pose.buckleStage = 1.0;
      pose.bodyHeight = 2.0;
      pose.pitchRad = -0.06;
      pose.glassCrack = 1.0;
      pose.plasmaLevel = Math.max(0, 0.42 - (frame - 4) * 0.15);
      pose.lensGlow = 0; // Lens goes completely dark!
      pose.eyeGlow = 0;
      pose.shadowRx = 7.6;
      pose.shadowAlpha = 58;
    }
  } else if (state === 'lift') {
    const liftMap = [0, 0, -0.3, -0.8, -1.4, -1.8, -1.7, -1.6];
    const swayMap = [0, 0, -0.25, 0.35, -0.6, 0.65, -0.45, 0];
    pose.bodyHeight = 13.8 - liftMap[frame];
    pose.lookUp = frame >= 1 && frame <= 3;
    pose.dangling = frame >= 2;
    pose.dangleSway = swayMap[frame];
    pose.sloshTilt = swayMap[frame] * 0.45;
    pose.shadowRx = Math.max(3.2, 5.8 - Math.max(0, -liftMap[frame]) * 0.9);
    pose.shadowAlpha = Math.max(36, 72 - Math.max(0, -liftMap[frame]) * 12);
  } else if (state === 'float') {
    const sways = [-0.85, -0.7, -0.2, 0.45, 0.85, 0.7, 0.2, -0.45];
    const bobs = [0, -0.55, -0.75, -0.35, 0.25, 0.65, 0.4, -0.1];
    pose.bodyHeight = 14.0 - bobs[frame];
    pose.swayX = sways[frame] * 0.95;
    pose.dangling = true;
    pose.dangleSway = sways[frame];
    pose.sloshTilt = sways[frame] * 0.65;
    pose.shadowRx = 3.2;
    pose.shadowAlpha = 40;
  } else if (state === 'drop') {
    const hMap = [15.5, 14.6, 13.0, 9.6, 12.2, 14.4, 15.1, 15.0];
    pose.bodyHeight = hMap[frame];
    pose.dangling = frame <= 2;
    pose.kneeBend = frame === 3 ? 2.1 : frame === 4 ? 0.9 : 0.1;
    pose.stanceSpread = frame === 3 ? 1.32 : frame <= 2 ? 1.18 : 1.0;
    pose.sloshTilt = frame === 3 ? 0.9 : frame === 4 ? -0.55 : 0;
    pose.shadowRx = frame === 3 ? 7.2 : 5.4;
  }

  const bodyX = CX + (pose.offX ?? 0) + (pose.swayX ?? 0) + fwdX * (pose.alongOffset ?? 0);
  const bodyY = GROUND_Y - (pose.bodyHeight ?? 15.0) + (pose.offY ?? 0) + fwdY * (pose.alongOffset ?? 0) * 0.56;

  // 1. Ground shadow
  shadowGrid.ellipse(
    CX + (pose.swayX ?? 0) * 0.4,
    GROUND_Y,
    pose.shadowRx ?? 5.8,
    2.0,
    [10, 14, 22, pose.shadowAlpha ?? 72],
    true
  );

  // Landing / Move ground dust puffs
  if ((state === 'move' && frame === 5) || (state === 'drop' && frame === 3)) {
    for (const d of [-1, 1]) {
      bgFx.ellipse(CX + d * 4.2, GROUND_Y - 0.5, 1.5, 0.75, p.dustMid, true);
      bgFx.ellipse(CX + d * 2.8, GROUND_Y - 0.9, 0.9, 0.5, p.dustLit, true);
    }
  }

  // Leaking plasma puddle & droplets during Death frames 3..7
  if (state === 'death' && frame >= 3) {
    const leakAlpha = Math.max(0.18, 1 - (frame - 3) * 0.2);
    const pAlpha = Math.round(190 * leakAlpha);
    bgFx.ellipse(CX + 0.6, GROUND_Y - 0.6, 3.8 + (frame - 3) * 0.45, 1.25, [20, 184, 166, pAlpha], true);
    if (frame <= 5) {
      bgFx.ellipse(CX + 0.4, GROUND_Y - 0.7, 2.0, 0.7, [94, 234, 212, Math.round(215 * leakAlpha)], true);
    }
  }

  // 2. Compute 6 long slender articulated legs in 3D isometric offsets (2 rear, 2 mid, 2 front)
  const spread = pose.stanceSpread ?? 1.0;
  const rx = -fwdY;
  const ry = fwdX;
  const buckle = pose.buckleStage ?? 0;
  const air = pose.airFactor ?? 0;
  const kb = pose.kneeBend ?? 0;

  interface LegSpec {
    alongHip: number;
    sideHip: number;
    alongFoot: number;
    sideFoot: number;
    stridePhase: number;
    buckleThreshold: number;
  }

  const legSpecs: LegSpec[] = [
    { alongHip: -3.2, sideHip: -1.1, alongFoot: -4.8, sideFoot: -3.4, stridePhase: 0, buckleThreshold: 0.48 },
    { alongHip: -3.2, sideHip: 1.1, alongFoot: -4.8, sideFoot: 3.4, stridePhase: 1, buckleThreshold: 0.72 },
    { alongHip: 0.0, sideHip: -1.2, alongFoot: 0.2, sideFoot: -4.4, stridePhase: 1, buckleThreshold: 0.2 },
    { alongHip: 0.0, sideHip: 1.2, alongFoot: 0.2, sideFoot: 4.4, stridePhase: 0, buckleThreshold: 0.56 },
    { alongHip: 2.8, sideHip: -1.0, alongFoot: 4.2, sideFoot: -3.3, stridePhase: 0, buckleThreshold: 0.16 },
    { alongHip: 2.8, sideHip: 1.0, alongFoot: 4.2, sideFoot: 3.3, stridePhase: 1, buckleThreshold: 0.36 },
  ];

  const computedLegs = legSpecs.map((spec, idx) => {
    const hipX = bodyX + fwdX * spec.alongHip + rx * spec.sideHip;
    const hipY = bodyY + 1.0 + (fwdY * spec.alongHip + ry * spec.sideHip) * 0.56;

    let footAlong = spec.alongFoot * spread;
    let footSide = spec.sideFoot * spread;
    let footLift = 0;

    if (air > 0.05) {
      const swing = (spec.stridePhase === 0 ? 1 : -1) * (frame <= 3 ? 1.4 : -1.2) * air;
      footAlong += swing;
      footLift = air * (2.6 + (idx % 2) * 0.7);
    }
    if (pose.dangling) {
      footSide *= 0.78;
      footAlong *= 0.85;
      footLift = 2.6 - (pose.bodyHeight ?? 14.0) * 0.05;
    }

    const swayFootX = pose.dangling ? (pose.dangleSway ?? 0) * (1.2 + (idx % 2) * 0.4) : 0;
    const isLegBuckled = buckle >= spec.buckleThreshold;

    const footX =
      CX +
      (pose.dangling ? (pose.swayX ?? 0) * 0.8 : 0) +
      swayFootX +
      fwdX * footAlong +
      rx * footSide;
    const footY =
      GROUND_Y -
      footLift +
      (fwdY * footAlong + ry * footSide) * 0.54;

    // Reverse heron-walker knee: sits high & slightly outward/backward relative to hip-foot midpoint
    const midX = (hipX + footX) * 0.5;
    const midY = (hipY + footY) * 0.5;
    const outwardSide = Math.sign(spec.sideFoot);
    let kneeX =
      midX +
      rx * outwardSide * (1.35 + kb * 0.65) -
      fwdX * (0.95 + kb * 0.4);
    let kneeY = midY - 2.35 - kb * 0.8 + (isLegBuckled ? 3.8 : 0);

    if (isLegBuckled) {
      kneeX = hipX + rx * outwardSide * 3.4;
      kneeY = GROUND_Y - 1.1;
    }

    const depthY = (fwdY * spec.alongFoot + ry * spec.sideFoot) * 0.54;
    return { hipX, hipY, kneeX, kneeY, footX, footY, depthY, isLegBuckled };
  });

  // Back legs drawn BEHIND the horizontal gun hull
  for (const leg of computedLegs) {
    if (leg.depthY < 0.15) {
      drawStriderLeg(
        backLegs,
        leg.hipX,
        leg.hipY,
        leg.kneeX,
        leg.kneeY,
        leg.footX,
        leg.footY,
        false,
        leg.isLegBuckled
      );
    }
  }

  // 3. Draw sleek chevron laser-gun hull & back-mounted 4-notch plasma rig
  drawStriderGunAndRig(fg, lightFx, bodyX, bodyY, baseDirRad, pose, frame);
  if (pose.whiteFlash) {
    fg.applyFlash(p.whiteFlash, 0.9);
  }
  fg.outline(p.outline);

  // Front legs drawn IN FRONT of the belly mounts
  for (const leg of computedLegs) {
    if (leg.depthY >= 0.15) {
      drawStriderLeg(
        frontLegs,
        leg.hipX,
        leg.hipY,
        leg.kneeX,
        leg.kneeY,
        leg.footX,
        leg.footY,
        true,
        leg.isLegBuckled
      );
    }
  }

  // Surprise (!) callout when lifted
  if (pose.lookUp) {
    fg.rect(bodyX + 3.4, bodyY - 9.2, 0.75, 2.0, p.surpriseGold);
    fg.set(bodyX + 3.75, bodyY - 6.5, p.surpriseGold);
  }

  // 4. LIFT / FLOAT: Domed UFO droid casts hover light & pulls `==>`
  if (!hideCarryUfo && (state === 'lift' || state === 'float')) {
    const beamOn = state === 'float' || frame >= 2;
    const beamStrength = state === 'float' ? 1.0 : frame >= 3 ? 0.95 : frame === 2 ? 0.55 : 0;
    const ufoX =
      state === 'lift'
        ? CX + (frame === 0 ? -0.8 : frame === 1 ? -0.3 : 0)
        : CX + (pose.swayX ?? 0) * 1.15;
    const ufoY =
      state === 'lift'
        ? frame === 0
          ? 2.4
          : frame === 1
          ? 2.8
          : 3.1
        : 3.0 + ((frame % 2) * 0.25);
    const tilt =
      state === 'float'
        ? Math.max(-0.95, Math.min(0.95, (pose.dangleSway ?? 0) * 0.9))
        : frame <= 1
        ? 0.22
        : 0;
    drawMachineUfoAndBeam(bgFx, lightFx, ufoLayer, {
      ufoX,
      ufoY,
      targetX: bodyX,
      targetY: bodyY + 1.0,
      targetTopY: bodyY - 6.2,
      tilt,
      beamStrength: beamOn ? beamStrength : 0.05,
      frame,
      beamBottomRx: 6.2,
      ufoScale: frame === 0 && state === 'lift' ? 0.92 : 1.0,
    });
  }

  // Composite all layers cleanly back-to-front
  const out = shadowGrid.toCanvas();
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bgFx.toCanvas(), 0, 0);
    ctx.drawImage(backLegs.toCanvas(), 0, 0);
    ctx.drawImage(fg.toCanvas(), 0, 0);
    ctx.drawImage(frontLegs.toCanvas(), 0, 0);
    ctx.drawImage(lightFx.toCanvas(), 0, 0);
    ctx.drawImage(ufoLayer.toCanvas(), 0, 0);
  }

  const finalOut = info.isFlippedX ? mirrorCanvasX(out) : out;
  spriteCache.set(key, finalOut);
  return finalOut;
}
