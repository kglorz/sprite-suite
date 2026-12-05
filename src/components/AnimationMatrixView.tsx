import React, { useEffect, useMemo, useState } from 'react';
import { Download, Grid3X3, Pause, Play } from 'lucide-react';
import { DIRECTIONS_8, Direction8 } from '../engine/directions';
import {
  ANIM_STATE_META,
  BATTLER_UNITS,
  UNIT_FACTIONS,
  getUnitAnimFrameCount,
  make8DirectionSheet,
} from '../engine/directionalSprites';
import {
  DirectCanvas,
  SheetCanvas,
  downloadCanvasPng,
  downloadCanvasSvg,
} from './SpriteCanvas';

export const AnimationMatrixView: React.FC = () => {
  const [selectedUnitId, setSelectedUnitId] = useState(BATTLER_UNITS[0].id);
  const unit = useMemo(
    () => BATTLER_UNITS.find((u) => u.id === selectedUnitId) ?? BATTLER_UNITS[0],
    [selectedUnitId]
  );
  const [direction, setDirection] = useState<Direction8>('SE');
  const [fps, setFps] = useState(8);
  const [playing, setPlaying] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    if (!playing) return;
    const ms = Math.max(55, Math.round(1000 / fps));
    const timer = window.setInterval(() => {
      setFrame((f) => (f + 1) % 24);
    }, ms);
    return () => window.clearInterval(timer);
  }, [playing, fps]);

  const unitThumbs = useMemo(
    () =>
      BATTLER_UNITS.map((u) => ({
        id: u.id,
        name: u.name,
        title: u.title,
        faction: u.faction,
        thumb: u.drawFn('SE', 'idle', 0),
      })),
    []
  );

  const visibleUnits = useMemo(
    () => unitThumbs.filter((u) => u.faction === unit.faction),
    [unitThumbs, unit.faction]
  );

  const sheets = useMemo(
    () =>
      ANIM_STATE_META.map((meta) => ({
        meta,
        sheet: make8DirectionSheet(unit, meta.id),
      })),
    [unit]
  );

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#262e40] pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#f1f5f9] text-balance">
            {unit.name} — {ANIM_STATE_META.length}-Animation Sheet Matrix
          </h1>
          <p className="text-sm text-[#94a3b8]">
            Side-by-side comparison of all {ANIM_STATE_META.length} combat, passive, and cursor-carry animation sheets (8 directions × 8f standard, 12f super) with synchronized playback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-[#94a3b8]">
          <span>{ANIM_STATE_META.length} Sheets</span>
          <span aria-hidden="true">·</span>
          <span>8f Standard / 12f Super</span>
          <span aria-hidden="true">·</span>
          <span>Step {frame + 1}/24</span>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-4 bg-[#181d29] border border-[#262e40] rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Faction Group Tabs (Humanity vs Machines) */}
          <div className="flex items-center gap-1 bg-[#12161f] p-1 rounded-lg border border-[#262e40]">
            {UNIT_FACTIONS.map((faction) => {
              const active = unit.faction === faction.id;
              return (
                <button
                  key={faction.id}
                  onClick={() => {
                    const first = unitThumbs.find((u) => u.faction === faction.id);
                    if (first) {
                      setSelectedUnitId(first.id);
                      setFrame(0);
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? faction.id === 'Machines'
                        ? 'bg-orange-500 text-slate-950'
                        : 'bg-sky-500 text-slate-950'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  {faction.label}
                </button>
              );
            })}
          </div>

          {/* Unit Switcher within Active Faction */}
          {visibleUnits.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 bg-[#12161f] p-1 rounded-lg border border-[#262e40]">
              {visibleUnits.map((u) => {
                const active = u.id === unit.id;
                return (
                  <button
                    key={u.id}
                    onClick={() => {
                      setSelectedUnitId(u.id);
                      setFrame(0);
                    }}
                    className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#21293b] text-white border border-emerald-500/60'
                        : 'text-[#94a3b8] hover:text-white border border-transparent'
                    }`}
                  >
                    <DirectCanvas source={u.thumb} scale={0.28} />
                    <span>{u.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Global Direction Selector */}
          <div className="flex flex-wrap items-center gap-1 bg-[#12161f] p-1 rounded-lg border border-[#262e40]">
            {DIRECTIONS_8.map((d) => (
              <button
                key={d.id}
                onClick={() => setDirection(d.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-medium transition-colors cursor-pointer ${
                  direction === d.id
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                {d.arrow} {d.id}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#12161f] border border-[#262e40] text-xs font-medium text-[#e2e8f0] hover:border-[#3b4761] cursor-pointer"
          >
            {playing ? (
              <>
                <Pause className="w-3.5 h-3.5 text-emerald-400" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                <span>Play</span>
              </>
            )}
          </button>

          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#12161f] border border-[#262e40] text-xs text-[#94a3b8]">
            <span>FPS</span>
            <input
              type="range"
              min={4}
              max={16}
              value={fps}
              onChange={(e) => setFps(Number(e.target.value))}
              className="w-20 accent-emerald-500 cursor-pointer"
            />
            <span className="font-mono tabular-nums text-[#e2e8f0] w-6 text-right">
              {fps}
            </span>
          </label>

          <button
            onClick={() => setShowGrid((g) => !g)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
              showGrid
                ? 'bg-[#1f293d] border-emerald-500/50 text-emerald-300'
                : 'bg-[#12161f] border-[#262e40] text-[#94a3b8]'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span>Grid</span>
          </button>
        </div>
      </div>

      {/* 6 Animation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {sheets.map(({ meta, sheet }) => {
          const cardFrames = getUnitAnimFrameCount(unit, meta.id);
          const cardFrame = frame % cardFrames;
          const cardLabels =
            meta.id === 'passive' && unit.passiveFrameLabels
              ? unit.passiveFrameLabels
              : meta.id === 'attack' && unit.attackFrameLabels
              ? unit.attackFrameLabels
              : meta.id === 'super' && unit.superFrameLabels
              ? unit.superFrameLabels
              : meta.frameLabels;
          const liveFrameCanvas = unit.drawFn(direction, meta.id, cardFrame);
          return (
            <article
              key={meta.id}
              className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 flex flex-col gap-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#f1f5f9]">
                    {meta.label}
                  </h2>
                  <p className="text-xs text-[#94a3b8] mt-0.5">{meta.summary}</p>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-emerald-400 whitespace-nowrap">
                  {cardLabels[cardFrame] ?? ''}
                </span>
              </div>

              {/* Preview Box */}
              <div className="checker-bg rounded-lg border border-[#252d3f] p-3 flex items-center justify-between gap-3">
                <div className="overflow-x-auto">
                  <SheetCanvas
                    sheet={sheet}
                    cellW={unit.cellW}
                    cellH={unit.cellH}
                    scale={0.32}
                    showGrid={showGrid}
                    activeCol={cardFrame}
                    activeRow={[
                      'N',
                      'NE',
                      'E',
                      'SE',
                      'S',
                      'SW',
                      'W',
                      'NW',
                    ].indexOf(direction)}
                  />
                </div>

                <div className="flex flex-col items-center gap-1.5 shrink-0 min-w-[104px]">
                  <DirectCanvas source={liveFrameCanvas} scale={0.96} />
                  <span className="text-[11px] font-mono tabular-nums text-[#94a3b8]">
                    {direction} · F{cardFrame + 1}/{cardFrames}
                  </span>
                </div>
              </div>

              {/* Downloads */}
              <div className="space-y-2 pt-1">
                <button
                  onClick={() =>
                    downloadCanvasSvg(
                      sheet,
                      `${unit.id}_${meta.id}_8dir_${cardFrames}f.svg`,
                      1
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-slate-950 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export SVG Sheet</span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() =>
                      downloadCanvasPng(
                        sheet,
                        `${unit.id}_${meta.id}_8dir_${cardFrames}f_1x.png`,
                        1
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4761] text-xs font-medium text-[#cbd5e1] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>1× PNG</span>
                  </button>
                  <button
                    onClick={() =>
                      downloadCanvasPng(
                        sheet,
                        `${unit.id}_${meta.id}_8dir_${cardFrames}f_4x.png`,
                        4
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4761] text-xs font-medium text-[#cbd5e1] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>4× PNG</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
