/**
 * Procedural Pixel Art Game UI Discard Overlays (216 × 56)
 *
 * Strictly flat, front-facing, chunky square-pixel art:
 * - Zero gradients, zero blur, zero anti-aliasing, zero text
 * - Dark navy outline (#1B1830), NEVER pure black on assets
 * - Strictly <= 16 total sheet colors per faction across ALL 3 states (Normal, Hover, Refund)
 * - Dimensions: 216 × 56 native per state (matches full bench strip footprint);
 *   3-in-a-row sheet: 680 × 72 (8px margins & 8px gaps)
 * - Two factions matching their respective bench tab:
 *   1. 'humanity' — Flat dark red tinted panel (#4A1A2A, mostly opaque in alpha export),
 *      thin red-orange border, corner studs, cute wooden barrel trash bin with handle,
 *      hinged lid (slightly open -> fully open), crumpled paper & sparkles:
 *        Normal | Hover (brighter panel, lid open, red glow) | Refund (gold glow, sparkles, lid open)
 *   2. 'machines' — Flat dark steel-blue panel (#22303C, mostly opaque in alpha export),
 *      red-orange border & rivets, cute metal scrap bin with hinged lid, bolts & sparks:
 *        Normal | Hover (brighter panel, lid open, red glow) | Refund (teal glow, sparkles, lid open)
 */

import { BenchFaction, BenchSwatch } from './gameUiBench';
import { ColorRGBA, PixelGrid, hex } from './pixel';
import { UiSheetBgMode } from './gameUiSprites';

export const UI_DISCARD_W = 216;
export const UI_DISCARD_H = 56;
export const UI_DISCARD_SHEET_MARGIN = 8;
export const UI_DISCARD_SHEET_GAP_X = 8;
export const UI_DISCARD_SHEET_W =
  UI_DISCARD_W * 3 + UI_DISCARD_SHEET_GAP_X * 2 + UI_DISCARD_SHEET_MARGIN * 2; // 680px
export const UI_DISCARD_SHEET_H = UI_DISCARD_H + UI_DISCARD_SHEET_MARGIN * 2; // 72px

export type DiscardState = 'normal' | 'hover' | 'refund';
export type DiscardSheetFilter = 'row' | DiscardState;

export interface GameUiDiscardStateDef {
  faction: BenchFaction;
  state: DiscardState;
  key: string;
  index: number; // 1..3
  name: string;
  shortLabel: string;
  sheetX: number;
  sheetY: number;
  width: number;
  height: number;
  accentHex: string;
  summary: string;
  details: string;
  drawFn: (bgMode?: UiSheetBgMode) => HTMLCanvasElement;
}

function drawPixelSparkle(
  g: PixelGrid,
  cx: number,
  cy: number,
  coreCol: ColorRGBA,
  rayCol: ColorRGBA,
  radius: 1 | 2 = 2
): void {
  g.set(cx, cy, coreCol);
  g.set(cx - 1, cy, rayCol);
  g.set(cx + 1, cy, rayCol);
  g.set(cx, cy - 1, rayCol);
  g.set(cx, cy + 1, rayCol);
  if (radius === 2) {
    g.set(cx - 2, cy, rayCol);
    g.set(cx + 2, cy, rayCol);
    g.set(cx, cy - 2, rayCol);
    g.set(cx, cy + 2, rayCol);
  }
}

function drawCrumpledPaper(
  g: PixelGrid,
  ox: number,
  oy: number,
  outlineCol: ColorRGBA,
  lightCol: ColorRGBA,
  foldCol: ColorRGBA
): void {
  // 5x5 lumpy crumpled paper wad
  g.rect(ox + 1, oy, 3, 5, outlineCol);
  g.rect(ox, oy + 1, 5, 3, outlineCol);
  g.rect(ox + 1, oy + 1, 3, 3, lightCol);
  g.set(ox + 2, oy + 2, foldCol);
  g.set(ox + 3, oy + 3, foldCol);
}

function drawScrapBolt(
  g: PixelGrid,
  ox: number,
  oy: number,
  outlineCol: ColorRGBA,
  bodyCol: ColorRGBA,
  shineCol: ColorRGBA
): void {
  // Cute 5x5 T-shaped hex bolt
  g.rect(ox, oy, 5, 3, outlineCol);
  g.rect(ox + 1, oy + 2, 3, 3, outlineCol);
  g.rect(ox + 1, oy + 1, 3, 1, shineCol);
  g.rect(ox + 2, oy + 2, 1, 2, bodyCol);
}

/* ============================================================================
 *  HUMANITY DISCARD PALETTE (15 flat asset colors + #000000 black bg = 16 max!)
 * ============================================================================ */

