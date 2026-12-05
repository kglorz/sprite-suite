/**
 * Board Skill Effects Engine (200x200 Native Pixel Art + 12-Frame Sequences)
 * Renders large-scale multi-hex tactical board VFX triggered by unit skills.
 */
import { Direction8, DIRECTION_MAP } from './directions';
import { HEX_DIRECTIONS, HexCoord, hexAdd, hexToPixel } from './hexMath';
import { ColorRGBA, ScaledPixelGrid } from './pixel';

export const BOARD_EFFECT_SIZE = 200;
export const BOARD_EFFECT_BLUEPRINT = 64; // 200 / 64 = 3.125 scale (matches 100x100 unit pixel density)
const HEX_BP_DIST = 20.9; // Distance in 64x64 blueprint units from center hex to Ring-1 neighbor center (at 5.3x hex radius draw size)

export type BoardEffectAnchor = 'caster' | 'target';
export type BoardEffectKind = 'whirlwind' | 'fireball' | 'glacier' | 'shadow_x_slash';

export interface BoardEffectDef {
  id: string;
  name: string;
  sourceUnitId: 'barbarian' | 'knight' | 'archer' | 'assassin' | 'mage';
  sourceUnitName: string;
  abilityName: string;
  trigger: string;
  anchorMode: BoardEffectAnchor;
  effectKind: BoardEffectKind;
  spreadTier?: 1 | 2 | 3;
  zoneDurationSec?: number;
  hexCount: number;
  hexRadiusPattern: string;
  damageText: string;
  framesPerAnim: number;
  cellW: number;
  cellH: number;
  summary: string;
  designSpecs: string[];
  frameLabels: string[];
  getAffectedHexes: (dir: Direction8) => HexCoord[];
  drawFn: (frame: number, dir?: Direction8) => HTMLCanvasElement;
}

const WHIRLWIND_PAL = {
  whiteCore: [255, 255, 255, 250] as ColorRGBA,
  steelHi: [241, 245, 249, 238] as ColorRGBA,
  goldHi: [254, 240, 138, 240] as ColorRGBA,
  amberLit: [251, 191, 36, 230] as ColorRGBA,
  orangeMid: [249, 115, 22, 215] as ColorRGBA,
  crimsonMid: [220, 38, 38, 195] as ColorRGBA,
  crimsonDark: [153, 27, 27, 155] as ColorRGBA,
  emberGlow: [253, 186, 116, 210] as ColorRGBA,
  dustLit: [226, 232, 240, 175] as ColorRGBA,
  dustMid: [148, 163, 184, 130] as ColorRGBA,
};

const FIREBALL_PAL = {
  whiteCore: [255, 255, 255, 250] as ColorRGBA,
  yellowCore: [254, 249, 195, 245] as ColorRGBA,
  goldBright: [253, 224, 71, 240] as ColorRGBA,
  amberLit: [251, 191, 36, 232] as ColorRGBA,
  orangeBright: [251, 146, 60, 226] as ColorRGBA,
  orangeMid: [249, 115, 22, 216] as ColorRGBA,
  redOrange: [234, 88, 12, 198] as ColorRGBA,
  crimsonFlame: [220, 38, 38, 182] as ColorRGBA,
  crimsonDark: [153, 27, 27, 140] as ColorRGBA,
  ashLit: [148, 163, 184, 130] as ColorRGBA,
  ashDark: [71, 85, 105, 100] as ColorRGBA,
};

const GLACIER_PAL = {
  whiteCore: [255, 255, 255, 252] as ColorRGBA,
  iceHi: [224, 242, 254, 245] as ColorRGBA,
  frostBright: [186, 230, 253, 238] as ColorRGBA,
  cyanMid: [125, 211, 252, 228] as ColorRGBA,
  azureMid: [56, 189, 248, 215] as ColorRGBA,
  cobaltIce: [14, 165, 233, 200] as ColorRGBA,
  deepBlue: [3, 105, 161, 185] as ColorRGBA,
  abyssBlue: [12, 74, 110, 155] as ColorRGBA,
  frostFloor: [56, 189, 248, 86] as ColorRGBA,
  frostEdge: [186, 230, 253, 175] as ColorRGBA,
  mist: [224, 242, 254, 115] as ColorRGBA,
};

const SPIN_DIR_ORDER: Direction8[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];

function clampBp(v: number, min = 1.2, max = 62.8): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Returns the exact adjacent hexes behind/around a target hex hit by a fireball traveling in `travelDir`.
 * - Tier 1: the next 2 adjacent hexes directly behind the target along the impact trajectory.
 * - Tier 2: the 4 adjacent hexes behind and flanking the target.
 */
export function getFireballSpreadHexes(
  center: HexCoord,
  travelDir: Direction8,
  tier: 1 | 2
): HexCoord[] {
  const travelRad = (DIRECTION_MAP[travelDir].degrees * Math.PI) / 180;
  const ranked = HEX_DIRECTIONS.map((offset) => {
    const pt = hexToPixel(offset, 1);
    const angle = Math.atan2(pt.y, pt.x);
    const diff = normalizeAngleDiff(angle, travelRad);
    // Slight deterministic bias so exact 0°/180° cardinal ties pick consistent lower-side neighbors
    const score = Math.abs(diff) + (diff < 0 ? 0.005 : 0);
    return { offset, score };
  }).sort((a, b) => a.score - b.score);

  const count = tier === 1 ? 2 : 4;
  return ranked.slice(0, count).map((item) => hexAdd(center, item.offset));
}

function drawSweepingCleaveWave(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  leadAngle: number,
  sweepRad: number,
  rMid: number,
  maxHalfThick: number,
  intensity = 1.0
): void {
  const steps = 68;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0 = trailing tail, 1 = leading blade edge
    // Spin direction is counter-clockwise (-angle), so trailing wake sits at +delta behind leadAngle
    const a = leadAngle + (1 - u) * sweepRad;
    const taper = Math.pow(u, 0.72) * Math.sin(Math.min(1, u * 1.1) * Math.PI * 0.62);
    const halfSpan = (0.35 + taper * maxHalfThick) * intensity;
    const rOuter = rMid + halfSpan;
    const rInner = Math.max(4, rMid - halfSpan * 0.85);

    for (let r = rInner; r <= rOuter; r += 0.38) {
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (px < 1 || px > 63 || py < 1 || py > 63) continue;

      const radFrac = (r - rInner) / Math.max(0.5, rOuter - rInner);
      let col: ColorRGBA;

      if (u > 0.72 && radFrac > 0.76) {
        col = WHIRLWIND_PAL.whiteCore;
      } else if (u > 0.52 && radFrac > 0.62) {
        col = radFrac > 0.82 ? WHIRLWIND_PAL.steelHi : WHIRLWIND_PAL.goldHi;
      } else if (u > 0.34 && radFrac > 0.42) {
        col = radFrac > 0.66 ? WHIRLWIND_PAL.amberLit : WHIRLWIND_PAL.orangeMid;
      } else if (radFrac > 0.22) {
        col = u > 0.22 ? WHIRLWIND_PAL.crimsonMid : WHIRLWIND_PAL.crimsonDark;
      } else {
        col = WHIRLWIND_PAL.crimsonDark;
      }

      g.blend(px, py, col);
    }
  }

  // Razor-sharp speed streaks & shock sparks shooting off the outer cutting edge
  for (let k = 0; k < 4; k++) {
    const offsetA = leadAngle + k * 0.34 + 0.08;
    const rStart = rMid + maxHalfThick * (0.72 - k * 0.08);
    const rEnd = Math.min(30.6, rStart + 2.4 - k * 0.35);
    const x0 = clampBp(cx + Math.cos(offsetA) * rStart);
    const y0 = clampBp(cy + Math.sin(offsetA) * rStart);
    const x1 = clampBp(cx + Math.cos(offsetA - 0.14) * rEnd);
    const y1 = clampBp(cy + Math.sin(offsetA - 0.14) * rEnd);
    g.line(x0, y0, x1, y1, k === 0 ? WHIRLWIND_PAL.whiteCore : k < 3 ? WHIRLWIND_PAL.goldHi : WHIRLWIND_PAL.orangeMid);
  }
}

const whirlwindCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..11) of the Barbarian's Super: Whirlwind Cleave (6-Hex AoE Melee Swipe)
 * Synchronized frame-for-frame with barbarianSprites.ts super spin direction & timing.
 */
