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
export type BoardEffectKind = 'whirlwind' | 'sawstorm' | 'fireball' | 'glacier' | 'shadow_x_slash' | 'lightning_arrows';

export interface BoardEffectDef {
  id: string;
  name: string;
  sourceUnitId: 'barbarian' | 'knight' | 'archer' | 'assassin' | 'mage' | 'rzr';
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

const SAWSTORM_PAL = {
  whiteCore: [255, 255, 255, 250] as ColorRGBA,
  steelHi: [241, 245, 249, 238] as ColorRGBA,
  roseHi: [254, 202, 202, 242] as ColorRGBA,
  redBright: [248, 113, 113, 234] as ColorRGBA,
  redMid: [239, 68, 68, 220] as ColorRGBA,
  crimsonMid: [185, 28, 28, 198] as ColorRGBA,
  crimsonDark: [127, 29, 29, 158] as ColorRGBA,
  sparkRed: [252, 165, 165, 215] as ColorRGBA,
  dustLit: [226, 232, 240, 175] as ColorRGBA,
  dustMid: [148, 163, 184, 130] as ColorRGBA,
};

/**
 * Draws one serrated red saw-blade arc in the same swept pixel-art style as Barbarian's whirlwind wave,
 * featuring crisp repeating sawtooth crests along the outer edge and crimson motion-blur wake.
 */
function drawSweepingSawBladeArm(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  leadAngle: number,
  sweepRad: number,
  rMid: number,
  maxHalfThick: number,
  teethCount: number,
  intensity = 1.0
): void {
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0 = trailing wake, 1 = leading tooth tip
    const a = leadAngle + (1 - u) * sweepRad;
    const taper = Math.pow(u, 0.68) * Math.sin(Math.min(1, u * 1.12) * Math.PI * 0.68);

    // Sawtooth crest profile carved along the outer cutting rim
    const toothCycle = (u * teethCount) % 1;
    const sawToothAmp = u > 0.12 ? (0.85 + maxHalfThick * 0.52) * intensity * Math.min(1, u * 2.2) : 0;
    const toothLift =
      toothCycle < 0.72
        ? (toothCycle / 0.72) * sawToothAmp
        : ((1 - toothCycle) / 0.28) * sawToothAmp * 0.22;

    const halfSpan = (0.28 + taper * maxHalfThick) * intensity;
    const rOuter = rMid + halfSpan + toothLift;
    const rInner = Math.max(4, rMid - halfSpan * 0.78);

    for (let r = rInner; r <= rOuter; r += 0.36) {
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (px < 1 || px > 63 || py < 1 || py > 63) continue;

      const radFrac = (r - rInner) / Math.max(0.5, rOuter - rInner);
      const onToothCrest = toothCycle > 0.45 && toothCycle < 0.78 && radFrac > 0.66;
      let col: ColorRGBA;

      if ((u > 0.78 && radFrac > 0.74) || (onToothCrest && radFrac > 0.82)) {
        col = SAWSTORM_PAL.whiteCore;
      } else if ((u > 0.52 && radFrac > 0.62) || onToothCrest) {
        col = radFrac > 0.78 ? SAWSTORM_PAL.steelHi : SAWSTORM_PAL.roseHi;
      } else if (u > 0.32 && radFrac > 0.4) {
        col = radFrac > 0.64 ? SAWSTORM_PAL.redBright : SAWSTORM_PAL.redMid;
      } else if (radFrac > 0.2) {
        col = u > 0.2 ? SAWSTORM_PAL.crimsonMid : SAWSTORM_PAL.crimsonDark;
      } else {
        col = SAWSTORM_PAL.crimsonDark;
      }

      g.blend(px, py, col);
    }
  }

  // Razor-sharp red/steel speed streaks shooting off the leading saw teeth
  for (let k = 0; k < 2; k++) {
    const offsetA = leadAngle + k * 0.28 + 0.04;
    const rStart = rMid + maxHalfThick * (0.85 - k * 0.12);
    const rEnd = Math.min(30.6, rStart + 2.2 - k * 0.4);
    const x0 = clampBp(cx + Math.cos(offsetA) * rStart);
    const y0 = clampBp(cy + Math.sin(offsetA) * rStart);
    const x1 = clampBp(cx + Math.cos(offsetA - 0.16) * rEnd);
    const y1 = clampBp(cy + Math.sin(offsetA - 0.16) * rEnd);
    g.line(x0, y0, x1, y1, k === 0 ? SAWSTORM_PAL.whiteCore : SAWSTORM_PAL.roseHi);
  }
}

const sawstormCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..11) of RZR's Super: Core Split Sawstorm (6-Hex AoE Multi-Blade Saw Cyclone)
 * Built in the same sweeping pixel-art style as Barbarian's Whirlwind Cleave, in red with
 * multiple spinning serrated saw blades instead of a single massive axe wave.
 */
