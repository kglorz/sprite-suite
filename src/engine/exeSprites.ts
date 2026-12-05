/**
 * Procedural 8-Directional .exe Pixel Art Sprite Engine (Machines Faction · Glitch Phantom Assassin)
 * 100×100 Native Sprite + 8-Frame System (including 8-frame Portal Ambush Super).
 *
 * Character Design Spec:
 * - Small angular masked head (smooth gunmetal faceless plate with ONE glowing teal slit eye + etched '.EXE' code name)
 * - Thin dark cybernetic body hovering above ground shadow (no legs)
 * - Long flowing gunmetal techno cloak that drifts and ripples like smoke, split into angular cybernetic tiles
 *   with faint teal circuit lines that flicker on/off, missing/half-drawn tiles, ragged glitchy edges & loose pixel fragments
 * - The cloak IS its weapon: hem & long trailing tips are sharpened into dagger-shaped points with bright
 *   glowing teal cutting edges (skirt of floating daggers — zero separate held blades)
 * - Strictly OPAQUE pixel art with checkerboard dithering & horizontal scanline gaps for ghostly/vanish feel
 *   (no real alpha transparency on the body/cloak pixels)
 */

import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid, drawEtchedCodeName, hex } from './pixel';
import { mirrorCanvasX } from './spriteVfx';

const EXE_PAL = {
  outline: hex('#0b0f16'),
  // Dark gunmetal cloth-like cloak plating (100% opaque ramp)
  gunAbyss: hex('#111620'),
  gunDeep: hex('#192130'),
  gunDark: hex('#232e42'),
  gunMid: hex('#324059'),
  gunLit: hex('#485b7d'),
  gunHi: hex('#647ca6'),
  // Smooth masked head & thin cybernetic torso
  headDeep: hex('#171e2b'),
  headDark: hex('#242f42'),
  headMid: hex('#36455e'),
  headLit: hex('#516687'),
  headHi: hex('#738cb3'),
  crackDark: hex('#070a0f'),
  // Circuit lines & glowing teal cutting edges / slit eye (100% opaque)
  circuitDim: hex('#0d4a46'),
  circuitMid: hex('#0f766e'),
  circuitLit: hex('#14b8a6'),
  tealDeep: hex('#0f766e'),
  tealMid: hex('#14b8a6'),
  tealBright: hex('#2dd4bf'),
  tealEdge: hex('#5eead4'),
  tealWhite: hex('#e0fffe'),
  // Portal floor hole & rim (opaque)
  portalVoid: hex('#050a10'),
  portalVoidInner: hex('#0a1924'),
  portalRimDark: hex('#0f766e'),
  portalRimBright: hex('#2dd4bf'),
  portalRimCore: hex('#ccfbf1'),
  // Ghost dither colors (opaque)
  ghostOutline: hex('#29384f'),
  ghostTeal: hex('#14b8a6'),
  ghostScan: hex('#5eead4'),
  // Flash & debris
  whiteFlash: hex('#f0fdfa'),
  cyanFlash: hex('#99f6e4'),
  surpriseGold: hex('#facc15'),
  etchBright: [186, 246, 240, 255] as ColorRGBA,
  etchShadow: [8, 14, 22, 255] as ColorRGBA,
};

interface ExePose {
  offX?: number;
  offY?: number;
  leanX?: number;
  /** Pendulum cloak swing (-1.3 drawn back .. +1.5 whipped forward) */
  cloakSwing?: number;
  /** Cloak wrap tightness (0 = normal flowy skirt, 1 = tightly wrapped tube) */
  cloakWrap?: number;
  /** Cloak radial spread multiplier (1 = normal, 1.45 = bursting open) */
  cloakBurst?: number;
  /** Horizontal stream factor when blinking/gliding */
  cloakStream?: number;
  /** 0..1 intensity of dagger-tip cutting edge flash */
  bladeFlash?: number;
  /** Which blade arc is flashing: 'front' | 'back' | 'all' | 'edge_glint' */
  bladeFlashSide?: 'front' | 'back' | 'all' | 'edge_glint';
  /** 0..1 probability/visibility of panels remaining ON */
  panelPresence?: number;
  /** Deterministic pattern index for per-frame panel flicker */
  flickerSeed?: number;
  /** Horizontal glitch tear strength (bp) */
  glitchTear?: number;
  /** Number of loose floating pixel fragments around cloak */
  fragmentBurst?: number;
  /** Single slit eye state */
  eyeState?: 'normal' | 'blink' | 'flare' | 'dim' | 'off';
  /** Angular head crack (death) */
  headCrack?: number;
  /** Look up (!) during lift */
  lookUp?: boolean;
  oneHandGrab?: boolean;
  dangling?: boolean;
  dangleSway?: number;
  /** Portal state on floor */
  portalRx?: number;
  portalRy?: number;
  portalRimGlow?: number;
  /** Vertical sink offset into portal + floor clip line (bp) */
  sinkY?: number;
  clipBelowY?: number;
  /** Hide whole body/cloak (e.g. Super frame 4 empty destination portal) */
  absentBody?: boolean;
  /** Ghost dither / scanline vanish pass (opaque only!) */
  vanishStage?: 0 | 1 | 2 | 3; // 0=none, 1=heavy dropout, 2=almost invisible scanline ghost, 3=re-materializing
  /** Horizontal glitch smear trail pixels behind body (move) */
  glideSmear?: number;
  /** Death shred factor 0..1 */
  shredFactor?: number;
  /** Body flicker dropout (hit frames) */
  bodyScanSkip?: number;
  whiteFlash?: boolean;
  shadowRx?: number;
  shadowAlpha?: number;
}

interface CloakPanelDef {
  id: number;
  baseX: number;
  spreadX: number;
  depthZ: number;
  len: number;
  baseW: number;
  swingScale: number;
  isFront: boolean;
}

function hash01(a: number, b: number, c: number): number {
  let n = Math.imul(a + 37, 73856093) ^ Math.imul(b + 19, 19349663) ^ Math.imul(c + 7, 83492791);
  n = (n ^ (n >>> 13)) >>> 0;
  return (n % 1000) / 1000;
}

/**
 * Draws a single cybernetic cloak panel as a smoke-rippling strip of angular gunmetal tiles
 * ending in a sharp dagger-shaped point with bright glowing teal cutting edges.
 * Every pixel drawn is 100% opaque; panel flickering & ragged edges create the cybernetic glitch look.
 */
