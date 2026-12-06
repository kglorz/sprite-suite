import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Check,
  Copy,
  Download,
  Eye,
  Grid3X3,
  Hexagon,
  Layers,
  Users,
} from 'lucide-react';
import { BATTLER_UNITS } from '../engine/directionalSprites';
import {
  ENV_CASTLE_TILES,
  ENV_COLS,
  ENV_PALETTE_SWATCHES,
  ENV_ROWS,
  ENV_SHEET_H,
  ENV_SHEET_W,
  ENV_TILE_SIZE,
  EnvPaletteSwatch,
  EnvSheetBgMode,
  EnvTileDef,
  buildCastleGroundsMetadata,
  makeCastleGroundsSheet,
} from '../engine/environmentTiles';
import {
  CRASH_PALETTE_SWATCHES,
  ENV_CRASH_SITE_TILES,
  buildCrashSiteMetadata,
  makeCrashSiteSheet,
} from '../engine/robotCrashSiteTiles';
import { extractPaletteColors } from '../engine/pixel';
import { canvasToPngBlob, canvasToSvgBlob, downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';

export type EnvTilesetId = 'crash_site' | 'castle_grounds';

interface TilesetConfig {
  id: EnvTilesetId;
  shortName: string;
  badgeText: string;
  heading: string;
  subtitle: React.ReactNode;
  accentTextClass: string;
  accentBgActiveClass: string;
  guideStrokeRgba: string;
  zipFileName: string;
  filePrefix: string;
  tiles: EnvTileDef[];
  swatches: EnvPaletteSwatch[];
  makeSheet: (bg: EnvSheetBgMode) => HTMLCanvasElement;
  buildMetadata: () => ReturnType<typeof buildCastleGroundsMetadata> | ReturnType<typeof buildCrashSiteMetadata>;
  rowHeaders: Array<{ row: number; title: string; subtitle: string }>;
}

const TILESET_CONFIGS: Record<EnvTilesetId, TilesetConfig> = {
  crash_site: {
    id: 'crash_site',
    shortName: 'Robot Crash Site',
    badgeText: 'Environment Tileset · Robot Crash Site',
    heading: 'Robot Crash Site Hex Tile Set (4×4 · 16 Tiles)',
    subtitle: (
      <>
        Pointy-top chunky pixel hexagons with dark navy{' '}
        <code className="text-[#cbd5e1]">#1B1830</code> outlines, scorched steel-teal ground (
        <code className="text-[#cbd5e1]">#1F3A40</code>–
        <code className="text-[#cbd5e1]">#2C5258</code>), tiny 2–3px metal/bolt/cable/
        <code className="text-[#2EE6D0]">#2EE6D0</code> crack accents, and left-side neutral ash
        gray (<code className="text-[#cbd5e1]">#3A3A42</code>) blends.
      </>
    ),
    accentTextClass: 'text-[#2EE6D0]',
    accentBgActiveClass: 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]',
    guideStrokeRgba: 'rgba(46, 230, 208, 0.95)',
    zipFileName: 'robot-crash-site-hex-tileset-4x4.zip',
    filePrefix: 'robot_crash_site',
    tiles: ENV_CRASH_SITE_TILES,
    swatches: CRASH_PALETTE_SWATCHES,
    makeSheet: makeCrashSiteSheet,
    buildMetadata: buildCrashSiteMetadata,
    rowHeaders: [
      {
        row: 0,
        title: 'Row 1 · Plain Steel-Teal Variations',
        subtitle: 'Calm scorched #1F3A40 – #2C5258 ground base',
      },
      {
        row: 1,
        title: 'Row 2 · Small 2–3px Details',
        subtitle: 'Metal plate, hex bolt, scorch mark + teal crack, cable scrap',
      },
      {
        row: 2,
        title: 'Row 3 · Darker Edge Rim',
        subtitle: 'Slightly darker scorched rim framing crash perimeter',
      },
      {
        row: 3,
        title: 'Row 4 · Left-Side Neutral Ash Fade',
        subtitle: 'Progressive #3A3A42 blend into middle of board',
      },
    ],
  },
  castle_grounds: {
    id: 'castle_grounds',
    shortName: 'Castle Grounds',
    badgeText: 'Environment Tileset · The Castle Grounds',
    heading: 'Castle Grounds Hex Tile Set (4×4 · 16 Tiles)',
    subtitle: (
      <>
        Pointy-top chunky pixel hexagons with dark navy{' '}
        <code className="text-[#cbd5e1]">#1B1830</code> outlines, calm olive-moss tones (
        <code className="text-[#cbd5e1]">#3D3F2F</code>–
        <code className="text-[#cbd5e1]">#4E5239</code>), and progressive right-side neutral ash
        gray (<code className="text-[#cbd5e1]">#3A3A42</code>) blends for board seams.
      </>
    ),
    accentTextClass: 'text-lime-300',
    accentBgActiveClass: 'bg-lime-400/15 border-lime-400/40 text-lime-300',
    guideStrokeRgba: 'rgba(163, 230, 53, 0.95)',
    zipFileName: 'castle-grounds-hex-tileset-4x4.zip',
    filePrefix: 'castle_grounds',
    tiles: ENV_CASTLE_TILES,
    swatches: ENV_PALETTE_SWATCHES,
    makeSheet: makeCastleGroundsSheet,
    buildMetadata: buildCastleGroundsMetadata,
    rowHeaders: [
      {
        row: 0,
        title: 'Row 1 · Plain Olive-Moss Variations',
        subtitle: 'Calm #3D3F2F – #4E5239 ground base',
      },
      {
        row: 1,
        title: 'Row 2 · Small 2–3px Details',
        subtitle: 'Flower, pebble cluster, cobble patch, crack',
      },
      {
        row: 2,
        title: 'Row 3 · Darker Edge Rim',
        subtitle: 'Slightly darker rim framing outer castle walls',
      },
      {
        row: 3,
        title: 'Row 4 · Right-Side Neutral Ash Fade',
        subtitle: 'Progressive #3A3A42 blend into middle of board',
      },
    ],
  },
};

interface EnvSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  tiles: EnvTileDef[];
  selectedId: string;
  activeStrokeRgba: string;
  onSelectTile: (tile: EnvTileDef) => void;
}

const EnvSheetCanvas: React.FC<EnvSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  tiles,
  selectedId,
  activeStrokeRgba,
  onSelectTile,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = sheet.width * scale;
  const h = sheet.height * scale;

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0, w, h);

    if (showGuides) {
      for (const tile of tiles) {
        const ox = tile.sheetX * scale;
        const oy = tile.sheetY * scale;
        const sw = tile.width * scale;
        const sh = tile.height * scale;
        const active = tile.id === selectedId;

        ctx.save();
        ctx.strokeStyle = active ? activeStrokeRgba : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(ox - 0.5, oy - 0.5, sw + 1, sh + 1);
        ctx.restore();
      }
    }
  }, [sheet, scale, showGuides, tiles, selectedId, activeStrokeRgba, w, h]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * sheet.width;
    const py = ((e.clientY - rect.top) / rect.height) * sheet.height;

    for (const tile of tiles) {
      if (
        px >= tile.sheetX - 4 &&
        px <= tile.sheetX + tile.width + 4 &&
        py >= tile.sheetY - 4 &&
        py <= tile.sheetY + tile.height + 4
      ) {
        onSelectTile(tile);
        return;
      }
    }
  };

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      onClick={handleClick}
      className="pixelated block max-w-full h-auto cursor-pointer"
    />
  );
};

