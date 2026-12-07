import React, { useEffect, useMemo, useRef, useState } from 'react';
import { assetManager, gameAssetAdapter } from '../../shared/assets';
import { getSpriteSuiteUnitDef } from '../../engine/hexArenaBoard';
import type { MvpAward } from '../engine/mvp';
import { TierRankIcon } from './ApprovedAssetIcons';

interface MvpShowcaseProps {
  mvp: MvpAward;
  compact?: boolean;
}

const CROWN_SVG = (
  <svg
    width="20"
    height="14"
    viewBox="0 0 20 14"
    fill="none"
    aria-hidden="true"
    className="mvp-crown-svg"
    style={{ shapeRendering: 'crispEdges' }}
  >
    <rect x="2" y="10" width="16" height="3" fill="#9A7440" />
    <rect x="3" y="10" width="14" height="2" fill="#E4BC78" />
    <rect x="2" y="4" width="3" height="6" fill="#E4BC78" />
    <rect x="8" y="2" width="4" height="8" fill="#F6D88C" />
    <rect x="15" y="4" width="3" height="6" fill="#E4BC78" />
    <rect x="5" y="7" width="3" height="3" fill="#C99B53" />
    <rect x="12" y="7" width="3" height="3" fill="#C99B53" />
    <rect x="2" y="2" width="3" height="2" fill="#FFF1BA" />
    <rect x="9" y="0" width="2" height="2" fill="#FFF1BA" />
    <rect x="15" y="2" width="3" height="2" fill="#FFF1BA" />
    <rect x="9" y="5" width="2" height="2" fill="#DA454B" />
    <rect x="4" y="10" width="2" height="1" fill="#64BFC5" />
    <rect x="14" y="10" width="2" height="1" fill="#64BFC5" />
  </svg>
);

const PixelPedestal: React.FC<{ team: 'player' | 'ai' }> = ({ team }) => {
  const isHumanity = team === 'player';
  return (
    <svg
      width="108"
      height="26"
      viewBox="0 0 108 26"
      fill="none"
      aria-hidden="true"
      className="block shrink-0"
      style={{ shapeRendering: 'crispEdges' }}
    >
      {/* Shadow base */}
      <rect x="6" y="22" width="96" height="4" fill="#0A0C10" fillOpacity="0.85" />
      {/* Lower plinth */}
      <rect x="10" y="14" width="88" height="9" fill={isHumanity ? '#26242A' : '#182128'} />
      <rect x="12" y="14" width="84" height="2" fill={isHumanity ? '#4A433B' : '#2E434B'} />
      <rect x="10" y="21" width="88" height="2" fill="#0F1317" />
      {/* Mid beveled trim */}
      <rect x="16" y="8" width="76" height="6" fill={isHumanity ? '#3B342D' : '#1F2C33'} />
      <rect x="16" y="8" width="76" height="2" fill={isHumanity ? '#B18A50' : '#3E7B84'} />
      {/* Top surface */}
      <rect x="22" y="4" width="64" height="4" fill={isHumanity ? '#544736' : '#253942'} />
      <rect x="24" y="4" width="60" height="2" fill={isHumanity ? '#E4BC78' : '#64BFC5'} fillOpacity="0.72" />
      {/* Center emblem accent */}
      <rect x="49" y="10" width="10" height="3" fill={isHumanity ? '#E4BC78' : '#64BFC5'} />
      <rect x="52" y="15" width="4" height="4" fill={isHumanity ? '#B18A50' : '#30646C'} />
    </svg>
  );
};

