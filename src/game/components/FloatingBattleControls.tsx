import React, { useEffect, useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import type {
  BattleSnapshot,
  CombatLogEntry,
  Difficulty,
  GamePhase,
  GameSettings,
  Team,
} from '../engine/types';
import { FactionEmblemIcon } from './ApprovedAssetIcons';
import { PixelUiIcon } from './PixelUiIcons';

type BoardOverlaySetting = 'showCoordinates' | 'showRangeOverlay' | 'showFacingArcs';

interface FloatingCornerActionsProps {
  phase: GamePhase;
  epoch: number;
  year: number;
  playerWins: number;
  aiWins: number;
  effectiveDifficulty: Difficulty;
  lastAiCount: number;
  showLastAiOverlay: boolean;
  aiEvolutionSummary: string | null;
  settings: GameSettings;
  onGoTitle: () => void;
  onOpenSettings: () => void;
  onOpenBalance: () => void;
  onOpenHelp: () => void;
  onReplayTutorial: () => void;
  onToggleLastAiOverlay: () => void;
  onToggleSetting: (key: BoardOverlaySetting) => void;
}

export const FloatingCornerActions: React.FC<FloatingCornerActionsProps> = ({
  phase,
  epoch,
  year,
  playerWins,
  aiWins,
  effectiveDifficulty,
  lastAiCount,
  showLastAiOverlay,
  aiEvolutionSummary,
  settings,
  onGoTitle,
  onOpenSettings,
  onOpenBalance,
  onOpenHelp,
  onReplayTutorial,
  onToggleLastAiOverlay,
  onToggleSetting,
}) => {
  const isPlan = phase === 'PLAN';
  const overlayOn = lastAiCount > 0 && showLastAiOverlay;

  return (
    <>
      {/* Top-Left Floating Corner Cluster (no header bar) */}
      <div className="floating-corner is-tl pointer-events-none">
        <div className="floating-corner-group pointer-events-auto">
          <button
            type="button"
            className="floating-chip-btn"
            onClick={onGoTitle}
            title="Return to Main Menu"
            aria-label="Return to Main Menu"
          >
            <PixelUiIcon name="home" size={12} />
          </button>

          <button
            type="button"
            className="floating-chip-btn"
            onClick={onReplayTutorial}
            title="Replay Tutorial"
            aria-label="Replay Tutorial"
          >
            <PixelUiIcon name="sparkles" size={12} />
          </button>
          <button
            type="button"
            className="floating-chip-btn"
            onClick={onOpenBalance}
            title="Balance Report"
            aria-label="Balance Report"
          >
            <PixelUiIcon name="chart" size={12} />
          </button>
          <button
            type="button"
            className="floating-chip-btn"
            onClick={onOpenHelp}
            title="How to Play (?)"
            aria-label="How to Play"
          >
            <PixelUiIcon name="help" size={12} />
          </button>
          <button
            type="button"
            className="floating-chip-btn"
            onClick={onOpenSettings}
            title="Settings"
            aria-label="Settings"
          >
            <PixelUiIcon name="settings" size={12} />
          </button>
        </div>
      </div>

      {/* Top-Right Floating Tactical Overlay Toggles (Army Prep only) */}
      {isPlan && (
        <div className="floating-corner is-tr pointer-events-none">
          <div className="floating-corner-group pointer-events-auto" aria-label="Battlefield overlays">
            <button
              type="button"
              className="floating-chip-btn is-labeled"
              aria-pressed={overlayOn}
              disabled={lastAiCount === 0}
              onClick={onToggleLastAiOverlay}
              title={
                lastAiCount === 0
                  ? 'Previous enemy formation appears after Year 1'
                  : aiEvolutionSummary ?? 'Toggle previous enemy formation'
              }
            >
              <PixelUiIcon name={overlayOn ? 'eye' : 'eyeOff'} size={12} />
              <span>Enemy{lastAiCount > 0 ? ` ${lastAiCount}` : ''}</span>
            </button>
            <button
              type="button"
              className="floating-chip-btn is-labeled"
              aria-pressed={settings.showRangeOverlay}
              onClick={() => onToggleSetting('showRangeOverlay')}
              title="Toggle attack range & barrage preview"
            >
              <PixelUiIcon name="crosshair" size={12} />
              <span>Range</span>
            </button>
            <button
              type="button"
              className="floating-chip-btn is-labeled"
              aria-pressed={settings.showFacingArcs}
              onClick={() => onToggleSetting('showFacingArcs')}
              title="Toggle front/rear facing arcs"
            >
              <PixelUiIcon name="compass" size={12} />
              <span>Arcs</span>
            </button>
            <button
              type="button"
              className="floating-chip-btn is-labeled"
              aria-pressed={settings.showCoordinates}
              onClick={() => onToggleSetting('showCoordinates')}
              title="Toggle hex coordinates"
            >
              <PixelUiIcon name="grid" size={12} />
              <span>Coords</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};

interface TopCenterEpochHudProps {
  epoch: number;
  year: number;
  playerWins: number;
  aiWins: number;
  effectiveDifficulty: Difficulty;
}

export const TopCenterEpochHud: React.FC<TopCenterEpochHudProps> = ({
  epoch,
  year,
  playerWins,
  aiWins,
  effectiveDifficulty,
}) => {
  return (
    <div className="top-center-epoch-anchor pointer-events-none">
      <div
        className="top-center-epoch-hud pointer-events-auto"
        data-tutorial-target="phase-stepper"
        title={`Epoch ${epoch} · Year ${year}/5 · First to 3 Year wins claims the Epoch · AI Difficulty: ${effectiveDifficulty}`}
      >
        {/* Left Wing: Largest Humanity Faction Crest (64x64) with 3 Round-Win Nodes wrapping its outer-left rim */}
        <div className="epoch-faction-side is-humanity">
          <div className="epoch-crest-orbit is-humanity">
            <svg
              className="epoch-orbit-arc"
              viewBox="0 0 64 64"
              aria-hidden="true"
            >
              <path
                d="M 5.2 12.5 A 35 35 0 0 0 5.2 57.5"
                fill="none"
                stroke="#1B1830"
                strokeWidth="6"
                strokeLinecap="square"
              />
              <path
                d="M 5.2 12.5 A 35 35 0 0 0 5.2 57.5"
                fill="none"
                stroke="#4d3f73"
                strokeWidth="2"
                strokeLinecap="square"
              />
            </svg>
            <div className="epoch-crest-wrap">
              <FactionEmblemIcon
                faction="humanity"
                variant="badge_64"
                size={64}
                decorative={false}
                label="Humanity Crest"
              />
            </div>
            <div
              className="epoch-win-nodes is-humanity"
              aria-label={`Humanity round wins: ${playerWins} of 3`}
              title={`Humanity round wins: ${playerWins}/3`}
            >
              {[0, 1, 2].map((idx) => {
                const won = idx < playerWins;
                return (
                  <span
                    key={idx}
                    className={`epoch-win-node is-humanity is-pos-${idx} ${won ? 'is-won' : ''}`}
                    aria-hidden="true"
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Center Label: Epoch + Number, Year / 5 below */}
        <div className="epoch-center-plaque">
          <span className="epoch-title-label">Epoch {epoch}</span>
          <span className="epoch-year-label tabular-nums">Year {year}/5</span>
        </div>

        {/* Right Wing: Largest Machines Faction Crest (64x64) with 3 Round-Win Nodes wrapping its outer-right rim */}
        <div className="epoch-faction-side is-machines">
          <div className="epoch-crest-orbit is-machines">
            <svg
              className="epoch-orbit-arc"
              viewBox="0 0 64 64"
              aria-hidden="true"
            >
              <path
                d="M 58.8 12.5 A 35 35 0 0 1 58.8 57.5"
                fill="none"
                stroke="#1B1830"
                strokeWidth="6"
                strokeLinecap="square"
              />
              <path
                d="M 58.8 12.5 A 35 35 0 0 1 58.8 57.5"
                fill="none"
                stroke="#58344b"
                strokeWidth="2"
                strokeLinecap="square"
              />
            </svg>
            <div className="epoch-crest-wrap">
              <FactionEmblemIcon
                faction="machines"
                variant="badge_64"
                size={64}
                decorative={false}
                label="Machines Crest"
              />
            </div>
            <div
              className="epoch-win-nodes is-machines"
              aria-label={`Machines round wins: ${aiWins} of 3`}
              title={`Machines round wins: ${aiWins}/3`}
            >
              {[0, 1, 2].map((idx) => {
                const won = idx < aiWins;
                return (
                  <span
                    key={idx}
                    className={`epoch-win-node is-machines is-pos-${idx} ${won ? 'is-won' : ''}`}
                    aria-hidden="true"
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface FloatingBattleTelemetryProps {
  snapshot: BattleSnapshot | null;
  isOverclock: boolean;
}

export const FloatingBattleTelemetry: React.FC<FloatingBattleTelemetryProps> = ({
  snapshot,
  isOverclock,
}) => {
  const units = snapshot?.units ?? [];
  const playerUnits = units.filter((u) => u.team === 'player');
  const aiUnits = units.filter((u) => u.team === 'ai');

  const playerAlive = playerUnits.filter((u) => u.alive).length;
  const aiAlive = aiUnits.filter((u) => u.alive).length;

  const pHpNow = playerUnits.reduce((s, u) => s + (u.alive ? u.hp : 0), 0);
  const pHpMax = Math.max(1, playerUnits.reduce((s, u) => s + u.maxHp, 0));
  const aHpNow = aiUnits.reduce((s, u) => s + (u.alive ? u.hp : 0), 0);
  const aHpMax = Math.max(1, aiUnits.reduce((s, u) => s + u.maxHp, 0));
  const elapsedSec = ((snapshot?.elapsedMs ?? 0) / 1000).toFixed(1);

  return (
    <div className="floating-battle-top pointer-events-none" aria-label="Live battle health and timer">
      <div className="floating-telemetry-plaque pointer-events-auto">
        {/* Humanity Side */}
        <div className="floating-team-meter is-player">
          <div className="floating-team-row">
            <span className="inline-flex items-center gap-1.5 text-[var(--player-bright)]">
              <FactionEmblemIcon faction="humanity" variant="badge_16" size={13} />
              <span>YOU {playerAlive}/{playerUnits.length}</span>
            </span>
            <span className="tabular-nums text-[var(--text-primary)]">{pHpNow}</span>
          </div>
          <div className="floating-hp-track">
            <div
              className="floating-hp-fill"
              style={{
                width: `${(pHpNow / pHpMax) * 100}%`,
                backgroundColor: 'var(--player-bright)',
              }}
            />
          </div>
        </div>

        {/* Center Timer & Special State */}
        <div className="floating-clock-cell">
          <span
            className={`tabular-nums ${
              snapshot?.isSuddenDeath ? 'text-rose-400' : 'text-[var(--gold)]'
            }`}
          >
            {elapsedSec}s
          </span>
          {snapshot?.isSuddenDeath ? (
            <small className="text-rose-300">SUDDEN DEATH</small>
          ) : isOverclock ? (
            <small className="inline-flex items-center gap-1 text-[#FFA77F]">
              <Zap size={10} />
              OVERCLOCK
            </small>
          ) : (
            <small className="text-[var(--text-muted)]">/ 30.0s</small>
          )}
        </div>

        {/* Machines Side */}
        <div className="floating-team-meter is-ai">
          <div className="floating-team-row">
            <span className="tabular-nums text-[var(--text-primary)]">{aHpNow}</span>
            <span className="inline-flex items-center gap-1.5 text-[var(--ai-bright)]">
              <span>AI {aiAlive}/{aiUnits.length}</span>
              <FactionEmblemIcon faction="machines" variant="badge_16" size={13} />
            </span>
          </div>
          <div className="floating-hp-track">
            <div
              className="floating-hp-fill ml-auto"
              style={{
                width: `${(aHpNow / aHpMax) * 100}%`,
                backgroundColor: 'var(--ai-bright)',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

interface FloatingBattleDockProps {
  snapshot: BattleSnapshot | null;
  totalTicks: number;
  currentTickIndex: number;
  isPlaying: boolean;
  speed: 1 | 2 | 4;
  isReplayMode: boolean;
  logs: CombatLogEntry[];
  onTogglePlay: () => void;
  onChangeSpeed: (s: 1 | 2 | 4) => void;
  onStepTick: () => void;
  onSkipToResult: () => void;
  onRestartBattle: () => void;
  onScrubTick: (tickIndex: number) => void;
  onExitReplayToResult?: () => void;
}

type LogFilter = 'all' | Team | 'super';

export const FloatingBattleDock: React.FC<FloatingBattleDockProps> = ({
  snapshot,
  totalTicks,
  currentTickIndex,
  isPlaying,
  speed,
  isReplayMode,
  logs,
  onTogglePlay,
  onChangeSpeed,
  onStepTick,
  onSkipToResult,
  onRestartBattle,
  onScrubTick,
  onExitReplayToResult,
}) => {
  const [logOpen, setLogOpen] = useState(false);
  const [logFilter, setLogFilter] = useState<LogFilter>('all');
  const logRef = useRef<HTMLDivElement>(null);

  const currentTick = snapshot?.tick ?? 0;
  const visibleLogs = logs
    .filter((l) => {
      if (l.tick > currentTick) return false;
      if (logFilter === 'all') return true;
      if (logFilter === 'super') return l.type === 'super';
      return l.team === logFilter || l.team === 'system';
    })
    .slice(-50);

  useEffect(() => {
    if (logOpen && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [visibleLogs.length, logOpen]);

  return (
    <div className="tarot-footer-anchor pointer-events-none">
      <div className="floating-battle-dock pointer-events-auto relative">
        {logOpen && (
          <div className="floating-log-popover" role="region" aria-label="Combat Log">
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--border-subtle)]">
              <span className="text-[10px] uppercase text-[var(--gold)]">Combat Log</span>
              <div className="mm-seg-group flex items-center gap-0.5 p-0.5">
                {(['all', 'player', 'ai', 'super'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setLogFilter(f)}
                    aria-pressed={logFilter === f}
                    className="mm-seg-btn px-1.5 py-0.5 text-[8px] uppercase"
                  >
                    {f === 'player' ? 'You' : f}
                  </button>
                ))}
              </div>
            </div>
            <div ref={logRef} className="max-h-40 overflow-y-auto space-y-1.5 text-[9px] tabular-nums">
              {visibleLogs.length === 0 ? (
                <div className="text-[var(--text-muted)] py-3 text-center">No events yet.</div>
              ) : (
                visibleLogs.map((entry, idx) => (
                  <div
                    key={`${entry.tick}_${idx}`}
                    className="leading-relaxed"
                    style={{
                      color:
                        entry.type === 'kill'
                          ? '#FDA4AF'
                          : entry.type === 'super'
                            ? 'var(--gold)'
                            : entry.team === 'player'
                              ? '#BAE6FD'
                              : '#FED7AA',
                    }}
                  >
                    <span className="text-[var(--text-muted)] mr-1.5">
                      {entry.timeSec.toFixed(1)}s
                    </span>
                    {entry.message}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 flex-wrap justify-center">
          <button
            type="button"
            onClick={onTogglePlay}
            className="btn-primary px-3 py-1.5 text-[10px]"
            title="Play / Pause (Space)"
          >
            <PixelUiIcon name={isPlaying ? 'pause' : 'play'} size={12} />
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={onStepTick}
            disabled={isPlaying}
            className="btn-secondary px-2.5 py-1.5 text-[10px]"
            title="Step forward 1 tick"
          >
            <PixelUiIcon name="step" size={12} />
            <span>Step</span>
          </button>

          <div role="group" aria-label="Playback speed" className="mm-seg-group inline-flex p-0.5 gap-0.5">
            {([1, 2, 4] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onChangeSpeed(s)}
                aria-pressed={speed === s}
                className="mm-seg-btn px-2 py-1 text-[9px]"
              >
                {s}x
              </button>
            ))}
          </div>

          {totalTicks > 1 && (
            <div className="flex items-center gap-2 min-w-[120px] sm:min-w-[165px] px-1">
              <input
                type="range"
                min={0}
                max={totalTicks - 1}
                value={currentTickIndex}
                onChange={(e) => onScrubTick(parseInt(e.target.value, 10))}
                aria-label="Battle timeline scrubber"
                className="war-slider"
              />
            </div>
          )}

          <button
            type="button"
            onClick={onRestartBattle}
            className="btn-secondary px-2.5 py-1.5 text-[10px]"
            title="Restart battle"
          >
            <PixelUiIcon name="restart" size={12} />
            <span>Restart</span>
          </button>

          {!isReplayMode ? (
            <button
              type="button"
              onClick={onSkipToResult}
              className="btn-secondary px-2.5 py-1.5 text-[10px]"
              title="Skip straight to Result"
            >
              <PixelUiIcon name="skip" size={12} />
              <span>Skip</span>
            </button>
          ) : (
            onExitReplayToResult && (
              <button
                type="button"
                onClick={onExitReplayToResult}
                className="btn-secondary px-2.5 py-1.5 text-[10px]"
              >
                Summary
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => setLogOpen((o) => !o)}
            aria-pressed={logOpen}
            className="btn-ghost px-2.5 py-1.5 text-[10px]"
            title="Toggle Combat Log"
          >
            <PixelUiIcon name="log" size={12} />
            <span>Log</span>
          </button>
        </div>
      </div>
    </div>
  );
};
