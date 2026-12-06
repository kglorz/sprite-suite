/**
 * Procedural Pixel Art Game Title Logo ("MAGIC & / MACHINES")
 * Strictly flat, hard-edge, chunky square-pixel display typography:
 * - Zero gradients, zero blur, zero anti-aliasing, zero background art, zero taglines
 * - Exact spelling: Line 1 "MAGIC &" (#F2C28D), Line 2 "MACHINES" (#8EC0F0)
 * - Smaller "&" seated at the end of Line 1; MACHINES wider than MAGIC &
 * - Every glyph built from 4×4 square pixel blocks, thick 2px #1B1830 outline,
 *   darker 2px bottom bevel shade per stroke, and flat 2px drop shadow
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';
import { UiSheetBgMode } from './gameUiSprites';

export const UI_LOGO_W = 256;
export const UI_LOGO_H = 88;
export const LOGO_BLOCK_SIZE = 4; // Each display font square pixel = 4×4 canvas pixels

export type TitleLogoPieceId = 'full_logo' | 'line1_magic_and' | 'line2_machines';

export interface TitleLogoSwatch {
  name: string;
  hex: string;
  role: string;
}

export interface GameUiTitleLogoPartDef {
  id: TitleLogoPieceId;
  index: number;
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

/* ============================================================================
 *  PALETTE (5 flat asset colors + #000000 black sheet bg = 6 total)
 * ============================================================================ */

export const TITLE_LOGO_PAL = {
  outline: hex('#1B1830'),     // Thick dark navy outline & flat 2px drop shadow
  peach: hex('#F2C28D'),       // Line 1: Warm peach main face ("MAGIC &")
  peachDark: hex('#C28852'),   // Line 1: Darker peach bottom shade
  blue: hex('#8EC0F0'),        // Line 2: Light blue main face ("MACHINES")
  blueDark: hex('#5285C4'),    // Line 2: Darker blue bottom shade
  abyss: hex('#14102A'),       // Optional menu night sky preview backdrop
  sheetBlack: hex('#000000'),  // Flat pure black background
} as const;

export const TITLE_LOGO_SWATCHES: TitleLogoSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Thick 2px outline & 2px flat drop shadow' },
  { name: 'Warm Peach', hex: '#F2C28D', role: 'Line 1 main fill (MAGIC &)' },
  { name: 'Peach Shade', hex: '#C28852', role: 'Line 1 bottom bevel shade' },
  { name: 'Light Blue', hex: '#8EC0F0', role: 'Line 2 main fill (MACHINES)' },
  { name: 'Blue Shade', hex: '#5285C4', role: 'Line 2 bottom bevel shade' },
];

/* ============================================================================
 *  CHUNKY DISPLAY PIXEL FONT GLYPHS (7 rows tall; "&" is 6 rows tall on row 1..6)
 * ============================================================================ */

const GLYPHS: Record<string, string[]> = {
  M: [
    '##...##',
    '###.###',
    '#######',
    '##.#.##',
    '##...##',
    '##...##',
    '##...##',
  ],
  A: [
    '.####.',
    '######',
    '##..##',
    '######',
    '##..##',
    '##..##',
    '##..##',
  ],
  G: [
    '.####.',
    '######',
    '##....',
    '##.###',
    '##..##',
    '######',
    '.####.',
  ],
  I: [
    '####',
    '.##.',
    '.##.',
    '.##.',
    '.##.',
    '.##.',
    '####',
  ],
  C: [
    '.####.',
    '######',
    '##....',
    '##....',
    '##....',
    '######',
    '.####.',
  ],
  '&': [
    '......',
    '.###..',
    '##.##.',
    '.###..',
    '##.##.',
    '##.##.',
    '.###.#',
  ],
  H: [
    '##..##',
    '##..##',
    '##..##',
    '######',
    '##..##',
    '##..##',
    '##..##',
  ],
  N: [
    '##...##',
    '###..##',
    '####.##',
    '##.####',
    '##..###',
    '##...##',
    '##...##',
  ],
  E: [
    '######',
    '##....',
    '##....',
    '#####.',
    '##....',
    '##....',
    '######',
  ],
  S: [
    '.#####',
    '######',
    '##....',
    '.####.',
    '....##',
    '######',
    '#####.',
  ],
};

const LETTER_GAP_PX = 6;
const WORD_SPACE_PX = 14;
const OUTLINE_R = 2;
const DROP_SHADOW_PX = 2;