export const HUMANITY_DISCARD_PAL = {
  outline: hex('#1B1830'),        // 1. Dark navy outline
  abyss: hex('#14102A'),          // 2. Open barrel cavity depth
  panelNormal: hex('#4A1A2A'),    // 3. Flat dark red tinted panel (#4A1A2A)
  panelHover: hex('#682438'),     // 4. Brighter red panel for hover
  borderRedOrange: hex('#E85A38'),// 5. Thin red-orange border & outer hover halo
  glowRed: hex('#FF2A3A'),        // 6. Red glow aura & hover border
  glowPink: hex('#FF857A'),       // 7. Bright red-orange glint & hover sparkle
  woodDark: hex('#52352A'),       // 8. Dark barrel shadow stave
  woodMid: hex('#7C523D'),        // 9. Barrel timber midtone
  woodLight: hex('#AD7956'),      // 10. Barrel highlight plank & lid rim
  ironDark: hex('#4E4A68'),       // 11. Barrel iron hoops & stud shadow
  ironLight: hex('#8A84A8'),      // 12. Iron handle, hoop glint & paper fold
  paperCream: hex('#F4E4C8'),     // 13. Crumpled paper & sparkle center
  goldMid: hex('#E6A440'),        // 14. Refund gold halo & border
  goldBright: hex('#FFE270'),     // 15. Bright gold refund glow & sparkles
  sheetBlack: hex('#000000'),     // 16. Pure black sheet background ONLY
} as const;

export const HUMANITY_DISCARD_SWATCHES: BenchSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Bin outlines & barrel staves' },
  { name: 'Bin Cavity', hex: '#14102A', role: 'Deep barrel interior' },
  { name: 'Tint Crimson', hex: '#4A1A2A', role: 'Normal & refund panel (#4A1A2A)' },
  { name: 'Hover Crimson', hex: '#682438', role: 'Brighter hover panel' },
  { name: 'Border Ember', hex: '#E85A38', role: 'Red-orange border & outer glow' },
  { name: 'Alert Red', hex: '#FF2A3A', role: 'Hover red glow & border' },
  { name: 'Spark Salmon', hex: '#FF857A', role: 'Hover glints & edge highlight' },
  { name: 'Barrel Shade', hex: '#52352A', role: 'Right barrel shadow stave' },
  { name: 'Barrel Timber', hex: '#7C523D', role: 'Wooden barrel body' },
  { name: 'Stave Highlight', hex: '#AD7956', role: 'Left wood stave & lid rim' },
  { name: 'Iron Band', hex: '#4E4A68', role: 'Barrel hoops & corner studs' },
  { name: 'Iron Shine', hex: '#8A84A8', role: 'Lid handle, rivets & fold' },
  { name: 'Paper Cream', hex: '#F4E4C8', role: 'Crumpled paper & star cores' },
  { name: 'Refund Amber', hex: '#E6A440', role: 'Refund gold border & outer halo' },
  { name: 'Refund Gold', hex: '#FFE270', role: 'Refund gold glow & sparkles' },
];

