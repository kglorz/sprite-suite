/**
 * Procedural Pixel Art Sprite Sheet Engine: Monumental Half-Broken Time Portal (Dormant Loop · 8×1)
 *
 * Inspired directly by the monumental shattered Time Portal reference artwork while preserving
 * the exact West-facing 2.5D board orientation, Machines faction palette, and Dormant Loop spec:
 * - 8 equal 128×128 square cells in a single horizontal row (1024×128 native, left to right)
 * - Towering asymmetric broken double-arch monolith half sunken into #1F3A40 crash terrain:
 *   * Shorter left broken crescent arch with radial stepped ribs & recessed crack channel
 *   * Taller looming right arch overhanging at the top breach with jagged inward broken teeth & sheared conduits
 *   * Secondary tilted broken outer crescent ring on the lower-left flank + diagonal east conduit spire
 *   * Stepped Machines anchor buttresses with copper induction coils & West-facing threshold ramp toward hexes
 * - NO outer sticker outlines — integrates directly into #1F3A40 crash earth via contact AO shadows
 * - DORMANT LOOP: Interior is switched off (dead dark navy-gray #16142A, ZERO swirl). Completely still except:
 *   1) Faint teal spark crawls along the carved left arch crack cleanly from Frame 1 to Frame 8
 *   2) Tiny blink of teal light pulses at the jagged top broken edge ONLY on Frame 5 (index 4)
 * - Seamless loop. Only the portal. No units, no text.
 */

import { EnvPaletteSwatch, EnvSheetBgMode, EnvTileDef } from './environmentTiles';
import { ColorRGBA, PixelGrid, hex } from './pixel';

export const PORTAL_FRAME_SIZE = 128;
export const PORTAL_FRAMES = 8;
export const PORTAL_COLS = 8;
export const PORTAL_ROWS = 1;
export const PORTAL_SHEET_W = PORTAL_FRAME_SIZE * PORTAL_COLS; // 1024px (8 equal 128×128 cells)
export const PORTAL_SHEET_H = PORTAL_FRAME_SIZE; // 128px

// Exact 14-color Machines-inspired calm Time Portal palette (+ #000000 background = 15 <= 16)
export const PORTAL_PAL = {
  deadNavy: hex('#16142A'),    // 1. Dead inner portal void (dark navy-gray, NO swirl)
  deadSlate: hex('#1C2536'),   // 2. Deep recessed inner gateway tunnel wall (switched off)
  scorchDark: hex('#16272C'),  // 3. Soft ground contact AO shadow, scorch & dormant crack grooves
  tealGround: hex('#1F3A40'),  // 4. Flat dark teal ground skirt blending seamlessly into terrain
  tealMoss: hex('#264A4B'),    // 5. Dark teal moss creeping over sunken stones & base mounds
  shellDark: hex('#16313E'),   // 6. Machines deep slate-teal underside & extruded back wall
  shellMid: hex('#234C5D'),    // 7. Machines primary slate-teal gateway stone-metal body
  shellLit: hex('#32677C'),    // 8. Machines 2.5D lit face & radial armor collar ribs
  shellHi: hex('#4F8FA3'),     // 9. Top-left 2.5D bevel plane & chamfered rim
  shellRim: hex('#73B7C4'),    // 10. Crisp 2.5D upper ridge catchlight & sheared teeth highlight
  sawSteel: hex('#64748B'),    // 11. Exposed steel rebar, jagged inward teeth & spire core
  copperMid: hex('#92400E'),   // 12. Shaded copper induction coil sleeve
  copperLit: hex('#D97706'),   // 13. Amber-copper coil bands & snapped conduits at breach
  tealSparkDim: hex('#14B8A6'),// 14a. Faint trailing teal spark glow along crack
  tealSpark: hex('#2EE6D0'),   // 14b. Crawling crack spark & Frame 5 broken-edge blink
  sheetBlack: hex('#000000'),  // 15. Pure black background between frames ONLY
} as const;