function drawCyberCloakPanel(
  fg: ScaledPixelGrid,
  originX: number,
  originY: number,
  panel: CloakPanelDef,
  facingRad: number,
  pose: ExePose,
  frame: number
): void {
  const p = EXE_PAL;
  const wrap = pose.cloakWrap ?? 0;
  const burst = pose.cloakBurst ?? 1;
  const swing = pose.cloakSwing ?? 0;
  const stream = pose.cloakStream ?? 0;
  const presence = pose.panelPresence ?? 1;
  const seed = pose.flickerSeed ?? frame;
  const tear = pose.glitchTear ?? 0;

  const fwdX = Math.sin(facingRad);
  const absFwdX = Math.abs(fwdX);
  const fSign = fwdX >= 0 ? 1 : -1;

  // Shoulder anchor & tip offset driven by wrap, burst, pendulum swing, and horizontal glide stream
  const startX = originX + panel.baseX * (1 - wrap * 0.68);
  const startY = originY;

  const restSpread = panel.spreadX * (1 - wrap * 0.78) * burst;
  const wavePhase = frame * 0.78 + panel.id * 1.15;
  const smokeRipple = Math.sin(wavePhase) * (wrap > 0.6 ? 0.25 : 0.72);

  // Swing sweeps forward/backward primarily along the character's forward facing axis (or across body in front view)
  const swingHorizDir = absFwdX > 0.35 ? fSign : panel.id % 2 === 0 ? 1 : -1;
  const swingX = swing * panel.swingScale * swingHorizDir * (panel.isFront ? 4.4 : 2.9);
  const swingLiftY = -Math.abs(swing) * (panel.isFront ? 1.85 : 0.95);
  const burstOutX = Math.sign(panel.spreadX || 1) * (burst - 1) * 4.5;
  const streamBackX = -fSign * stream * (3.2 + (panel.id % 3) * 0.8);
  const streamLiftY = -stream * 1.2;

  const tipX = startX + restSpread + smokeRipple + swingX + burstOutX + streamBackX;
  const tipY =
    startY +
    panel.len * (1 - wrap * 0.04) +
    swingLiftY +
    streamLiftY -
    (burst - 1) * 1.6 +
    panel.depthZ * 0.6;

  // Midpoint bezier bend creates cloth-like smoke drift
  const midX =
    (startX + tipX) * 0.5 +
    Math.cos(wavePhase * 1.3) * (0.65 * (1 - wrap * 0.7)) +
    swingX * 0.28 +
    streamBackX * 0.45;
  const midY = (startY + tipY) * 0.5 + (panel.isFront ? 0.35 : -0.2);

  const flashMode = pose.bladeFlashSide ?? 'front';
  const isFlashing =
    (pose.bladeFlash ?? 0) > 0.1 &&
    (flashMode === 'all' ||
      (flashMode === 'front' && panel.isFront) ||
      (flashMode === 'back' && !panel.isFront) ||
      (flashMode === 'edge_glint' && (panel.id === 1 || panel.id === 4)));
  const flashAmt = isFlashing ? pose.bladeFlash ?? 0 : 0;

  // 4 upper cybernetic cloth tiles (t = 0 .. 0.72) + sharpened dagger tip (t = 0.72 .. 1.0)
  const tileCount = 4;
  const steps = 34;

  // Compute tile status (0=missing, 1=half-drawn scanline, 2=full tile)
  const tileStates: number[] = [];
  const tileTearShifts: number[] = [];
  for (let tl = 0; tl < tileCount; tl++) {
    const r = hash01(panel.id, tl, seed);
    if (r > presence) {
      tileStates.push(0); // Flickered OFF (missing cybernetic tile gap)
    } else if (r > presence - 0.16 && presence < 0.99) {
      tileStates.push(1); // Half-drawn / scanline-torn tile
    } else if ((panel.id + tl + seed) % 7 === 0 && tl >= 1) {
      tileStates.push(1); // Ragged half-drawn glitch edge even in idle
    } else {
      tileStates.push(2);
    }
    const tr = hash01(panel.id + 5, tl, seed * 3);
    tileTearShifts.push(tear > 0.05 ? (tr - 0.5) * tear * 2.4 : (tr > 0.8 ? (tr - 0.85) * 2.2 : 0));
  }

  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const omt = 1 - t;
    const bx = omt * omt * startX + 2 * omt * t * midX + t * t * tipX;
    const by = omt * omt * startY + 2 * omt * t * midY + t * t * tipY;

    if (pose.clipBelowY !== undefined && by > pose.clipBelowY) continue;

    if (t < 0.72) {
      const tlIdx = Math.min(tileCount - 1, Math.floor((t / 0.72) * tileCount));
      const tState = tileStates[tlIdx];
      if (tState === 0) continue; // Panel flickered out cleanly

      // Half-drawn glitch scanlines omit alternating scanline slices
      if (tState === 1 && (s + seed) % 2 === 1) continue;

      const xShift = tileTearShifts[tlIdx];
      const cx = bx + xShift;
      // Ragged angular stepped width across each tile
      const tileLocal = ((t / 0.72) * tileCount) % 1;
      const notch = tileLocal < 0.15 ? -0.18 : tileLocal > 0.86 ? -0.14 : 0;
      const hw = Math.max(0.55, (panel.baseW * (0.9 + t * 0.25) + notch) * (tState === 1 ? 0.76 : 1));

      const leftX = cx - hw;
      const rightX = cx + hw;

      // Crisp opaque gunmetal plate body + dark outline edges
      const bodyCol =
        pose.whiteFlash
          ? p.whiteFlash
          : panel.isFront
          ? tlIdx % 2 === 0
            ? p.gunMid
            : p.gunDark
          : p.gunDeep;
      const litCol = pose.whiteFlash ? p.whiteFlash : panel.isFront ? p.gunLit : p.gunMid;

      fg.line(leftX, by, rightX, by, bodyCol);
      fg.set(leftX, by, p.outline);
      fg.set(rightX, by, p.outline);

      // Asymmetric directional bevel sheen
      if (hw > 0.9 && !pose.whiteFlash) {
        fg.set(cx - hw * 0.35, by, litCol);
      }

      // Dark cybernetic tile divider seam between angular panels
      if (tileLocal < 0.14 && s > 1) {
        fg.line(leftX + 0.2, by, rightX - 0.2, by, p.gunAbyss);
      }

      // Faint glowing teal circuit traces etched onto cybernetic panel tiles
      if (!pose.whiteFlash && tState === 2) {
        const hasCircuit = (panel.id + tlIdx) % 2 === 0 || tlIdx === 1;
        if (hasCircuit && Math.abs(tileLocal - 0.5) < 0.14) {
          const cCol = (panel.id + tlIdx + seed) % 5 === 0 ? p.circuitLit : p.circuitMid;
          fg.set(cx, by, cCol);
          if (hw > 1.1) {
            fg.set(cx + (panel.id % 2 === 0 ? 0.45 : -0.45), by, p.circuitDim);
          }
        } else if (hasCircuit && tileLocal > 0.32 && tileLocal < 0.72) {
          fg.set(cx + (panel.id % 2 === 0 ? 0.35 : -0.35), by, p.circuitDim);
        }
      }
    } else {
      // Lower 28% of cloak strip: SHARPENED DAGGER-SHAPED BLADE TIP WITH GLOWING TEAL CUTTING EDGES!
      const bladeT = (t - 0.72) / 0.28; // 0 at shoulder of dagger tip .. 1 at needle point
      const baseBladeW = panel.baseW * 1.12;
      // Slight flared guard shoulder at bladeT = 0.08, then razor taper to sharp dagger tip
      const taper = bladeT < 0.12 ? 1.0 + bladeT * 1.1 : Math.max(0.18, (1 - bladeT) * 1.24);
      const hw = baseBladeW * taper * (1 + flashAmt * 0.22);
      const cx = bx + (tileTearShifts[3] ?? 0) * (1 - bladeT * 0.5);

      if (pose.clipBelowY !== undefined && by > pose.clipBelowY) continue;

      const coreCol = pose.whiteFlash
        ? p.whiteFlash
        : flashAmt > 0.55
        ? p.tealWhite
        : panel.isFront
        ? p.gunLit
        : p.gunMid;
      const edgeCol = pose.whiteFlash
        ? p.whiteFlash
        : flashAmt > 0.45
        ? p.tealWhite
        : flashAmt > 0.1
        ? p.tealEdge
        : panel.isFront
        ? p.tealBright
        : p.tealMid;

      fg.line(cx - hw, by, cx + hw, by, coreCol);
      // Razor glowing teal cutting edges along BOTH beveled sides down to tip
      fg.set(cx - hw, by, edgeCol);
      fg.set(cx + hw, by, edgeCol);
      if (bladeT > 0.58) {
        fg.set(cx, by, flashAmt > 0.2 ? p.tealWhite : p.tealEdge);
      }
      // Subtle center fuller spine line on wider part of dagger blade
      if (bladeT < 0.5 && !pose.whiteFlash && flashAmt < 0.4) {
        fg.set(cx, by, p.gunDeep);
      }
    }
  }

  // Flashing dagger-tip streak spark along the tip during attack swings / edge glint / super burst
  if (flashAmt > 0.35 && (pose.clipBelowY === undefined || tipY <= pose.clipBelowY)) {
    const ext = 1.6 + flashAmt * 2.1;
    const dxTip = tipX - midX;
    const dyTip = tipY - midY;
    const mag = Math.hypot(dxTip, dyTip) || 1;
    const ux = dxTip / mag;
    const uy = dyTip / mag;
    fg.line(tipX, tipY, tipX + ux * ext, tipY + uy * ext, p.tealWhite);
    fg.set(tipX + ux * (ext + 0.4), tipY + uy * (ext + 0.4), p.tealEdge);
    if (flashAmt > 0.65) {
      fg.set(tipX - uy * 0.9, tipY + ux * 0.9, p.tealBright);
      fg.set(tipX + uy * 0.9, tipY - ux * 0.9, p.tealBright);
    }
  }
}