export function drawRzrSawstormBoardEffect(
  rawFrame: number,
  startDir: Direction8 = 'SE'
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `rzr_sawstorm_${startDir}_${frame}`;
  const cached = sawstormCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;

  const spinIdx0 = SPIN_DIR_ORDER.indexOf(startDir);
  const stepMap = [0, -1, 1, 2, 3, 4, 5, 6, 7, 0, 0, 0];
  const effDir = SPIN_DIR_ORDER[(spinIdx0 + stepMap[frame] + 8) % 8];
  const effRad = (DIRECTION_MAP[effDir].degrees * Math.PI) / 180;

  if (frame === 0) {
    // Frame 0: Core split charge — red/crimson pressure ring & 6 hex-direction spark ticks
    g.ring(cx, cy, 11.5, 11.5, 1.1, SAWSTORM_PAL.crimsonMid, true);
    g.ring(cx, cy, 9.8, 9.8, 0.7, SAWSTORM_PAL.redBright, true);
    for (let h = 0; h < 6; h++) {
      const a = (h * Math.PI) / 3;
      g.line(
        cx + Math.cos(a) * 13.5,
        cy + Math.sin(a) * 13.5,
        cx + Math.cos(a) * 16.5,
        cy + Math.sin(a) * 16.5,
        SAWSTORM_PAL.sparkRed
      );
    }
  } else if (frame === 1) {
    // Frame 1: 3 compact serrated red saw blades igniting outward
    const baseA = effRad + 0.45;
    for (let b = 0; b < 3; b++) {
      drawSweepingSawBladeArm(g, cx, cy, baseA + (b * Math.PI * 2) / 3, 0.85, 15.6, 1.45, 3, 0.78);
    }
    for (let h = 0; h < 6; h++) {
      const a = (h * Math.PI) / 3;
      g.ellipse(cx + Math.cos(a) * 19.5, cy + Math.sin(a) * 19.5, 1.05, 1.05, SAWSTORM_PAL.roseHi, true);
    }
  } else if (frame >= 2 && frame <= 8) {
    // Frames 2..8: Multi-blade red sawstorm sweeping across all 6 surrounding hexes
    const leadAngle = effRad - 0.65 - (frame - 2) * 0.24;
    const sweepProgress = (frame - 2) / 6;
    const pulse = Math.sin(sweepProgress * Math.PI);
    const outerR = 22.6 + pulse * 1.4;
    const outerThick = 2.15 + pulse * 0.65;
    const outerSweep = 0.88 + pulse * 0.2;

    // 4 outer Ring-1 spinning serrated red saw-blade arcs
    for (let b = 0; b < 4; b++) {
      const bladeLead = leadAngle + (b * Math.PI) / 2;
      drawSweepingSawBladeArm(g, cx, cy, bladeLead, outerSweep, outerR, outerThick, 4, 1.0);

      // Impact bursts where each blade's leading saw edge slices through any of the 6 hex centers
      for (let h = 0; h < 6; h++) {
        const hexAngle = (h * Math.PI) / 3;
        const diff = normalizeAngleDiff(bladeLead, hexAngle);
        if (Math.abs(diff) < 0.45) {
          const hx = cx + Math.cos(hexAngle) * 21.5;
          const hy = cy + Math.sin(hexAngle) * 21.5;
          g.ellipse(hx, hy, 1.85, 1.85, SAWSTORM_PAL.whiteCore, true);
          g.ring(hx, hy, 2.95, 2.95, 0.7, SAWSTORM_PAL.roseHi, true);
        }
      }
    }

    // 3 staggered inner red saw-blade arcs bridging RZR's split torso saw out to Ring 1
    for (let b = 0; b < 3; b++) {
      const innerLead = -leadAngle * 1.15 + (b * Math.PI * 2) / 3 + 0.35;
      drawSweepingSawBladeArm(g, cx, cy, innerLead, 0.92, 14.5, 1.45, 3, 0.86);
    }

    // Flying red spark motes & steel dust flecks around the perimeter
    for (let m = 0; m < 8; m++) {
      const ma = leadAngle + 0.3 + m * ((Math.PI * 2) / 8);
      const mr = 25.4 + ((frame + m) % 3) * 1.3;
      g.blend(
        clampBp(cx + Math.cos(ma) * mr),
        clampBp(cy + Math.sin(ma) * mr),
        m % 2 === 0 ? SAWSTORM_PAL.sparkRed : SAWSTORM_PAL.dustLit
      );
    }
  } else if (frame === 9) {
    // Frame 9: Clean follow-through saw-blade taper as hemispheres close back together
    const leadAngle = effRad - 1.1;
    for (let b = 0; b < 4; b++) {
      drawSweepingSawBladeArm(g, cx, cy, leadAngle + (b * Math.PI) / 2, 0.78, 24.0, 1.55, 3, 0.72);
    }
    for (let m = 0; m < 8; m++) {
      const ma = leadAngle + 0.25 + m * 0.78;
      const mr = 23.8 + (m % 2) * 1.8;
      g.blend(
        clampBp(cx + Math.cos(ma) * mr),
        clampBp(cy + Math.sin(ma) * mr),
        m % 2 === 0 ? SAWSTORM_PAL.redBright : SAWSTORM_PAL.sparkRed
      );
    }
  } else if (frame === 10) {
    // Frame 10: Dispersing red saw sparks & metallic dust trails
    const leadAngle = effRad - 1.1;
    for (let m = 0; m < 10; m++) {
      const a = leadAngle + 0.2 + m * 0.62;
      const r = 22.2 + (m % 3) * 2.1;
      g.ellipse(
        clampBp(cx + Math.cos(a) * r),
        clampBp(cy + Math.sin(a) * r),
        m % 3 === 0 ? 1.0 : 0.7,
        m % 3 === 0 ? 1.0 : 0.7,
        m % 2 === 0 ? SAWSTORM_PAL.sparkRed : SAWSTORM_PAL.dustLit,
        true
      );
    }
  } else {
    // Frame 11: Final fading crimson embers & dust motes
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + 0.2;
      const r = 24 + (k % 3) * 2.2;
      g.blend(
        clampBp(cx + Math.cos(a) * r),
        clampBp(cy + Math.sin(a) * r),
        k % 3 === 0 ? SAWSTORM_PAL.sparkRed : k % 3 === 1 ? SAWSTORM_PAL.crimsonDark : SAWSTORM_PAL.dustMid
      );
    }
  }

  const canvas = g.toCanvas();
  sawstormCache.set(key, canvas);
  return canvas;
}

const SHADOW_SLASH_PAL = {
  whiteCore: [255, 255, 255, 250] as ColorRGBA,
  steelHi: [241, 245, 249, 238] as ColorRGBA,
  lavenderHi: [243, 232, 255, 242] as ColorRGBA,
  purpleBright: [192, 132, 252, 236] as ColorRGBA,
  purpleMid: [168, 85, 247, 224] as ColorRGBA,
  violetMid: [126, 34, 206, 200] as ColorRGBA,
  violetDark: [88, 28, 135, 160] as ColorRGBA,
  sparkPurple: [216, 180, 254, 220] as ColorRGBA,
  dustLit: [226, 232, 240, 175] as ColorRGBA,
  dustMid: [148, 163, 184, 130] as ColorRGBA,
};