export const MvpShowcase: React.FC<MvpShowcaseProps> = ({ mvp, compact = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [assetRev, setAssetRev] = useState(0);

  useEffect(() => {
    setInfoOpen(false);
  }, [mvp.unitId]);

  useEffect(() => assetManager.subscribe(() => setAssetRev((v) => v + 1)), []);

  useEffect(() => {
    const victoryAsset = assetManager.resolveUnitSprite(mvp.team, mvp.classId, 'victory');
    const idleAsset = assetManager.resolveUnitSprite(mvp.team, mvp.classId, 'idle');
    if (victoryAsset) void assetManager.loadImage(victoryAsset);
    if (idleAsset) void assetManager.loadImage(idleAsset);
  }, [mvp.team, mvp.classId, assetRev]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resolvedVictory = assetManager.resolveUnitSprite(mvp.team, mvp.classId, 'victory');
    const animToPlay = resolvedVictory?.usedFallback ? 'idle' : 'victory';
    const spec = gameAssetAdapter.getUnitAnimationSpec(mvp.team, mvp.classId, animToPlay);
    const frameCount = Math.max(1, spec.frameCount || 8);
    const fps = Math.max(1, spec.fps || 8);
    const frameDurationMs = 1000 / fps;

    let rafId = 0;
    let disposed = false;
    let startTime = performance.now();
    let lastRenderedFrame = -1;

    const drawFrame = (frameIndex: number) => {
      if (disposed) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;

      const slice = gameAssetAdapter.resolveAndGetUnitFrameSync(
        mvp.team,
        mvp.classId,
        animToPlay,
        (3 * Math.PI) / 4, // Facing SE cleanly toward viewer
        frameIndex,
        true
      );

      if (slice) {
        const anchorX =
          slice.metadata.anchor?.x !== undefined
            ? slice.metadata.anchor.x > 1
              ? slice.metadata.anchor.x / Math.max(1, slice.sw)
              : slice.metadata.anchor.x
            : 0.5;
        const anchorY =
          slice.metadata.anchor?.y !== undefined
            ? slice.metadata.anchor.y > 1
              ? slice.metadata.anchor.y / Math.max(1, slice.sh)
              : slice.metadata.anchor.y
            : 0.85;

        const targetExtent = Math.min(canvas.width, canvas.height) * 0.92;
        const scale = targetExtent / Math.max(1, slice.sw, slice.sh);
        const dw = Math.round(slice.sw * scale);
        const dh = Math.round(slice.sh * scale);
        const dx = Math.round(canvas.width * 0.5 - dw * anchorX);
        const dy = Math.round(canvas.height * 0.9 - dh * anchorY);

        ctx.drawImage(slice.image, slice.sx, slice.sy, slice.sw, slice.sh, dx, dy, dw, dh);
        return;
      }

      const fallbackDef = getSpriteSuiteUnitDef(mvp.team, mvp.classId);
      if (fallbackDef) {
        const sprite = fallbackDef.drawFn('SE', animToPlay, frameIndex);
        const targetExtent = Math.min(canvas.width, canvas.height) * 0.92;
        const scale = targetExtent / Math.max(1, sprite.width, sprite.height);
        const dw = Math.round(sprite.width * scale);
        const dh = Math.round(sprite.height * scale);
        const dx = Math.round(canvas.width * 0.5 - dw * 0.5);
        const dy = Math.round(canvas.height * 0.9 - dh * 0.85);
        ctx.drawImage(sprite, dx, dy, dw, dh);
      }
    };

    if (reducedMotion) {
      drawFrame(0);
      return () => {
        disposed = true;
      };
    }

    const tick = (now: number) => {
      if (disposed) return;
      const elapsed = Math.max(0, now - startTime);
      const nextFrame = Math.floor(elapsed / frameDurationMs) % frameCount;
      if (nextFrame !== lastRenderedFrame) {
        lastRenderedFrame = nextFrame;
        drawFrame(nextFrame);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    drawFrame(0);
    lastRenderedFrame = 0;
    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [mvp.team, mvp.classId, mvp.unitId, assetRev]);

  const isHumanity = mvp.team === 'player';
  const stageSize = compact ? 74 : 88;
  const weightEntries = useMemo(
    () => [
      { label: 'Offense', score: mvp.categories.offense, weight: mvp.activeWeights.offense },
      {
        label: 'Heal & Shield',
        score: mvp.categories.healPrevention,
        weight: mvp.activeWeights.healPrevention,
      },
      {
        label: 'CC & Guard',
        score: mvp.categories.controlProtection,
        weight: mvp.activeWeights.controlProtection,
      },
      {
        label: 'Eliminations',
        score: mvp.categories.eliminations,
        weight: mvp.activeWeights.eliminations,
      },
      { label: 'Survival', score: mvp.categories.survival, weight: mvp.activeWeights.survival },
    ],
    [mvp.categories, mvp.activeWeights]
  );

  return (
    <section
      aria-label="Most Valuable Piece Showcase"
      className={`mvp-showcase-card relative flex flex-col justify-between p-3 ${
        isHumanity ? 'panel-humanity' : 'panel-machines'
      }`}
    >
      {/* Top Heading & Info Trigger */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--fi-human-gold-bright)] font-bold">
            Most Valuable Piece
          </span>
        </div>
        <button
          type="button"
          onClick={() => setInfoOpen((open) => !open)}
          aria-expanded={infoOpen}
          aria-label="Explain Most Valuable Piece selection"
          title="How MVP is calculated"
          className="mvp-info-btn inline-flex items-center justify-center w-5 h-5 text-[10px] font-mono font-bold cursor-pointer shrink-0"
        >
          i
        </button>
      </div>

      {/* Bounded Explanation Popover */}
      {infoOpen && (
        <div
          role="dialog"
          aria-label="MVP Scoring Explanation"
          className="mvp-info-popover p-2.5 text-[11px] leading-snug"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--fi-human-gold-bright)] font-bold">
              MVP Breakdown · {Math.round(mvp.totalScore * 100)} pts
            </span>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              className="text-[10px] font-mono text-[var(--fi-text-secondary)] hover:text-[var(--fi-text-primary)] cursor-pointer"
            >
              Close
            </button>
          </div>
          <p className="text-[var(--fi-text-primary)] mb-2">{mvp.explanationText}</p>
          <div className="space-y-1 font-mono text-[10px] tabular-nums">
            {weightEntries.map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-2">
                <span className="text-[var(--fi-text-secondary)]">
                  {item.label} ({Math.round(item.weight * 100)}%)
                </span>
                <span className="text-[var(--fi-text-primary)]">
                  {item.weight > 0 ? `${Math.round(item.score * 100)}%` : 'N/A'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Animated Sprite Pedestal Stage */}
      <div
        className="mvp-pedestal-stage my-1.5 flex flex-col items-center justify-end py-2 px-2 relative overflow-hidden"
        data-team={mvp.team}
      >
        <div className="mvp-crown-anchor mb-[-6px] z-10">{CROWN_SVG}</div>
        <div
          className="relative flex items-end justify-center z-10"
          style={{ width: stageSize, height: stageSize }}
        >
          <canvas
            ref={canvasRef}
            width={112}
            height={112}
            aria-label={`${mvp.displayName} victory animation`}
            style={{ width: stageSize, height: stageSize, imageRendering: 'pixelated' }}
            className="block select-none"
          />
        </div>
        <div className="mt-[-10px] z-0">
          <PixelPedestal team={mvp.team} />
        </div>
      </div>

      {/* Unit Identity & Dynamic Title */}
      <div className="text-center space-y-1">
        <div className="flex items-center justify-center gap-1.5 flex-wrap">
          <span
            className="font-display font-bold text-base leading-tight"
            style={{
              color: isHumanity ? 'var(--fi-human-gold-bright)' : 'var(--fi-machine-cyan)',
            }}
          >
            {mvp.displayName}
          </span>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#101216]/85 border border-[var(--fi-border-standard)] text-[10px] font-mono text-[var(--fi-text-secondary)]">
            <TierRankIcon faction={isHumanity ? 'humanity' : 'machines'} tier={mvp.tier} size={11} />
            <span>{mvp.tierLabel}</span>
          </span>
        </div>

        <div className="flex items-center justify-center gap-2 text-[10px] font-mono uppercase tracking-wider">
          <span
            style={{
              color: isHumanity ? 'var(--fi-human-gold-dim)' : 'var(--fi-machine-cyan)',
            }}
          >
            {mvp.factionLabel}
          </span>
          <span className="text-[var(--fi-border-highlight)]">•</span>
          <span className="text-[var(--fi-text-primary)] font-semibold">{mvp.title}</span>
        </div>
      </div>

      {/* 2-3 Performance Highlight Chips */}
      <div
        className={`mt-2 grid gap-1.5 ${
          mvp.highlights.length === 1
            ? 'grid-cols-1'
            : mvp.highlights.length === 2
              ? 'grid-cols-2'
              : 'grid-cols-3'
        }`}
      >
        {mvp.highlights.map((metric) => (
          <div key={metric.key} className="mvp-stat-chip px-2 py-1 text-center tabular-nums">
            <div className="text-[9px] font-mono uppercase tracking-wider text-[var(--fi-text-muted)]">
              {metric.label}
            </div>
            <div className="text-xs font-mono font-bold text-[var(--fi-text-primary)] mt-0.5">
              {metric.value}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
