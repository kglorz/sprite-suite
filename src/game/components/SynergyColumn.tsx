import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  SYNERGY_TOOLTIP_META,
  advanceSynergyTrack,
  computeSynergyCounts,
  createInitialSynergyTrack,
  getOrderedSynergies,
  getSynergyLevel,
  getSynergyTier,
} from '../engine/synergyOrder';
import {
  getSynergyIcons,
  type SynergyId,
  type SynergyTier,
} from '../../engine/gameUiSynergy';
import { assetManager } from '../../shared/assets';
import type { DamageMeterEntry, PlacedUnit } from '../engine/types';
import { UnitPortrait } from './UnitPortrait';

interface SynergyEmblemCanvasProps {
  synergyId: SynergyId;
  tier: SynergyTier;
  size: number;
}

const SynergyEmblemCanvas: React.FC<SynergyEmblemCanvasProps> = ({
  synergyId,
  tier,
  size,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [assetRevision, setAssetRevision] = useState(0);

  useEffect(() => assetManager.subscribe(() => setAssetRevision((v) => v + 1)), []);

  const icon = useMemo(
    () =>
      getSynergyIcons('humanity').find(
        (item) => item.synergyId === synergyId && item.tier === tier
      ) ?? null,
    [synergyId, tier]
  );

  const overrideAsset = assetManager.resolver.resolveUi('synergy_humanity');
  const overrideUrl = overrideAsset?.source === 'storage' ? overrideAsset.url : null;

  useEffect(() => {
    if (overrideAsset?.source === 'storage' && !assetManager.getImageSync(overrideAsset)) {
      void assetManager.loadImage(overrideAsset);
    }
  }, [overrideAsset?.source, overrideAsset?.url, assetRevision]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !icon) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;

    if (overrideAsset?.source === 'storage') {
      const img = assetManager.getImageSync(overrideAsset);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(
          img,
          icon.sheetX,
          icon.sheetY,
          icon.width,
          icon.height,
          0,
          0,
          size,
          size
        );
        return;
      }
    }

    const studioCanvas = icon.drawFn();
    ctx.drawImage(studioCanvas, 0, 0, size, size);
  }, [icon, size, overrideAsset, overrideUrl, assetRevision]);

  if (!icon) return null;

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      aria-hidden="true"
      className="synergy-emblem-canvas pixelated block"
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
    />
  );
};

export interface SynergyDamageMeterProps {
  open: boolean;
  title: string;
  entries: readonly DamageMeterEntry[];
  emptyLabel?: string;
  colorBlindMode?: boolean;
}

function formatDamage2dp(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return (Math.round(safe * 100) / 100).toFixed(2);
}

interface SynergyColumnProps {
  playerFormation: readonly PlacedUnit[];
  disabled?: boolean;
  damageMeter?: SynergyDamageMeterProps;
}