/**
 * Draws one sweeping purple slash arm in the exact swept pixel-art style of Barbarian & RZR's
 * super cleave/saw waves: smooth aerodynamic taper, blazing white/lavender leading edge,
 * saturated violet/purple wake, and crisp speed streaks shooting off the leading tip.
 */
function drawSweepingPurpleSlashArm(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  ang: number,
  radius: number,
  spanRad: number,
  maxHalfThick: number,
  phase: number, // 0..1 lifecycle progression
  curveSign: 1 | -1,
  intensity = 1.0
): void {
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const px = -uy * curveSign;
  const py = ux * curveSign;

  // Circle center offset so midpoint of the curved arm slices cleanly through (cx, cy)
  const ox = cx - px * radius;
  const oy = cy - py * radius;
  const centerTheta = Math.atan2(py, px);

  const startU =
    phase < 0.22
      ? 0.0
      : phase < 0.6
      ? (phase - 0.22) * 0.4
      : Math.min(0.68, 0.15 + (phase - 0.6) * 1.25);
  const endU = phase < 0.2 ? 0.45 + phase * 2.5 : 1.0;
  const alphaFade = phase > 0.72 ? Math.max(0.25, 1 - (phase - 0.72) * 2.4) : 1.0;

  const tint = (col: ColorRGBA): ColorRGBA => [
    col[0],
    col[1],
    col[2],
    Math.max(16, Math.min(255, Math.round(col[3] * alphaFade))),
  ];

  const steps = 68;
  for (let i = 0; i <= steps; i++) {
    const rawU = i / steps;
    if (rawU < startU || rawU > endU) continue;
    const u = (rawU - startU) / Math.max(0.1, endU - startU); // 0 = trailing tail, 1 = leading blade tip

    const sweepPos = (rawU - 0.5) * spanRad * curveSign;
    const theta = centerTheta + sweepPos;
    const rx = Math.cos(theta);
    const ry = Math.sin(theta);

    // Smooth aerodynamic crescent thickness matching Barbarian's drawSweepingCleaveWave
    const taper = Math.pow(u, 0.72) * Math.sin(Math.min(1, u * 1.1) * Math.PI * 0.62);
    const halfSpan = (0.32 + taper * maxHalfThick) * intensity;
    const rOuter = radius + halfSpan * 0.85; // inner/leading convex side or outer curve
    const rInner = radius - halfSpan;

    for (let r = rInner; r <= rOuter; r += 0.36) {
      const x = ox + rx * r;
      const y = oy + ry * r;
      if (x < 1 || x > 63 || y < 1 || y > 63) continue;

      // Normalized cross-section: 0 = trailing outer tail, 1 = hot leading cutting rim
      const radFrac = 1 - (r - rInner) / Math.max(0.5, rOuter - rInner);
      let col: ColorRGBA;

      if (u > 0.72 && radFrac > 0.76) {
        col = SHADOW_SLASH_PAL.whiteCore;
      } else if (u > 0.5 && radFrac > 0.6) {
        col = radFrac > 0.82 ? SHADOW_SLASH_PAL.steelHi : SHADOW_SLASH_PAL.lavenderHi;
      } else if (u > 0.32 && radFrac > 0.4) {
        col = radFrac > 0.66 ? SHADOW_SLASH_PAL.purpleBright : SHADOW_SLASH_PAL.purpleMid;
      } else if (radFrac > 0.2) {
        col = u > 0.2 ? SHADOW_SLASH_PAL.violetMid : SHADOW_SLASH_PAL.violetDark;
      } else {
        col = SHADOW_SLASH_PAL.violetDark;
      }

      g.blend(x, y, tint(col));
    }
  }

  // Razor-sharp purple/white speed streaks shooting off the leading edge (same style as Barbarian & RZR)
  if (phase >= 0.16 && phase <= 0.82) {
    const streakCount = intensity > 0.8 ? 3 : 2;
    for (let k = 0; k < streakCount; k++) {
      const uPos = endU - 0.08 - k * 0.12;
      const sweepPos = (uPos - 0.5) * spanRad * curveSign;
      const th = centerTheta + sweepPos;
      const rStart = radius - maxHalfThick * (0.65 - k * 0.1);
      const rEnd = rStart - (2.4 - k * 0.4);
      const tanSign = curveSign;
      const tx = -Math.sin(th) * tanSign;
      const ty = Math.cos(th) * tanSign;

      const x0 = clampBp(ox + Math.cos(th) * rStart);
      const y0 = clampBp(oy + Math.sin(th) * rStart);
      const x1 = clampBp(ox + Math.cos(th) * rEnd - tx * 1.4);
      const y1 = clampBp(oy + Math.sin(th) * rEnd - ty * 1.4);
      g.line(
        x0,
        y0,
        x1,
        y1,
        tint(k === 0 ? SHADOW_SLASH_PAL.whiteCore : k === 1 ? SHADOW_SLASH_PAL.lavenderHi : SHADOW_SLASH_PAL.purpleBright)
      );
    }
  }
}

const shadowSlashCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..11) of the Shadow Assassin's Super: Huge Purple X-Slash Wave.
 * Built in the exact swept pixel-art style of Barbarian's Whirlwind and RZR's Sawstorm,
 * keeping the single-target intersecting X form and vibrant purple/lavender/white palette.
 */
