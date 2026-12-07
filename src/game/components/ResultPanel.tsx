import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { BannerId } from '../../engine/gameUiBanners';
import { CLASS_DEFS } from '../engine/classes';
import { canReplayBattle } from './battlePlayback';
import {
  ApprovedBanner,
  FactionEmblemIcon,
  HimCrestIcon,
  TierRankIcon,
  ValorIcon,
} from './ApprovedAssetIcons';
import { PixelUiIcon } from './PixelUiIcons';
import { UnitPortrait } from './UnitPortrait';
import {
  BattleExplanation,
  BattleResult,
  GAResultPayload,
  PlacedUnit,
  PSOResultPayload,
} from '../engine/types';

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
  aiFormation = [],
  isEpochFinished,
  onWatchAgain,
  onNextStep,
  onRetryYear,
}) => {
  const [devOpen, setDevOpen] = useState(false);
  const playerWon = result.winner === 'player';
  const isDrawResult =
    result.playerSurvivors === result.aiSurvivors &&
    Math.abs(result.playerRemainingHpPct - result.aiRemainingHpPct) <= 1e-6;
  const bannerId: BannerId = isDrawResult ? 'draw' : playerWon ? 'victory' : 'defeat';
  const bannerLabel = isDrawResult
    ? `Year ${year} Draw`
    : playerWon
      ? `Year ${year} Victory`
      : `Year ${year} Defeat`;

  return (
    <aside className="result-panel w-full lg:w-[376px] war-panel p-4 flex flex-col gap-3 overflow-y-auto shrink-0">
      {/* Sprite Studio Outcome Banner */}
      <ApprovedBanner id={bannerId} label={bannerLabel} width={356} className="mx-auto" />

      {/* Match Score & Valor Summary */}
      <div
        className={`p-3 ${playerWon ? 'panel-humanity' : 'panel-machines'}`}
      >
        <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
          <div className="flex items-center gap-2">
            <FactionEmblemIcon
              faction={playerWon ? 'humanity' : 'machines'}
              variant="badge_32"
              size={20}
            />
            <span className="text-[var(--text-secondary)]">
              Epoch {epoch} Score:{' '}
              <strong className="font-mono text-[var(--fi-text-primary)]">
                {playerWins} - {aiWins}
              </strong>
            </span>
          </div>
          <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
            {(result.durationMs / 1000).toFixed(1)}s
          </span>
        </div>

        {year < 5 && !isEpochFinished && (
          <div className="mt-2 inline-flex items-center gap-1 text-xs font-mono font-bold text-[var(--fi-human-gold-bright)] tabular-nums">
            <ValorIcon size={13} />
            <span>+{valorGainedThisYear} Valor earned</span>
          </div>
        )}
      </div>

      {/* Survivor & Damage Breakdown */}
      <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums war-subpanel p-3">
        <div>
          <div className="text-[10px] uppercase text-[var(--text-muted)]">Your Survivors</div>
          <div className="text-[var(--fi-human-gold-bright)] font-bold mt-0.5">
            {result.playerSurvivors} · {Math.round(result.playerRemainingHpPct * 100)}% HP
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase text-[var(--text-muted)]">AI Survivors</div>
          <div className="text-[var(--fi-machine-cyan)] font-bold mt-0.5">
            {result.aiSurvivors} · {Math.round(result.aiRemainingHpPct * 100)}% HP
          </div>
        </div>
        <div className="pt-1 border-t border-[var(--border-subtle)]">
          <div className="text-[10px] uppercase text-[var(--text-muted)]">Your Damage</div>
          <div className="text-[var(--fi-text-primary)] font-semibold">{result.playerTotalDamage}</div>
        </div>
        <div className="pt-1 border-t border-[var(--border-subtle)]">
          <div className="text-[10px] uppercase text-[var(--text-muted)]">AI Damage</div>
          <div className="text-[var(--fi-text-primary)] font-semibold">{result.aiTotalDamage}</div>
        </div>
      </div>

      {/* Why the AI Picked This — H.I.M. Intelligence Debrief */}
      {explanation && (
        <div className="him-panel p-3 space-y-3 text-xs">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[var(--fi-him-red)]">
              <HimCrestIcon variant="mini_16" size={14} decorative />
              <span>H.I.M. Debrief · Why the AI Picked This</span>
            </div>
            <div className="font-display font-bold text-sm text-[var(--fi-text-primary)] mt-0.5">
              {explanation.headline}
            </div>
          </div>

          {aiFormation.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[var(--fi-machine-teal)]" aria-label="H.I.M. fielded Machine units">
              {aiFormation.map((unit) => (
                <span
                  key={unit.id}
                  className="him-chip inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[10px] text-[var(--fi-machine-cyan)]"
                >
                  <UnitPortrait classId={unit.classId} team="ai" tier={unit.tier} variant="icon" size={16} />
                  <span>{CLASS_DEFS[unit.classId].aiName}</span>
                  <TierRankIcon faction="machines" tier={unit.tier} size={12} />
                </span>
              ))}
            </div>
          )}

          <div className="space-y-1.5 text-[var(--text-secondary)]">
            {explanation.compositionReasons.map((r, i) => (
              <p key={i} className="leading-relaxed">
                {r}
              </p>
            ))}
          </div>

          {explanation.tacticalReasons.length > 0 && (
            <div className="pt-2 border-t border-[var(--fi-machine-teal)] space-y-1">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--fi-machine-cyan)]">
                PSO Tactical Deltas
              </div>
              {explanation.tacticalReasons.map((r, i) => (
                <p key={i} className="text-[var(--text-secondary)] leading-relaxed">
                  {r}
                </p>
              ))}
            </div>
          )}

          {explanation.ablations.length > 0 && (
            <div className="pt-2 border-t border-[var(--fi-machine-teal)] space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--fi-machine-cyan)]">
                Class Threat Ablation (Impact if Removed)
              </div>
              <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
                {explanation.ablations.map((ab) => {
                  const delta = Math.round(ab.deltaWinRate * 100);
                  const barPct = Math.min(100, Math.abs(delta));
                  return (
                    <div key={ab.classId} className="space-y-0.5">
                      <div className="flex justify-between text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1.5" title={CLASS_DEFS[ab.classId].superName.player}>
                          <UnitPortrait classId={ab.classId} team="player" variant="icon" size={18} />
                          {ab.count}x {CLASS_DEFS[ab.classId].playerName}
                        </span>
                        <span
                          style={{
                            color:
                              delta > 0
                                ? 'var(--fi-him-red)'
                                : delta < 0
                                  ? 'var(--fi-success)'
                                  : 'var(--text-muted)',
                          }}
                        >
                          AI Win {delta >= 0 ? `+${delta}%` : `${delta}%`}
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-[#101216] border border-[var(--fi-border-standard)] overflow-hidden">
                        <div
                          className="h-full"
                          style={{
                            width: `${barPct}%`,
                            backgroundColor:
                              delta >= 0 ? 'var(--fi-him-red)' : 'var(--fi-success)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Collapsible Dev Telemetry */}
      {(gaStats || psoStats) && (
        <div className="him-subcard">
          <button
            onClick={() => setDevOpen(!devOpen)}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-[var(--fi-machine-cyan)] hover:text-[var(--fi-text-primary)] cursor-pointer"
          >
            <span>AI Thinking Metrics (Dev Telemetry)</span>
            {devOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {devOpen && (
            <div className="px-3 pb-2.5 pt-1.5 border-t border-[var(--fi-machine-teal)] space-y-1 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
              {gaStats && (
                <>
                  <div>GA Generations: {gaStats.generationsRun}</div>
                  <div>
                    GA Battles Simulated: {gaStats.battlesSimulated} ({gaStats.elapsedMs}ms)
                  </div>
                  <div>Best GA Fitness: {gaStats.fitness.toFixed(3)}</div>
                </>
              )}
              {psoStats && (
                <>
                  <div>
                    PSO Battles Simulated: {psoStats.battlesSimulated} ({psoStats.elapsedMs}ms)
                  </div>
                  <div>
                    AI PSO matched-seed validation:{' '}
                    {psoStats.aiValidated
                      ? `retention rule passed (${psoStats.aiTunedFitness.toFixed(3)} challenger fitness)`
                      : 'challenger did not meet retention rule'}
                  </div>
                  <div>Default / incumbent / challenger fitness: {psoStats.aiDefaultFitness.toFixed(3)} / {psoStats.aiIncumbentFitness.toFixed(3)} / {psoStats.aiTunedFitness.toFixed(3)}</div>
                  <div>GA unique formations: {gaStats?.uniqueFormationsEvaluated ?? 0} · cache hits: {gaStats?.cacheHits ?? 0}</div>
                  <div>PSO validation seeds/profile: {psoStats.validationSeeds || 'incomplete'} · cache hits: {psoStats.cacheHits}</div>
                  <div>Campaign PSO profile: retained incumbent until archive validation is available</div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Result Actions */}
      <div className="mt-auto space-y-2 pt-1">
        <button
          onClick={onNextStep}
          className="btn-primary w-full px-4 py-2.5 text-sm font-display tracking-wide uppercase"
        >
          {isEpochFinished ? 'View Epoch Summary' : `Proceed to Year ${year + 1}`}
          <PixelUiIcon name="arrowRight" size={14} />
        </button>

        <div className="grid grid-cols-2 gap-2">
          {canReplayBattle(result) ? (
            <button onClick={onWatchAgain} className="btn-secondary px-3 py-2 text-xs">
              <PixelUiIcon name="eye" size={12} />
              Watch Again
            </button>
          ) : (
            <span className="self-center text-xs text-[var(--text-muted)]">Archived battle result</span>
          )}

          <button
            onClick={onRetryYear}
            className="btn-secondary px-3 py-2 text-xs"
            title="Discard this Year's result, reset earned Valor, and plan again (R)"
          >
            <PixelUiIcon name="restart" size={12} />
            Retry Year
          </button>
        </div>
      </div>
    </aside>
  );
};