function drawHumanityDiscardGrid(state: DiscardState, mostlyOpaqueAlpha: boolean): PixelGrid {
  const g = new PixelGrid(UI_DISCARD_W, UI_DISCARD_H);
  const P = HUMANITY_DISCARD_PAL;
  const panelAlpha = mostlyOpaqueAlpha ? 232 : 255;

  const baseFill = state === 'hover' ? P.panelHover : P.panelNormal;
  const fillCol: ColorRGBA = [baseFill[0], baseFill[1], baseFill[2], panelAlpha];
  const borderCol =
    state === 'hover' ? P.glowRed : state === 'refund' ? P.goldMid : P.borderRedOrange;
  const borderHi =
    state === 'hover' ? P.glowPink : state === 'refund' ? P.goldBright : P.borderRedOrange;

  // 1. Panel silhouette + thin border + mostly-opaque tinted body
  g.rect(0, 0, UI_DISCARD_W, UI_DISCARD_H, P.outline);
  g.rect(1, 1, UI_DISCARD_W - 2, UI_DISCARD_H - 2, borderCol);
  g.rect(2, 1, UI_DISCARD_W - 4, 1, borderHi); // Crisp top border edge highlight
  g.rect(2, 2, UI_DISCARD_W - 4, UI_DISCARD_H - 4, fillCol);

  // Subtle dashed inner rim glow on hover & refund
  if (state !== 'normal') {
    const innerRimCol = state === 'hover' ? P.borderRedOrange : P.goldMid;
    for (let x = 10; x < UI_DISCARD_W - 10; x += 6) {
      g.rect(x, 2, 3, 1, innerRimCol);
      g.rect(x, UI_DISCARD_H - 3, 3, 1, innerRimCol);
    }
  }

  // Stepped flat-pixel glow halo behind center barrel for Hover (red) & Refund (gold)
  const cx = 108;
  const cy = 28;
  if (state === 'hover') {
    g.ellipse(cx, cy + 1, 31, 20, P.borderRedOrange);
    g.ellipse(cx, cy + 1, 22, 15, P.glowRed);
    g.ellipse(cx, cy - 2, 14, 10, P.glowPink);
  } else if (state === 'refund') {
    g.ellipse(cx, cy, 32, 21, P.goldMid);
    g.ellipse(cx, cy - 1, 23, 16, P.goldBright);
    g.ellipse(cx, cy - 3, 14, 10, P.paperCream);
  }

  // Chamfered 1px outer corners
  for (const [x0, y0] of [
    [0, 0],
    [UI_DISCARD_W - 1, 0],
    [0, UI_DISCARD_H - 1],
    [UI_DISCARD_W - 1, UI_DISCARD_H - 1],
  ] as const) {
    g.set(x0, y0, [0, 0, 0, 0]);
  }
  g.set(1, 1, P.outline);
  g.set(UI_DISCARD_W - 2, 1, P.outline);
  g.set(1, UI_DISCARD_H - 2, P.outline);
  g.set(UI_DISCARD_W - 2, UI_DISCARD_H - 2, P.outline);

  // 2. Small corner studs (4x4 outlined 2x2 studs at all 4 corners)
  const studBody =
    state === 'hover' ? P.borderRedOrange : state === 'refund' ? P.goldMid : P.ironDark;
  const studShine =
    state === 'hover' ? P.glowPink : state === 'refund' ? P.goldBright : P.ironLight;
  for (const [sx, sy] of [
    [4, 4],
    [UI_DISCARD_W - 8, 4],
    [4, UI_DISCARD_H - 8],
    [UI_DISCARD_W - 8, UI_DISCARD_H - 8],
  ] as const) {
    g.rect(sx, sy, 4, 4, P.outline);
    g.rect(sx + 1, sy + 1, 2, 2, studBody);
    g.set(sx + 1, sy + 1, studShine);
  }

  // Side accent pips to visually span the whole 216px bench cleanly
  for (const ax of [36, 72, 144, 180]) {
    g.set(ax, 3, borderCol);
    g.set(ax, UI_DISCARD_H - 4, borderCol);
  }

  // 3. Cute Wooden Barrel Trash Can in Center (cx = 108, y = 25..48)
  // Soft ground shadow oval under barrel
  g.ellipse(cx, 48, 12, 2.2, P.outline);

  // Side handles at barrel waist (y = 35..38)
  g.rect(cx - 14, 35, 3, 4, P.outline);
  g.rect(cx - 13, 36, 1, 2, P.ironLight);
  g.rect(cx + 12, 35, 3, 4, P.outline);
  g.rect(cx + 13, 36, 1, 2, P.ironDark);

  // Barrel wooden body (chubby curve from y = 25 to y = 48)
  for (let y = 25; y <= 48; y++) {
    const t = (y - 25) / 23;
    const hw = Math.round(10 + 2 * Math.sin(t * Math.PI));
    g.rect(cx - hw, y, hw * 2 + 1, 1, P.outline);
    if (y >= 26 && y <= 47) {
      for (let x = cx - hw + 1; x <= cx + hw - 1; x++) {
        if (x === cx - 4 || x === cx + 4) {
          g.set(x, y, P.outline); // Vertical plank stave groove
        } else if (x < cx - 4) {
          g.set(x, y, P.woodLight);
        } else if (x < cx + 4) {
          g.set(x, y, P.woodMid);
        } else {
          g.set(x, y, P.woodDark);
        }
      }
    }
  }

  // Two horizontal iron barrel hoops (y = 30..32 and y = 42..44)
  for (const hy of [30, 42]) {
    const hw = Math.round(10 + 2 * Math.sin(((hy + 1 - 25) / 23) * Math.PI));
    g.rect(cx - hw, hy, hw * 2 + 1, 3, P.outline);
    for (let x = cx - hw + 1; x <= cx + hw - 1; x++) {
      g.set(x, hy + 1, x < cx + 1 ? P.ironLight : P.ironDark);
    }
    g.set(cx - hw + 3, hy + 1, P.paperCream);
    g.set(cx + hw - 3, hy + 1, P.ironLight);
  }

  // Open barrel mouth oval (y = 22..27)
  g.ellipse(cx, 25, 10.5, 3.0, P.outline);
  g.ellipse(cx, 25, 8.8, 1.9, P.abyss);
  // Warm front rim edge
  g.rect(cx - 8, 27, 17, 1, P.woodLight);
  g.rect(cx - 8, 28, 17, 1, P.outline);

  // Subtle glow pool inside barrel mouth on Hover / Refund
  if (state === 'hover') {
    g.rect(cx - 6, 24, 13, 2, P.glowRed);
    g.rect(cx - 4, 24, 9, 1, P.glowPink);
  } else if (state === 'refund') {
    g.rect(cx - 6, 24, 13, 2, P.goldMid);
    g.rect(cx - 4, 24, 9, 1, P.goldBright);
  }

  // 4. Crumpled paper coming out of the bin
  if (state === 'normal') {
    drawCrumpledPaper(g, cx + 2, 20, P.outline, P.paperCream, P.ironLight);
  } else {
    drawCrumpledPaper(g, cx + 3, 18, P.outline, P.paperCream, P.ironLight);
    // Tiny second paper scrap peeking on left
    g.rect(cx - 5, 20, 4, 4, P.outline);
    g.rect(cx - 4, 21, 2, 2, P.paperCream);
    g.set(cx - 3, 22, P.ironLight);
  }

  // 5. Hinged Wooden Barrel Lid + Top Handle
  if (state === 'normal') {
    // Slightly open lid tilted ~18 deg up on the right, hinged left at (cx-10, 24)
    for (let i = 0; i <= 20; i++) {
      const lx = cx - 10 + i;
      const ly = Math.round(23 - i * 0.28);
      g.rect(lx, ly - 1, 1, 4, P.outline);
      g.set(lx, ly, i < 12 ? P.woodLight : P.woodMid);
      g.set(lx, ly + 1, i === 0 || i === 20 ? P.ironDark : P.woodDark);
    }
    // Cute arch handle on top of tilted lid
    g.rect(cx - 3, 14, 7, 4, P.outline);
    g.rect(cx - 2, 15, 5, 1, P.ironLight);
    g.rect(cx - 2, 16, 5, 2, P.woodLight);
  } else {
    // Fully open lid swung steeply up-left from hinge (cx-10, 24) to (cx-17, 7)
    for (let step = 0; step <= 17; step++) {
      const lx = Math.round(cx - 10 - step * 0.42);
      const ly = 24 - step;
      g.rect(lx - 2, ly, 5, 1, P.outline);
      g.set(lx - 1, ly, P.woodDark);
      g.set(lx, ly, step === 2 || step === 15 ? P.ironDark : P.woodMid);
      g.set(lx + 1, ly, P.woodLight);
    }
    // Cute lid handle on outer left face of open lid
    g.rect(cx - 17, 13, 3, 6, P.outline);
    g.rect(cx - 16, 14, 1, 4, P.ironLight);
    // Hinge knuckle at left rim
    g.rect(cx - 11, 23, 3, 3, P.outline);
    g.set(cx - 10, 24, P.ironLight);
  }

  // 6. Sparkles coming out of the bin (state-themed)
  if (state === 'normal') {
    drawPixelSparkle(g, cx + 8, 12, P.paperCream, P.goldBright, 1);
    drawPixelSparkle(g, cx - 2, 10, P.paperCream, P.borderRedOrange, 1);
    g.set(cx + 14, 16, P.goldBright);
  } else if (state === 'hover') {
    drawPixelSparkle(g, cx + 1, 10, P.paperCream, P.glowPink, 2);
    drawPixelSparkle(g, cx + 11, 13, P.glowPink, P.glowRed, 1);
    drawPixelSparkle(g, cx - 6, 14, P.glowPink, P.borderRedOrange, 1);
    g.set(cx + 18, 19, P.glowPink);
    g.set(cx - 14, 29, P.glowRed);
    g.set(cx + 22, 31, P.glowRed);
  } else {
    // Refund gold glow sparkles bursting outward
    drawPixelSparkle(g, cx + 1, 9, P.paperCream, P.goldBright, 2);
    drawPixelSparkle(g, cx + 12, 13, P.paperCream, P.goldBright, 2);
    drawPixelSparkle(g, cx - 6, 14, P.paperCream, P.goldMid, 1);
    drawPixelSparkle(g, cx + 22, 22, P.goldBright, P.goldMid, 1);
    drawPixelSparkle(g, cx - 22, 22, P.goldBright, P.goldMid, 1);
    g.set(cx + 30, 14, P.goldBright);
    g.set(cx - 30, 15, P.goldBright);
    g.set(cx + 36, 36, P.goldMid);
    g.set(cx - 36, 35, P.goldMid);
  }

  return g;
}