/**
 * Draws the sleek angular faceless masked head with ONE glowing teal slit eye and optional death crack.
 */
function drawExeMaskedHead(
  fg: ScaledPixelGrid,
  hx: number,
  hy: number,
  base: Direction8,
  pose: ExePose
): void {
  const p = EXE_PAL;
  const eyeState = pose.eyeState ?? 'normal';
  const crack = pose.headCrack ?? 0;
  const ryMax = 2.95;

  // Angular diamond-hexagonal hood mask silhouette built row by row for sharp geometric planes
  for (let row = -3.0; row <= 3.0; row += 0.25) {
    const worldY = hy + row;
    if (pose.clipBelowY !== undefined && worldY > pose.clipBelowY) continue;
    const norm = row / ryMax;
    // Narrow pointed crown, broad cheek bevel at norm = -0.1, tapered pointed chin at norm = +1
    let halfW: number;
    if (norm < -0.15) {
      halfW = 3.25 * Math.max(0.22, 1 - Math.pow((-0.15 - norm) / 0.88, 1.35));
    } else {
      halfW = 3.25 * Math.max(0.28, 1 - Math.pow((norm + 0.15) / 1.22, 1.15));
    }
    if (base === 'E' || base === 'W') {
      halfW *= 0.86;
    }

    const bodyCol = pose.whiteFlash
      ? p.whiteFlash
      : row < -1.1
      ? p.headLit
      : row < 0.7
      ? p.headMid
      : p.headDark;

    fg.line(hx - halfW, worldY, hx + halfW, worldY, bodyCol);
    fg.set(hx - halfW, worldY, p.outline);
    fg.set(hx + halfW, worldY, p.outline);

    // Top crown outline pixels
    if (row <= -2.7) {
      fg.line(hx - halfW, worldY, hx + halfW, worldY, p.outline);
    }
    // Bottom chin tip outline
    if (row >= 2.75) {
      fg.line(hx - halfW, worldY, hx + halfW, worldY, p.outline);
    }
  }

  // Faceted angular metallic brow highlight on upper mask plate
  if (!pose.whiteFlash && (pose.clipBelowY === undefined || hy - 1.5 <= pose.clipBelowY)) {
    fg.line(hx - 1.5, hy - 1.85, hx + 1.5, hy - 1.85, p.headHi);
    fg.line(hx - 2.0, hy - 1.35, hx + 2.0, hy - 1.35, p.headLit);
  }

  // Etched '.EXE' robot code name cleanly visible across forehead/crown crest (front/side angles)
  if (
    base !== 'N' &&
    base !== 'NE' &&
    !pose.whiteFlash &&
    (pose.clipBelowY === undefined || hy - 2.1 <= pose.clipBelowY)
  ) {
    const nOff = base === 'S' ? 0 : base === 'SE' ? 0.35 : 0.45;
    drawEtchedCodeName(
      fg,
      fg.sx(hx + nOff),
      fg.sy(hy - 2.2),
      '.EXE',
      p.etchBright,
      p.etchShadow,
      0
    );
  }

  // Side visor recess dark bevel on smooth faceless plate + ONE glowing teal horizontal slit eye
  const eyeY = hy + (pose.lookUp ? -0.55 : 0.08);
  if (base !== 'N' && (pose.clipBelowY === undefined || eyeY + 0.5 <= pose.clipBelowY)) {
    const eyeCx =
      base === 'S'
        ? hx
        : base === 'SE'
        ? hx + 1.05
        : base === 'E'
        ? hx + 1.55
        : hx + 1.85; // NE edge peek
    const eyeHalfW =
      base === 'S'
        ? 1.85
        : base === 'SE'
        ? 1.55
        : base === 'E'
        ? 1.15
        : 0.55;

    // Subtle dark visor channel framing the single eye slit
    fg.line(eyeCx - eyeHalfW - 0.35, eyeY, eyeCx + eyeHalfW + 0.35, eyeY, p.outline);
    fg.line(eyeCx - eyeHalfW, eyeY - 0.3, eyeCx + eyeHalfW, eyeY - 0.3, p.headDeep);

    if (eyeState === 'off') {
      fg.line(eyeCx - eyeHalfW, eyeY, eyeCx + eyeHalfW, eyeY, p.crackDark);
    } else if (eyeState === 'blink') {
      // Blinking closed: thin horizontal dark slit line with 1 faint teal pixel spark
      fg.line(eyeCx - eyeHalfW * 0.85, eyeY, eyeCx + eyeHalfW * 0.85, eyeY, p.outline);
      fg.set(eyeCx, eyeY, p.circuitDim);
    } else if (eyeState === 'dim') {
      fg.line(eyeCx - eyeHalfW * 0.8, eyeY, eyeCx + eyeHalfW * 0.8, eyeY, p.tealDeep);
      fg.set(eyeCx, eyeY, p.tealMid);
    } else if (eyeState === 'flare') {
      // Bright combat slit flare
      fg.line(eyeCx - eyeHalfW - 0.3, eyeY, eyeCx + eyeHalfW + 0.3, eyeY, p.tealBright);
      fg.line(eyeCx - eyeHalfW, eyeY - 0.25, eyeCx + eyeHalfW, eyeY - 0.25, p.tealEdge);
      fg.line(eyeCx - eyeHalfW * 0.72, eyeY, eyeCx + eyeHalfW * 0.72, eyeY, p.tealWhite);
    } else {
      // Crisp glowing single teal slit eye
      fg.line(eyeCx - eyeHalfW, eyeY, eyeCx + eyeHalfW, eyeY, p.tealBright);
      fg.line(eyeCx - eyeHalfW * 0.58, eyeY, eyeCx + eyeHalfW * 0.58, eyeY, p.tealWhite);
    }
  } else if (base === 'N' && !pose.whiteFlash && (pose.clipBelowY === undefined || hy <= pose.clipBelowY)) {
    // Rear head plate: crisp dark cybernetic port & faint teal indicator dot
    fg.line(hx - 1.2, hy + 0.2, hx + 1.2, hy + 0.2, p.outline);
    fg.set(hx, hy + 0.2, eyeState === 'off' ? p.crackDark : p.tealMid);
  }

  // Head plate fracture crack during Death
  if (crack > 0.1) {
    fg.line(hx - 0.9, hy - 2.4, hx + 0.2, hy - 0.4, p.crackDark);
    fg.line(hx + 0.2, hy - 0.4, hx - 0.4, hy + 1.1, p.crackDark);
    if (crack > 0.55) {
      fg.line(hx - 0.4, hy + 1.1, hx + 0.7, hy + 2.5, p.crackDark);
      fg.line(hx + 0.2, hy - 0.4, hx + 1.4, hy + 0.1, p.crackDark);
    }
  }
}