export function drawAssassinShadowSlashBoardEffect(
  rawFrame: number,
  dir: Direction8 = 'SE'
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `shadow_x_wave_v4_${dir}_${frame}`;
  const cached = shadowSlashCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
  // Two crisp intersecting diagonal slash arcs forming the X through (cx, cy)
  const ang1 = dirRad + 0.72;
  const ang2 = dirRad - 0.72;

  if (frame === 4) {
    // Wind-up coil ring & spark ticks on target hex (mirrors Barbarian/RZR initiation style)
    g.ring(cx, cy, 9.8, 9.8, 0.95, SHADOW_SLASH_PAL.violetMid, true);
    g.ring(cx, cy, 8.2, 8.2, 0.65, SHADOW_SLASH_PAL.purpleBright, true);
    for (let k = 0; k < 4; k++) {
      const a = dirRad + 0.72 + (k * Math.PI) / 2;
      g.line(
        cx + Math.cos(a) * 11.2,
        cy + Math.sin(a) * 11.2,
        cx + Math.cos(a) * 14.5,
        cy + Math.sin(a) * 14.5,
        SHADOW_SLASH_PAL.sparkPurple
      );
    }
  } else if (frame === 5) {
    // Frame 5: First purple slash ignites diagonally
    drawSweepingPurpleSlashArm(g, cx, cy, ang1, 34.0, 0.95, 2.1, 0.14, 1, 0.85);
    g.ellipse(cx, cy, 1.3, 1.3, SHADOW_SLASH_PAL.lavenderHi, true);
  } else if (frame === 6) {
    // Frame 6: Beat 1 — First huge swept purple X arm + Beat 2 ignition
    drawSweepingPurpleSlashArm(g, cx, cy, ang1, 35.0, 1.24, 3.2, 0.36, 1, 1.0);
    drawSweepingPurpleSlashArm(g, cx, cy, ang2, 34.0, 0.95, 1.9, 0.14, -1, 0.85);
    g.ellipse(cx, cy, 2.2, 2.2, SHADOW_SLASH_PAL.whiteCore, true);
    g.ring(cx, cy, 3.4, 3.4, 0.8, SHADOW_SLASH_PAL.lavenderHi, true);
  } else if (frame === 7) {
    // Frame 7: Beat 2 — Counter-slash completes the blazing purple X wave + impact burst!
    drawSweepingPurpleSlashArm(g, cx, cy, ang1, 35.5, 1.28, 3.0, 0.5, 1, 0.95);
    drawSweepingPurpleSlashArm(g, cx, cy, ang2, 35.5, 1.28, 3.3, 0.38, -1, 1.0);
    g.ellipse(cx, cy, 2.6, 2.6, SHADOW_SLASH_PAL.whiteCore, true);
    g.ring(cx, cy, 4.2, 4.2, 0.9, SHADOW_SLASH_PAL.lavenderHi, true);
    g.ring(cx, cy, 5.8, 5.8, 0.65, SHADOW_SLASH_PAL.purpleBright, true);
  } else if (frame === 8) {
    // Frame 8: Peak X-Slash Wave Hold with perimeter spark motes
    drawSweepingPurpleSlashArm(g, cx, cy, ang1, 36.0, 1.26, 2.7, 0.64, 1, 0.92);
    drawSweepingPurpleSlashArm(g, cx, cy, ang2, 36.0, 1.26, 2.9, 0.56, -1, 0.95);
    g.ellipse(cx, cy, 1.9, 1.9, SHADOW_SLASH_PAL.whiteCore, true);
    g.ring(cx, cy, 3.5, 3.5, 0.75, SHADOW_SLASH_PAL.purpleBright, true);
    for (let m = 0; m < 6; m++) {
      const ma = dirRad + m * (Math.PI / 3) + 0.3;
      const mr = 21.5 + (m % 2) * 2.2;
      g.blend(
        clampBp(cx + Math.cos(ma) * mr),
        clampBp(cy + Math.sin(ma) * mr),
        m % 2 === 0 ? SHADOW_SLASH_PAL.sparkPurple : SHADOW_SLASH_PAL.dustLit
      );
    }
  } else if (frame === 9) {
    // Frame 9: Clean follow-through purple X blade taper
    drawSweepingPurpleSlashArm(g, cx, cy, ang1, 36.5, 1.22, 2.0, 0.78, 1, 0.75);
    drawSweepingPurpleSlashArm(g, cx, cy, ang2, 36.5, 1.22, 2.1, 0.72, -1, 0.78);
    for (let m = 0; m < 8; m++) {
      const ma = dirRad + m * (Math.PI / 4) + 0.2;
      const mr = 18.5 + (m % 3) * 2.4;
      g.blend(
        clampBp(cx + Math.cos(ma) * mr),
        clampBp(cy + Math.sin(ma) * mr),
        m % 2 === 0 ? SHADOW_SLASH_PAL.purpleBright : SHADOW_SLASH_PAL.sparkPurple
      );
    }
  } else if (frame === 10) {
    // Frame 10: Dispersing purple sparks & metallic dust motes along the X diagonals
    for (let m = 0; m < 10; m++) {
      const armA = m % 2 === 0 ? ang1 : ang2;
      const sign = m < 5 ? 1 : -1;
      const a = armA + (m - 4.5) * 0.14;
      const r = 10 + (m % 5) * 3.1;
      g.ellipse(
        clampBp(cx + Math.cos(a) * r * sign),
        clampBp(cy + Math.sin(a) * r * sign),
        m % 3 === 0 ? 1.0 : 0.7,
        m % 3 === 0 ? 1.0 : 0.7,
        m % 2 === 0 ? SHADOW_SLASH_PAL.sparkPurple : SHADOW_SLASH_PAL.dustLit,
        true
      );
    }
  } else if (frame === 11) {
    // Frame 11: Final fading violet embers & dust motes
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.25;
      const r = 16 + (k % 3) * 3.0;
      g.blend(
        clampBp(cx + Math.cos(a) * r),
        clampBp(cy + Math.sin(a) * r),
        k % 3 === 0 ? SHADOW_SLASH_PAL.sparkPurple : k % 3 === 1 ? SHADOW_SLASH_PAL.violetDark : SHADOW_SLASH_PAL.dustMid
      );
    }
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

const LIGHTNING_ARROW_PAL = {
  outline: [22, 25, 34, 240] as ColorRGBA,
  whiteCore: [255, 255, 255, 252] as ColorRGBA,
  goldCore: [254, 249, 195, 248] as ColorRGBA,
  goldBright: [253, 224, 71, 245] as ColorRGBA,
  goldMid: [250, 204, 21, 232] as ColorRGBA,
  amberMid: [245, 158, 11, 205] as ColorRGBA,
  amberDeep: [217, 119, 6, 155] as ColorRGBA,
  featherHi: [255, 251, 235, 245] as ColorRGBA,
  featherGold: [253, 230, 138, 225] as ColorRGBA,
};

function drawLightningSegment(
  g: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  col: ColorRGBA,
  thick = 0.65
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.2) return;
  const steps = Math.max(2, Math.ceil(dist * 2.4));
  const px = -dy / dist;
  const py = dx / dist;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x0 + dx * t;
    const cy = y0 + dy * t;
    if (cx < 0.8 || cx > 63.2 || cy < 0.8 || cy > 63.2) continue;
    g.blend(cx, cy, col);
    if (thick > 0.5) {
      g.blend(clampBp(cx + px * thick * 0.6), clampBp(cy + py * thick * 0.6), col);
      g.blend(clampBp(cx - px * thick * 0.6), clampBp(cy - py * thick * 0.6), col);
    }
  }
}

