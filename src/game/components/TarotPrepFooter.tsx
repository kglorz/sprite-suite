import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Coins,
  History,
  Redo2,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Undo2,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { CLASS_DEFS } from '../engine/classes';
import { getUpgradeCostToNextTier } from '../engine/economy';
import type { PlacedUnit, UnitClassId, ValidationIssue } from '../engine/types';
import type { HoverUnitInfo } from './HexBoardCanvas';
import { SpriteBench } from './SpriteBench';

export type ArmyPresetId = 'auto' | 'last_year' | 'vanguard' | 'arcane';

interface TarotPrepFooterProps {
  spaceCap: number;
  usedSpace: number;
  availableValor: number;
  armedBenchClass: UnitClassId | null;
  selectedUnit: PlacedUnit | null;
  isDraggingBoardUnit: boolean;
  boardDragOverBench: boolean;
  canUndo: boolean;
  canRedo: boolean;
  hasLastYearFormation: boolean;
  hasUnits: boolean;
  validationIssues: ValidationIssue[];
  onArmBenchClass: (cls: UnitClassId | null) => void;
  onHoverBench: (info: HoverUnitInfo | null) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSelectPreset: (preset: ArmyPresetId) => void;
  onClearBoard: () => void;
  onUpgradeUnit: (unitId: string) => void;
  onRecallUnit: (unitId: string) => void;
  onReady: () => void;
}