/**
 * Draws a small flat glowing teal oval floor portal (~1 hex wide) on the ground.
 * Strictly opaque colors with crisp inner abyss hole and pixel sparkles.
 */
function drawFloorPortal(
  grid: ScaledPixelGrid,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  glow: number,
  frame: number
): void {
  const p = EXE_PAL;
  if (rx <= 0.4 || ry <= 0.2) return;

  // Inner dark portal void hole
  grid.ellipse(cx, cy, rx, ry, p.portalVoid);
  grid.ellipse(cx, cy, rx * 0.65, ry * 0.65, p.portalVoidInner);

  // Flat glowing teal oval ring border
  grid.ring(cx, cy, rx, ry, 0.78, p.portalRimDark, false);
  grid.ring(cx, cy, rx * 0.92, ry * 0.92, 0.55, glow > 0.55 ? p.portalRimBright : p.tealMid, false);
  if (glow > 0.35) {
    grid.ring(cx, cy, rx * 0.86, ry * 0.86, 0.26, p.portalRimCore, false);
  }

  // Crisp opaque digital tick sparks rotating gently around the rim
  const tickCount = glow > 0.5 ? 5 : 3;
  for (let i = 0; i < tickCount; i++) {
    const a = (i / tickCount) * Math.PI * 2 + frame * 0.55;
    const px = cx + Math.cos(a) * rx * 0.94;
    const py = cy + Math.sin(a) * ry * 0.94;
    grid.set(px, py, i % 2 === 0 ? p.tealWhite : p.tealEdge);
  }
}

/**
 * Applies opaque-only dither / scanline ghostly silhouette filtering onto a drawn sprite grid
 * for Vanish frames 4..6 (and entry/exit transitions), preserving bright teal eye slit & dagger glints
 * with zero alpha translucency.
 */
function applyOpaqueGhostDither(
  grid: ScaledPixelGrid,
  stage: 1 | 2 | 3,
  frame: number,
  daggerEdgeGlint: boolean
): void {
  const p = EXE_PAL;
  const w = grid.w;
  const h = grid.h;
  const d = grid.data;

  // Snapshot original pixels so outline detection works cleanly
  const orig = new Uint8ClampedArray(d);
  const idxAt = (x: number, y: number) => (y * w + x) * 4;
  const isOpaqueOrig = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return orig[idxAt(x, y) + 3] > 128;
  };
  const isEdgeOrig = (x: number, y: number) => {
    if (!isOpaqueOrig(x, y)) return false;
    return (
      !isOpaqueOrig(x - 1, y) ||
      !isOpaqueOrig(x + 1, y) ||
      !isOpaqueOrig(x, y - 1) ||
      !isOpaqueOrig(x, y + 1)
    );
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = idxAt(x, y);
      if (orig[i + 3] <= 128) continue;

      const r = orig[i];
      const g = orig[i + 1];
      const b = orig[i + 2];

      // Always keep the glowing teal eye slit & bright teal-white dagger glints razor visible & opaque!
      const isBrightTealCore = g >= 210 && b >= 200 && r >= 180;
      const isVibrantTeal = g >= 175 && b >= 165 && r <= 120;
      if (isBrightTealCore || (daggerEdgeGlint && isVibrantTeal)) {
        continue;
      }

      if (stage === 2) {
        // Frames 4..6 (almost invisible):
        // ONLY faint dithered ghost outline + a few crisp opaque scanline slivers!
        const scanBand =
          (y === 34 + ((frame * 3) % 4) ||
            y === 52 + ((frame * 5) % 4) ||
            y === 68 + ((frame * 7) % 3)) &&
          ((x + frame) % 2 === 0);
        const onEdge = isEdgeOrig(x, y);
        const ditherCheck = ((x + y + frame) % 3 === 0) && ((x * 3 + y) % 2 === 0);

        if (onEdge && ditherCheck) {
          const col = (x + y + frame) % 4 === 0 ? p.ghostTeal : p.ghostOutline;
          d[i] = col[0];
          d[i + 1] = col[1];
          d[i + 2] = col[2];
          d[i + 3] = 255;
        } else if (scanBand) {
          const col = x % 4 === 0 ? p.ghostScan : p.ghostOutline;
          d[i] = col[0];
          d[i + 1] = col[1];
          d[i + 2] = col[2];
          d[i + 3] = 255;
        } else {
          d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0;
        }
      } else {
        // Stages 1 & 3 (flickering transition frames): horizontal scanline gaps + checkerboard dither holes
        const dropScan = (y + frame * 2) % (stage === 1 ? 3 : 4) === 0;
        const dropDither = (x + y + frame) % 4 === 0;
        if (dropScan || dropDither) {
          d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0;
        }
      }
    }
  }
}