function drawLightningBoltTrail(
  g: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  frame: number,
  seed: number,
  intensity = 1.0,
  drawBranches = true
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 1.2) return;
  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy;
  const py = ux;

  const segs = Math.max(4, Math.min(13, Math.round(dist / 2.4)));
  const pts: Array<{ x: number; y: number }> = [];
  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const env = Math.sin(t * Math.PI);
    const jitter =
      s === 0 || s === segs
        ? 0
        : Math.sin(s * 5.7 + frame * 3.9 + seed * 2.3) * 0.92 * env +
          Math.cos(s * 9.3 - frame * 2.7 + seed) * 0.42 * env;
    pts.push({
      x: clampBp(x0 + dx * t + px * jitter),
      y: clampBp(y0 + dy * t + py * jitter),
    });
  }

  const tint = (c: ColorRGBA): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(18, Math.min(255, Math.round(c[3] * intensity))),
  ];

  // Outer warm golden-amber lightning glow
  for (let s = 0; s < pts.length - 1; s++) {
    drawLightningSegment(g, pts[s].x, pts[s].y, pts[s + 1].x, pts[s + 1].y, tint(LIGHTNING_ARROW_PAL.amberMid), 0.45);
  }
  // Mid bright yellow bolt
  for (let s = 0; s < pts.length - 1; s++) {
    drawLightningSegment(g, pts[s].x, pts[s].y, pts[s + 1].x, pts[s + 1].y, tint(LIGHTNING_ARROW_PAL.goldBright), 0.2);
  }
  // Razor-sharp electric white inner filament
  for (let s = 0; s < pts.length - 1; s++) {
    g.line(pts[s].x, pts[s].y, pts[s + 1].x, pts[s + 1].y, tint(LIGHTNING_ARROW_PAL.whiteCore));
  }

  // Forking lightning sub-arcs snapping off vertices
  if (drawBranches && intensity > 0.45) {
    for (let s = 1; s < pts.length - 1; s += 2) {
      const side = ((s + frame + Math.round(seed)) % 2 === 0 ? 1 : -1);
      const bLen = 1.6 + ((s + frame) % 3) * 0.65;
      const bx = clampBp(pts[s].x + (ux * 0.65 + px * side * 0.9) * bLen);
      const by = clampBp(pts[s].y + (uy * 0.65 + py * side * 0.9) * bLen);
      const midBx = clampBp((pts[s].x + bx) * 0.5 + px * side * -0.45);
      const midBy = clampBp((pts[s].y + by) * 0.5 + py * side * -0.45);
      g.line(pts[s].x, pts[s].y, midBx, midBy, tint(LIGHTNING_ARROW_PAL.goldBright));
      g.line(midBx, midBy, bx, by, tint(LIGHTNING_ARROW_PAL.whiteCore));
    }
  }
}

/**
 * Draws a sleek golden lightning arrow slightly larger than Archer's normal arrow,
 * with a razor-sharp electric gold broadhead, glowing golden shaft, and luminous fletching.
 */