/* ============================================================================
 *  MACHINES DISCARD PALETTE (15 flat asset colors + #000000 black bg = 16 max!)
 * ============================================================================ */

export const MACHINES_DISCARD_PAL = {
  outline: hex('#1B1830'),        // 1. Dark navy outline
  abyss: hex('#14102A'),          // 2. Deep scrap bin interior
  panelNormal: hex('#22303C'),    // 3. Flat dark steel-blue panel (#22303C)
  panelHover: hex('#2F4454'),     // 4. Brighter steel-blue hover panel
  borderRedOrange: hex('#E85A38'),// 5. Red-orange border & outer hover halo
  glowRed: hex('#FF2A3A'),        // 6. Red glow aura & hover highlight
  glowPink: hex('#FF857A'),       // 7. Bright red-orange hover spark
  steelDark: hex('#1A232E'),      // 8. Dark metal bin right shadow
  steelMid: hex('#3A495C'),       // 9. Steel bin chassis & lid
  steelLight: hex('#586A80'),     // 10. Rivets, lid rim & bin bevel
  chrome: hex('#869AB0'),         // 11. Chrome ribs, hinge & bolts
  copper: hex('#E89E4A'),         // 12. Copper bolts & screws
  tealDeep: hex('#177D7A'),       // 13. Refund teal outer halo & border shade
  teal: hex('#2EE6D0'),           // 14. Glowing teal spark & refund glow
  ice: hex('#9EE8FF'),            // 15. Cyan-white spark core & highlights
  sheetBlack: hex('#000000'),     // 16. Pure black sheet background ONLY
} as const;

