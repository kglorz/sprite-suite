/**
 * Procedural 8-Directional Target Dummy Sprite Engine (Native 100x100 Pixel Art)
 *
 * Strictly follows the STYLE_GUIDE and Target Dummy specification:
 * - Native 100x100 transparent frame (NOT scaled up)
 * - Dummy size ~21 px wide x 24 px tall, centered at x=50 with base near row 60
 * - Strictly snapped to the 8-color master palette (zero anti-aliasing, zero blur, zero gradients)
 * - 8 directions differing by chest bullseye angle (front / angled / side / back burlap & rope)
 * - idle: 6f, hit: 4f (with 2f highlight outline flash), death: 10f (flat pile by frame 5, held 5-10)
 * - passive / super / lift / float / drop reuse idle frames unchanged
 * - Shadow rendered on its own separate 100x100 layer (14x5 px ellipse, #302c2e at 75% opacity)
 */

import { Direction8 } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, PixelGrid, SPRITE_SIZE, hex, rgbaToHex } from './pixel';

export const TARGET_DUMMY_SIZE = SPRITE_SIZE; // 100

export const TARGET_DUMMY_PAL = {
  woodDark: hex('#7b4e16'),
  woodLight: hex('#946835'),
  strawLight: hex('#f4cca1'),
  strawDark: hex('#eea160'),
  cloth: hex('#564064'),
  targetRed: hex('#d95763'),
  highlight: hex('#dff6f5'),
  outline: hex('#302c2e'),
  shadow: [0x30, 0x2c, 0x2e, 191] as ColorRGBA, // #302c2e @ ~75% opacity
} as const;

export const ALLOWED_TARGET_DUMMY_HEXES = new Set<string>([
  '#7B4E16',
  '#946835',
  '#F4CCA1',
  '#EEA160',
  '#564064',
  '#D95763',
  '#DFF6F5',
  '#302C2E',
]);

export interface TargetDummySheetMeta {
  action: 'idle' | 'hit' | 'death' | 'passive' | 'super' | 'lift' | 'float' | 'drop';
  frames: number;
  fps: number;
  loop: boolean;
}

export const TARGET_DUMMY_ACTIONS: TargetDummySheetMeta[] = [
  { action: 'idle', frames: 6, fps: 8, loop: true },
  { action: 'hit', frames: 4, fps: 12, loop: false },
  { action: 'death', frames: 10, fps: 10, loop: false },
  { action: 'passive', frames: 6, fps: 8, loop: true },
  { action: 'super', frames: 6, fps: 8, loop: true },
  { action: 'lift', frames: 6, fps: 8, loop: true },
  { action: 'float', frames: 6, fps: 8, loop: true },
  { action: 'drop', frames: 6, fps: 8, loop: false },
];

type CanonicalFacing = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

function getDirectionProfile(dir: Direction8): {
  facing: CanonicalFacing;
  bullseyeDx: number | null; // null = hidden on back views
  bullseyeHalfW: number;
  burlapDx: number | null; // back / flank visibility
  crossbarSpan: number; // half-width inside outline (arms)
  hitDir: number; // +1 knocks right, -1 knocks left
  sideSkew: number; // slight foreshortening offset
} {
  switch (dir) {
    case 'S':
      return { facing: 'S', bullseyeDx: 0, bullseyeHalfW: 2, burlapDx: null, crossbarSpan: 9, hitDir: 1, sideSkew: 0 };
    case 'SE':
      return { facing: 'SE', bullseyeDx: 2, bullseyeHalfW: 1, burlapDx: -3, crossbarSpan: 8, hitDir: -1, sideSkew: 1 };
    case 'SW':
      return { facing: 'SW', bullseyeDx: -2, bullseyeHalfW: 1, burlapDx: 3, crossbarSpan: 8, hitDir: 1, sideSkew: -1 };
    case 'E':
      return { facing: 'E', bullseyeDx: 3, bullseyeHalfW: 1, burlapDx: -2, crossbarSpan: 6, hitDir: -1, sideSkew: 1 };
    case 'W':
      return { facing: 'W', bullseyeDx: -3, bullseyeHalfW: 1, burlapDx: 2, crossbarSpan: 6, hitDir: 1, sideSkew: -1 };
    case 'NE':
      return { facing: 'NE', bullseyeDx: null, bullseyeHalfW: 0, burlapDx: -1, crossbarSpan: 8, hitDir: -1, sideSkew: 1 };
    case 'NW':
      return { facing: 'NW', bullseyeDx: null, bullseyeHalfW: 0, burlapDx: 1, crossbarSpan: 8, hitDir: 1, sideSkew: -1 };
    case 'N':
      return { facing: 'N', bullseyeDx: null, bullseyeHalfW: 0, burlapDx: 0, crossbarSpan: 9, hitDir: -1, sideSkew: 0 };
  }
}