export const PORTAL_PALETTE_SWATCHES: EnvPaletteSwatch[] = [
  { name: 'Dead Portal Void', hex: '#16142A', role: 'Switched-off dead dark navy-gray interior (zero swirl)' },
  { name: 'Dead Arch Barrel', hex: '#1C2536', role: 'Recessed inner gateway tunnel wall (dead)' },
  { name: 'Scorch Contact AO', hex: '#16272C', role: 'Soft ground AO shadow & dormant energy channels' },
  { name: 'Dark Teal Ground', hex: '#1F3A40', role: 'Embedded base blending into crash floor (no outline)' },
  { name: 'Dark Teal Moss', hex: '#264A4B', role: 'Ancient moss patches along sunken plinths' },
  { name: 'Chassis Deep', hex: '#16313E', role: '2.5D extruded side depth & deep masonry seams' },
  { name: 'Chassis Mid', hex: '#234C5D', role: 'Primary Machines slate-teal stone-metal arch body' },
  { name: 'Chassis Lit', hex: '#32677C', role: 'West-facing lit arch face & stepped buttresses' },
  { name: 'Chassis Highlight', hex: '#4F8FA3', role: 'Top-left 2.5D horizontal bevel & collar' },
  { name: 'Chassis Specular Rim', hex: '#73B7C4', role: 'Crisp upper gateway rim catchlight & teeth' },
  { name: 'Sheared Steel', hex: '#64748B', role: 'Jagged inward broken teeth & turret spire' },
  { name: 'Copper Coil Shade', hex: '#92400E', role: 'Copper induction coil shadow' },
  { name: 'Copper Coil Band', hex: '#D97706', role: 'Induction coils & snapped conduits at crown break' },
  { name: 'Faint Spark Dim', hex: '#14B8A6', role: 'Soft trailing pixel behind crack spark' },
  { name: 'Teal Spark Glow', hex: '#2EE6D0', role: 'Crawling crack spark & Frame 5 broken-edge blink' },
];

// Continuous crack pixel path crawling up the left broken arch's recessed seam from Frame 1 to Frame 8
const CRACK_CRAWL_PATH: Array<[number, number]> = [
  [36, 94],
  [34, 89],
  [33, 83],
  [32, 77],
  [32, 71],
  [32, 65],
  [33, 59],
  [34, 53],
  [36, 48],
  [38, 43],
  [41, 38],
  [44, 34],
  [47, 30],
  [51, 27],
  [55, 25],
  [58, 24],
];

// Secondary subtle hairline fracture on towering right arch
const RIGHT_CRACK_PIXELS: Array<[number, number]> = [
  [85, 86],
  [86, 81],
  [87, 76],
  [88, 71],
];

/**
 * Evaluates foreshortened 3/4 West-Facing ellipse coordinates.
 * Turns the monumental circular gateway LEFT (West) to face the hex board while preserving
 * the dramatic sweeping crescent height of the reference monument!
 */
function westFacingRingPolar(
  x: number,
  y: number,
  cx: number,
  cy: number,
  xSquash = 0.72
): { r: number; ang: number; dx: number; dy: number } {
  const rawDx = x - cx;
  const rawDy = y - cy;
  const dx = rawDx / xSquash;
  const dy = rawDy + rawDx * 0.1;
  return {
    r: Math.hypot(dx, dy),
    ang: Math.atan2(dy, dx),
    dx,
    dy,
  };
}