export function drawBarbarianWhirlwindBoardEffect(
  rawFrame: number,
  startDir: Direction8 = 'SE'
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `whirl_${startDir}_${frame}`;
  const cached = whirlwindCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;

  const spinIdx0 = SPIN_DIR_ORDER.indexOf(startDir);
  const stepMap = [0, -1, 1, 2, 3, 4, 5, 6, 7, 0, 0, 0];
  const effDir = SPIN_DIR_ORDER[(spinIdx0 + stepMap[frame] + 8) % 8];
  const effRad = (DIRECTION_MAP[effDir].degrees * Math.PI) / 180;

  if (frame === 0) {
    // Frame 0: Coiling crouch — red/amber pressure ring & 6 hex-direction spark ticks
    g.ring(cx, cy, 11.5, 11.5, 1.1, WHIRLWIND_PAL.crimsonMid, true);
    g.ring(cx, cy, 9.8, 9.8, 0.7, WHIRLWIND_PAL.amberLit, true);
    for (let h = 0; h < 6; h++) {
      const a = (h * Math.PI) / 3;
      g.line(
        cx + Math.cos(a) * 13.5,
        cy + Math.sin(a) * 13.5,
        cx + Math.cos(a) * 16.5,
        cy + Math.sin(a) * 16.5,
        WHIRLWIND_PAL.emberGlow
      );
    }
  } else if (frame === 1) {
    // Frame 1: Backswing windup — coiled slash arc igniting outward
    const leadAngle = effRad + 0.55;
    drawSweepingCleaveWave(g, cx, cy, leadAngle, 1.35, 16.5, 2.2, 0.75);
    for (let h = 0; h < 6; h++) {
      const a = (h * Math.PI) / 3;
      g.ellipse(cx + Math.cos(a) * 19.5, cy + Math.sin(a) * 19.5, 1.1, 1.1, WHIRLWIND_PAL.goldHi, true);
    }
  } else if (frame >= 2 && frame <= 8) {
    // Frames 2..8: Massive 360° multi-hex whirlwind slash sweeping across all 6 surrounding hexes
    const leadAngle = effRad - 0.72;
    const sweepProgress = (frame - 2) / 6; // 0..1
    const outerSweep = 2.05 + Math.sin(sweepProgress * Math.PI) * 1.15;
    const outerR = 23.2 + Math.sin(sweepProgress * Math.PI) * 1.6;
    const outerThick = 4.2 + Math.sin(sweepProgress * Math.PI) * 1.1;

    // Outer primary 6-hex massive crescent cleave wave
    drawSweepingCleaveWave(g, cx, cy, leadAngle, outerSweep, outerR, outerThick, 1.0);

    // Inner bridging shock-arc linking Barbarian's spinning greataxe to outer hex wave
    drawSweepingCleaveWave(g, cx, cy, leadAngle - 0.25, outerSweep * 0.78, 15.2, 2.0, 0.82);

    // Impact bursts where the leading edge slices through the 6 surrounding hex centers (r ≈ 19..24)
    for (let h = 0; h < 6; h++) {
      const hexAngle = (h * Math.PI) / 3;
      const diff = ((leadAngle - hexAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      if (Math.abs(diff) < 0.78) {
        const hx = cx + Math.cos(hexAngle) * 21.5;
        const hy = cy + Math.sin(hexAngle) * 21.5;
        g.ellipse(hx, hy, 2.1, 2.1, WHIRLWIND_PAL.whiteCore, true);
        g.ring(hx, hy, 3.2, 3.2, 0.75, WHIRLWIND_PAL.goldHi, true);
      }
    }

    // Trailing ember motes & dust flecks around the perimeter
    for (let m = 0; m < 6; m++) {
      const ma = leadAngle + 0.6 + m * 0.42;
      const mr = 25.5 + ((frame + m) % 3) * 1.4;
      g.blend(
        clampBp(cx + Math.cos(ma) * mr),
        clampBp(cy + Math.sin(ma) * mr),
        m % 2 === 0 ? WHIRLWIND_PAL.emberGlow : WHIRLWIND_PAL.dustLit
      );
    }
  } else if (frame === 9) {
    // Frame 9: Clean follow-through blade taper as spin finishes (no post-spin shockwave rings)
    const leadAngle = effRad - 0.95;
    drawSweepingCleaveWave(g, cx, cy, leadAngle, 2.0, 24.4, 2.3, 0.72);
    for (let m = 0; m < 6; m++) {
      const ma = leadAngle + 0.35 + m * 0.45;
      const mr = 24.0 + (m % 2) * 1.8;
      g.blend(
        clampBp(cx + Math.cos(ma) * mr),
        clampBp(cy + Math.sin(ma) * mr),
        m % 2 === 0 ? WHIRLWIND_PAL.amberLit : WHIRLWIND_PAL.emberGlow
      );
    }
  } else if (frame === 10) {
    // Frame 10: Dispersing embers & dust trails after cleave settle (no shockwave ring or broken circle)
    const leadAngle = effRad - 0.95;
    for (let m = 0; m < 10; m++) {
      const a = leadAngle + 0.25 + m * 0.32;
      const r = 22.5 + (m % 3) * 2.1;
      g.ellipse(
        clampBp(cx + Math.cos(a) * r),
        clampBp(cy + Math.sin(a) * r),
        m % 3 === 0 ? 1.0 : 0.7,
        m % 3 === 0 ? 1.0 : 0.7,
        m % 2 === 0 ? WHIRLWIND_PAL.emberGlow : WHIRLWIND_PAL.dustLit,
        true
      );
    }
  } else {
    // Frame 11: Final fading embers & dust motes
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + 0.2;
      const r = 24 + (k % 3) * 2.2;
      g.blend(
        clampBp(cx + Math.cos(a) * r),
        clampBp(cy + Math.sin(a) * r),
        k % 3 === 0 ? WHIRLWIND_PAL.emberGlow : k % 3 === 1 ? WHIRLWIND_PAL.crimsonDark : WHIRLWIND_PAL.dustMid
      );
    }
  }

  const canvas = g.toCanvas();
  whirlwindCache.set(key, canvas);
  return canvas;
}

const SHADOW_SLASH_PAL = {
  inkBlack: [10, 8, 16, 252] as ColorRGBA,
  inkDeep: [24, 10, 42, 245] as ColorRGBA,
  purpleDeep: [59, 7, 100, 240] as ColorRGBA,
  purpleDark: [88, 28, 135, 238] as ColorRGBA,
  purpleMid: [126, 34, 206, 242] as ColorRGBA,
  purpleBright: [168, 85, 247, 248] as ColorRGBA,
  purpleGlow: [216, 180, 254, 248] as ColorRGBA,
  purpleRimFlash: [243, 232, 255, 252] as ColorRGBA,
};

/**
 * Draws one sweeping curved crescent slash arm modeled after the dynamic
 * crescent-arc progression (tight curled wind-up -> blazing razor-tipped crescent
 * with shredded outer ribbons -> fragmenting wispy tail decay) in purple & black ink.
 */
function drawCrescentInkSlashArm(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  ang: number,
  radius: number,
  spanRad: number,
  maxThick: number,
  phase: number, // 0..1 lifecycle along the slash progression
  curveSign: 1 | -1,
  seed: number
): void {
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const px = -uy * curveSign;
  const py = ux * curveSign;

  // Circle center offset so midpoint of arc cuts cleanly through (cx, cy)
  const ox = cx - px * radius;
  const oy = cy - py * radius;
  const centerTheta = Math.atan2(py, px);

  // Lifecycle shaping matching the attached reference frames:
  // 0.00-0.20: tight dark initiation curl
  // 0.20-0.55: full thick sweeping crescent with shredded outer bristles & hot leading rim
  // 0.55-1.00: tail fragments into detached jagged ribbons while tip stays razor sharp
  const startU =
    phase < 0.22
      ? 0.02
      : phase < 0.55
      ? (phase - 0.22) * 0.35
      : Math.min(0.72, 0.12 + (phase - 0.55) * 1.32);
  const endU = phase < 0.2 ? 0.44 + phase * 2.2 : 1.0;
  const fadeAlpha = phase > 0.74 ? Math.max(0.28, 1 - (phase - 0.74) * 2.5) : 1.0;
  const bodyScale = phase < 0.2 ? 0.68 : phase < 0.52 ? 1.0 : Math.max(0.35, 1.0 - (phase - 0.52) * 1.15);

  const tint = (col: ColorRGBA, mult = 1): ColorRGBA => [
    col[0],
    col[1],
    col[2],
    Math.max(12, Math.min(255, Math.round(col[3] * fadeAlpha * mult))),
  ];

  const steps = 84;
  for (let i = 0; i <= steps; i++) {
    const rawU = i / steps;
    if (rawU < startU || rawU > endU) continue;
    const u = (rawU - startU) / Math.max(0.08, endU - startU); // normalized 0 (tail) .. 1 (razor tip)

    // Angle sweep from tail (-span/2) across center (0) to razor leading tip (+span/2)
    const sweepPos = (rawU - 0.5) * spanRad * curveSign;
    const theta = centerTheta + sweepPos;
    const rx = Math.cos(theta);
    const ry = Math.sin(theta);

    // Asymmetric crescent thickness: wisps at tail, bold belly around u=0.58, needle tip at u=1
    const belly = Math.pow(Math.sin(Math.pow(u, 0.72) * Math.PI), 0.85);
    const tipSharp = u > 0.84 ? Math.max(0.08, 1 - (u - 0.84) / 0.16) : 1;
    const flutter = 1 + Math.sin(u * 23.0 + seed * 3.1 + phase * 6.0) * 0.18;
    const halfW = (0.28 + maxThick * belly * tipSharp * flutter) * bodyScale;

    // Shredded breakup in tail or late decay phase
    const breakNoise = Math.sin(u * 31.0 + seed * 5.0) * Math.cos(u * 17.0 - phase * 9.0);
    const tailFragmented = (u < 0.34 || phase > 0.58) && breakNoise > (phase > 0.65 ? -0.05 : 0.42);
    if (tailFragmented && u < 0.68) {
      // Leave floating jagged ink droplets instead of continuous solid stroke in broken tail
      if (i % 3 === 0) {
        const dropR = radius + (breakNoise > 0 ? 1.8 : -1.1) + Math.sin(i * 1.7) * 1.2;
        const dx = ox + rx * dropR;
        const dy = oy + ry * dropR;
        if (dx > 1 && dx < 63 && dy > 1 && dy < 63) {
          g.ellipse(
            dx,
            dy,
            0.55,
            0.48,
            breakNoise > 0.45 ? tint(SHADOW_SLASH_PAL.inkBlack) : tint(SHADOW_SLASH_PAL.purpleMid),
            true
          );
        }
      }
      continue;
    }

    // Main swept crescent blade cross-section (inner radius -> outer radius)
    for (let rOff = -halfW * 0.78; rOff <= halfW * 1.15; rOff += 0.32) {
      const rPos = radius + rOff;
      const x = ox + rx * rPos;
      const y = oy + ry * rPos;
      if (x < 0.8 || x > 63.2 || y < 0.8 || y > 63.2) continue;

      const normR = (rOff + halfW * 0.78) / Math.max(0.35, halfW * 1.93); // 0 = inner edge, 1 = outer trailing edge
      const bristleCut = Math.sin(u * 29.0 + rOff * 3.4 + seed) > 0.58;

      let col: ColorRGBA;
      if (normR < 0.16) {
        // Razor-sharp black ink rim hugging the inner leading curve
        col = SHADOW_SLASH_PAL.inkBlack;
      } else if (normR < 0.4 && u > 0.28 && phase >= 0.18 && phase <= 0.72) {
        // High-contrast luminous leading core (lavender-white flash -> bright neon purple)
        col =
          normR < 0.29 && u > 0.48 && phase >= 0.25 && phase <= 0.58
            ? SHADOW_SLASH_PAL.purpleRimFlash
            : SHADOW_SLASH_PAL.purpleGlow;
      } else if (normR < 0.64) {
        col = u > 0.35 ? SHADOW_SLASH_PAL.purpleBright : SHADOW_SLASH_PAL.purpleMid;
      } else if (normR < 0.84) {
        col = bristleCut ? SHADOW_SLASH_PAL.inkDeep : SHADOW_SLASH_PAL.purpleDark;
      } else {
        // Shredded outer ink border
        col = bristleCut ? SHADOW_SLASH_PAL.purpleDeep : SHADOW_SLASH_PAL.inkBlack;
      }
      g.blend(x, y, tint(col));
    }

    // Feathered secondary shredded ink ribbons peeling off the outer back edge (signature look of reference sheet)
    if (u > 0.16 && u < 0.82 && phase >= 0.18 && phase <= 0.82) {
      const featherWave = Math.sin(u * 19.0 + seed * 2.4 + phase * 4.5);
      if (featherWave > 0.15) {
        const ribR = radius + halfW * 1.25 + (1 - u) * 2.1 + featherWave * 1.1;
        const fx = ox + rx * ribR;
        const fy = oy + ry * ribR;
        if (fx > 1 && fx < 63 && fy > 1 && fy < 63) {
          g.blend(
            fx,
            fy,
            tint(featherWave > 0.62 ? SHADOW_SLASH_PAL.inkBlack : SHADOW_SLASH_PAL.purpleMid)
          );
          if (featherWave > 0.45 && i % 2 === 0) {
            const outerFx = ox + rx * (ribR + 1.15);
            const outerFy = oy + ry * (ribR + 1.15);
            if (outerFx > 1 && outerFx < 63 && outerFy > 1 && outerFy < 63) {
              g.blend(outerFx, outerFy, tint(SHADOW_SLASH_PAL.inkDeep, 0.9));
            }
          }
        }
      }
    }
  }

  // Sharp flying ink droplets & wisps flung behind the tail & off the leading razor tip
  if (phase >= 0.15 && phase <= 0.9) {
    for (let k = 0; k < 5; k++) {
      const dRaw = Math.max(0.02, startU - 0.04 + k * 0.085);
      const sweepPos = (dRaw - 0.5) * spanRad * curveSign;
      const th = centerTheta + sweepPos;
      const dist = radius + (k % 2 === 0 ? 2.6 : -1.5) + phase * 2.2;
      const sx = ox + Math.cos(th) * dist;
      const sy = oy + Math.sin(th) * dist;
      if (sx > 1 && sx < 63 && sy > 1 && sy < 63) {
        g.ellipse(
          sx,
          sy,
          0.65,
          0.52,
          k % 2 === 0 ? tint(SHADOW_SLASH_PAL.inkBlack) : tint(SHADOW_SLASH_PAL.purpleBright),
          true
        );
      }
    }
  }
}

const shadowSlashCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..11) of the Shadow Assassin's Super: Huge Purple Ink Crescent X-Slash.
 * Inspired by sweeping crescent-arc slash kinematics with jagged feathered outer ribbons,
 * bright luminous inner leading rims, and fragmenting dry-brush ink decay in purple & black.
 */
