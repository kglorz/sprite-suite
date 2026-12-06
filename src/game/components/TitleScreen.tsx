import React, { useEffect, useState } from 'react';
import { BookOpen, Play, RotateCcw, Settings } from 'lucide-react';
import { CampaignState, Difficulty } from '../engine/types';
import { FactionEmblemIcon } from './ApprovedAssetIcons';
import { CampfireTitleScene } from './CampfireTitleScene';

interface TitleScreenProps {
  savedCampaign: CampaignState | null;
  colorBlindMode: boolean;
  difficulty: Difficulty;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onChangeDifficulty: (difficulty: Difficulty) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedCampaign,
  difficulty,
  onNewGame,
  onContinue,
  onOpenSettings,
  onOpenHelp,
  onChangeDifficulty,
}) => {
  const [setupOpen, setSetupOpen] = useState(false);

  useEffect(() => {
    if (!setupOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSetupOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setupOpen]);

  return (
    <div
      className="title-screen h-full min-h-full w-full flex flex-col relative overflow-hidden text-[var(--text-primary)]"
      aria-label="Magic and Machines main menu"
    >
      {/* Full dynamic pixel-art scene occupying the canvas & anchored right-majority */}
      <div className="title-scene-backdrop absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <CampfireTitleScene interactive={!setupOpen} />
        <div
          className={`title-scene-scrim ${setupOpen ? 'is-dimmed' : ''}`}
          aria-hidden="true"
        />
      </div>

      {setupOpen ? (
        <main className="setup-main relative z-10 flex-1 w-full max-w-[1060px] mx-auto px-6 py-8 flex flex-col justify-center">
          <div className="mb-5">
            <h1 className="pixel-title text-3xl sm:text-4xl text-[var(--gold)]">Game setup</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Choose the Machine difficulty and start a run.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-[0.95fr_1.25fr] gap-4">
            <section className="setup-card setup-card-new p-5 flex flex-col">
              <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-widest text-[var(--gold)]">
                <FactionEmblemIcon faction="humanity" variant="badge_16" size={14} />
                <span>01. New campaign</span>
              </div>
              <h2 className="font-display text-2xl mt-3">New Game</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
                Start at Epoch 01, Year 01. The Machines begin with no memory of your formations.
              </p>
              <div className="border-t border-[var(--border-subtle)] mt-5 pt-4">
                <div className="font-mono text-[9px] uppercase tracking-widest text-[var(--text-muted)] mb-2">
                  Difficulty
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['easy', 'normal', 'hard'] as Difficulty[]).map((option) => (
                    <button
                      key={option}
                      onClick={() => onChangeDifficulty(option)}
                      aria-pressed={difficulty === option}
                      className={`difficulty-choice ${difficulty === option ? 'is-selected' : ''}`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-[var(--text-muted)] mt-2">
                  {difficulty === 'easy'
                    ? 'Forgiving Valor rewards and gentler AI search.'
                    : difficulty === 'hard'
                    ? 'Tighter Valor economy and deeper AI search.'
                    : 'Standard Valor rewards and AI search depth.'}
                </p>
              </div>
              <button onClick={onNewGame} className="btn-primary w-full mt-5 py-2.5 text-xs">
                Start new campaign <Play className="w-3.5 h-3.5" />
              </button>
            </section>
            <section className="setup-card p-5 flex flex-col">
              <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-widest text-[var(--player-bright)]">
                <FactionEmblemIcon faction="machines" variant="badge_16" size={14} />
                <span>02. Save slot</span>
              </div>
              <h2 className="font-display text-xl mt-3">Continue</h2>
              {savedCampaign ? (
                <button
                  onClick={onContinue}
                  className="save-slot-row mt-3 flex items-center justify-between gap-3 p-3 text-left"
                >
                  <span>
                    <strong className="block font-display text-sm">
                      Epoch {String(savedCampaign.epoch).padStart(2, '0')} · Year{' '}
                      {String(savedCampaign.year).padStart(2, '0')}
                    </strong>
                    <span className="block text-[10px] text-[var(--text-secondary)] mt-1">
                      {savedCampaign.playerWins} wins · {savedCampaign.aiWins} losses
                    </span>
                  </span>
                  <Play className="w-4 h-4 text-[var(--gold)]" />
                </button>
              ) : (
                <div className="save-slot-row mt-3 flex-1 min-h-[150px] flex items-center justify-center text-center text-xs text-[var(--text-muted)]">
                  No saved campaigns yet.
                  <br />
                  Your campaign will appear here after its first battle.
                </div>
              )}
              <div className="text-[10px] text-[var(--text-muted)] mt-3">
                Local campaign data is saved automatically.
              </div>
            </section>
          </div>
          <button
            className="btn-ghost self-start mt-4 px-2 py-1 text-[10px] font-mono uppercase tracking-widest"
            onClick={() => setSetupOpen(false)}
          >
            Esc&nbsp;&nbsp;Back to menu
          </button>
        </main>
      ) : (
        <main className="title-main relative z-10 flex-1 min-h-0 flex items-center pointer-events-none">
          <section className="title-menu pointer-events-auto flex flex-col justify-center px-8 py-10 sm:px-12 lg:px-16 max-w-[540px]">
            <h1 className="pixel-title title-masthead select-none">
              <span className="block text-[var(--gold)]">MAGIC&amp;</span>
              <span className="block text-[var(--player-bright)]">MACHINES</span>
            </h1>

            <nav aria-label="Main menu" className="title-menu-actions flex flex-col gap-2.5 mt-8 w-full max-w-[270px]">
              {savedCampaign && (
                <button
                  onClick={onContinue}
                  className="btn-primary justify-between px-5 py-3 text-sm"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Play className="w-4 h-4 shrink-0" />
                    Continue campaign
                  </span>
                  <span className="font-mono text-[10px] opacity-80">
                    E{savedCampaign.epoch}·Y{savedCampaign.year}
                  </span>
                </button>
              )}
              <button
                onClick={() => setSetupOpen(true)}
                className={`${savedCampaign ? 'btn-secondary' : 'btn-primary'} justify-start gap-2.5 px-5 py-3 text-sm`}
              >
                {savedCampaign ? <RotateCcw className="w-4 h-4 shrink-0" /> : <Play className="w-4 h-4 shrink-0" />}
                Play
              </button>
              <button onClick={onOpenHelp} className="btn-secondary justify-start gap-2.5 px-5 py-3 text-sm">
                <BookOpen className="w-4 h-4 shrink-0" /> How to play
              </button>
              <button onClick={onOpenSettings} className="btn-secondary justify-start gap-2.5 px-5 py-3 text-sm">
                <Settings className="w-4 h-4 shrink-0" /> Settings
              </button>
            </nav>
          </section>
        </main>
      )}
    </div>
  );
};