export const SynergyColumn: React.FC<SynergyColumnProps> = ({
  playerFormation,
  disabled = false,
  damageMeter,
}) => {
  const [hoveredId, setHoveredId] = useState<SynergyId | null>(null);
  const [compact, setCompact] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight < 660 || window.innerWidth < 780 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      setCompact(window.innerHeight < 660 || window.innerWidth < 780);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const counts = useMemo(() => computeSynergyCounts(playerFormation), [playerFormation]);
  const countsKey = `${counts.vanguard},${counts.skirmisher},${counts.precision},${counts.artillery},${counts.dominion}`;

  const [track, setTrack] = useState(() =>
    advanceSynergyTrack(createInitialSynergyTrack(), counts)
  );

  useLayoutEffect(() => {
    setTrack((prev) => advanceSynergyTrack(prev, counts));
  }, [countsKey]);

  const orderedSynergies = useMemo(
    () => getOrderedSynergies(counts, track),
    [counts, track]
  );

  const iconSize = compact ? 36 : 48;

  const topDamage = useMemo(() => {
    if (!damageMeter?.entries.length) return 0;
    return Math.max(0, ...damageMeter.entries.map((e) => e.damageDealt));
  }, [damageMeter?.entries]);

  return (
    <aside
      aria-label="Army Synergies"
      className="synergy-column-anchor"
      data-damage-open={Boolean(damageMeter?.open)}
      style={disabled ? { pointerEvents: 'none' } : undefined}
    >
      {damageMeter?.open && (
        <section
          aria-label={damageMeter.title}
          className="damage-meter-panel pointer-events-auto"
        >
          <div className="damage-meter-head">{damageMeter.title}</div>
          {damageMeter.entries.length === 0 ? (
            <div className="damage-meter-empty">
              {damageMeter.emptyLabel ?? 'No Battle Record Yet'}
            </div>
          ) : (
            <div className="damage-meter-list">
              {damageMeter.entries.slice(0, 5).map((entry) => {
                const fillPct =
                  topDamage > 0
                    ? Math.max(4, Math.min(100, (entry.damageDealt / topDamage) * 100))
                    : 0;
                return (
                  <div
                    key={entry.id}
                    className="damage-meter-row"
                    data-team={entry.team}
                  >
                    <span
                      aria-hidden="true"
                      className="damage-meter-fill"
                      style={{ width: `${fillPct}%` }}
                    />
                    <span className="damage-meter-icon-wrap">
                      <UnitPortrait
                        classId={entry.classId}
                        team={entry.team}
                        tier={entry.tier}
                        variant="icon"
                        size={compact ? 22 : 28}
                        colorBlindMode={damageMeter.colorBlindMode}
                      />
                    </span>
                    <span className="damage-meter-num tabular-nums">
                      {formatDamage2dp(entry.damageDealt)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
      <div className="synergy-column-stack">
        {orderedSynergies.map((id) => {
          const count = counts[id];
          const level = getSynergyLevel(count);
          const tier = getSynergyTier(level);
          const meta = SYNERGY_TOOLTIP_META[id];
          const targetCount = level === 0 ? 2 : 3;
          const isOpen = hoveredId === id && !disabled;

          return (
            <div
              key={id}
              className="synergy-slot-wrap"
              onMouseEnter={() => {
                if (!disabled) setHoveredId(id);
              }}
              onMouseLeave={() => setHoveredId((prev) => (prev === id ? null : prev))}
            >
              <button
                type="button"
                className="synergy-slot-btn"
                data-tier={tier}
                data-partial={level === 0 && count > 0}
                style={{ width: iconSize, height: iconSize }}
                aria-label={`${meta.name}: ${count} of ${targetCount} (${
                  level === 2 ? 'Level 2' : level === 1 ? 'Level 1' : 'Inactive'
                })`}
                onFocus={() => {
                  if (!disabled) setHoveredId(id);
                }}
                onBlur={() => setHoveredId((prev) => (prev === id ? null : prev))}
              >
                <SynergyEmblemCanvas synergyId={id} tier={tier} size={iconSize} />
              </button>

              {isOpen && (
                <div role="tooltip" className="synergy-tooltip">
                  <div className="synergy-tooltip-head">
                    <div className="flex items-center gap-2 min-w-0">
                      <SynergyEmblemCanvas synergyId={id} tier={tier} size={24} />
                      <div className="min-w-0">
                        <div className="synergy-tooltip-title">{meta.name}</div>
                        <div className="synergy-tooltip-units">{meta.contributors}</div>
                      </div>
                    </div>
                    <span className="synergy-tooltip-status" data-tier={tier}>
                      {level === 2 ? `Lv 2 · ${count}` : level === 1 ? `Lv 1 · ${count}/3` : `${count}/2`}
                    </span>
                  </div>
                  <div className="synergy-tooltip-tiers">
                    <p data-active={level >= 1}>{meta.lv1Effect}</p>
                    <p data-active={level >= 2}>{meta.lv2Effect}</p>
                    {meta.eligibilityNote && (
                      <p className="text-[9px] opacity-80 mt-0.5">{meta.eligibilityNote}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};