export const MACHINES_DISCARD_SWATCHES: BenchSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Bin outlines & steel seams' },
  { name: 'Bin Cavity', hex: '#14102A', role: 'Deep scrap bin interior' },
  { name: 'Steel Panel', hex: '#22303C', role: 'Normal & refund panel (#22303C)' },
  { name: 'Hover Steel', hex: '#2F4454', role: 'Brighter hover panel' },
  { name: 'Border Ember', hex: '#E85A38', role: 'Red-orange border & outer glow' },
  { name: 'Alert Red', hex: '#FF2A3A', role: 'Hover red glow & hazard LED' },
  { name: 'Spark Salmon', hex: '#FF857A', role: 'Hover sparks & edge rim' },
  { name: 'Chassis Shadow', hex: '#1A232E', role: 'Right metal shadow & badge' },
  { name: 'Armor Steel', hex: '#3A495C', role: 'Metal scrap bin & lid body' },
  { name: 'Rivet Steel', hex: '#586A80', role: 'Panel rivets & lid bevel' },
  { name: 'Chrome Edge', hex: '#869AB0', role: 'Ribs, hinge, handle & bolts' },
  { name: 'Copper Bolt', hex: '#E89E4A', role: 'Loose scrap bolts' },
  { name: 'Teal Deep', hex: '#177D7A', role: 'Refund outer teal halo' },
  { name: 'Arcane Teal', hex: '#2EE6D0', role: 'Teal sparks & refund glow' },
  { name: 'Spark Cyan', hex: '#9EE8FF', role: 'Spark cores & bright highlights' },
];