/** Applies a 1px silhouette outline using ONLY outline or highlight color */
function applyHardOutline(g: PixelGrid, outlineCol: ColorRGBA): void {
  const copy = new Uint8ClampedArray(g.data);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ];
  for (let y = 1; y < g.h - 1; y++) {
    for (let x = 1; x < g.w - 1; x++) {
      const i = (y * g.w + x) * 4;
      if (copy[i + 3] > 0) continue;
      let touchesBody = false;
      for (const [dx, dy] of dirs) {
        const ni = ((y + dy) * g.w + (x + dx)) * 4;
        if (copy[ni + 3] === 255) {
          touchesBody = true;
          break;
        }
      }
      if (touchesBody) {
        g.set(x, y, outlineCol);
      }
    }
  }
}

/** Draws the round straw-stuffed chibi head (no face, no eyes) centered at (hx, hy) */
function drawDummyHead(g: PixelGrid, hx: number, hy: number, tiltShift = 0): void {
  // 9x8 rounded head fill + cute tied sack top (~11x10 with outline)
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const dist = (dx * dx) / 17.5 + (dy * dy) / 10.5;
      if (dist > 1.0) continue;
      const sx = hx + dx + (dy < 0 ? tiltShift : 0);
      const sy = hy + dy;
      const isLit = dx + dy <= 0;
      g.set(sx, sy, isLit ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
    }
  }
  // Tied straw sack gather at crown
  g.set(hx + tiltShift, hy - 4, TARGET_DUMMY_PAL.strawLight);
  g.set(hx + tiltShift + 1, hy - 4, TARGET_DUMMY_PAL.strawDark);
  // Subtle cloth/rope tie right under the head
  for (let dx = -2; dx <= 2; dx++) {
    g.set(hx + dx, hy + 3, TARGET_DUMMY_PAL.cloth);
  }
}

/** Draws the wooden base block fixed around (50, 58..59) -> row 60 after 1px bottom outline */
function drawWoodenBase(g: PixelGrid, cx = 50, baseTopY = 57): void {
  // Upper lit bevel (y=57): 9px wide (11px after outline), lower face (y=58..59): 11px wide (13px after outline)
  for (let dx = -4; dx <= 4; dx++) {
    g.set(cx + dx, baseTopY, TARGET_DUMMY_PAL.woodLight);
  }
  for (let dx = -5; dx <= 5; dx++) {
    g.set(cx + dx, baseTopY + 1, dx <= 0 ? TARGET_DUMMY_PAL.woodLight : TARGET_DUMMY_PAL.woodDark);
    g.set(cx + dx, baseTopY + 2, TARGET_DUMMY_PAL.woodDark);
  }
}

