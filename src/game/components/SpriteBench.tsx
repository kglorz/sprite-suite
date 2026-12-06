import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BATTLER_UNITS } from '../../engine/directionalSprites';
import {
  UI_BENCH_H,
  UI_BENCH_STANDING_Y,
  UI_BENCH_W,
  getBenchSlots,
  makeGameUiBenchStrip,
} from '../../engine/gameUiBench';
import { makeGameUiDiscardFrame } from '../../engine/gameUiDiscard';
import { CLASS_DEFS } from '../engine/classes';
import { setActiveBenchDragClass } from '../engine/economy';
import type { UnitClassId } from '../engine/types';
import type { HoverUnitInfo } from './HexBoardCanvas';

export const SPRITE_BENCH_ORDER: readonly UnitClassId[] = [
  'knight',
  'archer',
  'mage',
  'assassin',
  'barbarian',
];

const BENCH_SCALE = 3;
const BENCH_HEADROOM = 26;
const BENCH_NATIVE_W = UI_BENCH_W;
const BENCH_NATIVE_H = UI_BENCH_H + BENCH_HEADROOM;
const BENCH_CANVAS_W = BENCH_NATIVE_W * BENCH_SCALE;
const BENCH_CANVAS_H = BENCH_NATIVE_H * BENCH_SCALE;

interface SpriteBenchProps {
  spaceLeft: number;
  armedBenchClass: UnitClassId | null;
  isDraggingBoardUnit: boolean;
  boardDragOverBench: boolean;
  onArmBenchClass: (cls: UnitClassId | null) => void;
  onHoverBench: (info: HoverUnitInfo | null) => void;
}