function buildImposingPortalBase25D(): PixelGrid {
  const g = new PixelGrid(PORTAL_FRAME_SIZE, PORTAL_FRAME_SIZE);

  const groundY = 109;
  const frontCx = 59;
  const frontCy = 70;
  const backCx = 71;
  const backCy = 67;

  // 0. Soft outline-free contact blast shadow + West-facing threshold causeway toward hex board
  g.rect(10, groundY - 8, 108, 11, PORTAL_PAL.scorchDark);
  g.rect(6, groundY - 4, 116, 6, PORTAL_PAL.tealGround);

  // West-facing stepped arrival threshold ramp extending LEFT toward col 8 hexes (x = 12..54)
  for (let y = groundY - 10; y <= groundY - 2; y++) {
    const t = (y - (groundY - 10)) / 8;
    const x0 = Math.round(22 - t * 9);
    const x1 = 54;
    for (let x = x0; x <= x1; x++) {
      let col: ColorRGBA = PORTAL_PAL.shellMid;
      if (y === groundY - 10) col = PORTAL_PAL.shellHi;
      else if (x <= x0 + 3) col = PORTAL_PAL.shellLit;
      else if (y >= groundY - 3) col = PORTAL_PAL.shellDark;
      g.set(x, y, col);
    }
  }
  for (const sx of [21, 31, 41]) {
    g.rect(sx, groundY - 9, 1, 6, PORTAL_PAL.shellDark);
  }

  // 1. Dead dark navy-gray portal interior (#16142A, ZERO swirl) & deep inner tunnel sleeve
  for (let y = 16; y <= groundY - 4; y++) {
    for (let x = 28; x <= 104; x++) {
      const f = westFacingRingPolar(x, y, frontCx, frontCy);
      const b = westFacingRingPolar(x, y, backCx, backCy);
      // Open top crown breach between the two split arches
      const inCrownBreach = f.ang > -1.72 && f.ang < -1.16 && y < 44;
      if (inCrownBreach) continue;

      if (f.r < 36.5 && b.r < 42.0) {
        const isInnerWall = b.r > 30.5 || f.dx > 9 || y >= groundY - 12;
        g.set(x, y, isInnerWall ? PORTAL_PAL.deadSlate : PORTAL_PAL.deadNavy);
      }
    }
  }

  // 2. Tilted Secondary Broken Outer Crescent Arch on Lower-Left Flank (from reference image!)
  for (let y = 66; y <= groundY - 3; y++) {
    for (let x = 11; x <= 44; x++) {
      const p = westFacingRingPolar(x, y, 42, 89, 0.78);
      if (p.ang < -3.05 || p.ang > -1.78) continue;
      const rib = Math.cos(p.ang * 10) > 0.65 ? 2.2 : 0;
      if (p.r >= 20 && p.r <= 31 + rib) {
        let col: ColorRGBA = PORTAL_PAL.shellMid;
        if (p.r > 28) col = PORTAL_PAL.shellHi;
        else if (p.r < 23) col = PORTAL_PAL.shellDark;
        if (Math.abs(Math.sin(p.ang * 8)) < 0.08) col = PORTAL_PAL.scorchDark;
        g.set(x, y, col);
      }
    }
  }

  // 3. Diagonal Conduit Turret-Spire jutting up-right on the East Flank (from reference image!)
  for (let i = 0; i <= 36; i++) {
    const sx = Math.round(93 + i * 0.42);
    const sy = Math.round(86 - i * 1.15);
    const halfW = i > 30 ? 4 : i > 26 ? 6 : 5;
    g.rect(sx - halfW, sy, halfW * 2, 3, PORTAL_PAL.shellMid);
    g.rect(sx - halfW, sy, halfW, 2, PORTAL_PAL.shellHi);
    g.rect(sx + halfW - 2, sy, 2, 3, PORTAL_PAL.shellDark);
    if (i % 9 === 0) {
      g.rect(sx - halfW - 1, sy, halfW * 2 + 2, 2, PORTAL_PAL.shellLit);
    }
  }
  g.rect(105, 42, 7, 3, PORTAL_PAL.shellRim);
  g.rect(106, 45, 5, 2, PORTAL_PAL.copperLit);

  // 4. MONUMENTAL 2.5D SPLIT DOUBLE-ARCH GATEWAY (Shorter Left Arch + Taller Towering Right Arch)
  // Pass A (pass=0): Extruded back-east masonry shell & deep inner arch depth sleeve
  // Pass B (pass=1): West-facing front stone-and-metal armor face with notched radial ribs & dormant channels
  for (let pass = 0; pass < 2; pass++) {
    const isFront = pass === 1;
    const ox = isFront ? frontCx : backCx;
    const oy = isFront ? frontCy : backCy;

    for (let y = 6; y <= groundY - 3; y++) {
      for (let x = 18; x <= 114; x++) {
        const { r, ang, dx, dy } = westFacingRingPolar(x, y, ox, oy);
        if (y > groundY - 3) continue;

        // Determine left broken arch vs taller overhanging right broken arch
        // Gap runs cleanly at the top crown between ang = -1.68 and ang = -1.24!
        const isLeftArch = ang <= -1.68 || ang > 2.35;
        const isRightArch = ang >= -1.24 && ang <= 0.72;
        if (!isLeftArch && !isRightArch) continue;

        // Taller looming right arch (outerR + 6, shifted higher!) vs shorter broken left arch
        const baseInner = isRightArch ? 34.5 : 33.5;
        const collarRib = Math.cos(ang * 9) > 0.68 ? 4.2 : 0;
        const baseOuter = (isRightArch ? 53.5 : 48.0) + collarRib;

        // Jagged fractured top tips around the crown breach
        const breakJitter = ((x * 7 + y * 5) % 5) * 0.03;
        if (isLeftArch && ang > -1.72 + breakJitter && ang < -1.58) continue;
        if (isRightArch && ang < -1.20 - breakJitter && ang > -1.32) continue;

        if (r >= baseInner && r <= baseOuter) {
          if (!isFront) {
            let col: ColorRGBA = PORTAL_PAL.shellDark;
            if (dy < -24 && r > baseOuter - 5) col = PORTAL_PAL.shellMid;
            else if (r < baseInner + 5.5 && dx > -6) col = PORTAL_PAL.shellMid; // West-visible inner barrel!
            g.set(x, y, col);
            continue;
          }

          let col: ColorRGBA = PORTAL_PAL.shellLit;
          if (r > baseOuter - 3.5 && dx < 10 && dy < 12) {
            col = PORTAL_PAL.shellRim;
          } else if (dy < -14 && dx < 16) {
            col = PORTAL_PAL.shellHi;
          } else if (dx > 18 || dy > 16) {
            col = PORTAL_PAL.shellMid;
          } else if (r < baseInner + 3.0) {
            col = PORTAL_PAL.shellHi;
          }

          // Stepped masonry block joint seams
          if (Math.abs(Math.sin(ang * 7)) < 0.068) {
            col = PORTAL_PAL.shellDark;
          }
          // Recessed dormant circumferential energy conduit channel (switched off!)
          if (r > baseInner + 6.5 && r < baseInner + 8.3) {
            col = PORTAL_PAL.scorchDark;
          }
          // Radial dormant branch grooves at block ribs
          if (Math.abs(Math.sin(ang * 7 - 0.35)) < 0.035 && r > baseInner + 3 && r < baseOuter - 3) {
            col = PORTAL_PAL.scorchDark;
          }

          g.set(x, y, col);
        }
      }
    }
  }

  // 5. Jagged Broken Teeth, Exposed Steel & Snapped Conduits at Top Crown Breach (from reference!)
  // Left arch fractured crown cap (x = 46..58, y = 20..30)
  g.rect(47, 21, 9, 7, PORTAL_PAL.shellHi);
  g.rect(49, 20, 6, 3, PORTAL_PAL.shellRim);
  g.rect(54, 24, 5, 4, PORTAL_PAL.shellDark);
  g.rect(57, 25, 3, 2, PORTAL_PAL.sawSteel);
  g.set(59, 25, PORTAL_PAL.copperLit);

  // Towering right arch overhanging crown + jagged inward-pointing teeth (x = 64..78, y = 10..34)
  g.rect(65, 11, 10, 12, PORTAL_PAL.shellHi);
  g.rect(65, 11, 6, 4, PORTAL_PAL.shellRim);
  g.rect(63, 18, 5, 6, PORTAL_PAL.shellDark);
  // Jagged inward broken steel prongs hanging into the crown breach (reference signature!)
  for (const [tx, ty, tw, th] of [
    [61, 17, 4, 3],
    [60, 23, 5, 3],
    [62, 29, 4, 3],
  ]) {
    g.rect(tx, ty, tw, th, PORTAL_PAL.sawSteel);
    g.rect(tx, ty, tw - 1, 1, PORTAL_PAL.shellRim);
  }
  g.rect(65, 19, 3, 2, PORTAL_PAL.copperMid);
  g.set(64, 20, PORTAL_PAL.copperLit);
  g.set(63, 20, PORTAL_PAL.copperLit);

  // 6. Heavy 2.5D Stepped Anchor Buttresses with Z4P Copper Coils & Sunken Terrain Mounds
  // Left/SW anchor buttress (x = 24..46, y = 78..106)
  g.rect(24, 78, 22, 5, PORTAL_PAL.shellHi);
  g.rect(24, 78, 13, 2, PORTAL_PAL.shellRim);
  g.rect(24, 83, 22, 23, PORTAL_PAL.shellLit);
  g.rect(40, 83, 6, 23, PORTAL_PAL.shellDark);
  g.rect(27, 87, 9, 6, PORTAL_PAL.copperMid);
  g.rect(27, 87, 9, 2, PORTAL_PAL.copperLit);
  g.rect(28, 97, 8, 4, PORTAL_PAL.deadNavy);

  // Right/SE anchor buttress (x = 74..102, y = 74..106)
  g.rect(74, 74, 27, 5, PORTAL_PAL.shellHi);
  g.rect(74, 74, 15, 2, PORTAL_PAL.shellRim);
  g.rect(74, 79, 27, 27, PORTAL_PAL.shellMid);
  g.rect(93, 79, 8, 27, PORTAL_PAL.shellDark);
  g.rect(78, 84, 11, 6, PORTAL_PAL.copperMid);
  g.rect(78, 84, 11, 2, PORTAL_PAL.copperLit);
  g.rect(79, 95, 10, 4, PORTAL_PAL.deadNavy);

  // 7. Sunken Collapsed Arch Blocks & Broken Curved Hull Rib in Pit Floor
  g.rect(48, 99, 32, 7, PORTAL_PAL.shellDark);
  g.rect(56, 95, 12, 3, PORTAL_PAL.shellHi);
  g.rect(56, 98, 12, 6, PORTAL_PAL.shellLit);
  g.rect(64, 98, 4, 6, PORTAL_PAL.shellDark);
  g.rect(70, 97, 8, 3, PORTAL_PAL.sawSteel);
  g.rect(70, 100, 8, 4, PORTAL_PAL.shellMid);

  // 8. Scorch Blast Marks & Dark Teal Moss Creeping Up Sunken Base & Berms
  for (const [sx, sy, sw, sh] of [
    [54, 22, 7, 4],
    [19, 98, 11, 6],
    [91, 97, 13, 6],
    [47, 101, 14, 5],
  ]) {
    g.rect(sx, sy, sw, sh, PORTAL_PAL.scorchDark);
  }
  for (const [mx, my, mw, mh] of [
    [13, 100, 14, 7],
    [25, 98, 11, 7],
    [47, 102, 12, 5],
    [76, 102, 13, 5],
    [94, 98, 14, 8],
    [68, 12, 5, 2],
    [49, 21, 4, 2],
  ]) {
    g.rect(mx, my, mw, mh, PORTAL_PAL.tealMoss);
  }

  // 9. Flat Embedded Dark Teal Ground Skirt (#1F3A40) — NO outer outline so it merges cleanly into terrain
  g.rect(9, groundY - 3, 108, 4, PORTAL_PAL.tealGround);
  for (let x = 14; x <= 112; x += 7) {
    g.rect(x, groundY - 3, 3, 1, PORTAL_PAL.tealMoss);
  }
  g.rect(14, groundY + 1, 98, 1, PORTAL_PAL.tealGround);

  // 10. Carve dark hairline fracture crack along left arch for crawling spark
  for (const [cxp, cyp] of CRACK_CRAWL_PATH) {
    g.set(cxp, cyp, PORTAL_PAL.scorchDark);
  }
  for (const [cxp, cyp] of RIGHT_CRACK_PIXELS) {
    g.set(cxp, cyp, PORTAL_PAL.scorchDark);
  }

  return g;
}