function measureLineWidth(text: string): number {
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ') {
      w += WORD_SPACE_PX;
      continue;
    }
    const glyph = GLYPHS[ch];
    if (!glyph) continue;
    w += glyph[0].length * LOGO_BLOCK_SIZE;
    if (i < text.length - 1 && text[i + 1] !== ' ') {
      w += LETTER_GAP_PX;
    }
  }
  return w;
}

/**
 * Stamps a crisp chunky display word/line onto `grid` starting at face `(startX, startY)`.
 * - Every `#` cell becomes a 4×4 square block.
 * - Any `#` cell whose bottom neighbor `(gx, gy + 1)` is empty gets bottom 2px shaded.
 * - Thick 2px `#1B1830` outline + flat 2px drop shadow below (`dy = +1..+2` extra).
 */
function renderChunkyLine(
  grid: PixelGrid,
  text: string,
  startX: number,
  startY: number,
  faceCol: ColorRGBA,
  shadeCol: ColorRGBA
): void {
  const outlineCol = TITLE_LOGO_PAL.outline;
  const fgPixels: Array<{ x: number; y: number; shaded: boolean }> = [];

  let cursorX = startX;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ') {
      cursorX += WORD_SPACE_PX;
      continue;
    }
    const glyph = GLYPHS[ch];
    if (!glyph) continue;

    const cols = glyph[0].length;
    const rows = glyph.length;

    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        if (glyph[gy][gx] !== '#') continue;
        const hasBelow = gy + 1 < rows && glyph[gy + 1][gx] === '#';
        const bx = cursorX + gx * LOGO_BLOCK_SIZE;
        const by = startY + gy * LOGO_BLOCK_SIZE;

        for (let ly = 0; ly < LOGO_BLOCK_SIZE; ly++) {
          const isBottomShade = !hasBelow && ly >= LOGO_BLOCK_SIZE - 2;
          for (let lx = 0; lx < LOGO_BLOCK_SIZE; lx++) {
            fgPixels.push({
              x: bx + lx,
              y: by + ly,
              shaded: isBottomShade,
            });
          }
        }
      }
    }

    cursorX += cols * LOGO_BLOCK_SIZE;
    if (i < text.length - 1 && text[i + 1] !== ' ') {
      cursorX += LETTER_GAP_PX;
    }
  }

  // Pass 1: Thick 2px dark navy outline + flat 2px vertical drop shadow
  for (const p of fgPixels) {
    for (let dy = -OUTLINE_R; dy <= OUTLINE_R + DROP_SHADOW_PX; dy++) {
      for (let dx = -OUTLINE_R; dx <= OUTLINE_R; dx++) {
        grid.set(p.x + dx, p.y + dy, outlineCol);
      }
    }
  }

  // Pass 2: Flat face + bottom bevel shade
  for (const p of fgPixels) {
    grid.set(p.x, p.y, p.shaded ? shadeCol : faceCol);
  }
}

/* ============================================================================
 *  CANVAS BUILDERS & EXPORTS
 * ============================================================================ */

const LINE1_X = 11;
const LINE1_Y = 10;
const LINE2_X = 11;
const LINE2_Y = 48;

const line1W = measureLineWidth('MAGIC &');  // 178px face (+ 4px outline = 182px)
const line2W = measureLineWidth('MACHINES'); // 234px face (+ 4px outline = 238px)

const logoSheetCache = new Map<string, HTMLCanvasElement>();

function applyBg(grid: PixelGrid, bgMode: UiSheetBgMode): void {
  if (bgMode === 'black') grid.fill(TITLE_LOGO_PAL.sheetBlack);
  else if (bgMode === 'night') grid.fill(TITLE_LOGO_PAL.abyss);
}

export function makeGameUiTitleLogo(bgMode: UiSheetBgMode = 'black'): HTMLCanvasElement {
  const key = `full:${bgMode}`;
  const hit = logoSheetCache.get(key);
  if (hit) return hit;

  const grid = new PixelGrid(UI_LOGO_W, UI_LOGO_H);
  applyBg(grid, bgMode);

  renderChunkyLine(
    grid,
    'MAGIC &',
    LINE1_X,
    LINE1_Y,
    TITLE_LOGO_PAL.peach,
    TITLE_LOGO_PAL.peachDark
  );
  renderChunkyLine(
    grid,
    'MACHINES',
    LINE2_X,
    LINE2_Y,
    TITLE_LOGO_PAL.blue,
    TITLE_LOGO_PAL.blueDark
  );

  const c = grid.toCanvas();
  logoSheetCache.set(key, c);
  return c;
}

