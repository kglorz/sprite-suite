import React, { useEffect, useMemo, useState } from 'react';
import type { BannerId } from '../../engine/gameUiBanners';
import { CLASS_DEFS } from '../engine/classes';
import { computeBattleMvp } from '../engine/mvp';
import {
  formatSec,
  formatWholeNumber,
  getBattleTelemetry,
  getStableUnitLabels,
} from '../engine/telemetry';
import {
  BattleExplanation,
  BattleResult,
  BattleUnitTelemetry,
  GAResultPayload,
  PlacedUnit,
  PSOResultPayload,
  Team,
} from '../engine/types';
import {
  ApprovedBanner,
  FactionEmblemIcon,
  HimCrestIcon,
  TierRankIcon,
  ValorIcon,
} from './ApprovedAssetIcons';
import { canReplayBattle } from './battlePlayback';
import { MvpShowcase } from './MvpShowcase';
import { PixelUiIcon } from './PixelUiIcons';
import { UnitPortrait } from './UnitPortrait';

interface ResultPanelProps {
  epoch: number;
  year: number;
  playerWins: number;
  aiWins: number;
  valorGainedThisYear: number;
  result: BattleResult;
  explanation: BattleExplanation | null;
  gaStats: GAResultPayload | null;
  psoStats: PSOResultPayload | null;
  aiFormation?: PlacedUnit[];
  isEpochFinished: boolean;
  onWatchAgain: () => void;
  onNextStep: () => void;
  onRetryYear: () => void;
}

type StatsViewMode = 'team' | 'units';
type UnitStatGroup = 'core' | 'tempo';
type MobileSectionTab = 'mvp' | 'stats' | 'intel';
type SortKey =
  | 'damage'
  | 'taken'
  | 'heal'
  | 'shield'
  | 'kills'
  | 'supers'
  | 'attacks'
  | 'cc'
  | 'guard'
  | 'passives'
  | 'survivedMs'
  | 'finalHp';

const ROWS_PER_PAGE = 5;

function getSortValue(u: BattleUnitTelemetry, key: SortKey): number {
  switch (key) {
    case 'damage':
      return u.actualDamageDealt;
    case 'taken':
      return u.actualDamageTaken;
    case 'heal':
      return u.healingDone;
    case 'shield':
      return u.shieldAbsorbed;
    case 'kills':
      return u.kills;
    case 'supers':
      return u.supersCast;
    case 'attacks':
      return u.basicAttacks;
    case 'cc':
      return u.ccInflictedMs;
    case 'guard':
      return u.allyProtectionValue;
    case 'passives':
      return u.passiveActivations;
    case 'survivedMs':
      return u.survivedMs;
    case 'finalHp':
      return u.survived ? (u.maxHp > 0 ? u.finalHp / u.maxHp : 0) : -1;
  }
}

interface ComparisonMetricRow {
  label: string;
  playerVal: number;
  aiVal: number;
  playerText: string;
  aiText: string;
}

