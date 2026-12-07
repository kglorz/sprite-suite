import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Download, Trash2, Upload } from 'lucide-react';
import { CLASS_DEFS, getTierDisplayName, TIER_BONUSES, UNIT_CLASS_IDS } from '../engine/classes';
import { BATTLEFIELD_CONFIG, GRID_COLS, GRID_ROWS } from '../engine/hex';
import { BalanceStats, Difficulty, GameSettings } from '../engine/types';
import {
  ApprovedCloseButton,
  ApprovedSynergyIcon,
  ApprovedUiIcon,
  FactionEmblemIcon,
  HimCrestIcon,
  TierRankIcon,
} from './ApprovedAssetIcons';
import { UnitPortrait } from './UnitPortrait';

interface SettingsModalProps {
  open: boolean;
  settings: GameSettings;
  effectiveDifficulty: Difficulty;
  antiFrustrationActive: boolean;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onExportSave: () => void;
  onImportSave: (json: string) => void;
  onResetSave: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  effectiveDifficulty,
  antiFrustrationActive,
  onClose,
  onUpdateSettings,
  onExportSave,
  onImportSave,
  onResetSave,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-[#080A0D]/85 flex items-center justify-center p-4"
      style={{ zIndex: 'var(--z-modal)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg modal-panel p-5 space-y-5 max-h-[90vh] overflow-y-auto animate-modal">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <h2
            id="settings-modal-title"
            className="font-display text-lg font-bold tracking-wider uppercase text-[var(--text-primary)]"
          >
            Settings &amp; Save Data
          </h2>
          <ApprovedCloseButton onClick={onClose} label="Close Settings" />
        </div>

        {/* Difficulty */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-primary)]">AI Difficulty</span>
            {antiFrustrationActive && (
              <span className="text-xs font-mono text-[var(--ai-bright)]">
                Adaptive Assist active (effective: {effectiveDifficulty})
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['easy', 'normal', 'hard'] as const).map((d) => {
              const active = settings.difficulty === d;
              return (
                <button
                  key={d}
                  onClick={() => onUpdateSettings({ difficulty: d })}
                  aria-pressed={active}
                  className={`${active ? 'btn-primary' : 'btn-secondary'} px-3 py-2 text-xs capitalize`}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            Easy: small GA (K=1), no PSO. Normal: 20 pop × 10 gens (K=3), Dual-PSO. Hard: 28 pop ×
            14 gens (K=5), Dual-PSO. After 3 consecutive Year losses, the AI steps down one tier.
          </p>
        </div>

        {/* Playback Speed */}
        <div className="space-y-2">
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Default Battle Speed
          </span>
          <div className="grid grid-cols-3 gap-2">
            {([1, 2, 4] as const).map((spd) => {
              const active = settings.animationSpeed === spd;
              return (
                <button
                  key={spd}
                  onClick={() => onUpdateSettings({ animationSpeed: spd })}
                  aria-pressed={active}
                  className={`${active ? 'btn-primary' : 'btn-secondary'} px-3 py-1.5 text-xs`}
                >
                  {spd}x
                </button>
              );
            })}
          </div>
        </div>

        {/* Toggles */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
          {(
            [
              { key: 'colorBlindMode', label: 'Color-blind-friendly palette (Okabe-Ito)' },
              { key: 'showDamageNumbers', label: 'Show floating damage & crit numbers' },
              { key: 'showCoordinates', label: 'Show axial (q, r) coordinates on hexes' },
              { key: 'showRangeOverlay', label: 'Show attack range overlay for hovered/selected unit' },
              { key: 'showFacingArcs', label: 'Show front (4-hex) & rear (2-hex) arcs' },
              { key: 'soundEnabled', label: 'Synthesized UI audio cues' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between gap-3 py-1 text-xs text-[var(--text-primary)] cursor-pointer"
            >
              <span>{item.label}</span>
              <input
                type="checkbox"
                checked={settings[item.key]}
                onChange={(e) => onUpdateSettings({ [item.key]: e.target.checked })}
                className="w-4 h-4 accent-[#B18A50] cursor-pointer"
              />
            </label>
          ))}
        </div>

        {/* Save Data Management */}
        <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
          <div className="text-xs font-semibold text-[var(--text-primary)]">
            Save Data (localStorage)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={onExportSave} className="btn-secondary px-3 py-1.5 text-xs">
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>

            <button
              onClick={() => fileRef.current?.click()}
              className="btn-secondary px-3 py-1.5 text-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              Import JSON
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    onImportSave(reader.result);
                  }
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />

            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="btn-danger px-3 py-1.5 text-xs ml-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset Save
              </button>
            ) : (
              <button
                onClick={() => {
                  setConfirmReset(false);
                  onResetSave();
                }}
                className="btn-danger px-3 py-1.5 text-xs ml-auto"
              >
                Confirm Reset
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface BalanceReportModalProps {
  open: boolean;
  stats: BalanceStats;
  colorBlindMode: boolean;
  onClose: () => void;
}

export const BalanceReportModal: React.FC<BalanceReportModalProps> = ({
  open,
  stats,
  colorBlindMode,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const totalAppearances = Math.max(
    1,
    UNIT_CLASS_IDS.reduce((s, c) => s + stats.classTopAppearanceCounts[c], 0)
  );

  return (
    <div
      className="fixed inset-0 bg-[#080A0D]/85 flex items-center justify-center p-4"
      style={{ zIndex: 'var(--z-modal)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="balance-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl him-panel p-5 space-y-4 max-h-[90vh] overflow-y-auto animate-modal">
        <div className="flex items-center justify-between border-b border-[var(--fi-machine-teal)] pb-3">
          <div>
            <h2
              id="balance-modal-title"
              className="font-display text-lg font-bold tracking-wider uppercase text-[var(--fi-machine-cyan)]"
            >
              Balance Report · Dev Telemetry
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Aggregated across GA finalist picks ({stats.totalAiCandidatesEvaluated} picks) and
              completed Years
            </p>
          </div>
          <ApprovedCloseButton onClick={onClose} label="Close Balance Report" />
        </div>

        <div className="him-subcard overflow-x-auto">
          <table className="w-full text-xs text-left tabular-nums">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-2.5 px-3">Class (Player / AI)</th>
                <th className="py-2.5 px-3">Slot</th>
                <th className="py-2.5 px-3">Top GA Share</th>
                <th className="py-2.5 px-3">Match Win Rate</th>
                <th className="py-2.5 px-3 text-right">Avg Tier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
              {UNIT_CLASS_IDS.map((cls) => {
                const def = CLASS_DEFS[cls];
                const gaPct =
                  stats.totalAiCandidatesEvaluated > 0
                    ? Math.round((stats.classTopAppearanceCounts[cls] / totalAppearances) * 100)
                    : null;
                const matches = stats.classMatches[cls];
                const winPct = matches > 0 ? Math.round((stats.classWins[cls] / matches) * 100) : null;
                const deployCount = stats.classDeployCount[cls];
                const avgTier =
                  deployCount > 0 ? (stats.classTierSum[cls] / deployCount).toFixed(2) : '—';

                return (
                  <tr key={cls} className="text-[var(--text-primary)]">
                    <td className="py-2.5 px-3 font-sans">
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 shrink-0">
                          <UnitPortrait
                            classId={cls}
                            team="player"
                            variant="icon"
                            size={22}
                            colorBlindMode={colorBlindMode}
                          />
                          <UnitPortrait
                            classId={cls}
                            team="ai"
                            variant="icon"
                            size={22}
                            colorBlindMode={colorBlindMode}
                          />
                        </div>
                        <span className="font-medium" title={[def.basicAttackName.ai, def.passiveName.ai, def.superName.ai].join(' · ')}>
                          {def.playerName} / {def.aiName}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[var(--text-secondary)]">{def.space}</td>
                    <td className="py-2.5 px-3">
                      {gaPct !== null ? (
                        <div className="space-y-1 min-w-[110px]">
                          <div className="text-[var(--fi-him-red)]">
                            {gaPct}% ({stats.classTopAppearanceCounts[cls]})
                          </div>
                          <div className="w-full h-1.5 bg-[#101216] border border-[var(--fi-border-standard)] overflow-hidden">
                            <div
                              className="h-full"
                              style={{ width: `${gaPct}%`, backgroundColor: 'var(--fi-him-red)' }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {winPct !== null ? (
                        <div className="space-y-1 min-w-[110px]">
                          <div className="text-[var(--fi-machine-cyan)]">
                            {winPct}% ({matches})
                          </div>
                          <div className="w-full h-1.5 bg-[#101216] border border-[var(--fi-border-standard)] overflow-hidden">
                            <div
                              className="h-full"
                              style={{
                                width: `${winPct}%`,
                                backgroundColor: 'var(--fi-machine-cyan)',
                              }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[var(--gold)] font-semibold">
                      {avgTier}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  onStartTutorial: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ open, onClose, onStartTutorial }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-[#080A0D]/85 flex items-center justify-center p-4"
      style={{ zIndex: 'var(--z-modal)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl modal-panel p-5 space-y-4 max-h-[90vh] overflow-y-auto animate-modal">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <h2
            id="help-modal-title"
            className="font-display text-lg font-bold tracking-wider uppercase text-[var(--text-primary)]"
          >
            How to Play &amp; Shortcuts
          </h2>
          <ApprovedCloseButton onClick={onClose} label="Close Help" />
        </div>

        <div className="space-y-3 text-xs text-[var(--text-secondary)] leading-relaxed">
          <details className="war-subpanel p-3 space-y-2">
            <summary className="font-semibold text-[var(--text-primary)] cursor-pointer">Unit Codex</summary>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono text-[var(--text-secondary)]">
              {([1, 2, 3] as const).map((tier) => (
                <span key={tier} className="inline-flex items-center gap-1">
                  <TierRankIcon faction="humanity" tier={tier} size={14} />
                  <span>{TIER_BONUSES[tier].label.player}</span>
                  <span>/</span>
                  <TierRankIcon faction="machines" tier={tier} size={14} />
                  <span>{TIER_BONUSES[tier].label.ai}</span>
                </span>
              ))}
            </div>
            {(['player', 'ai'] as const).map((team) => {
              const faction = team === 'player' ? 'humanity' : 'machines';
              const isHuman = team === 'player';
              return (
              <section
                key={team}
                className={`space-y-2 p-2.5 ${isHuman ? 'panel-humanity' : 'panel-machines'}`}
              >
                <h3
                  className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider"
                  style={{
                    color: isHuman ? 'var(--fi-human-gold-bright)' : 'var(--fi-machine-cyan)',
                  }}
                >
                  <FactionEmblemIcon faction={faction} variant="badge_16" size={16} />
                  <span>{isHuman ? 'Humanity' : 'Machines'}</span>
                </h3>
                {UNIT_CLASS_IDS.map((classId) => {
                  const def = CLASS_DEFS[classId];
                  return (
                    <details
                      key={classId}
                      className="border-t py-1"
                      style={{
                        borderColor: isHuman ? 'var(--fi-human-bronze)' : 'var(--fi-machine-teal)',
                      }}
                    >
                      <summary className="font-semibold flex items-center justify-between gap-2 cursor-pointer text-[var(--fi-text-primary)]">
                        <span className="flex items-center gap-2">
                          <UnitPortrait classId={classId} team={team} variant="icon" size={20} />
                          <span>{isHuman ? def.playerName : def.aiName}</span>
                          <span className="text-[10px] font-mono text-[var(--text-muted)]">· {def.role}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          {def.tags.map((tag) => (
                            <ApprovedSynergyIcon
                              key={tag}
                              faction={faction}
                              synergyId={tag}
                              tier="lv1"
                              size={15}
                              label={tag}
                            />
                          ))}
                        </span>
                      </summary>
                      <dl className="mt-1 space-y-1 text-[var(--fi-text-primary)]">
                        <div>
                          <dt
                            className="font-semibold"
                            style={{
                              color: isHuman
                                ? 'var(--fi-human-gold-bright)'
                                : 'var(--fi-machine-cyan)',
                            }}
                          >
                            Basic Attack · {def.basicAttackName[team]}
                          </dt>
                          <dd className="text-[var(--text-secondary)]">
                            {def.basicAttackDescription[team]} Range {def.range} · {def.atkSpeed} attacks/s · {Math.round(def.critRate * 100)}% crit.
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--fi-success)] font-semibold">
                            Passive · {def.passiveName[team]}
                          </dt>
                          <dd className="text-[var(--text-secondary)]">{def.passiveTier1[team]}</dd>
                          <dd className="text-[var(--text-secondary)]">{getTierDisplayName(2, team)} · {def.passiveTier2[team]}</dd>
                        </div>
                        <div>
                          <dt
                            className="font-semibold"
                            style={{
                              color: isHuman
                                ? 'var(--fi-human-gold-bright)'
                                : 'var(--fi-machine-cyan)',
                            }}
                          >
                            Super · {def.superName[team]} · {def.energyCost} {isHuman ? 'Mana' : 'Energy'}
                          </dt>
                          <dd className="text-[var(--text-secondary)]">{def.superTier1[team]}</dd>
                          <dd className="text-[var(--text-secondary)]">{getTierDisplayName(3, team)} · {def.superTier3[team]}</dd>
                        </div>
                      </dl>
                    </details>
                  );
                })}
              </section>
              );
            })}
            <div className="border-t border-[var(--border-subtle)] pt-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                Combat Status Effects
              </div>
              <div className="flex flex-wrap gap-2 font-mono text-[10px]">
                {([
                  ['status_frozen', 'Frozen'],
                  ['status_stunned', 'Stunned'],
                  ['status_taunt', 'Taunt'],
                  ['status_shield', 'Shield'],
                  ['status_rage', 'Rage'],
                  ['status_vanish', 'Vanish'],
                  ['status_electrified', 'Paralyzed / Static'],
                  ['status_slowed', 'Slowed'],
                  ['status_overdrive', 'ATK Speed'],
                ] as const).map(([iconId, label]) => (
                  <span key={iconId} className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[var(--fi-border-standard)] bg-[#151A1F]">
                    <ApprovedUiIcon name={iconId} size={13} />
                    <span>{label}</span>
                  </span>
                ))}
              </div>
            </div>
          </details>

          <details className="war-subpanel p-3 space-y-2">
            <summary className="font-semibold text-[var(--text-primary)] cursor-pointer flex items-center gap-2">
              <HimCrestIcon variant="mini_16" size={15} decorative />
              <span>Story Codex · World Geography</span>
            </summary>
            <p className="text-[11px] text-[var(--text-muted)]">
              Narrative world chronicle (non-playable reference; world map illustration pending artwork delivery in Story assets).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
              {[
                { name: 'Northern Snowy Mountains', detail: 'Barbarian homeland', tone: 'var(--fi-human-gold-bright)' },
                { name: 'Northeastern & Eastern Volcanic Region', detail: 'Volcanic ridge along the eastern frontier', tone: 'var(--fi-warning)' },
                { name: 'Land of Ice and Fire', detail: 'Snowy-volcanic intersection · Mage homeland and magic tower', tone: 'var(--fi-human-gold-bright)' },
                { name: 'Central Plains', detail: 'Kingdom and Knight homeland', tone: 'var(--fi-human-gold-bright)' },
                { name: 'Western Deep Forest', detail: 'Elven and Archer homeland', tone: 'var(--fi-success)' },
                { name: 'Southern Desert', detail: "Assassin's Guild", tone: 'var(--text-secondary)' },
                { name: 'Extreme Southern Edge', detail: 'Time Portal Crash Site', tone: 'var(--fi-machine-cyan)' },
                { name: 'Cybernetic Infection', detail: 'Spreading outward from the crash site through surrounding terrain', tone: 'var(--fi-him-red)' },
              ].map((region) => (
                <div key={region.name} className="p-2 border border-[var(--fi-border-standard)] bg-[#151A1F]">
                  <div className="font-semibold" style={{ color: region.tone }}>{region.name}</div>
                  <div className="text-[10px] text-[var(--text-secondary)] mt-0.5 font-sans">{region.detail}</div>
                </div>
              ))}
            </div>
          </details>

          <div className="war-subpanel p-3 space-y-1">
            <div className="font-semibold text-[var(--text-primary)]">Campaign &amp; Economy</div>
            <p>
              Each Epoch is Best-of-5 Years (first to 3 wins). Army Size scales 3 → 4 → 5 → 6 → 7
              across Years 1–5 (1 slot per unit). Winning a Year grants +2 Valor; losing grants
              +3 Valor. Invest Valor into individual units (Veteran = 2 Valor, Master = 5 Valor
              total). Recalling any unit grants an immediate 100% Valor refund.
            </p>
          </div>

          <div className="war-subpanel p-3 space-y-1">
            <div className="font-semibold text-[var(--text-primary)]">Combat &amp; Mana</div>
            <p>
              Damage = max(1, ATK − DEF); crits deal 1.5× rounded up. Units gain +1 Mana per
              basic attack and +1 per takedown; active Vanguard synergy grants +1 Mana per 10 / 8
              HP lost. Year 5 triggers Singularity Overclock (+1 Mana every 2s for both sides), and
              battles exceeding 30s enter Sudden Death (60 HP/s drain).
            </p>
          </div>

          <div className="war-subpanel p-3 space-y-2">
            <div className="font-semibold text-[var(--text-primary)]">Keyboard Shortcuts</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
              <div>
                <span className="text-[var(--player-bright)]">Space</span> · Play / Pause battle
              </div>
              <div>
                <span className="text-[var(--player-bright)]">1 / 2 / 3</span> · Speed 1x / 2x / 4x
              </div>
              <div>
                <span className="text-[var(--player-bright)]">N</span> · Ready / Next phase
              </div>
              <div>
                <span className="text-[var(--player-bright)]">U</span> · Upgrade selected unit
              </div>
              <div>
                <span className="text-[var(--player-bright)]">R</span> · Recall unit (Plan) / Retry Year (Result)
              </div>
              <div>
                <span className="text-[var(--player-bright)]">Ctrl+Z / Y</span> · Undo / Redo
              </div>
              <div>
                <span className="text-[var(--player-bright)]">Right-Click</span> · Recall on hex
              </div>
              <div>
                <span className="text-[var(--player-bright)]">?</span> · Toggle Help modal
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <button
            onClick={() => {
              onClose();
              onStartTutorial();
            }}
            className="btn-secondary px-4 py-2 text-xs"
          >
            Replay 6-Step Tutorial
          </button>
          <button onClick={onClose} className="btn-primary px-4 py-2 text-xs">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

interface TutorialOverlayProps {
  step: number | null;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
}

const TUTORIAL_STEPS = [
  {
    title: `1 / 6 · The ${GRID_ROWS}×${GRID_COLS} Hex Battlefield`,
    target: 'board-canvas',
    body: `Humanity deploys in the left ${BATTLEFIELD_CONFIG.zones.player.maxColumn + 1} columns and H.I.M. deploys on the right. The middle columns open to both sides when combat starts.`,
  },
  {
    title: '2 / 6 · Bench & Placement',
    target: 'left-bench',
    body: 'Drag any class from the centered Tarot Bench onto a hex, or click a class in the Bench and click an empty hex. Drag placed units to reposition them, or drag them back to the Bench (or right-click) to recall.',
  },
  {
    title: '3 / 6 · Army Size vs. Valor',
    target: 'top-budget',
    body: 'Every unit occupies 1 slot, and Army Size scales 3 → 4 → 5 → 6 → 7 across Years 1–5. Valor upgrades individual units to Veteran (2V, upgraded Passive) and Master (5V total, upgraded Super).',
  },
  {
    title: '4 / 6 · 100% Free Overhauls',
    target: 'right-inspector',
    body: 'Click any deployed unit on the battlefield to enable Upgrade on the right Tarot deck, or click Recall (or right-click) to refund 100% of its Valor immediately whenever the AI adapts.',
  },
  {
    title: '5 / 6 · Adaptive GA & Dual-PSO AI',
    target: 'phase-stepper',
    body: 'From Year 2 onward, a Genetic Algorithm evolves the AI squad against your recent formations, then Dual-PSO tunes targeting, kiting, and Super hold thresholds for both sides.',
  },
  {
    title: '6 / 6 · Winning an Epoch',
    target: 'ready-cta',
    body: 'Win 3 Years before the AI to claim the Epoch. Committing an Epoch saves your battles to the AI’s training history so Epoch 2+ opens with a custom 3-unit counter-squad.',
  },
];

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  step,
  onNext,
  onPrev,
  onSkip,
}) => {
  const [spotRect, setSpotRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (step === null) {
      setSpotRect(null);
      return;
    }
    const current = TUTORIAL_STEPS[step];
    if (!current) {
      setSpotRect(null);
      return;
    }

    const measure = () => {
      const el = document.querySelector(`[data-tutorial-target="${current.target}"]`);
      if (!el) {
        setSpotRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      const pad = 6;
      setSpotRect({
        left: Math.max(0, r.left - pad),
        top: Math.max(0, r.top - pad),
        width: r.width + pad * 2,
        height: r.height + pad * 2,
      });
    };

    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [step]);

  if (step === null) return null;
  const current = TUTORIAL_STEPS[step];
  if (!current) return null;

  return (
    <>
      {/* Spotlight Cutout Backdrop */}
      {spotRect && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{ zIndex: 'var(--z-tutorial)' }}
          aria-hidden="true"
        >
          <svg className="w-full h-full">
            <defs>
              <mask id="epoch-tutorial-mask">
                <rect width="100%" height="100%" fill="white" />
                <rect
                  x={spotRect.left}
                  y={spotRect.top}
                  width={spotRect.width}
                  height={spotRect.height}
                  rx="0"
                  fill="black"
                />
              </mask>
            </defs>
            <rect
              width="100%"
              height="100%"
              fill="rgba(8, 10, 12, 0.72)"
              mask="url(#epoch-tutorial-mask)"
            />
            <rect
              x={spotRect.left}
              y={spotRect.top}
              width={spotRect.width}
              height={spotRect.height}
              rx="0"
              fill="none"
              stroke="var(--fi-human-gold-bright)"
              strokeWidth="2"
            />
          </svg>
        </div>
      )}

      {/* Tutorial Step Card */}
      <div
        role="dialog"
        aria-label="Interactive Tutorial"
        style={{ zIndex: 'calc(var(--z-tutorial) + 1)' }}
        className="fixed bottom-4 right-4 w-[396px] max-w-[calc(100vw-2rem)] panel-humanity p-4 space-y-3 animate-modal"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-sm font-bold tracking-wide uppercase text-[var(--fi-human-gold-bright)]">
            {current.title}
          </span>
          <button
            onClick={onSkip}
            className="btn-secondary px-2 py-0.5 text-[11px]"
          >
            Skip
          </button>
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{current.body}</p>

        <div className="flex items-center justify-between pt-1">
          <button
            onClick={onPrev}
            disabled={step === 0}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Back
          </button>

          <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of 6`}>
            {TUTORIAL_STEPS.map((_, idx) => (
              <span
                key={idx}
                className="w-2.5 h-1.5 transition-colors"
                style={{
                  backgroundColor:
                    idx === step
                      ? 'var(--fi-human-gold-bright)'
                      : idx < step
                        ? 'var(--fi-success)'
                        : 'var(--fi-disabled-border)',
                }}
              />
            ))}
          </div>

          <button onClick={onNext} className="btn-primary px-3.5 py-1.5 text-xs">
            {step === TUTORIAL_STEPS.length - 1 ? 'Finish' : 'Next'}
          </button>
        </div>
      </div>
    </>
  );
};