function drawGoldenLightningArrow(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  ang: number,
  len = 6.9,
  alphaScale = 1.0
): void {
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const px = -uy;
  const py = ux;
  const nockX = cx - ux * (len * 0.52);
  const nockY = cy - uy * (len * 0.52);
  const tipX = cx + ux * (len * 0.48);
  const tipY = cy + uy * (len * 0.48);

  const tint = (c: ColorRGBA): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(20, Math.min(255, Math.round(c[3] * alphaScale))),
  ];

  const headBaseX = tipX - ux * 2.05;
  const headBaseY = tipY - uy * 2.05;

  // Subtle bright tip glint
  g.ellipse(
    clampBp(tipX - ux * 0.7),
    clampBp(tipY - uy * 0.7),
    1.15,
    1.15,
    tint([253, 224, 71, 95]),
    true
  );

  // Crisp dark rim behind broadhead for razor silhouette contrast
  g.line(
    clampBp(headBaseX + px * 1.35),
    clampBp(headBaseY + py * 1.35),
    clampBp(tipX + ux * 0.3),
    clampBp(tipY + uy * 0.3),
    tint(LIGHTNING_ARROW_PAL.outline)
  );
  g.line(
    clampBp(headBaseX - px * 1.35),
    clampBp(headBaseY - py * 1.35),
    clampBp(tipX + ux * 0.3),
    clampBp(tipY + uy * 0.3),
    tint(LIGHTNING_ARROW_PAL.outline)
  );

  // Sleek electrified golden shaft
  const shaftSteps = 16;
  for (let i = 0; i <= shaftSteps; i++) {
    const t = i / shaftSteps;
    const sx = nockX + (headBaseX - nockX) * t;
    const sy = nockY + (headBaseY - nockY) * t;
    g.blend(clampBp(sx + px * 0.32), clampBp(sy + py * 0.32), tint(LIGHTNING_ARROW_PAL.amberMid));
    g.blend(clampBp(sx - px * 0.32), clampBp(sy - py * 0.32), tint(LIGHTNING_ARROW_PAL.goldBright));
    g.set(clampBp(sx), clampBp(sy), tint(t > 0.65 ? LIGHTNING_ARROW_PAL.whiteCore : LIGHTNING_ARROW_PAL.goldCore));
  }

  // Sharp golden-white lightning broadhead (slightly larger than normal arrow)
  for (let w = 0.95; w >= 0.25; w -= 0.35) {
    const fillCol = w > 0.65 ? LIGHTNING_ARROW_PAL.goldBright : LIGHTNING_ARROW_PAL.whiteCore;
    g.line(clampBp(headBaseX + px * w), clampBp(headBaseY + py * w), clampBp(tipX), clampBp(tipY), tint(fillCol));
    g.line(clampBp(headBaseX - px * w), clampBp(headBaseY - py * w), clampBp(tipX), clampBp(tipY), tint(fillCol));
  }
  g.line(clampBp(headBaseX), clampBp(headBaseY), clampBp(tipX), clampBp(tipY), tint(LIGHTNING_ARROW_PAL.whiteCore));

  // Sleek luminous golden-cream fletching feathers at the nock
  const fletchW = 1.2;
  g.line(
    clampBp(nockX),
    clampBp(nockY),
    clampBp(nockX - ux * 1.1 + px * fletchW),
    clampBp(nockY - uy * 1.1 + py * fletchW),
    tint(LIGHTNING_ARROW_PAL.featherHi)
  );
  g.line(
    clampBp(nockX),
    clampBp(nockY),
    clampBp(nockX - ux * 1.1 - px * fletchW),
    clampBp(nockY - uy * 1.1 - py * fletchW),
    tint(LIGHTNING_ARROW_PAL.featherHi)
  );
  g.line(
    clampBp(nockX + ux * 0.85),
    clampBp(nockY + uy * 0.85),
    clampBp(nockX - ux * 0.2 + px * (fletchW * 0.8)),
    clampBp(nockY - uy * 0.2 + py * (fletchW * 0.8)),
    tint(LIGHTNING_ARROW_PAL.featherGold)
  );
  g.line(
    clampBp(nockX + ux * 0.85),
    clampBp(nockY + uy * 0.85),
    clampBp(nockX - ux * 0.2 - px * (fletchW * 0.8)),
    clampBp(nockY - uy * 0.2 - py * (fletchW * 0.8)),
    tint(LIGHTNING_ARROW_PAL.featherGold)
  );
}

const lightningArrowCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..11) of Archer's Super: Golden Lightning Arrows Board Effect.
 * Canvas center (32, 32) is positioned ~1.6 hexes ahead of the Archer along `dir`,
 * so the bow origin sits cleanly inside the canvas at r = 23.5 behind center while slightly-larger
 * golden lightning arrows & crackling golden lightning trails streak across target hexes.
 */
