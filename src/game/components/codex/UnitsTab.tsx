import React, { useEffect, useMemo, useState } from 'react';
import type { AbilityDemoId } from '../../codex/abilityDemoScenarios';
import {
  getUnitAbilitiesStructured,
  getUnitTierBreakdown,
  type CodexNavigationTarget,
} from '../../codex/codexData';
import { CLASS_DEFS } from '../../engine/classes';
import type { Team, Tier, UnitClassId } from '../../engine/types';
import { FactionEmblemIcon, TierRankIcon } from '../ApprovedAssetIcons';
import { PixelUiIcon } from '../PixelUiIcons';
import { AbilityDetails } from './AbilityDetails';
import { TrainingGroundsCanvas } from './TrainingGroundsCanvas';
import { UnitRoster } from './UnitRoster';
import { UnitShowcase } from './UnitShowcase';
import { UnitStatsPanel } from './UnitStatsPanel';

interface UnitsTabProps {
  active: boolean;
  team: Team;
  classId: UnitClassId;
  tier: Tier;
  onSelectTeam: (team: Team) => void;
  onSelectClass: (classId: UnitClassId) => void;
  onSelectTier: (tier: Tier) => void;
  onNavigate: (target: CodexNavigationTarget) => void;
}

export const UnitsTab: React.FC<UnitsTabProps> = ({
  active,
  team,
  classId,
  tier,
  onSelectTeam,
  onSelectClass,
  onSelectTier,
  onNavigate,
}) => {
  const [selectSeq, setSelectSeq] = useState(0);
  const [openDemoAbility, setOpenDemoAbility] = useState<AbilityDemoId | null>(null);

  const faction = team === 'player' ? 'humanity' : 'machines';
  const def = CLASS_DEFS[classId];
  const displayName = team === 'player' ? def.playerName : def.aiName;
  const tiers = useMemo(() => getUnitTierBreakdown(classId, team), [classId, team]);
  const abilities = useMemo(
    () => getUnitAbilitiesStructured(classId, team),
    [classId, team]
  );

  // Close ability demonstration pop-up on Escape or when leaving Units tab
  useEffect(() => {
    if (!active) {
      setOpenDemoAbility(null);
      return;
    }
    if (!openDemoAbility) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpenDemoAbility(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [active, openDemoAbility]);

  const handleSelectTeam = (nextTeam: Team) => {
    onSelectTeam(nextTeam);
    setSelectSeq((s) => s + 1);
  };

  const handleSelectClass = (nextClass: UnitClassId) => {
    onSelectClass(nextClass);
    setSelectSeq((s) => s + 1);
  };

  const isHuman = team === 'player';
  const titleAccent = isHuman ? 'var(--fi-human-gold-bright)' : 'var(--fi-machine-cyan)';

  return (
    <>
      <div className="codex-units-grid">
        <div className="codex-units-col is-left">
          <UnitRoster
            team={team}
            selectedClass={classId}
            onSelectTeam={handleSelectTeam}
            onSelectClass={handleSelectClass}
          />
        </div>

        {/* Center: Original Unit Showcase Panel */}
        <div className="codex-units-col is-center">
          <UnitShowcase
            team={team}
            classId={classId}
            active={active}
            selectionSeq={selectSeq}
            onNavigate={onNavigate}
          />
        </div>

        {/* Right: Stats + Compact Non-Scrolling Vital Abilities (each with magnifying demo button) */}
        <div className="codex-units-col is-right">
          <UnitStatsPanel
            team={team}
            classId={classId}
            tier={tier}
            onSelectTier={onSelectTier}
          />
          <AbilityDetails
            team={team}
            classId={classId}
            tier={tier}
            openDemoAbility={openDemoAbility}
            onOpenAbilityDemo={(abilityId) => setOpenDemoAbility(abilityId)}
          />
        </div>
      </div>

      {/* Ability Animation Display Pop-up (Training Grounds Demo) */}
      {openDemoAbility && (
        <div
          data-codex-submodal="true"
          className="fixed inset-0 bg-black/80 flex items-center justify-center p-3 sm:p-5"
          style={{ zIndex: 'calc(var(--z-modal) + 25)' }}
          role="dialog"
          aria-modal="true"
          aria-label={`${displayName} Ability Demonstration`}
          onClick={() => setOpenDemoAbility(null)}
        >
          <div
            className={`war-panel p-3.5 w-full max-w-[780px] max-h-[92vh] flex flex-col gap-2.5 shadow-2xl overflow-hidden is-${faction}`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--fi-border-standard)] pb-2">
              <div className="flex items-center gap-2 min-w-0">
                <FactionEmblemIcon faction={faction} variant="badge_16" size={16} />
                <span className="font-display text-base font-bold text-[var(--fi-text-primary)] truncate">
                  {displayName}
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  · Ability Demonstration
                </span>
              </div>

              <div className="flex items-center gap-2">
                {/* Tier Switcher inside pop-up */}
                <div className="flex items-center gap-1" role="group" aria-label="Demonstration tier">
                  {tiers.map((entry) => {
                    const isTierActive = entry.tier === tier;
                    return (
                      <button
                        key={entry.tier}
                        type="button"
                        aria-pressed={isTierActive}
                        onClick={() => onSelectTier(entry.tier)}
                        className={`codex-tier-btn ${isTierActive ? 'is-active' : ''} is-${faction}`}
                      >
                        <TierRankIcon faction={faction} tier={entry.tier} size={14} />
                        <span>T{entry.tier}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setOpenDemoAbility(null)}
                  className="btn-secondary is-sm px-2.5 py-1 text-[10px]"
                  aria-label="Close ability demonstration"
                >
                  <PixelUiIcon name="x" size={10} />
                  <span>Close</span>
                </button>
              </div>
            </div>

            {/* Ability Switcher Tabs inside pop-up */}
            <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Select ability to demonstrate">
              {(
                [
                  { id: 'basic' as const, kind: 'Basic Attack', name: abilities.basic.name },
                  { id: 'passive' as const, kind: 'Passive', name: abilities.passive.name },
                  { id: 'super' as const, kind: 'Super', name: abilities.super.name },
                ] as const
              ).map((tab) => {
                const isTabActive = openDemoAbility === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isTabActive}
                    onClick={() => setOpenDemoAbility(tab.id)}
                    className={`codex-ability-tab ${isTabActive ? 'is-active' : ''} is-${faction}`}
                  >
                    <span className="codex-ability-tab-kicker">{tab.kind}</span>
                    <span className="codex-ability-tab-name truncate">{tab.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Primary Visual Focus: Training Grounds Live Demo */}
            <TrainingGroundsCanvas
              active={active && openDemoAbility !== null}
              team={team}
              classId={classId}
              tier={tier}
              abilityId={openDemoAbility}
            />

            {/* Synced Corresponding Ability Description */}
            <div className="war-subpanel p-2.5 space-y-1 text-[11px] leading-snug">
              {openDemoAbility === 'basic' && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-display text-xs" style={{ color: titleAccent }}>
                      {abilities.basic.name}
                    </strong>
                    <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                      Range {abilities.basic.range} · {abilities.basic.atkSpeed}/s · {abilities.basic.critPct}% Crit
                    </span>
                  </div>
                  <p className="text-[var(--text-primary)]">
                    {abilities.basic.description} Grants +1 {isHuman ? 'Mana' : 'Energy'} per hit (+1 on kill). Targeting: {abilities.basic.targetingRule}
                  </p>
                </>
              )}

              {openDemoAbility === 'passive' && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-display text-xs text-[var(--fi-success)]">
                      {abilities.passive.name}
                    </strong>
                    <span className="text-[10px] font-mono text-[var(--text-muted)]">
                      Trigger: {abilities.passive.triggerCondition}
                    </span>
                  </div>
                  <p className="text-[var(--text-primary)]">{abilities.passive.tier1Desc}</p>
                  <p className={tier >= 2 ? 'text-[var(--fi-success)]' : 'text-[var(--text-muted)]'}>
                    <strong>{isHuman ? 'Veteran (T2+)' : 'Gen 2+ (T2+)'}:</strong>{' '}
                    {abilities.passive.tier2PlusDesc}
                  </p>
                </>
              )}

              {openDemoAbility === 'super' && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-display text-xs" style={{ color: titleAccent }}>
                      {abilities.super.name}
                    </strong>
                    <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                      Cost: {abilities.super.manaCost} {isHuman ? 'Mana' : 'Energy'} ·{' '}
                      {abilities.super.locksMovement ? `${abilities.super.castLockMs}ms cast lock` : 'Mobile cast'}
                    </span>
                  </div>
                  <p className="text-[var(--text-primary)]">{abilities.super.tier1Desc}</p>
                  <p
                    className={
                      tier === 3
                        ? isHuman
                          ? 'text-[var(--fi-human-gold-bright)]'
                          : 'text-[var(--fi-machine-cyan)]'
                        : 'text-[var(--text-muted)]'
                    }
                  >
                    <strong>{isHuman ? 'Master (T3)' : 'Gen 3 (T3)'}:</strong>{' '}
                    {abilities.super.tier3Desc}
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