interface TilePixelZoomCanvasProps {
  source: HTMLCanvasElement;
  scale: number;
  showPixelGrid: boolean;
}

const TilePixelZoomCanvas: React.FC<TilePixelZoomCanvasProps> = ({
  source,
  scale,
  showPixelGrid,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = source.width * scale;
  const h = source.height * scale;

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0, w, h);

    if (showPixelGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 1; x < source.width; x++) {
        const px = x * scale + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
      }
      for (let y = 1; y < source.height; y++) {
        const py = y * scale + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [source, scale, showPixelGrid, w, h]);

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      className="pixelated block max-w-full h-auto"
      style={{ width: w, height: h }}
    />
  );
};

/**
 * Interactive preview assembling Row 1–4 hex tiles into a compact pointy-top arena flank
 * bridging seamlessly with neutral ash gray (#3A3A42), with optional sample units on top.
 */
const AssembledHexBoardPreview: React.FC<{
  tilesetId: EnvTilesetId;
  showUnits: boolean;
  tileCanvases: Record<string, HTMLCanvasElement>;
  selectedTileId: string;
  activeStrokeRgba: string;
  onSelectTileId: (id: string) => void;
}> = ({
  tilesetId,
  showUnits,
  tileCanvases,
  selectedTileId,
  activeStrokeRgba,
  onSelectTileId,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const boardLayout = useMemo<Array<{ col: number; row: number; tileId: string; unitId?: string }>>(
    () =>
      tilesetId === 'crash_site'
        ? [
            // Robot Crash Site: Neutral Ash center (left) -> Steel-Teal Crash Floor -> East Crash Rim (right)
            { col: 0, row: 0, tileId: 'crash_fade_ash_95' },
            { col: 1, row: 0, tileId: 'crash_fade_ash_75' },
            { col: 2, row: 0, tileId: 'crash_fade_ash_25' },
            { col: 3, row: 0, tileId: 'crash_plain_02' },
            { col: 4, row: 0, tileId: 'crash_edge_north_wall' },
            { col: 5, row: 0, tileId: 'crash_edge_north_wall' },
            // Row 1
            { col: 0, row: 1, tileId: 'crash_fade_ash_95' },
            { col: 1, row: 1, tileId: 'crash_fade_ash_95' },
            { col: 2, row: 1, tileId: 'crash_fade_ash_50' },
            { col: 3, row: 1, tileId: 'crash_detail_plate', unitId: 'z4p' },
            { col: 4, row: 1, tileId: 'crash_detail_scorch' },
            { col: 5, row: 1, tileId: 'crash_edge_east_flank' },
            // Row 2
            { col: 0, row: 2, tileId: 'crash_fade_ash_95' },
            { col: 1, row: 2, tileId: 'crash_fade_ash_75' },
            { col: 2, row: 2, tileId: 'crash_fade_ash_25', unitId: 'e403' },
            { col: 3, row: 2, tileId: 'crash_detail_bolt' },
            { col: 4, row: 2, tileId: 'crash_plain_01', unitId: 'rzr' },
            { col: 5, row: 2, tileId: 'crash_edge_east_flank' },
            // Row 3
            { col: 0, row: 3, tileId: 'crash_fade_ash_95' },
            { col: 1, row: 3, tileId: 'crash_fade_ash_75' },
            { col: 2, row: 3, tileId: 'crash_fade_ash_50' },
            { col: 3, row: 3, tileId: 'crash_plain_03' },
            { col: 4, row: 3, tileId: 'crash_detail_cable' },
            { col: 5, row: 3, tileId: 'crash_edge_south_step' },
          ]
        : [
            // Castle Grounds: West Castle Rim (left) -> Olive-Moss -> Right-Side Ash Blend (right)
            { col: 0, row: 0, tileId: 'edge_north_wall' },
            { col: 1, row: 0, tileId: 'edge_north_wall' },
            { col: 2, row: 0, tileId: 'plain_02' },
            { col: 3, row: 0, tileId: 'fade_ash_25' },
            { col: 4, row: 0, tileId: 'fade_ash_75' },
            { col: 5, row: 0, tileId: 'fade_ash_95' },
            // Row 1
            { col: 0, row: 1, tileId: 'edge_west_flank' },
            { col: 1, row: 1, tileId: 'detail_flower' },
            { col: 2, row: 1, tileId: 'detail_cobble', unitId: 'mage' },
            { col: 3, row: 1, tileId: 'fade_ash_50' },
            { col: 4, row: 1, tileId: 'fade_ash_95' },
            { col: 5, row: 1, tileId: 'fade_ash_95' },
            // Row 2
            { col: 0, row: 2, tileId: 'edge_west_flank' },
            { col: 1, row: 2, tileId: 'plain_01', unitId: 'archer' },
            { col: 2, row: 2, tileId: 'detail_pebbles' },
            { col: 3, row: 2, tileId: 'fade_ash_25', unitId: 'knight' },
            { col: 4, row: 2, tileId: 'fade_ash_75' },
            { col: 5, row: 2, tileId: 'fade_ash_95' },
            // Row 3
            { col: 0, row: 3, tileId: 'edge_south_step' },
            { col: 1, row: 3, tileId: 'detail_crack' },
            { col: 2, row: 3, tileId: 'plain_03' },
            { col: 3, row: 3, tileId: 'fade_ash_50' },
            { col: 4, row: 3, tileId: 'fade_ash_75' },
            { col: 5, row: 3, tileId: 'fade_ash_95' },
          ],
    [tilesetId]
  );

  const scale = 2;
  const pitchX = 36;
  const pitchY = 31;
  const originX = 14;
  const originY = 12;
  const viewW = Math.round((originX * 2 + pitchX * 6.5 + 12) * scale);
  const viewH = Math.round((originY * 2 + pitchY * 3 + ENV_TILE_SIZE) * scale);

  const unitCanvases = useMemo(() => {
    const map: Record<string, HTMLCanvasElement> = {};
    const ids = tilesetId === 'crash_site' ? ['e403', 'z4p', 'rzr'] : ['knight', 'archer', 'mage'];
    const facing = tilesetId === 'crash_site' ? 'SW' : 'SE';
    for (const id of ids) {
      const unit = BATTLER_UNITS.find((u) => u.id === id);
      if (unit) {
        map[id] = unit.drawFn(facing, 'idle', 0);
      }
    }
    return map;
  }, [tilesetId]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0D0E14';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.imageSmoothingEnabled = false;

    for (const cell of boardLayout) {
      const px = (originX + cell.col * pitchX + (cell.row % 2 === 1 ? pitchX / 2 : 0)) * scale;
      const py = (originY + cell.row * pitchY) * scale;
      const tileCanvas = tileCanvases[cell.tileId];
      if (tileCanvas) {
        ctx.drawImage(
          tileCanvas,
          px,
          py,
          ENV_TILE_SIZE * scale,
          ENV_TILE_SIZE * scale
        );
      }
      if (cell.tileId === selectedTileId) {
        ctx.save();
        ctx.strokeStyle = activeStrokeRgba;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(
          px + 5 * scale,
          py + 3 * scale,
          (ENV_TILE_SIZE - 10) * scale,
          (ENV_TILE_SIZE - 6) * scale
        );
        ctx.restore();
      }
    }

    if (showUnits) {
      for (const cell of boardLayout) {
        if (!cell.unitId) continue;
        const uc = unitCanvases[cell.unitId];
        if (!uc) continue;
        const px = (originX + cell.col * pitchX + (cell.row % 2 === 1 ? pitchX / 2 : 0)) * scale;
        const py = (originY + cell.row * pitchY) * scale;
        const uw = 54;
        const uh = 54;
        ctx.drawImage(
          uc,
          px + (ENV_TILE_SIZE * scale - uw) / 2,
          py + (ENV_TILE_SIZE * scale - uh) / 2 - 12,
          uw,
          uh
        );
      }
    }
  }, [
    boardLayout,
    tileCanvases,
    showUnits,
    unitCanvases,
    selectedTileId,
    activeStrokeRgba,
    viewW,
    viewH,
  ]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * (viewW / scale);
    const clickY = ((e.clientY - rect.top) / rect.height) * (viewH / scale);

    let bestDist = Infinity;
    let bestId: string | null = null;
    for (const cell of boardLayout) {
      const cx = originX + cell.col * pitchX + (cell.row % 2 === 1 ? pitchX / 2 : 0) + 23.5;
      const cy = originY + cell.row * pitchY + 23.5;
      const d = Math.hypot(clickX - cx, clickY - cy);
      if (d < 22 && d < bestDist) {
        bestDist = d;
        bestId = cell.tileId;
      }
    }
    if (bestId) onSelectTileId(bestId);
  };

  return (
    <canvas
      ref={canvasRef}
      width={viewW}
      height={viewH}
      onClick={handleClick}
      className="pixelated block w-full h-auto rounded-lg border border-[#262e40] cursor-pointer"
    />
  );
};

