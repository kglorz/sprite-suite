import React, { useState } from 'react';
import type { CodexNavigationTarget } from '../../codex/codexData';
import type { Team, Tier, UnitClassId } from '../../engine/types';
import { AbilityDetails } from './AbilityDetails';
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

  const handleSelectTeam = (nextTeam: Team) => {
    onSelectTeam(nextTeam);
    setSelectSeq((s) => s + 1);
  };

  const handleSelectClass = (nextClass: UnitClassId) => {
    onSelectClass(nextClass);
    setSelectSeq((s) => s + 1);
  };

  return (
    <div className="codex-units-grid">
      <div className="codex-units-col is-left">
        <UnitRoster
          team={team}
          selectedClass={classId}
          onSelectTeam={handleSelectTeam}
          onSelectClass={handleSelectClass}
        />
      </div>

      <div className="codex-units-col is-center">
        <UnitShowcase
          team={team}
          classId={classId}
          active={active}
          selectionSeq={selectSeq}
          onNavigate={onNavigate}
        />
      </div>

      <div className="codex-units-col is-right">
        <UnitStatsPanel
          team={team}
          classId={classId}
          tier={tier}
          onSelectTier={onSelectTier}
        />
        <AbilityDetails team={team} classId={classId} tier={tier} />
      </div>
    </div>
  );
};