export function makeTitleLogoPart(
  part: 'line1_magic_and' | 'line2_machines',
  bgMode: UiSheetBgMode = 'transparent'
): HTMLCanvasElement {
  const key = `${part}:${bgMode}`;
  const hit = logoSheetCache.get(key);
  if (hit) return hit;

  const isLine1 = part === 'line1_magic_and';
  const text = isLine1 ? 'MAGIC &' : 'MACHINES';
  const rawW = isLine1 ? line1W : line2W;
  const w = rawW + OUTLINE_R * 2 + 4;
  const h = 7 * LOGO_BLOCK_SIZE + OUTLINE_R * 2 + DROP_SHADOW_PX + 4;

  const grid = new PixelGrid(w, h);
  applyBg(grid, bgMode);

  renderChunkyLine(
    grid,
    text,
    OUTLINE_R + 2,
    OUTLINE_R + 2,
    isLine1 ? TITLE_LOGO_PAL.peach : TITLE_LOGO_PAL.blue,
    isLine1 ? TITLE_LOGO_PAL.peachDark : TITLE_LOGO_PAL.blueDark
  );

  const c = grid.toCanvas();
  logoSheetCache.set(key, c);
  return c;
}

export const GAME_UI_TITLE_LOGO_PARTS: GameUiTitleLogoPartDef[] = [
  {
    id: 'full_logo',
    index: 1,
    name: 'Full Game Title Logo (MAGIC & / MACHINES)',
    shortLabel: 'Full Logo',
    sheetX: 0,
    sheetY: 0,
    width: UI_LOGO_W,
    height: UI_LOGO_H,
    accentHex: '#F2C28D',
    summary: '256×88 stacked pixel display wordmark · hard edges',
    details:
      'Complete stacked title wordmark on flat black with warm peach MAGIC & on Line 1 and wider light-blue MACHINES on Line 2, 4×4 square pixel blocks, thick #1B1830 outline, and 2px flat drop shadow.',
    drawFn: (bgMode = 'black') => makeGameUiTitleLogo(bgMode),
  },
  {
    id: 'line1_magic_and',
    index: 2,
    name: 'Line 1 · MAGIC & (Warm Peach)',
    shortLabel: 'MAGIC &',
    sheetX: LINE1_X - OUTLINE_R,
    sheetY: LINE1_Y - OUTLINE_R,
    width: line1W + OUTLINE_R * 2,
    height: 7 * LOGO_BLOCK_SIZE + OUTLINE_R * 2 + DROP_SHADOW_PX,
    accentHex: '#F2C28D',
    summary: 'Warm peach (#F2C28D) + #C28852 bottom shade · smaller &',
    details:
      'Top title line reading MAGIC & in #F2C28D warm peach with a smaller baseline-aligned ampersand, 2px darker bottom bevel, thick #1B1830 outline, and 2px flat drop shadow.',
    drawFn: (bgMode = 'black') => makeTitleLogoPart('line1_magic_and', bgMode),
  },
  {
    id: 'line2_machines',
    index: 3,
    name: 'Line 2 · MACHINES (Light Blue)',
    shortLabel: 'MACHINES',
    sheetX: LINE2_X - OUTLINE_R,
    sheetY: LINE2_Y - OUTLINE_R,
    width: line2W + OUTLINE_R * 2,
    height: 7 * LOGO_BLOCK_SIZE + OUTLINE_R * 2 + DROP_SHADOW_PX,
    accentHex: '#8EC0F0',
    summary: 'Light blue (#8EC0F0) + #5285C4 bottom shade · wider line',
    details:
      'Second title line reading MACHINES in #8EC0F0 light blue, wider than MAGIC & and left-aligned underneath with 2px darker bottom bevel, thick #1B1830 outline, and 2px flat drop shadow.',
    drawFn: (bgMode = 'black') => makeTitleLogoPart('line2_machines', bgMode),
  },
];

export function buildGameUiTitleLogoMetadata() {
  return {
    logo: {
      name: 'magic_and_machines_title_logo',
      exactText: ['MAGIC &', 'MACHINES'],
      width: UI_LOGO_W,
      height: UI_LOGO_H,
      fontBlockPx: LOGO_BLOCK_SIZE,
      outlinePx: OUTLINE_R,
      dropShadowPx: DROP_SHADOW_PX,
      outlineColor: '#1B1830',
      line1Color: '#F2C28D',
      line1ShadeColor: '#C28852',
      line2Color: '#8EC0F0',
      line2ShadeColor: '#5285C4',
    },
    parts: GAME_UI_TITLE_LOGO_PARTS.map((p) => ({
      index: p.index,
      id: p.id,
      name: p.name,
      x: p.sheetX,
      y: p.sheetY,
      width: p.width,
      height: p.height,
    })),
  };
}
