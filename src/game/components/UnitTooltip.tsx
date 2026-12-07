import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getSpriteSuiteUnitDef } from '../../engine/hexArenaBoard';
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

export const UnitTooltip: React.FC<UnitTooltipProps> = ({
  info,
  onInspectAbility,
  onTooltipMouseEnter,
  onTooltipMouseLeave,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: 16, top: 16 });

  useLayoutEffect(() => {
    if (!info) return;

    const updatePosition = () => {
      const el = cardRef.current;
      const cardW = el ? el.offsetWidth : 404;
      const cardH = el ? el.offsetHeight : 196;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = 10;
      const gap = 10;

      // In Army Prep (PLAN), anchor top-center relative to the BATTLE button,
      // sitting in the empty dark space directly above the Space/Valor counter box.
      const battleBtn = document.querySelector<HTMLElement>('[data-tutorial-target="ready-cta"]');
      if (battleBtn) {
        const battleRect = battleBtn.getBoundingClientRect();
        const budgetBox = document.querySelector<HTMLElement>('[data-tutorial-target="top-budget"]');
        const budgetRect = budgetBox?.getBoundingClientRect();
        const anchorTop = budgetRect
          ? Math.min(battleRect.top, budgetRect.top)
          : battleRect.top;

        const left = clamp(
          Math.round(battleRect.left + battleRect.width / 2 - cardW / 2),
          pad,
          vw - cardW - pad
        );
        const top = clamp(Math.round(anchorTop - cardH - gap), pad, vh - cardH - pad);
        setCoords({ left, top });
        return;
      }

      const anchor = info.anchorRect ?? {
        left: info.screenX - 18,
        top: info.screenY - 18,
        right: info.screenX + 18,
        bottom: info.screenY + 18,
      };
      const anchorCx = (anchor.left + anchor.right) / 2;
      const anchorCy = (anchor.top + anchor.bottom) / 2;

      if (info.source === 'bench') {
        const left = clamp(Math.round(anchorCx - cardW / 2), pad, vw - cardW - pad);
        const top = clamp(Math.round(anchor.top - cardH - gap), pad, vh - cardH - pad);
        setCoords({ left, top });
        return;
      }

      const candidates = [
        {
          left: anchor.right + gap,
          top: clamp(anchorCy - cardH / 2, pad, vh - cardH - pad),
        },
        {
          left: anchor.left - cardW - gap,
          top: clamp(anchorCy - cardH / 2, pad, vh - cardH - pad),
        },
        {
          left: clamp(anchorCx - cardW / 2, pad, vw - cardW - pad),
          top: anchor.top - cardH - gap,
        },
        {
          left: clamp(anchorCx - cardW / 2, pad, vw - cardW - pad),
          top: anchor.bottom + gap,
        },
      ];

      const fitsCleanly = candidates.find(
        (c) =>
          c.left >= pad &&
          c.top >= pad &&
          c.left + cardW <= vw - pad &&
          c.top + cardH <= vh - pad
      );

      if (fitsCleanly) {
        setCoords({ left: Math.round(fitsCleanly.left), top: Math.round(fitsCleanly.top) });
        return;
      }

      let best = candidates[0];
      let bestScore = -Infinity;
      for (const c of candidates) {
        const ix0 = Math.max(pad, c.left);
        const iy0 = Math.max(pad, c.top);
        const ix1 = Math.min(vw - pad, c.left + cardW);
        const iy1 = Math.min(vh - pad, c.top + cardH);
        const visibleArea = Math.max(0, ix1 - ix0) * Math.max(0, iy1 - iy0);

        const ox0 = Math.max(anchor.left, c.left);
        const oy0 = Math.max(anchor.top, c.top);
        const ox1 = Math.min(anchor.right, c.left + cardW);
        const oy1 = Math.min(anchor.bottom, c.top + cardH);
        const overlapArea = Math.max(0, ox1 - ox0) * Math.max(0, oy1 - oy0);

        const score = visibleArea - overlapArea * 3;
        if (score > bestScore) {
          bestScore = score;
          best = c;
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
      onMouseEnter={onTooltipMouseEnter}
      onMouseLeave={onTooltipMouseLeave}
      style={{ left: coords.left, top: coords.top, zIndex: 'var(--z-tooltip)' }}
      className="unit-tooltip-panel fixed w-[404px] max-w-[calc(100vw-20px)] pointer-events-auto"
    >
      {/* Header: Animated Sprite + Name + Two Smaller Tags + Tier Name on Right */}
      <div className="unit-tooltip-header">
        <UnitHoverSprite team={info.team} classId={info.classId} hoverKey={hoverKey} size={52} />

        <div className="min-w-0 flex-1 flex flex-col justify-center gap-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className="unit-tooltip-name truncate"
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
            <div className="flex items-center gap-2 overflow-hidden">
              {liveStatus.activeTags.slice(0, 2).map((tag, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 text-[8px] truncate"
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
                  <span className="truncate">{tag.label}</span>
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
          <div className="unit-tooltip-ability-name truncate">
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
            <div className="unit-tooltip-ability-name truncate">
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
