import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Grid3X3,
  Image as ImageIcon,
  Layers,
  Maximize2,
  MousePointerClick,
} from 'lucide-react';
import {
  GAME_UI_PANELS,
  GAME_UI_SWATCHES,
  GameUiPanelDef,
  UI_PANEL_SIZE,
  UI_SHEET_GAP,
  UI_SHEET_H,
  UI_SHEET_MARGIN,
  UI_SHEET_W,
  UiSheetBgMode,
  buildGameUiMetadata,
  makeGameUiPanelSheet,
  renderStretchedNineSlice,
} from '../engine/gameUiSprites';
import {
  ButtonState,
  ButtonVariant,
  GAME_UI_BUTTONS,
  GAME_UI_BUTTON_SWATCHES,
  GameUiButtonDef,
  UI_BTN_SHEET_H,
  UI_BTN_SHEET_W,
  buildGameUiButtonMetadata,
  makeGameUiButtonSheet,
  renderStretchedButton,
} from '../engine/gameUiButtons';
import {
  GAME_UI_ICONS,
  GAME_UI_ICON_SWATCHES,
  UI_ICON_SHEET_H,
  UI_ICON_SHEET_W,
  buildGameUiIconMetadata,
  makeGameUiIconSheet,
} from '../engine/gameUiIcons';
import { extractPaletteColors } from '../engine/pixel';
import { canvasToPngBlob, canvasToSvgBlob, downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';
import {
  IconInspectorColumn,
  IconSelectorGrids,
  IconSheetCanvas,
  IconSheetExportButtons,
} from './GameUiIconsPanel';

type UiSheetTab = 'panels' | 'buttons' | 'icons';

const PANEL_STRETCH_PRESETS = [
  { label: 'Button', w: 128, h: 48 },
  { label: 'Tooltip', w: 136, h: 64 },
  { label: 'List', w: 140, h: 112 },
  { label: 'Card', w: 112, h: 128 },
  { label: 'Modal', w: 192, h: 120 },
] as const;

const BTN_STRETCH_PRESETS = [
  { label: 'Native', w: 64, h: 20 },
  { label: 'Menu', w: 108, h: 22 },
  { label: 'Wide', w: 148, h: 24 },
  { label: 'Tall', w: 120, h: 34 },
] as const;

/* -------------------------------------------------------------------------- */
/*  Panel Sheet Preview & Inspector Canvases                                  */
/* -------------------------------------------------------------------------- */

interface PanelSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  selectedId: string;
  onSelectPanel: (panel: GameUiPanelDef) => void;
}

