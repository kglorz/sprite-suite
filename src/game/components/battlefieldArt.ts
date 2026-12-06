import { assetManager, type BattlefieldAssetName, type SpriteFrameRect, type StaticImageMetadata } from '../../shared/assets';
import { makeBattlefieldOuterTerrainCanvas } from '../../engine/battlefieldOuterTerrain';
import { BATTLEFIELD_CONFIG, axialToOffset, axialToPixel, getAllHexes, getZoneForHex } from '../engine/hex';
import type { AxialCoord, GamePhase } from '../engine/types';
import type { computeBoardLayout } from './battlefieldLayout';

type BoardLayout = ReturnType<typeof computeBoardLayout>;

const OVERLAY_CELLS = {
  deployment: 0,
  hover: 1,
  selected: 2,
  valid: 3,
  target: 4,
  range: 5,
  ghost: 6,
  blocked: 7,
} as const;

export type BattlefieldOverlay = keyof typeof OVERLAY_CELLS;

interface LoadedBattlefieldArt {
  image: HTMLImageElement;
  metadata?: StaticImageMetadata;
}

function getArt(name: BattlefieldAssetName): LoadedBattlefieldArt | null {
  const asset = assetManager.resolver.resolveBattlefield(name);
  const image = assetManager.getImageSync(asset);
  return image ? { image, metadata: asset?.staticMetadata } : null;
}

export function battlefieldAtlasFrame(metadata: StaticImageMetadata | undefined, cell: number): SpriteFrameRect | null {
  const atlas = metadata?.atlas;
  if (!atlas || !Number.isInteger(cell) || cell < 0 || cell >= atlas.columns * atlas.rows) return null;
  const { cellWidth, cellHeight, padding, spacing, columns } = atlas;
  const content = atlas.content ?? { x: 0, y: 0, width: cellWidth, height: cellHeight };
  return {
    ...content,
    x: padding + (cell % columns) * (cellWidth + spacing) + content.x,
    y: padding + Math.floor(cell / columns) * (cellHeight + spacing) + content.y,
  };
}

function drawAtlasCell(
  ctx: CanvasRenderingContext2D,
  art: LoadedBattlefieldArt | null,
  cell: number,
  x: number,
  y: number,
  height: number,
): boolean {
  const rect = battlefieldAtlasFrame(art?.metadata, cell);
  if (!art || !rect || rect.x + rect.width > art.image.naturalWidth || rect.y + rect.height > art.image.naturalHeight) {
    return false;
  }
  const width = height * rect.width / rect.height;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art.image, rect.x, rect.y, rect.width, rect.height, x - width / 2, y - height / 2, width, height);
  return true;
}

export function getBattlefieldTerrain(hex: AxialCoord): {
  atlas: 'ashen_clearing' | 'castle_grounds' | 'robot_crash_site';
  cell: number;
} {
  const zone = getZoneForHex(hex.q, hex.r);
  const { col, row } = axialToOffset(hex.q, hex.r);
  const variation = (col * 11 + row * 7 + col * row * 3) % 8;
  if (!zone) return { atlas: 'ashen_clearing', cell: variation };

  const atlas = zone === 'player' ? 'castle_grounds' : 'robot_crash_site';
  const side = BATTLEFIELD_CONFIG.zones[zone];
  const inner = zone === 'player' ? side.maxColumn : side.minColumn;
  const outer = zone === 'player' ? side.minColumn : side.maxColumn;
  if (col === inner) return { atlas, cell: 12 + variation % 4 };
  if (row === BATTLEFIELD_CONFIG.rows - 1) return { atlas, cell: 10 };
  if (row === 0) return { atlas, cell: 11 };
  if (col === outer) return { atlas, cell: row === 3 ? 8 : 9 };
  return { atlas, cell: variation };
}

const TERRAIN_TILES = getAllHexes().map((hex) => ({ ...hex, ...getBattlefieldTerrain(hex) }));

let outerTerrain: HTMLCanvasElement | null = null;

export function drawBattlefieldBackdrop(ctx: CanvasRenderingContext2D, layout: BoardLayout) {
  const { width, height } = layout;
  ctx.fillStyle = '#100c19';
  ctx.fillRect(0, 0, width, height);
  if (!outerTerrain) outerTerrain = makeBattlefieldOuterTerrainCanvas();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(outerTerrain, 0, 0, width, height);
}

export function drawBattlefieldDecorations(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  phase: GamePhase,
  frame: number,
) {
  const { width, height, radius, originX, originY } = layout;
  const gutterX = originX - Math.sqrt(3) * radius / 2;
  const gutterY = height - originY - radius;
  const side = gutterX >= gutterY;
  const size = Math.min(radius * 1.6, (side ? gutterX : gutterY) - 8);
  if (size < 19) return;

  const keep = getArt('castle_keep_pieces');
  const wreck = getArt('robot_crash_pieces');
  const portalName = phase === 'PLAN' ? 'time_portal_dormant'
    : phase === 'AI_PREPARING' || phase === 'PSO_TUNING' ? 'time_portal_activating' : 'time_portal_active';
  const portal = getArt(portalName) ?? getArt('time_portal_dormant');
  const portalHeight = Math.min(size * 1.35, (side ? gutterX : gutterY) - 8);
  const left = side ? gutterX / 2 : width * 0.25;
  const right = side ? width - gutterX / 2 : width * 0.75;
  const top = side ? height * 0.25 : gutterY / 2;
  const bottom = side ? height * 0.75 : height - gutterY / 2;
  ctx.save();
  ctx.globalAlpha = 0.80;
  drawAtlasCell(ctx, keep, 7, left, top, size); // Blue Banners
  drawAtlasCell(ctx, keep, 5, left, bottom, size); // Round Turret
  drawAtlasCell(ctx, wreck, 1, right, bottom, size); // Smashed Gear
  drawAtlasCell(ctx, portal, frame % (portal?.metadata?.atlas?.columns ?? 1), right, top, portalHeight);
  ctx.restore();
}

export function drawBattlefieldGround(ctx: CanvasRenderingContext2D, layout: BoardLayout, tileRadius: number) {
  const atlases = {
    castle_grounds: getArt('castle_grounds'),
    ashen_clearing: getArt('ashen_clearing'),
    robot_crash_site: getArt('robot_crash_site'),
  };
  return TERRAIN_TILES.map(({ q, r, atlas, cell }) => {
    const { x, y } = axialToPixel(q, r, layout.radius, layout.originX, layout.originY);
    return drawAtlasCell(ctx, atlases[atlas], cell, x, y, tileRadius * 2);
  });
}

export function getBattlefieldOverlayPainter(ctx: CanvasRenderingContext2D, radius: number) {
  const art = getArt('hex_overlays');
  return (overlay: BattlefieldOverlay, x: number, y: number, opacity = 1) => {
    ctx.save();
    ctx.globalAlpha *= opacity;
    const rendered = drawAtlasCell(ctx, art, OVERLAY_CELLS[overlay], x, y, radius * 2);
    ctx.restore();
    return rendered;
  };
}
