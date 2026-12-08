import React, { useState } from 'react';
import {
  WORLD_CHRONICLE,
  WORLD_REGIONS,
  type CodexNavigationTarget,
  type WorldRegionId,
} from '../../codex/codexData';
import { HimCrestIcon } from '../ApprovedAssetIcons';
import { PixelUiIcon } from '../PixelUiIcons';
import { RegionDetails } from './RegionDetails';
import { WorldMapViewer } from './WorldMapViewer';

interface WorldMapTabProps {
  selectedRegionId: WorldRegionId;
  onSelectRegion: (id: WorldRegionId) => void;
  onNavigate: (target: CodexNavigationTarget) => void;
}

export const WorldMapTab: React.FC<WorldMapTabProps> = ({
  selectedRegionId,
  onSelectRegion,
  onNavigate,
}) => {
  const [showChronicle, setShowChronicle] = useState(true);

  return (
    <div className="codex-scroll-region">
      <div className="space-y-4 pb-3">
        {/* Region Quick-Jump Strip */}
        <div className="war-panel p-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {WORLD_REGIONS.map((region, idx) => {
              const active = region.id === selectedRegionId;
              return (
                <button
                  key={region.id}
                  type="button"
                  onClick={() => onSelectRegion(region.id)}
                  className={`${
                    active ? 'btn-primary' : 'btn-secondary'
                  } px-2.5 py-1 text-[10px] whitespace-nowrap`}
                >
                  <span className="font-mono opacity-80">{idx + 1}.</span>
                  <span>{region.name}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowChronicle((v) => !v)}
            className="btn-secondary px-2.5 py-1 text-[10px] whitespace-nowrap"
          >
            <PixelUiIcon name="history" size={11} />
            <span>{showChronicle ? 'Hide Chronicle' : 'Show Chronicle'}</span>
          </button>
        </div>

        {/* Main Atlas + Selected Region Dossier */}
        <div className="codex-world-grid">
          <WorldMapViewer
            selectedRegionId={selectedRegionId}
            onSelectRegion={onSelectRegion}
          />
          <RegionDetails regionId={selectedRegionId} onNavigate={onNavigate} />
        </div>

        {/* World History Chronicle */}
        {showChronicle && (
          <section className="war-panel p-4 space-y-3" aria-label="World history chronicle">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--fi-border-standard)] pb-2">
              <div className="flex items-center gap-2">
                <HimCrestIcon variant="mini_16" size={16} decorative />
                <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--fi-text-primary)]">
                  Historical Chronicle · How H.I.M. Reached the Continent
                </h2>
              </div>
              <span className="text-[10px] font-mono text-[var(--text-muted)]">
                Cartographic note: illustrated vector atlas active while bundled Story raster map artwork is pending.
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {WORLD_CHRONICLE.map((ev) => {
                const borderColor =
                  ev.tone === 'him'
                    ? '#DA454B'
                    : ev.tone === 'machines'
                      ? '#64BFC5'
                      : '#E4BC78';
                return (
                  <article
                    key={ev.era}
                    className="war-subpanel p-3 space-y-1.5 border-l-2"
                    style={{ borderLeftColor: borderColor }}
                  >
                    <div
                      className="text-[10px] font-mono font-bold uppercase tracking-wider"
                      style={{ color: borderColor }}
                    >
                      {ev.era}
                    </div>
                    <h3 className="font-display text-xs font-bold text-[var(--fi-text-primary)]">
                      {ev.title}
                    </h3>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                      {ev.detail}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