export const SpriteBench: React.FC<SpriteBenchProps> = ({
  spaceLeft,
  armedBenchClass,
  isDraggingBoardUnit,
  boardDragOverBench,
  onArmBenchClass,
  onHoverBench,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoveredClass, setHoveredClass] = useState<UnitClassId | null>(null);
  const [animFrame, setAnimFrame] = useState(0);
  const [absorbStep, setAbsorbStep] = useState<'refund' | 'closing' | null>(null);
  const prevDragOverRef = useRef(false);

  const activeStrip = useMemo(() => makeGameUiBenchStrip('active', 'transparent', 'humanity'), []);
  const activeSlots = useMemo(() => getBenchSlots('humanity', 'active'), []);
  const dimSlots = useMemo(() => getBenchSlots('humanity', 'dim'), []);

  const discardFrames = useMemo(
    () => ({
      normalAjar: makeGameUiDiscardFrame('humanity', 'normal', 'ajar', 'transparent'),
      hoverOpen: makeGameUiDiscardFrame('humanity', 'hover', 'open', 'transparent'),
      refundOpen: makeGameUiDiscardFrame('humanity', 'refund', 'open', 'transparent'),
      normalClosed: makeGameUiDiscardFrame('humanity', 'normal', 'closed', 'transparent'),
    }),
    []
  );

  // Trigger brief Sprite Studio barrel absorb animation when dropping a board unit onto the bench
  useEffect(() => {
    if (isDraggingBoardUnit) {
      prevDragOverRef.current = boardDragOverBench;
      return;
    }
    if (prevDragOverRef.current) {
      prevDragOverRef.current = false;
      setAbsorbStep('refund');
      const t1 = window.setTimeout(() => setAbsorbStep('closing'), 280);
      const t2 = window.setTimeout(() => setAbsorbStep(null), 540);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }
    prevDragOverRef.current = false;
  }, [isDraggingBoardUnit, boardDragOverBench]);

  // Gentle idle animation (respecting prefers-reduced-motion)
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const timer = window.setInterval(() => {
      setAnimFrame((f) => (f + 1) % 8);
    }, 160);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, BENCH_CANVAS_W, BENCH_CANVAS_H);
    ctx.imageSmoothingEnabled = false;

    const stripTopPx = BENCH_HEADROOM * BENCH_SCALE;
    const standingLineY = (BENCH_HEADROOM + UI_BENCH_STANDING_Y) * BENCH_SCALE;
    const unitDrawSize = 52 * BENCH_SCALE;

    // 1. Base 216x56 Humanity wooden camp bench strip
    ctx.drawImage(activeStrip, 0, stripTopPx, UI_BENCH_W * BENCH_SCALE, UI_BENCH_H * BENCH_SCALE);

    // 2. Per-slot Dim overlay + Selection highlight + Grounded Sprite Suite unit
    SPRITE_BENCH_ORDER.forEach((cls, idx) => {
      const slot = activeSlots[idx];
      const dimSlot = dimSlots[idx];
      const def = CLASS_DEFS[cls];
      if (!slot) return;

      const fits = spaceLeft >= def.space;
      const isArmed = armedBenchClass === cls;
      const isHovered = hoveredClass === cls && !isDraggingBoardUnit;

      if (!fits && dimSlot) {
        ctx.drawImage(
          dimSlot.drawFn(),
          slot.stripX * BENCH_SCALE,
          (BENCH_HEADROOM + slot.stripY) * BENCH_SCALE,
          slot.width * BENCH_SCALE,
          slot.height * BENCH_SCALE
        );
      }

      if (isArmed || isHovered) {
        const bx = slot.stripX * BENCH_SCALE;
        const by = (BENCH_HEADROOM + slot.stripY) * BENCH_SCALE;
        const bw = slot.width * BENCH_SCALE;
        const bh = slot.height * BENCH_SCALE;
        ctx.save();
        ctx.fillStyle = isArmed ? 'rgba(242, 194, 141, 0.14)' : 'rgba(56, 189, 248, 0.11)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = isArmed ? '#F2C28D' : '#38BDF8';
        ctx.lineWidth = BENCH_SCALE;
        ctx.strokeRect(
          bx + BENCH_SCALE * 0.5,
          by + BENCH_SCALE * 0.5,
          bw - BENCH_SCALE,
          bh - BENCH_SCALE
        );
        ctx.restore();
      }

      const unitDef = BATTLER_UNITS.find((u) => u.id === cls);
      if (!unitDef) return;
      const facing: 'SE' | 'S' = isArmed || isHovered ? 'SE' : 'S';
      const sprite = unitDef.drawFn(facing, 'idle', animFrame);
      const cx = (slot.stripX + slot.width / 2) * BENCH_SCALE;
      const liftPx = isArmed ? 2 * BENCH_SCALE : isHovered ? BENCH_SCALE : 0;
      const drawX = Math.round(cx - unitDrawSize / 2);
      const drawY = Math.round(standingLineY - unitDrawSize * 0.77 - liftPx);

      ctx.save();
      if (!fits) ctx.globalAlpha = 0.55;
      ctx.drawImage(sprite, drawX, drawY, unitDrawSize, unitDrawSize);
      ctx.restore();
    });

    // 3. Sprite Studio Humanity Discard Overlay when dragging a deployed unit over/toward bench
    if (isDraggingBoardUnit || absorbStep !== null) {
      let overlay = discardFrames.normalAjar;
      let alpha = 0.88;
      if (absorbStep === 'refund') {
        overlay = discardFrames.refundOpen;
        alpha = 1;
      } else if (absorbStep === 'closing') {
        overlay = discardFrames.normalClosed;
        alpha = 0.9;
      } else if (boardDragOverBench) {
        overlay = discardFrames.hoverOpen;
        alpha = 1;
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(overlay, 0, stripTopPx, UI_BENCH_W * BENCH_SCALE, UI_BENCH_H * BENCH_SCALE);
      ctx.restore();
    }
  }, [
    activeStrip,
    activeSlots,
    dimSlots,
    discardFrames,
    spaceLeft,
    armedBenchClass,
    hoveredClass,
    animFrame,
    isDraggingBoardUnit,
    boardDragOverBench,
    absorbStep,
  ]);

  return (
    <div className="sprite-bench-wrap">
      <div
        className="sprite-bench-stage"
        style={{ aspectRatio: `${BENCH_NATIVE_W} / ${BENCH_NATIVE_H}` }}
      >
        <canvas
          ref={canvasRef}
          width={BENCH_CANVAS_W}
          height={BENCH_CANVAS_H}
          className="sprite-bench-canvas"
          aria-hidden="true"
        />

        {SPRITE_BENCH_ORDER.map((cls, idx) => {
          const slot = activeSlots[idx];
          const def = CLASS_DEFS[cls];
          if (!slot) return null;
          const armed = armedBenchClass === cls;
          const fits = spaceLeft >= def.space;
          const leftPct = (slot.stripX / UI_BENCH_W) * 100;
          const widthPct = (slot.width / UI_BENCH_W) * 100;

          return (
            <button
              key={cls}
              type="button"
              aria-label={`${def.playerName}, ${def.space} Space`}
              aria-pressed={armed}
              data-fits={fits}
              className="sprite-bench-slot"
              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              draggable={!isDraggingBoardUnit}
              onDragStart={(event) => {
                setActiveBenchDragClass(cls);
                event.dataTransfer.effectAllowed = 'copy';
                try {
                  event.dataTransfer.setData('text/plain', cls);
                  event.dataTransfer.setData('application/epoch-class', cls);
                  const unitDef = BATTLER_UNITS.find((u) => u.id === cls);
                  if (unitDef) {
                    const dragSprite = unitDef.drawFn('SE', 'idle', 0);
                    event.dataTransfer.setDragImage(
                      dragSprite,
                      Math.round(dragSprite.width / 2),
                      Math.round(dragSprite.height * 0.65)
                    );
                  }
                } catch {
                  // HexBoardCanvas falls back to activeBenchDragClass when browser blocks payloads.
                }
              }}
              onDragEnd={() => setActiveBenchDragClass(null)}
              onClick={() => onArmBenchClass(armed ? null : cls)}
              onMouseEnter={(event) => {
                setHoveredClass(cls);
                onHoverBench({
                  team: 'player',
                  classId: cls,
                  tier: 1,
                  q: 0,
                  r: 0,
                  screenX: event.clientX,
                  screenY: event.clientY,
                });
              }}
              onMouseMove={(event) => {
                onHoverBench({
                  team: 'player',
                  classId: cls,
                  tier: 1,
                  q: 0,
                  r: 0,
                  screenX: event.clientX,
                  screenY: event.clientY,
                });
              }}
              onMouseLeave={() => {
                setHoveredClass((prev) => (prev === cls ? null : prev));
                onHoverBench(null);
              }}
              onFocus={() => setHoveredClass(cls)}
              onBlur={() => setHoveredClass((prev) => (prev === cls ? null : prev))}
            />
          );
        })}
      </div>

      <div className="sprite-bench-labels" aria-hidden="true">
        {SPRITE_BENCH_ORDER.map((cls, idx) => {
          const slot = activeSlots[idx];
          const def = CLASS_DEFS[cls];
          if (!slot) return null;
          const armed = armedBenchClass === cls;
          const hovered = hoveredClass === cls;
          const fits = spaceLeft >= def.space;
          const leftPct = (slot.stripX / UI_BENCH_W) * 100;
          const widthPct = (slot.width / UI_BENCH_W) * 100;

          return (
            <div
              key={cls}
              className="sprite-bench-caption"
              data-armed={armed}
              data-hovered={hovered}
              data-fits={fits}
              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
            >
              <strong>{def.playerName}</strong>
              <small>{def.space} SP</small>
            </div>
          );
        })}
      </div>
    </div>
  );
};