/** Draws the standing wooden target dummy at arbitrary sway/tilt parameters */
function drawStandingDummy(
  g: PixelGrid,
  dir: Direction8,
  opts: {
    headDx: number;
    headDy?: number;
    barDx: number;
    barDy?: number;
    torsoDx: number;
    outlineFlash?: boolean;
    flyingStraw?: Array<{ x: number; y: number; light?: boolean }>;
  }
): void {
  const CX = 50;
  const prof = getDirectionProfile(dir);
  const headDx = opts.headDx;
  const headDy = opts.headDy ?? 0;
  const barDx = opts.barDx;
  const barDy = opts.barDy ?? 0;
  const torsoDx = opts.torsoDx;

  // 1. Fixed wooden base block (outer bottom edge lands cleanly on row 60)
  drawWoodenBase(g, CX, 57);

  // 2. Single wooden center post connecting base to torso (y = 54..57)
  for (let py = 54; py <= 57; py++) {
    const px = py <= 55 ? CX + torsoDx : CX + Math.round(torsoDx * 0.5);
    g.set(px - 1, py, TARGET_DUMMY_PAL.woodLight);
    g.set(px, py, TARGET_DUMMY_PAL.woodLight);
    g.set(px + 1, py, TARGET_DUMMY_PAL.woodDark);
  }

  // 3. Horizontal wooden crossbar for arms (centered at y=48..49)
  const armY = 48 + barDy;
  const span = prof.crossbarSpan; // 9 on S/N -> interior x=41..59 => width 21 with 1px outline!
  for (let dx = -span; dx <= span; dx++) {
    const ax = CX + barDx + dx;
    const isTop = true;
    const endShade = Math.abs(dx) === span;
    g.set(ax, armY, endShade || dx > 2 ? TARGET_DUMMY_PAL.woodDark : isTop ? TARGET_DUMMY_PAL.woodLight : TARGET_DUMMY_PAL.woodDark);
    g.set(ax, armY + 1, TARGET_DUMMY_PAL.woodDark);
  }

  // 4. Chunky rounded straw-stuffed torso (y = 46..54, 11px wood/straw + outline = 13px torso width)
  const torsoCx = CX + torsoDx;
  for (let ty = 46; ty <= 54; ty++) {
    const halfW = ty === 46 || ty === 54 ? 3 : ty === 47 || ty === 53 ? 4 : 5;
    for (let dx = -halfW; dx <= halfW; dx++) {
      const tx = torsoCx + dx;
      const isLit = dx <= 0 && ty <= 51;
      g.set(tx, ty, isLit ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
    }
  }

  // 5. Waist rope tie (#564064) across row 53
  for (let dx = -4; dx <= 4; dx++) {
    g.set(torsoCx + dx, 53, TARGET_DUMMY_PAL.cloth);
  }

  // 6. Tattered burlap patch (#564064) visible on back views & peeking on angled/side views
  if (prof.burlapDx !== null) {
    const bx = torsoCx + prof.burlapDx;
    for (let py = 48; py <= 51; py++) {
      for (let px = bx - 1; px <= bx + 1; px++) {
        // Slightly ragged bottom-right notch for tattered look
        if (py === 51 && px === bx + 1) continue;
        if (Math.abs(px - torsoCx) <= 4) {
          g.set(px, py, TARGET_DUMMY_PAL.cloth);
        }
      }
    }
    // Single diagonal stitch detail inside burlap using straw highlight
    if (prof.facing === 'N' || prof.facing === 'NE' || prof.facing === 'NW') {
      g.set(bx - 1, 48, TARGET_DUMMY_PAL.strawDark);
      g.set(bx + 1, 50, TARGET_DUMMY_PAL.strawDark);
    }
  }

  // 7. Painted red-and-white bullseye on chest (centered / shifted by direction, hidden on back views)
  if (prof.bullseyeDx !== null) {
    const tcx = torsoCx + prof.bullseyeDx;
    const tcy = 49;
    const hw = prof.bullseyeHalfW; // 2 on front (5x5), 1 on angles/sides (3x5 foreshortened)
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -hw; dx <= hw; dx++) {
        // Rounded 5x5 on S
        if (hw === 2 && Math.abs(dx) === 2 && Math.abs(dy) === 2) continue;
        if (Math.abs(tcx + dx - torsoCx) > 4) continue;
        const inner =
          hw === 2
            ? Math.abs(dx) <= 1 && Math.abs(dy) <= 1
            : Math.abs(dx) === 0 && Math.abs(dy) <= 1;
        const bullCenter = dx === 0 && dy === 0;
        const col = bullCenter
          ? TARGET_DUMMY_PAL.targetRed
          : inner
          ? TARGET_DUMMY_PAL.highlight
          : TARGET_DUMMY_PAL.targetRed;
        g.set(tcx + dx, tcy + dy, col);
      }
    }
  }

  // 8. Chibi-sized straw-stuffed head (y = 38..44 interior, top outline at row 37)
  drawDummyHead(g, CX + headDx, 42 + headDy, Math.sign(headDx));

  // 9. Apply hard-edged 1px outline (highlight #dff6f5 on hit flash frames, dark #302c2e otherwise)
  applyHardOutline(g, opts.outlineFlash ? TARGET_DUMMY_PAL.highlight : TARGET_DUMMY_PAL.outline);

  // 10. Optional flying straw bits after outline so small loose wisps read cleanly
  if (opts.flyingStraw) {
    for (const bit of opts.flyingStraw) {
      g.set(bit.x, bit.y, bit.light ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
    }
  }
}

