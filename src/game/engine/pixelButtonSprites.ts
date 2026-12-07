/**
 * Procedural 9-Slice Pixel-Art Button Sprite Generator for Game Mode UI
 *
 * Uses the MAGIC & MACHINES Calm Night palette (#1B1830 outlines, flat shading,
 * stepped pixel corners, hard 1px drop shadow, and +1px physical press depression).
 * Sprites are pre-upscaled 2x using nearest-neighbor before exporting to PNG data URIs
 * so CSS `border-image` corners stay razor-sharp on all displays and browsers.
 */

import { GAME_UI_BUTTON_PAL } from '../../engine/gameUiButtons';
import { ColorRGBA, PixelGrid, hex } from '../../engine/pixel';

export type PixelButtonTone = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold' | 'disabled';
export type PixelButtonInteractiveState = 'normal' | 'hover' | 'pressed';

interface TonePalette {
  fill: ColorRGBA;
  top: ColorRGBA;
  corner: ColorRGBA;
  left: ColorRGBA;
  right: ColorRGBA;
  bottom: ColorRGBA;
  pressedTop: ColorRGBA;
  pressedBottom: ColorRGBA;
}

const HARD_SHADOW = hex('#090612');
const OUTLINE = GAME_UI_BUTTON_PAL.outline;

function getTonePalette(tone: PixelButtonTone, state: PixelButtonInteractiveState): TonePalette {
  const p = GAME_UI_BUTTON_PAL;

  if (tone === 'disabled') {
    return {
      fill: p.gray,
      top: p.grayLight,
      corner: p.cream,
      left: p.grayLight,
      right: p.grayDark,
      bottom: p.grayDark,
      pressedTop: p.grayDark,
      pressedBottom: p.grayDark,
    };
  }

  if (tone === 'primary' || tone === 'gold') {
    if (state === 'hover') {
      return {
        fill: p.peachLight,
        top: p.cream,
        corner: p.cream,
        left: p.cream,
        right: p.peach,
        bottom: p.peachDark,
        pressedTop: p.peachDark,
        pressedBottom: p.peachDark,
      };
    }
    return {
      fill: p.peach,
      top: p.peachLight,
      corner: p.cream,
      left: p.peachLight,
      right: p.peachDark,
      bottom: p.peachDark,
      pressedTop: p.peachDark,
      pressedBottom: p.peachDark,
    };
  }

  if (tone === 'danger') {
    if (state === 'hover') {
      return {
        fill: p.redLight,
        top: p.peach,
        corner: p.cream,
        left: p.redLight,
        right: p.red,
        bottom: p.redDark,
        pressedTop: p.redDark,
        pressedBottom: p.redDark,
      };
    }
    return {
      fill: p.red,
      top: p.redLight,
      corner: p.peach,
      left: p.redLight,
      right: p.redDark,
      bottom: p.redDark,
      pressedTop: p.redDark,
      pressedBottom: p.redDark,
    };
  }

  if (tone === 'ghost') {
    const ghostFill = hex('#1D1734', 238);
    const ghostHover = hex('#2E2650', 248);
    const ghostTop = hex('#4B3F78');
    const ghostHi = hex('#6B5CA0');
    const ghostShade = hex('#130E24');
    if (state === 'hover') {
      return {
        fill: ghostHover,
        top: ghostHi,
        corner: p.grayLight,
        left: ghostTop,
        right: ghostShade,
        bottom: ghostShade,
        pressedTop: OUTLINE,
        pressedBottom: ghostShade,
      };
    }
    return {
      fill: ghostFill,
      top: ghostTop,
      corner: p.purpleHi,
      left: p.purpleLight,
      right: ghostShade,
      bottom: ghostShade,
      pressedTop: OUTLINE,
      pressedBottom: ghostShade,
    };
  }

  // secondary (Calm Night deep purple)
  if (state === 'hover') {
    return {
      fill: p.purpleLight,
      top: p.grayLight,
      corner: p.cream,
      left: p.purpleHi,
      right: p.purpleDark,
      bottom: p.purpleDark,
      pressedTop: OUTLINE,
      pressedBottom: p.purpleDark,
    };
  }
  return {
    fill: p.purple,
    top: p.purpleHi,
    corner: p.grayLight,
    left: p.purpleLight,
    right: p.purpleDark,
    bottom: p.purpleDark,
    pressedTop: OUTLINE,
    pressedBottom: p.purpleDark,
  };
}

