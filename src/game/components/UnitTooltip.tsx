import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ARENA_CANVAS_W,
  ARENA_HEX_RADIUS,
  gameAxialToArenaPixel,
  getSpriteSuiteUnitDef,
} from '../../engine/hexArenaBoard';
import { assetManager, gameAssetAdapter } from '../../shared/assets';
import {
  CLASS_DEFS,
  getTierDisplayName,
  getUnitStatsForTier,
} from '../engine/classes';
import { getUnitLiveSkillStatus } from '../engine/skillIndicators';
import { SYNERGY_TOOLTIP_META } from '../engine/synergyOrder';
import type { BattleUnitState, Team, Tier, UnitClassId } from '../engine/types';
import {
  ApprovedStatusIcon,
  ApprovedSynergyIcon,
  ApprovedTooltipStatIcon,
  TierRankIcon,
  type TooltipStatIconId,
} from './ApprovedAssetIcons';
import type { HoverUnitInfo } from './HexBoardCanvas';
import { useUniformTextFit, type UniformTextFitGroup } from './useUniformTextFit';

export interface AbilityInspectRequest {
  team: Team;
  classId: UnitClassId;
  tier: Tier;
  abilityKind: 'passive' | 'super' | 'basic';
  unitId?: string;
  liveUnit?: BattleUnitState;
  allLiveUnits?: BattleUnitState[];
}

interface UnitTooltipProps {
  info: HoverUnitInfo | null;
  interactive?: boolean;
  onInspectAbility?: (req: AbilityInspectRequest) => void;
  onTooltipMouseEnter?: () => void;
  onTooltipMouseLeave?: () => void;
}

const SE_ANGLE_RAD = Math.PI / 4;

interface UnitHoverSpriteProps {
  team: Team;
  classId: UnitClassId;
  hoverKey: string;
  size?: number;
}

const UnitHoverSprite: React.FC<UnitHoverSpriteProps> = ({
  team,
  classId,
  hoverKey,
  size = 54,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [animPhase, setAnimPhase] = useState<'victory' | 'idle'>('victory');
  const [frame, setFrame] = useState(0);
  const [assetRev, setAssetRev] = useState(0);

  useEffect(() => assetManager.subscribe(() => setAssetRev((v) => v + 1)), []);

  useEffect(() => {
    const victoryAsset = assetManager.resolveUnitSprite(team, classId, 'victory');
    const idleAsset = assetManager.resolveUnitSprite(team, classId, 'idle');
    if (victoryAsset) void assetManager.loadImage(victoryAsset);
    if (idleAsset) void assetManager.loadImage(idleAsset);
  }, [team, classId]);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      setAnimPhase('idle');
      setFrame(0);
      return;
    }

    setAnimPhase('victory');
    setFrame(0);

    const victoryCount = Math.max(
      1,
      gameAssetAdapter.getUnitAnimationSpec(team, classId, 'victory').frameCount
    );
    const idleCount = Math.max(
      1,
      gameAssetAdapter.getUnitAnimationSpec(team, classId, 'idle').frameCount
    );

    let currentPhase: 'victory' | 'idle' = 'victory';
    let currentFrame = 0;
    let idleTimer: number | null = null;

    const victoryTimer = window.setInterval(() => {
      currentFrame += 1;
      if (currentFrame < victoryCount) {
        setFrame(currentFrame);
        return;
      }

      window.clearInterval(victoryTimer);
      currentPhase = 'idle';
      currentFrame = 0;
      setAnimPhase('idle');
      setFrame(0);

      idleTimer = window.setInterval(() => {
        if (currentPhase !== 'idle') return;
        currentFrame = (currentFrame + 1) % idleCount;
        setFrame(currentFrame);
      }, 155);
    }, 95);

    return () => {
      window.clearInterval(victoryTimer);
      if (idleTimer !== null) window.clearInterval(idleTimer);
    };
  }, [hoverKey, team, classId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    const slice = gameAssetAdapter.resolveAndGetUnitFrameSync(
      team,
      classId,
      animPhase,
      SE_ANGLE_RAD,
      frame,
      true
    );
    if (slice) {
      ctx.drawImage(
        slice.image,
        slice.sx,
        slice.sy,
        slice.sw,
        slice.sh,
        0,
        0,
        canvas.width,
        canvas.height
      );
      return;
    }

    const fallbackDef = getSpriteSuiteUnitDef(team, classId);
    if (fallbackDef) {
      const sprite = fallbackDef.drawFn('SE', animPhase, frame);
      ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height);
    }
  }, [team, classId, animPhase, frame, assetRev]);

  return (
    <div
      className="unit-tooltip-sprite-frame shrink-0"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        width={100}
        height={100}
        style={{ width: size, height: size, imageRendering: 'pixelated' }}
        className="block select-none"
      />
    </div>
  );
};