/** Renders the 10-frame death sequence: crossbar snaps, head tumbles off, post falls into flat pile by frame 5 (index 4) */
function drawDeathDummyFrame(g: PixelGrid, dir: Direction8, frameIdx: number): void {
  const f = Math.min(4, Math.max(0, frameIdx)); // Frames 5..9 hold exact same flat pile as frame 4
  const prof = getDirectionProfile(dir);
  const fallDir = prof.hitDir; // Falls away naturally based on facing
  const CX = 50;

  if (f === 0) {
    // Frame 1: Shock jolt — crossbar snaps cleanly at center, left & right arms droop
    drawWoodenBase(g, CX, 57);
    for (let py = 54; py <= 57; py++) {
      g.set(CX - 1, py, TARGET_DUMMY_PAL.woodLight);
      g.set(CX, py, TARGET_DUMMY_PAL.woodLight);
      g.set(CX + 1, py, TARGET_DUMMY_PAL.woodDark);
    }
    // Snapped crossbar halves drooping outward
    for (let i = 1; i <= 7; i++) {
      const droop = i >= 5 ? 2 : 1;
      g.set(CX - 2 - i, 48 + droop, TARGET_DUMMY_PAL.woodLight);
      g.set(CX - 2 - i, 49 + droop, TARGET_DUMMY_PAL.woodDark);
      g.set(CX + 2 + i, 48 + droop, TARGET_DUMMY_PAL.woodLight);
      g.set(CX + 2 + i, 49 + droop, TARGET_DUMMY_PAL.woodDark);
    }
    // Tilting torso + bullseye/burlap
    for (let ty = 47; ty <= 54; ty++) {
      for (let dx = -4; dx <= 4; dx++) {
        g.set(CX + fallDir + dx, ty, dx <= 0 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
      }
    }
    for (let dx = -4; dx <= 4; dx++) g.set(CX + fallDir + dx, 53, TARGET_DUMMY_PAL.cloth);
    if (prof.bullseyeDx !== null) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          g.set(CX + fallDir + prof.bullseyeDx + dx, 50 + dy, dx === 0 && dy === 0 ? TARGET_DUMMY_PAL.targetRed : TARGET_DUMMY_PAL.highlight);
        }
      }
    }
    drawDummyHead(g, CX + fallDir * 2, 42, fallDir);
    applyHardOutline(g, TARGET_DUMMY_PAL.outline);
    g.set(CX - fallDir * 8, 41, TARGET_DUMMY_PAL.strawLight);
    g.set(CX + fallDir * 9, 44, TARGET_DUMMY_PAL.strawDark);
    return;
  }

  if (f === 1) {
    // Frame 2: Post tips ~35 deg, head detaches & flies off, snapped crossbar pieces drop
    drawWoodenBase(g, CX, 57);
    // Leaning post & torso
    for (let step = 0; step <= 9; step++) {
      const px = CX + Math.round(fallDir * step * 0.55);
      const py = 57 - step;
      if (step <= 3) {
        g.set(px, py, TARGET_DUMMY_PAL.woodLight);
        g.set(px + 1, py, TARGET_DUMMY_PAL.woodDark);
      } else {
        for (let w = -3; w <= 3; w++) {
          g.set(px + w, py, w <= 0 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
        }
        if (step === 4) {
          for (let w = -3; w <= 3; w++) g.set(px + w, py, TARGET_DUMMY_PAL.cloth);
        }
      }
    }
    // Broken crossbar chunks falling
    for (let i = 0; i < 4; i++) {
      g.set(CX - fallDir * (6 + i), 53 + Math.floor(i / 2), TARGET_DUMMY_PAL.woodDark);
      g.set(CX - fallDir * (6 + i), 54 + Math.floor(i / 2), TARGET_DUMMY_PAL.woodLight);
    }
    // Tumbled head airborne
    drawDummyHead(g, CX + fallDir * 9, 45, fallDir);
    applyHardOutline(g, TARGET_DUMMY_PAL.outline);
    g.set(CX + fallDir * 5, 42, TARGET_DUMMY_PAL.strawLight);
    g.set(CX - fallDir * 4, 48, TARGET_DUMMY_PAL.strawDark);
    return;
  }

  if (f === 2) {
    // Frame 3: Post crashes past 65 deg, head tumbles near floor, planks bounce
    drawWoodenBase(g, CX - fallDir, 58);
    // Almost-horizontal post + torso
    for (let step = 0; step <= 11; step++) {
      const px = CX + Math.round(fallDir * step * 0.85);
      const py = 58 - Math.round((11 - step) * 0.35);
      if (step <= 3) {
        g.set(px, py, TARGET_DUMMY_PAL.woodLight);
        g.set(px, py + 1, TARGET_DUMMY_PAL.woodDark);
      } else {
        for (let h = -2; h <= 2; h++) {
          g.set(px, py + h, h <= 0 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
        }
      }
    }
    // Snapped plank on left
    for (let i = 0; i <= 4; i++) {
      g.set(CX - fallDir * (4 + i), 57, TARGET_DUMMY_PAL.woodLight);
      g.set(CX - fallDir * (4 + i), 58, TARGET_DUMMY_PAL.woodDark);
    }
    // Tumbled head about to hit ground
    drawDummyHead(g, CX + fallDir * 12, 53, 0);
    applyHardOutline(g, TARGET_DUMMY_PAL.outline);
    g.set(CX + fallDir * 4, 51, TARGET_DUMMY_PAL.strawLight);
    g.set(CX + fallDir * 15, 50, TARGET_DUMMY_PAL.strawDark);
    return;
  }

  if (f === 3) {
    // Frame 4: Impact on ground — post flat, head bouncing 2px low, straw puff
    drawWoodenBase(g, CX - fallDir * 2, 58);
    // Fallen post & crushed torso low on rows 55..59
    for (let dx = -2; dx <= 8; dx++) {
      const px = CX + fallDir * dx;
      if (dx <= 1) {
        g.set(px, 57, TARGET_DUMMY_PAL.woodLight);
        g.set(px, 58, TARGET_DUMMY_PAL.woodDark);
      } else {
        g.set(px, 55, TARGET_DUMMY_PAL.strawLight);
        g.set(px, 56, TARGET_DUMMY_PAL.strawLight);
        g.set(px, 57, TARGET_DUMMY_PAL.strawDark);
        g.set(px, 58, TARGET_DUMMY_PAL.strawDark);
      }
    }
    g.set(CX + fallDir * 3, 56, TARGET_DUMMY_PAL.cloth);
    g.set(CX + fallDir * 3, 57, TARGET_DUMMY_PAL.cloth);
    // Snapped plank on opposite side
    for (let i = 0; i <= 4; i++) {
      g.set(CX - fallDir * (5 + i), 58, TARGET_DUMMY_PAL.woodLight);
      g.set(CX - fallDir * (5 + i), 59, TARGET_DUMMY_PAL.woodDark);
    }
    // Fallen head settling beside torso
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (dx * dx / 10 + dy * dy / 5.5 > 1.0) continue;
        g.set(CX + fallDir * 11 + dx, 57 + dy, dy <= 0 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
      }
    }
    applyHardOutline(g, TARGET_DUMMY_PAL.outline);
    g.set(CX + fallDir * 7, 52, TARGET_DUMMY_PAL.strawLight);
    g.set(CX - fallDir * 7, 55, TARGET_DUMMY_PAL.strawDark);
    return;
  }

  // Frame 5..10 (f === 4): Resting flat pile of wood and straw on the ground (unchanged for frames 5..10)
  // Broken base block & post planks flat across rows 57..60
  for (let dx = -9; dx <= -4; dx++) {
    const px = CX + fallDir * dx;
    g.set(px, 58, TARGET_DUMMY_PAL.woodLight);
    g.set(px, 59, TARGET_DUMMY_PAL.woodDark);
  }
  for (let dx = -3; dx <= 6; dx++) {
    const px = CX + fallDir * dx;
    if (dx <= 0) {
      g.set(px, 57, TARGET_DUMMY_PAL.woodLight);
      g.set(px, 58, TARGET_DUMMY_PAL.woodDark);
      g.set(px, 59, TARGET_DUMMY_PAL.woodDark);
    } else {
      // Flattened straw torso pile + cloth + bullseye fragment on front views
      g.set(px, 56, TARGET_DUMMY_PAL.strawLight);
      g.set(px, 57, dx <= 3 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
      g.set(px, 58, TARGET_DUMMY_PAL.strawDark);
      g.set(px, 59, TARGET_DUMMY_PAL.woodDark);
    }
  }
  // Waist rope & tattered burlap crumpled in middle of pile
  g.set(CX + fallDir * 2, 57, TARGET_DUMMY_PAL.cloth);
  g.set(CX + fallDir * 2, 58, TARGET_DUMMY_PAL.cloth);
  g.set(CX + fallDir * 3, 57, TARGET_DUMMY_PAL.cloth);
  if (prof.bullseyeDx !== null) {
    g.set(CX + fallDir * 4, 56, TARGET_DUMMY_PAL.targetRed);
    g.set(CX + fallDir * 5, 56, TARGET_DUMMY_PAL.highlight);
    g.set(CX + fallDir * 4, 57, TARGET_DUMMY_PAL.highlight);
    g.set(CX + fallDir * 5, 57, TARGET_DUMMY_PAL.targetRed);
  } else {
    g.set(CX + fallDir * 4, 57, TARGET_DUMMY_PAL.cloth);
  }

  // Fallen round straw head resting flat on ground to the side
  for (let dy = -2; dy <= 1; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if ((dx * dx) / 10 + (dy * dy) / 4.5 > 1.0) continue;
      g.set(CX + fallDir * 9 + dx, 58 + dy, dy < 0 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
    }
  }
  // Snapped extra crossbar splinter tucked behind pile
  for (let dx = -2; dx <= 3; dx++) {
    g.set(CX + fallDir * dx, 55, TARGET_DUMMY_PAL.woodLight);
  }

  applyHardOutline(g, TARGET_DUMMY_PAL.outline);
  // Crisp loose straw wisps resting on floor edge
  g.set(CX - fallDir * 11, 59, TARGET_DUMMY_PAL.strawLight);
  g.set(CX + fallDir * 13, 59, TARGET_DUMMY_PAL.strawDark);
  g.set(CX + fallDir * 1, 60, TARGET_DUMMY_PAL.strawLight);
}

/**
 * Pure PixelGrid builder (works in both Node baking scripts and Browser Studio):
 * Maps passive / super / lift / float / drop (and preview fallback states) cleanly to idle frames unchanged.
 */
export function buildTargetDummyFrameGrid(
  dir: Direction8,
  state: AnimState,
  frame: number
): PixelGrid {
  const g = new PixelGrid(TARGET_DUMMY_SIZE, TARGET_DUMMY_SIZE);
  const prof = getDirectionProfile(dir);

  if (state === 'hit') {
    const f = ((frame % 4) + 4) % 4;
    if (f === 0) {
      drawStandingDummy(g, dir, {
        headDx: prof.hitDir * 2,
        headDy: 0,
        barDx: prof.hitDir * 2,
        barDy: 0,
        torsoDx: prof.hitDir * 1,
        outlineFlash: true,
        flyingStraw: [
          { x: 50 + prof.hitDir * 7, y: 40, light: true },
          { x: 50 - prof.hitDir * 6, y: 45, light: false },
        ],
      });
    } else if (f === 1) {
      drawStandingDummy(g, dir, {
        headDx: prof.hitDir * 3,
        headDy: 1,
        barDx: prof.hitDir * 2,
        barDy: 1,
        torsoDx: prof.hitDir * 2,
        outlineFlash: true,
        flyingStraw: [
          { x: 50 + prof.hitDir * 9, y: 42, light: true },
          { x: 50 + prof.hitDir * 10, y: 46, light: false },
          { x: 50 - prof.hitDir * 8, y: 47, light: true },
        ],
      });
    } else if (f === 2) {
      // Wobble back counter-tilt
      drawStandingDummy(g, dir, {
        headDx: -prof.hitDir * 1,
        headDy: 0,
        barDx: -prof.hitDir * 1,
        barDy: 0,
        torsoDx: -prof.hitDir * 1,
        outlineFlash: false,
        flyingStraw: [{ x: 50 + prof.hitDir * 11, y: 50, light: false }],
      });
    } else {
      // Final settle wobble back to upright
      drawStandingDummy(g, dir, {
        headDx: 0,
        headDy: 0,
        barDx: prof.hitDir * 1,
        barDy: 0,
        torsoDx: 0,
        outlineFlash: false,
      });
    }
    return g;
  }

  if (state === 'death') {
    const f = Math.min(9, Math.max(0, Math.floor(frame)));
    drawDeathDummyFrame(g, dir, f);
    return g;
  }

  // idle + passive + super + lift + float + drop (+ any other studio preview states) reuse idle unchanged
  const f = ((frame % 6) + 6) % 6;
  const headSway = [0, 1, 1, 0, -1, 0][f];
  const barSway = [0, 0, 1, 0, -1, 0][f];
  drawStandingDummy(g, dir, {
    headDx: headSway,
    headDy: 0,
    barDx: barSway,
    barDy: 0,
    torsoDx: 0,
  });
  return g;
}

/**
 * Separate shadow layer: flat 14x5 px ellipse under the base (cx=50, cy=60),
 * #302c2e at 75% opacity (alpha=191).
 */
export function buildTargetDummyShadowGrid(): PixelGrid {
  const g = new PixelGrid(TARGET_DUMMY_SIZE, TARGET_DUMMY_SIZE);
  const cx = 50;
  const cy = 60;
  // Exact 14 px wide x 5 px tall hard-edged ellipse
  const rx = 6.9; // dx -6..+6 -> 13-14px span; use asymmetric/center rx=7.0 -> exact 14px (-6..7 shifted -0.5)
  const ry = 2.4; // dy -2..+2 -> exact 5 rows (y=58..62)
  for (let y = cy - 3; y <= cy + 3; y++) {
    for (let x = cx - 8; x <= cx + 8; x++) {
      const dx = (x - 49.5) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1.0) {
        g.set(x, y, TARGET_DUMMY_PAL.shadow);
      }
    }
  }
  return g;
}