/**
 * Applies crisp opaque horizontal glitch-tearing & scanline flicker dropout for Hit frames.
 */
function applyGlitchTearPass(grid: ScaledPixelGrid, tearStrength: number, scanSkip: number, frame: number): void {
  const w = grid.w;
  const h = grid.h;
  const d = grid.data;
  const orig = new Uint8ClampedArray(d);

  for (let y = 0; y < h; y++) {
    const band = Math.floor(y / 5);
    const bandHash = hash01(band, frame, 91);
    const rowShift =
      tearStrength > 0.1 && bandHash > 0.45
        ? Math.round((bandHash - 0.72) * tearStrength * 14)
        : 0;
    const skipRow = scanSkip > 0 && (y + frame * 3) % Math.max(2, Math.round(6 - scanSkip * 3)) === 0;

    for (let x = 0; x < w; x++) {
      const di = (y * w + x) * 4;
      if (skipRow) {
        d[di] = d[di + 1] = d[di + 2] = d[di + 3] = 0;
        continue;
      }
      const sx = x - rowShift;
      if (sx < 0 || sx >= w) {
        d[di] = d[di + 1] = d[di + 2] = d[di + 3] = 0;
        continue;
      }
      const si = (y * w + sx) * 4;
      d[di] = orig[si];
      d[di + 1] = orig[si + 1];
      d[di + 2] = orig[si + 2];
      d[di + 3] = orig[si + 3];
    }
  }
}

/**
 * Public utility for HexAutobattler: produces an opaque dithered ghost version of any .exe frame
 * when Vanish stealth stays active after the passive animation completes.
 */
const exeStealthCache = new Map<string, HTMLCanvasElement>();
export function getExeVanishGhostSprite(
  sourceCanvas: HTMLCanvasElement,
  cacheKey: string,
  animTick: number
): HTMLCanvasElement {
  const key = `exe_vanish_${cacheKey}_${animTick % 8}`;
  const cached = exeStealthCache.get(key);
  if (cached) return cached;

  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  const sCtx = sourceCanvas.getContext('2d');
  if (!ctx || !sCtx) return sourceCanvas;

  const img = sCtx.getImageData(0, 0, w, h);
  const grid = new ScaledPixelGrid(w, h);
  grid.data.set(img.data);
  applyOpaqueGhostDither(grid, 2, animTick % 8, animTick % 4 === 1);
  ctx.putImageData(new ImageData(grid.data, w, h), 0, 0);

  exeStealthCache.set(key, out);
  return out;
}

const spriteCache = new Map<string, HTMLCanvasElement>();