let cachedPortalBase: PixelGrid | null = null;
function getStaticPortalBase(): PixelGrid {
  if (!cachedPortalBase) {
    cachedPortalBase = buildImposingPortalBase25D();
  }
  return cachedPortalBase;
}

/**
 * Draws a single frame (0..7) of the Dormant Loop Half-Broken Time Portal.
 * - Identical static 128×128 2.5D monument across all 8 frames (no outer outline)
 * - Faint teal spark crawls up the left arch crack from Frame 1 (idx 0) to Frame 8 (idx 7)
 * - Tiny blink of teal light at the jagged crown broken edge ONLY on Frame 5 (idx 4)
 */
export function drawTimePortalFrameGrid(frameIdx: number): PixelGrid {
  const f = ((frameIdx % PORTAL_FRAMES) + PORTAL_FRAMES) % PORTAL_FRAMES;
  const base = getStaticPortalBase();
  const g = new PixelGrid(PORTAL_FRAME_SIZE, PORTAL_FRAME_SIZE);
  g.data.set(base.data);

  // 1. Faint teal spark crawling along crack path from Frame 1 to Frame 8
  const sparkHeadIdx = f * 2 + 1;
  const sparkTailIdx = sparkHeadIdx - 1;
  const tailPt = CRACK_CRAWL_PATH[sparkTailIdx];
  const headPt = CRACK_CRAWL_PATH[sparkHeadIdx];
  if (tailPt) g.set(tailPt[0], tailPt[1], PORTAL_PAL.tealSparkDim);
  if (headPt) g.set(headPt[0], headPt[1], PORTAL_PAL.tealSpark);

  // Synchronized subtle right arch hairline pulse
  const rightIdx = Math.floor(f / 2) % RIGHT_CRACK_PIXELS.length;
  const rPt = RIGHT_CRACK_PIXELS[rightIdx];
  g.set(rPt[0], rPt[1], f % 2 === 0 ? PORTAL_PAL.tealSparkDim : PORTAL_PAL.tealSpark);

  // 2. Tiny blink of teal light at the jagged upper broken edge strictly on Frame 5 (f === 4)
  if (f === 4) {
    g.set(62, 20, PORTAL_PAL.tealSparkDim);
    g.set(63, 20, PORTAL_PAL.tealSpark);
    g.set(63, 19, PORTAL_PAL.tealSparkDim);
    g.set(64, 20, PORTAL_PAL.tealSparkDim);
  }

  return g;
}