function formatStatNumber(val: number): string {
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
}

function clamp(v: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, v));
}

function rectOverlapArea(
  ax0: number,
  ay0: number,
  ax1: number,
  ay1: number,
  bx0: number,
  by0: number,
  bx1: number,
  by1: number
): number {
  const ox = Math.max(0, Math.min(ax1, bx1) - Math.max(ax0, bx0));
  const oy = Math.max(0, Math.min(ay1, by1) - Math.max(ay0, by0));
  return ox * oy;
}

const UNIT_TOOLTIP_FIT_GROUPS: readonly UniformTextFitGroup[] = [
  { selector: '.unit-tooltip-name', maxPx: 12, minPx: 7.5 },
  { selector: '.unit-tooltip-ability-name', maxPx: 10, minPx: 6.5 },
];

export const UnitTooltip: React.FC<UnitTooltipProps> = ({
  info,
  interactive = true,
  onInspectAbility,
  onTooltipMouseEnter,
  onTooltipMouseLeave,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const isCardHoveredRef = useRef(false);
  const lastHoverKeyRef = useRef<string | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: 16, top: 16 });

  useUniformTextFit(cardRef, UNIT_TOOLTIP_FIT_GROUPS, [
    info?.team,
    info?.classId,
    info?.tier,
    info?.unitId,
  ]);

  useLayoutEffect(() => {
    if (!interactive) {
      isCardHoveredRef.current = false;
    }
    if (!info) {
      isCardHoveredRef.current = false;
      lastHoverKeyRef.current = null;
      return;
    }

    const nextKey = `${info.source ?? 'board'}:${info.team}:${info.classId}:${info.unitId ?? `${info.q},${info.r}`}`;
    const isSameHoveredTarget = lastHoverKeyRef.current === nextKey;
    lastHoverKeyRef.current = nextKey;

    if (interactive && isSameHoveredTarget && isCardHoveredRef.current) {
      return;
    }

    const updatePosition = () => {
      const el = cardRef.current;
      const cardW = el ? el.offsetWidth : 404;
      const cardH = el ? el.offsetHeight : 196;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = 10;
      const gap = 10;

      // Resolve live unit hex bounds if unit has moved during combat playback
      let anchor = info.anchorRect;
      if (info.source !== 'bench' && info.liveUnit) {
        const boardCanvas = document.querySelector<HTMLCanvasElement>(
          '[data-tutorial-target="board-canvas"] canvas'
        );
        if (boardCanvas && boardCanvas.width > 0 && boardCanvas.height > 0) {
          const rect = boardCanvas.getBoundingClientRect();
          const px = gameAxialToArenaPixel(info.liveUnit.q, info.liveUnit.r, 'castle_west');
          const scaleX = rect.width / ARENA_CANVAS_W;
          const scaleY = rect.height / boardCanvas.height;
          const cx = rect.left + px.x * scaleX;
          const cy = rect.top + px.y * scaleY;
          const rx = ARENA_HEX_RADIUS * 0.95 * scaleX;
          const topPad = ARENA_HEX_RADIUS * 1.15 * scaleY;
          const bottomPad = ARENA_HEX_RADIUS * 0.85 * scaleY;
          anchor = {
            left: cx - rx,
            top: cy - topPad,
            right: cx + rx,
            bottom: cy + bottomPad,
          };
        }
      }

      if (!anchor) {
        anchor = {
          left: info.screenX - 18,
          top: info.screenY - 18,
          right: info.screenX + 18,
          bottom: info.screenY + 18,
        };
      }

      const anchorCx = (anchor.left + anchor.right) / 2;
      const anchorCy = (anchor.top + anchor.bottom) / 2;

      if (info.source === 'bench') {
        const benchEl = document.querySelector<HTMLElement>(
          '[data-tutorial-target="left-bench"]'
        );
        const benchTop = benchEl ? Math.min(anchor.top, benchEl.getBoundingClientRect().top) : anchor.top;
        const left = clamp(Math.round(anchorCx - cardW / 2), pad, vw - cardW - pad);
        const top = clamp(Math.round(benchTop - cardH - gap), pad, vh - cardH - pad);
        setCoords({ left, top });
        return;
      }

      const preferLeft = anchorCx > vw * 0.52;
      const clampedTopMid = clamp(anchorCy - cardH / 2, pad, vh - cardH - pad);
      const clampedLeftMid = clamp(anchorCx - cardW / 2, pad, vw - cardW - pad);

      const candidates = [
        ...(preferLeft
          ? [
              { left: anchor.left - cardW - gap, top: clampedTopMid },
              { left: anchor.right + gap, top: clampedTopMid },
            ]
          : [
              { left: anchor.right + gap, top: clampedTopMid },
              { left: anchor.left - cardW - gap, top: clampedTopMid },
            ]),
        { left: clampedLeftMid, top: anchor.top - cardH - gap },
        { left: clampedLeftMid, top: anchor.bottom + gap },
        ...(preferLeft
          ? [
              {
                left: anchor.left - cardW - gap,
                top: clamp(anchor.top, pad, vh - cardH - pad),
              },
              {
                left: anchor.left - cardW - gap,
                top: clamp(anchor.bottom - cardH, pad, vh - cardH - pad),
              },
            ]
          : [
              {
                left: anchor.right + gap,
                top: clamp(anchor.top, pad, vh - cardH - pad),
              },
              {
                left: anchor.right + gap,
                top: clamp(anchor.bottom - cardH, pad, vh - cardH - pad),
              },
            ]),
      ];

      // Collect key HUD regions to keep unobstructed when nearby space is free
      const hudRects: DOMRect[] = [];
      for (const selector of [
        '[data-tutorial-target="phase-stepper"]',
        '.tarot-table',
        '.floating-battle-dock',
      ]) {
        const hudEl = document.querySelector<HTMLElement>(selector);
        if (hudEl) hudRects.push(hudEl.getBoundingClientRect());
      }

      let best = candidates[0];
      let bestScore = -Infinity;

      for (const c of candidates) {
        const cx0 = clamp(c.left, pad, vw - cardW - pad);
        const cy0 = clamp(c.top, pad, vh - cardH - pad);
        const cx1 = cx0 + cardW;
        const cy1 = cy0 + cardH;

        const outOfBoundsPenalty =
          (c.left < pad ? pad - c.left : 0) +
          (c.top < pad ? pad - c.top : 0) +
          (c.left + cardW > vw - pad ? c.left + cardW - (vw - pad) : 0) +
          (c.top + cardH > vh - pad ? c.top + cardH - (vh - pad) : 0);

        const visibleArea =
          Math.max(0, Math.min(vw - pad, c.left + cardW) - Math.max(pad, c.left)) *
          Math.max(0, Math.min(vh - pad, c.top + cardH) - Math.max(pad, c.top));

        const anchorOverlap = rectOverlapArea(
          cx0,
          cy0,
          cx1,
          cy1,
          anchor.left,
          anchor.top,
          anchor.right,
          anchor.bottom
        );

        let hudOverlap = 0;
        for (const hr of hudRects) {
          hudOverlap += rectOverlapArea(cx0, cy0, cx1, cy1, hr.left, hr.top, hr.right, hr.bottom);
        }

        const score =
          visibleArea -
          outOfBoundsPenalty * 120 -
          anchorOverlap * 12 -
          hudOverlap * 1.5;

        if (score > bestScore) {
          bestScore = score;
          best = { left: cx0, top: cy0 };
        }
      }

      setCoords({
        left: Math.round(clamp(best.left, pad, vw - cardW - pad)),
        top: Math.round(clamp(best.top, pad, vh - cardH - pad)),
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    return () => window.removeEventListener('resize', updatePosition);
  }, [info]);

  if (!info) return null;

  const def = CLASS_DEFS[info.classId];
  const stats = getUnitStatsForTier(info.classId, info.tier);
  const name = info.team === 'player' ? def.playerName : def.aiName;
  const faction = info.team === 'player' ? 'humanity' : 'machines';
  const tierName = getTierDisplayName(info.tier, info.team);
  const live = info.liveUnit;
  const liveStatus = live ? getUnitLiveSkillStatus(live, info.allLiveUnits) : null;

  const hoverKey = `${info.source ?? 'board'}:${info.team}:${info.classId}:${info.tier}:${info.unitId ?? `${info.q},${info.r}`}`;

  const statItems: Array<{
    id: TooltipStatIconId;
    label: string;
    value: string;
    tone?: string;
  }> = [
    {
      id: 'stat_health',
      label: 'HP',
      value: String(live ? live.hp : stats.hp),
      tone: live && live.hp < live.maxHp ? '#E08684' : undefined,
    },
    {
      id: 'stat_attack',
      label: 'ATK',
      value: String(live ? live.atk : stats.atk),
    },
    {
      id: 'stat_defense',
      label: 'DEF',
      value: String(live ? live.def : stats.def),
    },
    {
      id: 'stat_move_speed',
      label: 'MOV SPD',
      value: formatStatNumber(live ? live.moveSpeed : stats.moveSpeed),
    },
    {
      id: 'stat_attack_speed',
      label: 'ATK SPD',
      value: formatStatNumber(live ? live.baseAtkSpeed : stats.atkSpeed),
    },
    {
      id: 'stat_range',
      label: 'RANGE',
      value: String(live ? live.range : stats.range),
    },
    {
      id: 'stat_crit',
      label: 'CRIT',
      value: `${Math.round((live ? live.critRate : stats.critRate) * 100)}%`,
    },
  ];

  const resourceIconId: TooltipStatIconId =
    info.team === 'player' ? 'stat_mana' : 'stat_energy';
  const resourceText =
    info.energy !== undefined && info.maxEnergy !== undefined
      ? `${info.energy}/${info.maxEnergy}`
      : String(def.energyCost);

  const inspectAbility = (abilityKind: 'passive' | 'super') => {
    onInspectAbility?.({
      team: info.team,
      classId: info.classId,
      tier: info.tier,
      abilityKind,
      unitId: info.unitId,
      liveUnit: info.liveUnit,
      allLiveUnits: info.allLiveUnits,
    });
  };

  return (
    <div
      ref={cardRef}
      role="dialog"
      data-faction={faction}
      aria-label={`${name} (${tierName}) details`}
      onMouseEnter={
        interactive
          ? () => {
              isCardHoveredRef.current = true;
              onTooltipMouseEnter?.();
            }
          : undefined
      }
      onMouseLeave={
        interactive
          ? () => {
              isCardHoveredRef.current = false;
              onTooltipMouseLeave?.();
            }
          : undefined
      }
      style={{ left: coords.left, top: coords.top, zIndex: 'var(--z-tooltip)' }}
      className={`unit-tooltip-panel fixed w-[404px] max-w-[calc(100vw-20px)] ${
        interactive ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      {/* Header: Animated Sprite + Name + Two Smaller Tags + Tier Name on Right */}
      <div className="unit-tooltip-header">
        <UnitHoverSprite team={info.team} classId={info.classId} hoverKey={hoverKey} size={52} />

        <div className="min-w-0 flex-1 flex flex-col justify-center gap-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className="unit-tooltip-name whitespace-nowrap min-w-0"
              style={{
                color:
                  info.team === 'player'
                    ? 'var(--fi-human-gold-bright)'
                    : 'var(--fi-machine-cyan)',
              }}
            >
              {name}
            </span>
            <span className="unit-tooltip-tier shrink-0">
              <TierRankIcon faction={faction} tier={info.tier} size={13} />
              <span>{tierName}</span>
            </span>
          </div>

          <div className="unit-tooltip-tags">
            {def.tags.map((tag, idx) => (
              <React.Fragment key={tag}>
                {idx > 0 && <span className="unit-tooltip-tag-sep" aria-hidden="true">·</span>}
                <span className="unit-tooltip-tag">
                  <ApprovedSynergyIcon faction={faction} synergyId={tag} tier="inactive" size={11} />
                  <span>{SYNERGY_TOOLTIP_META[tag].name}</span>
                </span>
              </React.Fragment>
            ))}
          </div>

          {liveStatus && liveStatus.activeTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {liveStatus.activeTags.slice(0, 2).map((tag, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 text-[8px] whitespace-nowrap"
                  style={{
                    color:
                      tag.tone === 'cyan'
                        ? 'var(--fi-machine-cyan)'
                        : tag.tone === 'rose'
                          ? '#E08684'
                          : tag.tone === 'violet'
                            ? '#D8B4FE'
                            : tag.tone === 'emerald'
                              ? 'var(--fi-success)'
                              : 'var(--fi-human-gold-bright)',
                  }}
                >
                  <ApprovedStatusIcon label={tag.label} size={10} />
                  <span>{tag.label}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 7-Stat Row (Icons + Numbers Only) */}
      <div className="unit-tooltip-stats" aria-label="Unit statistics">
        {statItems.map((item) => (
          <div
            key={item.id}
            className="unit-tooltip-stat-cell"
            title={`${item.label}: ${item.value}`}
            aria-label={`${item.label} ${item.value}`}
          >
            <ApprovedTooltipStatIcon id={item.id} size={12} />
            <span
              className="tabular-nums"
              style={item.tone ? { color: item.tone } : undefined}
            >
              {item.value}
            </span>
          </div>
        ))}
      </div>

      {/* Passive Clickable Ability Button */}
      <button
        type="button"
        onClick={() => inspectAbility('passive')}
        className="unit-tooltip-ability-btn is-passive"
        aria-label={`Inspect Passive: ${def.passiveName[info.team]}`}
      >
        <div className="min-w-0 flex-1 text-left">
          <div className="unit-tooltip-ability-kind">Passive</div>
          <div className="unit-tooltip-ability-name whitespace-nowrap min-w-0">
            {def.passiveName[info.team]}
          </div>
          <div className="unit-tooltip-ability-short">{def.passiveShort[info.team]}</div>
        </div>
        <span className="unit-tooltip-ability-arrow" aria-hidden="true">›</span>
      </button>

      {/* Super Clickable Ability Button + Right Mana/Energy Cost Cell */}
      <div className="unit-tooltip-super-row">
        <button
          type="button"
          onClick={() => inspectAbility('super')}
          className="unit-tooltip-ability-btn is-super min-w-0 flex-1"
          aria-label={`Inspect Super: ${def.superName[info.team]}`}
        >
          <div className="min-w-0 flex-1 text-left">
            <div className="unit-tooltip-ability-kind">Super</div>
            <div className="unit-tooltip-ability-name whitespace-nowrap min-w-0">
              {def.superName[info.team]}
            </div>
            <div className="unit-tooltip-ability-short">{def.superShort[info.team]}</div>
          </div>
          <span className="unit-tooltip-ability-arrow" aria-hidden="true">›</span>
        </button>

        <div
          className="unit-tooltip-cost-box shrink-0"
          title={
            info.team === 'player'
              ? `Mana requirement: ${resourceText}`
              : `Energy requirement: ${resourceText}`
          }
          aria-label={
            info.team === 'player'
              ? `Mana ${resourceText}`
              : `Energy ${resourceText}`
          }
        >
          <ApprovedTooltipStatIcon id={resourceIconId} size={13} />
          <span className="tabular-nums">{resourceText}</span>
        </div>
      </div>
    </div>
  );
};