export function drawAssassinShadowSlashBoardEffect(
  rawFrame: number,
  dir: Direction8 = 'SE'
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `shadow_crescent_x_slash_v3_${dir}_${frame}`;
  const cached = shadowSlashCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
  // Two crisp intersecting diagonal crescent arcs crossing through (cx, cy)
  const ang1 = dirRad + 0.72;
  const ang2 = dirRad - 0.72;

  if (frame === 4) {
    // Faint dark ink curl preview right before resurface
    drawCrescentInkSlashArm(g, cx, cy, ang1, 18.0, 1.05, 1.1, 0.06, 1, 1.1);
  } else if (frame === 5) {
    // Frame 5: Tight curled dark ink initiation streak
    drawCrescentInkSlashArm(g, cx, cy, ang1, 18.0, 1.55, 1.65, 0.1, 1, 1.1);
  } else if (frame === 6) {
    // Frame 6: Beat 1 — FIRST HUGE SWEPT PURPLE CRESCENT SLASH + tight wind-up of Beat 2
    drawCrescentInkSlashArm(g, cx, cy, ang1, 20.5, 1.92, 3.05, 0.34, 1, 1.1);
    drawCrescentInkSlashArm(g, cx, cy, ang2, 18.2, 1.55, 1.6, 0.12, -1, 2.7);
  } else if (frame === 7) {
    // Frame 7: Beat 2 — SECOND HUGE SWEPT CRESCENT COUNTER-CUTS to form the blazing crescent X
    drawCrescentInkSlashArm(g, cx, cy, ang1, 21.0, 1.96, 2.85, 0.5, 1, 1.1);
    drawCrescentInkSlashArm(g, cx, cy, ang2, 20.8, 1.96, 3.15, 0.36, -1, 2.7);
  } else if (frame === 8) {
    // Frame 8: Full Peak Crescent X-Slash Lock — razor glow rims & feathered purple/black ink plumes
    drawCrescentInkSlashArm(g, cx, cy, ang1, 21.2, 1.92, 2.55, 0.64, 1, 1.1);
    drawCrescentInkSlashArm(g, cx, cy, ang2, 21.2, 1.94, 2.75, 0.54, -1, 2.7);
  } else if (frame === 9) {
    // Frame 9: Crescent X arms fragment into shredding wispy ribbons & flying droplets
    drawCrescentInkSlashArm(g, cx, cy, ang1, 21.4, 1.86, 2.0, 0.78, 1, 1.1);
    drawCrescentInkSlashArm(g, cx, cy, ang2, 21.4, 1.88, 2.15, 0.7, -1, 2.7);
  } else if (frame === 10) {
    // Frame 10: Thin dissipating dark purple & black crescent tip traces
    drawCrescentInkSlashArm(g, cx, cy, ang1, 21.5, 1.78, 1.45, 0.9, 1, 1.1);
    drawCrescentInkSlashArm(g, cx, cy, ang2, 21.5, 1.8, 1.55, 0.84, -1, 2.7);
  } else if (frame === 11) {
    // Frame 11: Final disappearing crescent ink wisps & specks
    drawCrescentInkSlashArm(g, cx, cy, ang1, 21.6, 1.65, 1.0, 0.96, 1, 1.1);
    drawCrescentInkSlashArm(g, cx, cy, ang2, 21.6, 1.65, 1.0, 0.94, -1, 2.7);
  }

  const canvas = g.toCanvas();
  shadowSlashCache.set(key, canvas);
  return canvas;
}

