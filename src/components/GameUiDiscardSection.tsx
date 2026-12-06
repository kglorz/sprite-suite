import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Eye, Grid3X3, Layers } from 'lucide-react';
import { BenchFaction, makeGameUiBenchStrip } from '../engine/gameUiBench';
import {
  DiscardSheetFilter,
  DiscardState,
  GameUiDiscardStateDef,
  UI_DISCARD_H,
  UI_DISCARD_SHEET_GAP_X,
  UI_DISCARD_SHEET_H,
  UI_DISCARD_SHEET_MARGIN,
  UI_DISCARD_SHEET_W,
  UI_DISCARD_W,
  buildGameUiDiscardMetadata,
  getDiscardStates,
  getDiscardSwatches,
  makeGameUiDiscardOverlay,
  makeGameUiDiscardSheet,
} from '../engine/gameUiDiscard';
import { UiSheetBgMode } from '../engine/gameUiSprites';
import { extractPaletteColors } from '../engine/pixel';
import { downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';

interface DiscardSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  faction: BenchFaction;
  filter: DiscardSheetFilter;
  selectedState: DiscardState;
  onSelectState: (state: DiscardState) => void;
}

const DiscardSheetCanvas: React.FC<DiscardSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  faction,
  filter,
  selectedState,
  onSelectState,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = sheet.width * scale;
  const h = sheet.height * scale;
  const isMachine = faction === 'machines';

  const targets = useMemo(() => {
    const all = getDiscardStates(faction);
    if (filter === 'row') {
      return all.map((st, idx) => ({
        def: st,
        ox: UI_DISCARD_SHEET_MARGIN + idx * (UI_DISCARD_W + UI_DISCARD_SHEET_GAP_X),
        oy: UI_DISCARD_SHEET_MARGIN,
      }));
    }
    const single = all.find((st) => st.state === filter) ?? all[0];
    return [{ def: single, ox: 0, oy: 0 }];
  }, [faction, filter]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0, w, h);

    if (showGuides) {
      for (const target of targets) {
        const active = target.def.state === selectedState;
        const sx = target.ox * scale;
        const sy = target.oy * scale;
        const sw = UI_DISCARD_W * scale;
        const sh = UI_DISCARD_H * scale;
        ctx.save();
        ctx.strokeStyle = active
          ? isMachine
            ? 'rgba(46, 230, 208, 0.95)'
            : 'rgba(255, 226, 112, 0.95)'
          : 'rgba(232, 90, 56, 0.55)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(sx - 0.5, sy - 0.5, sw + 1, sh + 1);
        ctx.restore();
      }
    }
  }, [sheet, scale, showGuides, isMachine, targets, selectedState, w, h]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * sheet.width;
    const py = ((e.clientY - rect.top) / rect.height) * sheet.height;
    for (const target of targets) {
      if (
        px >= target.ox - 2 &&
        px <= target.ox + UI_DISCARD_W + 2 &&
        py >= target.oy - 2 &&
        py <= target.oy + UI_DISCARD_H + 2
      ) {
        onSelectState(target.def.state);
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

interface DiscardCompositePreviewProps {
  faction: BenchFaction;
  overlayTrans: HTMLCanvasElement;
  overlaySolid: HTMLCanvasElement;
  compositeOverBench: boolean;
  scale?: number;
}

const DiscardCompositePreview: React.FC<DiscardCompositePreviewProps> = ({
  faction,
  overlayTrans,
  overlaySolid,
  compositeOverBench,
  scale = 2,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = UI_DISCARD_W * scale;
  const h = UI_DISCARD_H * scale;
  const benchCanvas = useMemo(
    () => makeGameUiBenchStrip('active', 'black', faction),
    [faction]
  );

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    if (compositeOverBench) {
      ctx.drawImage(benchCanvas, 0, 0, w, h);
      ctx.drawImage(overlayTrans, 0, 0, w, h);
    } else {
      ctx.drawImage(overlaySolid, 0, 0, w, h);
    }
  }, [benchCanvas, overlayTrans, overlaySolid, compositeOverBench, w, h]);

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      className="pixelated block max-w-full h-auto"
    />
  );
};

