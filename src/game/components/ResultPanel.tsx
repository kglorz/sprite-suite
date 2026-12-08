import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { BannerId } from '../../engine/gameUiBanners';
import { CLASS_DEFS } from '../engine/classes';
import { computeBattleMvp } from '../engine/mvp';
import { formatSec, formatWholeNumber, getBattleTelemetry } from '../engine/telemetry';
import {
  BattleExplanation,
  BattleResult,
  GAResultPayload,
  HimIntelBlock,
  PlacedUnit,
  PSOResultPayload,
} from '../engine/types';
import {
  ApprovedBanner,
  FactionEmblemIcon,
  HimAnimatedRedEye,
  HimCrestIcon,
} from './ApprovedAssetIcons';
import { canReplayBattle } from './battlePlayback';
import { MvpShowcase } from './MvpShowcase';
import { PixelUiIcon } from './PixelUiIcons';
import { useUniformTextFit, type UniformTextFitGroup } from './useUniformTextFit';

interface ResultPanelProps {
  epoch: number;
  year: number;
  playerWins: number;
  aiWins: number;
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

type MobileSectionTab = 'mvp' | 'stats' | 'intel';

interface ComparisonMetricRow {
  label: string;
  playerVal: number;
  aiVal: number;
  playerText: string;
  aiText: string;
}

const DEBRIEF_FIT_GROUPS: readonly UniformTextFitGroup[] = [
  { selector: '.debrief-mirrored-label', maxPx: 10, compactMaxPx: 8.5, minPx: 5.5, compactBreakpoint: 640 },
  { selector: '.debrief-mirrored-val', maxPx: 10.5, compactMaxPx: 10, minPx: 6, compactBreakpoint: 640 },
  { selector: '[data-fit="debrief-tab"]', maxPx: 9, compactMaxPx: 8, minPx: 6, compactBreakpoint: 640 },
];

export const ResultPanel: React.FC<ResultPanelProps> = ({
  epoch,
  year,
  playerWins,
  aiWins,
  result,
  explanation,
  gaStats,
  psoStats,
  isEpochFinished,
  onWatchAgain,
  onNextStep,
  onRetryYear,
}) => {
  const panelRef = useRef<HTMLElement | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileSectionTab>('mvp');
  const [compactViewport, setCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 900 || window.innerHeight < 650 : false
  );

  useUniformTextFit(panelRef, DEBRIEF_FIT_GROUPS, [result, compactViewport, mobileTab, detailsOpen]);

  useEffect(() => {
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
    ],
    [playerTeam, aiTeam]
  );

  const psoChanges = explanation?.psoInsights?.weightChanges ?? [];
  const playerPsoChanges = explanation?.psoInsights?.playerWeightChanges ?? [];

  // Fallback narrative blocks if older state lacked himReport fields (strictly non-numeric)
  const fallbackGaBlock: HimIntelBlock = {
    narrative: playerWonMatch
      ? 'Your forces proved more troublesome than anticipated. Their defensive alignment deserves further analysis.'
      : 'My evolved formation contained your front line, though your core synergies merit continued study.',
    primaryLabel: 'Observed threat',
    primaryValue: 'Frontline durability',
    secondaryLabel: 'Next objective',
    secondaryValue: isEpochFinished
      ? 'Archive matchup for next Epoch'
      : 'Evaluate anti-tank formations',
    observed: 'Reviewed your deployed formation patterns.',
    optimized: explanation?.headline ?? 'Compiled a counter-formation for this engagement.',
    next: isEpochFinished
      ? 'Archiving clash telemetry for the upcoming Epoch.'
      : 'May probe fresh squad synergies next Year.',
  };
  const fallbackEnemyPsoBlock: HimIntelBlock = {
    narrative: playerWonMatch
      ? 'My droids inflicted considerable damage but failed to secure the elimination of your remaining forces.'
      : 'My droids sustained targeting discipline across key exchanges to secure the field.',
    primaryLabel: 'Candidate adjustment',
    primaryValue: explanation?.psoInsights?.ran ? 'Target prioritization' : 'Baseline combat instincts',
    observed: explanation?.psoInsights?.ran
      ? 'Tested Machine targeting priorities in battle.'
      : 'Machine units held standard baseline instincts.',
    optimized:
      psoChanges.length > 0
        ? `Shifted ${psoChanges.length} tactical ${psoChanges.length === 1 ? 'instinct' : 'instincts'}:`
        : 'Retained current Machine combat discipline.',
    next: 'May evaluate tighter target focus before next Year.',
    changes: psoChanges.slice(0, 2),
  };

  const himGa = explanation?.himReport?.ga ?? fallbackGaBlock;
  const himPso = explanation?.himReport?.enemyPso ?? fallbackEnemyPsoBlock;

  const renderTeamStatsSection = () => (
    <section
      aria-label="Team Statistics"
      className="debrief-stats-card war-subpanel px-2.5 py-1.5 flex flex-col min-w-0 shrink-0"
    >
      <div className="debrief-mirrored-head grid items-center gap-2 pb-1 border-b border-[var(--fi-border-standard)]/60 text-[9px] font-mono uppercase tracking-wider shrink-0">
        <div className="flex items-center gap-1.5 text-[var(--fi-human-gold-bright)] font-bold min-w-0">
          <FactionEmblemIcon faction="humanity" variant="badge_32" size={14} />
          <span>Humanity</span>
        </div>
        <span className="text-center text-[var(--fi-text-secondary)] font-bold text-[8.5px] tracking-[0.08em]">
          Team Stats
        </span>
        <div className="flex items-center justify-end gap-1.5 text-[var(--fi-machine-cyan)] font-bold min-w-0">
          <span>Machines</span>
          <FactionEmblemIcon faction="machines" variant="badge_32" size={14} />
        </div>
      </div>

      <div className="flex flex-col gap-1 pt-1">
        {comparisonRows.map((row) => {
          const rowMax = Math.max(row.playerVal, row.aiVal, 1);
          const pPct =
            row.playerVal <= 0
              ? 0
              : Math.max(4, Math.min(100, Math.round((row.playerVal / rowMax) * 100)));
          const aPct =
            row.aiVal <= 0
              ? 0
              : Math.max(4, Math.min(100, Math.round((row.aiVal / rowMax) * 100)));
          const pLeads = row.playerVal > row.aiVal;
          const aLeads = row.aiVal > row.playerVal;
          return (
            <div key={row.label} className="debrief-mirrored-row">
              <span
                className={`debrief-mirrored-val is-left font-mono text-[10px] sm:text-[10.5px] font-bold tabular-nums whitespace-nowrap ${
                  row.playerVal <= 0
                    ? 'text-[var(--fi-text-muted)]'
                    : pLeads
                      ? 'text-[var(--fi-human-gold-bright)]'
                      : 'text-[var(--fi-text-primary)]'
                }`}
              >
                {row.playerText}
              </span>

              <div className="debrief-mirrored-track is-left" aria-hidden="true">
                {pPct > 0 && (
                  <div
                    className="debrief-mirrored-fill is-humanity"
                    style={{ width: `${pPct}%` }}
                  />
                )}
              </div>

              <span className="debrief-mirrored-label block w-full min-w-0 text-center text-[9.5px] sm:text-[10px] font-sans font-medium text-[var(--fi-text-primary)] whitespace-nowrap">
                {row.label}
              </span>

              <div className="debrief-mirrored-track is-right" aria-hidden="true">
                {aPct > 0 && (
                  <div
                    className="debrief-mirrored-fill is-machines"
                    style={{ width: `${aPct}%` }}
                  />
                )}
              </div>

              <span
                className={`debrief-mirrored-val is-right font-mono text-[10px] sm:text-[10.5px] font-bold tabular-nums whitespace-nowrap ${
                  row.aiVal <= 0
                    ? 'text-[var(--fi-text-muted)]'
                    : aLeads
                      ? 'text-[var(--fi-machine-cyan)]'
                      : 'text-[var(--fi-text-primary)]'
                }`}
              >
                {row.aiText}
              </span>
            </div>
          );
        })}
      </div>

      {telemetry.enteredSuddenDeath && (
        <div className="mt-1 pt-1 border-t border-[var(--fi-border-standard)] flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[8px] font-mono text-[var(--fi-text-secondary)] tabular-nums shrink-0">
          <span>Overclock Drain (excl. from unit DMG):</span>
          <span>
            Humanity -{formatWholeNumber(playerTeam.suddenDeathDamageTaken)} · Machines -
            {formatWholeNumber(aiTeam.suddenDeathDamageTaken)}
          </span>
        </div>
      )}
    </section>
  );

  const renderObservationCard = (
    title: string,
    variant: 'ga' | 'enemy-pso',
    block: HimIntelBlock
  ) => {
    const narrativeText = compactViewport
      ? block.compactNarrative ?? block.narrative ?? block.observed
      : block.narrative ?? block.observed;
    const primaryLabel = block.primaryLabel ?? 'Observed';
    const primaryValue = block.primaryValue ?? block.optimized;
    const secondaryLabel = block.secondaryLabel;
    const secondaryValue = block.secondaryValue;

    return (
      <article
        className={`him-subcard him-intel-card is-${variant} px-2 py-1 min-w-0 flex flex-col justify-between gap-1`}
      >
        <div className="space-y-0.5">
          <h4 className="him-intel-title text-[7.5px] font-mono uppercase tracking-[0.08em] font-bold leading-tight">
            {title}
          </h4>
          <p className="text-[7.5px] sm:text-[8px] italic leading-[1.4] text-[var(--fi-text-primary)]">
            “{narrativeText}”
          </p>
        </div>

        <div className="space-y-0.5 text-[7.5px] sm:text-[8px] leading-[1.35] pt-1 border-t border-[var(--fi-border-standard)]/40">
          <div className="flex flex-col">
            <span className="him-intel-tag font-mono text-[6.5px] sm:text-[7px] uppercase tracking-wider font-bold">
              {primaryLabel}
            </span>
            <span className="text-[var(--fi-text-primary)] font-medium">{primaryValue}</span>
          </div>

          {secondaryLabel && secondaryValue && (
            <div className="flex flex-col">
              <span className="him-intel-tag font-mono text-[6.5px] sm:text-[7px] uppercase tracking-wider font-bold">
                {secondaryLabel}
              </span>
              <span className="text-[var(--fi-text-secondary)]">{secondaryValue}</span>
            </div>
          )}
        </div>
      </article>
    );
  };

  const renderIntelligenceSection = () => (
    <section
      aria-label="H.I.M. Tactical Assessment"
      className={`him-panel px-2 py-1 flex flex-col gap-1 ${
        compactViewport ? 'shrink-0' : 'flex-1 min-h-0'
      }`}
    >
      {/* Animated H.I.M. red eye sprite beside quote (no "H.I.M. Intel" label) */}
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-[var(--fi-machine-teal)]/50 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <HimAnimatedRedEye size={34} />
          {(explanation?.himQuote || explanation?.himQuoteCompact) && (
            <p className="text-[8.5px] sm:text-[9px] italic text-[var(--fi-text-primary)] leading-[1.4]">
              “
              {compactViewport
                ? explanation.himQuoteCompact ?? explanation.himQuote
                : explanation.himQuote ?? explanation.himQuoteCompact}
              ”
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setDetailsOpen(true)}
          aria-label="View H.I.M. technical details"
          title="H.I.M. Technical Telemetry & Counterfactuals"
          className="btn-icon w-7 h-7 shrink-0"
        >
          <PixelUiIcon name="magnify" size={13} />
        </button>
      </div>

      {/* Strictly two observations: GA and PSO */}
      <div
        className={`him-intel-grid grid grid-cols-1 sm:grid-cols-2 gap-1.5 ${
          compactViewport ? 'shrink-0' : 'flex-1 min-h-0 overflow-y-auto'
        }`}
      >
        {renderObservationCard('GA Strategic Adaptation', 'ga', himGa)}
        {renderObservationCard('PSO Tactical Recalibration', 'enemy-pso', himPso)}
      </div>
    </section>
  );

  return (
    <aside
      ref={panelRef}
      aria-label="Battle Debrief"
      className="result-panel war-panel p-2.5 sm:p-3 flex flex-col gap-2 overflow-visible relative"
    >
      {/* HEADER: Centered enlarged banner extending 1/3 outside top, Epoch/Year + faction-only Score + Time */}
      <header className="debrief-header relative flex flex-col items-center gap-1 pb-1.5 border-b border-[var(--fi-border-standard)] shrink-0">
        <div className="debrief-banner-protrude flex justify-center w-full pointer-events-none">
          <ApprovedBanner
            id={bannerId}
            label={bannerLabel}
            height={compactViewport ? 50 : 66}
            className="pointer-events-auto"
          />
        </div>

        <div className="w-full grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-[9px] sm:text-[10px] font-mono tabular-nums pt-0.5">
          <div className="debrief-meta-item justify-self-start">
            <span className="text-[var(--fi-text-muted)] text-[8px]">EPOCH</span>
            <strong className="text-[var(--fi-text-primary)] text-[10px] sm:text-[11px]">
              {epoch} · Y{year}/5
            </strong>
          </div>

          <div
            className="debrief-meta-item justify-self-center gap-2"
            aria-label={`Epoch score: Humanity ${playerWins} to Machines ${aiWins}`}
          >
            <FactionEmblemIcon faction="humanity" variant="badge_32" size={16} />
            <strong className="text-[var(--fi-human-gold-bright)] text-[12px] sm:text-[13px]">
              {playerWins}
            </strong>
            <span className="text-[var(--fi-text-muted)] font-bold">-</span>
            <strong className="text-[var(--fi-machine-cyan)] text-[12px] sm:text-[13px]">
              {aiWins}
            </strong>
            <FactionEmblemIcon faction="machines" variant="badge_32" size={16} />
          </div>

          <div
            className="debrief-meta-item justify-self-end"
            title="Mechanical combat duration (excludes hitstop and victory animation)"
          >
            <span className="text-[var(--fi-text-muted)] text-[8px]">TIME</span>
            {telemetry.enteredSuddenDeath ? (
              <strong className="text-[var(--fi-text-primary)] text-[10px] sm:text-[11px]">
                {formatSec(telemetry.normalDurationMs)}{' '}
                <span className="text-[var(--fi-him-red)]">
                  + SD {formatSec(telemetry.suddenDeathDurationMs)}
                </span>
              </strong>
            ) : (
              <strong className="text-[var(--fi-text-primary)] text-[10px] sm:text-[11px]">
                {formatSec(result.durationMs)}
              </strong>
            )}
          </div>
        </div>
      </header>

      {/* SMALL VIEWPORT TOP-LEVEL TABS */}
      {compactViewport && (
        <div
          role="tablist"
          aria-label="Debrief Sections"
          className="mm-seg-group grid grid-cols-3 gap-0.5 p-0.5 shrink-0"
        >
          <button
            type="button"
            role="tab"
            data-fit="debrief-tab"
            aria-selected={mobileTab === 'mvp'}
            aria-pressed={mobileTab === 'mvp'}
            onClick={() => setMobileTab('mvp')}
            className="mm-seg-btn px-1.5 py-1.5 text-[8px] sm:text-[9px] uppercase text-center whitespace-nowrap min-w-0"
          >
            MVP
          </button>
          <button
            type="button"
            role="tab"
            data-fit="debrief-tab"
            aria-selected={mobileTab === 'stats'}
            aria-pressed={mobileTab === 'stats'}
            onClick={() => setMobileTab('stats')}
            className="mm-seg-btn px-1.5 py-1.5 text-[8px] sm:text-[9px] uppercase text-center whitespace-nowrap min-w-0"
          >
            Team Stats
          </button>
          <button
            type="button"
            role="tab"
            data-fit="debrief-tab"
            aria-selected={mobileTab === 'intel'}
            aria-pressed={mobileTab === 'intel'}
            onClick={() => setMobileTab('intel')}
            className="mm-seg-btn px-1.5 py-1.5 text-[8px] sm:text-[9px] uppercase text-center whitespace-nowrap min-w-0"
          >
            H.I.M.
          </button>
        </div>
      )}

      {/* MAIN CONTENT */}
      {compactViewport ? (
        <div className="flex-1 min-h-0 flex flex-col justify-start overflow-y-auto overflow-x-hidden pr-0.5">
          {mobileTab === 'mvp' &&
            (mvp ? (
              <MvpShowcase mvp={mvp} compact />
            ) : (
              <div className="war-subpanel p-4 text-center text-xs text-[var(--fi-text-muted)]">
                No MVP recorded for this engagement.
              </div>
            ))}
          {mobileTab === 'stats' && renderTeamStatsSection()}
          {mobileTab === 'intel' && renderIntelligenceSection()}
        </div>
      ) : (
        <div className="debrief-main-grid grid grid-cols-[minmax(265px,305px)_minmax(0,1fr)] gap-2.5 min-h-0 flex-1 pb-1">
          {/* Entire left-hand column is the MVP showcase */}
          <div className="min-h-0 flex flex-col">
            {mvp ? (
              <MvpShowcase mvp={mvp} />
            ) : (
              <div className="war-subpanel p-4 flex-1 flex items-center justify-center text-xs text-[var(--fi-text-muted)]">
                No MVP recorded.
              </div>
            )}
          </div>

          {/* Right-hand column: Team Stats above, H.I.M. below */}
          <div className="min-h-0 flex flex-col gap-2">
            {renderTeamStatsSection()}
            {renderIntelligenceSection()}
          </div>
        </div>
      )}

      {/* FIXED FOOTER */}
      <footer className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--fi-border-standard)] shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          {canReplayBattle(result) ? (
            <button
              type="button"
              onClick={onWatchAgain}
              className="btn-secondary px-3 py-1.5 text-[9px] sm:text-[10px]"
            >
              <PixelUiIcon name="eye" size={12} />
              Watch Again
            </button>
          ) : (
            <span className="text-[9px] font-mono text-[var(--fi-text-muted)]">Archived result</span>
          )}
          <button
            type="button"
            onClick={onRetryYear}
            className="btn-secondary px-3 py-1.5 text-[9px] sm:text-[10px]"
            title="Discard this Year's result, reset earned Valor, and plan again (R)"
          >
            <PixelUiIcon name="restart" size={12} />
            Retry Year
          </button>
        </div>

        <button
          type="button"
          onClick={onNextStep}
          className="btn-primary px-4 py-1.5 text-[9px] sm:text-[11px] font-display tracking-wide uppercase"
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
          className="debrief-details-modal p-3 sm:p-4 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--fi-border-standard)] shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <HimCrestIcon variant="badge_32" size={20} decorative />
              <h3 className="font-display font-bold text-[10px] sm:text-xs uppercase tracking-wider text-[var(--fi-text-primary)] leading-snug">
                H.I.M. Technical Telemetry &amp; Counterfactuals
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setDetailsOpen(false)}
              className="btn-secondary is-sm px-2.5 py-1 text-[9px] shrink-0"
            >
              Back to Debrief
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[8px] sm:text-[8.5px] leading-[1.4] font-mono tabular-nums min-h-0 flex-1 overflow-y-auto pr-1">
            <div className="war-subpanel p-3 space-y-1.5">
              <div className="text-[8px] sm:text-[8.5px] uppercase tracking-wider text-[var(--fi-him-red)] font-bold">
                Genetic Algorithm (GA)
              </div>
              {gaStats ? (
                <>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--fi-text-secondary)]">Generations Run</span>
                    <span>{gaStats.generationsRun}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--fi-text-secondary)]">Trial Battles</span>
                    <span>
                      {gaStats.battlesSimulated} ({gaStats.elapsedMs}ms)
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--fi-text-secondary)]">Unique Formations</span>
                    <span>{gaStats.uniqueFormationsEvaluated}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--fi-text-secondary)]">Cache Hits / Misses</span>
                    <span>
                      {gaStats.cacheHits} / {gaStats.cacheMisses}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--fi-text-secondary)]">Best GA Fitness</span>
                    <span>{gaStats.fitness.toFixed(3)}</span>
                  </div>
                </>
              ) : (
                <div className="text-[var(--fi-text-muted)]">No GA run telemetry captured.</div>
              )}

              {explanation && explanation.compositionReasons.length > 0 && (
                <div className="pt-2 border-t border-[var(--fi-border-standard)] space-y-1">
                  <div className="text-[8px] uppercase tracking-wider text-[var(--fi-text-muted)]">
                    GA Summary &amp; History
                  </div>
                  {explanation.compositionReasons.map((reason, idx) => (
                    <p key={idx} className="text-[8px] font-sans text-[var(--fi-text-secondary)]">
                      {reason}
                    </p>
                  ))}
                </div>
              )}

              {explanation && explanation.ablations.length > 0 && (
                <div className="pt-2 border-t border-[var(--fi-border-standard)] space-y-1">
                  <div className="text-[8px] uppercase tracking-wider text-[var(--fi-text-muted)]">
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
              <div className="text-[8px] sm:text-[8.5px] uppercase tracking-wider text-[#B388FF] font-bold">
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
                    <span className="text-[var(--fi-text-secondary)]">Enemy Match Validation</span>
                    <span>{psoStats.aiValidated ? 'Passed' : 'Did not clear'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--fi-text-secondary)]">Enemy Def / Inc / Chal</span>
                    <span>
                      {psoStats.aiDefaultFitness.toFixed(3)} / {psoStats.aiIncumbentFitness.toFixed(3)} /{' '}
                      {psoStats.aiTunedFitness.toFixed(3)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--fi-text-secondary)]">Humanity Def / Inc / Chal</span>
                    <span>
                      {psoStats.playerDefaultFitness.toFixed(3)} / {psoStats.playerIncumbentFitness.toFixed(3)} /{' '}
                      {psoStats.playerTunedFitness.toFixed(3)}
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
                  <div className="text-[8px] uppercase tracking-wider text-[#B388FF]">
                    Enemy Parameter Shifts vs Prior Incumbent
                  </div>
                  {psoChanges.map((chg) => (
                    <div key={`${chg.classId}-${chg.paramKey}`} className="flex justify-between">
                      <span className="text-[var(--fi-text-secondary)]">
                        {chg.unitName} · {chg.label}
                      </span>
                      <span className="text-[#C4B5FD]">
                        {chg.previous.toFixed(2)} → {chg.current.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {playerPsoChanges.length > 0 && (
                <div className="pt-2 border-t border-[var(--fi-border-standard)] space-y-1">
                  <div className="text-[8px] uppercase tracking-wider text-[#60A5FA]">
                    Humanity Parameter Shifts vs Prior Incumbent
                  </div>
                  {playerPsoChanges.map((chg) => (
                    <div key={`pl-${chg.classId}-${chg.paramKey}`} className="flex justify-between">
                      <span className="text-[var(--fi-text-secondary)]">
                        {chg.unitName} · {chg.label}
                      </span>
                      <span className="text-[#93C5FD]">
                        {chg.previous.toFixed(2)} → {chg.current.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {explanation?.psoInsights?.postBattleObservations.length ? (
                <div className="pt-2 border-t border-[var(--fi-border-standard)] space-y-1">
                  <div className="text-[8px] uppercase tracking-wider text-[var(--fi-machine-cyan)]">
                    Post-Battle Telemetry Notes
                  </div>
                  {explanation.psoInsights.postBattleObservations.map((obs, idx) => (
                    <p key={idx} className="text-[8px] font-sans text-[var(--fi-text-secondary)]">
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
