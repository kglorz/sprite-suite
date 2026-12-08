import React, { useCallback, useEffect, useRef, useState } from 'react';
import { WORLD_REGIONS, type WorldRegionId } from '../../codex/codexData';
import { PixelUiIcon } from '../PixelUiIcons';

interface WorldMapViewerProps {
  selectedRegionId: WorldRegionId;
  onSelectRegion: (id: WorldRegionId) => void;
}

const ATLAS_W = 960;
const ATLAS_H = 600;
const MIN_ZOOM = 1;
const MAX_ZOOM = 2.8;
const ZOOM_STEP = 0.3;

export const WorldMapViewer: React.FC<WorldMapViewerProps> = ({
  selectedRegionId,
  onSelectRegion,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredId, setHoveredId] = useState<WorldRegionId | null>(null);
  const [dragging, setDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{
    clientX: number;
    clientY: number;
    panX: number;
    panY: number;
  } | null>(null);

  const clampPan = useCallback((nextX: number, nextY: number, z: number) => {
    if (z <= 1) return { x: 0, y: 0 };
    const maxOffsetX = (ATLAS_W * (z - 1)) / (2 * z);
    const maxOffsetY = (ATLAS_H * (z - 1)) / (2 * z);
    return {
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, nextX)),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, nextY)),
    };
  }, []);

  const applyZoom = useCallback(
    (delta: number) => {
      setZoom((prev) => {
        const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((prev + delta).toFixed(2))));
        setPan((p) => clampPan(p.x, p.y, next));
        return next;
      });
    },
    [clampPan]
  );

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const focusSelectedRegion = useCallback((id: WorldRegionId) => {
    const region = WORLD_REGIONS.find((r) => r.id === id);
    if (!region) return;
    setZoom((z) => {
      const targetZ = z < 1.3 ? 1.6 : z;
      const offsetX = ATLAS_W / 2 - region.x;
      const offsetY = ATLAS_H / 2 - region.y;
      setPan(clampPan(offsetX, offsetY, targetZ));
      return targetZ;
    });
  }, [clampPan]);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent) => {
      const orig = dragOriginRef.current;
      const stage = stageRef.current;
      if (!orig || !stage) return;
      const rect = stage.getBoundingClientRect();
      const scaleX = ATLAS_W / Math.max(1, rect.width);
      const scaleY = ATLAS_H / Math.max(1, rect.height);
      const dx = ((e.clientX - orig.clientX) * scaleX) / zoom;
      const dy = ((e.clientY - orig.clientY) * scaleY) / zoom;
      setPan(clampPan(orig.panX + dx, orig.panY + dy, zoom));
    };
    const onUp = () => {
      setDragging(false);
      dragOriginRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [dragging, zoom, clampPan]);

  const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      applyZoom(ZOOM_STEP);
    } else if (e.key === '-') {
      e.preventDefault();
      applyZoom(-ZOOM_STEP);
    } else if (e.key === '0') {
      e.preventDefault();
      resetView();
    } else if (zoom > 1) {
      const step = 36 / zoom;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPan((p) => clampPan(p.x + step, p.y, zoom));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPan((p) => clampPan(p.x - step, p.y, zoom));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setPan((p) => clampPan(p.x, p.y + step, zoom));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setPan((p) => clampPan(p.x, p.y - step, zoom));
      }
    }
  };

  const viewTransform = `translate(${ATLAS_W / 2} ${ATLAS_H / 2}) scale(${zoom}) translate(${-ATLAS_W / 2 + pan.x} ${-ATLAS_H / 2 + pan.y})`;

  return (
    <div className="war-panel p-3.5 flex flex-col gap-3 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--fi-border-standard)] pb-2.5">
        <div>
          <div className="codex-section-kicker">Continental Atlas</div>
          <h2 className="font-display text-sm font-bold text-[var(--fi-text-primary)]">
            Shattered Horizon Continent · Region Survey
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyZoom(-ZOOM_STEP)}
            disabled={zoom <= MIN_ZOOM}
            className="btn-secondary px-2.5 py-1 text-[10px] font-mono tabular-nums whitespace-nowrap"
            aria-label="Zoom out map"
          >
            −
          </button>
          <span className="px-2 py-1 text-[10px] font-mono border border-[var(--fi-border-standard)] bg-[#101216] text-[var(--fi-text-primary)] tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => applyZoom(ZOOM_STEP)}
            disabled={zoom >= MAX_ZOOM}
            className="btn-secondary px-2.5 py-1 text-[10px] font-mono tabular-nums whitespace-nowrap"
            aria-label="Zoom in map"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => focusSelectedRegion(selectedRegionId)}
            className="btn-secondary px-2.5 py-1 text-[10px] whitespace-nowrap"
            title="Center map on selected region"
          >
            <PixelUiIcon name="crosshair" size={11} />
            <span>Center</span>
          </button>
          <button
            type="button"
            onClick={resetView}
            disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
            className="btn-secondary px-2.5 py-1 text-[10px] whitespace-nowrap"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Interactive SVG Atlas Viewport */}
      <div
        ref={stageRef}
        tabIndex={0}
        onKeyDown={handleStageKeyDown}
        onWheel={(e) => {
          e.preventDefault();
          applyZoom(e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP);
        }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button, [data-region-marker="true"]')) return;
          if (zoom <= 1) return;
          setDragging(true);
          dragOriginRef.current = {
            clientX: e.clientX,
            clientY: e.clientY,
            panX: pan.x,
            panY: pan.y,
          };
        }}
        className={`relative border border-[var(--fi-border-standard)] bg-[#0C1016] overflow-hidden select-none focus:outline-none focus:border-[var(--fi-human-gold-bright)] ${
          zoom > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
        }`}
        aria-label="Interactive continent atlas. Use plus and minus keys to zoom, arrow keys or drag to pan, and click region pins to inspect."
      >
        <svg
          viewBox={`0 0 ${ATLAS_W} ${ATLAS_H}`}
          className="w-full h-auto block"
          role="img"
          aria-label="Magic and Machines continental world map"
        >
          <defs>
            <pattern id="atlasGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#18222D"
                strokeWidth="1"
              />
            </pattern>
            <linearGradient id="oceanGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0E141C" />
              <stop offset="65%" stopColor="#121A24" />
              <stop offset="100%" stopColor="#101822" />
            </linearGradient>
            <linearGradient id="landBaseGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#262E36" />
              <stop offset="50%" stopColor="#2A2F2A" />
              <stop offset="100%" stopColor="#352B21" />
            </linearGradient>
          </defs>

          <rect width={ATLAS_W} height={ATLAS_H} fill="url(#oceanGrad)" />
          <rect width={ATLAS_W} height={ATLAS_H} fill="url(#atlasGrid)" opacity="0.6" />

          <g transform={viewTransform}>
            {/* Subtle sea contour ring */}
            <path
              d="M 110 215 L 155 110 L 265 55 L 445 50 L 650 75 L 820 140 L 860 250 L 810 385 L 735 495 L 650 562 L 515 552 L 385 510 L 235 462 L 125 360 Z"
              fill="none"
              stroke="#1C3140"
              strokeWidth="2"
              strokeDasharray="6 6"
            />

            {/* Main Continent Polygon */}
            <path
              d="M 122 230 L 166 128 L 268 74 L 440 66 L 635 90 L 790 146 L 838 242 L 788 372 L 714 475 L 642 544 L 535 536 L 415 486 L 260 444 L 146 355 L 118 286 Z"
              fill="url(#landBaseGrad)"
              stroke="#525F6B"
              strokeWidth="3"
            />

            {/* 1. Northern Snowy Mountains */}
            <path
              d="M 170 132 L 268 74 L 440 66 L 478 138 L 365 166 L 210 174 Z"
              fill="#334354"
              stroke="#7A94AE"
              strokeWidth="1.5"
            />
            {/* Snow peaks */}
            <path
              d="M 218 134 L 245 90 L 274 134 M 268 124 L 304 78 L 340 128 M 342 130 L 378 82 L 416 130"
              fill="#CFE0F0"
              stroke="#6D849B"
              strokeWidth="1.5"
            />

            {/* 2. Land of Ice and Fire */}
            <path
              d="M 455 82 L 620 96 L 655 178 L 548 214 L 456 170 Z"
              fill="#3A3134"
              stroke="#B46934"
              strokeWidth="1.5"
            />
            {/* Ice meets magma rift + Magic Tower silhouette */}
            <path d="M 476 112 L 520 148 L 494 176" stroke="#99D5F2" strokeWidth="2.5" fill="none" />
            <path d="M 594 118 L 558 154 L 598 186" stroke="#F97316" strokeWidth="2.5" fill="none" />
            <path
              d="M 536 164 L 542 124 L 548 164 Z"
              fill="#E4BC78"
              stroke="#101216"
              strokeWidth="1.2"
            />

            {/* 3. Northeastern & Eastern Volcanic Region */}
            <path
              d="M 632 94 L 788 148 L 836 244 L 784 358 L 675 322 L 642 204 Z"
              fill="#35201D"
              stroke="#C2410C"
              strokeWidth="1.5"
            />
            <polygon points="738,188 766,144 794,188" fill="#472822" stroke="#EA580C" strokeWidth="1.4" />
            <polygon points="764,264 794,214 824,264" fill="#472822" stroke="#EA580C" strokeWidth="1.4" />
            <circle cx="766" cy="144" r="5" fill="#F97316" />
            <circle cx="794" cy="214" r="6" fill="#FB923C" />

            {/* 4. Western Deep Forest */}
            <path
              d="M 122 230 L 214 174 L 304 208 L 284 342 L 222 414 L 146 355 L 118 286 Z"
              fill="#1E332B"
              stroke="#347D5B"
              strokeWidth="1.5"
            />
            {[
              [162, 232],
              [194, 212],
              [224, 246],
              [152, 294],
              [190, 316],
              [236, 304],
              [206, 360],
            ].map(([tx, ty], i) => (
              <polygon
                key={i}
                points={`${tx},${ty - 14} ${tx - 10},${ty + 6} ${tx + 10},${ty + 6}`}
                fill="#295240"
                stroke="#438F6D"
                strokeWidth="1"
              />
            ))}

            {/* 5. Central Kingdom & Plains */}
            <path
              d="M 304 208 L 548 214 L 645 278 L 605 362 L 325 360 L 284 342 Z"
              fill="#2E2E24"
              stroke="#B18A50"
              strokeWidth="1.5"
            />
            {/* Royal trade roads */}
            <path
              d="M 446 294 L 270 112 M 446 294 L 166 280 M 446 294 L 542 152 M 446 294 L 426 420"
              fill="none"
              stroke="#9D7D49"
              strokeWidth="2"
              strokeDasharray="5 4"
              opacity="0.7"
            />
            {/* Castle keep glyph */}
            <rect x="434" y="280" width="24" height="22" fill="#60452E" stroke="#E4BC78" strokeWidth="1.5" />
            <rect x="432" y="274" width="6" height="6" fill="#B18A50" />
            <rect x="443" y="274" width="6" height="6" fill="#B18A50" />
            <rect x="454" y="274" width="6" height="6" fill="#B18A50" />

            {/* 6. Southern Desert (Distinct from Cybernetic Crash Site) */}
            <path
              d="M 255 370 L 580 368 L 555 462 L 420 486 L 265 442 Z"
              fill="#4B3820"
              stroke="#D97706"
              strokeWidth="1.5"
            />
            {/* Dune ridges */}
            <path
              d="M 300 402 Q 345 388 390 404 M 415 416 Q 465 402 518 418 M 340 444 Q 395 430 446 446"
              fill="none"
              stroke="#B45309"
              strokeWidth="2"
            />
            {/* Separation ridge between Southern Desert & Extreme Southern Crash Site */}
            <path
              d="M 500 485 L 556 462 L 640 444 L 700 468"
              fill="none"
              stroke="#7A8692"
              strokeWidth="3"
              strokeDasharray="4 2"
            />

            {/* 7. Extreme Southern Crash Site, Time Portal & Subtle Cybernetic Infection */}
            <path
              d="M 526 476 L 692 456 L 714 476 L 642 544 L 535 536 Z"
              fill="#152A2F"
              stroke="#64BFC5"
              strokeWidth="2"
            />
            {/* Subtle cybernetic infection veins creeping cleanly along extreme south */}
            <g className="codex-corruption-veins" stroke="#37A7B2" strokeWidth="1.8" fill="none">
              <path d="M 615 524 L 592 496 L 566 502" />
              <path d="M 615 524 L 642 492 L 668 498" />
              <path d="M 615 524 L 614 478 L 632 464" />
              <circle cx="615" cy="524" r="18" stroke="#DA454B" strokeWidth="1.5" strokeDasharray="3 3" />
            </g>

            {/* Compass Rose in SW Ocean */}
            <g transform="translate(88, 512)" opacity="0.72">
              <circle cx="0" cy="0" r="24" fill="#10151C" stroke="#46515A" strokeWidth="1.2" />
              <polygon points="0,-20 5,-4 0,-8 -5,-4" fill="#E4BC78" />
              <polygon points="0,20 5,4 0,8 -5,4" fill="#64748B" />
              <polygon points="-20,0 -4,-5 -8,0 -4,5" fill="#64748B" />
              <polygon points="20,0 4,-5 8,0 4,5" fill="#64748B" />
              <text x="0" y="-26" textAnchor="middle" fill="#EADCC0" fontSize="10" fontFamily="monospace">
                N
              </text>
            </g>

            {/* Interactive Region Pins */}
            {WORLD_REGIONS.map((region, idx) => {
              const isSelected = region.id === selectedRegionId;
              const isHovered = hoveredId === region.id;
              return (
                <g
                  key={region.id}
                  data-region-marker="true"
                  transform={`translate(${region.x}, ${region.y})`}
                  className="cursor-pointer"
                  tabIndex={0}
                  role="button"
                  aria-label={`Select ${region.name}`}
                  aria-pressed={isSelected}
                  onMouseEnter={() => setHoveredId(region.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onSelectRegion(region.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectRegion(region.id);
                    }
                  }}
                >
                  {(isSelected || isHovered) && (
                    <circle
                      cx={0}
                      cy={0}
                      r={isSelected ? 22 : 18}
                      fill="none"
                      stroke={region.accentColor}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                      strokeDasharray={isSelected ? undefined : '4 3'}
                    />
                  )}
                  <rect
                    x={-11}
                    y={-11}
                    width={22}
                    height={22}
                    fill={isSelected ? region.accentColor : '#101216'}
                    stroke={region.accentColor}
                    strokeWidth={2}
                  />
                  <text
                    x={0}
                    y={4}
                    textAnchor="middle"
                    fill={isSelected ? '#101216' : '#EADCC0'}
                    fontSize="11"
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    {idx + 1}
                  </text>

                  {/* Crisp nameplate */}
                  <g transform={`translate(0, ${region.y > 495 ? -24 : 24})`}>
                    <rect
                      x={-78}
                      y={-9}
                      width={156}
                      height={17}
                      fill={isSelected ? '#1C2228' : '#101216'}
                      fillOpacity={0.94}
                      stroke={isSelected ? region.accentColor : '#46515A'}
                      strokeWidth={isSelected ? 1.5 : 1}
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fill={isSelected ? region.accentColor : '#EADCC0'}
                      fontSize="9"
                      fontWeight="bold"
                      fontFamily="sans-serif"
                    >
                      {region.name.length > 25 ? `${region.name.slice(0, 23)}…` : region.name}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Atlas Legend & Asset Note */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[#E4BC78] border border-[#101216]" />
            Humanity Homelands
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[#EA580C] border border-[#101216]" />
            Volcanic / Rift Zones
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[#64BFC5] border border-[#101216]" />
            Crash Site &amp; Cybernetic Infection
          </span>
        </div>
        <span className="font-mono text-[var(--text-muted)]">
          Scroll or +/- to zoom · Drag when zoomed to pan
        </span>
      </div>
    </div>
  );
};