function drawFireImpactBurst(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  radius: number,
  intensity = 1.0
): void {
  const r = radius * intensity;
  if (r < 0.7) return;

  g.ellipse(cx, cy, r * 1.15, r * 0.92, FIREBALL_PAL.crimsonDark, true);
  g.ellipse(cx, cy, r * 0.92, r * 0.78, FIREBALL_PAL.crimsonFlame, true);
  g.ellipse(cx, cy - r * 0.08, r * 0.74, r * 0.66, FIREBALL_PAL.orangeMid, true);
  g.ellipse(cx, cy - r * 0.14, r * 0.52, r * 0.48, FIREBALL_PAL.amberLit, true);
  if (intensity > 0.55) {
    g.ellipse(cx, cy - r * 0.18, r * 0.34, r * 0.34, FIREBALL_PAL.goldBright, true);
  }
  if (intensity > 0.78) {
    g.ellipse(cx, cy - r * 0.2, r * 0.2, r * 0.2, FIREBALL_PAL.whiteCore, true);
  }
}

function drawFireCascadeStream(
  g: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  tailT: number,
  headT: number,
  baseWidth: number,
  seed: number,
  intensity = 1.0
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy) || 1;
  const px = -dy / dist;
  const py = dx / dist;
  const steps = 28;

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = tailT + (headT - tailT) * u;
    if (t < 0 || t > 1.08) continue;

    // Gentle flame undulation along stream path
    const wave = Math.sin(t * Math.PI * 2.5 + seed) * (0.9 * (1 - u * 0.35));
    const sx = clampBp(x0 + dx * t + px * wave);
    const sy = clampBp(y0 + dy * t + py * wave - Math.sin(u * Math.PI) * 0.8);

    const taper = Math.pow(u, 0.65) * (0.55 + Math.sin(u * Math.PI * 0.85) * 0.6);
    const rad = Math.max(0.45, baseWidth * taper * intensity);

    g.ellipse(sx, sy, rad * 1.15, rad * 0.95, FIREBALL_PAL.crimsonFlame, true);
    g.ellipse(sx, sy - 0.15, rad * 0.82, rad * 0.72, FIREBALL_PAL.orangeMid, true);
    if (u > 0.38) {
      g.ellipse(sx, sy - 0.22, rad * 0.54, rad * 0.48, FIREBALL_PAL.amberLit, true);
    }
    if (u > 0.72 && intensity > 0.65) {
      g.ellipse(sx, sy - 0.25, rad * 0.32, rad * 0.32, u > 0.88 ? FIREBALL_PAL.whiteCore : FIREBALL_PAL.goldBright, true);
    }
  }
}

function drawPixelFirePlume(
  g: ScaledPixelGrid,
  hx: number,
  hy: number,
  scale: number,
  phaseSeed: number,
  alphaScale = 1.0
): void {
  if (scale <= 0.12) return;

  const tint = (c: ColorRGBA, mult = 1.0): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(20, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];

  // Ground scorch ember pool inside the hex
  g.ellipse(
    clampBp(hx),
    clampBp(hy + 1.1),
    clampBp(4.8 * scale, 0.5, 10),
    clampBp(2.5 * scale, 0.5, 6),
    tint(FIREBALL_PAL.crimsonDark, 0.82),
    true
  );
  g.ellipse(
    clampBp(hx),
    clampBp(hy + 0.6),
    clampBp(3.6 * scale, 0.4, 8),
    clampBp(1.9 * scale, 0.4, 5),
    tint(FIREBALL_PAL.redOrange, 0.9),
    true
  );

  // 3 leaping flame tongues inside the hex footprint
  const tongues = [
    { ox: -2.0 * scale, height: 4.8 * scale, w: 1.55 * scale, p: phaseSeed + 0.4 },
    { ox: 0.1 * scale, height: 6.4 * scale, w: 2.05 * scale, p: phaseSeed + 1.9 },
    { ox: 2.1 * scale, height: 4.5 * scale, w: 1.5 * scale, p: phaseSeed + 3.5 },
  ];

  for (let ti = 0; ti < tongues.length; ti++) {
    const tg = tongues[ti];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps; // 0 = base, 1 = sharp tip
      const sway = Math.sin(t * Math.PI * 1.4 + tg.p) * (0.75 * scale * t);
      const px = clampBp(hx + tg.ox * (1 - t * 0.25) + sway);
      const py = clampBp(hy + 0.9 - t * tg.height);
      const r = Math.max(0.42, tg.w * (1 - Math.pow(t, 1.15) * 0.82));

      const outerCol = t > 0.72 ? FIREBALL_PAL.orangeMid : FIREBALL_PAL.crimsonFlame;
      g.ellipse(px, py, r, r * 0.88, tint(outerCol), true);

      if (t < 0.82) {
        g.ellipse(px, py + 0.12, r * 0.72, r * 0.66, tint(FIREBALL_PAL.orangeBright), true);
      }
      if (t < 0.62 && ti === 1) {
        g.ellipse(px, py + 0.2, r * 0.48, r * 0.45, tint(FIREBALL_PAL.amberLit), true);
      }
    }
  }

  // Hot glowing heart at center of the hex fire
  if (scale >= 0.45) {
    g.ellipse(
      clampBp(hx),
      clampBp(hy - 0.3 * scale),
      1.65 * scale,
      1.45 * scale,
      tint(FIREBALL_PAL.goldBright),
      true
    );
  }
  if (scale >= 0.75) {
    g.ellipse(
      clampBp(hx),
      clampBp(hy - 0.1 * scale),
      0.88 * scale,
      0.88 * scale,
      tint(FIREBALL_PAL.whiteCore),
      true
    );
  }

  // Rising spark motes above tips
  for (let s = 0; s < 2; s++) {
    const sx = clampBp(hx + Math.sin(phaseSeed * 2.1 + s * 2.4) * 3.1 * scale);
    const sy = clampBp(hy - (4.8 + s * 1.6) * scale - ((Math.round(phaseSeed) + s) % 2) * 0.9);
    g.blend(sx, sy, tint(s === 0 ? FIREBALL_PAL.goldBright : FIREBALL_PAL.orangeBright));
  }
}

const fireballSpreadCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..11) of the Mage's basic-attack Fireball Cascade board effect centered on the target hex.
 * - Tier 1: Fireball slams target hex and cascades into the next 2 adjacent hexes behind the target.
 * - Tier 2: Fireball slams target hex and cascades into the 4 adjacent hexes behind/flanking the target.
 */
