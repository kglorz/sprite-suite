import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Play, RotateCcw, Settings } from 'lucide-react';
import { CampaignState, Difficulty } from '../engine/types';
import { FactionEmblemIcon } from './ApprovedAssetIcons';
import { CampfireTitleScene } from './CampfireTitleScene';

type MastheadSplashKind = 'tip' | 'lore' | 'funny' | 'eerie';

interface MastheadSplash {
  text: string;
  kind: MastheadSplashKind;
}

const MASTHEAD_SPLASHES: MastheadSplash[] = [
  // Genuine tips
  { text: 'Recalling refunds 100% Valor!', kind: 'tip' },
  { text: 'Lose a Year? Gain +3 Valor!', kind: 'tip' },
  { text: 'Tier 2 upgrades Passives!', kind: 'tip' },
  { text: 'Tier 3 powers up Supers!', kind: 'tip' },
  { text: 'Year 5: Singularity Overclock!', kind: 'tip' },
  { text: 'Flank backliners with Assassins!', kind: 'tip' },
  { text: 'Right-click a hex unit to recall!', kind: 'tip' },
  { text: 'Tanks gain Mana taking damage!', kind: 'tip' },
  { text: 'Check Last Year’s Enemy before Ready!', kind: 'tip' },
  // Lore bits
  { text: 'Born at the Time Portal crash!', kind: 'lore' },
  { text: 'Defenders of the Central Plains!', kind: 'lore' },
  { text: 'Ice and Fire meet at the Tower!', kind: 'lore' },
  { text: 'Beware the Southern Desert Guild!', kind: 'lore' },
  { text: 'Scouts of the Western Deep Forest!', kind: 'lore' },
  { text: 'First to 3 Years claims the Epoch!', kind: 'lore' },
  { text: 'Every Epoch trains the Machines!', kind: 'lore' },
  { text: 'One brief truce by the fire...', kind: 'lore' },
  // Funny
  { text: 'Don’t drop your marshmallow!', kind: 'funny' },
  { text: 'Hover heroes at your own risk!', kind: 'funny' },
  { text: 'Goblin-approved stealth tactics!', kind: 'funny' },
  { text: 'Broomsticks fly solo sometimes!', kind: 'funny' },
  { text: 'Still warmer than Northern Peaks!', kind: 'funny' },
  { text: 'Keep Lex away from the snacks!', kind: 'funny' },
  { text: '99% hex-based, 100% tactical!', kind: 'funny' },
  { text: 'Do machines dream of electric sparks?', kind: 'funny' },
  { text: 'Press Space to panic slower!', kind: 'funny' },
  // Eerie & mysterious
  { text: 'H.I.M. is always watching!', kind: 'eerie' },
  { text: 'Look closely at the full moon...', kind: 'eerie' },
  { text: 'Something stirs in the treeline!', kind: 'eerie' },
  { text: 'It remembers your last formation.', kind: 'eerie' },
  { text: 'Every defeat teaches H.I.M. more.', kind: 'eerie' },
  { text: 'Who tore open the sky rift?', kind: 'eerie' },
  { text: 'They never blink in the dark.', kind: 'eerie' },
  { text: 'The infection spreads from the south...', kind: 'eerie' },
  { text: 'Not all lights are fireflies.', kind: 'eerie' },
];