export function drawTargetDummyDirectional(
  dir: Direction8,
  state: AnimState,
  frame: number
): HTMLCanvasElement {
  return buildTargetDummyFrameGrid(dir, state, frame).toCanvas();
}

export function drawTargetDummyShadowCanvas(): HTMLCanvasElement {
  return buildTargetDummyShadowGrid().toCanvas();
}

export function auditTargetDummyFrameGrid(grid: PixelGrid): {
  width: number;
  height: number;
  semiTransparentPixels: number;
  disallowedColors: string[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  let semiTransparentPixels = 0;
  const disallowed = new Set<string>();
  let minX = grid.w;
  let maxX = -1;
  let minY = grid.h;
  let maxY = -1;

  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      const i = (y * grid.w + x) * 4;
      const a = grid.data[i + 3];
      if (a === 0) continue;
      if (a !== 255) semiTransparentPixels++;
      const hexStr = rgbaToHex([grid.data[i], grid.data[i + 1], grid.data[i + 2], a]);
      if (!ALLOWED_TARGET_DUMMY_HEXES.has(hexStr)) {
        disallowed.add(hexStr);
      }
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  return {
    width: grid.w,
    height: grid.h,
    semiTransparentPixels,
    disallowedColors: Array.from(disallowed),
    minX,
    maxX,
    minY,
    maxY,
  };
}