export function drawTimePortalFrameCanvas(frameIdx: number): HTMLCanvasElement {
  return drawTimePortalFrameGrid(frameIdx).toCanvas();
}

export const TIME_PORTAL_FRAMES: EnvTileDef[] = Array.from({ length: PORTAL_FRAMES }, (_, idx) => {
  const num = idx + 1;
  return {
    id: `time_portal_f0${num}`,
    index: num,
    row: 0,
    col: idx,
    sheetX: idx * PORTAL_FRAME_SIZE,
    sheetY: 0,
    width: PORTAL_FRAME_SIZE,
    height: PORTAL_FRAME_SIZE,
    group: idx === 4 ? 'edge' : 'plain',
    groupLabel: 'Row 1 · Monumental Broken Double-Arch Time Portal Dormant Loop (Frames 1–8)',
    name: `0${num} · Time Portal Frame ${num}/8${idx === 4 ? ' (Broken-Edge Blink)' : ''}`,
    shortLabel: `Frame ${num}${idx === 4 ? ' ★' : ''}`,
    ashRatio: 0,
    accentHex: idx === 4 ? '#2EE6D0' : '#4F8FA3',
    description:
      idx === 4
        ? 'Frame 5/8: Monumental 128×128 West-facing split double-arch portal — crawling teal spark nears the crown break while a tiny teal blink pulses once at the jagged broken edge.'
        : `Frame ${num}/8: Monumental 128×128 outline-free broken double-arch Time Portal half sunken into #1F3A40 crash earth with dead interior and faint crawling crack spark.`,
    drawFn: () => drawTimePortalFrameCanvas(idx),
  };
});