/**
 * 24×24 pixel-notched 9-slice grid (slice = 6 on each side).
 * Features 2-step chamfered pixel corners, crisp 1px dark outline, corner glints,
 * chunky bottom bevel, and 1px hard shadow. Pressed state drops down 1 exact pixel.
 */
function buildWideSprite(tone: PixelButtonTone, state: PixelButtonInteractiveState): PixelGrid {
  const S = 24;
  const g = new PixelGrid(S, S);
  const c = getTonePalette(tone, state);
  const pressed = state === 'pressed' && tone !== 'disabled';

  if (!pressed) {
    // Center & inner body rows y=2..18
    g.rect(2, 2, S - 4, 17, c.fill);
    g.rect(1, 3, 1, 16, c.left);
    g.rect(S - 2, 3, 1, 16, c.right);

    // Top lip & corner highlights
    g.rect(3, 1, S - 6, 1, c.top);
    g.set(2, 2, c.corner);
    g.set(S - 3, 2, c.corner);

    // Chunky bottom bevel y=19..21
    g.rect(1, 19, S - 2, 1, c.bottom);
    g.rect(2, 20, S - 4, 1, c.bottom);
    g.rect(3, 21, S - 6, 1, c.bottom);

    // Stepped #1B1830 outline
    g.rect(2, 0, S - 4, 1, OUTLINE);
    g.rect(1, 1, 2, 1, OUTLINE);
    g.rect(S - 3, 1, 2, 1, OUTLINE);
    g.rect(0, 2, 2, 1, OUTLINE);
    g.rect(S - 2, 2, 2, 1, OUTLINE);
    g.rect(0, 3, 1, 17, OUTLINE);
    g.rect(S - 1, 3, 1, 17, OUTLINE);
    g.rect(0, 20, 2, 1, OUTLINE);
    g.rect(S - 2, 20, 2, 1, OUTLINE);
    g.rect(1, 21, 2, 1, OUTLINE);
    g.rect(S - 3, 21, 2, 1, OUTLINE);
    g.rect(2, 22, S - 4, 1, OUTLINE);

    // Hard 1px pixel shadow beneath bottom outline
    g.set(0, 21, HARD_SHADOW);
    g.set(S - 1, 21, HARD_SHADOW);
    g.set(1, 22, HARD_SHADOW);
    g.set(S - 2, 22, HARD_SHADOW);
    g.rect(2, 23, S - 4, 1, HARD_SHADOW);
  } else {
    // Shifted +1px down (y=0 transparent, anchored to y=23)
    g.rect(2, 4, S - 4, 16, c.fill);
    g.rect(1, 4, 1, 16, c.left);
    g.rect(S - 2, 4, 1, 16, c.right);

    // Recessed inner top shadow
    g.rect(3, 2, S - 6, 1, c.pressedTop);
    g.rect(2, 3, S - 4, 1, c.pressedTop);

    // Compressed bottom bevel y=20..22
    g.rect(1, 20, S - 2, 1, c.pressedBottom);
    g.rect(2, 21, S - 4, 1, c.pressedBottom);
    g.rect(3, 22, S - 6, 1, c.pressedBottom);

    // Stepped outline shifted +1px down
    g.rect(2, 1, S - 4, 1, OUTLINE);
    g.rect(1, 2, 2, 1, OUTLINE);
    g.rect(S - 3, 2, 2, 1, OUTLINE);
    g.rect(0, 3, 2, 1, OUTLINE);
    g.rect(S - 2, 3, 2, 1, OUTLINE);
    g.rect(0, 4, 1, 17, OUTLINE);
    g.rect(S - 1, 4, 1, 17, OUTLINE);
    g.rect(0, 21, 2, 1, OUTLINE);
    g.rect(S - 2, 21, 2, 1, OUTLINE);
    g.rect(1, 22, 2, 1, OUTLINE);
    g.rect(S - 3, 22, 2, 1, OUTLINE);
    g.rect(2, 23, S - 4, 1, OUTLINE);
  }

  return g;
}