export function drawFireballSpreadBoardEffect(
  rawFrame: number,
  travelDir: Direction8 = 'SE',
  tier: 1 | 2 = 1
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `fire_spread_t${tier}_${travelDir}_${frame}`;
  const cached = fireballSpreadCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const travelRad = (DIRECTION_MAP[travelDir].degrees * Math.PI) / 180;
  const uxIn = Math.cos(travelRad);
  const uyIn = Math.sin(travelRad);

  const spreadCoords = getFireballSpreadHexes({ q: 0, r: 0 }, travelDir, tier);
  const targets = spreadCoords.map((h, idx) => {
    const pt = hexToPixel(h, 1);
    const ux = pt.x / Math.sqrt(3);
    const uy = pt.y / Math.sqrt(3);
    return {
      idx,
      hx: cx + ux * HEX_BP_DIST,
      hy: cy + uy * HEX_BP_DIST,
      ux,
      uy,
      isPrimaryRear: idx < 2,
    };
  });

  if (frame === 0) {
    // Frame 0: Firebolt impact streak from incoming direction + blinding impact flare on target hex
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const sx = clampBp(cx - uxIn * (7.5 - t * 6.5));
      const sy = clampBp(cy - uyIn * (7.5 - t * 6.5));
      g.ellipse(sx, sy, 0.8 + t * 1.1, 0.8 + t * 1.1, t > 0.6 ? FIREBALL_PAL.amberLit : FIREBALL_PAL.orangeMid, true);
    }
    drawFireImpactBurst(g, cx, cy, tier === 2 ? 5.8 : 5.0, 1.0);
    // Initial directional flame licks aiming toward each spread hex
    for (const t of targets) {
      drawFireCascadeStream(g, cx, cy, t.hx, t.hy, 0.05, 0.28, 1.4, t.idx * 1.3, 0.85);
    }
  } else if (frame === 1) {
    // Frame 1: Target detonation + forked fire streams surging outward
    drawFireImpactBurst(g, cx, cy, tier === 2 ? 7.2 : 6.4, 1.0);
    for (const t of targets) {
      const reach = t.isPrimaryRear ? 0.56 : 0.44;
      drawFireCascadeStream(g, cx, cy, t.hx, t.hy, 0.08, reach, tier === 2 ? 1.85 : 1.7, t.idx * 1.6 + 0.5, 1.0);
    }
  } else if (frame === 2) {
    // Frame 2: Target blaze subsides as fire tongues surge deep into the spread hexes
    drawFireImpactBurst(g, cx, cy, tier === 2 ? 5.4 : 4.8, 0.85);
    for (const t of targets) {
      const reach = t.isPrimaryRear ? 0.88 : 0.74;
      drawFireCascadeStream(g, cx, cy, t.hx, t.hy, 0.16, reach, tier === 2 ? 2.0 : 1.9, t.idx * 1.7 + 1.1, 1.0);
    }
  } else if (frame === 3) {
    // Frame 3: Fire streams strike the spread hex centers!
    drawFireImpactBurst(g, cx, cy, 3.8, 0.68);
    for (const t of targets) {
      const reach = t.isPrimaryRear ? 1.02 : 0.94;
      drawFireCascadeStream(g, cx, cy, t.hx, t.hy, 0.34, reach, 1.8, t.idx * 1.9 + 1.7, 0.95);
      drawFireImpactBurst(g, t.hx, t.hy, t.isPrimaryRear ? 4.4 : 3.6, 0.95);
    }
  } else if (frame >= 4 && frame <= 8) {
    // Frames 4..8: Full multi-hex flame plumes blazing across target spread hexes
    const centerEmberScale = Math.max(0, 0.55 - (frame - 4) * 0.11);
    if (centerEmberScale > 0.1) {
      drawFireImpactBurst(g, cx, cy, 3.0, centerEmberScale);
    }
    const plumeScaleMap = [1.02, 1.18, 1.12, 0.98, 0.82];
    const pScale = plumeScaleMap[frame - 4];

    for (const t of targets) {
      // Brief fading ember bridge back to target hex on frame 4..5
      if (frame <= 5) {
        drawFireCascadeStream(
          g,
          cx,
          cy,
          t.hx,
          t.hy,
          0.35 + (frame - 4) * 0.25,
          0.95,
          1.15,
          t.idx * 1.4 + frame,
          frame === 4 ? 0.65 : 0.42
        );
      }
      drawPixelFirePlume(g, t.hx, t.hy, pScale, frame * 1.25 + t.idx * 1.7, 1.0);
    }
  } else if (frame === 9) {
    // Frame 9: Flames simmer down into bright orange cinders
    for (const t of targets) {
      drawPixelFirePlume(g, t.hx, t.hy, 0.58, frame * 1.1 + t.idx * 1.8, 0.88);
    }
    for (let k = 0; k < 4; k++) {
      const a = travelRad + (k - 1.5) * 0.7;
      g.blend(clampBp(cx + Math.cos(a) * 3.0), clampBp(cy + Math.sin(a) * 3.0), FIREBALL_PAL.crimsonFlame);
    }
  } else if (frame === 10) {
    // Frame 10: Glowing coals & soft ash wisps across the burned hexes
    for (const t of targets) {
      drawPixelFirePlume(g, t.hx, t.hy, 0.36, frame * 1.3 + t.idx * 2.1, 0.68);
      g.blend(clampBp(t.hx - 1.2), clampBp(t.hy - 3.6), FIREBALL_PAL.ashLit);
      g.blend(clampBp(t.hx + 1.4), clampBp(t.hy - 4.4), FIREBALL_PAL.ashDark);
    }
  } else {
    // Frame 11: Final fading sparks & ash motes
    for (const t of targets) {
      g.blend(clampBp(t.hx - 1.0), clampBp(t.hy - 1.2), FIREBALL_PAL.redOrange);
      g.blend(clampBp(t.hx + 1.2), clampBp(t.hy - 2.6), FIREBALL_PAL.amberLit);
      g.blend(clampBp(t.hx + 0.2), clampBp(t.hy - 4.2), FIREBALL_PAL.ashDark);
    }
  }

  const canvas = g.toCanvas();
  fireballSpreadCache.set(key, canvas);
  return canvas;
}

function drawTaperedCrystalSpike(
  g: ScaledPixelGrid,
  baseX: number,
  baseY: number,
  tipX: number,
  tipY: number,
  halfBaseW: number,
  alphaScale = 1.0,
  flashWhite = false
): void {
  const steps = Math.max(8, Math.round(Math.hypot(tipX - baseX, tipY - baseY) * 2.2));
  const tint = (c: ColorRGBA, mult = 1.0): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(18, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = baseX + (tipX - baseX) * t;
    const cy = baseY + (tipY - baseY) * t;
    const w = Math.max(0.28, halfBaseW * (1 - Math.pow(t, 0.92)));
    const subSteps = Math.max(2, Math.ceil(w * 4));

    for (let j = 0; j <= subSteps; j++) {
      const u = (j / subSteps) * 2 - 1; // -1 = left lit facet, +1 = right shadow facet
      const px = clampBp(cx + u * w);
      const py = clampBp(cy);
      let col: ColorRGBA;
      if (flashWhite) {
        col = u < 0.2 ? GLACIER_PAL.whiteCore : GLACIER_PAL.frostBright;
      } else if (u < -0.45 || t > 0.85) {
        col = GLACIER_PAL.whiteCore;
      } else if (u < 0.05) {
        col = t > 0.5 ? GLACIER_PAL.iceHi : GLACIER_PAL.frostBright;
      } else if (u < 0.52) {
        col = GLACIER_PAL.azureMid;
      } else {
        col = GLACIER_PAL.deepBlue;
      }
      g.blend(px, py, tint(col));
    }
  }
}

/**
 * Draws a true pointy-topped hexagonal color pulse / tint inside a hex without circular shockwaves.
 */
function drawHexColorPulse(
  g: ScaledPixelGrid,
  hx: number,
  hy: number,
  hexRadBp: number,
  fillCol: ColorRGBA,
  borderCol?: ColorRGBA
): void {
  const apothem = hexRadBp * (Math.sqrt(3) / 2);
  const x0 = Math.max(1, Math.floor(hx - apothem - 1));
  const x1 = Math.min(63, Math.ceil(hx + apothem + 1));
  const y0 = Math.max(1, Math.floor(hy - hexRadBp - 1));
  const y1 = Math.min(63, Math.ceil(hy + hexRadBp + 1));

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = Math.abs(x - hx);
      const dy = Math.abs(y - hy);
      const n1 = dx / apothem;
      const n2 = (dx * 0.5 + dy * (Math.sqrt(3) / 2)) / apothem;
      const distNorm = Math.max(n1, n2);
      if (distNorm <= 1.0) {
        if (borderCol && distNorm >= 0.86) {
          g.blend(x, y, borderCol);
        } else {
          g.blend(x, y, fillCol);
        }
      }
    }
  }
}

function drawPixelGlacierMonolith(
  g: ScaledPixelGrid,
  cx: number,
  baseY: number,
  scale: number,
  alphaScale = 1.0,
  flashWhite = false,
  slantLean = 0
): void {
  if (scale <= 0.1 || alphaScale <= 0.05) return;
  const tint = (c: ColorRGBA, mult = 1.0): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(20, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];

  const halfBaseW = 6.2 * scale;
  const peakH = 16.5 * scale;
  const leanShift = (t: number) => slantLean * t * peakH;
  const maxBpY = g.grid.h / g.scale - 0.8;

  // Main craggy faceted body tilting along slantLean (jagged tapered keel below baseY + towering spire above)
  const minT = -0.32;
  const rows = 40;
  for (let i = 0; i <= rows; i++) {
    const t = minT + (i / rows) * (1 - minT); // -0.32 (jagged bottom tip) .. 0 (waist) .. 1 (summit)
    const rowCx = cx + leanShift(t);
    const py = baseY - t * peakH;
    if (py < 1.2 || py > maxBpY) continue;

    let taper: number;
    if (t < 0) {
      // Jagged downward-tapering iceberg keel (no flat bottom)
      const k = Math.abs(t) / Math.abs(minT); // 0 at waist -> 1 at bottom point
      taper = Math.max(0.06, 1.0 - Math.pow(k, 0.88) * 0.94);
    } else if (t < 0.28) {
      taper = 1.0 - t * 0.18;
    } else if (t < 0.68) {
      taper = 0.95 - (t - 0.28) * 1.15;
    } else {
      taper = Math.max(0.06, 0.49 - (t - 0.68) * 1.38);
    }

    const halfW = halfBaseW * taper;
    const cols = Math.max(2, Math.ceil(halfW * 3.4));

    for (let j = 0; j <= cols; j++) {
      const u = (j / cols) * 2 - 1;
      const px = Math.max(0.8, Math.min(g.grid.w / g.scale - 0.8, rowCx + u * halfW));
      let col: ColorRGBA;

      const seam = Math.abs(u - (t - 0.45) * 0.75) < 0.11;
      if (flashWhite) {
        col = u < 0.25 || seam ? GLACIER_PAL.whiteCore : GLACIER_PAL.iceHi;
      } else if (t < 0) {
        // Shaded jagged underside crystal facets
        if (u < -0.58 || seam) col = GLACIER_PAL.iceHi;
        else if (u < -0.05) col = GLACIER_PAL.cyanMid;
        else if (u < 0.45) col = GLACIER_PAL.cobaltIce;
        else col = GLACIER_PAL.deepBlue;
      } else if (u < -0.62 || t > 0.88 || seam) {
        col = GLACIER_PAL.whiteCore;
      } else if (u < -0.15) {
        col = t > 0.45 ? GLACIER_PAL.iceHi : GLACIER_PAL.frostBright;
      } else if (u < 0.35) {
        col = t > 0.35 ? GLACIER_PAL.cyanMid : GLACIER_PAL.azureMid;
      } else if (u < 0.72) {
        col = GLACIER_PAL.cobaltIce;
      } else {
        col = GLACIER_PAL.deepBlue;
      }

      g.blend(px, py, tint(col));
    }
  }

  // Secondary jagged flanking ice shoulders tilted identically along the fall axis
  drawTaperedCrystalSpike(
    g,
    cx - 3.6 * scale,
    baseY - 0.4 * scale,
    cx - 5.2 * scale + leanShift(0.64),
    baseY - 10.6 * scale,
    2.05 * scale,
    alphaScale,
    flashWhite
  );
  drawTaperedCrystalSpike(
    g,
    cx + 3.5 * scale,
    baseY - 0.3 * scale,
    cx + 5.1 * scale + leanShift(0.57),
    baseY - 9.4 * scale,
    1.95 * scale,
    alphaScale,
    flashWhite
  );

  // Asymmetric jagged underside ice fangs hanging below the glacier waist
  drawTaperedCrystalSpike(
    g,
    cx - 3.3 * scale,
    baseY - 0.6 * scale,
    cx - 3.8 * scale + leanShift(-0.2),
    Math.min(maxBpY, baseY + 3.8 * scale),
    1.55 * scale,
    alphaScale,
    flashWhite
  );
  drawTaperedCrystalSpike(
    g,
    cx + 3.1 * scale,
    baseY - 0.6 * scale,
    cx + 3.4 * scale + leanShift(-0.18),
    Math.min(maxBpY, baseY + 3.1 * scale),
    1.4 * scale,
    alphaScale,
    flashWhite
  );
}