export function drawExeDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number
): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const key = `exe_v1_${dir}_${state}_${frame}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;

  if (info.mirrorFrom) {
    const baseCanvas = drawExeDirectional(info.mirrorFrom, state, frame);
    const mirrored = mirrorCanvasX(baseCanvas);
    spriteCache.set(key, mirrored);
    return mirrored;
  }

  const p = EXE_PAL;
  const W = SPRITE_SIZE;
  const H = SPRITE_SIZE;
  const shadowGrid = new ScaledPixelGrid(W, H);
  const fg = new ScaledPixelGrid(W, H);

  const CX = 16;
  const BASE_CY = 15.8;
  const GROUND_Y = 27.2;

  const pose: ExePose = {
    offX: 0,
    offY: 0,
    leanX: 0,
    cloakSwing: 0,
    cloakWrap: 0,
    cloakBurst: 1,
    cloakStream: 0,
    bladeFlash: 0,
    bladeFlashSide: 'front',
    panelPresence: 0.92,
    flickerSeed: frame,
    glitchTear: 0,
    fragmentBurst: 3,
    eyeState: 'normal',
    headCrack: 0,
    shadowRx: 5.8,
    shadowAlpha: 72,
  };

  if (state === 'idle') {
    // Slow floating bob, bladed cloak tips swaying gently, flickering panels per frame, eye slit blinking
    const bob = [0, -0.35, -0.65, -0.45, 0.1, 0.45, 0.25, 0];
    const sway = [0, 0.16, 0.28, 0.14, -0.08, -0.26, -0.18, -0.04];
    pose.offY = bob[frame];
    pose.cloakSwing = sway[frame];
    pose.panelPresence = 0.86;
    pose.fragmentBurst = 3;
    pose.eyeState = frame === 4 ? 'blink' : frame === 3 ? 'dim' : 'normal';
    pose.shadowRx = 5.6 - Math.abs(bob[frame]) * 0.4;
  } else if (state === 'attack') {
    // Cloak sways back like a drawn pendulum -> whips forward wide dagger-tip arc -> quick reverse slash -> settle
    if (frame === 0) {
      pose.offX = -0.8;
      pose.offY = 0.1;
      pose.leanX = -0.7;
      pose.cloakSwing = -0.78;
      pose.bladeFlash = 0.25;
      pose.bladeFlashSide = 'front';
    } else if (frame === 1) {
      pose.offX = -1.4;
      pose.offY = 0.25;
      pose.leanX = -1.1;
      pose.cloakSwing = -1.25;
      pose.bladeFlash = 0.45;
      pose.bladeFlashSide = 'front';
    } else if (frame === 2) {
      pose.offX = 1.6;
      pose.offY = -0.35;
      pose.leanX = 1.1;
      pose.cloakSwing = 1.38;
      pose.cloakBurst = 1.18;
      pose.bladeFlash = 1.0;
      pose.bladeFlashSide = 'front';
      pose.eyeState = 'flare';
    } else if (frame === 3) {
      pose.offX = 2.6;
      pose.offY = -0.15;
      pose.leanX = 1.35;
      pose.cloakSwing = 1.52;
      pose.cloakBurst = 1.24;
      pose.bladeFlash = 0.95;
      pose.bladeFlashSide = 'front';
      pose.eyeState = 'flare';
      pose.fragmentBurst = 6;
    } else if (frame === 4) {
      // Sways back the other way for the second quick reverse slash!
      pose.offX = 1.1;
      pose.offY = -0.25;
      pose.leanX = 0.35;
      pose.cloakSwing = -1.28;
      pose.cloakBurst = 1.18;
      pose.bladeFlash = 1.0;
      pose.bladeFlashSide = 'back';
      pose.eyeState = 'flare';
    } else if (frame === 5) {
      pose.offX = 1.4;
      pose.offY = 0.05;
      pose.leanX = 0.7;
      pose.cloakSwing = -0.65;
      pose.bladeFlash = 0.72;
      pose.bladeFlashSide = 'back';
    } else if (frame === 6) {
      pose.offX = 0.55;
      pose.leanX = 0.3;
      pose.cloakSwing = 0.22;
      pose.bladeFlash = 0.25;
    } else {
      pose.offX = 0;
      pose.cloakSwing = 0;
    }
  } else if (state === 'super') {
    // 8-frame Portal Ambush:
    // 0..2: small teal floor portal opens under it, cloak wraps closed, sinks into portal & portal closes
    // 3: ONLY a mini portal opening on empty ground (character absent)
    // 4..5: cloak-blade tips & head pop up out of the new portal
    // 6: leaps out with cloak bursting open and a slash
    // 7: portal closes behind it and lands in attack pose!
    const portalRimY = GROUND_Y - 1.2;
    if (frame === 0) {
      pose.portalRx = 7.0;
      pose.portalRy = 2.35;
      pose.portalRimGlow = 0.9;
      pose.cloakWrap = 0.82;
      pose.sinkY = 2.4;
      pose.clipBelowY = portalRimY;
      pose.shadowRx = 0;
    } else if (frame === 1) {
      pose.portalRx = 7.3;
      pose.portalRy = 2.45;
      pose.portalRimGlow = 1.0;
      pose.cloakWrap = 0.96;
      pose.sinkY = 6.2;
      pose.clipBelowY = portalRimY;
      pose.shadowRx = 0;
    } else if (frame === 2) {
      pose.portalRx = 4.6;
      pose.portalRy = 1.55;
      pose.portalRimGlow = 0.65;
      pose.cloakWrap = 1.0;
      pose.sinkY = 11.2;
      pose.clipBelowY = portalRimY;
      pose.eyeState = 'dim';
      pose.shadowRx = 0;
    } else if (frame === 3) {
      // Frame 4 (0-idx 3): Character completely absent — ONLY mini teal portal opening on empty ground
      pose.absentBody = true;
      pose.portalRx = 6.9;
      pose.portalRy = 2.3;
      pose.portalRimGlow = 0.95;
      pose.shadowRx = 0;
    } else if (frame === 4) {
      // Frame 5 (0-idx 4): Cloak-blade tips & head pop up out of new portal
      pose.portalRx = 7.4;
      pose.portalRy = 2.5;
      pose.portalRimGlow = 1.0;
      pose.cloakWrap = 0.72;
      pose.sinkY = 8.4;
      pose.clipBelowY = portalRimY;
      pose.bladeFlash = 0.7;
      pose.bladeFlashSide = 'all';
      pose.eyeState = 'flare';
      pose.shadowRx = 0;
    } else if (frame === 5) {
      // Frame 6 (0-idx 5): Emerging halfway with glinting blade tips
      pose.portalRx = 7.2;
      pose.portalRy = 2.4;
      pose.portalRimGlow = 0.95;
      pose.cloakWrap = 0.35;
      pose.cloakBurst = 1.12;
      pose.sinkY = 3.8;
      pose.clipBelowY = portalRimY;
      pose.bladeFlash = 0.85;
      pose.bladeFlashSide = 'front';
      pose.eyeState = 'flare';
      pose.shadowRx = 0;
    } else if (frame === 6) {
      // Frame 7 (0-idx 6): Leaps out with cloak bursting wide open and a bright cutting slash!
      pose.portalRx = 5.4;
      pose.portalRy = 1.8;
      pose.portalRimGlow = 0.65;
      pose.offX = 1.4;
      pose.offY = -2.4;
      pose.leanX = 1.0;
      pose.cloakWrap = 0;
      pose.cloakBurst = 1.44;
      pose.cloakSwing = 1.42;
      pose.bladeFlash = 1.0;
      pose.bladeFlashSide = 'all';
      pose.eyeState = 'flare';
      pose.fragmentBurst = 7;
      pose.shadowRx = 6.2;
    } else {
      // Frame 8 (0-idx 7): Portal closes behind it and lands in attack pose
      pose.portalRx = 2.2;
      pose.portalRy = 0.75;
      pose.portalRimGlow = 0.3;
      pose.offX = 0.85;
      pose.offY = 0.35;
      pose.leanX = 0.75;
      pose.cloakBurst = 1.14;
      pose.cloakSwing = 0.65;
      pose.bladeFlash = 0.5;
      pose.bladeFlashSide = 'front';
      pose.eyeState = 'flare';
      pose.shadowRx = 6.0;
    }
  } else if (state === 'passive') {
    // Vanish: cloak wraps around body & panels flicker out 1..4; 4..6 almost invisible (eye + opaque dither outline + scanlines);
    // 7..8 panels flicker back on and cloak opens; dagger-tip glint on frames 2 & 6 (0-idx 1 & 5)
    if (frame === 0) {
      pose.cloakWrap = 0.62;
      pose.panelPresence = 0.72;
      pose.vanishStage = 1;
    } else if (frame === 1) {
      pose.cloakWrap = 0.88;
      pose.panelPresence = 0.5;
      pose.vanishStage = 1;
      pose.bladeFlash = 0.95;
      pose.bladeFlashSide = 'edge_glint';
    } else if (frame === 2) {
      pose.cloakWrap = 0.96;
      pose.panelPresence = 0.3;
      pose.vanishStage = 1;
      pose.eyeState = 'flare';
    } else if (frame === 3 || frame === 4 || frame === 5) {
      // Almost invisible (opaque dither ghost outline + scanlines + bright eye slit; dagger glint on frame 5)
      pose.cloakWrap = 0.92;
      pose.panelPresence = 0.9;
      pose.vanishStage = 2;
      pose.eyeState = 'flare';
      pose.shadowRx = 3.2;
      pose.shadowAlpha = 34;
      if (frame === 5) {
        pose.bladeFlash = 1.0;
        pose.bladeFlashSide = 'edge_glint';
      }
    } else if (frame === 6) {
      pose.cloakWrap = 0.52;
      pose.panelPresence = 0.68;
      pose.vanishStage = 3;
      pose.eyeState = 'normal';
    } else {
      pose.cloakWrap = 0.14;
      pose.panelPresence = 0.9;
      pose.vanishStage = 0;
    }
  } else if (state === 'move') {
    // No legs -> blinks & glides: quick glitch-smear to next hex, cloak streaming behind, panels flickering, settles back to hover
    const glideX = [-0.6, 0.9, 2.5, 3.1, 2.7, 1.8, 0.75, 0.15];
    const hoverY = [-0.3, -0.95, -1.35, -1.45, -1.25, -0.85, -0.45, -0.1];
    const stream = [0.25, 0.72, 1.15, 1.25, 1.1, 0.75, 0.35, 0.08];
    pose.offX = glideX[frame];
    pose.offY = hoverY[frame];
    pose.leanX = stream[frame] * 0.9;
    pose.cloakStream = stream[frame];
    pose.panelPresence = frame >= 1 && frame <= 5 ? 0.74 : 0.9;
    pose.glitchTear = frame >= 1 && frame <= 4 ? 0.65 : 0.15;
    pose.glideSmear = frame >= 1 && frame <= 5 ? 1.0 : 0.35;
    pose.fragmentBurst = 5;
    pose.shadowRx = 4.6;
    pose.shadowAlpha = 52;
  } else if (state === 'hit') {
    // Panels glitch and tear, pixel fragments fly off, body flickers (+ white glitch flash on frames 1..2)
    pose.offX = frame <= 1 ? -1.4 : frame <= 3 ? -0.9 : frame <= 5 ? -0.35 : 0;
    pose.offY = frame <= 2 ? -0.45 : 0;
    pose.leanX = frame <= 3 ? -0.85 : -0.2;
    pose.whiteFlash = frame === 1 || frame === 2;
    pose.glitchTear = frame <= 4 ? 1.15 - frame * 0.18 : 0.2;
    pose.panelPresence = frame <= 3 ? 0.62 : 0.85;
    pose.bodyScanSkip = frame === 3 || frame === 5 ? 0.85 : frame === 4 ? 0.35 : 0;
    pose.fragmentBurst = frame <= 5 ? 9 : 4;
    pose.cloakBurst = frame <= 2 ? 1.22 : 1.0;
    pose.eyeState = frame === 3 || frame === 5 ? 'dim' : 'flare';
  } else if (state === 'death') {
    // Panels flicker out 1 by 1, cloak shreds into square fragments, head plate cracks & eye goes out
    pose.shredFactor = Math.max(0, (frame - 1) / 6);
    if (frame <= 1) {
      pose.offX = -0.6 * (frame + 1);
      pose.offY = 0.5 * (frame + 1);
      pose.panelPresence = frame === 0 ? 0.65 : 0.4;
      pose.glitchTear = 0.6;
      pose.eyeState = 'dim';
    } else if (frame <= 3) {
      pose.offY = 2.4 + (frame - 2) * 2.2;
      pose.panelPresence = frame === 2 ? 0.24 : 0.12;
      pose.headCrack = frame === 3 ? 0.45 : 0;
      pose.eyeState = frame === 2 ? 'dim' : 'off';
    } else if (frame <= 5) {
      pose.offY = 6.2 + (frame - 4) * 1.4;
      pose.panelPresence = 0;
      pose.headCrack = 0.85;
      pose.eyeState = 'off';
    } else {
      pose.absentBody = true; // Drawn strictly as resting pile of cracked mask & shredded squares below
      pose.shadowRx = 6.8;
      pose.shadowAlpha = 55;
    }
  } else if (state === 'lift') {
    const riseY = [0, -0.5, -1.4, -2.5, -3.5, -3.9, -3.7, -3.5];
    const sway = [0, 0, 0.15, -0.15, -0.35, -0.55, 0.55, 0];
    pose.offY = riseY[frame];
    pose.lookUp = frame >= 1 && frame <= 3;
    pose.oneHandGrab = frame >= 3;
    pose.dangling = frame >= 4;
    pose.dangleSway = sway[frame];
    pose.cloakSwing = sway[frame] * 0.7;
    pose.cloakWrap = frame >= 4 ? 0.28 : 0;
    pose.shadowRx = Math.max(2.6, 5.6 - Math.abs(riseY[frame]) * 0.6);
  } else if (state === 'float') {
    const sways = [-0.75, -0.55, 0, 0.55, 0.75, 0.55, 0, -0.55];
    const bob = [-3.3, -3.7, -3.9, -3.6, -3.3, -3.7, -3.9, -3.6];
    pose.offY = bob[frame];
    pose.oneHandGrab = true;
    pose.dangling = true;
    pose.dangleSway = sways[frame];
    pose.cloakSwing = sways[frame] * 0.85;
    pose.cloakWrap = 0.22;
    pose.shadowRx = 3.1;
    pose.shadowAlpha = 44;
  } else if (state === 'drop') {
    if (frame <= 2) {
      const yMap = [-3.5, -2.0, -0.3];
      pose.offY = yMap[frame];
      pose.oneHandGrab = frame === 0;
      pose.cloakBurst = frame === 2 ? 1.32 : 1.05;
      pose.eyeState = frame >= 1 ? 'flare' : 'normal';
    } else if (frame === 3) {
      pose.offY = 1.1;
      pose.cloakBurst = 1.38;
      pose.bladeFlash = 0.55;
      pose.bladeFlashSide = 'all';
    } else if (frame <= 5) {
      pose.offY = frame === 4 ? -0.7 : -0.35;
      pose.cloakBurst = 1.1;
    } else {
      pose.offY = 0;
    }
  }

  // 1. Subtle ground shadow
  if ((pose.shadowRx ?? 0) > 0.5) {
    shadowGrid.ellipse(
      CX + (pose.offX ?? 0) * 0.45,
      GROUND_Y,
      pose.shadowRx ?? 5.6,
      1.85,
      [8, 12, 18, pose.shadowAlpha ?? 70],
      true
    );
  }

  // 2. Small glowing teal oval floor portal (Super frames)
  if ((pose.portalRx ?? 0) > 0.3) {
    drawFloorPortal(
      fg,
      CX,
      GROUND_Y - 1.15,
      pose.portalRx!,
      pose.portalRy ?? 2.3,
      pose.portalRimGlow ?? 0.9,
      frame
    );
  }

  const facingRad = (info.degrees * Math.PI) / 180;
  const fSign = Math.cos(facingRad) >= 0 ? 1 : -1;
  const cx = CX + (pose.offX ?? 0) + (base === 'SE' ? fSign * 0.35 : 0);
  const cy = BASE_CY + (pose.offY ?? 0) + (pose.sinkY ?? 0);

  // 3. Death resting pile (frames 6..7) OR shredded square fragments (frames 2..7)
  if (state === 'death') {
    const shred = pose.shredFactor ?? 0;
    if (shred > 0.05) {
      for (let i = 0; i < 11; i++) {
        const rx = hash01(i, 1, 7) * 12 - 6;
        const fall = Math.min(1, shred * (0.75 + hash01(i, 2, 7) * 0.6));
        const px = CX + rx * (0.65 + fall * 0.65);
        const py = BASE_CY + 3.5 + fall * (GROUND_Y - BASE_CY - 4.2) - (i % 3) * 0.6;
        const size = i % 3 === 0 ? 1.35 : 0.95;
        const col =
          i % 4 === 0
            ? frame >= 6
              ? p.circuitDim
              : p.tealMid
            : i % 2 === 0
            ? p.gunMid
            : p.gunDark;
        fg.rect(px - size * 0.5, py - size * 0.5, size, size, col);
      }
    }
    if (pose.absentBody) {
      // Final resting pile: cracked angular head plate + dim chassis shard + fallen dagger-tip edges on floor
      const pileY = GROUND_Y - 1.8;
      fg.rect(CX - 3.6, pileY + 0.1, 2.2, 1.4, p.gunDark);
      fg.rect(CX + 1.8, pileY - 0.1, 2.3, 1.3, p.gunMid);
      fg.line(CX - 4.6, pileY + 0.9, CX - 2.6, pileY + 1.3, p.circuitDim);
      fg.line(CX + 2.9, pileY + 0.8, CX + 4.8, pileY + 1.2, p.circuitDim);
      drawExeMaskedHead(fg, CX - 0.4, pileY - 0.8, base, { ...pose, headCrack: 1.0, eyeState: 'off' });
    }
  }

  // 4. Main body + cybernetic bladed cloak (skipped when absentBody is true, e.g. Super frame 4 empty portal)
  if (!pose.absentBody) {
    // 4a. Trailing glitch-smear opaque afterimage bars during blink-glide movement
    if ((pose.glideSmear ?? 0) > 0.1) {
      const trailDir = base === 'E' ? -1 : base === 'SE' ? -fSign : 0;
      const smearDir = trailDir !== 0 ? trailDir : -1;
      for (let s = 0; s < 6; s++) {
        const sy = cy - 4.5 + s * 2.2;
        const sx = cx + smearDir * (2.6 + (s % 3) * 1.45 + ((frame + s) % 2) * 0.8);
        const col = s % 2 === 0 ? p.tealMid : p.gunLit;
        fg.line(sx - 1.6, sy, sx + 0.8, sy, col);
      }
    }

    // Build 6 radial cloak panels wrapped around the thin chassis
    const frontAng = 42 * (Math.PI / 180);
    const sideAng = 98 * (Math.PI / 180);
    const backAng = 152 * (Math.PI / 180);
    const localAngles = [-backAng, backAng, -sideAng, sideAng, -frontAng, frontAng];

    const panels: CloakPanelDef[] = localAngles.map((loc, idx) => {
      const az = facingRad + loc;
      const sx = Math.sin(az);
      const cz = Math.cos(az);
      return {
        id: idx,
        baseX: sx * 2.0,
        spreadX: sx * 4.9,
        depthZ: cz,
        len: 10.6 + (idx % 2) * 0.95 - (pose.shredFactor ?? 0) * 3.8,
        baseW: 1.42 + (idx < 2 ? 0.1 : 0),
        swingScale: cz >= -0.1 ? 1.0 : 0.72,
        isFront: cz >= -0.1,
      };
    });

    const backPanels = panels.filter((pn) => !pn.isFront).sort((a, b) => a.depthZ - b.depthZ);
    const frontPanels = panels.filter((pn) => pn.isFront).sort((a, b) => a.depthZ - b.depthZ);

    const neckX = cx + (pose.leanX ?? 0) * 0.45;
    const neckY = cy - 2.35;

    // 4b. Back cloak blade-panels behind thin robotic body
    for (const pn of backPanels) {
      drawCyberCloakPanel(fg, neckX, neckY, pn, facingRad, pose, frame);
    }

    // 4c. Thin robotic torso & narrow waist core (no bulky armor, tapers cleanly into cloak void)
    const bodyX = cx + (pose.leanX ?? 0) * 0.35;
    for (let dy = -2.2; dy <= 3.6; dy += 0.25) {
      const wy = cy + dy;
      if (pose.clipBelowY !== undefined && wy > pose.clipBelowY) continue;
      const halfW = dy < 0.2 ? 1.65 - Math.abs(dy + 0.6) * 0.18 : Math.max(0.55, 1.5 - dy * 0.22);
      const col = pose.whiteFlash ? p.whiteFlash : dy < 0.6 ? p.headDark : p.gunAbyss;
      fg.line(bodyX - halfW, wy, bodyX + halfW, wy, col);
      fg.set(bodyX - halfW, wy, p.outline);
      fg.set(bodyX + halfW, wy, p.outline);
    }
    if (!pose.whiteFlash && (pose.clipBelowY === undefined || cy - 0.6 <= pose.clipBelowY)) {
      fg.set(bodyX, cy - 0.85, pose.eyeState === 'off' ? p.gunDeep : p.tealBright);
      fg.set(bodyX, cy + 0.3, p.circuitMid);
    }

    // 4d. Front bladed cloak panels framing thin torso & carrying dagger-tip edges
    for (const pn of frontPanels) {
      drawCyberCloakPanel(fg, neckX, neckY, pn, facingRad, pose, frame);
    }

    // 4e. Small angular faceless masked head with glowing single teal slit eye
    const headX = cx + (pose.leanX ?? 0) * 0.72;
    const headY = cy - 5.55;
    drawExeMaskedHead(fg, headX, headY, base, pose);

    // 4f. Loose opaque pixel fragments floating off the ragged cybernetic cloak edges
    const fragCount = pose.fragmentBurst ?? 3;
    for (let k = 0; k < fragCount; k++) {
      const fxOff = (hash01(k, frame, 13) - 0.5) * (pose.glitchTear ? 14 : 10.5);
      const fyOff = -2.5 + hash01(k, frame, 29) * 12.0;
      const fxPos = cx + fxOff;
      const fyPos = cy + fyOff;
      if (pose.clipBelowY !== undefined && fyPos > pose.clipBelowY) continue;
      const col = k % 3 === 0 ? p.tealBright : k % 2 === 0 ? p.gunLit : p.gunDark;
      fg.set(fxPos, fyPos, col);
      if (k % 2 === 0 && (pose.glitchTear ?? 0) > 0.35) {
        fg.set(fxPos + 0.55, fyPos, col);
      }
    }

    // 4g. Lift handle tether & surprise (!) callout when lifted
    if (pose.oneHandGrab) {
      const topY = headY - 3.0;
      fg.line(headX, topY, headX, Math.max(1.2, topY - 3.6), p.gunLit);
      fg.rect(headX - 1.1, Math.max(0.8, topY - 4.4), 2.2, 1.5, p.headHi);
    }
    if (pose.lookUp) {
      fg.rect(headX + 3.4, headY - 4.2, 0.75, 2.0, p.surpriseGold);
      fg.set(headX + 3.75, headY - 1.5, p.surpriseGold);
    }

    // 4h. Apply opaque glitch tearing (Hit) or opaque dither/scanline ghost pass (Vanish)
    if ((pose.glitchTear ?? 0) > 0.05 || (pose.bodyScanSkip ?? 0) > 0.05) {
      applyGlitchTearPass(fg, pose.glitchTear ?? 0, pose.bodyScanSkip ?? 0, frame);
    }
    if ((pose.vanishStage ?? 0) > 0) {
      applyOpaqueGhostDither(
        fg,
        pose.vanishStage as 1 | 2 | 3,
        frame,
        (pose.bladeFlashSide ?? '') === 'edge_glint' && (pose.bladeFlash ?? 0) > 0.3
      );
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(shadowGrid.toCanvas(), 0, 0);
    ctx.drawImage(fg.toCanvas(), 0, 0);
  }

  spriteCache.set(key, canvas);
  return canvas;
}