function createShuffledDeck(): number[] {
  const indices = MASTHEAD_SPLASHES.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices;
}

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
  const deckRef = useRef<number[]>(createShuffledDeck());
  const firstShowRef = useRef(true);
  const magicTextRef = useRef<SVGTextElement | null>(null);
  const [ampX, setAmpX] = useState(244);
  const [activeSplash, setActiveSplash] = useState<MastheadSplash | null>(null);
  const [splashSeq, setSplashSeq] = useState(0);
  const [splashFading, setSplashFading] = useState(false);

  useLayoutEffect(() => {
    if (setupOpen) return;
    let cancelled = false;
    const syncAmpPosition = () => {
      if (cancelled || !magicTextRef.current) return;
      const magicWidth = magicTextRef.current.getComputedTextLength();
      if (magicWidth > 40) {
        setAmpX(Math.round(4 + magicWidth + 8));
      }
    };
    syncAmpPosition();
    document.fonts?.ready.then(syncAmpPosition).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [setupOpen]);

  const pickNextSplash = useCallback((): MastheadSplash => {
    if (deckRef.current.length === 0) {
      deckRef.current = createShuffledDeck();
    }
    const idx = deckRef.current.pop() ?? 0;
    return MASTHEAD_SPLASHES[idx];
  }, []);

  useEffect(() => {
    if (setupOpen) {
      setActiveSplash(null);
      setSplashFading(false);
      firstShowRef.current = true;
      return;
    }

    let cancelled = false;
    let tOuter = 0;
    let tFade = 0;

    if (!activeSplash) {
      const delayMs = firstShowRef.current ? 450 : 4200 + Math.floor(Math.random() * 3400);
      firstShowRef.current = false;
      tOuter = window.setTimeout(() => {
        if (cancelled) return;
        setSplashFading(false);
        setActiveSplash(pickNextSplash());
        setSplashSeq((s) => s + 1);
      }, delayMs);
    } else {
      const showMs = 6800 + Math.floor(Math.random() * 1800);
      tOuter = window.setTimeout(() => {
        if (cancelled) return;
        setSplashFading(true);
        tFade = window.setTimeout(() => {
          if (cancelled) return;
          setActiveSplash(null);
          setSplashFading(false);
          setSplashSeq((s) => s + 1);
        }, 260);
      }, showMs);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(tOuter);
      window.clearTimeout(tFade);
    };
  }, [setupOpen, splashSeq, activeSplash, pickNextSplash]);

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
          <section className="title-menu pointer-events-auto flex flex-col justify-center px-8 pt-3 pb-12 sm:px-12 lg:px-16 max-w-[600px]">
            <div className="title-masthead-wrap relative inline-block w-fit -mt-8 sm:-mt-12">
              <h1 className="select-none m-0">
                <span className="sr-only">MAGIC &amp; MACHINES</span>
                <svg
                  viewBox="0 0 304 120"
                  aria-hidden="true"
                  className="title-masthead-svg block w-[min(84vw,360px)] h-auto overflow-visible"
                >
                  <defs>
                    <linearGradient id="mm-magic-gold" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fff4ce" />
                      <stop offset="48%" stopColor="#f4c98f" />
                      <stop offset="100%" stopColor="#c88946" />
                    </linearGradient>

                    <linearGradient id="mm-amp-neutral" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#faf7f2" />
                      <stop offset="52%" stopColor="#d1cadb" />
                      <stop offset="100%" stopColor="#8d849c" />
                    </linearGradient>

                    <linearGradient id="mm-machines-steel" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ebfcff" />
                      <stop offset="46%" stopColor="#a9d7e2" />
                      <stop offset="100%" stopColor="#568c9e" />
                    </linearGradient>

                    {/* Carved glowing arcane runes etched across the Jacquard 24 MAGIC glyphs */}
                    <pattern id="mm-magic-runes" width="44" height="36" patternUnits="userSpaceOnUse">
                      <g stroke="#6b380f" strokeWidth="2.0" fill="none" strokeLinecap="square" strokeLinejoin="miter" transform="translate(1,1)">
                        <path d="M8 5 L8 19 M4 9 L8 14 L12 9" />
                        <path d="M21 4 L21 18 M21 7 L26 10 L21 13 L26 17" />
                        <path d="M33 8 L37 4 L41 8 L37 12 Z M34 13 L40 18 M40 13 L34 18" />
                        <path d="M5 23 L11 23 L7 28 L12 28 L8 33" />
                        <path d="M19 22 L25 27 L19 33 M25 22 L19 27" />
                        <path d="M35 23 L35 33 M31 27 L35 22 L39 27" />
                      </g>
                      <g stroke="#fff6d1" strokeWidth="1.2" fill="none" strokeLinecap="square" strokeLinejoin="miter">
                        <path d="M8 5 L8 19 M4 9 L8 14 L12 9" />
                        <path d="M21 4 L21 18 M21 7 L26 10 L21 13 L26 17" />
                        <path d="M33 8 L37 4 L41 8 L37 12 Z M34 13 L40 18 M40 13 L34 18" />
                        <path d="M5 23 L11 23 L7 28 L12 28 L8 33" />
                        <path d="M19 22 L25 27 L19 33 M25 22 L19 27" />
                        <path d="M35 23 L35 33 M31 27 L35 22 L39 27" />
                      </g>
                      <circle cx="8" cy="5" r="1.05" fill="#fef08a" />
                      <circle cx="37" cy="8" r="1.0" fill="#fffbe6" />
                      <circle cx="22" cy="27" r="1.0" fill="#fef08a" />
                    </pattern>

                    {/* PCB circuits, pixel panel seams, and metal bolts on the robotic pixel MACHINES glyphs */}
                    <pattern id="mm-machines-circuits" width="48" height="36" patternUnits="userSpaceOnUse">
                      <line x1="0" y1="18" x2="48" y2="18" stroke="rgba(18, 40, 50, 0.5)" strokeWidth="1.1" />
                      <line x1="24" y1="0" x2="24" y2="36" stroke="rgba(18, 40, 50, 0.35)" strokeWidth="1" />

                      <g stroke="#1b3c48" strokeWidth="2.1" fill="none" strokeLinecap="square">
                        <path d="M2 8 L14 8 L18 12 L29 12 L34 7 L46 7" />
                        <path d="M4 27 L12 27 L17 22 L31 22 L36 27 L45 27" />
                        <path d="M23 2 L23 12 M39 14 L39 27" />
                      </g>
                      <g stroke="#e0fcff" strokeWidth="0.95" fill="none" strokeLinecap="square">
                        <path d="M2 8 L14 8 L18 12 L29 12 L34 7 L46 7" />
                        <path d="M4 27 L12 27 L17 22 L31 22 L36 27 L45 27" />
                        <path d="M23 2 L23 12 M39 14 L39 27" />
                      </g>

                      <circle cx="14" cy="8" r="1.9" fill="#132b36" />
                      <circle cx="14" cy="8" r="1.0" fill="#e6fcff" />
                      <circle cx="29" cy="12" r="1.9" fill="#132b36" />
                      <circle cx="29" cy="12" r="1.0" fill="#7ee8fa" />
                      <circle cx="17" cy="22" r="1.9" fill="#132b36" />
                      <circle cx="17" cy="22" r="1.0" fill="#e6fcff" />

                      {[
                        [7, 15],
                        [39, 14],
                        [19, 31],
                        [34, 9],
                        [9, 31],
                        [43, 30],
                      ].map(([bx, by], idx) => (
                        <g key={idx}>
                          <circle cx={bx} cy={by} r="2.7" fill="#13252f" />
                          <circle cx={bx} cy={by} r="1.85" fill="#d3f5fc" />
                          <circle cx={bx - 0.4} cy={by - 0.4} r="0.7" fill="#ffffff" />
                          <line
                            x1={bx - 1.1}
                            y1={by - 0.75}
                            x2={bx + 1.1}
                            y2={by + 0.75}
                            stroke="#1c3947"
                            strokeWidth="0.85"
                          />
                        </g>
                      ))}
                    </pattern>

                    <clipPath id="mm-magic-clip">
                      <text
                        x="4"
                        y="64"
                        fontFamily="'Jacquard 24', serif"
                        fontSize="88"
                        letterSpacing="-2"
                      >
                        MAGIC
                      </text>
                    </clipPath>

                    <clipPath id="mm-machines-clip">
                      <text
                        x="4"
                        y="112"
                        fontFamily="'Silkscreen', monospace"
                        fontWeight="700"
                        fontSize="54"
                        letterSpacing="-3"
                      >
                        MACHINES
                      </text>
                    </clipPath>
                  </defs>

                  {/* Line 1: MAGIC in Jacquard 24 with carved runes */}
                  <text
                    x="7"
                    y="68"
                    fill="#07050e"
                    fontFamily="'Jacquard 24', serif"
                    fontSize="88"
                    letterSpacing="-2"
                  >
                    MAGIC
                  </text>
                  <text
                    ref={magicTextRef}
                    x="4"
                    y="64"
                    fill="url(#mm-magic-gold)"
                    stroke="#1b1830"
                    strokeWidth="4.5"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    fontFamily="'Jacquard 24', serif"
                    fontSize="88"
                    letterSpacing="-2"
                  >
                    MAGIC
                  </text>
                  <rect
                    x="-4"
                    y="0"
                    width="390"
                    height="74"
                    fill="url(#mm-magic-runes)"
                    clipPath="url(#mm-magic-clip)"
                    opacity="0.92"
                  />

                  {/* Neutral pixel ampersand bridging MAGIC and MACHINES */}
                  <text
                    x={ampX + 3}
                    y="70"
                    fill="#07050e"
                    fontFamily="'Pixelify Sans', sans-serif"
                    fontWeight="700"
                    fontSize="50"
                  >
                    &amp;
                  </text>
                  <text
                    x={ampX}
                    y="67"
                    fill="url(#mm-amp-neutral)"
                    stroke="#1b1830"
                    strokeWidth="4"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    fontFamily="'Pixelify Sans', sans-serif"
                    fontWeight="700"
                    fontSize="50"
                  >
                    &amp;
                  </text>

                  {/* Line 2: MACHINES in robotic pixel Silkscreen with circuits and bolts */}
                  <text
                    x="7"
                    y="116"
                    fill="#07050e"
                    fontFamily="'Silkscreen', monospace"
                    fontWeight="700"
                    fontSize="54"
                    letterSpacing="-3"
                  >
                    MACHINES
                  </text>
                  <text
                    x="4"
                    y="112"
                    fill="url(#mm-machines-steel)"
                    stroke="#13242e"
                    strokeWidth="4.2"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    fontFamily="'Silkscreen', monospace"
                    fontWeight="700"
                    fontSize="54"
                    letterSpacing="-3"
                  >
                    MACHINES
                  </text>
                  <rect
                    x="-4"
                    y="66"
                    width="390"
                    height="58"
                    fill="url(#mm-machines-circuits)"
                    clipPath="url(#mm-machines-clip)"
                    opacity="0.9"
                  />
                </svg>
              </h1>
              {activeSplash && (
                <button
                  key={splashSeq}
                  type="button"
                  onClick={() => {
                    setSplashFading(false);
                    setActiveSplash(pickNextSplash());
                    setSplashSeq((s) => s + 1);
                  }}
                  title="Click for another splash"
                  className={`title-splash ${activeSplash.kind === 'eerie' ? 'is-eerie' : ''} ${splashFading ? 'is-fading' : ''}`}
                >
                  {activeSplash.text}
                </button>
              )}
            </div>

            <nav aria-label="Main menu" className="title-menu-actions flex flex-col gap-2.5 mt-12 sm:mt-14 w-full max-w-[340px]">
              {savedCampaign && (
                <button
                  onClick={onContinue}
                  className="btn-primary justify-between px-4 py-3 text-[11px]"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Play className="w-3.5 h-3.5 shrink-0" />
                    Continue campaign
                  </span>
                  <span className="font-mono text-[9px] opacity-80">
                    E{savedCampaign.epoch}·Y{savedCampaign.year}
                  </span>
                </button>
              )}
              <button
                onClick={() => setSetupOpen(true)}
                className={`${savedCampaign ? 'btn-secondary' : 'btn-primary'} justify-start gap-2.5 px-4 py-3 text-[11px]`}
              >
                {savedCampaign ? <RotateCcw className="w-3.5 h-3.5 shrink-0" /> : <Play className="w-3.5 h-3.5 shrink-0" />}
                Play
              </button>
              <button onClick={onOpenHelp} className="btn-secondary justify-start gap-2.5 px-4 py-3 text-[11px]">
                <BookOpen className="w-3.5 h-3.5 shrink-0" /> How to play
              </button>
              <button onClick={onOpenSettings} className="btn-secondary justify-start gap-2.5 px-4 py-3 text-[11px]">
                <Settings className="w-3.5 h-3.5 shrink-0" /> Settings
              </button>
            </nav>
          </section>
        </main>
      )}
    </div>
  );
};