/**
 * Draws sharp faceted ice spike protrusions strictly along the OUTER perimeter edges of each adjacent hex
 * (skipping all interior edges between the center hex and neighboring Ring-1 hexes).
 */
function drawHexEdgeIceSpikes(
  g: ScaledPixelGrid,
  hx: number,
  hy: number,
  centerAngleToTarget: number,
  growFrac: number,
  alphaScale = 1.0,
  flashWhite = false
): void {
  if (growFrac <= 0.08 || alphaScale <= 0.05) return;

  // Only the 3 outward-facing edges of each Ring-1 hex (zero spikes in between hexes)
  const edgeRadius = 9.0;
  for (let e = 0; e < 6; e++) {
    const edgeAngle = (e * Math.PI) / 3;
    const diffFromOutward = Math.abs(normalizeAngleDiff(edgeAngle, centerAngleToTarget));
    if (diffFromOutward > Math.PI / 3 + 0.15) continue;

    const ex = clampBp(hx + Math.cos(edgeAngle) * edgeRadius, 2.2, 61.8);
    const ey = clampBp(hy + Math.sin(edgeAngle) * (edgeRadius * 0.94), 2.5, 61.5);

    const maxLen = (5.4 + (e % 2) * 0.9) * growFrac;
    const rawTipX = ex + Math.cos(edgeAngle) * (1.2 * growFrac);
    const rawTipY = ey - maxLen + Math.sin(edgeAngle) * (0.9 * growFrac);
    const tipX = clampBp(rawTipX, 2.0, 62.0);
    const tipY = clampBp(rawTipY, 2.0, 61.5);

    drawTaperedCrystalSpike(g, ex, ey, tipX, tipY, 1.32, alphaScale, flashWhite);

    // Secondary jagged shard offset cleanly along the same outer edge
    const tangentOffset = 0.22 * (diffFromOutward < 0.2 ? 1 : Math.sign(normalizeAngleDiff(edgeAngle, centerAngleToTarget)));
    const sideAngle = edgeAngle + tangentOffset;
    if (Math.abs(normalizeAngleDiff(sideAngle, centerAngleToTarget)) <= Math.PI / 2 - 0.1) {
      const sx = clampBp(hx + Math.cos(sideAngle) * (edgeRadius - 0.2), 2.2, 61.8);
      const sy = clampBp(hy + Math.sin(sideAngle) * (edgeRadius * 0.94), 2.5, 61.5);
      const sTipX = clampBp(sx + Math.cos(sideAngle) * (0.8 * growFrac), 2.0, 62.0);
      const sTipY = clampBp(sy - maxLen * 0.62, 2.0, 61.5);
      drawTaperedCrystalSpike(g, sx, sy, sTipX, sTipY, 0.85, alphaScale * 0.92, flashWhite);
    }
  }
}

/**
 * Renders the sustained Frozen Zone look: clean icy hex color change across all 7 hexes
 * plus sharp ice spike protrusions staying on the outer perimeter edges.
 */
function paintFrozenZoneHexFloor(
  g: ScaledPixelGrid,
  centerPoint: { x: number; y: number },
  adjPoints: Array<{ hx: number; hy: number; angle: number }>,
  pulseTick: number,
  spikeGrow = 0.92,
  alphaScale = 1.0
): void {
  const tint = (c: ColorRGBA, mult = 1.0): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(15, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];

  const allPts = [
    { x: centerPoint.x, y: centerPoint.y },
    ...adjPoints.map((a) => ({ x: a.hx, y: a.hy })),
  ];

  for (let i = 0; i < allPts.length; i++) {
    const pt = allPts[i];
    const pulse = 0.88 + 0.12 * Math.sin(pulseTick * 0.8 + i * 0.9);
    drawHexColorPulse(
      g,
      pt.x,
      pt.y,
      10.8,
      tint(GLACIER_PAL.frostFloor, 1.08 * pulse),
      tint(GLACIER_PAL.frostEdge, 0.82 * pulse)
    );
  }

  for (const a of adjPoints) {
    drawHexEdgeIceSpikes(g, a.hx, a.hy, a.angle, spikeGrow, alphaScale, false);
  }
}

const frozenZoneCache = new Map<number, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..7) of the Tier 3 persistent 7-hex Frozen Zone (outer-edge ice spikes + hex color change for 4s).
 */
export function drawFrozenZoneBoardEffect(rawFrame: number): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const cached = frozenZoneCache.get(frame);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const adjPoints = HEX_DIRECTIONS.map((offset) => {
    const pt = hexToPixel(offset, 1);
    const ux = pt.x / Math.sqrt(3);
    const uy = pt.y / Math.sqrt(3);
    return {
      hx: cx + ux * HEX_BP_DIST,
      hy: cy + uy * HEX_BP_DIST,
      angle: Math.atan2(uy, ux),
    };
  });

  paintFrozenZoneHexFloor(g, { x: cx, y: cy }, adjPoints, frame, 0.92, 1.0);

  const canvas = g.toCanvas();
  frozenZoneCache.set(frame, canvas);
  return canvas;
}

const glacierImpactCache = new Map<string, HTMLCanvasElement>();

const fallingGlacierCache = new Map<number, HTMLCanvasElement>();

/**
 * Pixel-identical falling slanted glacier monolith with upward frost trails (40x48 blueprint -> 125x150px)
 * used on tactical boards so the glacier can plunge in from high sky coordinates above the hex ring.
 */
export function drawFallingGlacierSprite(travelDir: Direction8 = 'SE'): HTMLCanvasElement {
  const dirRad = (DIRECTION_MAP[travelDir].degrees * Math.PI) / 180;
  const dirCos = Math.cos(dirRad);
  const fallSide = Math.abs(dirCos) > 0.25 ? Math.sign(dirCos) : 1;

  const cached = fallingGlacierCache.get(fallSide);
  if (cached) return cached;

  const bpW = 40;
  const bpH = 48;
  const w = Math.round(BOARD_EFFECT_SIZE * (bpW / BOARD_EFFECT_BLUEPRINT)); // 125
  const h = Math.round(BOARD_EFFECT_SIZE * (bpH / BOARD_EFFECT_BLUEPRINT)); // 150
  const g = new ScaledPixelGrid(w, h, bpW);

  const baseX = 20 + fallSide * 2.5;
  const baseY = 40;

  // Crisp upward icy speed streaks trailing behind the descending glacier
  for (let k = -2; k <= 2; k++) {
    const ox = k * 2.3;
    const streakLen = 14 - Math.abs(k) * 2.5;
    g.line(
      Math.max(1, Math.min(bpW - 2, baseX + ox - fallSide * 7.8)),
      Math.max(1, baseY - 12 - streakLen),
      Math.max(1, Math.min(bpW - 2, baseX + ox - fallSide * 1.0)),
      Math.min(bpH - 2, baseY - 4),
      Math.abs(k) <= 1 ? GLACIER_PAL.frostBright : GLACIER_PAL.mist
    );
  }

  drawPixelGlacierMonolith(g, baseX, baseY, 1.05, 1.0, false, -0.32 * fallSide);

  const canvas = g.toCanvas();
  fallingGlacierCache.set(fallSide, canvas);
  return canvas;
}