export const ResultPanel: React.FC<ResultPanelProps> = ({
  epoch,
  year,
  playerWins,
  aiWins,
  valorGainedThisYear,
  result,
  explanation,
  gaStats,
  psoStats,
  isEpochFinished,
  onWatchAgain,
  onNextStep,
  onRetryYear,
}) => {
  const [statsView, setStatsView] = useState<StatsViewMode>('team');
  const [unitFaction, setUnitFaction] = useState<Team>(result.winner);
  const [unitStatGroup, setUnitStatGroup] = useState<UnitStatGroup>('core');
  const [sortKey, setSortKey] = useState<SortKey>('damage');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [unitPage, setUnitPage] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileSectionTab>('mvp');
  const [compactViewport, setCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 900 || window.innerHeight < 650 : false
  );

  useEffect(() => {
    setUnitFaction(result.winner);
    setUnitPage(0);
    setDetailsOpen(false);
  }, [result]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const update = () => {
      setCompactViewport(window.innerWidth < 900 || window.innerHeight < 650);
    };
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const telemetry = useMemo(() => getBattleTelemetry(result), [result]);
  const mvp = useMemo(() => computeBattleMvp(result, telemetry), [result, telemetry]);
  const unitLabels = useMemo(() => getStableUnitLabels(telemetry.units), [telemetry.units]);

  const playerWonMatch = result.winner === 'player';
  const isDrawMatch =
    result.playerSurvivors === result.aiSurvivors &&
    Math.abs(result.playerRemainingHpPct - result.aiRemainingHpPct) <= 1e-6;

  const epochPlayerWon = playerWins !== aiWins ? playerWins > aiWins : playerWonMatch;
  const bannerId: BannerId = isEpochFinished
    ? epochPlayerWon
      ? 'victory'
      : 'defeat'
    : isDrawMatch
      ? 'draw'
      : playerWonMatch
        ? 'victory'
        : 'defeat';

  const bannerLabel = isEpochFinished
    ? epochPlayerWon
      ? 'EPOCH VICTORY'
      : 'EPOCH DEFEAT'
    : isDrawMatch
      ? `YEAR ${year} DRAW`
      : playerWonMatch
        ? `YEAR ${year} VICTORY`
        : `YEAR ${year} DEFEAT`;

  const playerTeam = telemetry.teams.player;
  const aiTeam = telemetry.teams.ai;

  const comparisonRows = useMemo<ComparisonMetricRow[]>(
    () => [
      {
        label: 'Damage Dealt',
        playerVal: playerTeam.actualDamageDealt,
        aiVal: aiTeam.actualDamageDealt,
        playerText: formatWholeNumber(playerTeam.actualDamageDealt),
        aiText: formatWholeNumber(aiTeam.actualDamageDealt),
      },
      {
        label: 'Damage Taken',
        playerVal: playerTeam.actualDamageTaken,
        aiVal: aiTeam.actualDamageTaken,
        playerText: formatWholeNumber(playerTeam.actualDamageTaken),
        aiText: formatWholeNumber(aiTeam.actualDamageTaken),
      },
      {
        label: 'Healing Done',
        playerVal: playerTeam.healingDone,
        aiVal: aiTeam.healingDone,
        playerText: formatWholeNumber(playerTeam.healingDone),
        aiText: formatWholeNumber(aiTeam.healingDone),
      },
      {
        label: 'Shield Absorbed',
        playerVal: playerTeam.shieldAbsorbed,
        aiVal: aiTeam.shieldAbsorbed,
        playerText: formatWholeNumber(playerTeam.shieldAbsorbed),
        aiText: formatWholeNumber(aiTeam.shieldAbsorbed),
      },
      {
        label: 'Eliminations',
        playerVal: playerTeam.kills,
        aiVal: aiTeam.kills,
        playerText: `${playerTeam.kills}`,
        aiText: `${aiTeam.kills}`,
      },
      {
        label: 'Supers Cast',
        playerVal: playerTeam.supersCast,
        aiVal: aiTeam.supersCast,
        playerText: `${playerTeam.supersCast}`,
        aiText: `${aiTeam.supersCast}`,
      },
      {
        label: 'Surviving Units',
        playerVal: playerTeam.survivingUnits,
        aiVal: aiTeam.survivingUnits,
        playerText: `${playerTeam.survivingUnits}/${playerTeam.unitCount}`,
        aiText: `${aiTeam.survivingUnits}/${aiTeam.unitCount}`,
      },
      {
        label: 'Remaining HP',
        playerVal: Math.round(playerTeam.remainingHpPct * 100),
        aiVal: Math.round(aiTeam.remainingHpPct * 100),
        playerText: `${Math.round(playerTeam.remainingHpPct * 100)}%`,
        aiText: `${Math.round(aiTeam.remainingHpPct * 100)}%`,
      },
    ],
    [playerTeam, aiTeam]
  );

  const playerUnits = useMemo(
    () => telemetry.units.filter((u) => u.team === 'player'),
    [telemetry.units]
  );
  const aiUnits = useMemo(
    () => telemetry.units.filter((u) => u.team === 'ai'),
    [telemetry.units]
  );

  const sortedFactionUnits = useMemo(() => {
    const source = unitFaction === 'player' ? playerUnits : aiUnits;
    return [...source].sort((a, b) => {
      const av = getSortValue(a, sortKey);
      const bv = getSortValue(b, sortKey);
      if (av !== bv) return sortDir === 'desc' ? bv - av : av - bv;
      return b.actualDamageDealt - a.actualDamageDealt || a.id.localeCompare(b.id);
    });
  }, [unitFaction, playerUnits, aiUnits, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedFactionUnits.length / ROWS_PER_PAGE));
  const safePage = Math.min(unitPage, totalPages - 1);
  const pagedUnits = sortedFactionUnits.slice(
    safePage * ROWS_PER_PAGE,
    safePage * ROWS_PER_PAGE + ROWS_PER_PAGE
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
    setUnitPage(0);
  };

  const handleStatGroupChange = (group: UnitStatGroup) => {
    setUnitStatGroup(group);
    setUnitPage(0);
    if (group === 'core' && ['attacks', 'cc', 'guard', 'passives', 'survivedMs', 'finalHp'].includes(sortKey)) {
      setSortKey('damage');
      setSortDir('desc');
    } else if (group === 'tempo' && ['damage', 'taken', 'heal', 'shield', 'kills', 'supers'].includes(sortKey)) {
      setSortKey('cc');
      setSortDir('desc');
    }
  };

  const renderSortHead = (label: string, key: SortKey, title: string) => {
    const active = sortKey === key;
    return (
      <th key={key} className="text-right font-normal">
        <button
          type="button"
          onClick={() => handleSort(key)}
          title={title}
          className={`debrief-sort-btn ${active ? 'is-active' : ''}`}
        >
          <span>{label}</span>
          {active && <span className="ml-0.5 text-[9px]">{sortDir === 'desc' ? '▼' : '▲'}</span>}
        </button>
      </th>
    );
  };

  const psoChanges = explanation?.psoInsights?.weightChanges ?? [];
  const gaSummary =
    explanation?.gaInsights?.summary ??
    explanation?.headline ??
    'H.I.M. compiled a legal formation for this engagement.';
  const gaFinding = explanation?.gaInsights?.findings?.[0] ?? explanation?.compositionReasons?.[0];
  const gaAblation = explanation?.gaInsights?.findings?.[1] ?? explanation?.compositionReasons?.[1];

  const psoSummary =
    explanation?.psoInsights?.summary ??
    explanation?.tacticalReasons?.[0] ??
    'Tactical weight telemetry recorded.';

  const renderStatsColumn = () => (
    <section
      aria-label="Battle Statistics"
      className="debrief-stats-card war-subpanel p-3 flex flex-col min-w-0"
    >
      {/* Top Switcher Bar */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--fi-border-standard)] shrink-0">
        <div role="tablist" aria-label="Battle statistics views" className="inline-flex gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={statsView === 'team'}
            onClick={() => setStatsView('team')}
            className={`debrief-tab-btn ${statsView === 'team' ? 'is-active' : ''}`}
          >
            Team Comparison
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={statsView === 'units'}
            onClick={() => setStatsView('units')}
            className={`debrief-tab-btn ${statsView === 'units' ? 'is-active' : ''}`}
          >
            Unit Performance
          </button>
        </div>

        {statsView === 'units' && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="inline-flex border border-[var(--fi-border-standard)] bg-[#101216]">
              <button
                type="button"
                onClick={() => {
                  setUnitFaction('player');
                  setUnitPage(0);
                }}
                className={`debrief-mini-toggle ${unitFaction === 'player' ? 'is-humanity' : ''}`}
              >
                Humanity ({playerUnits.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setUnitFaction('ai');
                  setUnitPage(0);
                }}
                className={`debrief-mini-toggle ${unitFaction === 'ai' ? 'is-machines' : ''}`}
              >
                Machines ({aiUnits.length})
              </button>
            </div>
            <div className="inline-flex border border-[var(--fi-border-standard)] bg-[#101216]">
              <button
                type="button"
                onClick={() => handleStatGroupChange('core')}
                className={`debrief-mini-toggle ${unitStatGroup === 'core' ? 'is-active' : ''}`}
              >
                Core
              </button>
              <button
                type="button"
                onClick={() => handleStatGroupChange('tempo')}
                className={`debrief-mini-toggle ${unitStatGroup === 'tempo' ? 'is-active' : ''}`}
              >
                Control
              </button>
            </div>
          </div>
        )}
      </div>

      {/* View Body */}
      {statsView === 'team' ? (
        <div className="flex-1 flex flex-col justify-between pt-2 min-h-0">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 pb-1 text-[10px] font-mono uppercase tracking-wider">
            <div className="flex items-center gap-1.5 text-[var(--fi-human-gold-bright)] font-bold">
              <FactionEmblemIcon faction="humanity" variant="badge_32" size={16} />
              <span>Humanity</span>
            </div>
            <span className="text-[var(--fi-text-muted)]">Metric</span>
            <div className="flex items-center justify-end gap-1.5 text-[var(--fi-machine-cyan)] font-bold">
              <span>Machines</span>
              <FactionEmblemIcon faction="machines" variant="badge_32" size={16} />
            </div>
          </div>

          <div className="space-y-1.5 my-auto">
            {comparisonRows.map((row) => {
              const total = row.playerVal + row.aiVal;
              const pPct = total > 0 ? Math.max(4, Math.round((row.playerVal / total) * 100)) : 50;
              const aPct = total > 0 ? Math.max(4, 100 - pPct) : 50;
              const pLeads = row.playerVal > row.aiVal;
              const aLeads = row.aiVal > row.playerVal;
              return (
                <div key={row.label} className="debrief-compare-row">
                  <div className="grid grid-cols-[72px_1fr_72px] items-center gap-2 text-xs font-mono tabular-nums">
                    <span
                      className={`text-left font-semibold ${
                        pLeads ? 'text-[var(--fi-human-gold-bright)]' : 'text-[var(--fi-text-primary)]'
                      }`}
                    >
                      {row.playerText}
                    </span>
                    <span className="text-center text-[10px] uppercase tracking-wider text-[var(--fi-text-secondary)] truncate">
                      {row.label}
                    </span>
                    <span
                      className={`text-right font-semibold ${
                        aLeads ? 'text-[var(--fi-machine-cyan)]' : 'text-[var(--fi-text-primary)]'
                      }`}
                    >
                      {row.aiText}
                    </span>
                  </div>
                  <div className="debrief-compare-track mt-0.5">
                    <div
                      className="debrief-compare-fill is-humanity"
                      style={{ width: total > 0 ? `${pPct}%` : '0%' }}
                    />
                    <div
                      className="debrief-compare-fill is-machines"
                      style={{ width: total > 0 ? `${aPct}%` : '0%' }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {telemetry.enteredSuddenDeath && (
            <div className="mt-1.5 pt-1 border-t border-[var(--fi-border-standard)] flex items-center justify-between text-[10px] font-mono text-[var(--fi-text-secondary)] tabular-nums">
              <span>Overclock Drain (excl. from unit DMG):</span>
              <span>
                Humanity -{formatWholeNumber(playerTeam.suddenDeathDamageTaken)} · Machines -
                {formatWholeNumber(aiTeam.suddenDeathDamageTaken)}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between pt-2 min-h-0">
          <div className="overflow-x-auto">
            <table className="debrief-unit-table w-full border-collapse text-xs tabular-nums">
              <thead>
                <tr className="text-[10px] font-mono uppercase tracking-wider text-[var(--fi-text-muted)] border-b border-[var(--fi-border-standard)]">
                  <th className="text-left font-normal py-1 pr-2">Unit</th>
                  {unitStatGroup === 'core' ? (
                    <>
                      {renderSortHead('DMG', 'damage', 'Actual HP damage dealt')}
                      {renderSortHead('TAKEN', 'taken', 'Actual HP damage received')}
                      {renderSortHead('HEAL', 'heal', 'Effective healing done')}
                      {renderSortHead('SHLD', 'shield', 'Shield damage absorbed')}
                      {renderSortHead('ELIM', 'kills', 'Normal-combat eliminations')}
                      {renderSortHead('SUP', 'supers', 'Supers cast')}
                    </>
                  ) : (
                    <>
                      {renderSortHead('ATK', 'attacks', 'Basic attacks performed')}
                      {renderSortHead('CC', 'cc', 'Effective crowd control duration')}
                      {renderSortHead('GUARD', 'guard', 'Ally protection contribution')}
                      {renderSortHead('PASS', 'passives', 'Passive activations')}
                      {renderSortHead('TIME', 'survivedMs', 'Survival duration')}
                      {renderSortHead('HP', 'finalHp', 'Final HP state')}
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {pagedUnits.map((u) => {
                  const label = unitLabels.get(u.id) ?? u.classId;
                  const isMvp = mvp?.unitId === u.id;
                  const hpPct = u.maxHp > 0 ? Math.round((u.finalHp / u.maxHp) * 100) : 0;
                  return (
                    <tr key={u.id} className={isMvp ? 'is-mvp-row' : ''}>
                      <td className="py-1 pr-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <UnitPortrait
                            classId={u.classId}
                            team={u.team}
                            tier={u.tier}
                            variant="icon"
                            size={20}
                          />
                          <span className="font-medium text-[var(--fi-text-primary)] truncate">
                            {label}
                          </span>
                          <TierRankIcon
                            faction={u.team === 'player' ? 'humanity' : 'machines'}
                            tier={u.tier}
                            size={11}
                          />
                          {isMvp && (
                            <span className="text-[9px] font-mono uppercase px-1 bg-[#B18A50]/25 border border-[#E4BC78]/60 text-[var(--fi-human-gold-bright)]">
                              MVP
                            </span>
                          )}
                        </div>
                      </td>
                      {unitStatGroup === 'core' ? (
                        <>
                          <td className="text-right font-mono font-semibold text-[var(--fi-text-primary)]">
                            {formatWholeNumber(u.actualDamageDealt)}
                          </td>
                          <td className="text-right font-mono text-[var(--fi-text-secondary)]">
                            {formatWholeNumber(u.actualDamageTaken)}
                          </td>
                          <td className="text-right font-mono text-[var(--fi-text-secondary)]">
                            {formatWholeNumber(u.healingDone)}
                          </td>
                          <td className="text-right font-mono text-[var(--fi-text-secondary)]">
                            {formatWholeNumber(u.shieldAbsorbed)}
                          </td>
                          <td className="text-right font-mono text-[var(--fi-text-primary)]">
                            {u.kills}
                          </td>
                          <td className="text-right font-mono text-[var(--fi-text-secondary)]">
                            {u.supersCast}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="text-right font-mono text-[var(--fi-text-primary)]">
                            {u.basicAttacks}
                          </td>
                          <td className="text-right font-mono text-[var(--fi-text-secondary)]">
                            {u.ccInflictedMs > 0 ? `${(u.ccInflictedMs / 1000).toFixed(1)}s` : '0s'}
                          </td>
                          <td className="text-right font-mono text-[var(--fi-text-secondary)]">
                            {formatWholeNumber(u.allyProtectionValue)}
                          </td>
                          <td className="text-right font-mono text-[var(--fi-text-secondary)]">
                            {u.passiveActivations}
                          </td>
                          <td className="text-right font-mono text-[var(--fi-text-secondary)]">
                            {formatSec(u.survivedMs)}
                          </td>
                          <td
                            className="text-right font-mono font-semibold"
                            style={{
                              color: u.survived
                                ? 'var(--fi-success)'
                                : u.killedBySuddenDeath
                                  ? 'var(--fi-him-red)'
                                  : 'var(--fi-text-muted)',
                            }}
                          >
                            {u.survived ? `${hpPct}%` : u.killedBySuddenDeath ? 'SD' : 'KO'}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pt-1.5 border-t border-[var(--fi-border-standard)] flex items-center justify-between text-[10px] font-mono text-[var(--fi-text-secondary)]">
            <span>
              Showing {pagedUnits.length ? safePage * ROWS_PER_PAGE + 1 : 0}–
              {safePage * ROWS_PER_PAGE + pagedUnits.length} of {sortedFactionUnits.length}
            </span>
            {totalPages > 1 && (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setUnitPage((p) => Math.max(0, p - 1))}
                  className="debrief-page-btn"
                >
                  Prev
                </button>
                <span>
                  {safePage + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setUnitPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="debrief-page-btn"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );

  const renderIntelligenceSection = () => (
    <section aria-label="H.I.M. Intelligence Debrief" className="him-panel px-3 py-2 shrink-0">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--fi-machine-teal)]/50">
        <div className="flex items-center gap-2 min-w-0">
          <span className="him-eye-badge shrink-0">
            <HimCrestIcon variant="mini_16" size={16} decorative />
          </span>
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--fi-him-red)] font-bold shrink-0">
            H.I.M. Intel
          </span>
          {explanation?.himQuote && (
            <p className="text-[11px] italic text-[var(--fi-text-primary)] truncate">
              “{explanation.himQuote}”
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setDetailsOpen(true)}
          className="debrief-details-btn shrink-0"
        >
          Details
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1.5 text-[11px]">
        <div className="him-subcard px-2.5 py-1.5 min-w-0">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--fi-machine-cyan)] font-bold">
            Strategic Adaptation · GA
          </div>
          <p className="text-[var(--fi-text-primary)] leading-snug mt-0.5 line-clamp-2">
            {gaSummary}
          </p>
          {(gaAblation || gaFinding) && (
            <p className="text-[10px] text-[var(--fi-text-secondary)] leading-snug mt-0.5 line-clamp-2">
              {gaAblation ?? gaFinding}
            </p>
          )}
        </div>

        <div className="him-subcard px-2.5 py-1.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--fi-machine-cyan)] font-bold">
              Tactical Recalibration · PSO
            </span>
            {explanation?.psoInsights && (
              <span
                className="text-[9px] font-mono uppercase px-1 border"
                style={{
                  color: explanation.psoInsights.validated
                    ? 'var(--fi-machine-cyan)'
                    : 'var(--fi-text-muted)',
                  borderColor: explanation.psoInsights.validated
                    ? 'var(--fi-machine-teal)'
                    : 'var(--fi-border-standard)',
                }}
              >
                {!explanation.psoInsights.ran
                  ? 'Skipped'
                  : explanation.psoInsights.validated
                    ? 'Validated'
                    : 'Retained'}
              </span>
            )}
          </div>
          <p className="text-[var(--fi-text-primary)] leading-snug mt-0.5 line-clamp-2">
            {psoSummary}
          </p>
          {psoChanges.length > 0 ? (
            <div className="flex flex-wrap gap-1 mt-1">
              {psoChanges.slice(0, 2).map((chg) => (
                <span
                  key={`${chg.classId}-${chg.paramKey}`}
                  className="him-chip px-1.5 py-0.5 text-[9px] font-mono text-[var(--fi-machine-cyan)] tabular-nums"
                >
                  {chg.unitName} {chg.label} {chg.previous.toFixed(2)}→{chg.current.toFixed(2)}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[10px] text-[var(--fi-text-secondary)] leading-snug mt-0.5 line-clamp-1">
              {explanation?.psoInsights?.postBattleObservations?.[0] ??
                explanation?.psoInsights?.pendingNote ??
                'Saved campaign incumbent remains intact.'}
            </p>
          )}
        </div>
      </div>
    </section>
  );

  return (
    <aside
      aria-label="Battle Debrief"
      className="result-panel war-panel p-3 flex flex-col gap-2.5 overflow-hidden relative"
    >
      {/* HEADER */}
      <header className="debrief-header flex flex-col md:flex-row md:items-center justify-between gap-2 pb-2 border-b border-[var(--fi-border-standard)] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <ApprovedBanner id={bannerId} label={bannerLabel} width={356} />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
          <div className="debrief-meta-pill">
            <span className="text-[var(--fi-text-muted)]">EPOCH</span>
            <strong className="text-[var(--fi-text-primary)]">
              {epoch} · Y{year}/5
            </strong>
          </div>

          <div className="debrief-meta-pill">
            <FactionEmblemIcon
              faction={epochPlayerWon ? 'humanity' : 'machines'}
              variant="badge_32"
              size={15}
            />
            <span className="text-[var(--fi-text-muted)]">SCORE</span>
            <strong className="text-[var(--fi-human-gold-bright)]">{playerWins}</strong>
            <span className="text-[var(--fi-text-muted)]">-</span>
            <strong className="text-[var(--fi-machine-cyan)]">{aiWins}</strong>
          </div>

          <div
            className="debrief-meta-pill"
            title="Mechanical combat duration (excludes hitstop and victory animation)"
          >
            <span className="text-[var(--fi-text-muted)]">TIME</span>
            {telemetry.enteredSuddenDeath ? (
              <strong className="text-[var(--fi-text-primary)]">
                {formatSec(telemetry.normalDurationMs)}{' '}
                <span className="text-[var(--fi-him-red)]">
                  + SD {formatSec(telemetry.suddenDeathDurationMs)}
                </span>
              </strong>
            ) : (
              <strong className="text-[var(--fi-text-primary)]">{formatSec(result.durationMs)}</strong>
            )}
          </div>

          {year < 5 && !isEpochFinished ? (
            <div className="debrief-meta-pill is-valor">
              <ValorIcon size={13} />
              <strong className="text-[var(--fi-human-gold-bright)]">+{valorGainedThisYear} Valor</strong>
            </div>
          ) : (
            <div className="debrief-meta-pill">
              <span className="text-[var(--fi-text-muted)]">Y5</span>
              <strong
                style={{
                  color: playerWonMatch ? 'var(--fi-human-gold-bright)' : 'var(--fi-machine-cyan)',
                }}
              >
                {playerWonMatch ? 'Humanity' : 'Machines'}
              </strong>
            </div>
          )}
        </div>
      </header>

      {/* SMALL VIEWPORT TOP-LEVEL TABS */}
      {compactViewport && (
        <div role="tablist" aria-label="Debrief Sections" className="grid grid-cols-3 gap-1.5 shrink-0">
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'mvp'}
            onClick={() => setMobileTab('mvp')}
            className={`debrief-tab-btn py-1.5 ${mobileTab === 'mvp' ? 'is-active' : ''}`}
          >
            MVP
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'stats'}
            onClick={() => setMobileTab('stats')}
            className={`debrief-tab-btn py-1.5 ${mobileTab === 'stats' ? 'is-active' : ''}`}
          >
            Battle Stats
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'intel'}
            onClick={() => setMobileTab('intel')}
            className={`debrief-tab-btn py-1.5 ${mobileTab === 'intel' ? 'is-active' : ''}`}
          >
            H.I.M. Intel
          </button>
        </div>
      )}

      {/* MAIN CONTENT */}
      {compactViewport ? (
        <div className="flex-1 min-h-0 flex flex-col justify-center overflow-hidden">
          {mobileTab === 'mvp' &&
            (mvp ? (
              <MvpShowcase mvp={mvp} compact />
            ) : (
              <div className="war-subpanel p-4 text-center text-xs text-[var(--fi-text-muted)]">
                No MVP recorded for this engagement.
              </div>
            ))}
          {mobileTab === 'stats' && renderStatsColumn()}
          {mobileTab === 'intel' && renderIntelligenceSection()}
        </div>
      ) : (
        <>
          <div className="debrief-main-grid grid grid-cols-[292px_minmax(0,1fr)] gap-2.5 min-h-0 flex-1">
            {mvp ? (
              <MvpShowcase mvp={mvp} />
            ) : (
              <div className="war-subpanel p-4 flex items-center justify-center text-xs text-[var(--fi-text-muted)]">
                No MVP recorded.
              </div>
            )}
            {renderStatsColumn()}
          </div>

          {renderIntelligenceSection()}
        </>
      )}

      {/* FIXED FOOTER */}
      <footer className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--fi-border-standard)] shrink-0">
        <div className="flex items-center gap-2">
          {canReplayBattle(result) ? (
            <button type="button" onClick={onWatchAgain} className="btn-secondary px-3 py-1.5 text-xs">
              <PixelUiIcon name="eye" size={12} />
              Watch Again
            </button>
          ) : (
            <span className="text-xs font-mono text-[var(--fi-text-muted)]">Archived result</span>
          )}
          <button
            type="button"
            onClick={onRetryYear}
            className="btn-secondary px-3 py-1.5 text-xs"
            title="Discard this Year's result, reset earned Valor, and plan again (R)"
          >
            <PixelUiIcon name="restart" size={12} />
            Retry Year
          </button>
        </div>

        <button
          type="button"
          onClick={onNextStep}
          className="btn-primary px-4 py-1.5 text-xs md:text-sm font-display tracking-wide uppercase"
        >
          {isEpochFinished ? 'View Epoch Summary' : `Proceed to Year ${year + 1}`}
          <PixelUiIcon name="arrowRight" size={13} />
        </button>
      </footer>

      {/* TECHNICAL DETAILS OVERLAY */}
      {detailsOpen && (
        <div
          role="dialog"
          aria-label="Technical AI Telemetry Details"
          className="debrief-details-modal p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--fi-border-standard)]">
            <div className="flex items-center gap-2">
              <HimCrestIcon variant="mini_16" size={16} decorative />
              <h3 className="font-display font-bold text-sm uppercase tracking-wider text-[var(--fi-text-primary)]">
                H.I.M. Technical Telemetry & Counterfactuals
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setDetailsOpen(false)}
              className="btn-secondary px-2.5 py-1 text-xs"
            >
              Back to Debrief
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono tabular-nums overflow-y-auto pr-1">
            <div className="war-subpanel p-3 space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-[var(--fi-machine-cyan)] font-bold">
                Genetic Algorithm (GA)
              </div>
              {gaStats ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-[var(--fi-text-secondary)]">Generations Run</span>
                    <span>{gaStats.generationsRun}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--fi-text-secondary)]">Trial Battles</span>
                    <span>
                      {gaStats.battlesSimulated} ({gaStats.elapsedMs}ms)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--fi-text-secondary)]">Unique Formations</span>
                    <span>{gaStats.uniqueFormationsEvaluated}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--fi-text-secondary)]">Cache Hits / Misses</span>
                    <span>
                      {gaStats.cacheHits} / {gaStats.cacheMisses}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--fi-text-secondary)]">Best GA Fitness</span>
                    <span>{gaStats.fitness.toFixed(3)}</span>
                  </div>
                </>
              ) : (
                <div className="text-[var(--fi-text-muted)]">No GA run telemetry captured.</div>
              )}

              {explanation && explanation.ablations.length > 0 && (
                <div className="pt-2 border-t border-[var(--fi-border-standard)] space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--fi-text-muted)]">
                    Counterfactual Ablations (8 Seeds)
                  </div>
                  {explanation.ablations.map((ab) => {
                    const deltaPp = Math.round(ab.deltaWinRate * 100);
                    return (
                      <div key={ab.classId} className="flex justify-between">
                        <span className="text-[var(--fi-text-secondary)]">
                          No {ab.count}x {CLASS_DEFS[ab.classId].playerName}
                        </span>
                        <span
                          style={{
                            color:
                              deltaPp > 0
                                ? 'var(--fi-him-red)'
                                : deltaPp < 0
                                  ? 'var(--fi-success)'
                                  : 'var(--fi-text-muted)',
                          }}
                        >
                          AI {deltaPp >= 0 ? `+${deltaPp}` : deltaPp} pp
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="war-subpanel p-3 space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-[var(--fi-machine-cyan)] font-bold">
                Particle Swarm Optimization (PSO)
              </div>
              {psoStats && psoStats.battlesSimulated > 0 ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-[var(--fi-text-secondary)]">Swarm Battles</span>
                    <span>
                      {psoStats.battlesSimulated} ({psoStats.elapsedMs}ms)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--fi-text-secondary)]">Validation Seeds</span>
                    <span>{psoStats.validationSeeds || 'Incomplete'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--fi-text-secondary)]">Match Validation</span>
                    <span>{psoStats.aiValidated ? 'Passed' : 'Did not clear'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--fi-text-secondary)]">Default / Incumbent / Challenger</span>
                    <span>
                      {psoStats.aiDefaultFitness.toFixed(3)} / {psoStats.aiIncumbentFitness.toFixed(3)} /{' '}
                      {psoStats.aiTunedFitness.toFixed(3)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--fi-text-secondary)]">Campaign Incumbent</span>
                    <span>{psoStats.aiCampaignValidated ? 'Updated' : 'Retained'}</span>
                  </div>
                </>
              ) : (
                <div className="text-[var(--fi-text-muted)]">
                  PSO did not run for this match (Easy/fallback baseline weights active).
                </div>
              )}

              {psoChanges.length > 0 && (
                <div className="pt-2 border-t border-[var(--fi-border-standard)] space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--fi-text-muted)]">
                    Parameter Shifts vs Prior Incumbent
                  </div>
                  {psoChanges.map((chg) => (
                    <div key={`${chg.classId}-${chg.paramKey}`} className="flex justify-between">
                      <span className="text-[var(--fi-text-secondary)]">
                        {chg.unitName} · {chg.label}
                      </span>
                      <span className="text-[var(--fi-machine-cyan)]">
                        {chg.previous.toFixed(2)} → {chg.current.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {explanation?.psoInsights?.postBattleObservations.length ? (
                <div className="pt-2 border-t border-[var(--fi-border-standard)] space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--fi-text-muted)]">
                    Post-Battle Telemetry Notes
                  </div>
                  {explanation.psoInsights.postBattleObservations.map((obs, idx) => (
                    <p key={idx} className="text-[11px] font-sans text-[var(--fi-text-secondary)]">
                      {obs}
                    </p>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