export const EnvironmentStudio: React.FC = () => {
  const [tilesetId, setTilesetId] = useState<EnvTilesetId>('crash_site');
  const [selectedId, setSelectedId] = useState<string>(ENV_CRASH_SITE_TILES[0].id);
  const [bgMode, setBgMode] = useState<EnvSheetBgMode>('black');
  const [sheetZoom, setSheetZoom] = useState<2 | 3 | 4>(3);
  const [showGuides, setShowGuides] = useState(true);
  const [showPixelGrid, setShowPixelGrid] = useState(false);
  const [inspectorBackdrop, setInspectorBackdrop] = useState<'black' | 'navy' | 'ash'>('black');
  const [showSampleUnits, setShowSampleUnits] = useState(true);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [packingZip, setPackingZip] = useState(false);

  const cfg = TILESET_CONFIGS[tilesetId];

  const handleSelectTileset = (nextId: EnvTilesetId) => {
    setTilesetId(nextId);
    setSelectedId(TILESET_CONFIGS[nextId].tiles[0].id);
  };

  const selectedTile = useMemo<EnvTileDef>(
    () => cfg.tiles.find((t) => t.id === selectedId) ?? cfg.tiles[0],
    [cfg, selectedId]
  );

  const sheetCanvas = useMemo(() => cfg.makeSheet(bgMode), [cfg, bgMode]);

  const tileCanvases = useMemo(() => {
    const map: Record<string, HTMLCanvasElement> = {};
    for (const tile of cfg.tiles) {
      map[tile.id] = tile.drawFn();
    }
    return map;
  }, [cfg]);

  const selectedCanvas = tileCanvases[selectedTile.id] ?? cfg.tiles[0].drawFn();

  const paletteColors = useMemo(() => extractPaletteColors(sheetCanvas), [sheetCanvas]);

  const rowGroups = useMemo(
    () =>
      cfg.rowHeaders.map((rh) => ({
        title: rh.title,
        subtitle: rh.subtitle,
        tiles: cfg.tiles.filter((t) => t.row === rh.row),
      })),
    [cfg]
  );

  const copyHex = (hexCode: string) => {
    navigator.clipboard?.writeText(hexCode);
    setCopiedHex(hexCode);
    setTimeout(() => setCopiedHex((cur) => (cur === hexCode ? null : cur)), 1400);
  };

  const handleExportTilesetZip = async () => {
    if (packingZip) return;
    setPackingZip(true);
    try {
      const zip = new JSZip();
      const blackSheet = cfg.makeSheet('black');
      const transSheet = cfg.makeSheet('transparent');

      zip.file(`tileset_${cfg.filePrefix}_4x4_black.svg`, canvasToSvgBlob(blackSheet, 1));
      zip.file(`tileset_${cfg.filePrefix}_4x4_transparent.svg`, canvasToSvgBlob(transSheet, 1));

      const [b1, b4, t1, t4] = await Promise.all([
        canvasToPngBlob(blackSheet, 1),
        canvasToPngBlob(blackSheet, 4),
        canvasToPngBlob(transSheet, 1),
        canvasToPngBlob(transSheet, 4),
      ]);
      if (b1) zip.file(`tileset_${cfg.filePrefix}_4x4_black_${ENV_SHEET_W}x${ENV_SHEET_H}_1x.png`, b1);
      if (b4) zip.file(`tileset_${cfg.filePrefix}_4x4_black_${ENV_SHEET_W * 4}x${ENV_SHEET_H * 4}_4x.png`, b4);
      if (t1) zip.file(`tileset_${cfg.filePrefix}_4x4_transparent_${ENV_SHEET_W}x${ENV_SHEET_H}_1x.png`, t1);
      if (t4) zip.file(`tileset_${cfg.filePrefix}_4x4_transparent_${ENV_SHEET_W * 4}x${ENV_SHEET_H * 4}_4x.png`, t4);

      const tilesFolder = zip.folder('individual_tiles');
      if (tilesFolder) {
        for (const tile of cfg.tiles) {
          const c = tileCanvases[tile.id];
          const num = String(tile.index).padStart(2, '0');
          tilesFolder.file(`${num}_${tile.id}_48x48.svg`, canvasToSvgBlob(c, 1));
          const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
          if (p1) tilesFolder.file(`${num}_${tile.id}_48x48_1x.png`, p1);
          if (p4) tilesFolder.file(`${num}_${tile.id}_192x192_4x.png`, p4);
        }
      }

      zip.file(
        `${cfg.filePrefix}_metadata.json`,
        JSON.stringify(cfg.buildMetadata(), null, 2)
      );

      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(blob, cfg.zipFileName);
    } finally {
      setPackingZip(false);
    }
  };

  const inspectorBgClass =
    inspectorBackdrop === 'black'
      ? 'bg-black'
      : inspectorBackdrop === 'navy'
        ? 'bg-[#14102A]'
        : 'bg-[#3A3A42]';

  const tileIndexPad = String(selectedTile.index).padStart(2, '0');
  const isCrash = tilesetId === 'crash_site';

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-8">
      {/* Section Header + Biome Tileset Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className={`flex items-center gap-2 text-xs font-mono uppercase tracking-wider mb-1 ${cfg.accentTextClass}`}>
            <Hexagon className="w-3.5 h-3.5" />
            <span>{cfg.badgeText}</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">{cfg.heading}</h1>
          <p className="text-sm text-[#94a3b8] mt-1 max-w-2xl">{cfg.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Tileset Biome Switcher */}
          <div
            role="group"
            aria-label="Environment Tileset Theme"
            className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-xs"
          >
            {(
              [
                { id: 'crash_site', label: 'Robot Crash Site' },
                { id: 'castle_grounds', label: 'Castle Grounds' },
              ] as const
            ).map((opt) => {
              const active = tilesetId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectTileset(opt.id)}
                  className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                    active
                      ? opt.id === 'crash_site'
                        ? 'bg-[#1F3A40] text-[#2EE6D0] border border-[#2EE6D0]/45'
                        : 'bg-[#2C3325] text-lime-300 border border-lime-400/45'
                      : 'text-[#94a3b8] hover:text-white border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleExportTilesetZip}
            disabled={packingZip}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors cursor-pointer ${
              isCrash ? 'bg-[#2EE6D0] hover:bg-[#5ef0de]' : 'bg-lime-400 hover:bg-lime-300'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>{packingZip ? 'Packing ZIP...' : `Export ${cfg.shortName} ZIP`}</span>
          </button>
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols): Full 4x4 Sprite Sheet + Interactive 4x4 Selector */}
        <div className="xl:col-span-7 space-y-6">
          {/* 4x4 Sheet Viewer Card */}
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Layers className={`w-4 h-4 ${cfg.accentTextClass}`} />
                  <span>4×4 Tile Set Sheet ({ENV_SHEET_W}×{ENV_SHEET_H}px Native)</span>
                </h2>
                <p className="text-xs text-[#94a3b8] mt-0.5">
                  16 equal {ENV_TILE_SIZE}×{ENV_TILE_SIZE}px cells · Click any hex tile to inspect
                </p>
              </div>

              {/* Sheet Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-0.5 bg-[#12161f] border border-[#262e40] rounded-md p-0.5 text-[11px]">
                  {(
                    [
                      { id: 'black', label: 'Black #000' },
                      { id: 'transparent', label: 'Alpha' },
                      { id: 'night', label: 'Night' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBgMode(opt.id)}
                      className={`px-2 py-1 rounded font-medium cursor-pointer transition-colors ${
                        bgMode === opt.id
                          ? 'bg-[#2a3349] text-white'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-0.5 bg-[#12161f] border border-[#262e40] rounded-md p-0.5 text-[11px] font-mono">
                  {([2, 3, 4] as const).map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setSheetZoom(z)}
                      className={`px-2 py-1 rounded font-semibold cursor-pointer transition-colors ${
                        sheetZoom === z
                          ? `bg-[#2a3349] ${cfg.accentTextClass}`
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {z}×
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowGuides((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                    showGuides
                      ? cfg.accentBgActiveClass
                      : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <Grid3X3 className="w-3 h-3" />
                  <span>Guides</span>
                </button>
              </div>
            </div>

            {/* Rendered Sheet */}
            <div
              className="rounded-lg border border-[#262e40] p-4 flex items-center justify-center overflow-auto"
              style={
                bgMode === 'transparent'
                  ? {
                      backgroundImage:
                        'repeating-conic-gradient(#1f2637 0% 25%, #161b28 0% 50%)',
                      backgroundSize: '16px 16px',
                    }
                  : { backgroundColor: bgMode === 'night' ? '#14102A' : '#000000' }
              }
            >
              <EnvSheetCanvas
                sheet={sheetCanvas}
                scale={sheetZoom}
                showGuides={showGuides}
                tiles={cfg.tiles}
                selectedId={selectedTile.id}
                activeStrokeRgba={cfg.guideStrokeRgba}
                onSelectTile={(tile) => setSelectedId(tile.id)}
              />
            </div>

            {/* Sheet Download Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="text-[11px] font-mono text-[#64748b]">
                {ENV_COLS} cols × {ENV_ROWS} rows · {paletteColors.length} palette colors detected
                (max 16)
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    downloadCanvasPng(
                      sheetCanvas,
                      `${cfg.filePrefix}_tileset_4x4_${bgMode}_${ENV_SHEET_W}x${ENV_SHEET_H}_1x.png`,
                      1
                    )
                  }
                  className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                >
                  PNG 1×
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCanvasPng(
                      sheetCanvas,
                      `${cfg.filePrefix}_tileset_4x4_${bgMode}_${ENV_SHEET_W * 4}x${ENV_SHEET_H * 4}_4x.png`,
                      4
                    )
                  }
                  className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                >
                  PNG 4×
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCanvasPng(
                      sheetCanvas,
                      `${cfg.filePrefix}_tileset_4x4_${bgMode}_${ENV_SHEET_W * 8}x${ENV_SHEET_H * 8}_8x.png`,
                      8
                    )
                  }
                  className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                >
                  PNG 8×
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCanvasSvg(sheetCanvas, `${cfg.filePrefix}_tileset_4x4_${bgMode}.svg`, 1)
                  }
                  className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
                >
                  SVG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob([JSON.stringify(cfg.buildMetadata(), null, 2)], {
                        type: 'application/json;charset=utf-8',
                      }),
                      `${cfg.filePrefix}_tileset_metadata.json`
                    )
                  }
                  className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
                >
                  JSON
                </button>
              </div>
            </div>
          </section>

          {/* 4×4 Tile Picker Matrix organized by Row */}
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">All 16 Hex Tiles by Row</h2>
              <span className="text-[11px] font-mono text-[#64748b]">
                48×48px cell · Pointy-Top Hex
              </span>
            </div>

            <div className="space-y-4">
              {rowGroups.map((grp) => (
                <div key={grp.title} className="space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#e2e8f0]">{grp.title}</span>
                    <span className="text-[11px] text-[#64748b]">{grp.subtitle}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {grp.tiles.map((tile) => {
                      const active = tile.id === selectedTile.id;
                      const num = String(tile.index).padStart(2, '0');
                      return (
                        <button
                          key={tile.id}
                          type="button"
                          onClick={() => setSelectedId(tile.id)}
                          className={`p-2.5 rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-2 ${
                            active
                              ? isCrash
                                ? 'bg-[#16272C] border-[#2EE6D0] ring-1 ring-[#2EE6D0]/35'
                                : 'bg-[#202736] border-lime-400 ring-1 ring-lime-400/35'
                              : 'bg-[#12161f] border-[#262e40] hover:border-[#3b4760]'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between text-[10px] font-mono">
                            <span className={active ? `${cfg.accentTextClass} font-bold` : 'text-[#94a3b8]'}>
                              {num}
                            </span>
                            <span className="text-[#64748b]">
                              R{tile.row + 1}·C{tile.col + 1}
                            </span>
                          </div>
                          <div className="w-full py-1.5 rounded bg-black flex items-center justify-center">
                            <DirectCanvas source={tileCanvases[tile.id]} scale={1.5} />
                          </div>
                          <div className="w-full text-center">
                            <div
                              className={`text-xs font-semibold truncate ${
                                active ? 'text-white' : 'text-[#cbd5e1]'
                              }`}
                            >
                              {tile.shortLabel}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column (5 cols): Single Tile Pixel Inspector + Assembled Hex Board Preview */}
        <div className="xl:col-span-5 space-y-6">
          {/* Selected Tile Inspector */}
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className={`text-[11px] font-mono ${cfg.accentTextClass} mb-0.5`}>
                  TILE {tileIndexPad} / 16 · ROW {selectedTile.row + 1}, COL {selectedTile.col + 1}{' '}
                  · 48×48px
                </div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>{selectedTile.name}</span>
                  <span
                    className="w-2.5 h-2.5 rounded-xs inline-block border border-white/20"
                    style={{ backgroundColor: selectedTile.accentHex }}
                  />
                </h2>
                <p className="text-xs text-[#94a3b8] mt-0.5">
                  {selectedTile.groupLabel} · Sheet ({selectedTile.sheetX}, {selectedTile.sheetY})
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowPixelGrid((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors shrink-0 ${
                  showPixelGrid
                    ? cfg.accentBgActiveClass
                    : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                }`}
              >
                <Grid3X3 className="w-3 h-3" />
                <span>1px Grid</span>
              </button>
            </div>

            <div
              className={`rounded-lg ${inspectorBgClass} border border-[#262e40] p-5 flex items-center justify-center min-h-[260px]`}
            >
              <TilePixelZoomCanvas
                source={selectedCanvas}
                scale={5}
                showPixelGrid={showPixelGrid}
              />
            </div>

            {/* Surface Check Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-[#94a3b8]">Surface check (5× zoom)</span>
              <div className="flex items-center gap-1 bg-[#12161f] border border-[#262e40] rounded-md p-0.5">
                {(
                  [
                    { id: 'black', label: 'Black #000' },
                    { id: 'navy', label: 'Night #14102A' },
                    { id: 'ash', label: 'Ash #3A3A42' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setInspectorBackdrop(opt.id)}
                    className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                      inspectorBackdrop === opt.id
                        ? 'bg-[#2a3349] text-white'
                        : 'text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedTile.description}</p>

            {/* Individual Tile Exports */}
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  downloadCanvasPng(
                    selectedCanvas,
                    `${tileIndexPad}_${selectedTile.id}_48x48_1x.png`,
                    1
                  )
                }
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>1×</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCanvasPng(
                    selectedCanvas,
                    `${tileIndexPad}_${selectedTile.id}_192x192_4x.png`,
                    4
                  )
                }
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>4×</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCanvasPng(
                    selectedCanvas,
                    `${tileIndexPad}_${selectedTile.id}_384x384_8x.png`,
                    8
                  )
                }
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>8×</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCanvasSvg(selectedCanvas, `${tileIndexPad}_${selectedTile.id}_48x48.svg`, 1)
                }
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>SVG</span>
              </button>
            </div>
          </section>

          {/* Interactive Assembled Board Transition Preview */}
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Eye className={`w-4 h-4 ${cfg.accentTextClass}`} />
                  <span>Assembled Board Transition Preview</span>
                </h3>
                <p className="text-[11px] text-[#94a3b8] mt-0.5">
                  {isCrash
                    ? 'Neutral ash center (left) → scorched steel-teal floor → dark crash edge (right)'
                    : 'Outer edge rim (left) → olive-moss grounds → neutral ash gray center (right)'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSampleUnits((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                  showSampleUnits
                    ? cfg.accentBgActiveClass
                    : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                }`}
              >
                <Users className="w-3 h-3" />
                <span>Sample Units</span>
              </button>
            </div>

            <AssembledHexBoardPreview
              tilesetId={tilesetId}
              showUnits={showSampleUnits}
              tileCanvases={tileCanvases}
              selectedTileId={selectedTile.id}
              activeStrokeRgba={cfg.guideStrokeRgba}
              onSelectTileId={(id) => setSelectedId(id)}
            />
          </section>
        </div>
      </div>

      {/* Bottom Palette Verification Strip */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">
              {cfg.shortName} Palette ({cfg.swatches.length} Tile Colors + #000000 Sheet Background)
            </h3>
            <p className="text-xs text-[#94a3b8]">
              Calm low-contrast palette so units stand out cleanly · Click any swatch to copy hex
            </p>
          </div>
          <span className={`text-xs font-mono ${cfg.accentTextClass}`}>
            {cfg.swatches.length} / 16 Asset Colors
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2">
          {cfg.swatches.map((sw) => {
            const copied = copiedHex === sw.hex;
            return (
              <button
                key={sw.hex}
                type="button"
                onClick={() => copyHex(sw.hex)}
                className="flex items-center gap-2 p-2 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4760] text-left cursor-pointer transition-colors"
              >
                <span
                  className="w-6 h-6 rounded border border-white/15 shrink-0"
                  style={{ backgroundColor: sw.hex }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1 text-[11px] font-mono text-white">
                    <span>{sw.hex}</span>
                    {copied ? (
                      <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                    ) : (
                      <Copy className="w-3 h-3 text-[#64748b] shrink-0" />
                    )}
                  </div>
                  <div className="text-[10px] text-[#94a3b8] truncate">{sw.name}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