/**
 * Renders 1 frame (0..11) of the Mage's Super: Glacial Nova centered on the target spot.
 * Mage floats with circling ice shards during frames 0..3 (casting delay),
 * then a large slanted glacier falls from high above (frames 4..5), lands (frame 6),
 * immediately breaks upon landing (frame 7), and leaves outer-edge ice spikes + hex color change.
 */
export function drawGlacierImpactBoardEffect(
  rawFrame: number,
  tier: 1 | 3 = 1,
  travelDir: Direction8 = 'SE',
  includeFallingMonolith = true
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `glacier_v6_t${tier}_${travelDir}_${includeFallingMonolith ? 1 : 0}_${frame}`;
  const cached = glacierImpactCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const dirRad = (DIRECTION_MAP[travelDir].degrees * Math.PI) / 180;
  const dirCos = Math.cos(dirRad);
  const fallSide = Math.abs(dirCos) > 0.25 ? Math.sign(dirCos) : 1;

  const adjPoints = HEX_DIRECTIONS.map((offset, idx) => {
    const pt = hexToPixel(offset, 1);
    const ux = pt.x / Math.sqrt(3);
    const uy = pt.y / Math.sqrt(3);
    return {
      idx,
      hx: cx + ux * HEX_BP_DIST,
      hy: cy + uy * HEX_BP_DIST,
      angle: Math.atan2(uy, ux),
    };
  });

  if (frame <= 1) {
    // Frames 0..1: Mage lifts off & begins floating (casting delay — target zone remains clear before glacier forms)
  } else if (frame <= 3) {
    // Frames 2..3: Mage floats high with circling ice shards while frost lock-on builds on target hex (no glacier yet)
    const charge = (frame - 1) / 2; // 0.5, 1.0
    drawHexColorPulse(
      g,
      cx,
      cy,
      10.8,
      [14, 165, 233, Math.round(28 + charge * 44)],
      [186, 230, 253, Math.round(75 + charge * 95)]
    );
    if (frame === 3) {
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + frame * 0.6;
        g.blend(cx + Math.cos(a) * 3.8, cy + Math.sin(a) * 2.6, GLACIER_PAL.whiteCore);
      }
    }
  } else if (frame === 4) {
    // Frame 4: High-altitude slanted entry from very top sky edge toward target hex
    drawHexColorPulse(g, cx, cy, 11.0, [56, 189, 248, 82], [224, 242, 254, 185]);
    if (includeFallingMonolith) {
      const highX = cx - fallSide * 9.5;
      const highY = cy - 19.5;
      for (let k = -2; k <= 2; k++) {
        const ox = k * 2.1;
        g.line(
          clampBp(highX + ox - fallSide * 4.5),
          clampBp(highY - 9.5),
          clampBp(highX + ox + fallSide * 1.4),
          clampBp(highY + 1.5),
          GLACIER_PAL.mist
        );
      }
      drawPixelGlacierMonolith(g, highX, highY, 0.96, 0.96, false, -0.35 * fallSide);
    }
  } else if (frame === 5) {
    // Frame 5: Slanted plummet rushing downward onto target hex
    drawHexColorPulse(g, cx, cy, 11.2, [56, 189, 248, 115], [224, 242, 254, 225]);
    if (includeFallingMonolith) {
      const dropX = cx - fallSide * 4.6;
      const dropY = cy - 9.5;
      for (let k = -2; k <= 2; k++) {
        const ox = k * 2.2;
        g.line(
          clampBp(dropX + ox - fallSide * 5.2),
          clampBp(dropY - 8.5),
          clampBp(dropX + ox + fallSide * 1.8),
          clampBp(dropY + 2.8),
          GLACIER_PAL.frostBright
        );
      }
      drawPixelGlacierMonolith(g, dropX, dropY, 1.04, 1.0, false, -0.28 * fallSide);
    }
  } else if (frame === 6) {
    // Frame 6: Big glacier slams on target spot -> bright hex slam flash
    drawHexColorPulse(g, cx, cy, 11.3, [186, 230, 253, 195], [255, 255, 255, 245]);
    drawPixelGlacierMonolith(g, cx, cy - 1.2, 1.1, 1.0, true, -0.1 * fallSide);
  } else if (frame === 7) {
    // Frame 7: Big glacier IMMEDIATELY breaks into scattered shards as icy hex zone spreads outward
    drawHexColorPulse(g, cx, cy, 11.0, [56, 189, 248, 128], [186, 230, 253, 195]);
    for (let k = 0; k < 7; k++) {
      const ang = (k / 7) * Math.PI * 2 + 0.25;
      const sx = cx + Math.cos(ang) * (4.2 + (k % 2) * 2.4);
      const sy = cy - 2.6 + Math.sin(ang) * 2.6 - (k % 3) * 1.6;
      drawTaperedCrystalSpike(
        g,
        sx,
        sy + 2.0,
        sx + Math.cos(ang) * 1.5,
        sy - 1.6,
        0.95,
        0.85,
        k % 2 === 0
      );
    }
    for (const a of adjPoints) {
      drawHexColorPulse(g, a.hx, a.hy, 11.0, [186, 230, 253, 150], [255, 255, 255, 225]);
      drawHexEdgeIceSpikes(g, a.hx, a.hy, a.angle, 0.48, 0.95, true);
    }
  } else if (frame === 8) {
    // Frame 8: Broken glacier cleared; 7-hex zone glows cyan while outer-edge spikes surge upward
    drawHexColorPulse(g, cx, cy, 10.9, [56, 189, 248, 105], [186, 230, 253, 180]);
    for (const a of adjPoints) {
      drawHexColorPulse(g, a.hx, a.hy, 10.9, [56, 189, 248, 128], [224, 242, 254, 210]);
      drawHexEdgeIceSpikes(g, a.hx, a.hy, a.angle, 0.96, 1.0, true);
    }
  } else if (frame === 9) {
    // Frame 9: Outer-edge ice spikes + clean icy hex color change peak/hold
    paintFrozenZoneHexFloor(
      g,
      { x: cx, y: cy },
      adjPoints,
      2,
      1.02,
      1.0
    );
  } else if (frame === 10) {
    // Frame 10: Tier 1 begins fading cleanly; Tier 3 stays locked in Frozen Zone
    paintFrozenZoneHexFloor(
      g,
      { x: cx, y: cy },
      adjPoints,
      4,
      tier === 3 ? 0.92 : 0.62,
      tier === 3 ? 1.0 : 0.66
    );
  } else {
    // Frame 11: Tier 1 final fade; Tier 3 sustains seamlessly into 4s Frozen Zone
    paintFrozenZoneHexFloor(
      g,
      { x: cx, y: cy },
      adjPoints,
      6,
      tier === 3 ? 0.92 : 0.28,
      tier === 3 ? 1.0 : 0.3
    );
  }

  const canvas = g.toCanvas();
  glacierImpactCache.set(key, canvas);
  return canvas;
}