function drawMachinesDiscardGrid(state: DiscardState, mostlyOpaqueAlpha: boolean): PixelGrid {
  const g = new PixelGrid(UI_DISCARD_W, UI_DISCARD_H);
  const P = MACHINES_DISCARD_PAL;
  const panelAlpha = mostlyOpaqueAlpha ? 232 : 255;

  const baseFill = state === 'hover' ? P.panelHover : P.panelNormal;
  const fillCol: ColorRGBA = [baseFill[0], baseFill[1], baseFill[2], panelAlpha];
  const borderCol =
    state === 'hover' ? P.glowRed : state === 'refund' ? P.teal : P.borderRedOrange;
  const borderHi =
    state === 'hover' ? P.glowPink : state === 'refund' ? P.ice : P.borderRedOrange;

  // 1. Panel silhouette + border + mostly-opaque steel-blue body
  g.rect(0, 0, UI_DISCARD_W, UI_DISCARD_H, P.outline);
  g.rect(1, 1, UI_DISCARD_W - 2, UI_DISCARD_H - 2, borderCol);
  g.rect(2, 1, UI_DISCARD_W - 4, 1, borderHi);
  g.rect(2, 2, UI_DISCARD_W - 4, UI_DISCARD_H - 4, fillCol);

  if (state !== 'normal') {
    const innerRimCol = state === 'hover' ? P.borderRedOrange : P.tealDeep;
    for (let x = 10; x < UI_DISCARD_W - 10; x += 6) {
      g.rect(x, 2, 3, 1, innerRimCol);
      g.rect(x, UI_DISCARD_H - 3, 3, 1, innerRimCol);
    }
  }

  // Stepped flat-pixel aura behind scrap bin for Hover (red) & Refund (teal)
  const cx = 108;
  const cy = 28;
  if (state === 'hover') {
    g.ellipse(cx, cy + 1, 31, 20, P.borderRedOrange);
    g.ellipse(cx, cy + 1, 22, 15, P.glowRed);
    g.ellipse(cx, cy - 2, 14, 10, P.glowPink);
  } else if (state === 'refund') {
    g.ellipse(cx, cy, 32, 21, P.tealDeep);
    g.ellipse(cx, cy - 1, 23, 16, P.teal);
    g.ellipse(cx, cy - 3, 14, 10, P.ice);
  }

  // Chamfered 1px outer corners
  for (const [x0, y0] of [
    [0, 0],
    [UI_DISCARD_W - 1, 0],
    [0, UI_DISCARD_H - 1],
    [UI_DISCARD_W - 1, UI_DISCARD_H - 1],
  ] as const) {
    g.set(x0, y0, [0, 0, 0, 0]);
  }
  g.set(1, 1, P.outline);
  g.set(UI_DISCARD_W - 2, 1, P.outline);
  g.set(1, UI_DISCARD_H - 2, P.outline);
  g.set(UI_DISCARD_W - 2, UI_DISCARD_H - 2, P.outline);

  // 2. Corner steel rivets (4x4 outlined + rail rivets)
  const rivetBody =
    state === 'hover' ? P.borderRedOrange : state === 'refund' ? P.tealDeep : P.steelLight;
  const rivetShine =
    state === 'hover' ? P.glowPink : state === 'refund' ? P.ice : P.chrome;
  for (const [rx, ry] of [
    [4, 4],
    [UI_DISCARD_W - 8, 4],
    [4, UI_DISCARD_H - 8],
    [UI_DISCARD_W - 8, UI_DISCARD_H - 8],
  ] as const) {
    g.rect(rx, ry, 4, 4, P.outline);
    g.rect(rx + 1, ry + 1, 2, 2, rivetBody);
    g.set(rx + 1, ry + 1, rivetShine);
  }
  for (const ax of [44, 86, 128, 170]) {
    g.set(ax, 3, rivetShine);
    g.set(ax, UI_DISCARD_H - 4, rivetShine);
  }

  // 3. Cute Pixel Metal Scrap Bin in Center (cx = 108, y = 25..48)
  g.ellipse(cx, 48, 12, 2.0, P.outline);

  // Side steel handles (y = 32..36)
  g.rect(cx - 14, 32, 3, 5, P.outline);
  g.rect(cx - 13, 33, 1, 3, P.chrome);
  g.rect(cx + 12, 32, 3, 5, P.outline);
  g.rect(cx + 13, 33, 1, 3, P.steelLight);

  // Tapered armored metal bin body (y = 26..48)
  for (let y = 26; y <= 48; y++) {
    const t = (y - 26) / 22;
    const hw = Math.round(11 - 2 * t);
    g.rect(cx - hw, y, hw * 2 + 1, 1, P.outline);
    if (y >= 27 && y <= 47) {
      for (let x = cx - hw + 1; x <= cx + hw - 1; x++) {
        if (y <= 28) {
          // Upper reinforced steel collar
          g.set(x, y, x < cx + 3 ? P.chrome : P.steelLight);
        } else if (y === 29) {
          g.set(x, y, P.outline);
        } else if (y === 46) {
          g.set(x, y, P.steelDark);
        } else if (x === cx - 5 || x === cx + 5) {
          g.set(x, y, P.steelDark); // Corrugated steel vertical rib groove
        } else if (x === cx - 4 || x === cx + 4) {
          g.set(x, y, P.steelLight); // Rib edge shine
        } else if (x < cx - 5) {
          g.set(x, y, P.steelLight);
        } else if (x < cx + 5) {
          g.set(x, y, P.steelMid);
        } else {
          g.set(x, y, P.steelDark);
        }
      }
    }
  }

  // Front bin indicator plate + glowing LED pip
  g.rect(cx - 2, 36, 5, 5, P.outline);
  g.rect(cx - 1, 37, 3, 3, P.steelDark);
  g.set(cx, 38, state === 'hover' ? P.glowRed : P.teal);
  g.set(cx - 1, 37, state === 'hover' ? P.glowPink : P.ice);

  // Open bin mouth pocket (y = 22..26)
  g.rect(cx - 10, 23, 21, 5, P.outline);
  g.rect(cx - 9, 24, 19, 3, P.abyss);
  g.rect(cx - 10, 27, 21, 1, P.chrome);

  if (state === 'hover') {
    g.rect(cx - 7, 24, 15, 2, P.glowRed);
    g.rect(cx - 4, 24, 9, 1, P.glowPink);
  } else if (state === 'refund') {
    g.rect(cx - 7, 24, 15, 2, P.teal);
    g.rect(cx - 4, 24, 9, 1, P.ice);
  }

  // 4. Loose Bolts peeking/popping out of the scrap bin
  if (state === 'normal') {
    drawScrapBolt(g, cx + 2, 20, P.outline, P.copper, P.copper);
    // Tiny chrome nut beside bolt
    g.rect(cx - 4, 22, 3, 3, P.outline);
    g.set(cx - 3, 23, P.chrome);
  } else {
    drawScrapBolt(g, cx + 3, 18, P.outline, P.copper, P.copper);
    drawScrapBolt(g, cx - 5, 19, P.outline, P.steelLight, P.chrome);
  }

  // 5. Hinged Steel Lid (hinged left at cx-11, 24)
  if (state === 'normal') {
    // Slightly open lid tilted ~18 deg up on right
    for (let i = 0; i <= 21; i++) {
      const lx = cx - 10 + i;
      const ly = Math.round(23 - i * 0.28);
      g.rect(lx, ly - 1, 1, 4, P.outline);
      g.set(lx, ly, i < 14 ? P.chrome : P.steelLight);
      g.set(lx, ly + 1, P.steelMid);
    }
    // Mechanical bar handle on top of lid
    g.rect(cx - 3, 14, 7, 4, P.outline);
    g.rect(cx - 2, 15, 5, 1, P.chrome);
    g.rect(cx - 2, 16, 5, 1, P.steelDark);
    // Hinge knuckle on left
    g.rect(cx - 12, 22, 3, 4, P.outline);
    g.rect(cx - 11, 23, 1, 2, P.chrome);
  } else {
    // Fully open lid swung steeply up-left from hinge (cx-10, 24) to (cx-17, 7)
    for (let step = 0; step <= 17; step++) {
      const lx = Math.round(cx - 10 - step * 0.42);
      const ly = 24 - step;
      g.rect(lx - 2, ly, 5, 1, P.outline);
      g.set(lx - 1, ly, P.steelDark);
      g.set(lx, ly, P.steelMid);
      g.set(lx + 1, ly, P.chrome);
    }
    // Outer steel bar handle on left of open lid
    g.rect(cx - 17, 13, 3, 6, P.outline);
    g.rect(cx - 16, 14, 1, 4, P.chrome);
    // Heavy steel hinge knuckle
    g.rect(cx - 12, 22, 4, 4, P.outline);
    g.rect(cx - 11, 23, 2, 2, P.chrome);
  }

  // 6. Sparks coming out (tiny teal spark on normal, red glow sparks on hover, teal sparkles on refund)
  if (state === 'normal') {
    drawPixelSparkle(g, cx + 9, 13, P.ice, P.teal, 1);
    g.set(cx + 12, 10, P.teal);
    g.set(cx - 1, 14, P.teal);
  } else if (state === 'hover') {
    drawPixelSparkle(g, cx + 1, 10, P.glowPink, P.glowRed, 2);
    drawPixelSparkle(g, cx + 12, 13, P.glowPink, P.borderRedOrange, 1);
    drawPixelSparkle(g, cx - 6, 14, P.glowPink, P.glowRed, 1);
    g.set(cx + 18, 19, P.glowPink);
    g.set(cx - 15, 29, P.glowRed);
    g.set(cx + 22, 30, P.glowRed);
  } else {
    // Refund teal glow + sparkles
    drawPixelSparkle(g, cx + 1, 9, P.ice, P.teal, 2);
    drawPixelSparkle(g, cx + 12, 13, P.ice, P.teal, 2);
    drawPixelSparkle(g, cx - 6, 14, P.ice, P.tealDeep, 1);
    drawPixelSparkle(g, cx + 22, 22, P.teal, P.tealDeep, 1);
    drawPixelSparkle(g, cx - 22, 22, P.teal, P.tealDeep, 1);
    g.set(cx + 30, 14, P.ice);
    g.set(cx - 30, 15, P.ice);
    g.set(cx + 36, 36, P.teal);
    g.set(cx - 36, 35, P.teal);
  }

  return g;
}