export function buildTimePortalSheetGrid(bgMode: EnvSheetBgMode = 'black'): PixelGrid {
  const sheet = new PixelGrid(PORTAL_SHEET_W, PORTAL_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(PORTAL_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (let idx = 0; idx < PORTAL_FRAMES; idx++) {
    const pg = drawTimePortalFrameGrid(idx);
    const ox = idx * PORTAL_FRAME_SIZE;
    for (let y = 0; y < PORTAL_FRAME_SIZE; y++) {
      for (let x = 0; x < PORTAL_FRAME_SIZE; x++) {
        const i = (y * PORTAL_FRAME_SIZE + x) * 4;
        if (pg.data[i + 3] === 0) continue;
        sheet.set(ox + x, y, [pg.data[i], pg.data[i + 1], pg.data[i + 2], pg.data[i + 3]]);
      }
    }
  }
  return sheet;
}

export function makeTimePortalSheet(bgMode: EnvSheetBgMode = 'black'): HTMLCanvasElement {
  return buildTimePortalSheetGrid(bgMode).toCanvas();
}

export function buildTimePortalMetadata() {
  return {
    pack: 'MAGIC & MACHINES — Monumental Half-Broken Time Portal Sprite Sheet (Dormant Loop · 8×1)',
    version: '4.0.0',
    object: 'Monumental 2.5D Shattered Double-Arch Time Portal (Switched Off / Dormant, Outline-Free)',
    animation: {
      loopType: 'seamless dormant loop',
      frames: PORTAL_FRAMES,
      layout: '8x1 single row left-to-right',
      fpsRecommended: 6,
      crackSparkCrawl: 'Frames 1 -> 8 monotonic path along left broken arch crack',
      brokenEdgeBlinkFrame: 5,
      interiorState: 'dead dark navy-gray (#16142A), zero swirl',
    },
    style: {
      projection: '2.5D 3/4 oblique facing West toward the hex board (shattered double-arch silhouette)',
      outlines: 'none — integrated directly into #1F3A40 crash earth via contact AO shadows',
      chassisHex: ['#16313E', '#234C5D', '#32677C', '#4F8FA3', '#73B7C4'],
      copperAndSteelHex: ['#92400E', '#D97706', '#64748B'],
      mossAndGroundHex: ['#1F3A40', '#264A4B', '#16272C'],
      tealSparkHex: ['#14B8A6', '#2EE6D0'],
      units: 'none',
      text: 'none',
      maxColors: 16,
      paletteCount: PORTAL_PALETTE_SWATCHES.length,
    },
    sheet: {
      width: PORTAL_SHEET_W,
      height: PORTAL_SHEET_H,
      layout: `${PORTAL_COLS}x${PORTAL_ROWS}`,
      cellSize: { width: PORTAL_FRAME_SIZE, height: PORTAL_FRAME_SIZE },
      margin: 0,
      gap: 0,
      backgroundHex: '#000000',
    },
    frames: TIME_PORTAL_FRAMES.map((f) => ({
      index: f.index,
      id: f.id,
      name: f.name,
      x: f.sheetX,
      y: f.sheetY,
      width: f.width,
      height: f.height,
    })),
  };
}
