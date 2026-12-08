import React, { useEffect, useMemo, useState } from 'react';
import type { AbilityDemoId } from '../../codex/abilityDemoScenarios';
import {
  buildUnitHexDiagram,
  getUnitAbilitiesStructured,
} from '../../codex/codexData';
import { BATTLEFIELD_CONFIG, axialToUnitXY, hexKey, offsetToAxial } from '../../engine/hex';
import type { AxialCoord, Team, Tier, UnitClassId } from '../../engine/types';
import { ApprovedTooltipStatIcon } from '../ApprovedAssetIcons';
import { PixelUiIcon } from '../PixelUiIcons';

interface AbilityDetailsProps {
  team: Team;
  classId: UnitClassId;
  tier: Tier;
  openDemoAbility: AbilityDemoId | null;
  onOpenAbilityDemo: (abilityId: AbilityDemoId) => void;
}

const MiniHexDiagram: React.FC<{
  team: Team;
  classId: UnitClassId;
  tier: Tier;
  mode: 'passive' | 'super';
  onChangeMode: (mode: 'passive' | 'super') => void;
  onClose: () => void;
}> = ({ team, classId, tier, mode, onChangeMode, onClose }) => {
  const diagram = useMemo(
    () => buildUnitHexDiagram(classId, tier, mode, team),
    [classId, tier, mode, team]
  );

  const cells = useMemo(() => {
    const out: Array<{ hex: AxialCoord; x: number; y: number }> = [];
    for (let row = 0; row < BATTLEFIELD_CONFIG.rows; row++) {
      for (let col = 0; col <= 8; col++) {
        const hex = offsetToAxial(col, row);
        const { x, y } = axialToUnitXY(hex.q, hex.r);
        out.push({ hex, x, y });
      }
    }
    return out;
  }, []);

  const primarySet = useMemo(
    () => new Set(diagram.highlightedHexes.map((h) => hexKey(h.q, h.r))),
    [diagram]
  );
  const secondarySet = useMemo(
    () => new Set(diagram.secondaryHexes.map((h) => hexKey(h.q, h.r))),
    [diagram]
  );
  const casterKey = hexKey(diagram.caster.q, diagram.caster.r);

  const hexRadius = 17;
  const ox = 36;
  const oy = 186;
  const toSvg = (hex: AxialCoord) => {
    const { x, y } = axialToUnitXY(hex.q, hex.r);
    return { cx: ox + x * hexRadius, cy: oy + y * hexRadius };
  };

  const hexPoints = (cx: number, cy: number, r: number) => {
    const pts: string[] = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      pts.push(`${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const accent = team === 'player' ? '#E4BC78' : '#64BFC5';

  return (
    <div className="war-panel p-4 w-full max-w-[460px] space-y-2.5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--fi-border-standard)] pb-2">
        <div className="codex-section-kicker">Hex Geometry Preview</div>
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-1" role="group" aria-label="Ability diagram mode">
            <button
              type="button"
              aria-pressed={mode === 'passive'}
              onClick={() => onChangeMode('passive')}
              className={`codex-dir-btn ${mode === 'passive' ? 'is-active' : ''}`}
            >
              Passive
            </button>
            <button
              type="button"
              aria-pressed={mode === 'super'}
              onClick={() => onChangeMode('super')}
              className={`codex-dir-btn ${mode === 'super' ? 'is-active' : ''}`}
            >
              Super
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary is-sm px-2 py-1 text-[10px]"
            aria-label="Close hex geometry preview"
          >
            <PixelUiIcon name="x" size={10} />
            <span>Close</span>
          </button>
        </div>
      </div>

      <div className="text-xs font-semibold text-[var(--fi-text-primary)]">
        {diagram.title}
      </div>

      <svg
        viewBox="0 0 320 212"
        className="w-full h-auto bg-[#101216] border border-[var(--fi-border-standard)]"
        role="img"
        aria-label={`${diagram.title}. ${diagram.caption}`}
      >
        {cells.map(({ hex }) => {
          const { cx, cy } = toSvg(hex);
          const k = hexKey(hex.q, hex.r);
          const isPrimary = primarySet.has(k);
          const isSecondary = secondarySet.has(k);
          let fill = '#181E24';
          let stroke = '#2D3640';
          if (isSecondary) {
            fill = team === 'player' ? '#2B2418' : '#162B30';
            stroke = team === 'player' ? '#8B6B38' : '#2C5C64';
          }
          if (isPrimary) {
            fill = team === 'player' ? '#4B361C' : '#1E464D';
            stroke = accent;
          }
          return (
            <polygon
              key={k}
              points={hexPoints(cx, cy, hexRadius - 1)}
              fill={fill}
              stroke={stroke}
              strokeWidth={isPrimary ? 1.5 : 1}
            />
          );
        })}

        {diagram.rays?.map((ray, i) => {
          const start = toSvg(ray.from);
          const endX = start.cx + Math.cos(ray.angleRad) * ray.length * hexRadius;
          const endY = start.cy + Math.sin(ray.angleRad) * ray.length * hexRadius;
          return (
            <line
              key={i}
              x1={start.cx}
              y1={start.cy}
              x2={endX}
              y2={endY}
              stroke={accent}
              strokeWidth={2}
              strokeDasharray="4 2"
            />
          );
        })}

        {diagram.links?.map((link, i) => {
          const a = toSvg(link.from);
          const b = toSvg(link.to);
          return (
            <g key={i}>
              <line
                x1={a.cx}
                y1={a.cy}
                x2={b.cx}
                y2={b.cy}
                stroke={accent}
                strokeWidth={1.6}
                strokeDasharray="3 2"
              />
              {link.label && (
                <text
                  x={(a.cx + b.cx) / 2}
                  y={(a.cy + b.cy) / 2 - 4}
                  textAnchor="middle"
                  fill="#EADCC0"
                  fontSize="8"
                  fontFamily="monospace"
                >
                  {link.label}
                </text>
              )}
            </g>
          );
        })}

        {diagram.allies.map((ally) => {
          const k = hexKey(ally.q, ally.r);
          if (k === casterKey) return null;
          const { cx, cy } = toSvg(ally);
          return (
            <g key={`ally-${k}`}>
              <rect
                x={cx - 6}
                y={cy - 6}
                width={12}
                height={12}
                fill="#34D399"
                stroke="#101216"
                strokeWidth={1}
              />
              <text x={cx} y={cy + 3} textAnchor="middle" fill="#101216" fontSize="8" fontWeight="bold">
                A
              </text>
            </g>
          );
        })}

        {diagram.enemies.map((enemy) => {
          const k = hexKey(enemy.q, enemy.r);
          const { cx, cy } = toSvg(enemy);
          return (
            <g key={`enemy-${k}`}>
              <polygon
                points={`${cx},${cy - 8} ${cx + 7},${cy + 5} ${cx - 7},${cy + 5}`}
                fill="#DA454B"
                stroke="#101216"
                strokeWidth={1}
              />
              <text x={cx} y={cy + 3} textAnchor="middle" fill="#FFF2E5" fontSize="7" fontWeight="bold">
                E
              </text>
            </g>
          );
        })}

        {(() => {
          const { cx, cy } = toSvg(diagram.caster);
          return (
            <g>
              <rect
                x={cx - 8}
                y={cy - 8}
                width={16}
                height={16}
                fill={accent}
                stroke="#101216"
                strokeWidth={1.5}
              />
              <text x={cx} y={cy + 3} textAnchor="middle" fill="#101216" fontSize="9" fontWeight="bold">
                U
              </text>
            </g>
          );
        })()}
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
        <span>U = Caster · E = Target · A = Ally</span>
        <span>Primary = Active Area</span>
      </div>
      <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
        {diagram.caption}
      </p>
    </div>
  );
};

export const AbilityDetails: React.FC<AbilityDetailsProps> = ({
  team,
  classId,
  tier,
  openDemoAbility,
  onOpenAbilityDemo,
}) => {
  const [diagramMode, setDiagramMode] = useState<'passive' | 'super'>('super');
  const [diagramOpen, setDiagramOpen] = useState(false);

  const abilities = useMemo(
    () => getUnitAbilitiesStructured(classId, team),
    [classId, team]
  );

  useEffect(() => {
    if (!diagramOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setDiagramOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [diagramOpen]);

  const isHuman = team === 'player';
  const titleAccent = isHuman ? 'var(--fi-human-gold-bright)' : 'var(--fi-machine-cyan)';

  const openDiagram = (mode: 'passive' | 'super') => {
    setDiagramMode(mode);
    setDiagramOpen(true);
  };

  return (
    <>
      <div className="codex-abilities-row grid grid-cols-1 md:grid-cols-3 gap-2 min-w-0 flex-1 min-h-0">
        {/* Basic Attack Card (vital info only, magnifying button beside ability name) */}
        <article className="codex-ability-card war-panel p-2.5 flex flex-col gap-1.5 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-1 min-w-0">
            <span className="codex-section-kicker">Basic Attack</span>
            <span className="text-[9.5px] font-mono text-[var(--text-muted)] tabular-nums truncate">
              R{abilities.basic.range} · {abilities.basic.atkSpeed}/s · {abilities.basic.critPct}%
            </span>
          </div>
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <h3
              className="font-display text-sm font-bold leading-tight truncate min-w-0"
              style={{ color: titleAccent }}
            >
              {abilities.basic.name}
            </h3>
            <button
              type="button"
              onClick={() => onOpenAbilityDemo('basic')}
              aria-expanded={openDemoAbility === 'basic'}
              aria-label={`View ${abilities.basic.name} animation demo`}
              title={`Inspect ${abilities.basic.name} in Training Grounds`}
              className="btn-secondary is-sm px-1.5 py-0.5 shrink-0"
            >
              <PixelUiIcon name="magnify" size={11} />
            </button>
          </div>
          <p className="text-[10.5px] leading-snug text-[var(--text-secondary)] break-words">
            {abilities.basic.description} +1 {isHuman ? 'Mana' : 'Energy'}/hit (+1 kill).
          </p>
          <p className="text-[10px] leading-snug text-[var(--text-muted)] mt-auto pt-1 border-t border-[var(--fi-border-standard)] break-words">
            <strong className="text-[var(--fi-text-primary)]">Target:</strong>{' '}
            {abilities.basic.targetingRule}
          </p>
        </article>

        {/* Passive Ability Card (vital info only, magnifying button beside ability name) */}
        <article className="codex-ability-card war-panel p-2.5 flex flex-col gap-1.5 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-1 min-w-0">
            <span className="codex-section-kicker text-[var(--fi-success)]">Passive</span>
            <span className="text-[9.5px] font-mono text-[var(--text-muted)] tabular-nums truncate">
              {abilities.passive.castLockMs > 0
                ? `${abilities.passive.castLockMs}ms lock`
                : 'Instant'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <h3 className="font-display text-sm font-bold leading-tight text-[var(--fi-success)] truncate min-w-0">
              {abilities.passive.name}
            </h3>
            <button
              type="button"
              onClick={() => onOpenAbilityDemo('passive')}
              aria-expanded={openDemoAbility === 'passive'}
              aria-label={`View ${abilities.passive.name} animation demo`}
              title={`Inspect ${abilities.passive.name} in Training Grounds`}
              className="btn-secondary is-sm px-1.5 py-0.5 shrink-0"
            >
              <PixelUiIcon name="magnify" size={11} />
            </button>
          </div>
          <p className="text-[10.5px] leading-snug text-[var(--text-secondary)] break-words">
            {abilities.passive.tier1Desc}
          </p>
          <div
            className={`px-1.5 py-1 border text-[10px] leading-snug break-words min-w-0 ${
              tier >= 2
                ? 'border-[var(--fi-success)] bg-[#14231B] text-[var(--fi-text-primary)]'
                : 'border-[var(--fi-border-standard)] bg-[#14181D] text-[var(--text-muted)]'
            }`}
          >
            <span className="font-mono uppercase text-[9px]">
              {isHuman ? 'T2+' : 'Gen2+'}:
            </span>{' '}
            {abilities.passive.tier2PlusDesc}
          </div>
          <div className="mt-auto pt-1 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => openDiagram('passive')}
              className="codex-dir-btn"
            >
              <PixelUiIcon name="compass" size={10} />
              <span>Hex Diagram</span>
            </button>
          </div>
        </article>

        {/* Super Ability Card (vital info only, magnifying button beside ability name) */}
        <article className="codex-ability-card war-panel p-2.5 flex flex-col gap-1.5 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-1 min-w-0">
            <span className="codex-section-kicker" style={{ color: titleAccent }}>
              Super
            </span>
            <span className="inline-flex items-center gap-1 text-[9.5px] font-mono text-[var(--fi-text-primary)] tabular-nums truncate">
              <ApprovedTooltipStatIcon id={isHuman ? 'stat_mana' : 'stat_energy'} size={11} />
              <span>
                {abilities.super.manaCost} {isHuman ? 'Mana' : 'Energy'}
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <h3
              className="font-display text-sm font-bold leading-tight truncate min-w-0"
              style={{ color: titleAccent }}
            >
              {abilities.super.name}
            </h3>
            <button
              type="button"
              onClick={() => onOpenAbilityDemo('super')}
              aria-expanded={openDemoAbility === 'super'}
              aria-label={`View ${abilities.super.name} animation demo`}
              title={`Inspect ${abilities.super.name} in Training Grounds`}
              className="btn-secondary is-sm px-1.5 py-0.5 shrink-0"
            >
              <PixelUiIcon name="magnify" size={11} />
            </button>
          </div>
          <p className="text-[10.5px] leading-snug text-[var(--text-secondary)] break-words">
            {abilities.super.tier1Desc}
          </p>
          <div
            className={`px-1.5 py-1 border text-[10px] leading-snug break-words min-w-0 ${
              tier === 3
                ? isHuman
                  ? 'border-[var(--fi-human-gold-bright)] bg-[#231B12] text-[var(--fi-text-primary)]'
                  : 'border-[var(--fi-machine-cyan)] bg-[#112428] text-[var(--fi-text-primary)]'
                : 'border-[var(--fi-border-standard)] bg-[#14181D] text-[var(--text-muted)]'
            }`}
          >
            <span className="font-mono uppercase text-[9px]">
              {isHuman ? 'T3' : 'Gen3'}:
            </span>{' '}
            {abilities.super.tier3Desc}
          </div>
          <div className="mt-auto pt-1 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => openDiagram('super')}
              className="codex-dir-btn"
            >
              <PixelUiIcon name="compass" size={10} />
              <span>Hex Diagram</span>
            </button>
          </div>
        </article>
      </div>

      {diagramOpen && (
        <div
          data-codex-submodal="true"
          className="fixed inset-0 bg-black/75 flex items-center justify-center p-4"
          style={{ zIndex: 'calc(var(--z-modal) + 25)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Ability Hex Geometry Preview"
          onClick={() => setDiagramOpen(false)}
        >
          <MiniHexDiagram
            team={team}
            classId={classId}
            tier={tier}
            mode={diagramMode}
            onChangeMode={setDiagramMode}
            onClose={() => setDiagramOpen(false)}
          />
        </div>
      )}
    </>
  );
};
