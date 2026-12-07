import React, { useEffect } from 'react';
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

export const AbilityInspector: React.FC<AbilityInspectorProps> = ({
  target,
  onSelectKind,
  onClose,
}) => {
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
      aria-label={`${unitName} ability inspector`}
      className="ability-inspector-dock pointer-events-auto"
    >
      {/* Inspector Header */}
      <div className="ability-inspector-head">
        <div className="flex items-center gap-2.5 min-w-0">
          <UnitPortrait
            classId={classId}
            team={team}
            tier={tier}
            variant="icon"
            size={30}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="text-[12px] font-bold truncate"
                style={{
                  color: team === 'player' ? 'var(--player-bright)' : 'var(--ai-bright)',
                }}
              >
                {unitName}
              </span>
              <span className="inline-flex items-center gap-1 text-[9px] font-bold text-[#F2C28D] shrink-0">
                <TierRankIcon faction={faction} tier={tier} size={12} />
                <span>{tierName}</span>
              </span>
            </div>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              {def.tags.map((tag, idx) => (
                <React.Fragment key={tag}>
                  {idx > 0 && <span className="text-[8px] text-[#6B628A]" aria-hidden="true">·</span>}
                  <span className="inline-flex items-center gap-1 text-[8px] text-[#C7B8DB]">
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
            aria-selected={abilityKind === tab.id}
            aria-pressed={abilityKind === tab.id}
            onClick={() => onSelectKind(tab.id)}
            className="mm-seg-btn px-2 py-1 text-[9px] text-center"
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
              <div>
                <div className="text-[8px] font-semibold text-[#6EE7B7]">Passive</div>
                <h3 className="text-[12px] font-bold text-[#FCE2BE] mt-0.5">
                  {def.passiveName[team]}
                </h3>
              </div>
              <span className="text-[9px] font-mono text-[#B9ADBF]">
                {tier >= 2 ? `${tier2Name}+ Active` : `${tierName} Base`}
              </span>
            </div>

            {liveStatus && (
              <div
                className="ability-inspector-subcard text-[9px] leading-relaxed"
                style={{
                  color: liveStatus.passiveActiveHighlight ? 'var(--status-ok)' : '#D7CEEA',
                }}
              >
                {liveStatus.passiveStatus}
              </div>
            )}

            {(classId !== 'archer' || tier === 1) && (
              <div className="ability-inspector-subcard">
                <div className="text-[8px] font-semibold text-[#A9D7E2] mb-1">
                  {TIER_BONUSES[1].label[team]} Effect
                </div>
                <p className="text-[10px] leading-relaxed text-[#E8E0D0]">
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
                style={{ color: tier >= 2 ? '#F2C28D' : '#94A3B8' }}
              >
                {tier >= 2 ? `${tier2Name} Upgrade Active` : `Unlocks at ${tier2Name} (+2 Valor)`}
              </div>
              <p
                className="text-[10px] leading-relaxed"
                style={{ color: tier >= 2 ? '#FCE2BE' : '#A6A0C2' }}
              >
                {def.passiveTier2[team]}
              </p>
            </div>
          </div>
        )}

        {abilityKind === 'super' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[8px] font-semibold text-[#F5C451]">Super</div>
                <h3 className="text-[12px] font-bold text-[#FCE2BE] mt-0.5 truncate">
                  {def.superName[team]}
                </h3>
              </div>
              <div className="inline-flex items-center gap-1 px-2 py-1 bg-[#120d1b] border border-[#3B3360] text-[10px] font-bold text-[#F3EADB] shrink-0">
                <ApprovedTooltipStatIcon id={resourceIconId} size={13} />
                <span className="tabular-nums">
                  {liveUnit ? `${liveUnit.energy}/${liveUnit.maxEnergy}` : def.energyCost}
                </span>
                <span className="text-[8px] font-normal text-[#B9ADBF]">{resourceName}</span>
              </div>
            </div>

            {liveStatus && (
              <div
                className="ability-inspector-subcard text-[9px] leading-relaxed"
                style={{ color: liveStatus.superReady ? 'var(--gold)' : '#D7CEEA' }}
              >
                {liveStatus.superStatus}
              </div>
            )}

            {(!['assassin', 'archer', 'mage'].includes(classId) || tier < 3) && (
              <div className="ability-inspector-subcard">
                <div className="text-[8px] font-semibold text-[#A9D7E2] mb-1">
                  {TIER_BONUSES[1].label[team]} Effect
                </div>
                <p className="text-[10px] leading-relaxed text-[#E8E0D0]">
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
                style={{ color: tier >= 3 ? '#F2C28D' : '#94A3B8' }}
              >
                {tier >= 3 ? `${tier3Name} Upgrade Active` : `Unlocks at ${tier3Name} (5 Valor total)`}
              </div>
              <p
                className="text-[10px] leading-relaxed"
                style={{ color: tier >= 3 ? '#FCE2BE' : '#A6A0C2' }}
              >
                {def.superTier3[team]}
              </p>
            </div>
          </div>
        )}

        {abilityKind === 'basic' && (
          <div className="space-y-2.5">
            <div>
              <div className="text-[8px] font-semibold text-[#C8D0E4]">Basic Attack</div>
              <h3 className="text-[12px] font-bold text-[#FCE2BE] mt-0.5">
                {def.basicAttackName[team]}
              </h3>
            </div>

            <div className="ability-inspector-subcard">
              <p className="text-[10px] leading-relaxed text-[#E8E0D0]">
                {def.basicAttackDescription[team]}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[9px]">
              <div className="ability-inspector-subcard flex items-center gap-1.5">
                <ApprovedTooltipStatIcon id="stat_attack" size={12} />
                <span className="tabular-nums text-[#F3EADB]">
                  {liveUnit ? liveUnit.atk : stats.atk} ATK
                </span>
              </div>
              <div className="ability-inspector-subcard flex items-center gap-1.5">
                <ApprovedTooltipStatIcon id="stat_range" size={12} />
                <span className="tabular-nums text-[#F3EADB]">
                  {liveUnit ? liveUnit.range : stats.range} Hex Range
                </span>
              </div>
              <div className="ability-inspector-subcard flex items-center gap-1.5">
                <ApprovedTooltipStatIcon id="stat_attack_speed" size={12} />
                <span className="tabular-nums text-[#F3EADB]">
                  {liveUnit ? liveUnit.baseAtkSpeed : stats.atkSpeed}/s Rate
                </span>
              </div>
              <div className="ability-inspector-subcard flex items-center gap-1.5">
                <ApprovedTooltipStatIcon id="stat_crit" size={12} />
                <span className="tabular-nums text-[#F3EADB]">
                  {Math.round((liveUnit ? liveUnit.critRate : stats.critRate) * 100)}% Crit
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Active Battle Status Effects (when inspecting a live unit) */}
        {liveStatus && liveStatus.activeTags.length > 0 && (
          <div className="pt-2 border-t border-[#3A2D4D] flex flex-wrap gap-1.5">
            {liveStatus.activeTags.map((tag, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#120d1b] border border-[#3B3360] text-[8px]"
                style={{
                  color:
                    tag.tone === 'cyan'
                      ? '#67E8F9'
                      : tag.tone === 'rose'
                        ? '#FDA4AF'
                        : tag.tone === 'violet'
                          ? '#D8B4FE'
                          : tag.tone === 'emerald'
                            ? '#6EE7B7'
                            : 'var(--ai-bright)',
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
