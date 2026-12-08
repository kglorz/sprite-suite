import React from 'react';
import { getUnitTierBreakdown } from '../../codex/codexData';
import { CLASS_DEFS } from '../../engine/classes';
import type { Team, Tier, UnitClassId } from '../../engine/types';
import {
  ApprovedTooltipStatIcon,
  ChipsIcon,
  TierRankIcon,
  ValorIcon,
  type TooltipStatIconId,
} from '../ApprovedAssetIcons';
import { PixelUiIcon } from '../PixelUiIcons';

interface UnitStatsPanelProps {
  team: Team;
  classId: UnitClassId;
  tier: Tier;
  onSelectTier: (tier: Tier) => void;
}

function formatNum(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

export const UnitStatsPanel: React.FC<UnitStatsPanelProps> = ({
  team,
  classId,
  tier,
  onSelectTier,
}) => {
  const faction = team === 'player' ? 'humanity' : 'machines';
  const def = CLASS_DEFS[classId];
  const tiers = getUnitTierBreakdown(classId, team);
  const current = tiers.find((t) => t.tier === tier) ?? tiers[0];
  const stats = current.stats;

  const statRows: Array<{
    key: string;
    label: string;
    value: string;
    delta?: number;
    statIcon?: TooltipStatIconId;
    customIcon?: 'army' | 'valor' | 'chips' | 'crit_dmg';
  }> = [
    {
      key: 'hp',
      label: 'Max HP',
      value: String(stats.hp),
      delta: current.prevDelta?.hp,
      statIcon: 'stat_health',
    },
    {
      key: 'atk',
      label: 'ATK',
      value: String(stats.atk),
      delta: current.prevDelta?.atk,
      statIcon: 'stat_attack',
    },
    {
      key: 'def',
      label: 'DEF',
      value: String(stats.def),
      delta: current.prevDelta?.def,
      statIcon: 'stat_defense',
    },
    {
      key: 'atk_spd',
      label: 'Attack Speed',
      value: `${formatNum(stats.atkSpeed)}/s`,
      statIcon: 'stat_attack_speed',
    },
    {
      key: 'move_spd',
      label: 'Move Speed',
      value: formatNum(stats.moveSpeed),
      statIcon: 'stat_move_speed',
    },
    {
      key: 'range',
      label: 'Attack Range',
      value: `${stats.range} hex`,
      statIcon: 'stat_range',
    },
    {
      key: 'crit_rate',
      label: 'Crit Chance',
      value: `${Math.round(stats.critRate * 100)}%`,
      statIcon: 'stat_crit',
    },
    {
      key: 'crit_dmg',
      label: 'Crit Damage',
      value: '1.5× (ceil)',
      customIcon: 'crit_dmg',
    },
    {
      key: 'resource',
      label: team === 'player' ? 'Mana Cost' : 'Energy Cost',
      value: String(stats.energyCost),
      statIcon: team === 'player' ? 'stat_mana' : 'stat_energy',
    },
    {
      key: 'space',
      label: 'Army Space',
      value: `${stats.space} slot`,
      customIcon: 'army',
    },
    {
      key: 'upgrade',
      label: team === 'player' ? 'Total Valor' : 'Total Chips',
      value: String(current.valorTotal),
      customIcon: team === 'player' ? 'valor' : 'chips',
    },
  ];

  return (
    <section className="war-panel p-3 space-y-2 min-w-0 overflow-hidden">
      {/* Tier Selector */}
      <div className="grid grid-cols-3 gap-1.5 min-w-0" role="group" aria-label="Unit tier">
        {tiers.map((entry) => {
          const active = entry.tier === tier;
          return (
            <button
              key={entry.tier}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectTier(entry.tier)}
              className={`codex-tier-btn ${active ? 'is-active' : ''} is-${faction}`}
            >
              <TierRankIcon faction={faction} tier={entry.tier} size={17} />
              <span className="truncate">{entry.tierName}</span>
            </button>
          );
        })}
      </div>

      {/* Expanded 4-Column Statistics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 min-w-0">
        {statRows.map((row) => (
          <div key={row.key} className="codex-stat-cell min-w-0 overflow-hidden">
            <div className="flex items-center gap-1.5 min-w-0">
              {row.statIcon && <ApprovedTooltipStatIcon id={row.statIcon} size={13} />}
              {row.customIcon === 'army' && (
                <PixelUiIcon name="army" size={12} className="text-[var(--fi-human-gold-bright)] shrink-0" />
              )}
              {row.customIcon === 'valor' && <ValorIcon size={13} />}
              {row.customIcon === 'chips' && <ChipsIcon size={13} />}
              {row.customIcon === 'crit_dmg' && (
                <ApprovedTooltipStatIcon id="stat_crit" size={13} />
              )}
              <span className="codex-stat-label truncate">{row.label}</span>
            </div>
            <div className="flex items-baseline justify-between gap-1 mt-0.5 min-w-0">
              <span className="codex-stat-value tabular-nums truncate">{row.value}</span>
              {row.delta !== undefined && row.delta > 0 && (
                <span className="codex-stat-delta tabular-nums shrink-0">+{row.delta}</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Compact Tier Improvements Summary */}
      <div className="war-subpanel px-2.5 py-1.5 text-[11px] leading-snug text-[var(--text-secondary)] min-w-0 overflow-hidden break-words">
        <span className="font-semibold text-[var(--fi-text-primary)]">
          {current.tierName}:{' '}
        </span>
        {tier === 1 && (
          <span>
            Base deployment ({def.space} slot, 0 {team === 'player' ? 'Valor' : 'Chips'}). Unlocks{' '}
            {def.passiveName[team]} and {def.superName[team]} at baseline rank.
          </span>
        )}
        {tier === 2 && (
          <span>
            2 {team === 'player' ? 'Valor' : 'Chips'} total (+10% HP/ATK/DEF); upgrades{' '}
            <strong className="text-[var(--fi-success)]">{def.passiveName[team]}</strong>:{' '}
            {def.passiveTier2[team]}
          </span>
        )}
        {tier === 3 && (
          <span>
            5 {team === 'player' ? 'Valor' : 'Chips'} total (+32% HP/ATK/DEF); upgrades{' '}
            <strong className="text-[var(--fi-human-gold-bright)]">{def.superName[team]}</strong>:{' '}
            {def.superTier3[team]}
          </span>
        )}{' '}
        <span className="text-[10px] font-mono text-[var(--text-muted)]">
          (Base stats exclude temporary battle buffs.)
        </span>
      </div>
    </section>
  );
};
