import React, { useEffect, useRef } from 'react';
import {
  CLASS_DEFS,
  TIER_BONUSES,
  getTierDisplayName,
  getUnitStatsForTier,
} from '../engine/classes';
import { getUnitLiveSkillStatus } from '../engine/skillIndicators';
import { SYNERGY_TOOLTIP_META } from '../engine/synergyOrder';
import type { BattleUnitState, Team, Tier, UnitClassId } from '../engine/types';
import {
  ApprovedCloseButton,
  ApprovedStatusIcon,
  ApprovedSynergyIcon,
  ApprovedTooltipStatIcon,
  TierRankIcon,
} from './ApprovedAssetIcons';
import { UnitPortrait } from './UnitPortrait';
import { useUniformTextFit, type UniformTextFitGroup } from './useUniformTextFit';

export interface InspectedAbilityTarget {
  team: Team;
  classId: UnitClassId;
  tier: Tier;
  abilityKind: 'passive' | 'super' | 'basic';
  unitId?: string;
  liveUnit?: BattleUnitState;
  allLiveUnits?: BattleUnitState[];
}

interface AbilityInspectorProps {
  target: InspectedAbilityTarget | null;
  onSelectKind: (kind: 'passive' | 'super' | 'basic') => void;
  onClose: () => void;
}

const INSPECTOR_FIT_GROUPS: readonly UniformTextFitGroup[] = [
  { selector: '[data-fit="inspector-unit-name"]', maxPx: 12, minPx: 7.5 },
  { selector: '[data-fit="inspector-ability-title"]', maxPx: 12, minPx: 7.5 },
  { selector: '[data-fit="inspector-tab"]', maxPx: 9, minPx: 6.5 },
];

