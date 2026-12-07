import React, { useEffect, useRef, useState } from 'react';
import type {
  BattleSnapshot,
  CombatLogEntry,
  Difficulty,
  GamePhase,
  GameSettings,
  Team,
} from '../engine/types';
import {
  EPOCH_BANNER_CORE_W,
  EPOCH_BANNER_H,
  EPOCH_BANNER_W,
  EPOCH_BANNER_BRACKET_W,
  getEpochBannerDataUrl,
  type EpochBannerMode,
} from '../../engine/gameUiEpochBanner';
import { FactionEmblemIcon, FactionRoundNodes } from './ApprovedAssetIcons';
import { EpochHourglass } from './EpochHourglass';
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
  phase: GamePhase;
  epoch: number;
  year: number;
  playerWins: number;
  aiWins: number;
  effectiveDifficulty: Difficulty;
  sandRatio?: number;
  battleElapsedMs?: number;
  isSuddenDeath?: boolean;
}

export function formatBattleCountdown(battleElapsedMs: number): {
  text: string;
  isDecimal: boolean;
  isZero: boolean;
} {
  const remainingMs = Math.max(0, 30000 - Math.max(0, battleElapsedMs));
  if (remainingMs === 0) {
    return { text: '00', isDecimal: false, isZero: true };
  }
  if (remainingMs <= 10000) {
    const tenths = Math.max(1, Math.ceil(remainingMs / 100));
    return {
      text: (tenths / 10).toFixed(1),
      isDecimal: true,
      isZero: false,
    };
  }
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  return {
    text: String(remainingSeconds).padStart(2, '0'),
    isDecimal: false,
    isZero: false,
  };
}

export const TopCenterEpochHud: React.FC<TopCenterEpochHudProps> = ({
  phase,
  epoch,
  year,
  playerWins,
  aiWins,
  effectiveDifficulty,
  sandRatio = 1,
  battleElapsedMs = 0,
  isSuddenDeath = false,
}) => {
  const [isShattering, setIsShattering] = useState(false);
  const isBattle = phase === 'BATTLE';
  const countdown = formatBattleCountdown(battleElapsedMs);
  const countdownText = countdown.text;
  const battleSuddenDeath = isBattle && (isSuddenDeath || countdown.isZero);

  useEffect(() => {
    if (!isBattle || !battleSuddenDeath) {
      setIsShattering(false);
    }
  }, [isBattle, battleSuddenDeath]);

  const bannerMode: EpochBannerMode = !isBattle
    ? 'normal'
    : isShattering
      ? 'shatter'
      : battleSuddenDeath
        ? 'sudden_death'
        : 'normal';

  const bannerSrc = getEpochBannerDataUrl(bannerMode);

  return (
    <div className="top-center-epoch-anchor pointer-events-none">
      <div
        className="top-center-epoch-hud pointer-events-auto"
        data-tutorial-target="phase-stepper"
        data-phase={phase}
        title={`Epoch ${epoch} · Year ${year}/5 · First to 3 Year wins claims the Epoch · AI Difficulty: ${effectiveDifficulty}`}
      >
        {/* Left Wing: Humanity Round-Win Gold Sun-Ray Container + 64x64 Humanity Crest */}
        <div className="epoch-faction-side is-humanity">
          <div className="epoch-crest-orbit is-humanity">
            <div className="epoch-round-nodes-wing is-humanity">
              <FactionRoundNodes faction="humanity" wins={playerWins} height={64} />
            </div>
            <div className="epoch-crest-wrap">
              <FactionEmblemIcon
                faction="humanity"
                variant="badge_64"
                size={64}
                decorative={false}
                label="Humanity Crest"
              />
            </div>
          </div>
        </div>

        {/* Center Plaque: Custom 140px Split-Theme Pixel Banner with Crest Connector Brackets */}
        <div
          className={`epoch-center-plaque ${
            battleSuddenDeath ? 'is-sudden-death' : ''
          } ${isShattering ? 'is-shattering' : ''}`.trim()}
          style={{ width: EPOCH_BANNER_CORE_W, height: EPOCH_BANNER_H }}
        >
          {bannerSrc && (
            <img
              src={bannerSrc}
              alt=""
              aria-hidden="true"
              width={EPOCH_BANNER_W}
              height={EPOCH_BANNER_H}
              draggable={false}
              className="epoch-banner-sprite"
              style={{
                left: -EPOCH_BANNER_BRACKET_W,
                width: EPOCH_BANNER_W,
                height: EPOCH_BANNER_H,
                imageRendering: 'pixelated',
              }}
            />
          )}

          {!isBattle ? (
            <div className="epoch-banner-content is-prep">
              <span className="epoch-title-label">EPOCH {epoch}</span>
              <span className="epoch-year-label tabular-nums">Year {year}/5</span>
            </div>
          ) : (
            <div className={`epoch-banner-content is-battle ${battleSuddenDeath ? 'is-sudden-death' : ''}`}>
              <EpochHourglass
                key={`battle-hg-${epoch}-${year}`}
                sandRatio={sandRatio}
                isSuddenDeath={battleSuddenDeath}
                size={32}
                nativeSize={32}
                onShatterActiveChange={setIsShattering}
              />
              <div className="epoch-battle-timer-col">
                {battleSuddenDeath ? (
                  <span className="epoch-sudden-death-label" role="status">
                    <span>SUDDEN</span>
                    <span>DEATH</span>
                  </span>
                ) : (
                  <span
                    className={`epoch-countdown-value tabular-nums ${
                      countdown.isDecimal ? 'is-decimal' : ''
                    } ${Math.max(0, 30000 - battleElapsedMs) <= 5000 ? 'is-urgent' : ''}`.trim()}
                    aria-label={`${countdownText} seconds remaining`}
                  >
                    {countdownText}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Wing: 64x64 Machines Crest + Machines Round-Win Spiked Black Container */}
        <div className="epoch-faction-side is-machines">
          <div className="epoch-crest-orbit is-machines">
            <div className="epoch-crest-wrap">
              <FactionEmblemIcon
                faction="machines"
                variant="badge_64"
                size={64}
                decorative={false}
                label="Machines Crest"
              />
            </div>
            <div className="epoch-round-nodes-wing is-machines">
              <FactionRoundNodes faction="machines" wins={aiWins} height={64} />
            </div>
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
                          ? '#E08684'
                          : entry.type === 'super'
                            ? 'var(--fi-human-gold-bright)'
                            : entry.team === 'player'
                              ? 'var(--fi-text-primary)'
                              : 'var(--fi-machine-cyan)',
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