export const TarotPrepFooter: React.FC<TarotPrepFooterProps> = ({
  spaceCap,
  usedSpace,
  availableValor,
  armedBenchClass,
  selectedUnit,
  isDraggingBoardUnit,
  boardDragOverBench,
  canUndo,
  canRedo,
  hasLastYearFormation,
  hasUnits,
  validationIssues,
  onArmBenchClass,
  onHoverBench,
  onUndo,
  onRedo,
  onSelectPreset,
  onClearBoard,
  onUpgradeUnit,
  onRecallUnit,
  onReady,
}) => {
  const [presetOpen, setPresetOpen] = useState(false);
  const presetWrapRef = useRef<HTMLDivElement>(null);

  const spaceLeft = spaceCap - usedSpace;
  const overSpace = spaceLeft < 0;

  const upgradeCost = selectedUnit ? getUpgradeCostToNextTier(selectedUnit.tier) : 0;
  const isMaxTier = Boolean(selectedUnit && selectedUnit.tier >= 3);
  const canUpgradeSelected = Boolean(
    selectedUnit && upgradeCost > 0 && availableValor >= upgradeCost
  );

  const selectedLabel = selectedUnit
    ? `${CLASS_DEFS[selectedUnit.classId].playerName} T${selectedUnit.tier}`
    : null;

  const issues = validationIssues.map((issue) =>
    issue.code === 'OVER_SPACE'
      ? `Remove ${-spaceLeft} Space to fight.`
      : issue.message
  );

  useEffect(() => {
    if (!presetOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        presetWrapRef.current &&
        !presetWrapRef.current.contains(e.target as Node)
      ) {
        setPresetOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresetOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [presetOpen]);

  const upgradeTitle = !selectedUnit
    ? 'Click a deployed unit on the battlefield to upgrade it'
    : isMaxTier
      ? `${selectedLabel} is already Max Tier (T3)`
      : !canUpgradeSelected
        ? `Needs ${upgradeCost} Valor to upgrade ${selectedLabel}`
        : `Upgrade ${selectedLabel} to Tier ${selectedUnit.tier + 1} (${upgradeCost} Valor)`;

  return (
    <div className="tarot-footer-anchor pointer-events-none">
      <section
        aria-label="Army Preparation Tarot Table"
        className="tarot-table pointer-events-auto"
      >
        {/* Ornate tarot cloth corner medallions */}
        <span className="tarot-corner is-tl" aria-hidden="true" />
        <span className="tarot-corner is-tr" aria-hidden="true" />
        <span className="tarot-corner is-bl" aria-hidden="true" />
        <span className="tarot-corner is-br" aria-hidden="true" />

        {/* LEFT TAROT WING: Staggered Preset + Clear All + Undo/Redo Tokens */}
        <div className="tarot-wing tarot-wing-left">
          <div className="tarot-left-cluster">
            <div className="tarot-rune-pair">
              <button
                type="button"
                className="tarot-token-btn is-tilted-l"
                onClick={onUndo}
                disabled={!canUndo}
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
              >
                <Undo2 size={13} />
              </button>
              <button
                type="button"
                className="tarot-token-btn is-tilted-r"
                onClick={onRedo}
                disabled={!canRedo}
                title="Redo (Ctrl+Y)"
                aria-label="Redo"
              >
                <Redo2 size={13} />
              </button>
            </div>

            <div className="tarot-left-cards">
              <div ref={presetWrapRef} className="relative">
                {presetOpen && (
                  <div
                    role="menu"
                    aria-label="Army Presets"
                    className="tarot-preset-popover"
                  >
                    <div className="tarot-preset-heading">Choose Army Preset</div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectPreset('auto');
                        setPresetOpen(false);
                      }}
                    >
                      <Wand2 size={12} />
                      <span>Balanced Squad</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!hasLastYearFormation}
                      onClick={() => {
                        onSelectPreset('last_year');
                        setPresetOpen(false);
                      }}
                    >
                      <History size={12} />
                      <span>Last Year&apos;s Squad</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectPreset('vanguard');
                        setPresetOpen(false);
                      }}
                    >
                      <Shield size={12} />
                      <span>Iron Vanguard</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectPreset('arcane');
                        setPresetOpen(false);
                      }}
                    >
                      <Sparkles size={12} />
                      <span>Arcane Volley</span>
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  className="tarot-card-btn is-preset"
                  aria-expanded={presetOpen}
                  aria-haspopup="menu"
                  onClick={() => setPresetOpen((o) => !o)}
                  title="Choose an army preset formation"
                >
                  <Wand2 size={14} className="tarot-card-icon" />
                  <span>Army Preset</span>
                </button>
              </div>

              <button
                type="button"
                className="tarot-card-btn is-clear"
                onClick={onClearBoard}
                disabled={!hasUnits}
                title="Clear all units and refund 100% Valor"
              >
                <Trash2 size={13} className="tarot-card-icon" />
                <span>Clear All</span>
              </button>
            </div>
          </div>
        </div>

        {/* CENTER TAROT ALTAR: Compact Sprite Bench + White Unit Name Tag Bars */}
        <div
          className="tarot-center-altar"
          data-tutorial-target="left-bench"
          data-recalling={boardDragOverBench}
        >
          {isDraggingBoardUnit && (
            <div className="tarot-recall-ribbon">
              {boardDragOverBench
                ? 'Release to recall (+100% Valor)'
                : 'Drop on bench to recall'}
            </div>
          )}
          <SpriteBench
            spaceLeft={spaceLeft}
            armedBenchClass={armedBenchClass}
            isDraggingBoardUnit={isDraggingBoardUnit}
            boardDragOverBench={boardDragOverBench}
            onArmBenchClass={onArmBenchClass}
            onHoverBench={onHoverBench}
          />
        </div>

        {/* RIGHT TAROT WING: Space Counter, Valor Counter, Board-Driven Upgrade, Ready Seal */}
        <div className="tarot-wing tarot-wing-right">
          <div className="tarot-right-cluster">
            <div className="tarot-counters-row" data-tutorial-target="top-budget">
              <div
                className="tarot-counter-plaque"
                data-over={overSpace}
                title={
                  overSpace
                    ? `Over Army Space by ${-spaceLeft}`
                    : `${spaceLeft} Army Space remaining`
                }
              >
                <span className="tarot-plaque-label">
                  <Users size={11} aria-hidden="true" />
                  Space
                </span>
                <strong className="tarot-plaque-value tabular-nums">
                  {usedSpace}/{spaceCap}
                </strong>
              </div>

              <div
                className="tarot-counter-plaque is-valor"
                data-over={availableValor < 0}
                title={`${availableValor} Valor available for Tier upgrades`}
              >
                <span className="tarot-plaque-label">
                  <Coins size={11} aria-hidden="true" />
                  Valor
                </span>
                <strong className="tarot-plaque-value tabular-nums">
                  {String(availableValor).padStart(2, '0')}
                </strong>
              </div>
            </div>

            <div className="tarot-right-actions">
              <div className="tarot-upgrade-group" data-tutorial-target="right-inspector">
                <button
                  type="button"
                  className={`tarot-card-btn is-upgrade ${
                    canUpgradeSelected ? 'is-ready' : ''
                  }`}
                  disabled={!canUpgradeSelected}
                  onClick={() => {
                    if (selectedUnit) onUpgradeUnit(selectedUnit.id);
                  }}
                  title={upgradeTitle}
                >
                  <ArrowUpCircle size={14} className="tarot-card-icon" />
                  <span>
                    {!selectedUnit
                      ? 'Upgrade'
                      : isMaxTier
                        ? 'Max Tier'
                        : `Upgrade ${upgradeCost}V`}
                  </span>
                </button>

                {selectedUnit && (
                  <button
                    type="button"
                    className="tarot-token-btn is-recall"
                    onClick={() => onRecallUnit(selectedUnit.id)}
                    title={`Recall ${selectedLabel} (+100% Valor refund)`}
                    aria-label={`Recall ${selectedLabel}`}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="relative">
                {issues.length > 0 && (
                  <div className="tarot-validation-tip" role="status" aria-live="polite">
                    {issues[0]}
                  </div>
                )}
                <button
                  type="button"
                  className="tarot-card-btn is-battle"
                  aria-label="Ready for Battle"
                  data-tutorial-target="ready-cta"
                  title={issues.join(' · ') || 'Ready for Battle (N)'}
                  disabled={issues.length > 0}
                  onClick={onReady}
                >
                  <Swords size={15} className="tarot-card-icon" />
                  <span>Battle</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