export const AbilityInspector: React.FC<AbilityInspectorProps> = ({
  target,
  onSelectKind,
  onClose,
}) => {
  const dockRef = useRef<HTMLElement | null>(null);

  useUniformTextFit(dockRef, INSPECTOR_FIT_GROUPS, [
    target?.team,
    target?.classId,
    target?.tier,
    target?.abilityKind,
  ]);
  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const { team, classId, tier, abilityKind, liveUnit, allLiveUnits } = target;
  const def = CLASS_DEFS[classId];
  const stats = getUnitStatsForTier(classId, tier);
  const unitName = team === 'player' ? def.playerName : def.aiName;
  const faction = team === 'player' ? 'humanity' : 'machines';
  const tierName = getTierDisplayName(tier, team);
  const tier2Name = TIER_BONUSES[2].label[team];
  const tier3Name = TIER_BONUSES[3].label[team];
  const resourceName = team === 'player' ? 'Mana' : 'Energy';
  const resourceIconId = team === 'player' ? 'stat_mana' : 'stat_energy';
  const liveStatus = liveUnit ? getUnitLiveSkillStatus(liveUnit, allLiveUnits) : null;

  return (
    <aside
      ref={dockRef}
      data-faction={faction}
      aria-label={`${unitName} ability inspector`}
      className="ability-inspector-dock pointer-events-auto"
    >
      {/* Inspector Header */}
      <div className="ability-inspector-head">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <UnitPortrait
            classId={classId}
            team={team}
            tier={tier}
            variant="icon"
            size={30}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span
                data-fit="inspector-unit-name"
                className="text-[12px] font-bold whitespace-nowrap min-w-0"
                style={{
                  color:
                    team === 'player'
                      ? 'var(--fi-human-gold-bright)'
                      : 'var(--fi-machine-cyan)',
                }}
              >
                {unitName}
              </span>
              <span
                className="inline-flex items-center gap-1 text-[9px] font-bold shrink-0 whitespace-nowrap"
                style={{
                  color:
                    team === 'player'
                      ? 'var(--fi-human-gold-bright)'
                      : 'var(--fi-machine-cyan)',
                }}
              >
                <TierRankIcon faction={faction} tier={tier} size={12} />
                <span>{tierName}</span>
              </span>
            </div>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              {def.tags.map((tag, idx) => (
                <React.Fragment key={tag}>
                  {idx > 0 && (
                    <span className="text-[8px] text-[var(--fi-text-muted)]" aria-hidden="true">
                      ·
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-[8px] text-[var(--fi-text-primary)]">
                    <ApprovedSynergyIcon faction={faction} synergyId={tag} tier="inactive" size={10} />
                    <span>{SYNERGY_TOOLTIP_META[tag].name}</span>
                  </span>
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
        <ApprovedCloseButton onClick={onClose} label="Close Ability Inspector" size={24} />
      </div>

      {/* Ability Selector Tabs */}
      <div
        role="tablist"
        aria-label="Inspect unit ability"
        className="mm-seg-group grid grid-cols-3 gap-1 p-1"
      >
        {(
          [
            { id: 'passive', label: 'Passive' },
            { id: 'super', label: 'Super' },
            { id: 'basic', label: 'Basic' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            data-fit="inspector-tab"
            aria-selected={abilityKind === tab.id}
            aria-pressed={abilityKind === tab.id}
            onClick={() => onSelectKind(tab.id)}
            className="mm-seg-btn px-1.5 py-1 text-[9px] text-center whitespace-nowrap min-w-0"
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Detailed Ability Explanation */}
      <div className="ability-inspector-body">
        {abilityKind === 'passive' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-[8px] font-semibold text-[var(--fi-success)]">Passive</div>
                <h3
                  data-fit="inspector-ability-title"
                  className="text-[12px] font-bold text-[var(--fi-text-primary)] mt-0.5 whitespace-nowrap min-w-0"
                >
                  {def.passiveName[team]}
                </h3>
              </div>
              <span className="text-[9px] font-mono text-[var(--fi-text-muted)]">
                {tier >= 2 ? `${tier2Name}+ Active` : `${tierName} Base`}
              </span>
            </div>

            {liveStatus && (
              <div
                className="ability-inspector-subcard text-[9px] leading-relaxed"
                style={{
                  color: liveStatus.passiveActiveHighlight
                    ? 'var(--fi-success)'
                    : 'var(--fi-text-primary)',
                }}
              >
                {liveStatus.passiveStatus}
              </div>
            )}

            {(classId !== 'archer' || tier === 1) && (
              <div className="ability-inspector-subcard">
                <div
                  className="text-[8px] font-semibold mb-1"
                  style={{
                    color:
                      team === 'player'
                        ? 'var(--fi-human-gold-bright)'
                        : 'var(--fi-machine-cyan)',
                  }}
                >
                  {TIER_BONUSES[1].label[team]} Effect
                </div>
                <p className="text-[10px] leading-relaxed text-[var(--fi-text-primary)]">
                  {def.passiveTier1[team]}
                </p>
              </div>
            )}

            <div
              className="ability-inspector-subcard"
              data-highlighted={tier >= 2}
            >
              <div
                className="text-[8px] font-semibold mb-1"
                style={{
                  color:
                    tier >= 2
                      ? team === 'player'
                        ? 'var(--fi-human-gold-bright)'
                        : 'var(--fi-machine-cyan)'
                      : 'var(--fi-text-muted)',
                }}
              >
                {tier >= 2 ? `${tier2Name} Upgrade Active` : `Unlocks at ${tier2Name} (+2 Valor)`}
              </div>
              <p
                className="text-[10px] leading-relaxed"
                style={{
                  color: tier >= 2 ? 'var(--fi-text-primary)' : 'var(--fi-text-muted)',
                }}
              >
                {def.passiveTier2[team]}
              </p>
            </div>
          </div>
        )}

        {abilityKind === 'super' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div
                  className="text-[8px] font-semibold"
                  style={{
                    color:
                      team === 'player'
                        ? 'var(--fi-human-gold-bright)'
                        : 'var(--fi-machine-cyan)',
                  }}
                >
                  Super
                </div>
                <h3
                  data-fit="inspector-ability-title"
                  className="text-[12px] font-bold text-[var(--fi-text-primary)] mt-0.5 whitespace-nowrap min-w-0"
                >
                  {def.superName[team]}
                </h3>
              </div>
              <div className="ability-inspector-chip inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold text-[var(--fi-text-primary)] shrink-0">
                <ApprovedTooltipStatIcon id={resourceIconId} size={13} />
                <span className="tabular-nums">
                  {liveUnit ? `${liveUnit.energy}/${liveUnit.maxEnergy}` : def.energyCost}
                </span>
                <span className="text-[8px] font-normal text-[var(--fi-text-muted)]">
                  {resourceName}
                </span>
              </div>
            </div>

            {liveStatus && (
              <div
                className="ability-inspector-subcard text-[9px] leading-relaxed"
                style={{
                  color: liveStatus.superReady
                    ? 'var(--fi-human-gold-bright)'
                    : 'var(--fi-text-primary)',
                }}
              >
                {liveStatus.superStatus}
              </div>
            )}

            {(!['assassin', 'archer', 'mage'].includes(classId) || tier < 3) && (
              <div className="ability-inspector-subcard">
                <div
                  className="text-[8px] font-semibold mb-1"
                  style={{
                    color:
                      team === 'player'
                        ? 'var(--fi-human-gold-bright)'
                        : 'var(--fi-machine-cyan)',
                  }}
                >
                  {TIER_BONUSES[1].label[team]} Effect
                </div>
                <p className="text-[10px] leading-relaxed text-[var(--fi-text-primary)]">
                  {def.superTier1[team]}
                </p>
              </div>
            )}

            <div
              className="ability-inspector-subcard"
              data-highlighted={tier >= 3}
            >
              <div
                className="text-[8px] font-semibold mb-1"
                style={{
                  color:
                    tier >= 3
                      ? team === 'player'
                        ? 'var(--fi-human-gold-bright)'
                        : 'var(--fi-machine-cyan)'
                      : 'var(--fi-text-muted)',
                }}
              >
                {tier >= 3 ? `${tier3Name} Upgrade Active` : `Unlocks at ${tier3Name} (5 Valor total)`}
              </div>
              <p
                className="text-[10px] leading-relaxed"
                style={{
                  color: tier >= 3 ? 'var(--fi-text-primary)' : 'var(--fi-text-muted)',
                }}
              >
                {def.superTier3[team]}
              </p>
            </div>
          </div>
        )}

        {abilityKind === 'basic' && (
          <div className="space-y-2.5">
            <div className="min-w-0">
              <div className="text-[8px] font-semibold text-[var(--fi-text-muted)]">
                Basic Attack
              </div>
              <h3
                data-fit="inspector-ability-title"
                className="text-[12px] font-bold text-[var(--fi-text-primary)] mt-0.5 whitespace-nowrap min-w-0"
              >
                {def.basicAttackName[team]}
              </h3>
            </div>

            <div className="ability-inspector-subcard">
              <p className="text-[10px] leading-relaxed text-[var(--fi-text-primary)]">
                {def.basicAttackDescription[team]}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[9px]">
              <div className="ability-inspector-subcard flex items-center gap-1.5">
                <ApprovedTooltipStatIcon id="stat_attack" size={12} />
                <span className="tabular-nums text-[var(--fi-text-primary)]">
                  {liveUnit ? liveUnit.atk : stats.atk} ATK
                </span>
              </div>
              <div className="ability-inspector-subcard flex items-center gap-1.5">
                <ApprovedTooltipStatIcon id="stat_range" size={12} />
                <span className="tabular-nums text-[var(--fi-text-primary)]">
                  {liveUnit ? liveUnit.range : stats.range} Hex Range
                </span>
              </div>
              <div className="ability-inspector-subcard flex items-center gap-1.5">
                <ApprovedTooltipStatIcon id="stat_attack_speed" size={12} />
                <span className="tabular-nums text-[var(--fi-text-primary)]">
                  {liveUnit ? liveUnit.baseAtkSpeed : stats.atkSpeed}/s Rate
                </span>
              </div>
              <div className="ability-inspector-subcard flex items-center gap-1.5">
                <ApprovedTooltipStatIcon id="stat_crit" size={12} />
                <span className="tabular-nums text-[var(--fi-text-primary)]">
                  {Math.round((liveUnit ? liveUnit.critRate : stats.critRate) * 100)}% Crit
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Active Battle Status Effects (when inspecting a live unit) */}
        {liveStatus && liveStatus.activeTags.length > 0 && (
          <div
            className="pt-2 border-t flex flex-wrap gap-1.5"
            style={{
              borderColor:
                team === 'player' ? 'var(--fi-human-bronze)' : 'var(--fi-machine-teal)',
            }}
          >
            {liveStatus.activeTags.map((tag, i) => (
              <span
                key={i}
                className="ability-inspector-chip inline-flex items-center gap-1 px-1.5 py-0.5 text-[8px]"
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
                <ApprovedStatusIcon label={tag.label} size={11} />
                <span>{tag.label}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