export function drawArcherLightningArrowsBoardEffect(
  rawFrame: number,
  dir: Direction8 = 'SE',
  spreadTier: 1 | 3 = 1
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `archer_lightning_v2_${spreadTier}_${dir}_${frame}`;
  const cached = lightningArrowCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
  const ux = Math.cos(dirRad);
  const uy = Math.sin(dirRad);
  const px = -uy;
  const py = ux;

  // Bow launch point inside the 64x64 blueprint (23.5 bp units behind canvas center)
  const bowX = cx - ux * 23.5;
  const bowY = cy - uy * 23.5 - 1.3;
  const offsets = spreadTier === 3 ? [-0.26, -0.13, 0, 0.13, 0.26] : [-0.16, 0, 0.16];

  if (frame <= 2) {
    // Frames 0..2: Subtle golden static charge sparks gathering at bow
    if (frame >= 1) {
      for (let k = 0; k < 4; k++) {
        const a = dirRad + (k - 1.5) * 0.9 + frame * 0.4;
        const r = 1.8 + (frame % 2) * 1.0;
        g.set(clampBp(bowX + Math.cos(a) * r), clampBp(bowY + Math.sin(a) * r), LIGHTNING_ARROW_PAL.goldBright);
      }
    }
  } else if (frame >= 3 && frame <= 5) {
    // Frames 3..5: Bow crackles with golden lightning charge arcs + faint static aim filaments
    const chargeIntensity = frame === 3 ? 0.55 : frame === 4 ? 0.78 : 1.0;
    const arcRadius = frame === 5 ? 3.8 : 3.0;
    for (let s = 0; s < 3; s++) {
      const a0 = dirRad - 0.8 + s * 0.8 + frame * 0.25;
      const a1 = a0 + 0.65;
      drawLightningBoltTrail(
        g,
        bowX + Math.cos(a0) * 1.4,
        bowY + Math.sin(a0) * 1.4,
        bowX + Math.cos(a1) * arcRadius,
        bowY + Math.sin(a1) * arcRadius,
        frame,
        s * 1.9,
        chargeIntensity,
        false
      );
    }
    if (frame >= 4) {
      const previewReach = frame === 4 ? 15 : 26;
      for (let idx = 0; idx < offsets.length; idx++) {
        const a = dirRad + offsets[idx];
        drawLightningBoltTrail(
          g,
          bowX + Math.cos(a) * 2.2,
          bowY + Math.sin(a) * 2.2,
          bowX + Math.cos(a) * previewReach,
          bowY + Math.sin(a) * previewReach,
          frame,
          idx + 4,
          frame === 4 ? 0.25 : 0.4,
          false
        );
      }
    }
    g.ellipse(clampBp(bowX), clampBp(bowY), 1.1, 1.1, LIGHTNING_ARROW_PAL.whiteCore, true);
  } else if (frame >= 6 && frame <= 9) {
    // Frames 6..9: Golden Lightning Arrows streak across the board leaving crackling lightning trails!
    const travelDist = frame === 6 ? 14.5 : frame === 7 ? 28.0 : frame === 8 ? 41.5 : 49.5;
    const trailBackStart = frame === 6 ? 1.0 : frame === 7 ? 2.5 : frame === 8 ? 7.5 : 15.0;
    const trailIntensity = frame === 9 ? 0.82 : 1.0;
    const arrowAlpha = frame === 9 ? 0.75 : 1.0;

    // Electric spark cross at bow launch on frame 6
    if (frame === 6) {
      g.line(clampBp(bowX - px * 2.5), clampBp(bowY - py * 2.5), clampBp(bowX + px * 2.5), clampBp(bowY + py * 2.5), LIGHTNING_ARROW_PAL.goldBright);
      g.ellipse(clampBp(bowX), clampBp(bowY), 1.3, 1.3, LIGHTNING_ARROW_PAL.whiteCore, true);
    }

    for (let idx = 0; idx < offsets.length; idx++) {
      const a = dirRad + offsets[idx];
      const aux = Math.cos(a);
      const auy = Math.sin(a);
      const arrowX = bowX + aux * travelDist;
      const arrowY = bowY + auy * travelDist;
      const nockX = arrowX - aux * 3.5;
      const nockY = arrowY - auy * 3.5;
      const tailX = bowX + aux * trailBackStart;
      const tailY = bowY + auy * trailBackStart;

      // 1. Jagged golden lightning trail snapping behind each arrow
      drawLightningBoltTrail(g, tailX, tailY, nockX, nockY, frame, idx * 2.7 + 1.3, trailIntensity, true);

      // 2. Slightly bigger than normal golden lightning arrow riding the tip
      if (arrowX > 1.5 && arrowX < 62.5 && arrowY > 1.5 && arrowY < 62.5) {
        drawGoldenLightningArrow(g, arrowX, arrowY, a, 6.9, arrowAlpha);
      }

      // 3. Sharp diagonal lightning spark ticks along pierced hex zones (frames 7..8)
      if (frame === 7 || frame === 8) {
        const hitDist = frame === 7 ? 20.5 : 34.5;
        const hx = clampBp(bowX + aux * hitDist);
        const hy = clampBp(bowY + auy * hitDist);
        g.line(clampBp(hx - px * 1.8 - aux * 0.8), clampBp(hy - py * 1.8 - auy * 0.8), clampBp(hx + px * 1.8 + aux * 0.8), clampBp(hy + py * 1.8 + auy * 0.8), LIGHTNING_ARROW_PAL.goldBright);
        g.line(clampBp(hx + px * 1.6 - aux * 0.8), clampBp(hy + py * 1.6 - auy * 0.8), clampBp(hx - px * 1.6 + aux * 0.8), clampBp(hy - py * 1.6 + auy * 0.8), LIGHTNING_ARROW_PAL.whiteCore);
      }
    }
  } else {
    // Frames 10..11: Residual crackling golden lightning trails & static sparks fading out
    const fade = frame === 10 ? 0.58 : 0.28;
    const startD = frame === 10 ? 15 : 24;
    const endD = frame === 10 ? 47 : 48;
    for (let idx = 0; idx < offsets.length; idx++) {
      const a = dirRad + offsets[idx];
      const aux = Math.cos(a);
      const auy = Math.sin(a);
      drawLightningBoltTrail(
        g,
        bowX + aux * startD,
        bowY + auy * startD,
        bowX + aux * endD,
        bowY + auy * endD,
        frame,
        idx * 3.1,
        fade,
        frame === 10
      );
      if (frame === 10) {
        const sx = clampBp(bowX + aux * (24 + idx * 4));
        const sy = clampBp(bowY + auy * (24 + idx * 4));
        g.ellipse(sx, sy, 0.8, 0.8, LIGHTNING_ARROW_PAL.goldCore, true);
      }
    }
  }

  const canvas = g.toCanvas();
  lightningArrowCache.set(key, canvas);
  return canvas;
}