export const BOARD_EFFECTS: BoardEffectDef[] = [
  {
    id: 'whirlwind_cleave',
    name: 'Whirlwind Cleave',
    sourceUnitId: 'barbarian',
    sourceUnitName: 'Wolf Barbarian',
    abilityName: 'Whirlwind Spin (Super)',
    trigger: '100 Mana Super Activation',
    anchorMode: 'caster',
    effectKind: 'whirlwind',
    hexCount: 6,
    hexRadiusPattern: 'Ring 1 (6 Adjacent Hexes)',
    damageText: '165 AoE Physical',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Massive 360° greataxe cyclone wave that sweeps across all 6 surrounding hexes around the Barbarian, cleaving every adjacent enemy simultaneously.',
    designSpecs: [
      '200×200 native pixel art canvas (64×64 blueprint at 3.125× scale matching unit sprites)',
      '12-frame sequence synced 1:1 with Wolf Barbarian super whirlwind frames',
      'Spans ~5.3× hex radius to cover all 6 adjacent hex centers & outer borders',
      'Razor-white steel outer cutting edge with gold-amber & crimson inner cyclone trail',
      'Hex-center impact flares fire as the leading blade edge crosses each of the 6 hexes',
    ],
    frameLabels: [
      'Coil',
      'Backswing',
      'Sweep 1',
      'Sweep 2',
      'Sweep 3',
      'Sweep 4',
      'Sweep 5',
      'Sweep 6',
      'Sweep 7',
      'Follow-Through',
      'Dissipate',
      'Embers',
    ],
    getAffectedHexes: () => HEX_DIRECTIONS.map((d) => ({ q: d.q, r: d.r })),
    drawFn: (frame, dir = 'SE') => drawBarbarianWhirlwindBoardEffect(frame, dir),
  },
  {
    id: 'fireball_cascade_t1',
    name: 'Fireball Cascade (Tier 1)',
    sourceUnitId: 'mage',
    sourceUnitName: 'Arcane Mage',
    abilityName: 'Fire Bolt (Basic Attack)',
    trigger: 'Basic Attack Impact',
    anchorMode: 'target',
    effectKind: 'fireball',
    spreadTier: 1,
    hexCount: 2,
    hexRadiusPattern: 'Next 2 Hexes Behind Target',
    damageText: '58 + 26 Cascade',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Arcane Mage Fire Bolt detonates on the primary target and splashes blazing fire tongues across the next 2 hexes directly behind them along the shot trajectory.',
    designSpecs: [
      '200×200 native pixel art centered on the primary target hex (5.3× hex radius footprint)',
      '8-directional impact orientation rotates the 2-hex rear cone smoothly around the target',
      'White-gold core detonation splits into 2 forked fire streams that ignite both rear hexes',
      'Multi-layered pixel flame plumes blaze inside both rear hexes before simmering to ash',
    ],
    frameLabels: [
      'Strike',
      'Detonate',
      'Surge',
      'Reach',
      'Ignite',
      'Blaze Peak',
      'Flare',
      'Burn',
      'Sustain',
      'Simmer',
      'Cinders',
      'Embers',
    ],
    getAffectedHexes: (dir) => getFireballSpreadHexes({ q: 0, r: 0 }, dir, 1),
    drawFn: (frame, dir = 'SE') => drawFireballSpreadBoardEffect(frame, dir, 1),
  },
  {
    id: 'fireball_cascade_t2',
    name: 'Fireball Cascade (Tier 2)',
    sourceUnitId: 'mage',
    sourceUnitName: 'Arcane Mage',
    abilityName: 'Fire Bolt (Tier 2 Upgrade)',
    trigger: 'Basic Attack Impact (Tier 2)',
    anchorMode: 'target',
    effectKind: 'fireball',
    spreadTier: 2,
    hexCount: 4,
    hexRadiusPattern: '4 Adjacent Hexes of Target',
    damageText: '58 + 35 Cascade II',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Upgraded Tier 2 Fireball Cascade amplifies the impact burst so roaring flames spread wider across all 4 adjacent hexes behind and flanking the target.',
    designSpecs: [
      '200×200 native pixel art centered on the primary target hex (5.3× hex radius footprint)',
      'Wider supercharged detonation feeds 4 distinct flame streams into the 4 adjacent hexes',
      'Covers the 2 rear hexes plus both side-flank hexes while leaving front hexes unharmed',
      'Synchronized 12-frame burn curve with heavier peak fire plumes and glowing cinder trails',
    ],
    frameLabels: [
      'Strike',
      'Burst',
      '4-Way Surge',
      'Reach',
      'Quad Ignite',
      'Inferno',
      'Flare',
      'Burn',
      'Sustain',
      'Simmer',
      'Cinders',
      'Embers',
    ],
    getAffectedHexes: (dir) => getFireballSpreadHexes({ q: 0, r: 0 }, dir, 2),
    drawFn: (frame, dir = 'SE') => drawFireballSpreadBoardEffect(frame, dir, 2),
  },
  {
    id: 'glacier_nova_t1',
    name: 'Glacial Nova (Super)',
    sourceUnitId: 'mage',
    sourceUnitName: 'Arcane Mage',
    abilityName: 'Glacial Nova (Super)',
    trigger: '100 Mana Super Activation',
    anchorMode: 'target',
    effectKind: 'glacier',
    spreadTier: 1,
    hexCount: 7,
    hexRadiusPattern: 'Target Spot + All 6 Adjacent Hexes',
    damageText: '145 + 85 Spikes',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Mage floats mid-air surrounded by circling ice shards to channel the spell before a colossal slanted glacier falls onto the target spot, immediately shatters on impact, and spreads an icy hex color pulse with outer-edge ice spikes across all 6 adjacent hexes.',
    designSpecs: [
      '200×200 native pixel art centered on target hex (5.3× hex radius covering full 7-hex ring)',
      'Frames 0–3 showcase Mage floating with circling ice shards during casting delay before glacier appears',
      'Frames 4–5 drop the tilted glacier monolith from high overhead, frame 6 slams target, and frame 7 immediately shatters it',
      'Ice spike protrusions rise strictly on the 18 outer perimeter edges—never in between hexes',
    ],
    frameLabels: [
      'Cast Gather',
      'Lift Float',
      'Shard Orbit',
      'Lock Target',
      'High Sky Drop',
      'Slanted Plummet',
      'Glacier Slam',
      'Break & Spread',
      'Outer Spikes',
      'Spike Peak',
      'Fade',
      'Vapor',
    ],
    getAffectedHexes: () => [{ q: 0, r: 0 }, ...HEX_DIRECTIONS.map((d) => ({ q: d.q, r: d.r }))],
    drawFn: (frame, dir = 'SE') => drawGlacierImpactBoardEffect(frame, 1, dir),
  },
  {
    id: 'glacier_nova_t3',
    name: 'Glacial Nova (Tier 3)',
    sourceUnitId: 'mage',
    sourceUnitName: 'Arcane Mage',
    abilityName: 'Glacial Nova (Tier 3 Upgrade)',
    trigger: '100 Mana Super (Tier 3)',
    anchorMode: 'target',
    effectKind: 'glacier',
    spreadTier: 3,
    zoneDurationSec: 4,
    hexCount: 7,
    hexRadiusPattern: '7-Hex Impact + 4s Frozen Zone',
    damageText: '145 + 4s Frozen Zone',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Tier 3 Glacial Nova includes the floating ice-shard cast delay before dropping a slanted glacier from high overhead that immediately breaks on impact, spreading the icy hex color change and outer-edge ice spikes that remain on the board for 4 seconds.',
    designSpecs: [
      'Same floating ice-shard casting delay, high sky glacier slam & immediate shatter as Tier 1',
      'Icy hex color change + outer-edge ice spikes lock seamlessly across all 7 hexes',
      'Final frozen effect persists for 4.0 seconds showing just the outer ice spikes and hex tint',
      'Chills & slows enemy attack speed while standing inside the 7-hex Frozen Zone',
    ],
    frameLabels: [
      'Cast Gather',
      'Lift Float',
      'Shard Orbit',
      'Lock Target',
      'High Sky Drop',
      'Slanted Plummet',
      'Glacier Slam',
      'Break & Spread',
      'Outer Spikes',
      'Spike Peak',
      'Zone Active',
      'Frozen Zone',
    ],
    getAffectedHexes: () => [{ q: 0, r: 0 }, ...HEX_DIRECTIONS.map((d) => ({ q: d.q, r: d.r }))],
    drawFn: (frame, dir = 'SE') => drawGlacierImpactBoardEffect(frame, 3, dir),
  },
  {
    id: 'shadow_x_slash',
    name: 'Shadow X-Slash (Super)',
    sourceUnitId: 'assassin',
    sourceUnitName: 'Shadow Assassin',
    abilityName: 'Shadow Slash (Super)',
    trigger: '100 Mana Super Activation',
    anchorMode: 'target',
    effectKind: 'shadow_x_slash',
    hexCount: 1,
    hexRadiusPattern: 'Single Target Hex',
    damageText: '195 Single Target',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Huge single-target sweeping crescent X-slash in deep purple and black ink centered on the target hex: two opposing curved crescent arcs whip across with luminous lavender leading rims, jagged feathered outer ink ribbons, and fragmenting droplet decay.',
    designSpecs: [
      '200×200 native pixel art centered on the single target hex (no wide AoE cleave)',
      'Curved crescent blades with bright purple-white leading inner rims tapering to razor tips',
      'Jagged feathered secondary ink ribbons peeling off the outer trailing edge',
      'Tail-first dry-brush breakup into detached ink wisps and flying droplets across frames 9–11',
    ],
    frameLabels: [
      'Dive Prep',
      'Flip Dive',
      'Submerge',
      'Shadow Travel',
      'Target Lock',
      'Curl Wind-Up',
      'Crescent 1',
      'Crescent 2 (X!)',
      'Crescent X Lock',
      'Tail Shred',
      'Ink Wisps',
      'Disappear',
    ],
    getAffectedHexes: () => [{ q: 0, r: 0 }],
    drawFn: (frame, dir = 'SE') => drawAssassinShadowSlashBoardEffect(frame, dir),
  },
];

/**
 * Builds a single horizontal 12-frame sprite sheet (e.g. 2400×200) for a board effect
 */
export function makeBoardEffectSheet(
  effect: BoardEffectDef,
  dir: Direction8 = 'SE'
): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = effect.cellW * effect.framesPerAnim;
  sheet.height = effect.cellH;
  const ctx = sheet.getContext('2d');
  if (!ctx) return sheet;
  ctx.imageSmoothingEnabled = false;

  for (let f = 0; f < effect.framesPerAnim; f++) {
    const cell = effect.drawFn(f, dir);
    ctx.drawImage(cell, f * effect.cellW, 0);
  }
  return sheet;
}