/**
 * 16×16 compact pixel-notched 9-slice grid (slice = 4 on each side).
 * Ideal for small square HUD chips, undo/redo tokens, and segmented buttons.
 */
function buildCompactSprite(tone: PixelButtonTone, state: PixelButtonInteractiveState): PixelGrid {
  const S = 16;
  const g = new PixelGrid(S, S);
  const c = getTonePalette(tone, state);
  const pressed = state === 'pressed' && tone !== 'disabled';

  if (!pressed) {
    g.rect(2, 2, S - 4, 10, c.fill);
    g.rect(1, 2, 1, 10, c.left);
    g.rect(S - 2, 2, 1, 10, c.right);

    g.rect(2, 1, S - 4, 1, c.top);
    g.set(1, 1, c.corner);
    g.set(S - 2, 1, c.corner);

    g.rect(1, 12, S - 2, 2, c.bottom);

    // 1-step pixel-notched #1B1830 outline
    g.rect(1, 0, S - 2, 1, OUTLINE);
    g.rect(0, 1, 1, 13, OUTLINE);
    g.rect(S - 1, 1, 1, 13, OUTLINE);
    g.rect(1, 14, S - 2, 1, OUTLINE);

    // Hard 1px pixel shadow
    g.set(0, 14, HARD_SHADOW);
    g.set(S - 1, 14, HARD_SHADOW);
    g.rect(1, 15, S - 2, 1, HARD_SHADOW);
  } else {
    g.rect(2, 3, S - 4, 10, c.fill);
    g.rect(1, 3, 1, 10, c.left);
    g.rect(S - 2, 3, 1, 10, c.right);

    g.rect(1, 2, S - 2, 1, c.pressedTop);
    g.rect(1, 13, S - 2, 2, c.pressedBottom);

    g.rect(1, 1, S - 2, 1, OUTLINE);
    g.rect(0, 2, 1, 13, OUTLINE);
    g.rect(S - 1, 2, 1, 13, OUTLINE);
    g.rect(1, 15, S - 2, 1, OUTLINE);
  }

  return g;
}

function gridToUpscaledDataUrl(grid: PixelGrid, scale = 2): string {
  const src = grid.toCanvas();
  const out = document.createElement('canvas');
  out.width = grid.w * scale;
  out.height = grid.h * scale;
  const ctx = out.getContext('2d');
  if (!ctx) return src.toDataURL('image/png');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

let registered = false;

export function registerPixelButtonCssVars(): void {
  if (registered || typeof document === 'undefined') return;
  registered = true;

  const rootStyle = document.documentElement.style;
  const tones: PixelButtonTone[] = ['primary', 'secondary', 'ghost', 'danger', 'gold'];
  const states: PixelButtonInteractiveState[] = ['normal', 'hover', 'pressed'];

  for (const tone of tones) {
    for (const state of states) {
      const wideUrl = gridToUpscaledDataUrl(buildWideSprite(tone, state), 2);
      const compactUrl = gridToUpscaledDataUrl(buildCompactSprite(tone, state), 2);
      rootStyle.setProperty(`--px-btn-${tone}-${state}`, `url("${wideUrl}")`);
      rootStyle.setProperty(`--px-btn-sm-${tone}-${state}`, `url("${compactUrl}")`);
    }
  }

  const wideDisabledUrl = gridToUpscaledDataUrl(buildWideSprite('disabled', 'normal'), 2);
  const compactDisabledUrl = gridToUpscaledDataUrl(buildCompactSprite('disabled', 'normal'), 2);
  rootStyle.setProperty('--px-btn-disabled', `url("${wideDisabledUrl}")`);
  rootStyle.setProperty('--px-btn-sm-disabled', `url("${compactDisabledUrl}")`);
}