export function getLightningVolleyHexes(
  casterHex: HexCoord,
  dir: Direction8,
  spreadTier: 1 | 3 = 1,
  allHexes?: HexCoord[]
): HexCoord[] {
  const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
  const ptCaster = hexToPixel(casterHex, 1);
  const coneHalf = spreadTier === 3 ? 0.58 : 0.34;
  const pool =
    allHexes ??
    (() => {
      const list: HexCoord[] = [];
      for (let q = -2; q <= 2; q++) {
        for (let r = -2; r <= 2; r++) {
          if (Math.abs(q + r) <= 2) list.push({ q, r });
        }
      }
      return list;
    })();

  return pool.filter((h) => {
    if (h.q === casterHex.q && h.r === casterHex.r) return false;
    const dxH = h.q - casterHex.q;
    const dyH = h.r - casterHex.r;
    const dist = (Math.abs(dxH) + Math.abs(dxH + dyH) + Math.abs(dyH)) / 2;
    if (dist <= 1) return false;
    const ptH = hexToPixel(h, 1);
    const ang = Math.atan2(ptH.y - ptCaster.y, ptH.x - ptCaster.x);
    return Math.abs(normalizeAngleDiff(ang, dirRad)) <= coneHalf;
  });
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
    id: 'core_split_saw',
    name: 'Core Split Sawstorm',
    sourceUnitId: 'rzr',
    sourceUnitName: 'RZR',
    abilityName: 'Core Split Saw (Super)',
    trigger: '50 Mana Super Activation',
    anchorMode: 'caster',
    effectKind: 'sawstorm',
    hexCount: 6,
    hexRadiusPattern: 'Ring 1 (6 Adjacent Hexes)',
    damageText: '165 AoE Sawstorm',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Multi-blade red sawstorm cyclone radiating across all 6 adjacent hexes as RZR splits its chassis open and unleashes rapid rotating serrated saw blades.',
    designSpecs: [
      '200×200 native pixel art canvas (64×64 blueprint at 3.125× scale matching unit sprites)',
      '12-frame sequence synced 1:1 with RZR Core Split Saw super frames',
      '4 outer Ring-1 serrated red saw-blade arcs + 3 counter-spinning inner saw blades',
      'White-hot steel sawtooth crests with crimson motion trails and hex-center spark bursts',
    ],
    frameLabels: [
      'Core Charge',
      'Blades Ignite',
      'Sawstorm 1',
      'Sawstorm 2',
      'Sawstorm 3',
      'Sawstorm 4',
      'Sawstorm 5',
      'Sawstorm 6',
      'Sawstorm 7',
      'Decelerate',
      'Sparks',
      'Embers',
    ],
    getAffectedHexes: () => HEX_DIRECTIONS.map((d) => ({ q: d.q, r: d.r })),
    drawFn: (frame, dir = 'SE') => drawRzrSawstormBoardEffect(frame, dir),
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
      'Huge single-target sweeping purple X-slash centered on the target hex in the same swept blade style as Barbarian and RZR: two intersecting curved purple waves with blazing white/lavender leading edges, crisp speed streaks, center impact burst, and purple spark dissipation.',
    designSpecs: [
      '200×200 native pixel art centered on the single target hex in crisp purple swept-wave style',
      'Matching Barbarian & RZR wave gradients: violet wake -> bright purple body -> lavender/white leading rim',
      'Sharp purple & white speed streaks shooting off the leading X-slash tips with center flash rings',
      'Clean blade taper and dispersing purple spark motes across frames 9–11',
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
  {
    id: 'archer_lightning_volley',
    name: 'Lightning Arrow Volley (Super)',
    sourceUnitId: 'archer',
    sourceUnitName: 'Elven Archer',
    abilityName: 'Golden Lightning Volley (Super)',
    trigger: '55 Mana Super Activation',
    anchorMode: 'target',
    effectKind: 'lightning_arrows',
    spreadTier: 1,
    hexCount: 3,
    hexRadiusPattern: '3-Hex Forward Piercing Line',
    damageText: '105×3 Lightning Pierce',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Elven Archer charges her bow with crackling electricity and unleashes three slightly-oversized golden lightning arrows across the target corridor, carving jagged golden-white lightning trails and piercing every enemy in their path.',
    designSpecs: [
      '200×200 native pixel art board effect anchored along the Archer firing corridor',
      'Slightly larger pixel-art golden arrows with blazing white-gold broadheads and luminous fletching',
      'Dynamic jagged golden-white lightning trails with forking side arcs crackling behind every arrow',
      'Electric impact star-bursts trigger across pierced hexes before trails crackle and fade (frames 10–11)',
    ],
    frameLabels: [
      'Reach Quiver',
      'Spark Nock',
      'Static Draw',
      'Charge Bow',
      'Arc Aim',
      'Lock Lanes',
      'Lightning Volley!',
      'Trail Surge',
      'Deep Pierce',
      'Trail Peak',
      'Static Crackle',
      'Fade Sparks',
    ],
    getAffectedHexes: (dir) => {
      const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
      let caster = { q: -2, r: 0 };
      let bestDiff = Infinity;
      for (let q = -2; q <= 2; q++) {
        for (let r = -2; r <= 2; r++) {
          const dist = (Math.abs(q) + Math.abs(q + r) + Math.abs(r)) / 2;
          if (dist !== 2) continue;
          const pt = hexToPixel({ q, r }, 1);
          const diff = Math.abs(normalizeAngleDiff(Math.atan2(-pt.y, -pt.x), dirRad));
          if (diff < bestDiff) {
            bestDiff = diff;
            caster = { q, r };
          }
        }
      }
      return getLightningVolleyHexes(caster, dir, 1);
    },
    drawFn: (frame, dir = 'SE') => drawArcherLightningArrowsBoardEffect(frame, dir, 1),
  },
  {
    id: 'archer_lightning_volley_t3',
    name: 'Lightning Arrow Storm (Tier 3)',
    sourceUnitId: 'archer',
    sourceUnitName: 'Elven Archer',
    abilityName: 'Golden Lightning Volley (Tier 3)',
    trigger: '55 Mana Super (Tier 3)',
    anchorMode: 'target',
    effectKind: 'lightning_arrows',
    spreadTier: 3,
    hexCount: 5,
    hexRadiusPattern: '5-Arrow Wide Lightning Cone',
    damageText: '145×5 Lightning Storm',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Tier 3 Golden Lightning Volley expands the board effect to five blazing golden lightning arrows sweeping across a wider forward cone with heavy branching lightning trails.',
    designSpecs: [
      'Expands from 3 to 5 slightly-oversized golden lightning arrows across a wider piercing cone',
      'Layered jagged golden-white lightning bolts and branching static arcs trail every arrow',
      'Electric impact bursts light up all hit target hexes simultaneously across frames 7–8',
    ],
    frameLabels: [
      'Reach Quiver',
      'Spark Nock',
      'Static Draw',
      'Charge Bow',
      '5-Arc Aim',
      'Lock Cone',
      'Storm Volley!',
      'Wide Surge',
      'Storm Pierce',
      'Trail Peak',
      'Static Crackle',
      'Fade Sparks',
    ],
    getAffectedHexes: (dir) => {
      const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
      let caster = { q: -2, r: 0 };
      let bestDiff = Infinity;
      for (let q = -2; q <= 2; q++) {
        for (let r = -2; r <= 2; r++) {
          const dist = (Math.abs(q) + Math.abs(q + r) + Math.abs(r)) / 2;
          if (dist !== 2) continue;
          const pt = hexToPixel({ q, r }, 1);
          const diff = Math.abs(normalizeAngleDiff(Math.atan2(-pt.y, -pt.x), dirRad));
          if (diff < bestDiff) {
            bestDiff = diff;
            caster = { q, r };
          }
        }
      }
      return getLightningVolleyHexes(caster, dir, 3);
    },
    drawFn: (frame, dir = 'SE') => drawArcherLightningArrowsBoardEffect(frame, dir, 3),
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