interface GameUiDiscardSectionProps {
  faction: BenchFaction;
  bgMode: UiSheetBgMode;
  showGuides: boolean;
  onToggleGuides: () => void;
}

export const GameUiDiscardSection: React.FC<GameUiDiscardSectionProps> = ({
  faction,
  bgMode,
  showGuides,
  onToggleGuides,
}) => {
  const [filter, setFilter] = useState<DiscardSheetFilter>('row');
  const [selectedState, setSelectedState] = useState<DiscardState>('normal');
  const [previewOverBench, setPreviewOverBench] = useState<boolean>(true);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const isMachine = faction === 'machines';
  const states = useMemo(() => getDiscardStates(faction), [faction]);
  const selectedDef: GameUiDiscardStateDef = useMemo(
    () => states.find((s) => s.state === selectedState) ?? states[0],
    [states, selectedState]
  );

  const sheetCanvas = useMemo(
    () => makeGameUiDiscardSheet(bgMode, filter, faction),
    [bgMode, filter, faction]
  );
  const transSheetCanvas = useMemo(
    () => makeGameUiDiscardSheet('transparent', filter, faction),
    [filter, faction]
  );
  const selectedSolid = useMemo(
    () => makeGameUiDiscardOverlay(faction, selectedState, bgMode),
    [faction, selectedState, bgMode]
  );
  const selectedTrans = useMemo(
    () => makeGameUiDiscardOverlay(faction, selectedState, 'transparent'),
    [faction, selectedState]
  );

  const swatches = useMemo(() => getDiscardSwatches(faction), [faction]);
  const sheetColorCount = useMemo(
    () => extractPaletteColors(sheetCanvas).length,
    [sheetCanvas]
  );
  const assetColorCount = useMemo(
    () => extractPaletteColors(transSheetCanvas).length,
    [transSheetCanvas]
  );

  const w = filter === 'row' ? UI_DISCARD_SHEET_W : UI_DISCARD_W;
  const h = filter === 'row' ? UI_DISCARD_SHEET_H : UI_DISCARD_H;
  const tag = `${faction}_discard_${filter === 'row' ? '3inrow' : filter}`;

  const bgContainerClass =
    bgMode === 'black' ? 'bg-black' : bgMode === 'night' ? 'bg-[#14102A]' : 'checker-bg';
  const accentText = isMachine ? 'text-[#2EE6D0]' : 'text-[#F2C28D]';
  const activeTabClass = isMachine
    ? 'bg-[#22303C] text-[#2EE6D0] border border-[#2C5258]'
    : 'bg-[#4A1A2A] text-[#FFE270] border border-[#E85A38]/80';

  const handleCopyHex = (hexVal: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(hexVal).catch(() => {});
    }
    setCopiedHex(hexVal);
    window.setTimeout(() => {
      setCopiedHex((prev) => (prev === hexVal ? null : prev));
    }, 1400);
  };

  return (
    <div className="space-y-5 pt-2 border-t border-[#262e40]">
      {/* Section Heading */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#E85A38] uppercase tracking-wider mb-1">
            <Layers className="w-3.5 h-3.5" />
            <span>
              {isMachine ? 'Machines' : 'Humanity'} Bench Overlay · 216×56 × 3 States
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-white">
            {isMachine
              ? 'Machines Discard Overlay (Metal Scrap Bin)'
              : 'Humanity Discard Overlay (Wooden Barrel Bin)'}
          </h2>
          <p className="text-xs text-[#94a3b8] mt-1">
            Covers full <span className="text-[#E8E0D0]">216×56</span> bench · flat{' '}
            <span className="font-mono text-[#E8E0D0]">
              {isMachine ? '#22303C' : '#4A1A2A'}
            </span>{' '}
            mostly opaque tint · red-orange border{' '}
            <span className="font-mono text-[#E85A38]">#E85A38</span> · Normal, Hover &amp; Refund in
            one row · zero text
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span className="px-2.5 py-1 rounded-md bg-[#14102A] border border-[#3B3360] text-[#E8E0D0]">
            {assetColorCount} overlay colors
          </span>
          <span
            className={`px-2.5 py-1 rounded-md border ${
              sheetColorCount <= 16
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
            }`}
          >
            {sheetColorCount} / 16 sheet colors
          </span>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: 3-in-a-Row Sheet Showcase + 3 State Cards */}
        <div className="lg:col-span-7 space-y-4">
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#262e40] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-white">
                  {filter === 'row'
                    ? '3 States in a Row (Normal · Hover · Refund)'
                    : `${selectedDef.name}`}
                </span>
                <span className="text-[11px] font-mono text-[#8A84A8]">
                  {w}×{h}px native
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Discard Overlay View"
                  className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
                >
                  {(
                    [
                      { id: 'row', label: '3 in Row' },
                      { id: 'normal', label: 'Normal' },
                      { id: 'hover', label: 'Hover' },
                      { id: 'refund', label: 'Refund' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setFilter(opt.id);
                        if (opt.id !== 'row') setSelectedState(opt.id);
                      }}
                      className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                        filter === opt.id
                          ? activeTabClass
                          : 'text-[#94a3b8] hover:text-white border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={onToggleGuides}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    showGuides
                      ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/50 text-[#2EE6D0]'
                      : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span>Frame Boxes</span>
                </button>
              </div>
            </div>

            {/* Canvas Stage */}
            <div className={`${bgContainerClass} p-6 flex items-center justify-center overflow-x-auto min-h-[210px]`}>
              <DiscardSheetCanvas
                sheet={sheetCanvas}
                scale={filter === 'row' ? 2 : 3}
                showGuides={showGuides}
                faction={faction}
                filter={filter}
                selectedState={selectedState}
                onSelectState={(st) => setSelectedState(st)}
              />
            </div>

            {/* Sheet Export Bar */}
            <div className="px-4 py-3 border-t border-[#262e40] bg-[#141925] flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[#94a3b8]">
                Click Normal, Hover, or Refund to inspect · exports never include guide boxes
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    downloadCanvasPng(
                      sheetCanvas,
                      `ui_discard_${tag}_${bgMode}_${w}x${h}_1x.png`,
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
                      `ui_discard_${tag}_${bgMode}_${w * 4}x${h * 4}_4x.png`,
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
                      `ui_discard_${tag}_${bgMode}_${w * 8}x${h * 8}_8x.png`,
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
                    downloadCanvasSvg(sheetCanvas, `ui_discard_${tag}_${bgMode}.svg`, 1)
                  }
                  className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
                >
                  SVG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob(
                        [JSON.stringify(buildGameUiDiscardMetadata(filter, faction), null, 2)],
                        { type: 'application/json;charset=utf-8' }
                      ),
                      `magic_and_machines_discard_${tag}.json`
                    )
                  }
                  className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
                >
                  JSON
                </button>
              </div>
            </div>
          </section>

          {/* 3-State Selector Grid */}
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] px-0.5">
              <span className="font-semibold text-[#E8E0D0]">
                Discard States ({isMachine ? 'Steel Scrap Bin' : 'Wooden Barrel Bin'})
              </span>
              <span className="font-mono text-[#64748b]">216×56px each · zero text</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {states.map((st) => {
                const active = st.state === selectedState;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setSelectedState(st.state)}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer space-y-2 ${
                      active
                        ? isMachine
                          ? 'bg-[#162530] border-[#2EE6D0] ring-1 ring-[#2EE6D0]/40'
                          : 'bg-[#2C1822] border-[#E85A38] ring-1 ring-[#E85A38]/40'
                        : 'bg-[#12161f] border-[#262e40] hover:border-[#4B475C]'
                    }`}
                  >
                    <div className="w-full py-2 px-1.5 rounded bg-black flex items-center justify-center overflow-hidden">
                      <DirectCanvas source={st.drawFn('black')} scale={1} />
                    </div>
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`text-[11px] font-semibold ${
                          active ? accentText : 'text-white'
                        }`}
                      >
                        0{st.index}. {st.shortLabel}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-xs border border-white/20 shrink-0"
                        style={{ backgroundColor: st.accentHex }}
                      />
                    </div>
                    <p className="text-[10px] text-[#94a3b8] leading-snug">{st.summary}</p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right 5 cols: Zoomed State Inspector + Live Over-Bench Composite Preview */}
        <div className="lg:col-span-5 space-y-4">
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className={`text-[11px] font-mono ${accentText} mb-0.5`}>
                  {faction.toUpperCase()} DISCARD · STATE 0{selectedDef.index} / 03 · 216×56px
                </div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>{selectedDef.name}</span>
                  <span
                    className="w-2.5 h-2.5 rounded-xs inline-block border border-white/20"
                    style={{ backgroundColor: selectedDef.accentHex }}
                  />
                </h3>
                <p className="text-xs text-[#94a3b8] mt-0.5">{selectedDef.summary}</p>
              </div>

              <button
                type="button"
                onClick={() => setPreviewOverBench((v) => !v)}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors shrink-0 ${
                  previewOverBench
                    ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]'
                    : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                }`}
              >
                {previewOverBench ? 'Over Bench: ON' : 'Over Bench: OFF'}
              </button>
            </div>

            {/* 2× Zoom / Live Over-Bench Composite */}
            <div className="rounded-lg bg-black border border-[#262e40] p-4 flex items-center justify-center overflow-x-auto">
              <DiscardCompositePreview
                faction={faction}
                overlayTrans={selectedTrans}
                overlaySolid={selectedSolid}
                compositeOverBench={previewOverBench}
                scale={2}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
              <span>
                {previewOverBench
                  ? 'Showing ~91% mostly-opaque alpha overlay directly covering the active bench.'
                  : 'Showing standalone 216×56 overlay on current studio background.'}
              </span>
            </div>

            <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedDef.details}</p>

            {/* Native 1× Strip Readability */}
            <div className="rounded-lg bg-black border border-[#262e40] p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#8A84A8]">
                <Eye className="w-3.5 h-3.5" />
                <span>1× NATIVE SIZE CHECK · 216×56</span>
              </div>
              <div className="flex justify-center py-1 overflow-x-auto">
                <DirectCanvas source={selectedSolid} scale={1} />
              </div>
            </div>

            {/* Single State Export Buttons */}
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  downloadCanvasPng(
                    selectedSolid,
                    `discard_${selectedDef.key}_${bgMode}_216x56_1x.png`,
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
                    selectedSolid,
                    `discard_${selectedDef.key}_${bgMode}_864x224_4x.png`,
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
                    selectedSolid,
                    `discard_${selectedDef.key}_${bgMode}_1728x448_8x.png`,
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
                  downloadCanvasSvg(
                    selectedTrans,
                    `discard_${selectedDef.key}_transparent_216x56.svg`,
                    1
                  )
                }
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>SVG</span>
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Discard Overlay Palette Bar */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">
              Flat Discard Overlay Palette ({isMachine ? 'Machines' : 'Humanity'} · 15 Asset + Black)
            </h3>
            <p className="text-xs text-[#94a3b8]">
              Strict flat pixel colors across Normal, Hover &amp; Refund · click any swatch to copy
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#8A84A8]">
            Transparent PNG / SVG preserves ~91% tint alpha
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {swatches.map((swatch) => {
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