const PanelSheetCanvas: React.FC<PanelSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  selectedId,
  onSelectPanel,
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
      for (const panel of GAME_UI_PANELS) {
        const ox = (UI_SHEET_MARGIN + panel.col * (UI_PANEL_SIZE + UI_SHEET_GAP)) * scale;
        const oy = (UI_SHEET_MARGIN + panel.row * (UI_PANEL_SIZE + UI_SHEET_GAP)) * scale;
        const pw = panel.width * scale;
        const ph = panel.height * scale;
        const { left, right, top, bottom, topNotchWidth } = panel.slice;

        ctx.save();
        ctx.strokeStyle =
          panel.id === selectedId ? 'rgba(242, 194, 141, 0.95)' : 'rgba(138, 132, 168, 0.45)';
        ctx.lineWidth = panel.id === selectedId ? 2 : 1;
        ctx.strokeRect(ox - 1, oy - 1, pw + 2, ph + 2);

        ctx.strokeStyle = 'rgba(46, 230, 208, 0.72)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);

        const lx = Math.round(ox + left * scale) + 0.5;
        const rx = Math.round(ox + (panel.width - right) * scale) + 0.5;
        const ty = Math.round(oy + top * scale) + 0.5;
        const by = Math.round(oy + (panel.height - bottom) * scale) + 0.5;

        ctx.beginPath();
        ctx.moveTo(lx, oy);
        ctx.lineTo(lx, oy + ph);
        ctx.moveTo(rx, oy);
        ctx.lineTo(rx, oy + ph);
        ctx.moveTo(ox, ty);
        ctx.lineTo(ox + pw, ty);
        ctx.moveTo(ox, by);
        ctx.lineTo(ox + pw, by);
        ctx.stroke();

        if (topNotchWidth) {
          const nStart = Math.floor((panel.width - topNotchWidth) / 2);
          const nx0 = Math.round(ox + nStart * scale) + 0.5;
          const nx1 = Math.round(ox + (nStart + topNotchWidth) * scale) + 0.5;
          ctx.strokeStyle = 'rgba(242, 194, 141, 0.85)';
          ctx.beginPath();
          ctx.moveTo(nx0, oy);
          ctx.lineTo(nx0, ty);
          ctx.moveTo(nx1, oy);
          ctx.lineTo(nx1, ty);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }, [sheet, scale, showGuides, selectedId, w, h]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * sheet.width;
    const py = ((e.clientY - rect.top) / rect.height) * sheet.height;

    for (const panel of GAME_UI_PANELS) {
      const ox = UI_SHEET_MARGIN + panel.col * (UI_PANEL_SIZE + UI_SHEET_GAP);
      const oy = UI_SHEET_MARGIN + panel.row * (UI_PANEL_SIZE + UI_SHEET_GAP);
      if (px >= ox - 4 && px <= ox + panel.width + 4 && py >= oy - 4 && py <= oy + panel.height + 4) {
        onSelectPanel(panel);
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

/* -------------------------------------------------------------------------- */
/*  Button Sheet Preview & Interactive Live Button                            */
/* -------------------------------------------------------------------------- */

interface ButtonSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  selectedId: string;
  onSelectButton: (btn: GameUiButtonDef) => void;
}

const ButtonSheetCanvas: React.FC<ButtonSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  selectedId,
  onSelectButton,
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
      for (const btn of GAME_UI_BUTTONS) {
        const ox = btn.sheetX * scale;
        const oy = btn.sheetY * scale;
        const bw = btn.width * scale;
        const bh = btn.height * scale;
        const { left, right, top, bottom } = btn.slice;

        ctx.save();
        ctx.strokeStyle =
          btn.id === selectedId ? 'rgba(242, 194, 141, 0.95)' : 'rgba(138, 132, 168, 0.45)';
        ctx.lineWidth = btn.id === selectedId ? 2 : 1;
        ctx.strokeRect(ox - 1, oy - 1, bw + 2, bh + 2);

        if (!btn.hasCloseCross) {
          ctx.strokeStyle = 'rgba(46, 230, 208, 0.72)';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);

          const lx = Math.round(ox + left * scale) + 0.5;
          const rx = Math.round(ox + (btn.width - right) * scale) + 0.5;
          const ty = Math.round(oy + top * scale) + 0.5;
          const by = Math.round(oy + (btn.height - bottom) * scale) + 0.5;

          ctx.beginPath();
          ctx.moveTo(lx, oy);
          ctx.lineTo(lx, oy + bh);
          ctx.moveTo(rx, oy);
          ctx.lineTo(rx, oy + bh);
          ctx.moveTo(ox, ty);
          ctx.lineTo(ox + bw, ty);
          ctx.moveTo(ox, by);
          ctx.lineTo(ox + bw, by);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }, [sheet, scale, showGuides, selectedId, w, h]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * sheet.width;
    const py = ((e.clientY - rect.top) / rect.height) * sheet.height;

    for (const btn of GAME_UI_BUTTONS) {
      if (
        px >= btn.sheetX - 4 &&
        px <= btn.sheetX + btn.width + 4 &&
        py >= btn.sheetY - 4 &&
        py <= btn.sheetY + btn.height + 4
      ) {
        onSelectButton(btn);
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

interface InteractivePixelButtonProps {
  variant: ButtonVariant;
  nativeW: number;
  nativeH: number;
  scale?: number;
  disabled?: boolean;
  ariaLabel: string;
}

const InteractivePixelButton: React.FC<InteractivePixelButtonProps> = ({
  variant,
  nativeW,
  nativeH,
  scale = 2,
  disabled = false,
  ariaLabel,
}) => {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  const effectiveState: ButtonState =
    disabled && variant !== 'close'
      ? 'disabled'
      : pressed
        ? 'pressed'
        : hovered
          ? 'hover'
          : 'normal';

  const sprite = useMemo(() => {
    const def =
      GAME_UI_BUTTONS.find((b) => b.variant === variant && b.state === effectiveState) ??
      GAME_UI_BUTTONS.find((b) => b.variant === variant && b.state === 'normal')!;
    if (nativeW === def.width && nativeH === def.height) {
      return def.drawFn();
    }
    return renderStretchedButton(def, nativeW, nativeH);
  }, [variant, effectiveState, nativeW, nativeH]);

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled && variant !== 'close'}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setPressed(false);
      }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onBlur={() => {
        setHovered(false);
        setPressed(false);
      }}
      className={`p-0 bg-transparent border-0 select-none focus:outline-none ${
        disabled && variant !== 'close' ? 'cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <DirectCanvas source={sprite} scale={scale} />
    </button>
  );
};

/* -------------------------------------------------------------------------- */
/*  Shared Zoom Inspector Canvas with Optional 9-Slice Guides                 */
/* -------------------------------------------------------------------------- */

interface ZoomSliceCanvasProps {
  source: HTMLCanvasElement;
  scale: number;
  slice: { left: number; right: number; top: number; bottom: number; topNotchWidth?: number };
  showGuides: boolean;
  hideInnerGuides?: boolean;
}

const ZoomSliceCanvas: React.FC<ZoomSliceCanvasProps> = ({
  source,
  scale,
  slice,
  showGuides,
  hideInnerGuides = false,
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

    if (showGuides && !hideInnerGuides) {
      const { left, right, top, bottom, topNotchWidth } = slice;
      ctx.save();
      ctx.strokeStyle = 'rgba(46, 230, 208, 0.85)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);

      const lx = Math.round(left * scale) + 0.5;
      const rx = Math.round((source.width - right) * scale) + 0.5;
      const ty = Math.round(top * scale) + 0.5;
      const by = Math.round((source.height - bottom) * scale) + 0.5;

      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, h);
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx, h);
      ctx.moveTo(0, ty);
      ctx.lineTo(w, ty);
      ctx.moveTo(0, by);
      ctx.lineTo(w, by);
      ctx.stroke();

      if (topNotchWidth) {
        const nStart = Math.floor((source.width - topNotchWidth) / 2);
        const nx0 = Math.round(nStart * scale) + 0.5;
        const nx1 = Math.round((nStart + topNotchWidth) * scale) + 0.5;
        ctx.strokeStyle = 'rgba(242, 194, 141, 0.9)';
        ctx.beginPath();
        ctx.moveTo(nx0, 0);
        ctx.lineTo(nx0, ty);
        ctx.moveTo(nx1, 0);
        ctx.lineTo(nx1, ty);
        ctx.stroke();
      }
      ctx.restore();
    }
  }, [source, scale, slice, showGuides, hideInnerGuides, w, h]);

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      className="pixelated block max-w-full h-auto"
    />
  );
};

/* -------------------------------------------------------------------------- */
/*  Main Game UI Studio Component                                             */
/* -------------------------------------------------------------------------- */

export const GameUiStudio: React.FC = () => {
  const [activeSheet, setActiveSheet] = useState<UiSheetTab>('icons');
  const [bgMode, setBgMode] = useState<UiSheetBgMode>('black');
  const [sheetZoom, setSheetZoom] = useState<2 | 3 | 4>(4);
  const [showGuides, setShowGuides] = useState<boolean>(false);
  const [showInspectorGuides, setShowInspectorGuides] = useState<boolean>(true);
  const [showRef, setShowRef] = useState<boolean>(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [packingZip, setPackingZip] = useState<boolean>(false);

  // Panels state
  const [selectedPanelId, setSelectedPanelId] = useState<string>(GAME_UI_PANELS[0].id);
  const [panelStretchW, setPanelStretchW] = useState<number>(140);
  const [panelStretchH, setPanelStretchH] = useState<number>(84);

  // Buttons state
  const [selectedBtnId, setSelectedBtnId] = useState<string>(GAME_UI_BUTTONS[0].id);
  const [btnStretchW, setBtnStretchW] = useState<number>(108);
  const [btnStretchH, setBtnStretchH] = useState<number>(22);
  const [benchDisabled, setBenchDisabled] = useState<boolean>(false);

  // Badges & Icons state
  const [selectedIconId, setSelectedIconId] = useState<string>(GAME_UI_ICONS[0].id);

  const selectedPanel = useMemo(
    () => GAME_UI_PANELS.find((p) => p.id === selectedPanelId) ?? GAME_UI_PANELS[0],
    [selectedPanelId]
  );

  const selectedBtn = useMemo(
    () => GAME_UI_BUTTONS.find((b) => b.id === selectedBtnId) ?? GAME_UI_BUTTONS[0],
    [selectedBtnId]
  );

  const selectedIcon = useMemo(
    () => GAME_UI_ICONS.find((i) => i.id === selectedIconId) ?? GAME_UI_ICONS[0],
    [selectedIconId]
  );

  // Sheets
  const panelSheetCanvas = useMemo(() => makeGameUiPanelSheet(bgMode), [bgMode]);
  const panelTransSheet = useMemo(() => makeGameUiPanelSheet('transparent'), []);
  const buttonSheetCanvas = useMemo(() => makeGameUiButtonSheet(bgMode), [bgMode]);
  const buttonTransSheet = useMemo(() => makeGameUiButtonSheet('transparent'), []);
  const iconSheetCanvas = useMemo(() => makeGameUiIconSheet(bgMode), [bgMode]);
  const iconTransSheet = useMemo(() => makeGameUiIconSheet('transparent'), []);

  const currentSheetCanvas =
    activeSheet === 'icons'
      ? iconSheetCanvas
      : activeSheet === 'buttons'
        ? buttonSheetCanvas
        : panelSheetCanvas;
  const currentTransSheet =
    activeSheet === 'icons'
      ? iconTransSheet
      : activeSheet === 'buttons'
        ? buttonTransSheet
        : panelTransSheet;
  const currentSwatches =
    activeSheet === 'icons'
      ? GAME_UI_ICON_SWATCHES
      : activeSheet === 'buttons'
        ? GAME_UI_BUTTON_SWATCHES
        : GAME_UI_SWATCHES;

  const extractedColors = useMemo(
    () => extractPaletteColors(currentSheetCanvas),
    [currentSheetCanvas]
  );
  const assetColorCount = useMemo(
    () => extractPaletteColors(currentTransSheet).length,
    [currentTransSheet]
  );

  const stretchedPanelCanvas = useMemo(
    () => renderStretchedNineSlice(selectedPanel, panelStretchW, panelStretchH),
    [selectedPanel, panelStretchW, panelStretchH]
  );

  const isSelectedSquare = selectedBtn.width === selectedBtn.height;
  const stretchedBtnCanvas = useMemo(() => {
    const w = isSelectedSquare ? Math.max(20, Math.min(64, btnStretchW)) : btnStretchW;
    const h = isSelectedSquare ? w : btnStretchH;
    return renderStretchedButton(selectedBtn, w, h);
  }, [selectedBtn, isSelectedSquare, btnStretchW, btnStretchH]);

  const handleCopyHex = (hexVal: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(hexVal).catch(() => {});
    }
    setCopiedHex(hexVal);
    window.setTimeout(() => {
      setCopiedHex((prev) => (prev === hexVal ? null : prev));
    }, 1400);
  };

  const handleDownloadUiZip = async () => {
    if (packingZip) return;
    setPackingZip(true);
    try {
      const zip = new JSZip();

      // 1. Panel frames sheet + individuals
      const pFolder = zip.folder('panels');
      if (pFolder) {
        const pb = makeGameUiPanelSheet('black');
        const pt = makeGameUiPanelSheet('transparent');
        const [b1, b4, b8, t1, t4] = await Promise.all([
          canvasToPngBlob(pb, 1),
          canvasToPngBlob(pb, 4),
          canvasToPngBlob(pb, 8),
          canvasToPngBlob(pt, 1),
          canvasToPngBlob(pt, 4),
        ]);
        if (b1) pFolder.file('ui_panel_sheet_3x2_black_1x.png', b1);
        if (b4) pFolder.file('ui_panel_sheet_3x2_black_4x.png', b4);
        if (b8) pFolder.file('ui_panel_sheet_3x2_black_8x.png', b8);
        if (t1) pFolder.file('ui_panel_sheet_3x2_transparent_1x.png', t1);
        if (t4) pFolder.file('ui_panel_sheet_3x2_transparent_4x.png', t4);
        pFolder.file('ui_panel_sheet_3x2_black.svg', canvasToSvgBlob(pb, 1));
        pFolder.file('ui_panel_sheet_3x2_transparent.svg', canvasToSvgBlob(pt, 1));

        const f1 = pFolder.folder('individual_1x');
        const f4 = pFolder.folder('individual_4x');
        const fSvg = pFolder.folder('individual_svg');
        for (const panel of GAME_UI_PANELS) {
          const c = panel.drawFn();
          const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
          const prefix = `0${panel.index}_${panel.id}`;
          if (p1 && f1) f1.file(`${prefix}_48x48_1x.png`, p1);
          if (p4 && f4) f4.file(`${prefix}_48x48_4x.png`, p4);
          if (fSvg) fSvg.file(`${prefix}_48x48.svg`, canvasToSvgBlob(c, 1));
        }
        pFolder.file('nine_slice_metadata.json', JSON.stringify(buildGameUiMetadata(), null, 2));
      }

      // 2. Button frames sheet + individuals
      const bFolder = zip.folder('buttons');
      if (bFolder) {
        const bb = makeGameUiButtonSheet('black');
        const bt = makeGameUiButtonSheet('transparent');
        const [b1, b4, b8, t1, t4] = await Promise.all([
          canvasToPngBlob(bb, 1),
          canvasToPngBlob(bb, 4),
          canvasToPngBlob(bb, 8),
          canvasToPngBlob(bt, 1),
          canvasToPngBlob(bt, 4),
        ]);
        if (b1) bFolder.file('ui_button_sheet_4x4_black_1x.png', b1);
        if (b4) bFolder.file('ui_button_sheet_4x4_black_4x.png', b4);
        if (b8) bFolder.file('ui_button_sheet_4x4_black_8x.png', b8);
        if (t1) bFolder.file('ui_button_sheet_4x4_transparent_1x.png', t1);
        if (t4) bFolder.file('ui_button_sheet_4x4_transparent_4x.png', t4);
        bFolder.file('ui_button_sheet_4x4_black.svg', canvasToSvgBlob(bb, 1));
        bFolder.file('ui_button_sheet_4x4_transparent.svg', canvasToSvgBlob(bt, 1));

        const f1 = bFolder.folder('individual_1x');
        const f4 = bFolder.folder('individual_4x');
        const fSvg = bFolder.folder('individual_svg');
        for (const btn of GAME_UI_BUTTONS) {
          const c = btn.drawFn();
          const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
          const num = String(btn.index).padStart(2, '0');
          const prefix = `${num}_${btn.id}_${btn.width}x${btn.height}`;
          if (p1 && f1) f1.file(`${prefix}_1x.png`, p1);
          if (p4 && f4) f4.file(`${prefix}_4x.png`, p4);
          if (fSvg) fSvg.file(`${prefix}.svg`, canvasToSvgBlob(c, 1));
        }
        bFolder.file(
          'button_nine_slice_metadata.json',
          JSON.stringify(buildGameUiButtonMetadata(), null, 2)
        );
      }

      // 3. Rank badges & status icons sheet + individuals
      const iFolder = zip.folder('badges_and_icons');
      if (iFolder) {
        const ib = makeGameUiIconSheet('black');
        const it = makeGameUiIconSheet('transparent');
        const [b1, b4, b8, t1, t4] = await Promise.all([
          canvasToPngBlob(ib, 1),
          canvasToPngBlob(ib, 4),
          canvasToPngBlob(ib, 8),
          canvasToPngBlob(it, 1),
          canvasToPngBlob(it, 4),
        ]);
        if (b1) iFolder.file('ui_badges_icons_sheet_black_1x.png', b1);
        if (b4) iFolder.file('ui_badges_icons_sheet_black_4x.png', b4);
        if (b8) iFolder.file('ui_badges_icons_sheet_black_8x.png', b8);
        if (t1) iFolder.file('ui_badges_icons_sheet_transparent_1x.png', t1);
        if (t4) iFolder.file('ui_badges_icons_sheet_transparent_4x.png', t4);
        iFolder.file('ui_badges_icons_sheet_black.svg', canvasToSvgBlob(ib, 1));
        iFolder.file('ui_badges_icons_sheet_transparent.svg', canvasToSvgBlob(it, 1));

        const f1 = iFolder.folder('individual_1x');
        const f4 = iFolder.folder('individual_4x');
        const fSvg = iFolder.folder('individual_svg');
        for (const ic of GAME_UI_ICONS) {
          const c = ic.drawFn();
          const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
          const num = String(ic.index).padStart(2, '0');
          const prefix = `${num}_${ic.id}_16x16`;
          if (p1 && f1) f1.file(`${prefix}_1x.png`, p1);
          if (p4 && f4) f4.file(`${prefix}_4x.png`, p4);
          if (fSvg) fSvg.file(`${prefix}.svg`, canvasToSvgBlob(c, 1));
        }
        iFolder.file(
          'badges_icons_metadata.json',
          JSON.stringify(buildGameUiIconMetadata(), null, 2)
        );
      }

      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(blob, 'magic-and-machines-ui-kit.zip');
    } finally {
      setPackingZip(false);
    }
  };

  const bgContainerClass =
    bgMode === 'black' ? 'bg-black' : bgMode === 'night' ? 'bg-[#14102A]' : 'checker-bg';

  const buttonRowGroups = useMemo(
    () => [
      {
        title: 'Row 1 · Primary (Peach)',
        size: '64×20',
        items: GAME_UI_BUTTONS.filter((b) => b.variant === 'primary'),
      },
      {
        title: 'Row 2 · Secondary (Purple)',
        size: '64×20',
        items: GAME_UI_BUTTONS.filter((b) => b.variant === 'secondary'),
      },
      {
        title: 'Row 3 · Danger (Muted Red)',
        size: '64×20',
        items: GAME_UI_BUTTONS.filter((b) => b.variant === 'danger'),
      },
      {
        title: 'Row 4 · Square Icon & Close',
        size: '20×20',
        items: GAME_UI_BUTTONS.filter((b) => b.variant === 'icon' || b.variant === 'close'),
      },
    ],
    []
  );

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-7 space-y-6">
      {/* Studio Header + Sheet Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 text-xs font-medium text-[#F2C28D] uppercase tracking-wider mb-1">
            <Layers className="w-3.5 h-3.5" />
            <span>Calm Night UI Kit · 9-Slice Sprite Sheets</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {activeSheet === 'icons'
              ? 'Rank Badges & Status Icons'
              : activeSheet === 'buttons'
                ? 'Button Frames Sheet'
                : 'Panel Frames Sheet'}
          </h1>
          <p className="text-sm text-[#94a3b8] mt-1">
            {activeSheet === 'icons' ? (
              <>
                6 rank badges + 16 status icons (<span className="text-[#E8E0D0]">16×16</span>{' '}
                native) · 6-in-a-row + <span className="text-[#E8E0D0]">8×2</span> grid · outline{' '}
                <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span> · zero text
              </>
            ) : activeSheet === 'buttons' ? (
              <>
                19 flat front-facing pixel-art button frames (
                <span className="text-[#E8E0D0]">64×20</span> wide &amp;{' '}
                <span className="text-[#E8E0D0]">20×20</span> square) ·{' '}
                <span className="text-[#E8E0D0]">4×4</span> layout · outline{' '}
                <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span> · zero text
              </>
            ) : (
              <>
                6 flat front-facing <span className="text-[#E8E0D0]">48×48</span> pixel-art frames
                in a <span className="text-[#E8E0D0]">3×2</span> sheet · outline{' '}
                <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span> · zero text
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Sub-sheet Segmented Switcher */}
          <div
            role="tablist"
            aria-label="Game UI Sprite Sheets"
            className="flex items-center bg-[#181d29] border border-[#262e40] rounded-lg p-1 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSheet === 'panels'}
              onClick={() => {
                setActiveSheet('panels');
                setSheetZoom(3);
              }}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                activeSheet === 'panels'
                  ? 'bg-[#2A2347] text-[#F2C28D] border border-[#3B3360]'
                  : 'text-[#94a3b8] hover:text-white border border-transparent'
              }`}
            >
              Panels <span className="font-mono text-[10px] opacity-75 ml-0.5">3×2</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSheet === 'buttons'}
              onClick={() => {
                setActiveSheet('buttons');
                setSheetZoom(3);
              }}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                activeSheet === 'buttons'
                  ? 'bg-[#2A2347] text-[#F2C28D] border border-[#3B3360]'
                  : 'text-[#94a3b8] hover:text-white border border-transparent'
              }`}
            >
              Buttons <span className="font-mono text-[10px] opacity-75 ml-0.5">4×4</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSheet === 'icons'}
              onClick={() => {
                setActiveSheet('icons');
                setSheetZoom(4);
              }}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                activeSheet === 'icons'
                  ? 'bg-[#2A2347] text-[#F2C28D] border border-[#3B3360]'
                  : 'text-[#94a3b8] hover:text-white border border-transparent'
              }`}
            >
              Badges &amp; Icons{' '}
              <span className="font-mono text-[10px] opacity-75 ml-0.5">16×16</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadUiZip}
            disabled={packingZip}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#F2C28D] hover:bg-[#f6d0a5] disabled:opacity-60 text-[#14102A] text-xs font-bold transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{packingZip ? 'Packing UI Kit...' : 'Download Full UI Kit (ZIP)'}</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Full Sheet Showcase + Selector */}
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl overflow-hidden">
            {/* Sheet Controls Toolbar */}
            <div className="px-4 py-3 border-b border-[#262e40] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-white">
                  {activeSheet === 'icons'
                    ? 'Badges & Icons Sheet'
                    : activeSheet === 'buttons'
                      ? '4×4 Button Sheet'
                      : '3×2 Panel Sheet'}
                </span>
                <span className="text-[11px] font-mono text-[#8A84A8]">
                  {activeSheet === 'icons'
                    ? `${UI_ICON_SHEET_W}×${UI_ICON_SHEET_H}px native`
                    : activeSheet === 'buttons'
                      ? `${UI_BTN_SHEET_W}×${UI_BTN_SHEET_H}px native`
                      : `${UI_SHEET_W}×${UI_SHEET_H}px native`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Background Mode */}
                <div
                  role="group"
                  aria-label="Sheet Background"
                  className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
                >
                  {(
                    [
                      { id: 'black', label: 'Black #000' },
                      { id: 'transparent', label: 'Alpha' },
                      { id: 'night', label: 'Navy' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBgMode(opt.id)}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                        bgMode === opt.id
                          ? 'bg-[#2A2347] text-[#F2C28D] border border-[#3B3360]'
                          : 'text-[#94a3b8] hover:text-white border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Zoom */}
                <div
                  role="group"
                  aria-label="Sheet Zoom"
                  className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
                >
                  {([2, 3, 4] as const).map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setSheetZoom(z)}
                      className={`px-2 py-1 rounded-md font-mono font-semibold transition-colors cursor-pointer ${
                        sheetZoom === z
                          ? 'bg-[#262e40] text-white'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {z}×
                    </button>
                  ))}
                </div>

                {/* 9-Slice Guide Toggle */}
                <button
                  type="button"
                  onClick={() => setShowGuides((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    showGuides
                      ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/50 text-[#2EE6D0]'
                      : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span>{activeSheet === 'icons' ? 'Cell Boxes' : 'Slice Guides'}</span>
                </button>
              </div>
            </div>

            {/* Canvas Stage */}
            <div
              className={`${bgContainerClass} p-6 flex items-center justify-center overflow-x-auto min-h-[340px]`}
            >
              {activeSheet === 'icons' ? (
                <IconSheetCanvas
                  sheet={iconSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  selectedId={selectedIcon.id}
                  onSelectIcon={(ic) => setSelectedIconId(ic.id)}
                />
              ) : activeSheet === 'buttons' ? (
                <ButtonSheetCanvas
                  sheet={buttonSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  selectedId={selectedBtn.id}
                  onSelectButton={(b) => setSelectedBtnId(b.id)}
                />
              ) : (
                <PanelSheetCanvas
                  sheet={panelSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  selectedId={selectedPanel.id}
                  onSelectPanel={(p) => setSelectedPanelId(p.id)}
                />
              )}
            </div>

            {/* Sheet Export Bar */}
            <div className="px-4 py-3 border-t border-[#262e40] bg-[#141925] flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[#94a3b8]">
                Click any {activeSheet === 'icons' ? 'icon' : 'frame'} to inspect · exports never
                include guide overlays
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {activeSheet === 'icons' ? (
                  <IconSheetExportButtons sheet={iconSheetCanvas} bgMode={bgMode} />
                ) : activeSheet === 'buttons' ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCanvasPng(
                          buttonSheetCanvas,
                          `ui_buttons_4x4_${bgMode}_${UI_BTN_SHEET_W}x${UI_BTN_SHEET_H}_1x.png`,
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
                          buttonSheetCanvas,
                          `ui_buttons_4x4_${bgMode}_${UI_BTN_SHEET_W * 4}x${UI_BTN_SHEET_H * 4}_4x.png`,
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
                          buttonSheetCanvas,
                          `ui_buttons_4x4_${bgMode}_${UI_BTN_SHEET_W * 8}x${UI_BTN_SHEET_H * 8}_8x.png`,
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
                        downloadCanvasSvg(buttonSheetCanvas, `ui_buttons_4x4_${bgMode}.svg`, 1)
                      }
                      className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
                    >
                      SVG
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadBlob(
                          new Blob([JSON.stringify(buildGameUiButtonMetadata(), null, 2)], {
                            type: 'application/json;charset=utf-8',
                          }),
                          'magic_and_machines_ui_buttons_9slice.json'
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
                    >
                      JSON
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCanvasPng(
                          panelSheetCanvas,
                          `ui_panels_3x2_${bgMode}_${UI_SHEET_W}x${UI_SHEET_H}_1x.png`,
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
                          panelSheetCanvas,
                          `ui_panels_3x2_${bgMode}_${UI_SHEET_W * 4}x${UI_SHEET_H * 4}_4x.png`,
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
                          panelSheetCanvas,
                          `ui_panels_3x2_${bgMode}_${UI_SHEET_W * 8}x${UI_SHEET_H * 8}_8x.png`,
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
                        downloadCanvasSvg(panelSheetCanvas, `ui_panels_3x2_${bgMode}.svg`, 1)
                      }
                      className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
                    >
                      SVG
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadBlob(
                          new Blob([JSON.stringify(buildGameUiMetadata(), null, 2)], {
                            type: 'application/json;charset=utf-8',
                          }),
                          'magic_and_machines_ui_panels_9slice.json'
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
                    >
                      JSON
                    </button>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* Bottom-Left: Sheet-Specific Interactive Grid / Test Bench */}
          {activeSheet === 'icons' ? (
            <IconSelectorGrids selectedId={selectedIcon.id} onSelect={setSelectedIconId} />
          ) : activeSheet === 'buttons' ? (
            <>
              {/* Live Interactive Hover / Press Test Bench */}
              <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MousePointerClick className="w-4 h-4 text-[#F2C28D]" />
                    <span className="text-xs font-bold text-white">
                      Interactive State Test Bench
                    </span>
                    <span className="text-[11px] text-[#8A84A8]">
                      Hover &amp; hold click to feel the 1px press shift
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBenchDisabled((v) => !v)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                      benchDisabled
                        ? 'bg-[#4B475C]/40 border-[#8A84A8] text-[#E8E0D0]'
                        : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {benchDisabled ? 'Disabled: ON' : 'Disabled: OFF'}
                  </button>
                </div>

                <div className="rounded-lg bg-[#14102A] border border-[#2A2347] p-5 flex flex-wrap items-center justify-center gap-4">
                  <InteractivePixelButton
                    variant="primary"
                    nativeW={84}
                    nativeH={20}
                    scale={2}
                    disabled={benchDisabled}
                    ariaLabel="Test primary peach button"
                  />
                  <InteractivePixelButton
                    variant="secondary"
                    nativeW={84}
                    nativeH={20}
                    scale={2}
                    disabled={benchDisabled}
                    ariaLabel="Test secondary purple button"
                  />
                  <InteractivePixelButton
                    variant="danger"
                    nativeW={84}
                    nativeH={20}
                    scale={2}
                    disabled={benchDisabled}
                    ariaLabel="Test danger muted red button"
                  />
                  <div className="h-7 w-px bg-[#2A2347] mx-1 hidden sm:block" />
                  <InteractivePixelButton
                    variant="icon"
                    nativeW={20}
                    nativeH={20}
                    scale={2}
                    disabled={benchDisabled}
                    ariaLabel="Test square icon button"
                  />
                  <InteractivePixelButton
                    variant="close"
                    nativeW={20}
                    nativeH={20}
                    scale={2}
                    ariaLabel="Test close button with X"
                  />
                </div>
              </section>

              {/* Row-by-Row Quick Selector */}
              <section className="space-y-3">
                {buttonRowGroups.map((group) => (
                  <div
                    key={group.title}
                    className="bg-[#181d29] border border-[#262e40] rounded-xl p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[11px] px-1">
                      <span className="font-semibold text-[#E8E0D0]">{group.title}</span>
                      <span className="font-mono text-[#64748b]">{group.size}px</span>
                    </div>
                    <div
                      className={
                        group.items.length === 4
                          ? 'grid grid-cols-2 sm:grid-cols-4 gap-2'
                          : 'grid grid-cols-4 sm:grid-cols-7 gap-2'
                      }
                    >
                      {group.items.map((btn) => {
                        const active = btn.id === selectedBtn.id;
                        return (
                          <button
                            key={btn.id}
                            type="button"
                            onClick={() => setSelectedBtnId(btn.id)}
                            className={`p-2 rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-1.5 ${
                              active
                                ? 'bg-[#201b36] border-[#F2C28D] ring-1 ring-[#F2C28D]/40'
                                : 'bg-[#12161f] border-[#262e40] hover:border-[#3B3360]'
                            }`}
                          >
                            <div className="w-full py-2 rounded bg-[#14102A] flex items-center justify-center overflow-hidden">
                              <DirectCanvas
                                source={btn.drawFn()}
                                scale={btn.width === 64 ? 1.5 : 2}
                              />
                            </div>
                            <span
                              className={`text-[10px] font-medium capitalize truncate w-full text-center ${
                                active ? 'text-[#F2C28D]' : 'text-[#94a3b8]'
                              }`}
                            >
                              {btn.variant === 'close' ? `X ${btn.state}` : btn.state}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </section>
            </>
          ) : (
            <section className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {GAME_UI_PANELS.map((panel) => {
                const active = panel.id === selectedPanel.id;
                return (
                  <button
                    key={panel.id}
                    type="button"
                    onClick={() => setSelectedPanelId(panel.id)}
                    className={`text-left p-3 rounded-xl border transition-colors cursor-pointer flex flex-col items-center gap-2.5 ${
                      active
                        ? 'bg-[#201b36] border-[#F2C28D] ring-1 ring-[#F2C28D]/40'
                        : 'bg-[#181d29] border-[#262e40] hover:border-[#3B3360]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between text-[11px]">
                      <span
                        className={`font-mono font-bold ${
                          active ? 'text-[#F2C28D]' : 'text-[#8A84A8]'
                        }`}
                      >
                        0{panel.index}
                      </span>
                      <span className="font-mono text-[10px] text-[#64748b]">48×48</span>
                    </div>
                    <div className="w-full py-2.5 rounded-lg bg-[#14102A] flex items-center justify-center">
                      <DirectCanvas source={panel.drawFn()} scale={1.5} />
                    </div>
                    <div className="w-full">
                      <div className="text-xs font-semibold text-white truncate">{panel.name}</div>
                      <div className="flex items-center justify-between mt-0.5 text-[10px] text-[#8A84A8] font-mono">
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="w-2 h-2 inline-block border border-white/20"
                            style={{ backgroundColor: panel.fillHex }}
                          />
                          {panel.fillHex}
                        </span>
                        <span>
                          {panel.slice.left}/{panel.slice.top}px
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </section>
          )}
        </div>

        {/* Right: Selected Asset Zoom Inspector + Live 9-Slice Stretch Tester */}
        <div className="lg:col-span-5 space-y-5">
          {activeSheet === 'icons' ? (
            <IconInspectorColumn selectedIcon={selectedIcon} />
          ) : activeSheet === 'buttons' ? (
            <>
              {/* Selected Button Inspector */}
              <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono text-[#F2C28D] mb-0.5">
                      FRAME {String(selectedBtn.index).padStart(2, '0')} / {GAME_UI_BUTTONS.length}{' '}
                      · ({selectedBtn.sheetX}, {selectedBtn.sheetY}) · {selectedBtn.width}×
                      {selectedBtn.height}px
                    </div>
                    <h2 className="text-lg font-bold text-white">{selectedBtn.name}</h2>
                    <p className="text-xs text-[#94a3b8] mt-0.5">{selectedBtn.rowLabel}</p>
                  </div>
                  {!selectedBtn.hasCloseCross && (
                    <button
                      type="button"
                      onClick={() => setShowInspectorGuides((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors shrink-0 ${
                        showInspectorGuides
                          ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]'
                          : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      <Grid3X3 className="w-3 h-3" />
                      <span>Cuts</span>
                    </button>
                  )}
                </div>

                <div className="rounded-lg bg-[#14102A] border border-[#2A2347] p-6 min-h-[150px] flex items-center justify-center">
                  <ZoomSliceCanvas
                    source={selectedBtn.drawFn()}
                    scale={selectedBtn.width === 64 ? 5 : 6}
                    slice={selectedBtn.slice}
                    showGuides={showInspectorGuides}
                    hideInnerGuides={!!selectedBtn.hasCloseCross}
                  />
                </div>

                <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedBtn.details}</p>

                {/* 9-Slice Inset Metrics */}
                <div className="grid grid-cols-4 gap-2 text-center">
                  {(
                    [
                      { label: 'Left', val: selectedBtn.slice.left },
                      { label: 'Right', val: selectedBtn.slice.right },
                      { label: 'Top', val: selectedBtn.slice.top },
                      { label: 'Bottom', val: selectedBtn.slice.bottom },
                    ] as const
                  ).map((inset) => (
                    <div
                      key={inset.label}
                      className="bg-[#12161f] border border-[#262e40] rounded-lg py-2"
                    >
                      <div className="text-[10px] uppercase tracking-wider text-[#64748b]">
                        {inset.label}
                      </div>
                      <div className="text-xs font-mono font-semibold text-[#2EE6D0] mt-0.5">
                        {inset.val}px
                      </div>
                    </div>
                  ))}
                </div>

                {selectedBtn.state === 'pressed' && (
                  <div className="text-[11px] text-[#F2C28D] bg-[#2A2347]/50 border border-[#3B3360] rounded-lg px-3 py-2">
                    Top row (<span className="font-mono">y = 0</span>) is left empty so swapping
                    Normal → Pressed at the same anchor shifts the button down 1 exact pixel.
                  </div>
                )}

                {/* Single Button Export */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasPng(
                        selectedBtn.drawFn(),
                        `${selectedBtn.id}_${selectedBtn.width}x${selectedBtn.height}_1x.png`,
                        1
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>1× PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasPng(
                        selectedBtn.drawFn(),
                        `${selectedBtn.id}_${selectedBtn.width}x${selectedBtn.height}_4x.png`,
                        4
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>4× PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasSvg(
                        selectedBtn.drawFn(),
                        `${selectedBtn.id}_${selectedBtn.width}x${selectedBtn.height}.svg`,
                        1
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>SVG</span>
                  </button>
                </div>
              </section>

              {/* Live 9-Slice Button Stretch Tester */}
              <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Maximize2 className="w-4 h-4 text-[#F2C28D]" />
                    <h3 className="text-sm font-bold text-white">Live 9-Slice Stretch Test</h3>
                  </div>
                  <span className="text-[11px] font-mono text-[#8A84A8]">
                    {stretchedBtnCanvas.width}×{stretchedBtnCanvas.height}px (2× view)
                  </span>
                </div>

                {!isSelectedSquare && (
                  <div className="flex flex-wrap gap-1.5">
                    {BTN_STRETCH_PRESETS.map((preset) => {
                      const isActive = btnStretchW === preset.w && btnStretchH === preset.h;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setBtnStretchW(preset.w);
                            setBtnStretchH(preset.h);
                          }}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#2A2347] border-[#F2C28D] text-[#F2C28D]'
                              : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          {preset.label}{' '}
                          <span className="font-mono text-[10px] opacity-75">
                            {preset.w}×{preset.h}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="rounded-lg bg-[#14102A] border border-[#2A2347] p-5 min-h-[120px] flex items-center justify-center overflow-x-auto">
                  <DirectCanvas
                    source={stretchedBtnCanvas}
                    scale={2}
                    className="max-w-full h-auto"
                  />
                </div>

                {isSelectedSquare ? (
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94a3b8]">Square Size</span>
                      <span className="font-mono text-white">
                        {stretchedBtnCanvas.width}×{stretchedBtnCanvas.height}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={56}
                      step={2}
                      value={Math.max(20, Math.min(56, btnStretchW))}
                      onChange={(e) => setBtnStretchW(Number(e.target.value))}
                      className="w-full accent-[#F2C28D] cursor-pointer"
                    />
                  </label>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#94a3b8]">Width</span>
                        <span className="font-mono text-white">{btnStretchW}px</span>
                      </div>
                      <input
                        type="range"
                        min={40}
                        max={196}
                        step={2}
                        value={btnStretchW}
                        onChange={(e) => setBtnStretchW(Number(e.target.value))}
                        className="w-full accent-[#F2C28D] cursor-pointer"
                      />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#94a3b8]">Height</span>
                        <span className="font-mono text-white">{btnStretchH}px</span>
                      </div>
                      <input
                        type="range"
                        min={16}
                        max={48}
                        step={2}
                        value={btnStretchH}
                        onChange={(e) => setBtnStretchH(Number(e.target.value))}
                        className="w-full accent-[#F2C28D] cursor-pointer"
                      />
                    </label>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasPng(
                        stretchedBtnCanvas,
                        `${selectedBtn.id}_${stretchedBtnCanvas.width}x${stretchedBtnCanvas.height}_1x.png`,
                        1
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      Export {stretchedBtnCanvas.width}×{stretchedBtnCanvas.height} PNG
                    </span>
                  </button>
                </div>
              </section>
            </>
          ) : (
            <>
              {/* Selected Panel Inspector */}
              <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono text-[#F2C28D] mb-0.5">
                      FRAME 0{selectedPanel.index} / 06 · ROW {selectedPanel.row + 1}, COL{' '}
                      {selectedPanel.col + 1}
                    </div>
                    <h2 className="text-lg font-bold text-white">{selectedPanel.name}</h2>
                    <p className="text-xs text-[#94a3b8] mt-0.5">{selectedPanel.usage}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowInspectorGuides((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors shrink-0 ${
                      showInspectorGuides
                        ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]'
                        : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    <Grid3X3 className="w-3 h-3" />
                    <span>Cuts</span>
                  </button>
                </div>

                <div className="rounded-lg bg-[#14102A] border border-[#2A2347] p-5 flex items-center justify-center">
                  <ZoomSliceCanvas
                    source={selectedPanel.drawFn()}
                    scale={4}
                    slice={selectedPanel.slice}
                    showGuides={showInspectorGuides}
                  />
                </div>

                <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedPanel.details}</p>

                <div className="grid grid-cols-4 gap-2 text-center">
                  {(
                    [
                      { label: 'Left', val: selectedPanel.slice.left },
                      { label: 'Right', val: selectedPanel.slice.right },
                      { label: 'Top', val: selectedPanel.slice.top },
                      { label: 'Bottom', val: selectedPanel.slice.bottom },
                    ] as const
                  ).map((inset) => (
                    <div
                      key={inset.label}
                      className="bg-[#12161f] border border-[#262e40] rounded-lg py-2"
                    >
                      <div className="text-[10px] uppercase tracking-wider text-[#64748b]">
                        {inset.label}
                      </div>
                      <div className="text-xs font-mono font-semibold text-[#2EE6D0] mt-0.5">
                        {inset.val}px
                      </div>
                    </div>
                  ))}
                </div>

                {selectedPanel.slice.topNotchWidth && (
                  <div className="text-[11px] text-[#F2C28D] bg-[#2A2347]/50 border border-[#3B3360] rounded-lg px-3 py-2">
                    Centered top notch ({selectedPanel.slice.topNotchWidth}px wide) stays locked at
                    native size while the left &amp; right top edges stretch cleanly.
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasPng(
                        selectedPanel.drawFn(),
                        `0${selectedPanel.index}_${selectedPanel.id}_48x48_1x.png`,
                        1
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>1× PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasPng(
                        selectedPanel.drawFn(),
                        `0${selectedPanel.index}_${selectedPanel.id}_48x48_4x.png`,
                        4
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>4× PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasSvg(
                        selectedPanel.drawFn(),
                        `0${selectedPanel.index}_${selectedPanel.id}_48x48.svg`,
                        1
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>SVG</span>
                  </button>
                </div>
              </section>

              {/* Live 9-Slice Panel Stretch Tester */}
              <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Maximize2 className="w-4 h-4 text-[#F2C28D]" />
                    <h3 className="text-sm font-bold text-white">Live 9-Slice Stretch Test</h3>
                  </div>
                  <span className="text-[11px] font-mono text-[#8A84A8]">
                    {panelStretchW}×{panelStretchH}px (2× view)
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {PANEL_STRETCH_PRESETS.map((preset) => {
                    const isActive = panelStretchW === preset.w && panelStretchH === preset.h;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setPanelStretchW(preset.w);
                          setPanelStretchH(preset.h);
                        }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#2A2347] border-[#F2C28D] text-[#F2C28D]'
                            : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                        }`}
                      >
                        {preset.label}{' '}
                        <span className="font-mono text-[10px] opacity-75">
                          {preset.w}×{preset.h}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-lg bg-[#14102A] border border-[#2A2347] p-4 min-h-[210px] flex items-center justify-center overflow-x-auto">
                  <DirectCanvas
                    source={stretchedPanelCanvas}
                    scale={2}
                    className="max-w-full h-auto"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94a3b8]">Width</span>
                      <span className="font-mono text-white">{panelStretchW}px</span>
                    </div>
                    <input
                      type="range"
                      min={64}
                      max={220}
                      step={2}
                      value={panelStretchW}
                      onChange={(e) => setPanelStretchW(Number(e.target.value))}
                      className="w-full accent-[#F2C28D] cursor-pointer"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94a3b8]">Height</span>
                      <span className="font-mono text-white">{panelStretchH}px</span>
                    </div>
                    <input
                      type="range"
                      min={48}
                      max={140}
                      step={2}
                      value={panelStretchH}
                      onChange={(e) => setPanelStretchH(Number(e.target.value))}
                      className="w-full accent-[#F2C28D] cursor-pointer"
                    />
                  </label>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasPng(
                        stretchedPanelCanvas,
                        `${selectedPanel.id}_${panelStretchW}x${panelStretchH}_1x.png`,
                        1
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      Export {panelStretchW}×{panelStretchH} PNG
                    </span>
                  </button>
                </div>
              </section>
            </>
          )}

          {/* Optional Collapsible Menu Mood Reference */}
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowRef((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-medium text-[#cbd5e1] hover:text-white cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <ImageIcon className="w-3.5 h-3.5 text-[#8A84A8]" />
                <span>Main Menu Style Reference</span>
              </span>
              {showRef ? (
                <ChevronUp className="w-4 h-4 text-[#8A84A8]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#8A84A8]" />
              )}
            </button>
            {showRef && (
              <div className="px-4 pb-4">
                <img
                  src="/assets/aistudio/image_f9e94587.png"
                  alt="MAGIC& MACHINES calm night main menu reference"
                  referrerPolicy="no-referrer"
                  className="w-full rounded-lg border border-[#262e40] pixelated block"
                />
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Sheet Palette Bar */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">
              Flat Sheet Palette (
              {activeSheet === 'icons'
                ? 'Badges & Icons'
                : activeSheet === 'buttons'
                  ? 'Buttons'
                  : 'Panels'}
              )
            </h3>
            <p className="text-xs text-[#94a3b8]">
              Strict hard-edge flat shades with zero gradients or anti-aliasing · click any swatch
              to copy
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono">
            <span className="px-2.5 py-1 rounded-md bg-[#14102A] border border-[#3B3360] text-[#E8E0D0]">
              {assetColorCount} asset colors
            </span>
            <span
              className={`px-2.5 py-1 rounded-md border ${
                extractedColors.length <= 16
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
              }`}
            >
              {extractedColors.length} / 16 sheet colors
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {currentSwatches.map((swatch) => {
            const copied = copiedHex === swatch.hex;
            return (
              <button
                key={swatch.hex}
                type="button"
                onClick={() => handleCopyHex(swatch.hex)}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-[#12161f] hover:bg-[#1a2030] border border-[#262e40] text-left transition-colors cursor-pointer group"
              >
                <span
                  className="w-7 h-7 rounded-sm shrink-0 border border-white/15"
                  style={{ backgroundColor: swatch.hex }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-white truncate flex items-center justify-between gap-1">
                    <span className="truncate">{swatch.name}</span>
                    {copied ? (
                      <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                    ) : (
                      <Copy className="w-3 h-3 text-[#64748b] opacity-0 group-hover:opacity-100 shrink-0" />
                    )}
                  </div>
                  <div className="text-[10px] font-mono text-[#8A84A8]">
                    {copied ? 'Copied' : swatch.hex}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