/* ============================================================================
 *  REGISTRIES & SHEET COMPOSITORS
 * ============================================================================ */

const discardGridCache = new Map<string, PixelGrid>();
const discardCanvasCache = new Map<string, HTMLCanvasElement>();

function getDiscardOverlayGrid(
  faction: BenchFaction,
  state: DiscardState,
  mostlyOpaqueAlpha: boolean
): PixelGrid {
  const key = `${faction}:${state}:${mostlyOpaqueAlpha ? 'alpha' : 'solid'}`;
  const hit = discardGridCache.get(key);
  if (hit) return hit;

  const grid =
    faction === 'machines'
      ? drawMachinesDiscardGrid(state, mostlyOpaqueAlpha)
      : drawHumanityDiscardGrid(state, mostlyOpaqueAlpha);
  discardGridCache.set(key, grid);
  return grid;
}

export function makeGameUiDiscardOverlay(
  faction: BenchFaction = 'machines',
  state: DiscardState = 'normal',
  bgMode: UiSheetBgMode = 'black'
): HTMLCanvasElement {
  const key = `${faction}:${state}:${bgMode}`;
  const hit = discardCanvasCache.get(key);
  if (hit) return hit;

  const out = new PixelGrid(UI_DISCARD_W, UI_DISCARD_H);
  if (bgMode === 'black') {
    out.fill(HUMANITY_DISCARD_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    out.fill(HUMANITY_DISCARD_PAL.abyss);
  }

  const mostlyOpaque = bgMode === 'transparent';
  const overlay = getDiscardOverlayGrid(faction, state, mostlyOpaque);
  for (let y = 0; y < overlay.h; y++) {
    for (let x = 0; x < overlay.w; x++) {
      const i = (y * overlay.w + x) * 4;
      if (overlay.data[i + 3] > 0) {
        out.set(x, y, [
          overlay.data[i],
          overlay.data[i + 1],
          overlay.data[i + 2],
          overlay.data[i + 3],
        ]);
      }
    }
  }

  const c = out.toCanvas();
  discardCanvasCache.set(key, c);
  return c;
}

const discardSheetCache = new Map<string, HTMLCanvasElement>();

/**
 * Generates the Discard Overlay sheet:
 * - 'row': 680 × 72 horizontal row holding Normal, Hover, and Refund (each 216 × 56)
 * - 'normal' | 'hover' | 'refund': standalone 216 × 56 overlay
 */
export function makeGameUiDiscardSheet(
  bgMode: UiSheetBgMode = 'black',
  filter: DiscardSheetFilter = 'row',
  faction: BenchFaction = 'machines'
): HTMLCanvasElement {
  if (filter !== 'row') {
    return makeGameUiDiscardOverlay(faction, filter, bgMode);
  }

  const key = `${faction}:${bgMode}:row`;
  const hit = discardSheetCache.get(key);
  if (hit) return hit;

  const sheet = new PixelGrid(UI_DISCARD_SHEET_W, UI_DISCARD_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(HUMANITY_DISCARD_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(HUMANITY_DISCARD_PAL.abyss);
  }

  const mostlyOpaque = bgMode === 'transparent';
  const states: DiscardState[] = ['normal', 'hover', 'refund'];

  for (let idx = 0; idx < states.length; idx++) {
    const ox = UI_DISCARD_SHEET_MARGIN + idx * (UI_DISCARD_W + UI_DISCARD_SHEET_GAP_X);
    const oy = UI_DISCARD_SHEET_MARGIN;
    const overlay = getDiscardOverlayGrid(faction, states[idx], mostlyOpaque);
    for (let y = 0; y < overlay.h; y++) {
      for (let x = 0; x < overlay.w; x++) {
        const i = (y * overlay.w + x) * 4;
        if (overlay.data[i + 3] > 0) {
          sheet.set(ox + x, oy + y, [
            overlay.data[i],
            overlay.data[i + 1],
            overlay.data[i + 2],
            overlay.data[i + 3],
          ]);
        }
      }
    }
  }

  const c = sheet.toCanvas();
  discardSheetCache.set(key, c);
  return c;
}

interface BaseDiscardMeta {
  state: DiscardState;
  index: number;
  shortLabel: string;
  name: string;
  accentHex: string;
  summary: string;
  details: string;
}

const HUMANITY_DISCARD_META: BaseDiscardMeta[] = [
  {
    state: 'normal',
    index: 1,
    shortLabel: 'Normal',
    name: 'Humanity Discard · Normal',
    accentHex: '#E85A38',
    summary: '#4A1A2A panel · red-orange border · slightly open barrel + paper',
    details:
      'Flat #4A1A2A tinted bench cover with a 1px #E85A38 red-orange border and corner studs. Features a centered wooden barrel bin with iron hoops, handle, slightly open lid, crumpled paper, and subtle sparkles.',
  },
  {
    state: 'hover',
    index: 2,
    shortLabel: 'Hover',
    name: 'Humanity Discard · Hover',
    accentHex: '#FF2A3A',
    summary: 'Brighter #682438 panel · red glow · lid fully open',
    details:
      'Drop-ready hover state: panel brightens to #682438 with a stepped crimson-red pixel halo around the barrel, hinged wooden lid swung fully open, and extra red-orange sparks.',
  },
  {
    state: 'refund',
    index: 3,
    shortLabel: 'Refund',
    name: 'Humanity Discard · Refund',
    accentHex: '#FFE270',
    summary: 'Gold glow & sparkles · gold rim · lid fully open',
    details:
      'Unit-sold confirmation state: warm gold border and stepped golden aura radiating from the open barrel bin as celebratory gold sparkles burst upward.',
  },
];

const MACHINES_DISCARD_META: BaseDiscardMeta[] = [
  {
    state: 'normal',
    index: 1,
    shortLabel: 'Normal',
    name: 'Machines Discard · Normal',
    accentHex: '#E85A38',
    summary: '#22303C panel · red-orange border & rivets · scrap bin + bolts & teal spark',
    details:
      'Flat #22303C steel-blue bench cover with a 1px #E85A38 red-orange border and corner rivets. Features a centered steel scrap bin with hinged lid slightly open, loose bolts, and a tiny teal spark.',
  },
  {
    state: 'hover',
    index: 2,
    shortLabel: 'Hover',
    name: 'Machines Discard · Hover',
    accentHex: '#FF2A3A',
    summary: 'Brighter #2F4454 panel · red glow · hinged lid fully open',
    details:
      'Drop-ready hover state: steel panel brightens to #2F4454 with a stepped red pixel halo around the bin, hinged metal lid swung fully open, loose bolts, and crimson sparks.',
  },
  {
    state: 'refund',
    index: 3,
    shortLabel: 'Refund',
    name: 'Machines Discard · Refund',
    accentHex: '#2EE6D0',
    summary: 'Teal glow & sparkles · teal rim · hinged lid open',
    details:
      'Unit-salvaged confirmation state: glowing #2EE6D0 teal border and stepped cyan-teal halo rising from the open steel scrap bin with floating bolts and bright teal sparkles.',
  },
];

export function getDiscardStates(faction: BenchFaction = 'machines'): GameUiDiscardStateDef[] {
  const list = faction === 'machines' ? MACHINES_DISCARD_META : HUMANITY_DISCARD_META;
  return list.map((m) => ({
    faction,
    state: m.state,
    key: `${faction}_discard_${m.state}`,
    index: m.index,
    name: m.name,
    shortLabel: m.shortLabel,
    sheetX: UI_DISCARD_SHEET_MARGIN + (m.index - 1) * (UI_DISCARD_W + UI_DISCARD_SHEET_GAP_X),
    sheetY: UI_DISCARD_SHEET_MARGIN,
    width: UI_DISCARD_W,
    height: UI_DISCARD_H,
    accentHex: m.accentHex,
    summary: m.summary,
    details: m.details,
    drawFn: (bgMode = 'black') => makeGameUiDiscardOverlay(faction, m.state, bgMode),
  }));
}

export function getDiscardSwatches(faction: BenchFaction = 'machines'): BenchSwatch[] {
  return faction === 'machines' ? MACHINES_DISCARD_SWATCHES : HUMANITY_DISCARD_SWATCHES;
}

export function buildGameUiDiscardMetadata(
  filter: DiscardSheetFilter = 'row',
  faction: BenchFaction = 'machines'
) {
  const states = getDiscardStates(faction);
  const activeList = filter === 'row' ? states : states.filter((s) => s.state === filter);
  return {
    sheet: {
      name:
        filter === 'row'
          ? `magic_and_machines_${faction}_discard_overlay_3inrow`
          : `magic_and_machines_${faction}_discard_overlay_${filter}`,
      faction,
      overlayWidth: UI_DISCARD_W,
      overlayHeight: UI_DISCARD_H,
      sheetWidth: filter === 'row' ? UI_DISCARD_SHEET_W : UI_DISCARD_W,
      sheetHeight: filter === 'row' ? UI_DISCARD_SHEET_H : UI_DISCARD_H,
      panelFill: faction === 'machines' ? '#22303C' : '#4A1A2A',
      borderColor: '#E85A38',
      outlineColor: '#1B1830',
      maxColors: 16,
    },
    states: activeList.map((s) => ({
      index: s.index,
      state: s.state,
      x: filter === 'row' ? s.sheetX : 0,
      y: filter === 'row' ? s.sheetY : 0,
      width: s.width,
      height: s.height,
    })),
  };
}
