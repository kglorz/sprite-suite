import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getArcherSuperBowTipOffset } from '../../engine/archerSprites';
import { getAssassinStealthAuraSprite } from '../../engine/assassinSprites';
import {
  createArenaAmbienceState,
  drawArenaAmbientParticles,
  drawArenaEasterEggCritters,
  drawOuterWreckFlickerLights,
  stepArenaAmbience,
} from '../../engine/battlefieldAmbience';
import {
  BOARD_EFFECT_BLUEPRINT,
  drawArcherVolley6TileBoardEffect,
  drawAssassinShadowSlashBoardEffect,
  drawBarbarianWhirlwindBoardEffect,
  drawExeCyberSlashBoardEffect,
  drawFallingGlacierSprite,
  drawFireballSpreadBoardEffect,
  drawFrozenZoneBoardEffect,
  drawGlacierImpactBoardEffect,
  drawRzrSawstormBoardEffect,
  drawStriderPlasmaVolley6TileBoardEffect,
  drawThunderZoneBoardEffect,
  drawZ4pCasterSignalBeam,
  drawZ4pChainLightningBoardEffect,
  drawZ4pSkyPillarExtension,
  drawZ4pThunderSignalBoardEffect,
  maskBoardEffectBehindBody,
} from '../../engine/boardEffects';
import {
  CALLOUT_TIP_ANCHOR,
  drawAngryCalloutEffect,
  drawTauntedCalloutEffect,
} from '../../engine/calloutEffects';
import { GatehouseAnimMode } from '../../engine/castleKeepPieces';
import { DIRECTION_MAP, Direction8, vectorToDirection8 } from '../../engine/directions';
import { AnimState, BATTLER_UNITS, getUnitAnimFrameCount } from '../../engine/directionalSprites';
import { ENV_TILE_SIZE } from '../../engine/environmentTiles';
import { getExeVanishGhostSprite } from '../../engine/exeSprites';
import {
  ARENA_BOARD_ROWS,
  ARENA_CANVAS_H,
  ARENA_CANVAS_W,
  ARENA_HEX_RADIUS,
  ARENA_SCALE,
  ARENA_UNIT_ANCHOR_Y,
  ARENA_UNIT_SPRITE_SCALE,
  arenaPixelToGameAxial,
  drawArenaCrashLayer,
  drawArenaKeepLayer,
  drawArenaTimePortal,
  drawArenaTimePortalCanvas,
  gameAxialToArenaPixel,
  gameAxialToArenaTileTopLeft,
  getArenaAssets,
  getArenaBattlefieldTileId,
  getArenaCombatSprite,
  getArenaSpawnOrigins,
  getBarrierAssets,
  getSpriteSuiteUnitDef,
  isSpriteSuiteFloatingUnit,
} from '../../engine/hexArenaBoard';
import {
  ISLAND_EXTRA_NATIVE_H,
  drawFloatingIslandVoidEffects,
  makeFloatingIslandCanvas,
} from '../../engine/floatingIslandArt';
import { drawStandaloneMachineUfo } from '../../engine/machineUfo';
import { SPRITE_SIZE } from '../../engine/pixel';
import { drawRzrBodyMask } from '../../engine/rzrSprites';
import {
  drawArcherRapidWispSprites,
  drawBarbarianRageFlameSprites,
} from '../../engine/spriteVfx';
import {
  drawFrozenStatusSprites,
  drawParalyzedStatusSprites,
  drawStunnedStatusSprites,
} from '../../engine/statusEffects';
import {
  PORTAL_FRAMES,
  PortalAnalysisKind,
  PortalAnimMode,
  drawTimePortalAnalysisCanvas,
} from '../../engine/timePortalSprite';
import {
  GAME_UI_ICONS,
  RANK_BADGE_ANIM_FRAME_MS,
  RANK_BADGE_ANIM_FRAMES,
  getRankBadgeCanvas,
  type GameUiIconDef,
} from '../../engine/gameUiIcons';
import { getStriderSuperMuzzleOffset } from '../../engine/striderSprites';
import { getZ4pSuperTipOffset } from '../../engine/z4pSprites';
import { assetManager, facingAngleToDirection8, hexDirIndexToAngleRad } from '../../shared/assets';
import { CLASS_BALANCE, CLASS_DEFS, getUnitStatsForTier } from '../engine/classes';
import {
  getActiveBenchDragClass,
  isValidClassId,
  setActiveBenchDragClass,
} from '../engine/economy';
import {
  DIR_ANGLES_RAD,
  HEX_DIRS,
  axialToOffset,
  defaultFacingDir,
  getAllHexes,
  getFlowerCluster,
  getFrontDirs,
  getRearDirs,
  getZoneForHex,
  hexDistance,
  hexKey,
  isHexInTeamZone,
  isNeutralHex,
} from '../engine/hex';
import { previewArcherBarrage, previewOpeningArcherBarrage } from '../engine/simulator';
import {
  AxialCoord,
  BattleSnapshot,
  BattleUnitState,
  ClassPSOProfile,
  GamePhase,
  GameSettings,
  PlacedUnit,
  Team,
  UnitClassId,
  VisualEffect,
} from '../engine/types';
import { predictFirstTarget } from './targetingPreview';
import { getUnitAnimationSpec, loadUnitSprites } from './unitSprites';
import { UnitPortrait } from './UnitPortrait';

export interface HoverAnchorRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface HoverUnitInfo {
  unitId?: string;
  team: Team;
  classId: UnitClassId;
  tier: 1 | 2 | 3;
  q: number;
  r: number;
  source?: 'board' | 'bench';
  hp?: number;
  maxHp?: number;
  shield?: number;
  energy?: number;
  maxEnergy?: number;
  liveUnit?: BattleUnitState;
  allLiveUnits?: BattleUnitState[];
  screenX: number;
  screenY: number;
  anchorRect?: HoverAnchorRect;
}

interface HexBoardCanvasProps {
  phase: GamePhase;
  playerFormation: PlacedUnit[];
  aiFormation: PlacedUnit[];
  lastKnownAiFormation: PlacedUnit[];
  showLastAiOverlay: boolean;
  battleSnapshot: BattleSnapshot | null;
  selectedUnitId: string | null;
  armedBenchClass: UnitClassId | null;
  warningUnitIds: Set<string>;
  settings: GameSettings;
  playerWeights?: ClassPSOProfile;
  aiWeights?: ClassPSOProfile;
  analysisWorkerDone?: boolean;
  battleSpeed?: 0.5 | 1 | 2;
  victoryCelebrating?: boolean;
  battleWinner?: Team | null;
  onPortalAnalysisComplete?: () => void;
  onBattleIntroComplete?: () => void;
  onPlaceNewUnit: (classId: UnitClassId, q: number, r: number) => void;
  onMoveUnit: (unitId: string, q: number, r: number) => void;
  onSelectUnit: (unitId: string | null) => void;
  onRecallUnit: (
    unitId: string,
    discardOrigin?: { source: 'bench_drop'; clientX: number; clientY: number }
  ) => void;
  onHoverUnit: (info: HoverUnitInfo | null) => void;
  onDragUnitStateChange?: (state: { unitId: string; overBench: boolean } | null) => void;
}

interface UnitVisualTween {
  fromQ: number;
  fromR: number;
  toQ: number;
  toR: number;
  moveStartMs: number;
  moveDurationMs: number;
  hpGhostStart: number;
  hpGhostDropMs: number;
  lastHp: number;
  lastShield: number;
  lastAttackCount: number;
  lastEnergy: number;
  lastAlive: boolean;
  lastFrenzyTicks: number;
  lastAtkSpeedStacks: number;
  lastKillVanishTicks: number;
  attackStartMs?: number;
  passiveStartMs?: number;
  passiveDurationMs?: number;
  superStartMs?: number;
  superDurationMs?: number;
  barrierBreakStartMs?: number;
  lungeToQ?: number;
  lungeToR?: number;
  lungeStartMs?: number;
  wasCastMovementLocked?: boolean;
  activeCastKind?: 'passive' | 'super';
  activeCastAbilityId?: string;
}

interface DeathRemnant {
  id: string;
  classId: UnitClassId;
  team: Team;
  x: number;
  y: number;
  facing: Direction8;
  startMs: number;
  deathAnimDurMs: number;
  remnantDurMs: number;
}

interface DeathSoulEffect {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  seed: number;
}

interface DeathScrapPiece {
  kind: 'gear' | 'plate' | 'bolt' | 'coil';
  x: number;
  y: number;
  vx: number;
  vy: number;
  groundY: number;
  bounced: boolean;
  angle: number;
  spin: number;
  age: number;
  maxAge: number;
}

interface WispParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  groundDust?: boolean;
}

interface HexPulseWave {
  originQ: number;
  originR: number;
  age: number;
  duration: number;
  maxRing: number;
  color: 'blue' | 'red' | 'orange';
}

interface PortalIdleState {
  mode: 'dormant' | 'misfire' | 'him_eyes';
  frame: number;
  timer: number;
  nextEventIn: number;
  himCooldown: number;
  misfireCount: number;
}

interface PortalAnalysisAnimState {
  phase: 'AI_PREPARING' | 'PSO_TUNING';
  kind: PortalAnalysisKind;
  startMs: number;
  doneStartMs: number | null;
  completedNotified: boolean;
}

interface BattleIntroUnitSchedule {
  unitId: string;
  team: Team;
  classId: UnitClassId;
  source: 'gate' | 'portal';
  originX: number;
  originY: number;
  targetX: number;
  targetY: number;
  startTime: number;
  travelDur: number;
  landed: boolean;
  visible: boolean;
  x: number;
  y: number;
  glideLiftY: number;
  facing: Direction8;
  animState: AnimState;
  animFrame: number;
  alpha: number;
}

interface BattleIntroState {
  elapsed: number;
  openDur: number;
  closeStart: number;
  closeDur: number;
  totalDur: number;
  sparkTimer: number;
  schedules: Map<string, BattleIntroUnitSchedule>;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function hashEffectOffset(id: string): { dx: number; dy: number } {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  const slot = ((h % 5) + 5) % 5;
  const dx = (slot - 2) * 6.5;
  const dy = ((slot % 3) - 1) * 3;
  return { dx, dy };
}

function getArenaHexPolygonPoints(center: { x: number; y: number }, radius: number) {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    pts.push({
      x: center.x + radius * Math.cos(a),
      y: center.y + radius * Math.sin(a),
    });
  }
  return pts;
}

function traceHexPolygon(ctx: CanvasRenderingContext2D, center: { x: number; y: number }, radius: number) {
  const pts = getArenaHexPolygonPoints(center, radius);
  ctx.beginPath();
  pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.closePath();
}

function drawArenaLightning(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  headColor = '#93c5fd',
  isTwin = false
) {
  const drawSingleBolt = (sx: number, sy: number, tx: number, ty: number) => {
    const dx = tx - sx;
    const dy = ty - sy;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const px = -uy;
    const py = ux;

    const segs = 5;
    const pts: Array<{ x: number; y: number }> = [{ x: sx, y: sy }];
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const jitter = (i % 2 === 0 ? 1 : -1) * Math.min(7, dist * 0.08);
      pts.push({
        x: sx + dx * t + px * jitter,
        y: sy + dy * t + py * jitter,
      });
    }
    pts.push({ x: tx, y: ty });

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = 'rgba(59, 130, 246, 0.58)';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();

    ctx.strokeStyle = headColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(tx, ty, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  if (isTwin) {
    drawSingleBolt(fromX - 10, fromY - 6, toX, toY);
    drawSingleBolt(fromX + 10, fromY + 6, toX, toY);
  } else {
    drawSingleBolt(fromX, fromY, toX, toY);
  }
}

function drawArenaTargetIndicator(
  ctx: CanvasRenderingContext2D,
  fromCoord: AxialCoord,
  toCoord: AxialCoord,
  attackerTeam: Team,
  badgeText: string,
  colorBlindMode: boolean,
  blinkTo?: AxialCoord,
  fromPixelOverride?: { x: number; y: number },
  toPixelOverride?: { x: number; y: number }
) {
  const p1 = fromPixelOverride ?? gameAxialToArenaPixel(fromCoord.q, fromCoord.r, 'castle_west');
  const p2 = toPixelOverride ?? gameAxialToArenaPixel(toCoord.q, toCoord.r, 'castle_west');
  const lineColor =
    attackerTeam === 'player'
      ? colorBlindMode
        ? '#56B4E9'
        : '#34d399'
      : colorBlindMode
        ? '#E69F00'
        : '#fb7185';
  const reticleColor = colorBlindMode ? '#CC79A7' : '#F43F5E';

  ctx.save();

  if (blinkTo && (blinkTo.q !== fromCoord.q || blinkTo.r !== fromCoord.r)) {
    const pb = gameAxialToArenaPixel(blinkTo.q, blinkTo.r, 'castle_west');
    const midX = (p1.x + pb.x) / 2 + (pb.y - p1.y) * 0.12;
    const midY = (p1.y + pb.y) / 2 - (pb.x - p1.x) * 0.12;

    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.quadraticCurveTo(midX, midY, pb.x, pb.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const br = ARENA_HEX_RADIUS * 0.36;
    ctx.fillStyle = 'rgba(192, 132, 252, 0.18)';
    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(pb.x, pb.y, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 8px "Press Start 2P", "Pixelify Sans", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#E9D5FF';
    ctx.fillText('BLINK', pb.x, pb.y);
  }

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy);
  const ux = dist > 0.01 ? dx / dist : 0;
  const uy = dist > 0.01 ? dy / dist : -1;
  const startPad = ARENA_HEX_RADIUS * 0.42;
  const endPad = ARENA_HEX_RADIUS * 0.6;
  const sx = dist > startPad + endPad ? p1.x + ux * startPad : p1.x;
  const sy = dist > startPad + endPad ? p1.y + uy * startPad : p1.y;
  const ex = dist > startPad + endPad ? p2.x - ux * endPad : p2.x;
  const ey = dist > startPad + endPad ? p2.y - uy * endPad : p2.y;

  ctx.shadowColor = lineColor;
  ctx.shadowBlur = 8;
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 4]);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.setLineDash([]);

  const angle = Math.atan2(dy, dx);
  const headLen = 9;
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(angle);
  ctx.fillStyle = lineColor;
  ctx.beginPath();
  ctx.moveTo(4, 0);
  ctx.lineTo(-headLen, -5);
  ctx.lineTo(-headLen * 0.65, 0);
  ctx.lineTo(-headLen, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const rSize = ARENA_HEX_RADIUS * 0.58;
  const bLen = Math.max(6, ARENA_HEX_RADIUS * 0.2);
  ctx.shadowColor = reticleColor;
  ctx.shadowBlur = 8;
  ctx.strokeStyle = reticleColor;
  ctx.lineWidth = 2.2;
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  for (const [cxSign, cySign] of corners) {
    const bx = p2.x + cxSign * rSize;
    const by = p2.y + cySign * rSize;
    ctx.beginPath();
    ctx.moveTo(bx - cxSign * bLen, by);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx, by - cySign * bLen);
    ctx.stroke();
  }

  ctx.shadowBlur = 0;
  ctx.font = '700 8px "Press Start 2P", "Pixelify Sans", monospace';
  const labelW = ctx.measureText(badgeText).width + 10;
  const labelH = 14;
  const lx = p2.x - labelW / 2;
  const ly = p2.y - ARENA_HEX_RADIUS * 0.88 - labelH;
  ctx.fillStyle = 'rgba(11, 15, 23, 0.94)';
  ctx.strokeStyle = reticleColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(lx, ly, labelW, labelH, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFE4E6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, p2.x, ly + labelH / 2 + 0.5);

  ctx.restore();
}

function drawArenaVisualEffect(
  ctx: CanvasRenderingContext2D,
  eff: VisualEffect,
  showDamageNumbers: boolean,
  colorBlindMode: boolean,
  reducedMotion: boolean,
  unitPixelPos?: Map<string, { x: number; y: number }>,
  liveUnits?: BattleUnitState[],
  liveEffects?: VisualEffect[]
) {
  const effSize = Math.round(ARENA_HEX_RADIUS * 5.3);
  const pos = gameAxialToArenaPixel(eff.q, eff.r, 'castle_west');
  const frameDelta = Math.max(0, eff.maxTtlTicks - eff.ttlTicks);
  const progress = Math.max(0, Math.min(0.999, 1 - eff.ttlTicks / Math.max(1, eff.maxTtlTicks)));
  const frame12 = Math.min(11, Math.max(0, Math.floor(progress * 12)));
  const frame8 = Math.min(7, Math.max(0, Math.floor(progress * 8)));

  // 1. Assassin / .exe Shadow Slash multi-clone blink & board X-slash
  if (eff.type === 'shadow_slash' && eff.shadowSlash) {
    const cast = eff.shadowSlash;
    const step = frameDelta;
    const origin = gameAxialToArenaPixel(cast.origin.q, cast.origin.r, 'castle_west');
    const suiteDef = getSpriteSuiteUnitDef(eff.team, 'assassin');
    const totalSuperFrames = getUnitAnimFrameCount(suiteDef, 'super');
    const scaledFrame = Math.min(
      totalSuperFrames - 1,
      Math.max(0, Math.floor((step / 7) * totalSuperFrames))
    );
    const originDir = facingAngleToDirection8(hexDirIndexToAngleRad(cast.originFacingDir));

    if (!reducedMotion && step < 3) {
      const sp = getArenaCombatSprite(suiteDef, originDir, 'super', scaledFrame, false, false, 0);
      const dw = Math.round(sp.width * ARENA_UNIT_SPRITE_SCALE);
      const dh = Math.round(sp.height * ARENA_UNIT_SPRITE_SCALE);
      const dx = Math.round(origin.x - dw / 2);
      const dy = Math.round(origin.y - dh * ARENA_UNIT_ANCHOR_Y);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const toDraw = cast.initialVanishActive
        ? eff.team === 'ai'
          ? getExeVanishGhostSprite(sp, `ss_orig_${eff.team}_${originDir}_${scaledFrame}`, frame8)
          : getAssassinStealthAuraSprite(sp, `ss_orig_${eff.team}_${originDir}_${scaledFrame}`, frame8)
        : sp;
      ctx.drawImage(toDraw, dx, dy, dw, dh);
      ctx.restore();
    }

    for (const [index, clone] of cast.clones.entries()) {
      const landing = gameAxialToArenaPixel(clone.landingHex.q, clone.landingHex.r, 'castle_west');
      const targetPx = gameAxialToArenaPixel(clone.targetHex.q, clone.targetHex.r, 'castle_west');
      const cloneDir = facingAngleToDirection8(hexDirIndexToAngleRad(clone.facingDir));

      if (!reducedMotion && step >= 2 && step <= 4) {
        const warpAlpha = step === 2 ? 0.9 : step === 3 ? 0.65 : 0.35;
        ctx.save();
        ctx.globalAlpha = warpAlpha;
        ctx.strokeStyle = eff.team === 'ai' ? '#2EE6D0' : '#C084FC';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(landing.x, landing.y, ARENA_HEX_RADIUS * (0.28 + (step - 2) * 0.14), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (!reducedMotion && step >= 3 && step <= 6) {
        const sp = getArenaCombatSprite(suiteDef, cloneDir, 'super', scaledFrame, false, false, 0);
        const dw = Math.round(sp.width * ARENA_UNIT_SPRITE_SCALE);
        const dh = Math.round(sp.height * ARENA_UNIT_SPRITE_SCALE);
        const dx = Math.round(landing.x - dw / 2);
        const dy = Math.round(landing.y - dh * ARENA_UNIT_ANCHOR_Y);
        ctx.save();
        ctx.globalAlpha = step === 6 && index !== cast.winningCloneIndex ? 0.35 : 0.78;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sp, dx, dy, dw, dh);
        ctx.restore();
      }

      const strikeFrame = reducedMotion ? 0 : 4;
      if (step >= strikeFrame && step < strikeFrame + 4) {
        const fxFrame = Math.min(11, Math.floor(((step - strikeFrame) / 4) * (eff.team === 'ai' ? 10 : 12)));
        const effCanvas =
          eff.team === 'ai'
            ? drawExeCyberSlashBoardEffect(Math.min(9, fxFrame), cloneDir)
            : drawAssassinShadowSlashBoardEffect(fxFrame, cloneDir);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          effCanvas,
          Math.round(targetPx.x - effSize / 2),
          Math.round(targetPx.y - effSize / 2),
          effSize,
          effSize
        );
      }

      if (step >= strikeFrame && showDamageNumbers) {
        const damage = Number(clone.actualHPDamage.toFixed(2));
        const ageF = step - strikeFrame;
        const rise = easeOutCubic(Math.min(1, ageF / 8)) * 24;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - ageF / 9);
        ctx.font = clone.critical ? '700 12px "Press Start 2P", "Pixelify Sans", monospace' : '700 10px "Press Start 2P", "Pixelify Sans", monospace';
        ctx.textAlign = 'center';
        const txt = clone.critical ? `${damage}!` : String(damage);
        ctx.fillStyle = '#000000';
        ctx.fillText(txt, targetPx.x + 1, targetPx.y - 24 - rise + 1);
        ctx.fillStyle = clone.critical ? '#F5C542' : '#f87171';
        ctx.fillText(txt, targetPx.x, targetPx.y - 24 - rise);
        ctx.restore();
      }
    }
    return;
  }

  // 2. Barbarian Whirlwind / RZR Searing Saws (with body-behind mask!)
  if (eff.type === 'barbarian_cleave') {
    const dirIdx = eff.directions?.[0] ?? 3;
    const facing8 = facingAngleToDirection8(hexDirIndexToAngleRad(dirIdx));
    if (eff.team === 'ai') {
      const rawEffCanvas = drawRzrSawstormBoardEffect(frame12, facing8);
      const bodyMask = drawRzrBodyMask(facing8, 'super', frame12);
      const dw = Math.round(bodyMask.width * ARENA_UNIT_SPRITE_SCALE);
      const dh = Math.round(bodyMask.height * ARENA_UNIT_SPRITE_SCALE);
      const bodyDrawX = Math.round(pos.x - dw / 2);
      const bodyDrawY = Math.round(pos.y - dh * ARENA_UNIT_ANCHOR_Y);
      const effDrawX = Math.round(pos.x - effSize / 2);
      const effDrawY = Math.round(pos.y - effSize / 2);
      const masked = maskBoardEffectBehindBody(
        rawEffCanvas,
        bodyMask,
        effDrawX,
        effDrawY,
        effSize,
        effSize,
        bodyDrawX,
        bodyDrawY,
        dw,
        dh
      );
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(masked, effDrawX, effDrawY, effSize, effSize);
    } else {
      const effCanvas = drawBarbarianWhirlwindBoardEffect(frame12, facing8);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        effCanvas,
        Math.round(pos.x - effSize / 2),
        Math.round(pos.y - effSize / 2),
        effSize,
        effSize
      );
    }
    return;
  }

  // 3. Archer Piercing Barrage / Strider ==> Plasma Volley (full 6-tile reach for both T1 and T3)
  if (eff.type === 'cone_rays' && eff.rayAnglesRad && eff.rayLengths) {
    const meanAngle =
      eff.rayAnglesRad.length > 0
        ? eff.rayAnglesRad[Math.floor(eff.rayAnglesRad.length / 2)]
        : eff.team === 'ai'
          ? Math.PI
          : 0;
    const facing8 = vectorToDirection8(Math.cos(meanAngle), Math.sin(meanAngle));
    const tierLevel: 1 | 3 = eff.rayAnglesRad.length >= 5 ? 3 : 1;
    const bowOrMuzzle =
      eff.team === 'ai'
        ? getStriderSuperMuzzleOffset(
            facing8,
            frame12,
            ARENA_UNIT_SPRITE_SCALE,
            ARENA_UNIT_ANCHOR_Y
          )
        : getArcherSuperBowTipOffset(
            facing8,
            frame12,
            ARENA_UNIT_SPRITE_SCALE,
            ARENA_UNIT_ANCHOR_Y
          );
    const originX = pos.x + bowOrMuzzle.dxPx;
    const originY = pos.y + bowOrMuzzle.dyPx;
    const pxPerBp = effSize / BOARD_EFFECT_BLUEPRINT;
    const rayLengthsBp = eff.rayLengths.map((len) => (len * ARENA_HEX_RADIUS) / pxPerBp);
    const volleyFrame =
      eff.team === 'ai'
        ? drawStriderPlasmaVolley6TileBoardEffect(
            frame12,
            meanAngle,
            eff.rayAnglesRad,
            rayLengthsBp,
            tierLevel
          )
        : drawArcherVolley6TileBoardEffect(
            frame12,
            meanAngle,
            eff.rayAnglesRad,
            rayLengthsBp,
            tierLevel
          );
    const drawW = volleyFrame.widthBp * pxPerBp;
    const drawH = volleyFrame.heightBp * pxPerBp;
    ctx.save();
    ctx.translate(originX, originY);
    ctx.rotate(meanAngle);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      volleyFrame.canvas,
      -volleyFrame.originBpX * pxPerBp,
      -volleyFrame.originBpY * pxPerBp,
      drawW,
      drawH
    );
    ctx.restore();
    return;
  }

  // 4. Mage Fireball Cascade / Z4P Chain Surge
  if (eff.type === 'splash_arc' && eff.targetQ !== undefined && eff.targetR !== undefined) {
    const dest = gameAxialToArenaPixel(eff.targetQ, eff.targetR, 'castle_west');
    const dir8 = vectorToDirection8(dest.x - pos.x, dest.y - pos.y);
    const tier: 1 | 2 = eff.isCrit ? 2 : 1;
    const effCanvas =
      eff.team === 'ai'
        ? drawZ4pChainLightningBoardEffect(frame12, dir8, tier)
        : drawFireballSpreadBoardEffect(frame12, dir8, tier);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      effCanvas,
      Math.round(dest.x - effSize / 2),
      Math.round(dest.y - effSize / 2),
      effSize,
      effSize
    );
    return;
  }

  // 5. Mage Glacial Nova + Falling Glacier (+ T3 Frozen Zone) / Z4P Thunder Signal + Sky Pillar + Caster Beam (+ T3 Thunder Zone)
  if (eff.type === 'flower_aoe') {
    const isTier3 = eff.maxTtlTicks > 14;
    const tier: 1 | 3 = isTier3 ? 3 : 1;
    const dir8: Direction8 = eff.team === 'ai' ? 'SW' : 'SE';
    const impactTicks = 14;
    const isZonePhase = isTier3 && frameDelta >= impactTicks;

    if (isZonePhase) {
      const zoneTick = frameDelta - impactTicks;
      const zoneFade = eff.ttlTicks <= 8 ? Math.max(0.15, eff.ttlTicks / 8) : 1;
      const zoneCanvas =
        eff.team === 'ai'
          ? drawThunderZoneBoardEffect(zoneTick)
          : drawFrozenZoneBoardEffect(Math.floor(zoneTick / 2) % 8);
      ctx.save();
      ctx.globalAlpha = zoneFade;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        zoneCanvas,
        Math.round(pos.x - effSize / 2),
        Math.round(pos.y - effSize / 2),
        effSize,
        effSize
      );
      ctx.restore();
      return;
    }

    const impactFrame12 = Math.min(11, Math.max(0, Math.floor((frameDelta / impactTicks) * 12)));
    if (eff.team === 'ai') {
      const effCanvas = drawZ4pThunderSignalBoardEffect(impactFrame12, dir8, tier);
      const drawX = Math.round(pos.x - effSize / 2);
      const drawY = Math.round(pos.y - effSize / 2);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(effCanvas, drawX, drawY, effSize, effSize);

      if (impactFrame12 >= 4 && impactFrame12 <= 8) {
        const skySprite = drawZ4pSkyPillarExtension(impactFrame12, tier);
        const sw = Math.round(effSize * (32 / BOARD_EFFECT_BLUEPRINT));
        const sh = Math.round(effSize * (56 / BOARD_EFFECT_BLUEPRINT));
        ctx.drawImage(
          skySprite,
          Math.round(pos.x - sw / 2),
          Math.round(drawY - sh + 3),
          sw,
          sh
        );
      }

      if (liveUnits && unitPixelPos && impactFrame12 >= 3 && impactFrame12 <= 9) {
        const caster = liveUnits.find(
          (u) => u.alive && u.team === 'ai' && u.classId === 'mage' && u.energy === 0
        );
        const casterPx = caster ? unitPixelPos.get(caster.id) : undefined;
        if (caster && casterPx) {
          const cDir = facingAngleToDirection8(hexDirIndexToAngleRad(caster.facingDir));
          const tipOff = getZ4pSuperTipOffset(
            cDir,
            impactFrame12,
            ARENA_UNIT_SPRITE_SCALE,
            ARENA_UNIT_ANCHOR_Y
          );
          const beamCanvas = drawZ4pCasterSignalBeam(impactFrame12);
          const bw = Math.round(effSize * (24 / BOARD_EFFECT_BLUEPRINT));
          const bh = Math.round(effSize * (48 / BOARD_EFFECT_BLUEPRINT));
          ctx.drawImage(
            beamCanvas,
            Math.round(casterPx.x + tipOff.dxPx - bw / 2),
            Math.round(casterPx.y + tipOff.dyPx - bh + 4),
            bw,
            bh
          );
        }
      }
    } else {
      const isFalling = impactFrame12 === 4 || impactFrame12 === 5;
      const effCanvas = drawGlacierImpactBoardEffect(impactFrame12, tier, dir8, !isFalling);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        effCanvas,
        Math.round(pos.x - effSize / 2),
        Math.round(pos.y - effSize / 2),
        effSize,
        effSize
      );
      if (isFalling) {
        const fallingSprite = drawFallingGlacierSprite(dir8);
        const fallDirRad = (DIRECTION_MAP[dir8].degrees * Math.PI) / 180;
        const fallCos = Math.cos(fallDirRad);
        const fallSide = Math.abs(fallCos) > 0.25 ? Math.sign(fallCos) : 1;
        const fw = Math.round(effSize * (40 / BOARD_EFFECT_BLUEPRINT));
        const fh = Math.round(effSize * (48 / BOARD_EFFECT_BLUEPRINT));
        const skyLiftY = impactFrame12 === 4 ? ARENA_HEX_RADIUS * 3.7 : ARENA_HEX_RADIUS * 1.75;
        const skyShiftX =
          -fallSide * (impactFrame12 === 4 ? ARENA_HEX_RADIUS * 1.05 : ARENA_HEX_RADIUS * 0.45);
        ctx.drawImage(
          fallingSprite,
          Math.round(pos.x + skyShiftX - fw / 2),
          Math.round(pos.y - skyLiftY - fh * 0.85),
          fw,
          fh
        );
      }
    }
    return;
  }

  // 6. Ranged Projectiles (Hex Arena crisp pixel-art arrows, plasma lasers, firebolts, twin lightning)
  if (eff.type === 'projectile' && eff.targetQ !== undefined && eff.targetR !== undefined) {
    const dest = gameAxialToArenaPixel(eff.targetQ, eff.targetR, 'castle_west');
    const t = Math.min(1, progress * 1.2);
    const curX = pos.x + (dest.x - pos.x) * t;
    const curY = pos.y + (dest.y - pos.y) * t;
    const dx = dest.x - pos.x;
    const dy = dest.y - pos.y;
    const mag = Math.hypot(dx, dy) || 1;
    const ux = dx / mag;
    const uy = dy / mag;
    const px = -uy;
    const py = ux;

    ctx.save();
    if (
      eff.projectileStyle === 'twin_lightning' ||
      eff.projectileStyle === 'lightning_converge' ||
      (eff.team === 'ai' && eff.classId === 'mage')
    ) {
      if (t < 0.75) {
        const tx = curX - ux * 16;
        const ty = curY - uy * 16;
        const mx1 = tx + ux * 5.2 + px * 2.4;
        const my1 = ty + uy * 5.2 + py * 2.4;
        const mx2 = tx + ux * 10.6 - px * 2.2;
        const my2 = ty + uy * 10.6 - py * 2.2;

        const drawZ4pBolt = (ox: number, oy: number) => {
          ctx.strokeStyle = 'rgba(59, 130, 246, 0.58)';
          ctx.lineWidth = 5.4;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(tx + ox, ty + oy);
          ctx.lineTo(mx1 + ox * 0.5, my1 + oy * 0.5);
          ctx.lineTo(mx2 + ox * 0.25, my2 + oy * 0.25);
          ctx.lineTo(curX, curY);
          ctx.stroke();

          ctx.strokeStyle = '#93c5fd';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(tx + ox, ty + oy);
          ctx.lineTo(mx1 + ox * 0.5, my1 + oy * 0.5);
          ctx.lineTo(mx2 + ox * 0.25, my2 + oy * 0.25);
          ctx.lineTo(curX, curY);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(mx1 + ox * 0.5, my1 + oy * 0.5);
          ctx.lineTo(mx2 + ox * 0.25, my2 + oy * 0.25);
          ctx.lineTo(curX, curY);
          ctx.stroke();
        };
        drawZ4pBolt(px * 8, py * 8);
        drawZ4pBolt(-px * 8, -py * 8);

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(curX, curY, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        drawArenaLightning(ctx, curX - ux * 16, curY - uy * 16, dest.x, dest.y, '#93c5fd', true);
      }
    } else if (
      eff.team === 'player' &&
      (eff.classId === 'mage' || eff.projectileStyle === 'orb' || eff.projectileStyle === 'super_orb')
    ) {
      const fireTx = curX - ux * 16;
      const fireTy = curY - uy * 16;
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.58)';
      ctx.lineWidth = eff.projectileStyle === 'super_orb' ? 8.5 : 6.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fireTx, fireTy);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      ctx.fillStyle = 'rgba(234, 88, 12, 0.38)';
      ctx.beginPath();
      ctx.arc(curX, curY, eff.projectileStyle === 'super_orb' ? 9 : 7.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(curX, curY, eff.projectileStyle === 'super_orb' ? 7 : 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(curX, curY, eff.projectileStyle === 'super_orb' ? 3.8 : 2.9, 0, Math.PI * 2);
      ctx.fill();
    } else if (eff.team === 'ai' || eff.projectileStyle === 'pulse') {
      const laserLen = 17;
      const ltx = curX - ux * laserLen;
      const lty = curY - uy * laserLen;

      ctx.strokeStyle = 'rgba(20, 184, 166, 0.45)';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ltx - ux * 4, lty - uy * 4);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(ltx, lty);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ltx + ux * 2.5, lty + uy * 2.5);
      ctx.lineTo(curX + ux * 1.5, curY + uy * 1.5);
      ctx.stroke();

      const rx = curX - ux * 6.5;
      const ry = curY - uy * 6.5;
      ctx.strokeStyle = '#99f6e4';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rx - px * 2.8, ry - py * 2.8);
      ctx.lineTo(rx + px * 2.8, ry + py * 2.8);
      ctx.stroke();
    } else {
      const tx = curX - ux * 13;
      const ty = curY - uy * 13;
      ctx.strokeStyle = eff.isCrit ? '#fbbf24' : '#d97706';
      ctx.lineWidth = eff.isCrit ? 3.4 : 3.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - ux * 2.5 + px * 3.0, ty - uy * 2.5 + py * 3.0);
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - ux * 2.5 - px * 3.0, ty - uy * 2.5 - py * 3.0);
      ctx.stroke();

      ctx.fillStyle = eff.isCrit ? '#fef08a' : '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(curX + ux * 4.0, curY + uy * 4.0);
      ctx.lineTo(curX - ux * 2.4 + px * 3.5, curY - uy * 2.4 + py * 3.5);
      ctx.lineTo(curX - ux * 2.4 - px * 3.5, curY - uy * 2.4 - py * 3.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 7. Melee Slash Swipe Arcs (exact Hex Arena 2-layer crisp arc)
  if (eff.type === 'melee_swipe' && eff.targetQ !== undefined && eff.targetR !== undefined) {
    const dest = gameAxialToArenaPixel(eff.targetQ, eff.targetR, 'castle_west');
    const sx = pos.x + (dest.x - pos.x) * 0.56;
    const sy = pos.y + (dest.y - pos.y) * 0.56;
    const angle = Math.atan2(dest.y - pos.y, dest.x - pos.x);
    const alpha = Math.max(0, 1 - progress * 0.9);
    const sweepEnd = angle - 1.05 + Math.min(1, progress * 1.45) * 2.1;
    const sweepStart = angle - 1.05 + Math.max(0, progress - 0.3) * 2.1;
    if (sweepEnd > sweepStart) {
      const baseColor =
        eff.isCrit
          ? '#F5C542'
          : eff.team === 'ai'
            ? eff.classId === 'assassin'
              ? '#ef4444'
              : '#fb7185'
            : '#38bdf8';
      const isRedSlash = baseColor === '#ef4444' || baseColor === '#fb7185';
      ctx.save();
      ctx.globalAlpha = alpha * (isRedSlash ? 0.8 : 0.65);
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = eff.isCrit ? 5.5 : isRedSlash ? 4.2 : 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(sx, sy, 17, sweepStart, sweepEnd);
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = isRedSlash ? '#fecaca' : '#ffffff';
      ctx.lineWidth = isRedSlash ? 2.2 : 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(sx, sy, 18.2, sweepStart + 0.08, sweepEnd);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  // 8. Teleport / T1-T2 Assassin X-Slash & .exe BSOD Cyber Slash
  if (eff.type === 'teleport' && eff.targetQ !== undefined && eff.targetR !== undefined) {
    const dest = gameAxialToArenaPixel(eff.targetQ, eff.targetR, 'castle_west');
    const swipeMatch = liveEffects?.find(
      (m) =>
        m.type === 'melee_swipe' &&
        m.team === eff.team &&
        m.q === eff.targetQ &&
        m.r === eff.targetR &&
        m.targetQ !== undefined &&
        m.targetR !== undefined
    );
    const slashCenter =
      swipeMatch?.targetQ !== undefined && swipeMatch?.targetR !== undefined
        ? gameAxialToArenaPixel(swipeMatch.targetQ, swipeMatch.targetR, 'castle_west')
        : dest;
    const dir8 = vectorToDirection8(slashCenter.x - pos.x, slashCenter.y - pos.y);

    ctx.save();
    const blinkColor = eff.team === 'ai' ? '#2EE6D0' : '#C084FC';
    ctx.globalAlpha = Math.max(0, 1 - progress * 0.85);
    ctx.strokeStyle = blinkColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, ARENA_HEX_RADIUS * Math.max(0.08, 0.42 * (1 - progress * 0.7)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(dest.x, dest.y, ARENA_HEX_RADIUS * (0.22 + progress * 0.46), 0, Math.PI * 2);
    ctx.stroke();
    // Crisp 4-point blink burst pixels at origin & landing hex (no dash trail)
    ctx.fillStyle = eff.team === 'ai' ? '#A5F3FC' : '#F3E8FF';
    const spread = Math.round(4 + progress * 8);
    for (const [ox, oy] of [[spread, 0], [-spread, 0], [0, spread], [0, -spread]]) {
      ctx.fillRect(Math.round(pos.x + ox - 1), Math.round(pos.y + oy - 1), 2, 2);
      ctx.fillRect(Math.round(dest.x - ox - 1), Math.round(dest.y - oy - 1), 2, 2);
    }
    ctx.restore();

    if (eff.team === 'ai' || frame12 >= 1) {
      const fxFrame10 = Math.min(9, Math.max(0, Math.floor(progress * 10)));
      const effCanvas =
        eff.team === 'ai'
          ? drawExeCyberSlashBoardEffect(fxFrame10, dir8)
          : drawAssassinShadowSlashBoardEffect(frame12, dir8);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        effCanvas,
        Math.round(slashCenter.x - effSize / 2),
        Math.round(slashCenter.y - effSize / 2),
        effSize,
        effSize
      );
    }
    return;
  }

  if (eff.type === 'shatter') {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - progress * 0.85);
    if (eff.team === 'ai') {
      for (const dir of DIR_ANGLES_RAD) {
        const d = ARENA_HEX_RADIUS * (0.35 + progress * 0.65);
        drawArenaLightning(ctx, pos.x, pos.y, pos.x + Math.cos(dir) * d, pos.y + Math.sin(dir) * d, '#93c5fd');
      }
    } else {
      traceHexPolygon(ctx, pos, ARENA_HEX_RADIUS * 0.75);
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if ((eff.type === 'damage' || eff.type === 'heal') && showDamageNumbers && eff.text) {
    const jitter = hashEffectOffset(eff.id);
    const rise = easeOutCubic(progress) * 26;
    const xPos = pos.x + jitter.dx;
    const yPos = pos.y - 24 - rise + jitter.dy;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - progress * 0.85);
    ctx.font = eff.isCrit ? '700 12px "Press Start 2P", "Pixelify Sans", monospace' : '700 10px "Press Start 2P", "Pixelify Sans", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000000';
    ctx.fillText(eff.text, xPos + 1, yPos + 1);
    ctx.fillStyle =
      eff.type === 'heal'
        ? '#34D399'
        : eff.isCrit
          ? '#F5C542'
          : colorBlindMode
            ? '#F8FAFC'
            : '#f87171';
    ctx.fillText(eff.text, xPos, yPos);
    ctx.restore();
  }
}

const TIER_RANK_ICON_BY_TEAM: Record<Team, Record<1 | 2 | 3, GameUiIconDef | undefined>> = {
  player: {
    1: GAME_UI_ICONS.find((ic) => ic.id === 'rank_humanity_novice'),
    2: GAME_UI_ICONS.find((ic) => ic.id === 'rank_humanity_veteran'),
    3: GAME_UI_ICONS.find((ic) => ic.id === 'rank_humanity_master'),
  },
  ai: {
    1: GAME_UI_ICONS.find((ic) => ic.id === 'rank_machine_gen1'),
    2: GAME_UI_ICONS.find((ic) => ic.id === 'rank_machine_gen2'),
    3: GAME_UI_ICONS.find((ic) => ic.id === 'rank_machine_gen3'),
  },
};

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

export const HexBoardCanvas: React.FC<HexBoardCanvasProps> = ({
  phase,
  playerFormation,
  aiFormation,
  lastKnownAiFormation,
  showLastAiOverlay,
  battleSnapshot,
  selectedUnitId,
  armedBenchClass,
  warningUnitIds,
  settings,
  playerWeights,
  aiWeights,
  analysisWorkerDone = false,
  battleSpeed = 1,
  victoryCelebrating = false,
  battleWinner = null,
  onPortalAnalysisComplete,
  onBattleIntroComplete,
  onPlaceNewUnit,
  onMoveUnit,
  onSelectUnit,
  onRecallUnit,
  onHoverUnit,
  onDragUnitStateChange,
}) => {
  const onPortalAnalysisCompleteRef = useRef(onPortalAnalysisComplete);
  onPortalAnalysisCompleteRef.current = onPortalAnalysisComplete;
  const onBattleIntroCompleteRef = useRef(onBattleIntroComplete);
  onBattleIntroCompleteRef.current = onBattleIntroComplete;
  const victoryStartMsRef = useRef<number | null>(null);

  const barragePreview = useMemo(() => {
    if (!selectedUnitId || !settings.showRangeOverlay || battleSnapshot?.isSuddenDeath) return null;
    let plan;
    if (battleSnapshot && phase === 'BATTLE') {
      const unit = battleSnapshot.units.find(
        (u) => u.id === selectedUnitId && u.classId === 'archer' && u.alive
      );
      if (!unit) return null;
      plan = previewArcherBarrage(battleSnapshot.units, unit, playerWeights, aiWeights);
    } else {
      const enemies = phase === 'PLAN' && showLastAiOverlay ? lastKnownAiFormation : [];
      if (
        !enemies.length ||
        !playerFormation.length ||
        ![...playerFormation, ...enemies].some((u) => u.id === selectedUnitId && u.classId === 'archer')
      ) {
        return null;
      }
      plan = previewOpeningArcherBarrage(
        selectedUnitId,
        playerFormation,
        enemies,
        playerWeights,
        aiWeights
      );
    }
    return plan
      ? {
          origin: plan.origin,
          rays: plan.rays,
          hexKeys: new Set(plan.rays.flatMap(({ hexes }) => hexes.map(({ q, r }) => hexKey(q, r)))),
        }
      : null;
  }, [
    selectedUnitId,
    settings.showRangeOverlay,
    battleSnapshot,
    phase,
    playerFormation,
    aiFormation,
    lastKnownAiFormation,
    showLastAiOverlay,
    playerWeights,
    aiWeights,
  ]);

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState({ width: 880, height: 500 });
  const [hoveredHex, setHoveredHex] = useState<AxialCoord | null>(null);
  const [draggingUnitId, setDraggingUnitId] = useState<string | null>(null);
  const [dragBenchActive, setDragBenchActive] = useState(false);
  const portalDragCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [portalFloatFrame, setPortalFloatFrame] = useState(0);
  const [dragOverlay, setDragOverlay] = useState<{
    unitId: string;
    x: number;
    y: number;
    overBench: boolean;
    inPortal: boolean;
  } | null>(null);

  const arenaAssets = useMemo(() => getArenaAssets(), []);
  const floatingIslandCanvas = useMemo(
    () => makeFloatingIslandCanvas(arenaAssets.outerTerrainByLayout.castle_west),
    [arenaAssets]
  );
  const barrierAssets = useMemo(() => getBarrierAssets(), []);
  const ambienceRef = useRef(createArenaAmbienceState('castle_west'));
  const portalIdleRef = useRef<PortalIdleState>({
    mode: 'dormant',
    frame: 0,
    timer: 0,
    nextEventIn: 2.8,
    himCooldown: 10,
    misfireCount: 0,
  });

  const dragMetaRef = useRef<{
    unitId: string;
    startClientX: number;
    startClientY: number;
    canvasX: number;
    canvasY: number;
    moved: boolean;
    inPortal: boolean;
    animState: 'lift' | 'float';
    frame: number;
    timer: number;
    isMachine: boolean;
    unitX: number;
    unitY: number;
    ufoX: number;
    ufoY: number;
    ufoTilt: number;
    ufoPropFrame: number;
    ufoPropTimer: number;
  } | null>(null);

  const dropAnimsRef = useRef<Map<string, { frame: number; timer: number }>>(new Map());
  const levelUpAnimsRef = useRef<Map<string, { frame: number; timer: number }>>(new Map());
  const prevTiersRef = useRef<Map<string, number>>(new Map());
  const prevPlayerIdsRef = useRef<Set<string>>(new Set());
  const hasInitializedPlanTrackRef = useRef(false);

  const deathRemnantsRef = useRef<DeathRemnant[]>([]);
  const deathSoulsRef = useRef<DeathSoulEffect[]>([]);
  const deathScrapsRef = useRef<DeathScrapPiece[]>([]);
  const wispsRef = useRef<WispParticle[]>([]);
  const hexPulsesRef = useRef<HexPulseWave[]>([]);
  const seenEffectIdsRef = useRef<Set<string>>(new Set());
  const portalAnalysisRef = useRef<PortalAnalysisAnimState | null>(null);
  const battleIntroRef = useRef<BattleIntroState | null>(null);
  const battleIntroCompletedRef = useRef(false);

  const animRef = useRef<{
    lastTick: number | null;
    tweens: Map<string, UnitVisualTween>;
  }>({
    lastTick: null,
    tweens: new Map(),
  });

  useEffect(() => {
    void loadUnitSprites();
  }, []);

  // Track placed unit drops (new units) and tier upgrades (level_up animation!)
  useEffect(() => {
    if (phase !== 'PLAN') {
      prevPlayerIdsRef.current = new Set(playerFormation.map((u) => u.id));
      prevTiersRef.current = new Map(playerFormation.map((u) => [u.id, u.tier]));
      hasInitializedPlanTrackRef.current = true;
      return;
    }
    const nextIds = new Set<string>();
    const nextTiers = new Map<string, number>();
    const canAnimateNewDrop = hasInitializedPlanTrackRef.current;
    for (const u of playerFormation) {
      nextIds.add(u.id);
      nextTiers.set(u.id, u.tier);
      const oldTier = prevTiersRef.current.get(u.id);
      if (oldTier !== undefined && u.tier > oldTier) {
        levelUpAnimsRef.current.set(u.id, { frame: 0, timer: 0 });
      } else if (canAnimateNewDrop && !prevPlayerIdsRef.current.has(u.id)) {
        dropAnimsRef.current.set(u.id, { frame: 0, timer: 0 });
      }
    }
    hasInitializedPlanTrackRef.current = true;
    prevPlayerIdsRef.current = nextIds;
    prevTiersRef.current = nextTiers;
  }, [phase, playerFormation]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        const h = Math.floor(entry.contentRect.height);
        if (w > 60 && h > 60) {
          setSize({ width: w, height: h });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const displayCanvasH = ARENA_CANVAS_H + ISLAND_EXTRA_NATIVE_H * ARENA_SCALE;
  const fitScale = Math.min(size.width / ARENA_CANVAS_W, size.height / displayCanvasH);
  const fitW = Math.max(1, Math.floor(ARENA_CANVAS_W * fitScale));
  const fitH = Math.max(1, Math.floor(displayCanvasH * fitScale));

  const clientToCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { px: 0, py: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      px: ((clientX - rect.left) / Math.max(1, rect.width)) * ARENA_CANVAS_W,
      py: ((clientY - rect.top) / Math.max(1, rect.height)) * displayCanvasH,
    };
  };

  const getHexFromPointer = (clientX: number, clientY: number): AxialCoord | null => {
    const { px, py } = clientToCanvasCoords(clientX, clientY);
    return arenaPixelToGameAxial(px, py, 'castle_west');
  };

  const getHexAnchorRect = (q: number, r: number): HoverAnchorRect | undefined => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const rect = canvas.getBoundingClientRect();
    const px = gameAxialToArenaPixel(q, r, 'castle_west');
    const scaleX = rect.width / ARENA_CANVAS_W;
    const scaleY = rect.height / displayCanvasH;
    const cx = rect.left + px.x * scaleX;
    const cy = rect.top + px.y * scaleY;
    const rx = ARENA_HEX_RADIUS * 0.95 * scaleX;
    const topPad = ARENA_HEX_RADIUS * 1.15 * scaleY;
    const bottomPad = ARENA_HEX_RADIUS * 0.85 * scaleY;
    return {
      left: cx - rx,
      top: cy - topPad,
      right: cx + rx,
      bottom: cy + bottomPad,
    };
  };

  // Re-evaluate battle unit hover whenever the snapshot ticks so moving or slain units clear immediately
  useEffect(() => {
    if (phase !== 'BATTLE') return;
    const pointer = lastPointerRef.current;
    if (
      !pointer ||
      !battleSnapshot ||
      draggingUnitId ||
      dragBenchActive ||
      getActiveBenchDragClass()
    ) {
      setHoveredHex(null);
      onHoverUnit(null);
      return;
    }

    const hex = getHexFromPointer(pointer.x, pointer.y);
    setHoveredHex(hex);
    if (!hex) {
      onHoverUnit(null);
      return;
    }

    const bu: BattleUnitState | undefined = battleSnapshot.units.find(
      (u) => u.alive && u.q === hex.q && u.r === hex.r
    );
    if (bu) {
      onHoverUnit({
        unitId: bu.id,
        team: bu.team,
        classId: bu.classId,
        tier: bu.tier,
        q: bu.q,
        r: bu.r,
        source: 'board',
        hp: bu.hp,
        maxHp: bu.maxHp,
        shield: bu.shield,
        energy: bu.energy,
        maxEnergy: bu.maxEnergy,
        liveUnit: bu,
        allLiveUnits: battleSnapshot.units,
        screenX: pointer.x,
        screenY: pointer.y,
        anchorRect: getHexAnchorRect(bu.q, bu.r),
      });
    } else {
      onHoverUnit(null);
    }
  }, [phase, battleSnapshot, draggingUnitId, dragBenchActive]);

  // Re-evaluate prep unit hover if a unit is recalled or moved underneath a stationary pointer
  useEffect(() => {
    if (phase !== 'PLAN') return;
    const pointer = lastPointerRef.current;
    if (!pointer || draggingUnitId || dragBenchActive || getActiveBenchDragClass()) {
      return;
    }
    const hex = getHexFromPointer(pointer.x, pointer.y);
    if (!hex) {
      onHoverUnit(null);
      return;
    }
    const pu = playerFormation.find((u) => u.q === hex.q && u.r === hex.r);
    if (pu) {
      onHoverUnit({
        unitId: pu.id,
        team: 'player',
        classId: pu.classId,
        tier: pu.tier,
        q: pu.q,
        r: pu.r,
        source: 'board',
        screenX: pointer.x,
        screenY: pointer.y,
        anchorRect: getHexAnchorRect(pu.q, pu.r),
      });
      return;
    }
    if (showLastAiOverlay) {
      const ghost = lastKnownAiFormation.find((u) => u.q === hex.q && u.r === hex.r);
      if (ghost) {
        onHoverUnit({
          unitId: `ghost:${ghost.id}`,
          team: 'ai',
          classId: ghost.classId,
          tier: ghost.tier,
          q: ghost.q,
          r: ghost.r,
          source: 'board',
          screenX: pointer.x,
          screenY: pointer.y,
          anchorRect: getHexAnchorRect(ghost.q, ghost.r),
        });
        return;
      }
    }
    onHoverUnit(null);
  }, [phase, playerFormation, lastKnownAiFormation, showLastAiOverlay, draggingUnitId, dragBenchActive]);

  // Sync combat tweens, death VFX (souls & flying scraps), shield breaks, and hex pulse waves
  useEffect(() => {
    const isBattleView = (phase === 'BATTLE' || phase === 'RESULT') && battleSnapshot !== null;
    const anim = animRef.current;
    if (!isBattleView || !battleSnapshot) {
      anim.lastTick = null;
      anim.tweens.clear();
      deathRemnantsRef.current = [];
      deathSoulsRef.current = [];
      deathScrapsRef.current = [];
      wispsRef.current = [];
      hexPulsesRef.current = [];
      seenEffectIdsRef.current.clear();
      battleIntroRef.current = null;
      battleIntroCompletedRef.current = false;
      return;
    }

    const now = performance.now();
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resetAll =
      anim.lastTick === null ||
      battleSnapshot.tick === 0 ||
      battleSnapshot.tick < anim.lastTick ||
      battleSnapshot.tick - anim.lastTick > 2;

    if (resetAll) {
      anim.tweens.clear();
      deathRemnantsRef.current = [];
      deathSoulsRef.current = [];
      deathScrapsRef.current = [];
      wispsRef.current = [];
      hexPulsesRef.current = [];
      seenEffectIdsRef.current.clear();
      if (phase === 'BATTLE' && battleSnapshot.tick <= 1) {
        if (reduced) {
          battleIntroRef.current = null;
          if (!battleIntroCompletedRef.current) {
            battleIntroCompletedRef.current = true;
            onBattleIntroCompleteRef.current?.();
          }
        } else {
          const { gateX, gateY, portalX, portalY } = getArenaSpawnOrigins('castle_west');
          const castleUnits = battleSnapshot.units
            .filter((u) => u.alive && u.team === 'player')
            .map((u) => ({ u, target: gameAxialToArenaPixel(u.q, u.r, 'castle_west') }))
            .sort((a, b) => b.target.x - a.target.x);
          const portalUnits = battleSnapshot.units
            .filter((u) => u.alive && u.team === 'ai')
            .map((u) => ({ u, target: gameAxialToArenaPixel(u.q, u.r, 'castle_west') }))
            .sort((a, b) => a.target.x - b.target.x);

          const openDur = 0.64;
          const stagger = 0.14;
          const travelDur = 0.42;
          const schedules = new Map<string, BattleIntroUnitSchedule>();

          castleUnits.forEach(({ u, target }, idx) => {
            schedules.set(u.id, {
              unitId: u.id,
              team: u.team,
              classId: u.classId,
              source: 'gate',
              originX: gateX,
              originY: gateY,
              targetX: target.x,
              targetY: target.y,
              startTime: openDur + idx * stagger,
              travelDur,
              landed: false,
              visible: false,
              x: gateX,
              y: gateY,
              glideLiftY: 0,
              facing: 'SE',
              animState: 'move',
              animFrame: 0,
              alpha: 0,
            });
          });

          portalUnits.forEach(({ u, target }, idx) => {
            schedules.set(u.id, {
              unitId: u.id,
              team: u.team,
              classId: u.classId,
              source: 'portal',
              originX: portalX,
              originY: portalY,
              targetX: target.x,
              targetY: target.y,
              startTime: openDur + idx * stagger,
              travelDur,
              landed: false,
              visible: false,
              x: portalX,
              y: portalY,
              glideLiftY: 0,
              facing: 'SW',
              animState: 'move',
              animFrame: 0,
              alpha: 0,
            });
          });

          const maxSideCount = Math.max(castleUnits.length, portalUnits.length, 1);
          const lastLandTime = openDur + (maxSideCount - 1) * stagger + travelDur;
          const closeStart = lastLandTime + 0.16;
          const closeDur = 0.64;

          battleIntroRef.current = {
            elapsed: 0,
            openDur,
            closeStart,
            closeDur,
            totalDur: closeStart + closeDur,
            sparkTimer: 0,
            schedules,
          };
          battleIntroCompletedRef.current = false;
        }
      } else {
        battleIntroRef.current = null;
        if (battleSnapshot.tick > 1 && !battleIntroCompletedRef.current) {
          battleIntroCompletedRef.current = true;
          onBattleIntroCompleteRef.current?.();
        }
      }
      for (const u of battleSnapshot.units) {
        const openingVanish = !reduced && u.classId === 'assassin' && u.vanishTicks > 0;
        const openingProvocation =
          !reduced &&
          u.classId === 'knight' &&
          battleSnapshot.tick <= 2 &&
          battleSnapshot.effects.some(
            (eff) => eff.type === 'taunt_ring' && eff.team === u.team && eff.q === u.q && eff.r === u.r
          );
        anim.tweens.set(u.id, {
          fromQ: u.q,
          fromR: u.r,
          toQ: u.q,
          toR: u.r,
          moveStartMs: now,
          moveDurationMs: 0,
          hpGhostStart: u.hp,
          hpGhostDropMs: now,
          lastHp: u.hp,
          lastShield: u.shield,
          lastAttackCount: u.attackCount,
          lastEnergy: u.energy,
          lastAlive: u.alive,
          lastFrenzyTicks: u.frenzyTicks,
          lastAtkSpeedStacks: u.atkSpeedStacks,
          lastKillVanishTicks: u.killVanishTicks,
          passiveStartMs: openingVanish || openingProvocation ? now : undefined,
          passiveDurationMs: openingVanish || openingProvocation ? 640 : undefined,
          wasCastMovementLocked: Boolean(u.activeCast?.locksMovement),
          activeCastKind: u.activeCast?.locksMovement ? u.activeCast.kind : undefined,
          activeCastAbilityId: u.activeCast?.locksMovement ? u.activeCast.abilityId : undefined,
        });
      }
      anim.lastTick = battleSnapshot.tick;
      return;
    }

    // Trigger hex pulse waves for new taunt / aegis / cleave effects and collect new effects for passives
    const newEffectsThisTick: VisualEffect[] = [];
    for (const eff of battleSnapshot.effects) {
      if (seenEffectIdsRef.current.has(eff.id)) continue;
      seenEffectIdsRef.current.add(eff.id);
      newEffectsThisTick.push(eff);
      if (eff.type === 'taunt_ring' || eff.type === 'aoe_ring') {
        hexPulsesRef.current.push({
          originQ: eff.q,
          originR: eff.r,
          age: 0,
          duration: eff.type === 'aoe_ring' ? 0.65 : 0.72,
          maxRing: 2,
          color: eff.team === 'ai' ? 'red' : 'blue',
        });
      } else if (eff.type === 'barbarian_cleave') {
        hexPulsesRef.current.push({
          originQ: eff.q,
          originR: eff.r,
          age: 0,
          duration: 0.56,
          maxRing: 1,
          color: 'orange',
        });
      }
    }

    for (const u of battleSnapshot.units) {
      const prev = anim.tweens.get(u.id);
      if (!prev) {
        const openingVanish = !reduced && u.classId === 'assassin' && u.vanishTicks > 0;
        anim.tweens.set(u.id, {
          fromQ: u.q,
          fromR: u.r,
          toQ: u.q,
          toR: u.r,
          moveStartMs: now,
          moveDurationMs: 0,
          hpGhostStart: u.hp,
          hpGhostDropMs: now,
          lastHp: u.hp,
          lastShield: u.shield,
          lastAttackCount: u.attackCount,
          lastEnergy: u.energy,
          lastAlive: u.alive,
          lastFrenzyTicks: u.frenzyTicks,
          lastAtkSpeedStacks: u.atkSpeedStacks,
          lastKillVanishTicks: u.killVanishTicks,
          passiveStartMs: openingVanish ? now : undefined,
          passiveDurationMs: openingVanish ? 640 : undefined,
          wasCastMovementLocked: Boolean(u.activeCast?.locksMovement),
          activeCastKind: u.activeCast?.locksMovement ? u.activeCast.kind : undefined,
          activeCastAbilityId: u.activeCast?.locksMovement ? u.activeCast.abilityId : undefined,
        });
        continue;
      }

      let curQ = prev.toQ;
      let curR = prev.toR;
      if (prev.moveDurationMs > 0) {
        const mt = easeOutCubic((now - prev.moveStartMs) / prev.moveDurationMs);
        curQ = prev.fromQ + (prev.toQ - prev.fromQ) * mt;
        curR = prev.fromR + (prev.toR - prev.fromR) * mt;
      }

      const shadowSlashCast =
        u.classId === 'assassin' &&
        u.tier === 3 &&
        battleSnapshot.effects.some(
          ({ shadowSlash }) =>
            shadowSlash?.assassinId === u.id &&
            shadowSlash.timestampMs === battleSnapshot.elapsedMs
        );
      const teleportCast =
        u.classId === 'assassin' &&
        !shadowSlashCast &&
        (newEffectsThisTick.some(
          (eff) =>
            eff.type === 'teleport' &&
            eff.team === u.team &&
            eff.targetQ === u.q &&
            eff.targetR === u.r
        ) ||
          (prev.lastEnergy >= u.maxEnergy && u.energy === 0));
      if (shadowSlashCast || teleportCast) prev.lungeStartMs = undefined;

      const speedScale = Math.max(0.5, battleSpeed);
      const activeStationaryCast = !reduced && u.alive && u.activeCast?.locksMovement ? u.activeCast : null;
      const enteredStationaryCast = Boolean(activeStationaryCast && !prev.wasCastMovementLocked);
      const changedStationaryCast = Boolean(
        activeStationaryCast &&
          (prev.activeCastAbilityId !== activeStationaryCast.abilityId ||
            prev.activeCastKind !== activeStationaryCast.kind)
      );

      if (reduced || shadowSlashCast || teleportCast || enteredStationaryCast) {
        // Settle onto the occupied hex cleanly when entering a stationary cast so there is no visual slide.
        prev.fromQ = u.q;
        prev.fromR = u.r;
        prev.toQ = u.q;
        prev.toR = u.r;
        prev.moveDurationMs = 0;
        prev.lungeStartMs = undefined;
      } else if (u.q !== prev.toQ || u.r !== prev.toR) {
        // Forced displacement (e.g., Barbarian T3 knockback) can still move an already cast-locked unit.
        const stepDist = hexDistance({ q: prev.toQ, r: prev.toR }, { q: u.q, r: u.r });
        prev.fromQ = curQ;
        prev.fromR = curR;
        prev.toQ = u.q;
        prev.toR = u.r;
        prev.moveStartMs = now;
        prev.moveDurationMs = Math.max(55, Math.round((stepDist > 1 ? 95 : 155) / speedScale));
      } else if (activeStationaryCast) {
        // Already cast-locked on the same hex: ensure no residual movement glide persists.
        prev.fromQ = u.q;
        prev.fromR = u.r;
        prev.toQ = u.q;
        prev.toR = u.r;
        prev.moveDurationMs = 0;
      }

      const currentGhost =
        prev.hpGhostStart > prev.lastHp
          ? prev.lastHp +
            (prev.hpGhostStart - prev.lastHp) *
              (1 - easeOutCubic((now - prev.hpGhostDropMs) / 340))
          : prev.lastHp;
      if (u.hp < prev.lastHp) {
        prev.hpGhostStart = Math.max(currentGhost, prev.lastHp);
        prev.hpGhostDropMs = now;
      } else if (u.hp > prev.lastHp) {
        prev.hpGhostStart = u.hp;
        prev.hpGhostDropMs = now;
      }

      if (prev.lastShield > 0 && u.shield <= 0 && u.alive) {
        prev.barrierBreakStartMs = now;
      }

      if (!reduced && u.alive && u.attackCount > prev.lastAttackCount) {
        prev.attackStartMs = now;
        if (u.range === 1 && u.targetId) {
          const tgt = battleSnapshot.units.find((e) => e.id === u.targetId);
          if (tgt) {
            prev.lungeToQ = tgt.q;
            prev.lungeToR = tgt.r;
            prev.lungeStartMs = now;
          }
        }
      }

      const castSuperThisTick =
        !reduced && !shadowSlashCast && u.alive && prev.lastEnergy >= u.maxEnergy && u.energy === 0;
      if (activeStationaryCast) {
        const castDurationRealMs = Math.max(
          150,
          Math.round((activeStationaryCast.durationTicks * CLASS_BALANCE.tickMs) / speedScale)
        );
        if (enteredStationaryCast || changedStationaryCast || (activeStationaryCast.kind === 'super' && castSuperThisTick)) {
          if (activeStationaryCast.kind === 'super') {
            prev.superStartMs = now;
            prev.superDurationMs = castDurationRealMs;
          } else {
            prev.passiveStartMs = now;
            prev.passiveDurationMs = castDurationRealMs;
          }
        }
      } else if (castSuperThisTick) {
        const spec = getUnitAnimationSpec(u.team, u.classId, 'super');
        const totalFrames = spec.frameCount || getUnitAnimFrameCount(getSpriteSuiteUnitDef(u.team, u.classId), 'super');
        prev.superStartMs = now;
        prev.superDurationMs = Math.round((totalFrames >= 12 ? 780 : 540) / speedScale);
      }

      // Passive animations for all 10 units (Provocation, Frenzy, Vanish, Rapid Rhythm, Cascade/Chain)
      if (!reduced && !castSuperThisTick && !activeStationaryCast && u.alive) {
        const targetUnit = u.targetId
          ? battleSnapshot.units.find((e) => e.id === u.targetId)
          : undefined;
        const knightProvocation =
          u.classId === 'knight' &&
          newEffectsThisTick.some(
            (eff) => eff.type === 'taunt_ring' && eff.team === u.team && eff.q === u.q && eff.r === u.r
          );
        const barbarianFrenzy =
          u.classId === 'barbarian' && prev.lastFrenzyTicks === 0 && u.frenzyTicks > 0;
        const assassinVanish =
          u.classId === 'assassin' &&
          ((battleSnapshot.tick <= 2 && u.vanishTicks > 0 && prev.passiveStartMs === undefined) ||
            (u.killVanishTicks > prev.lastKillVanishTicks && u.killVanishTicks > 0));
        const archerRapidRhythm =
          u.classId === 'archer' && u.atkSpeedStacks > prev.lastAtkSpeedStacks;
        const mageCascade =
          u.classId === 'mage' &&
          u.attackCount > prev.lastAttackCount &&
          newEffectsThisTick.some(
            (eff) =>
              eff.type === 'splash_arc' &&
              eff.team === u.team &&
              (targetUnit ? eff.q === targetUnit.q && eff.r === targetUnit.r : true)
          );

        if (knightProvocation || barbarianFrenzy || assassinVanish) {
          prev.passiveStartMs = now;
          prev.passiveDurationMs = Math.round(640 / speedScale);
        } else if (archerRapidRhythm || mageCascade) {
          prev.passiveStartMs = now + Math.round(240 / speedScale);
          prev.passiveDurationMs = Math.round(640 / speedScale);
        }
      }

      prev.wasCastMovementLocked = Boolean(activeStationaryCast);
      prev.activeCastKind = activeStationaryCast?.kind;
      prev.activeCastAbilityId = activeStationaryCast?.abilityId;

      // Death animation + Humanity Rising Pixel Soul / Machine Flying Scrap burst!
      if (!reduced && prev.lastAlive && !u.alive) {
        const pt = gameAxialToArenaPixel(u.q, u.r, 'castle_west');
        const facing8 = facingAngleToDirection8(hexDirIndexToAngleRad(u.facingDir));
        deathRemnantsRef.current.push({
          id: u.id,
          classId: u.classId,
          team: u.team,
          x: pt.x,
          y: pt.y,
          facing: facing8,
          startMs: now,
          deathAnimDurMs: 640,
          remnantDurMs: 500,
        });
        if (u.team === 'player') {
          deathSoulsRef.current.push({
            x: pt.x,
            y: pt.y - 8,
            vx: (Math.random() - 0.5) * 10,
            vy: -36,
            age: 0,
            maxAge: 1.45,
            seed: Math.random() * 10,
          });
          const soulCols = ['#ffffff', '#e0f2fe', '#bae6fd', '#7dd3fc'];
          for (let k = 0; k < 6; k++) {
            wispsRef.current.push({
              x: pt.x + (Math.random() - 0.5) * 14,
              y: pt.y - 4 + (Math.random() - 0.5) * 8,
              vx: (Math.random() - 0.5) * 16,
              vy: -28 - Math.random() * 18,
              size: 2.3,
              life: 0.65 + Math.random() * 0.35,
              maxLife: 1.0,
              color: soulCols[k % soulCols.length],
            });
          }
        } else {
          const kinds: DeathScrapPiece['kind'][] = ['gear', 'plate', 'bolt', 'coil'];
          for (let k = 0; k < 10; k++) {
            const ang = (k / 10) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
            const spd = 48 + Math.random() * 58;
            deathScrapsRef.current.push({
              kind: kinds[k % kinds.length],
              x: pt.x + (Math.random() - 0.5) * 8,
              y: pt.y - 6 + (Math.random() - 0.5) * 6,
              vx: Math.cos(ang) * spd,
              vy: -65 - Math.random() * 75,
              groundY: pt.y + 10 + Math.random() * 9,
              bounced: false,
              angle: Math.random() * Math.PI * 2,
              spin: (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 8),
              age: 0,
              maxAge: 1.35 + Math.random() * 0.45,
            });
          }
          for (let k = 0; k < 6; k++) {
            const ang = (k / 6) * Math.PI * 2;
            wispsRef.current.push({
              x: pt.x + (Math.random() - 0.5) * 8,
              y: pt.y - 8,
              vx: Math.cos(ang) * 46,
              vy: -24 + Math.sin(ang) * 20,
              size: 2.5,
              life: 0.35,
              maxLife: 0.35,
              color: k % 2 === 0 ? '#2EE6D0' : '#D97706',
            });
          }
        }
      }

      prev.lastHp = u.hp;
      prev.lastShield = u.shield;
      prev.lastAttackCount = u.attackCount;
      prev.lastEnergy = u.energy;
      prev.lastAlive = u.alive;
      prev.lastFrenzyTicks = u.frenzyTicks;
      prev.lastAtkSpeedStacks = u.atkSpeedStacks;
      prev.lastKillVanishTicks = u.killVanishTicks;
    }

    anim.lastTick = battleSnapshot.tick;
  }, [phase, battleSnapshot, battleSpeed]);

  // Keep latest reactive state accessible to the 60fps RAF loop without restarting RAF
  const stateRef = useRef({
    phase,
    playerFormation,
    aiFormation,
    lastKnownAiFormation,
    showLastAiOverlay,
    battleSnapshot,
    selectedUnitId,
    armedBenchClass,
    warningUnitIds,
    settings,
    barragePreview,
    playerWeights,
    aiWeights,
    analysisWorkerDone,
    battleSpeed,
    victoryCelebrating,
    battleWinner,
    hoveredHex,
    draggingUnitId,
    dragBenchActive,
  });
  stateRef.current = {
    phase,
    playerFormation,
    aiFormation,
    lastKnownAiFormation,
    showLastAiOverlay,
    battleSnapshot,
    selectedUnitId,
    armedBenchClass,
    warningUnitIds,
    settings,
    barragePreview,
    playerWeights,
    aiWeights,
    analysisWorkerDone,
    battleSpeed,
    victoryCelebrating,
    battleWinner,
    hoveredHex,
    draggingUnitId,
    dragBenchActive,
  };

  // Continuous 60fps Hex Arena render loop (runs ambient critters, weather, portal, idle breathing & FX)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const st = stateRef.current;
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const isBattleView =
        (st.phase === 'BATTLE' || st.phase === 'RESULT') && st.battleSnapshot !== null;
      const isCombatActive =
        st.phase === 'BATTLE' &&
        st.battleSnapshot !== null &&
        st.battleSnapshot.units.some((u) => u.alive);

      if (!reduced) {
        stepArenaAmbience(ambienceRef.current, rawDt, 'castle_west', isCombatActive);

        // Step drag / drop / level_up animations
        if (st.phase === 'PLAN') {
          const drag = dragMetaRef.current;
          if (drag) {
            drag.timer += rawDt;
            drag.ufoPropTimer += rawDt;
            if (drag.ufoPropTimer >= 0.055) {
              drag.ufoPropTimer = 0;
              drag.ufoPropFrame = (drag.ufoPropFrame + 1) % 5;
            }
            const stepTime = drag.animState === 'lift' ? 0.055 : 0.09;
            if (drag.timer >= stepTime) {
              drag.timer = 0;
              if (drag.animState === 'lift') {
                if (drag.frame < 7) drag.frame++;
                else {
                  drag.animState = 'float';
                  drag.frame = 0;
                }
              } else {
                drag.frame = (drag.frame + 1) % 8;
              }
            }
            if (drag.isMachine && drag.moved) {
              const beamEngaged = drag.animState === 'float' || drag.frame >= 2;
              const targetUfoX = beamEngaged ? drag.canvasX : drag.unitX;
              const targetUfoY = beamEngaged
                ? drag.canvasY - 34
                : drag.unitY - (drag.frame === 0 ? 40 : 35);
              const prevUfoX = drag.ufoX;
              const ufoFollow = 1 - Math.exp(-(beamEngaged ? 26 : 18) * rawDt);
              drag.ufoX += (targetUfoX - drag.ufoX) * ufoFollow;
              drag.ufoY += (targetUfoY - drag.ufoY) * ufoFollow;
              const ufoVx = rawDt > 0.001 ? (drag.ufoX - prevUfoX) / rawDt : 0;
              const desiredTilt = Math.max(-1, Math.min(1, ufoVx / 240));
              drag.ufoTilt += (desiredTilt - drag.ufoTilt) * (1 - Math.exp(-14 * rawDt));
              if (beamEngaged) {
                const targetBotX = drag.ufoX;
                const targetBotY = drag.ufoY + 34;
                const unitFollow =
                  1 - Math.exp(-(drag.animState === 'float' ? 8.5 : 6.5) * rawDt);
                drag.unitX += (targetBotX - drag.unitX) * unitFollow;
                drag.unitY += (targetBotY - drag.unitY) * unitFollow;
                const dxLag = drag.unitX - targetBotX;
                const dyLag = drag.unitY - targetBotY;
                const distLag = Math.hypot(dxLag, dyLag);
                if (distLag > 30) {
                  drag.unitX = targetBotX + (dxLag / distLag) * 30;
                  drag.unitY = targetBotY + (dyLag / distLag) * 30;
                }
              }
            } else if (drag.moved) {
              drag.unitX = drag.canvasX;
              drag.unitY = drag.canvasY;
            }
          }

          for (const [uid, drop] of dropAnimsRef.current.entries()) {
            drop.timer += rawDt;
            if (drop.timer >= 0.065) {
              drop.timer = 0;
              if (drop.frame < 7) drop.frame++;
              else dropAnimsRef.current.delete(uid);
            }
          }
          for (const [uid, lvl] of levelUpAnimsRef.current.entries()) {
            lvl.timer += rawDt;
            if (lvl.timer >= 0.085) {
              lvl.timer = 0;
              if (lvl.frame < 7) lvl.frame++;
              else levelUpAnimsRef.current.delete(uid);
            }
          }
        }

        // Step Portal Idle (dormant / misfire / rare H.I.M. crimson eyes)
        const pIdle = portalIdleRef.current;
        if (pIdle.himCooldown > 0) pIdle.himCooldown = Math.max(0, pIdle.himCooldown - rawDt);
        if (pIdle.mode === 'dormant') {
          pIdle.nextEventIn -= rawDt;
          if (pIdle.nextEventIn <= 0) {
            const triggerHimEyes =
              pIdle.misfireCount >= 1 && pIdle.himCooldown <= 0 && Math.random() < 0.14;
            if (triggerHimEyes) {
              pIdle.mode = 'him_eyes';
              pIdle.himCooldown = 22;
            } else {
              pIdle.mode = 'misfire';
              pIdle.misfireCount++;
            }
            pIdle.frame = 0;
            pIdle.timer = 0;
          }
        } else {
          const stepSec = pIdle.mode === 'him_eyes' ? 0.17 : 0.105;
          pIdle.timer += rawDt;
          if (pIdle.timer >= stepSec) {
            pIdle.timer -= stepSec;
            pIdle.frame++;
            if (pIdle.frame >= PORTAL_FRAMES) {
              pIdle.mode = 'dormant';
              pIdle.frame = 0;
              pIdle.timer = 0;
              pIdle.nextEventIn = 3.2 + Math.random() * 3.4;
            }
          }
        }

        // Step Hex Pulses, Death Remnants, Souls, Scraps, Wisps
        hexPulsesRef.current = hexPulsesRef.current
          .map((hp) => ({ ...hp, age: hp.age + rawDt }))
          .filter((hp) => hp.age < hp.duration);

        deathRemnantsRef.current = deathRemnantsRef.current.filter(
          (r) => now - r.startMs < r.deathAnimDurMs + r.remnantDurMs
        );

        deathSoulsRef.current = deathSoulsRef.current
          .map((s) => ({
            ...s,
            x: s.x + s.vx * rawDt,
            y: s.y + s.vy * rawDt,
            age: s.age + rawDt,
          }))
          .filter((s) => s.age < s.maxAge);

        deathScrapsRef.current = deathScrapsRef.current
          .map((p) => {
            const age = p.age + rawDt;
            let vy = p.vy + 330 * rawDt;
            const x = p.x + p.vx * rawDt;
            let y = p.y + vy * rawDt;
            let vx = p.vx;
            let bounced = p.bounced;
            let spin = p.spin;
            if (y >= p.groundY) {
              y = p.groundY;
              if (!bounced && Math.abs(vy) > 35) {
                vy = -vy * 0.36;
                vx *= 0.62;
                bounced = true;
              } else {
                vy = 0;
                vx *= Math.pow(0.05, rawDt);
                spin *= Math.pow(0.05, rawDt);
              }
            }
            return {
              ...p,
              x,
              y,
              vx,
              vy,
              bounced,
              spin,
              angle: p.angle + spin * rawDt,
              age,
            };
          })
          .filter((p) => p.age < p.maxAge);

        wispsRef.current = wispsRef.current
          .map((w) => ({
            ...w,
            x: w.x + w.vx * rawDt,
            y: w.y + w.vy * rawDt,
            vx: w.vx * Math.pow(w.groundDust ? 0.18 : 0.25, rawDt),
            vy: w.groundDust ? w.vy * Math.pow(0.18, rawDt) : w.vy - 18 * rawDt,
            life: w.life - rawDt,
          }))
          .filter((w) => w.life > 0);
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        if (canvas.width !== ARENA_CANVAS_W || canvas.height !== displayCanvasH) {
          canvas.width = ARENA_CANVAS_W;
          canvas.height = displayCanvasH;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, ARENA_CANVAS_W, displayCanvasH);
        drawFloatingIslandVoidEffects(ctx, now, ARENA_CANVAS_W, displayCanvasH, reduced);

        // Step GA / PSO H.I.M. Eye Portal Analysis state
        let analysisPortalCanvas: HTMLCanvasElement | null = null;
        if (st.phase === 'AI_PREPARING' || st.phase === 'PSO_TUNING') {
          const kind: PortalAnalysisKind = st.phase === 'AI_PREPARING' ? 'ga' : 'pso';
          let pa = portalAnalysisRef.current;
          if (!pa || pa.phase !== st.phase) {
            pa = {
              phase: st.phase,
              kind,
              startMs: now,
              doneStartMs: null,
              completedNotified: false,
            };
            portalAnalysisRef.current = pa;
          }
          if (reduced) {
            if (st.analysisWorkerDone && now - pa.startMs >= 450 && !pa.completedNotified) {
              pa.completedNotified = true;
              onPortalAnalysisCompleteRef.current?.();
            }
          } else {
            const elapsedSec = (now - pa.startMs) / 1000;
            let doneElapsedSec = pa.doneStartMs !== null ? (now - pa.doneStartMs) / 1000 : -1;
            let res = drawTimePortalAnalysisCanvas(
              pa.kind,
              elapsedSec,
              Boolean(st.analysisWorkerDone),
              doneElapsedSec
            );
            if (pa.doneStartMs === null && res.readyToLatchDone && st.analysisWorkerDone) {
              pa.doneStartMs = now;
              doneElapsedSec = 0;
              res = drawTimePortalAnalysisCanvas(pa.kind, elapsedSec, true, doneElapsedSec);
            }
            analysisPortalCanvas = res.canvas;
            if (res.finished && !pa.completedNotified) {
              pa.completedNotified = true;
              onPortalAnalysisCompleteRef.current?.();
            }
          }
        } else {
          portalAnalysisRef.current = null;
        }

        // Step Battle Intro Castle Gate & Time Portal unit spew-out deployment
        if (st.phase === 'BATTLE' && battleIntroRef.current) {
          const intro = battleIntroRef.current;
          if ((st.battleSnapshot?.tick ?? 0) > 1 || reduced) {
            battleIntroRef.current = null;
            if (!battleIntroCompletedRef.current) {
              battleIntroCompletedRef.current = true;
              onBattleIntroCompleteRef.current?.();
            }
          } else {
            const speedMult = st.battleSpeed === 2 ? 1.35 : st.battleSpeed === 0.5 ? 0.65 : 1.0;
            const introDt = rawDt * speedMult;
            intro.elapsed += introDt;
            intro.sparkTimer -= introDt;

            if (
              intro.elapsed >= intro.openDur &&
              intro.elapsed < intro.closeStart &&
              intro.sparkTimer <= 0
            ) {
              intro.sparkTimer = 0.06;
              const { gateX, gateY, portalX, portalY } = getArenaSpawnOrigins('castle_west');
              for (let k = 0; k < 2; k++) {
                const pyOff = (Math.random() - 0.5) * 38;
                wispsRef.current.push({
                  x: portalX - (8 + Math.random() * 14),
                  y: portalY + pyOff,
                  vx: -(70 + Math.random() * 65),
                  vy: (Math.random() - 0.5) * 26 - pyOff * 0.25,
                  size: k === 0 ? 3.2 : 2.3,
                  life: 0.34,
                  maxLife: 0.34,
                  color: k === 0 ? '#E2FFFC' : '#2EE6D0',
                });
              }
              wispsRef.current.push({
                x: gateX + (6 + Math.random() * 10),
                y: gateY + 6 + (Math.random() - 0.5) * 14,
                vx: 28 + Math.random() * 24,
                vy: -8 - Math.random() * 12,
                size: 2.5,
                life: 0.36,
                maxLife: 0.36,
                color: Math.random() < 0.5 ? '#fde047' : '#d4c8a6',
                groundDust: true,
              });
            }

            for (const sched of intro.schedules.values()) {
              const suiteDef = getSpriteSuiteUnitDef(sched.team, sched.classId);
              if (intro.elapsed < sched.startTime) {
                sched.visible = false;
                sched.x = sched.originX;
                sched.y = sched.originY;
                sched.glideLiftY = 0;
                sched.alpha = 0;
              } else if (intro.elapsed < sched.startTime + sched.travelDur) {
                sched.visible = true;
                const rawT = (intro.elapsed - sched.startTime) / sched.travelDur;
                const ease = 1 - Math.pow(1 - rawT, 2.2);
                sched.x = sched.originX + (sched.targetX - sched.originX) * ease;
                sched.y = sched.originY + (sched.targetY - sched.originY) * ease;
                sched.alpha = Math.min(1, (intro.elapsed - sched.startTime) / 0.1);
                sched.facing = vectorToDirection8(
                  sched.targetX - sched.originX,
                  sched.targetY - sched.originY
                );
                sched.animState = 'move';
                sched.animFrame =
                  Math.floor(intro.elapsed / 0.065) % getUnitAnimFrameCount(suiteDef, 'move');

                if (sched.source === 'portal') {
                  sched.glideLiftY = -Math.sin(rawT * Math.PI) * 26;
                  if (Math.random() < 0.65) {
                    wispsRef.current.push({
                      x: sched.x + (Math.random() - 0.5) * 10,
                      y: sched.y + sched.glideLiftY + 4,
                      vx: -(sched.targetX - sched.originX) * 0.18 + (Math.random() - 0.5) * 20,
                      vy: -10 - Math.random() * 14,
                      size: 2.6,
                      life: 0.28,
                      maxLife: 0.28,
                      color: Math.random() < 0.45 ? '#E2FFFC' : '#2EE6D0',
                    });
                  }
                } else {
                  sched.glideLiftY = isSpriteSuiteFloatingUnit(suiteDef.id)
                    ? -4
                    : -Math.abs(Math.sin(rawT * Math.PI * 3)) * 4.5;
                  if (Math.random() < 0.38) {
                    wispsRef.current.push({
                      x: sched.x + (Math.random() - 0.5) * 10,
                      y: sched.y + 10,
                      vx: (Math.random() - 0.5) * 16,
                      vy: -6 - Math.random() * 8,
                      size: 2.4,
                      life: 0.26,
                      maxLife: 0.26,
                      color: '#cbd5e1',
                      groundDust: true,
                    });
                  }
                }
              } else {
                sched.visible = true;
                sched.x = sched.targetX;
                sched.y = sched.targetY;
                sched.glideLiftY = 0;
                sched.alpha = 1;
                sched.facing = sched.team === 'ai' ? 'SW' : 'SE';
                sched.animState = 'idle';
                sched.animFrame = 0;
                if (!sched.landed) {
                  sched.landed = true;
                  const landCols =
                    sched.source === 'portal'
                      ? ['#2EE6D0', '#5EEAD4', '#E2FFFC', '#32677C']
                      : ['#fde047', '#cbd5e1', '#94a3b8', '#e2e8f0'];
                  for (let k = 0; k < 8; k++) {
                    const ang = (k / 8) * Math.PI * 2;
                    wispsRef.current.push({
                      x: sched.targetX + Math.cos(ang) * 7,
                      y: sched.targetY + 8 + Math.sin(ang) * 4,
                      vx: Math.cos(ang) * 34,
                      vy: Math.sin(ang) * 18 - 6,
                      size: k % 2 === 0 ? 3.0 : 2.2,
                      life: 0.35,
                      maxLife: 0.35,
                      color: landCols[k % landCols.length],
                      groundDust: sched.source === 'gate',
                    });
                  }
                }
              }
            }

            if (intro.elapsed >= intro.totalDur) {
              battleIntroRef.current = null;
              if (!battleIntroCompletedRef.current) {
                battleIntroCompletedRef.current = true;
                onBattleIntroCompleteRef.current?.();
              }
            }
          }
        }

        // Determine Gatehouse & Time Portal states seamlessly per phase
        let portalMode: PortalAnimMode = 'dormant';
        let portalFrameIdx = reduced ? 0 : Math.floor(now / 180) % PORTAL_FRAMES;
        let gateMode: GatehouseAnimMode = 'closed';
        let gateFrameIdx = reduced ? 0 : Math.floor(now / 210) % 4;

        if (st.phase === 'BATTLE' && battleIntroRef.current) {
          const intro = battleIntroRef.current;
          if (intro.elapsed < intro.openDur) {
            const f = Math.min(7, Math.floor((intro.elapsed / intro.openDur) * 8));
            portalMode = 'activating';
            portalFrameIdx = f;
            gateMode = 'opening';
            gateFrameIdx = f;
          } else if (intro.elapsed < intro.closeStart) {
            const f = Math.floor((intro.elapsed - intro.openDur) / 0.08) % 8;
            portalMode = 'active';
            portalFrameIdx = f;
            gateMode = 'open';
            gateFrameIdx = f;
          } else {
            const f = Math.min(
              7,
              Math.floor(((intro.elapsed - intro.closeStart) / Math.max(0.01, intro.closeDur)) * 8)
            );
            portalMode = 'deactivating';
            portalFrameIdx = f;
            gateMode = 'closing';
            gateFrameIdx = f;
          }
        } else if (st.phase === 'BATTLE' && portalIdleRef.current.mode !== 'dormant') {
          portalMode = portalIdleRef.current.mode;
          portalFrameIdx = Math.min(PORTAL_FRAMES - 1, portalIdleRef.current.frame);
        } else if (st.phase === 'RESULT' && st.battleSnapshot) {
          const pAlive = st.battleSnapshot.units.some((u) => u.alive && u.team === 'player');
          const aAlive = st.battleSnapshot.units.some((u) => u.alive && u.team === 'ai');
          if (aAlive && !pAlive) {
            portalMode = 'him_eyes';
            portalFrameIdx = reduced ? 4 : Math.floor(now / 170) % PORTAL_FRAMES;
          }
        }

        // 0. Unified 3D Floating Island Outer Terrain + Wreck Lights + Back Keep & Crash Perimeter
        ctx.drawImage(
          floatingIslandCanvas,
          0,
          0,
          ARENA_CANVAS_W,
          displayCanvasH
        );
        drawOuterWreckFlickerLights(ctx, now, ARENA_SCALE, 'castle_west');
        drawArenaKeepLayer(ctx, arenaAssets, 'castle_west', 'back', now, gateMode, gateFrameIdx);
        drawArenaCrashLayer(ctx, arenaAssets, 'castle_west', 'back', now);

        // Determine inspect unit for tactical overlays (Range, Mage Cluster, Facing Arcs, 1st Target)
        let inspectUnit: {
          id: string;
          q: number;
          r: number;
          range: number;
          facingDir: number;
          team: Team;
          classId: UnitClassId;
        } | null = null;
        const visibleAiForInspect =
          st.phase === 'PLAN' && st.showLastAiOverlay ? st.lastKnownAiFormation : [];

        if (isBattleView && st.battleSnapshot) {
          const target =
            st.battleSnapshot.units.find((u) => u.alive && u.id === st.selectedUnitId) ??
            (st.hoveredHex
              ? st.battleSnapshot.units.find(
                  (u) => u.alive && u.q === st.hoveredHex!.q && u.r === st.hoveredHex!.r
                )
              : undefined);
          if (target) {
            inspectUnit = {
              id: target.id,
              q: target.q,
              r: target.r,
              range: target.range,
              facingDir: target.facingDir,
              team: target.team,
              classId: target.classId,
            };
          }
        } else {
          const pTarget =
            st.playerFormation.find((u) => u.id === st.selectedUnitId) ??
            (st.hoveredHex
              ? st.playerFormation.find(
                  (u) => u.q === st.hoveredHex!.q && u.r === st.hoveredHex!.r
                )
              : undefined);
          const aTarget = !pTarget
            ? visibleAiForInspect.find((u) => u.id === st.selectedUnitId) ??
              (st.hoveredHex
                ? visibleAiForInspect.find(
                    (u) => u.q === st.hoveredHex!.q && u.r === st.hoveredHex!.r
                  )
                : undefined)
            : undefined;
          const found = pTarget ?? aTarget;
          if (found) {
            const team: Team = pTarget ? 'player' : 'ai';
            inspectUnit = {
              id: found.id,
              q: found.q,
              r: found.r,
              range: CLASS_DEFS[found.classId].range,
              facingDir: defaultFacingDir(team),
              team,
              classId: found.classId,
            };
          }
        }

        const frontHexKeys = new Set<string>();
        const rearHexKeys = new Set<string>();
        if (inspectUnit && st.settings.showFacingArcs) {
          for (const d of getFrontDirs(inspectUnit.facingDir)) {
            frontHexKeys.add(hexKey(inspectUnit.q + HEX_DIRS[d].q, inspectUnit.r + HEX_DIRS[d].r));
          }
          for (const d of getRearDirs(inspectUnit.facingDir)) {
            rearHexKeys.add(hexKey(inspectUnit.q + HEX_DIRS[d].q, inspectUnit.r + HEX_DIRS[d].r));
          }
        }

        const selectedHexKey =
          inspectUnit && inspectUnit.id === st.selectedUnitId
            ? hexKey(inspectUnit.q, inspectUnit.r)
            : null;
        const ghostHexKeys = new Set(
          st.phase === 'PLAN' && st.showLastAiOverlay
            ? st.lastKnownAiFormation.map((u) => hexKey(u.q, u.r))
            : []
        );

        let targetHexKey: string | null = null;
        const mageClusterKeys = new Set<string>();
        if (isBattleView && st.battleSnapshot && inspectUnit) {
          const liveSrc = st.battleSnapshot.units.find(
            (u) => u.alive && u.id === inspectUnit!.id
          );
          const liveTgt = liveSrc?.targetId
            ? st.battleSnapshot.units.find((u) => u.alive && u.id === liveSrc.targetId)
            : null;
          const pUnits = st.battleSnapshot.units
            .filter((u) => u.alive && u.team === 'player')
            .map((u) => ({ id: u.id, classId: u.classId, tier: u.tier, q: u.q, r: u.r }));
          const aUnits = st.battleSnapshot.units
            .filter((u) => u.alive && u.team === 'ai')
            .map((u) => ({ id: u.id, classId: u.classId, tier: u.tier, q: u.q, r: u.r }));
          const pred = !liveTgt
            ? predictFirstTarget(inspectUnit.id, pUnits, aUnits, st.playerWeights, st.aiWeights)
            : null;
          const tgtCoord = liveTgt
            ? { q: liveTgt.q, r: liveTgt.r }
            : pred
              ? { q: pred.targetQ, r: pred.targetR }
              : null;
          if (tgtCoord) {
            if (inspectUnit.id === st.selectedUnitId) {
              targetHexKey = hexKey(tgtCoord.q, tgtCoord.r);
            }
            if (inspectUnit.classId === 'mage' && st.settings.showRangeOverlay) {
              for (const fh of getFlowerCluster(tgtCoord)) {
                mageClusterKeys.add(hexKey(fh.q, fh.r));
              }
            }
          }
        } else if (
          !isBattleView &&
          inspectUnit &&
          visibleAiForInspect.length > 0 &&
          st.playerFormation.length > 0
        ) {
          const pred = predictFirstTarget(
            inspectUnit.id,
            st.playerFormation,
            visibleAiForInspect,
            st.playerWeights,
            st.aiWeights
          );
          if (pred) {
            if (inspectUnit.id === st.selectedUnitId) {
              targetHexKey = hexKey(pred.targetQ, pred.targetR);
            }
            if (inspectUnit.classId === 'mage' && st.settings.showRangeOverlay) {
              for (const fh of getFlowerCluster({ q: pred.targetQ, r: pred.targetR })) {
                mageClusterKeys.add(hexKey(fh.q, fh.r));
              }
            }
          }
        }

        // 1. Exact 7x10 Hex Tiles + Overlays + Combat Hex Pulse Waves
        const allHexes = getAllHexes();
        const isPlan = st.phase === 'PLAN';
        const isPlacing =
          isPlan &&
          (st.draggingUnitId !== null || st.armedBenchClass !== null || st.dragBenchActive);
        const activeDrag = dragMetaRef.current;
        const tileW = ENV_TILE_SIZE * ARENA_SCALE;
        const tileH = ENV_TILE_SIZE * ARENA_SCALE;

        for (const h of allHexes) {
          const { col, row } = axialToOffset(h.q, h.r);
          const visualRow = ARENA_BOARD_ROWS - 1 - row;
          const tl = gameAxialToArenaTileTopLeft(h.q, h.r, 'castle_west');
          const tileId = getArenaBattlefieldTileId(col, visualRow);
          const tileCanvas = arenaAssets.tilesByLayout.castle_west[tileId];
          if (tileCanvas) {
            ctx.drawImage(tileCanvas, tl.x, tl.y, tileW, tileH);
          }

          const center = gameAxialToArenaPixel(h.q, h.r, 'castle_west');
          const hk = hexKey(h.q, h.r);
          const zone = getZoneForHex(h.q, h.r);
          const neutral = isNeutralHex(h.q, h.r);
          const isHovered = Boolean(st.hoveredHex && st.hoveredHex.q === h.q && st.hoveredHex.r === h.r);
          const isDropHighlight = isPlacing && zone === 'player';
          const isBlockedHover = isPlacing && zone !== 'player' && isHovered;

          if (st.settings.colorBlindMode) {
            traceHexPolygon(ctx, center, ARENA_HEX_RADIUS - 1.5);
            ctx.fillStyle =
              zone === 'ai'
                ? 'rgba(213, 94, 0, 0.14)'
                : zone === 'player'
                  ? 'rgba(0, 114, 178, 0.14)'
                  : 'rgba(148, 163, 184, 0.06)';
            ctx.fill();
          }

          if (isPlan) {
            if (zone === 'player') {
              const ov = arenaAssets.overlays.overlay_valid_move;
              if (ov) {
                ctx.save();
                ctx.globalAlpha =
                  isDropHighlight && isHovered ? 0.9 : isPlacing ? 0.55 : 0.34;
                ctx.drawImage(ov, tl.x, tl.y, tileW, tileH);
                ctx.restore();
              }
            } else if (zone === 'ai') {
              if (isBlockedHover) {
                const ov = arenaAssets.overlays.overlay_danger_blocked;
                if (ov) ctx.drawImage(ov, tl.x, tl.y, tileW, tileH);
              } else {
                const ov =
                  targetHexKey === hk
                    ? arenaAssets.overlays.overlay_attack_target
                    : arenaAssets.overlays.overlay_attack_range;
                if (ov) {
                  ctx.save();
                  ctx.globalAlpha = targetHexKey === hk ? 0.9 : 0.42;
                  ctx.drawImage(ov, tl.x, tl.y, tileW, tileH);
                  ctx.restore();
                }
              }
            } else if (neutral && isBlockedHover) {
              const ov = arenaAssets.overlays.overlay_danger_blocked;
              if (ov) ctx.drawImage(ov, tl.x, tl.y, tileW, tileH);
            }
          }

          if (ghostHexKeys.has(hk) && arenaAssets.overlays.overlay_attack_range) {
            ctx.save();
            ctx.globalAlpha = 0.65;
            ctx.drawImage(arenaAssets.overlays.overlay_attack_range, tl.x, tl.y, tileW, tileH);
            ctx.restore();
          }

          if (inspectUnit && st.settings.showRangeOverlay) {
            const dist = hexDistance(inspectUnit, h);
            if (dist > 0 && dist <= inspectUnit.range) {
              traceHexPolygon(ctx, center, ARENA_HEX_RADIUS - 2);
              ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
              ctx.fill();
              ctx.strokeStyle = 'rgba(125, 211, 252, 0.38)';
              ctx.lineWidth = 1.2;
              ctx.stroke();
            }
          }

          if (st.barragePreview?.hexKeys.has(hk)) {
            traceHexPolygon(ctx, center, ARENA_HEX_RADIUS - 2);
            ctx.fillStyle = 'rgba(244, 201, 143, 0.2)';
            ctx.fill();
          }

          if (mageClusterKeys.has(hk)) {
            traceHexPolygon(ctx, center, ARENA_HEX_RADIUS - 2);
            ctx.fillStyle =
              inspectUnit?.team === 'ai'
                ? 'rgba(201, 156, 218, 0.24)'
                : 'rgba(125, 211, 252, 0.22)';
            ctx.fill();
          }

          if (frontHexKeys.has(hk)) {
            traceHexPolygon(ctx, center, ARENA_HEX_RADIUS - 2);
            ctx.fillStyle = 'rgba(52, 211, 153, 0.22)';
            ctx.fill();
          } else if (rearHexKeys.has(hk)) {
            traceHexPolygon(ctx, center, ARENA_HEX_RADIUS - 2);
            ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
            ctx.fill();
          }

          if (selectedHexKey === hk && arenaAssets.overlays.overlay_selected_unit) {
            ctx.drawImage(arenaAssets.overlays.overlay_selected_unit, tl.x, tl.y, tileW, tileH);
          } else if (targetHexKey === hk && arenaAssets.overlays.overlay_attack_target) {
            ctx.save();
            ctx.globalAlpha = 0.88;
            ctx.drawImage(arenaAssets.overlays.overlay_attack_target, tl.x, tl.y, tileW, tileH);
            ctx.restore();
          } else if (
            isHovered &&
            !isBlockedHover &&
            (!isPlan || !neutral) &&
            arenaAssets.overlays.overlay_hover
          ) {
            ctx.save();
            ctx.globalAlpha = isDropHighlight || (activeDrag?.moved && zone === 'player') ? 0.95 : 0.7;
            ctx.drawImage(arenaAssets.overlays.overlay_hover, tl.x, tl.y, tileW, tileH);
            ctx.restore();
          }

          if (isBlockedHover) {
            const xr = ARENA_HEX_RADIUS * 0.22;
            ctx.save();
            ctx.strokeStyle = 'rgba(244, 63, 94, 0.92)';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(center.x - xr, center.y - xr);
            ctx.lineTo(center.x + xr, center.y + xr);
            ctx.moveTo(center.x + xr, center.y - xr);
            ctx.lineTo(center.x - xr, center.y + xr);
            ctx.stroke();
            ctx.restore();
          }

          if (st.settings.showCoordinates) {
            ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
            ctx.font = '600 8px "Press Start 2P", "Pixelify Sans", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(`${h.q},${h.r}`, center.x, center.y + ARENA_HEX_RADIUS * 0.76);
          }

          // Outward color pulse across ground hexes from Knight / E-403 / Barbarian abilities
          if (isBattleView && hexPulsesRef.current.length > 0) {
            let bestPulse = 0;
            let bestScale = 0.72;
            let bestColor: 'blue' | 'red' | 'orange' = 'blue';
            for (const hp of hexPulsesRef.current) {
              const d = hexDistance({ q: hp.originQ, r: hp.originR }, h);
              if (d > hp.maxRing) continue;
              const waveR = (hp.age / hp.duration) * (hp.maxRing + 0.9);
              const diff = Math.abs(waveR - d);
              if (diff < 1.05) {
                const fade = 1 - Math.max(0, hp.age / hp.duration - 0.55) / 0.45;
                const strength = (1 - diff / 1.05) * Math.max(0, fade);
                if (strength > bestPulse) {
                  bestPulse = strength;
                  bestScale = 0.56 + (1 - diff / 1.05) * 0.34;
                  bestColor = hp.color;
                }
              }
            }
            if (bestPulse > 0.04) {
              const fillRgba =
                bestColor === 'red'
                  ? `rgba(239, 68, 68, ${(bestPulse * 0.36).toFixed(2)})`
                  : bestColor === 'orange'
                    ? `rgba(249, 115, 22, ${(bestPulse * 0.34).toFixed(2)})`
                    : `rgba(56, 189, 248, ${(bestPulse * 0.36).toFixed(2)})`;
              const strokeRgba =
                bestColor === 'red'
                  ? `rgba(254, 202, 202, ${(bestPulse * 0.85).toFixed(2)})`
                  : bestColor === 'orange'
                    ? `rgba(253, 186, 116, ${(bestPulse * 0.85).toFixed(2)})`
                    : `rgba(186, 230, 253, ${(bestPulse * 0.85).toFixed(2)})`;
              const innerRgba =
                bestColor === 'red'
                  ? `rgba(248, 113, 113, ${(bestPulse * 0.72).toFixed(2)})`
                  : bestColor === 'orange'
                    ? `rgba(251, 146, 60, ${(bestPulse * 0.7).toFixed(2)})`
                    : `rgba(224, 242, 254, ${(bestPulse * 0.65).toFixed(2)})`;

              ctx.save();
              traceHexPolygon(ctx, center, ARENA_HEX_RADIUS - 1.5);
              ctx.fillStyle = fillRgba;
              ctx.fill();
              ctx.lineWidth = 1.6 + bestPulse * 1.4;
              ctx.strokeStyle = strokeRgba;
              ctx.stroke();

              traceHexPolygon(ctx, center, (ARENA_HEX_RADIUS - 1.5) * bestScale);
              ctx.lineWidth = 1.4;
              ctx.strokeStyle = innerRgba;
              ctx.stroke();
              ctx.restore();
            }
          }
        }

        // 1b. Flank Castle Keep Wall, Flank Crash Pieces, & Animated Time Portal
        drawArenaKeepLayer(ctx, arenaAssets, 'castle_west', 'flank', now, gateMode, gateFrameIdx);
        drawArenaCrashLayer(ctx, arenaAssets, 'castle_west', 'flank', now);
        if (analysisPortalCanvas) {
          drawArenaTimePortalCanvas(ctx, 'castle_west', analysisPortalCanvas);
        } else {
          drawArenaTimePortal(ctx, arenaAssets, 'castle_west', portalMode, portalFrameIdx);
        }

        // Barrage dashed preview rays
        if (st.barragePreview) {
          const origin = gameAxialToArenaPixel(
            st.barragePreview.origin.q,
            st.barragePreview.origin.r,
            'castle_west'
          );
          ctx.save();
          ctx.strokeStyle = '#F4C98F';
          ctx.globalAlpha = 0.78;
          ctx.setLineDash([5, 5]);
          ctx.lineWidth = 1.8;
          for (const { angle, length } of st.barragePreview.rays) {
            ctx.beginPath();
            ctx.moveTo(origin.x, origin.y);
            ctx.lineTo(
              origin.x + Math.cos(angle) * length * ARENA_HEX_RADIUS,
              origin.y + Math.sin(angle) * length * ARENA_HEX_RADIUS
            );
            ctx.stroke();
          }
          ctx.restore();
        }

        // 2. Build renderable unit list (living + dying remnants, sorted back-to-front by Y)
        interface RenderUnitEntry {
          id: string;
          classId: UnitClassId;
          team: Team;
          tier: 1 | 2 | 3;
          q: number;
          r: number;
          visualX: number;
          visualY: number;
          glideLiftY: number;
          facing: Direction8;
          animState: AnimState;
          animFrame: number;
          alive: boolean;
          renderAlpha: number;
          hp: number;
          hpGhost?: number;
          maxHp: number;
          shield: number;
          maxShield: number;
          energy: number;
          maxEnergy: number;
          frenzied: boolean;
          atkSpeedStacks: number;
          attackCount: number;
          stealthed: boolean;
          ambushReady: boolean;
          frozen: boolean;
          paralyzed: boolean;
          stunned: boolean;
          taunted: boolean;
          slowed: boolean;
          barrierBroken: boolean;
          isLiveUfoDrag: boolean;
          isPlacementGhost?: boolean;
          showHudBars?: boolean;
          qPos?: { q: number; r: number };
        }

        const renderEntries: RenderUnitEntry[] = [];
        const unitPixelPos = new Map<string, { x: number; y: number }>();

        if (isBattleView && st.battleSnapshot) {
          const anim = animRef.current;
          const pAliveCount = st.battleSnapshot.units.filter(
            (u) => u.alive && u.team === 'player'
          ).length;
          const aAliveCount = st.battleSnapshot.units.filter(
            (u) => u.alive && u.team === 'ai'
          ).length;
          const battleWinner: Team | null =
            st.phase === 'RESULT' || st.victoryCelebrating
              ? st.battleWinner ??
                (pAliveCount > 0 && aAliveCount === 0
                  ? 'player'
                  : aAliveCount > 0 && pAliveCount === 0
                    ? 'ai'
                    : null)
              : null;
          if (battleWinner) {
            if (victoryStartMsRef.current === null) {
              victoryStartMsRef.current = now;
            }
          } else {
            victoryStartMsRef.current = null;
          }

          for (const rem of deathRemnantsRef.current) {
            const age = now - rem.startMs;
            const deadDone = age >= rem.deathAnimDurMs;
            const remnantAlpha = deadDone
              ? Math.max(0, 1 - (age - rem.deathAnimDurMs) / rem.remnantDurMs)
              : 1;
            if (remnantAlpha <= 0.02) continue;
            const suiteDef = getSpriteSuiteUnitDef(rem.team, rem.classId);
            const totalD = getUnitAnimFrameCount(suiteDef, 'death');
            const fIdx = Math.min(
              totalD - 1,
              Math.floor((Math.min(age, rem.deathAnimDurMs) / rem.deathAnimDurMs) * totalD)
            );
            renderEntries.push({
              id: `rem_${rem.id}`,
              classId: rem.classId,
              team: rem.team,
              tier: 1,
              q: 0,
              r: 0,
              visualX: rem.x,
              visualY: rem.y,
              glideLiftY: 0,
              facing: rem.facing,
              animState: 'death',
              animFrame: fIdx,
              alive: false,
              renderAlpha: remnantAlpha,
              hp: 0,
              maxHp: 1,
              shield: 0,
              maxShield: 1,
              energy: 0,
              maxEnergy: 1,
              frenzied: false,
              atkSpeedStacks: 0,
              attackCount: 0,
              stealthed: false,
              ambushReady: false,
              frozen: false,
              paralyzed: false,
              stunned: false,
              taunted: false,
              slowed: false,
              barrierBroken: false,
              isLiveUfoDrag: false,
            });
          }

          for (const u of st.battleSnapshot.units) {
            if (!u.alive) continue;
            const introSched =
              st.phase === 'BATTLE' ? battleIntroRef.current?.schedules.get(u.id) : undefined;
            if (introSched) {
              if (!introSched.visible) continue;
              unitPixelPos.set(u.id, { x: introSched.x, y: introSched.y });
              renderEntries.push({
                id: u.id,
                classId: u.classId,
                team: u.team,
                tier: u.tier,
                q: u.q,
                r: u.r,
                visualX: introSched.x,
                visualY: introSched.y,
                glideLiftY: introSched.glideLiftY,
                facing: introSched.facing,
                animState: introSched.animState,
                animFrame: introSched.animFrame,
                alive: true,
                renderAlpha: introSched.alpha,
                hp: u.hp,
                maxHp: u.maxHp,
                shield: u.shield,
                maxShield: Math.max(20, u.maxHp * 0.45),
                energy: u.energy,
                maxEnergy: u.maxEnergy,
                frenzied: false,
                atkSpeedStacks: 0,
                attackCount: 0,
                stealthed: false,
                ambushReady: false,
                frozen: false,
                paralyzed: false,
                stunned: false,
                taunted: false,
                slowed: false,
                barrierBroken: false,
                isLiveUfoDrag: false,
                showHudBars: introSched.landed,
              });
              continue;
            }
            const shadowSlash =
              u.classId === 'assassin' && u.tier === 3
                ? st.battleSnapshot.effects.find(
                    ({ shadowSlash: cast }) =>
                      cast?.assassinId === u.id &&
                      cast.finalPosition.q === u.q &&
                      cast.finalPosition.r === u.r
                  )
                : undefined;
            const hideForShadowSlash = Boolean(!reduced && shadowSlash && shadowSlash.ttlTicks > 1);

            const tw = anim.tweens.get(u.id);
            let vx: number;
            let vy: number;
            let glideLiftY = 0;
            let hpGhost: number | undefined = undefined;
            const suiteDef = getSpriteSuiteUnitDef(u.team, u.classId);

            if (tw && !reduced) {
              const base = gameAxialToArenaPixel(tw.toQ, tw.toR, 'castle_west');
              if (tw.moveDurationMs > 0 && now - tw.moveStartMs < tw.moveDurationMs) {
                const mt = easeOutCubic((now - tw.moveStartMs) / tw.moveDurationMs);
                const fromPx = gameAxialToArenaPixel(tw.fromQ, tw.fromR, 'castle_west');
                vx = fromPx.x + (base.x - fromPx.x) * mt;
                vy = fromPx.y + (base.y - fromPx.y) * mt;
                glideLiftY = isSpriteSuiteFloatingUnit(suiteDef.id)
                  ? -Math.sin(mt * Math.PI) * 5
                  : -Math.sin(mt * Math.PI) * 2.5;
              } else {
                vx = base.x;
                vy = base.y;
              }

              if (
                tw.lungeStartMs !== undefined &&
                tw.lungeToQ !== undefined &&
                tw.lungeToR !== undefined &&
                now - tw.lungeStartMs < 150
              ) {
                const lt = (now - tw.lungeStartMs) / 150;
                const thrust = Math.sin(lt * Math.PI) * 5;
                const tgtPx = gameAxialToArenaPixel(tw.lungeToQ, tw.lungeToR, 'castle_west');
                const dx = tgtPx.x - vx;
                const dy = tgtPx.y - vy;
                const d = Math.hypot(dx, dy);
                if (d > 1) {
                  vx += (dx / d) * thrust;
                  vy += (dy / d) * thrust;
                }
              }

              if (tw.hpGhostStart > u.hp && now - tw.hpGhostDropMs < 340) {
                const gt = easeOutCubic((now - tw.hpGhostDropMs) / 340);
                hpGhost = u.hp + (tw.hpGhostStart - u.hp) * (1 - gt);
              }
            } else {
              const base = gameAxialToArenaPixel(u.q, u.r, 'castle_west');
              vx = base.x;
              vy = base.y;
            }

            unitPixelPos.set(u.id, { x: vx, y: vy });
            if (hideForShadowSlash) continue;

            let animState: AnimState = 'idle';
            let animFrame = reduced ? 0 : Math.floor(now / 135) % 8;
            const activeCastLock = !reduced && u.activeCast?.locksMovement ? u.activeCast : null;
            const attackElapsed = now - (tw?.attackStartMs ?? -Infinity);
            const passiveElapsed = now - (tw?.passiveStartMs ?? -Infinity);
            const passiveDur = tw?.passiveDurationMs ?? 640;
            const superElapsed = now - (tw?.superStartMs ?? -Infinity);
            const superDur = tw?.superDurationMs ?? 600;
            const hopElapsed = now - (tw?.moveStartMs ?? -Infinity);
            const passiveActive =
              !reduced &&
              (activeCastLock?.kind === 'passive' ||
                (passiveElapsed >= 0 &&
                  passiveElapsed < passiveDur &&
                  !(
                    (tw?.attackStartMs ?? -Infinity) > (tw?.passiveStartMs ?? -Infinity) &&
                    attackElapsed >= 0 &&
                    attackElapsed < 240
                  )));

            if (battleWinner && u.team === battleWinner) {
              animState = 'victory';
              const fc = getUnitAnimFrameCount(suiteDef, 'victory');
              const victoryElapsed = Math.max(0, now - (victoryStartMsRef.current ?? now));
              animFrame = reduced ? 0 : Math.floor(victoryElapsed / 130) % fc;
            } else if (!reduced && shadowSlash?.ttlTicks === 1) {
              animState = 'super';
              animFrame = Math.max(0, getUnitAnimFrameCount(suiteDef, 'super') - 1);
            } else if (!reduced && (activeCastLock?.kind === 'super' || (superElapsed >= 0 && superElapsed < superDur))) {
              animState = 'super';
              const spec = getUnitAnimationSpec(u.team, u.classId, 'super');
              const fc = spec.frameCount || getUnitAnimFrameCount(suiteDef, 'super');
              const progress01 =
                superElapsed >= 0 && superElapsed < superDur
                  ? superElapsed / Math.max(1, superDur)
                  : activeCastLock
                    ? (activeCastLock.durationTicks - activeCastLock.remainingTicks) / Math.max(1, activeCastLock.durationTicks)
                    : 0;
              animFrame = Math.min(fc - 1, Math.max(0, Math.floor(progress01 * fc)));
            } else if (passiveActive) {
              animState = 'passive';
              const spec = getUnitAnimationSpec(u.team, u.classId, 'passive');
              const fc = spec.frameCount || getUnitAnimFrameCount(suiteDef, 'passive');
              const progress01 =
                passiveElapsed >= 0 && passiveElapsed < passiveDur
                  ? passiveElapsed / Math.max(1, passiveDur)
                  : activeCastLock
                    ? (activeCastLock.durationTicks - activeCastLock.remainingTicks) / Math.max(1, activeCastLock.durationTicks)
                    : 0;
              animFrame = Math.min(fc - 1, Math.max(0, Math.floor(progress01 * fc)));
            } else if (!reduced && attackElapsed >= 0 && attackElapsed < 240) {
              animState = 'attack';
              const fc = getUnitAnimFrameCount(suiteDef, 'attack');
              animFrame = Math.min(fc - 1, Math.floor((attackElapsed / 240) * fc));
            } else if (tw && !reduced && !activeCastLock && hopElapsed >= 0 && hopElapsed < tw.moveDurationMs) {
              animState = 'move';
              const fc = getUnitAnimFrameCount(suiteDef, 'move');
              animFrame = Math.min(fc - 1, Math.floor((hopElapsed / Math.max(1, tw.moveDurationMs)) * fc));
            } else if (u.hitFlashTicks > 0) {
              animState = 'hit';
              const fc = getUnitAnimFrameCount(suiteDef, 'hit');
              animFrame = Math.min(fc - 1, Math.floor(((3 - u.hitFlashTicks) / 3) * fc));
            }

            const facing8 = facingAngleToDirection8(hexDirIndexToAngleRad(u.facingDir));
            const barrierBroken = Boolean(
              tw?.barrierBreakStartMs !== undefined && now - tw.barrierBreakStartMs < 450
            );

            renderEntries.push({
              id: u.id,
              classId: u.classId,
              team: u.team,
              tier: u.tier,
              q: u.q,
              r: u.r,
              visualX: vx,
              visualY: vy,
              glideLiftY,
              facing: facing8,
              animState,
              animFrame,
              alive: true,
              renderAlpha: 1,
              hp: u.hp,
              hpGhost,
              maxHp: u.maxHp,
              shield: u.shield,
              maxShield: Math.max(20, u.maxHp * 0.45),
              energy: u.energy,
              maxEnergy: u.maxEnergy,
              frenzied: u.classId === 'barbarian' && u.frenzyTicks > 0,
              atkSpeedStacks: u.atkSpeedStacks,
              attackCount: u.attackCount,
              stealthed: !(battleWinner && u.team === battleWinner) && u.classId === 'assassin' && u.vanishTicks > 0,
              ambushReady: u.classId === 'assassin' && u.vanishBonusReady,
              frozen: u.freezeTicks > 0 && u.freezeSourceTeam !== 'ai',
              paralyzed: u.freezeTicks > 0 && u.freezeSourceTeam === 'ai',
              stunned: u.stunTicks > 0,
              taunted: u.tauntTicks > 0,
              slowed: u.slowTicks > 0 || u.atkSlowTicks > 0 || u.moveSlowTicks > 0,
              barrierBroken,
              isLiveUfoDrag: false,
            });
          }
        } else {
          // PLAN / AI_PREPARING / PSO_TUNING
          const addPlanUnits = (
            list: PlacedUnit[],
            team: Team,
            isGhostOverlay = false
          ) => {
            for (const u of list) {
              const def = CLASS_DEFS[u.classId];
              const pt = gameAxialToArenaPixel(u.q, u.r, 'castle_west');
              const isDragged = Boolean(activeDrag?.moved && activeDrag.unitId === u.id);
              const dropAnim = dropAnimsRef.current.get(u.id);
              const levelAnim = levelUpAnimsRef.current.get(u.id);
              let animState: AnimState = 'idle';
              let animFrame = reduced ? 0 : Math.floor(now / 140) % 8;
              let facing: Direction8 = team === 'ai' ? 'SW' : 'SE';

              if (isDragged && activeDrag) {
                animState = activeDrag.animState;
                animFrame = activeDrag.frame;
                facing = 'S';
              } else if (levelAnim) {
                animState = 'level_up';
                animFrame = levelAnim.frame;
                facing = 'SE';
              } else if (dropAnim) {
                animState = 'drop';
                animFrame = dropAnim.frame;
                facing = 'SE';
              }

              const maxHp = getUnitStatsForTier(u.classId, u.tier).hp;
              const vx = isDragged && activeDrag ? activeDrag.unitX : pt.x;
              const vy = isDragged && activeDrag ? activeDrag.unitY : pt.y;
              unitPixelPos.set(u.id, { x: vx, y: vy });

              renderEntries.push({
                id: u.id,
                classId: u.classId,
                team,
                tier: u.tier,
                q: u.q,
                r: u.r,
                visualX: vx,
                visualY: vy,
                glideLiftY: isDragged ? -4 : 0,
                facing,
                animState,
                animFrame,
                alive: true,
                renderAlpha: isGhostOverlay ? 0.56 : 1,
                hp: maxHp,
                maxHp,
                shield: 0,
                maxShield: Math.max(20, maxHp * 0.45),
                energy: 0,
                maxEnergy: def.energyCost,
                frenzied: false,
                atkSpeedStacks: 0,
                attackCount: 0,
                stealthed: false,
                ambushReady: false,
                frozen: false,
                paralyzed: false,
                stunned: false,
                taunted: false,
                slowed: false,
                barrierBroken: false,
                isLiveUfoDrag: Boolean(isDragged && activeDrag?.isMachine),
                isPlacementGhost: isGhostOverlay,
              });
            }
          };

          if (isPlan && st.showLastAiOverlay && st.lastKnownAiFormation.length > 0) {
            addPlanUnits(st.lastKnownAiFormation, 'ai', true);
          }
          addPlanUnits(st.playerFormation, 'player', false);

          // Placement Ghost on hovered legal player hex (click-to-arm preview only; no silhouette while dragging from bench or lifting board units)
          if (
            isPlan &&
            !st.draggingUnitId &&
            !st.dragBenchActive &&
            !getActiveBenchDragClass() &&
            st.hoveredHex &&
            isHexInTeamZone(st.hoveredHex.q, st.hoveredHex.r, 'player')
          ) {
            const occupied = st.playerFormation.some(
              (u) => u.q === st.hoveredHex!.q && u.r === st.hoveredHex!.r
            );
            const ghostClass = st.armedBenchClass;
            if (ghostClass && !occupied) {
              const gPt = gameAxialToArenaPixel(st.hoveredHex.q, st.hoveredHex.r, 'castle_west');
              const def = CLASS_DEFS[ghostClass];
              renderEntries.push({
                id: '__ghost_preview__',
                classId: ghostClass,
                team: 'player',
                tier: 1,
                q: st.hoveredHex.q,
                r: st.hoveredHex.r,
                visualX: gPt.x,
                visualY: gPt.y - 2,
                glideLiftY: 0,
                facing: 'SE',
                animState: 'float',
                animFrame: reduced ? 0 : Math.floor(now / 120) % 8,
                alive: true,
                renderAlpha: 0.52,
                hp: def.hp,
                maxHp: def.hp,
                shield: 0,
                maxShield: def.hp,
                energy: 0,
                maxEnergy: def.energyCost,
                frenzied: false,
                atkSpeedStacks: 0,
                attackCount: 0,
                stealthed: false,
                ambushReady: false,
                frozen: false,
                paralyzed: false,
                stunned: false,
                taunted: false,
                slowed: false,
                barrierBroken: false,
                isLiveUfoDrag: false,
                isPlacementGhost: true,
              });
            }
          }
        }

        // Back-to-front Y sort (dragged unit always on top, dead remnants behind living)
        renderEntries.sort((a, b) => {
          if (activeDrag?.moved) {
            if (a.id === activeDrag.unitId) return 1;
            if (b.id === activeDrag.unitId) return -1;
          }
          if (a.alive !== b.alive) return a.alive ? 1 : -1;
          return a.visualY - b.visualY;
        });

        for (const u of renderEntries) {
          if (st.phase === 'PLAN' && activeDrag?.moved && activeDrag.inPortal && u.id === activeDrag.unitId) {
            continue;
          }
          const suiteDef = getSpriteSuiteUnitDef(u.team, u.classId);
          const isSelected = u.id === st.selectedUnitId;
          const isWarning = st.warningUnitIds.has(u.id);

          if (u.renderAlpha < 1) {
            ctx.save();
            ctx.globalAlpha = u.renderAlpha;
          }

          if (u.alive && !u.isPlacementGhost) {
            if (isSelected) {
              ctx.beginPath();
              ctx.ellipse(u.visualX, u.visualY + 10, 22, 10, 0, 0, Math.PI * 2);
              ctx.strokeStyle =
                u.team === 'player'
                  ? st.settings.colorBlindMode
                    ? '#56B4E9'
                    : '#E4BC78'
                  : st.settings.colorBlindMode
                    ? '#E69F00'
                    : '#fb7185';
              ctx.lineWidth = 2.2;
              ctx.stroke();
            }

            if (isWarning) {
              ctx.beginPath();
              ctx.ellipse(u.visualX, u.visualY + 10, 24, 11, 0, 0, Math.PI * 2);
              ctx.strokeStyle = '#F43F5E';
              ctx.lineWidth = 2;
              ctx.setLineDash([4, 3]);
              ctx.stroke();
              ctx.setLineDash([]);
            }

            if (u.taunted) {
              ctx.beginPath();
              ctx.ellipse(u.visualX, u.visualY + 11, 19, 7.5, 0, 0, Math.PI * 2);
              ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
              ctx.lineWidth = 1.6;
              ctx.stroke();
            }

            if (u.tier >= 2) {
              ctx.save();
              ctx.beginPath();
              ctx.ellipse(u.visualX, u.visualY + 11, 18.5, 7.5, 0, 0, Math.PI * 2);
              ctx.strokeStyle =
                u.tier === 3 ? 'rgba(245, 197, 66, 0.9)' : 'rgba(245, 197, 66, 0.55)';
              ctx.lineWidth = u.tier === 3 ? 2 : 1.2;
              ctx.stroke();
              ctx.restore();
            }

            const liftRatio = Math.min(1, Math.abs(u.glideLiftY) / 4);
            ctx.beginPath();
            ctx.ellipse(
              u.visualX,
              u.visualY + 12,
              16 - liftRatio * 1.8,
              6 - liftRatio * 0.7,
              0,
              0,
              Math.PI * 2
            );
            const baseRingAlpha = (0.25 - liftRatio * 0.06).toFixed(2);
            ctx.fillStyle =
              u.team === 'player'
                ? st.settings.colorBlindMode
                  ? `rgba(86, 180, 233, ${baseRingAlpha})`
                  : `rgba(52, 211, 153, ${baseRingAlpha})`
                : st.settings.colorBlindMode
                  ? `rgba(230, 159, 0, ${baseRingAlpha})`
                  : `rgba(244, 63, 94, ${baseRingAlpha})`;
            ctx.fill();
          }

          const sprite = getArenaCombatSprite(
            suiteDef,
            u.facing,
            u.animState,
            u.animFrame,
            suiteDef.id === 'e403' && u.shield > 0 && u.animState !== 'super',
            u.isLiveUfoDrag,
            suiteDef.id === 'strider' ? u.atkSpeedStacks : 0,
            suiteDef.id === 'rzr' && u.frenzied
          );
          const scale = ARENA_UNIT_SPRITE_SCALE;
          const dw = Math.round(sprite.width * scale);
          const dh = Math.round(sprite.height * scale);
          const drawX = Math.round(u.visualX - dw / 2);
          const drawY = Math.round(u.visualY - dh * ARENA_UNIT_ANCHOR_Y + u.glideLiftY);

          const ufoBeamStrength =
            u.isLiveUfoDrag && activeDrag
              ? activeDrag.animState === 'float'
                ? 1
                : activeDrag.frame === 0
                  ? 0
                  : activeDrag.frame === 1
                    ? 0.45
                    : 1
              : 0;

          if (u.isLiveUfoDrag && activeDrag && ufoBeamStrength > 0.05) {
            const beamTopX = activeDrag.ufoX;
            const beamTopY = activeDrag.ufoY + 3;
            const beamBotX = u.visualX;
            const beamBotY = u.visualY + 8;
            ctx.save();
            const grad = ctx.createLinearGradient(beamTopX, beamTopY, beamBotX, beamBotY);
            grad.addColorStop(0, `rgba(204, 251, 241, ${(0.36 * ufoBeamStrength).toFixed(2)})`);
            grad.addColorStop(0.55, `rgba(94, 234, 212, ${(0.24 * ufoBeamStrength).toFixed(2)})`);
            grad.addColorStop(1, `rgba(45, 212, 191, ${(0.1 * ufoBeamStrength).toFixed(2)})`);
            ctx.beginPath();
            ctx.moveTo(beamTopX - 4, beamTopY);
            ctx.lineTo(beamTopX + 4, beamTopY);
            ctx.lineTo(beamBotX + 20, beamBotY);
            ctx.lineTo(beamBotX - 20, beamBotY);
            ctx.closePath();
            ctx.fillStyle = grad;
            ctx.fill();
            ctx.restore();
          }

          const rageFlameSprites =
            u.alive &&
            suiteDef.id === 'barbarian' &&
            u.frenzied &&
            u.animState !== 'passive' &&
            u.animState !== 'lift' &&
            u.animState !== 'float' &&
            u.animState !== 'drop'
              ? drawBarbarianRageFlameSprites(Math.floor(now / 95) % 8)
              : null;

          const archerWispSprites =
            u.alive &&
            suiteDef.id === 'archer' &&
            u.atkSpeedStacks > 0 &&
            u.animState !== 'passive' &&
            u.animState !== 'lift' &&
            u.animState !== 'float' &&
            u.animState !== 'drop'
              ? drawArcherRapidWispSprites(u.atkSpeedStacks, Math.floor(now / 85) % 8)
              : null;

          const frozenSprites =
            u.alive && u.frozen
              ? drawFrozenStatusSprites(Math.floor(now / 120) % 8)
              : null;
          const paralyzedSprites =
            u.alive && u.paralyzed
              ? drawParalyzedStatusSprites(Math.floor(now / 75) % 8)
              : null;
          const stunnedSprites =
            u.alive && u.stunned
              ? drawStunnedStatusSprites(Math.floor(now / 100) % 8)
              : null;
          const statusJitterX =
            paralyzedSprites && Math.floor(now / 55) % 2 === 0 ? 1 : paralyzedSprites ? -1 : 0;

          ctx.imageSmoothingEnabled = false;
          if (rageFlameSprites) ctx.drawImage(rageFlameSprites.bg, drawX, drawY, dw, dh);
          if (archerWispSprites) ctx.drawImage(archerWispSprites.bg, drawX, drawY, dw, dh);
          if (frozenSprites) ctx.drawImage(frozenSprites.bg, drawX, drawY, dw, dh);
          if (paralyzedSprites) ctx.drawImage(paralyzedSprites.bg, drawX, drawY, dw, dh);
          if (stunnedSprites) ctx.drawImage(stunnedSprites.bg, drawX, drawY, dw, dh);

          const isStealthInvisible =
            u.alive &&
            (suiteDef.id === 'assassin' || suiteDef.id === 'exe') &&
            u.stealthed &&
            u.animState !== 'passive' &&
            u.animState !== 'super';
          if (isStealthInvisible) {
            const stealthSprite =
              suiteDef.id === 'exe'
                ? getExeVanishGhostSprite(
                    sprite,
                    `${suiteDef.id}_${u.facing}_${u.animState}_${u.animFrame}`,
                    Math.floor(now / 95) % 8
                  )
                : getAssassinStealthAuraSprite(
                    sprite,
                    `${suiteDef.id}_${u.facing}_${u.animState}_${u.animFrame}`,
                    Math.floor(now / 95) % 8
                  );
            ctx.drawImage(stealthSprite, drawX + statusJitterX, drawY, dw, dh);
          } else {
            ctx.drawImage(sprite, drawX + statusJitterX, drawY, dw, dh);
          }

          if (rageFlameSprites) ctx.drawImage(rageFlameSprites.fg, drawX, drawY, dw, dh);
          if (archerWispSprites) ctx.drawImage(archerWispSprites.fg, drawX, drawY, dw, dh);
          if (frozenSprites) ctx.drawImage(frozenSprites.fg, drawX, drawY, dw, dh);
          if (paralyzedSprites) ctx.drawImage(paralyzedSprites.fg, drawX, drawY, dw, dh);
          if (stunnedSprites) ctx.drawImage(stunnedSprites.fg, drawX, drawY, dw, dh);

          if (
            u.alive &&
            u.shield > 0 &&
            !(u.animState === 'super' && u.animFrame >= (suiteDef.id === 'e403' ? 6 : 7))
          ) {
            const frames =
              suiteDef.id === 'e403' ? barrierAssets.redBubbleFrames : barrierAssets.blueBubbleFrames;
            const bubble = frames[Math.floor(now / 200) % frames.length];
            ctx.drawImage(bubble, drawX, drawY, dw, dh);
          }

          if (u.barrierBroken) {
            ctx.drawImage(
              suiteDef.id === 'e403' ? barrierAssets.redBreakSprite : barrierAssets.blueBreakSprite,
              drawX,
              drawY,
              dw,
              dh
            );
          }

          if (u.isLiveUfoDrag && activeDrag) {
            if (ufoBeamStrength > 0.35) {
              const beamTopX = activeDrag.ufoX;
              const beamTopY = activeDrag.ufoY + 4;
              const beamBotX = u.visualX;
              const beamBotY = u.visualY - 8;
              ctx.save();
              for (let r = 0; r < 2; r++) {
                const ph = (now / 520 + r * 0.5) % 1;
                const t = 1 - ph;
                const rx = 4 + 10 * t;
                const ry = 1.6 + 2.6 * t;
                const ringX = beamTopX + (beamBotX - beamTopX) * t;
                const ringY = beamTopY + (beamBotY - beamTopY) * t;
                const rAlpha = Math.sin(ph * Math.PI) * 0.55 * ufoBeamStrength;
                ctx.beginPath();
                ctx.ellipse(ringX, ringY, rx, ry, 0, 0, Math.PI * 2);
                ctx.strokeStyle = `rgba(153, 246, 228, ${rAlpha.toFixed(2)})`;
                ctx.lineWidth = 1.5;
                ctx.stroke();
              }
              ctx.restore();
            }
            const tiltQuant = Math.round(activeDrag.ufoTilt * 2);
            const tiltStep = Math.max(-2, Math.min(2, tiltQuant)) as -2 | -1 | 0 | 1 | 2;
            const ufoSprite = drawStandaloneMachineUfo(
              activeDrag.ufoPropFrame,
              tiltStep,
              ufoBeamStrength > 0.05
            );
            const uw = Math.round(ufoSprite.width * scale);
            const uh = Math.round(ufoSprite.height * scale);
            ctx.drawImage(
              ufoSprite,
              Math.round(activeDrag.ufoX - uw / 2),
              Math.round(activeDrag.ufoY - uh / 2),
              uw,
              uh
            );
          }

          if (u.renderAlpha < 1) {
            ctx.restore();
          }
        }

        // 2b. Multi-Hex Board Skill Effects (Barbarian Whirlwind, RZR Sawstorm, Mage Fireball/Glacier, Z4P Chain/Thunder, Archer/Strider 6-Tile Volley, Assassin/EXE X-Slash)
        if (isBattleView && st.battleSnapshot) {
          for (const eff of st.battleSnapshot.effects) {
            if (eff.type === 'damage' || eff.type === 'heal' || eff.type === 'projectile' || eff.type === 'melee_swipe') {
              continue;
            }
            drawArenaVisualEffect(
              ctx,
              eff,
              st.settings.showDamageNumbers,
              st.settings.colorBlindMode,
              reduced,
              unitPixelPos,
              st.battleSnapshot.units,
              st.battleSnapshot.effects
            );
          }
        }

        // 2c. Foreground South Keep Wall & Front Crash Debris (2.5D occlusion over lower edge)
        drawArenaKeepLayer(ctx, arenaAssets, 'castle_west', 'front', now, gateMode, gateFrameIdx);
        drawArenaCrashLayer(ctx, arenaAssets, 'castle_west', 'front', now);

        // 2c-2. Garden/Crash critters (butterflies, bees, Lex, micro-drones) & wind particles
        drawArenaEasterEggCritters(ctx, ambienceRef.current, now, ARENA_SCALE);
        drawArenaAmbientParticles(ctx, ambienceRef.current, ARENA_SCALE);

        // 2d. Tier Rank Icon + Rounded HP, Shield & Mana/Energy Bars, Callouts, and Target Indicators (above walls for 100% legibility)
        const uiIconsAsset = assetManager.resolver.resolveUi('icons');
        const uiIconsOverrideImg =
          uiIconsAsset?.source === 'storage' ? assetManager.getImageSync(uiIconsAsset) : null;

        for (const u of renderEntries) {
          if (!u.alive || u.isPlacementGhost || u.showHudBars === false) continue;
          if (st.phase === 'PLAN' && activeDrag?.moved && activeDrag.inPortal && u.id === activeDrag.unitId) {
            continue;
          }
          const dh = Math.round(SPRITE_SIZE * ARENA_UNIT_SPRITE_SCALE);
          const drawY = Math.round(u.visualY - dh * ARENA_UNIT_ANCHOR_Y + u.glideLiftY);
          const barW = 42;
          const hpH = 5;
          const barGap = 1.5;
          const manaH = 3.5;
          const totalBarH = hpH + barGap + manaH;
          const iconSize = 16;
          const iconGap = 2;
          const clusterW = iconSize + iconGap + barW;
          const clusterLeft = Math.round(u.visualX - clusterW / 2);
          const bx = clusterLeft + iconSize + iconGap;
          const topAnchorY =
            u.isLiveUfoDrag && activeDrag ? Math.min(drawY, activeDrag.ufoY - 16) : drawY;
          const by = Math.round(topAnchorY - 9);

          // Sprite Studio Tier Rank Badge to the left of the health and mana/energy bar
          const clampedTier = (u.tier >= 3 ? 3 : u.tier <= 1 ? 1 : 2) as 1 | 2 | 3;
          const rankIcon = TIER_RANK_ICON_BY_TEAM[u.team][clampedTier];
          if (rankIcon) {
            const iconX = clusterLeft;
            const iconY = Math.round(by + (totalBarH - iconSize) / 2);
            ctx.imageSmoothingEnabled = false;
            if (uiIconsOverrideImg && uiIconsOverrideImg.complete && uiIconsOverrideImg.naturalWidth > 0) {
              ctx.drawImage(
                uiIconsOverrideImg,
                rankIcon.sheetX,
                rankIcon.sheetY,
                rankIcon.width,
                rankIcon.height,
                iconX,
                iconY,
                iconSize,
                iconSize
              );
            } else {
              const rankAnimFrame =
                !reduced && clampedTier === 3
                  ? Math.floor(now / RANK_BADGE_ANIM_FRAME_MS) % RANK_BADGE_ANIM_FRAMES
                  : 0;
              ctx.drawImage(
                getRankBadgeCanvas(rankIcon.id, rankAnimFrame),
                iconX,
                iconY,
                iconSize,
                iconSize
              );
            }
          }

          // Rounded Health Bar Track + Clipped Rounded Fill
          const hpRadius = hpH / 2;
          traceRoundedRect(ctx, bx - 1, by - 1, barW + 2, hpH + 2, hpRadius + 0.75);
          ctx.fillStyle = '#101216';
          ctx.fill();
          ctx.strokeStyle = '#080A0C';
          ctx.lineWidth = 1;
          ctx.stroke();

          const hpPct = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
          ctx.save();
          traceRoundedRect(ctx, bx, by, barW, hpH, hpRadius);
          ctx.clip();

          if (u.hpGhost !== undefined && u.hpGhost > u.hp) {
            const ghostPct = Math.max(hpPct, Math.min(1, u.hpGhost / Math.max(1, u.maxHp)));
            ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
            ctx.fillRect(bx, by, Math.round(barW * ghostPct), hpH);
          }

          const hpFillW = Math.round(barW * hpPct);
          if (hpFillW > 0) {
            ctx.fillStyle = st.settings.colorBlindMode
              ? u.team === 'player'
                ? '#56B4E9'
                : '#E69F00'
              : u.team === 'player'
                ? '#10b981'
                : '#ef4444';
            traceRoundedRect(ctx, bx, by, hpFillW, hpH, hpRadius);
            ctx.fill();
          }

          if (u.shield > 0) {
            const shPct = Math.min(1, u.shield / Math.max(1, u.maxShield));
            const shW = Math.round(barW * shPct);
            if (shW > 0) {
              ctx.fillStyle = u.team === 'ai' ? '#fca5a5' : '#7dd3fc';
              ctx.fillRect(bx, by, shW, 2);
            }
          }
          ctx.restore();

          // Rounded Mana / Energy Bar below the Health Bar
          const manaY = by + hpH + barGap;
          const manaRadius = manaH / 2;
          traceRoundedRect(ctx, bx - 1, manaY - 0.75, barW + 2, manaH + 1.5, manaRadius + 0.5);
          ctx.fillStyle = '#101216';
          ctx.fill();
          ctx.strokeStyle = '#080A0C';
          ctx.lineWidth = 1;
          ctx.stroke();

          const manaPct = Math.max(0, Math.min(1, u.energy / Math.max(1, u.maxEnergy)));
          const manaFillW = Math.round(barW * manaPct);
          if (manaFillW > 0) {
            const superReady = isBattleView && u.energy >= u.maxEnergy && u.maxEnergy > 0;
            ctx.save();
            traceRoundedRect(ctx, bx, manaY, barW, manaH, manaRadius);
            ctx.clip();
            ctx.fillStyle = superReady ? '#F5C542' : '#38bdf8';
            traceRoundedRect(ctx, bx, manaY, manaFillW, manaH, manaRadius);
            ctx.fill();
            ctx.restore();
          }

          // Taunted / Angry callout bubbles anchored cleanly above head
          if (isBattleView) {
            if (u.taunted) {
              const callout = drawTauntedCalloutEffect(Math.floor(now / 110) % 8);
              const tipX = Math.round(u.visualX + 10);
              const tipY = Math.round(u.visualY - 30);
              ctx.drawImage(callout, tipX - CALLOUT_TIP_ANCHOR.x, tipY - CALLOUT_TIP_ANCHOR.y);
            } else if (u.frenzied) {
              const callout = drawAngryCalloutEffect(Math.floor(now / 100) % 8);
              const tipX = Math.round(u.visualX + 10);
              const tipY = Math.round(u.visualY - 31);
              ctx.drawImage(callout, tipX - CALLOUT_TIP_ANCHOR.x, tipY - CALLOUT_TIP_ANCHOR.y);
            }
          }
        }

        // Selected unit 1ST TARGET / TARGET reticle
        if (st.selectedUnitId) {
          if (isBattleView && st.battleSnapshot) {
            const sel = st.battleSnapshot.units.find(
              (u) => u.alive && u.id === st.selectedUnitId
            );
            if (sel) {
              const selPx = unitPixelPos.get(sel.id);
              const liveTgt = sel.targetId
                ? st.battleSnapshot.units.find((u) => u.alive && u.id === sel.targetId)
                : null;
              if (liveTgt) {
                const tgtPx = unitPixelPos.get(liveTgt.id);
                drawArenaTargetIndicator(
                  ctx,
                  { q: sel.q, r: sel.r },
                  { q: liveTgt.q, r: liveTgt.r },
                  sel.team,
                  st.battleSnapshot.tick <= 1 ? '1ST TARGET' : 'TARGET',
                  st.settings.colorBlindMode,
                  undefined,
                  selPx,
                  tgtPx
                );
              }
            }
          } else if (visibleAiForInspect.length > 0 && st.playerFormation.length > 0) {
            const selUnit =
              st.playerFormation.find((u) => u.id === st.selectedUnitId) ??
              visibleAiForInspect.find((u) => u.id === st.selectedUnitId);
            if (selUnit) {
              const pred = predictFirstTarget(
                selUnit.id,
                st.playerFormation,
                visibleAiForInspect,
                st.playerWeights,
                st.aiWeights
              );
              if (pred) {
                drawArenaTargetIndicator(
                  ctx,
                  { q: selUnit.q, r: selUnit.r },
                  { q: pred.targetQ, r: pred.targetR },
                  pred.unitTeam,
                  '1ST TARGET',
                  st.settings.colorBlindMode,
                  pred.blinkTo
                );
              }
            }
          }
        }

        // 3 & 4. Melee Slash Swipes, Ranged Projectiles, & Floating Damage/Heal numbers
        if (isBattleView && st.battleSnapshot) {
          for (const eff of st.battleSnapshot.effects) {
            if (eff.type === 'melee_swipe' || eff.type === 'projectile') {
              drawArenaVisualEffect(
                ctx,
                eff,
                st.settings.showDamageNumbers,
                st.settings.colorBlindMode,
                reduced,
                unitPixelPos,
                st.battleSnapshot.units
              );
            }
          }
        }

        // 5a. Deflection Sparks & Dust Puffs
        for (const w of wispsRef.current) {
          const t = Math.max(0, w.life / w.maxLife);
          const sz = Math.max(1, Math.round(w.size * (w.groundDust ? 0.55 + t * 0.65 : t)));
          ctx.save();
          ctx.globalAlpha = t * (w.groundDust ? 0.78 : 0.88);
          ctx.fillStyle = w.color;
          if (w.groundDust) {
            ctx.beginPath();
            ctx.ellipse(Math.round(w.x), Math.round(w.y), sz * 1.2, sz * 0.75, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(Math.round(w.x - sz / 2), Math.round(w.y - sz / 2), sz, sz);
            ctx.fillStyle = '#fecaca';
            ctx.fillRect(Math.round(w.x), Math.round(w.y - sz / 2), 1, 1);
          }
          ctx.restore();
        }

        // 5b. Machine Death Flying Scrap Parts
        for (const sc of deathScrapsRef.current) {
          const t = sc.age / sc.maxAge;
          const alpha = t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1;
          if (alpha <= 0.03) continue;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(Math.round(sc.x), Math.round(sc.y));
          ctx.rotate(sc.angle);
          if (sc.kind === 'gear') {
            ctx.fillStyle = '#64748B';
            ctx.fillRect(-3, -3, 6, 6);
            ctx.fillStyle = '#94A3B8';
            ctx.fillRect(-4, -1, 8, 2);
            ctx.fillRect(-1, -4, 2, 8);
            ctx.fillStyle = '#16142A';
            ctx.fillRect(-1, -1, 2, 2);
          } else if (sc.kind === 'plate') {
            ctx.fillStyle = '#234C5D';
            ctx.fillRect(-4, -3, 8, 5);
            ctx.fillStyle = '#4F8FA3';
            ctx.fillRect(-4, -3, 6, 2);
            ctx.fillStyle = '#2EE6D0';
            ctx.fillRect(1, 0, 2, 1);
          } else if (sc.kind === 'coil') {
            ctx.fillStyle = '#92400E';
            ctx.fillRect(-3, -2, 6, 4);
            ctx.fillStyle = '#D97706';
            ctx.fillRect(-2, -2, 2, 4);
            ctx.fillRect(1, -2, 2, 4);
          } else {
            ctx.fillStyle = '#94A3B8';
            ctx.fillRect(-2, -1, 4, 3);
            ctx.fillStyle = '#73B7C4';
            ctx.fillRect(-2, -1, 2, 1);
          }
          ctx.restore();
        }

        // 5c. Human Hero Death Rising Pixel-Art Soul
        for (const s of deathSoulsRef.current) {
          const t = s.age / s.maxAge;
          const fadeIn = Math.min(1, s.age / 0.18);
          const fadeOut = Math.max(0, 1 - Math.max(0, (t - 0.55) / 0.45));
          const alpha = fadeIn * fadeOut * 0.9;
          if (alpha <= 0.03) continue;
          const swayX = Math.sin(s.age * 6.5 + s.seed) * 4.5;
          const sx = Math.round(s.x + swayX);
          const sy = Math.round(s.y);
          ctx.save();
          ctx.globalAlpha = alpha * 0.32;
          ctx.fillStyle = '#7dd3fc';
          ctx.beginPath();
          ctx.ellipse(sx, sy - 4, 9, 11, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = alpha;
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(sx - 4, sy - 11, 8, 9);
          ctx.fillRect(sx - 5, sy - 9, 10, 6);
          ctx.fillRect(sx - 3, sy - 13, 6, 2);
          ctx.fillStyle = '#f0f9ff';
          ctx.fillRect(sx - 3, sy - 10, 6, 7);
          ctx.fillRect(sx - 2, sy - 12, 4, 2);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(sx - 2, sy - 9, 1, 2);
          ctx.fillRect(sx + 1, sy - 9, 1, 2);
          const tailFlip = Math.floor(s.age * 8) % 2 === 0 ? 1 : -1;
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(sx - 2 + tailFlip, sy - 2, 4, 3);
          ctx.fillStyle = '#7dd3fc';
          ctx.fillRect(sx - 1 - tailFlip, sy + 1, 2, 3);
          ctx.fillRect(sx - tailFlip, sy + 4, 1, 2);
          ctx.restore();
        }

        // 5d. Floating Damage & Heal Numbers
        if (isBattleView && st.battleSnapshot) {
          for (const eff of st.battleSnapshot.effects) {
            if (eff.type === 'damage' || eff.type === 'heal') {
              drawArenaVisualEffect(
                ctx,
                eff,
                st.settings.showDamageNumbers,
                st.settings.colorBlindMode,
                reduced,
                unitPixelPos,
                st.battleSnapshot.units
              );
            }
          }
        }

        // 6. Sudden Death banner (when combat enters overtime HP drain)
        if (isBattleView && st.battleSnapshot?.isSuddenDeath) {
          const sdLabel = 'TIME UP · SUDDEN DEATH HP DRAIN';
          ctx.save();
          ctx.font = '700 11px "Press Start 2P", "Pixelify Sans", monospace';
          const w = ctx.measureText(sdLabel).width + 20;
          const bx = (ARENA_CANVAS_W - w) / 2;
          const by = 18;
          ctx.fillStyle = 'rgba(69, 10, 26, 0.92)';
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(bx, by, w, 24, 4);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#FFE4E6';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(sdLabel, ARENA_CANVAS_W / 2, by + 12.5);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [arenaAssets, barrierAssets]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    const hex = getHexFromPointer(e.clientX, e.clientY);
    setHoveredHex(hex);

    if (!hex || draggingUnitId || dragBenchActive || getActiveBenchDragClass()) {
      onHoverUnit(null);
      return;
    }

    const isBattleView = (phase === 'BATTLE' || phase === 'RESULT') && battleSnapshot !== null;
    if (isBattleView && battleSnapshot) {
      const bu: BattleUnitState | undefined = battleSnapshot.units.find(
        (u) => u.alive && u.q === hex.q && u.r === hex.r
      );
      if (bu) {
        onHoverUnit({
          unitId: bu.id,
          team: bu.team,
          classId: bu.classId,
          tier: bu.tier,
          q: bu.q,
          r: bu.r,
          source: 'board',
          hp: bu.hp,
          maxHp: bu.maxHp,
          shield: bu.shield,
          energy: bu.energy,
          maxEnergy: bu.maxEnergy,
          liveUnit: bu,
          allLiveUnits: battleSnapshot.units,
          screenX: e.clientX,
          screenY: e.clientY,
          anchorRect: getHexAnchorRect(bu.q, bu.r),
        });
        return;
      }
    } else {
      const pu = playerFormation.find((u) => u.q === hex.q && u.r === hex.r);
      if (pu) {
        onHoverUnit({
          unitId: pu.id,
          team: 'player',
          classId: pu.classId,
          tier: pu.tier,
          q: pu.q,
          r: pu.r,
          source: 'board',
          screenX: e.clientX,
          screenY: e.clientY,
          anchorRect: getHexAnchorRect(pu.q, pu.r),
        });
        return;
      }
      if (phase === 'PLAN' && showLastAiOverlay) {
        const ghost = lastKnownAiFormation.find((u) => u.q === hex.q && u.r === hex.r);
        if (ghost) {
          onHoverUnit({
            unitId: `ghost:${ghost.id}`,
            team: 'ai',
            classId: ghost.classId,
            tier: ghost.tier,
            q: ghost.q,
            r: ghost.r,
            source: 'board',
            screenX: e.clientX,
            screenY: e.clientY,
            anchorRect: getHexAnchorRect(ghost.q, ghost.r),
          });
          return;
        }
      }
    }

    onHoverUnit(null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2) return;
    const hex = getHexFromPointer(e.clientX, e.clientY);
    if (!hex) {
      onSelectUnit(null);
      return;
    }

    if ((phase === 'BATTLE' || phase === 'RESULT') && battleSnapshot) {
      const bu = battleSnapshot.units.find((u) => u.alive && u.q === hex.q && u.r === hex.r);
      onSelectUnit(bu ? bu.id : null);
      return;
    }

    if (phase !== 'PLAN') {
      const pu = playerFormation.find((u) => u.q === hex.q && u.r === hex.r);
      if (pu) {
        onSelectUnit(pu.id);
        return;
      }
      onSelectUnit(null);
      return;
    }

    const existing = playerFormation.find((u) => u.q === hex.q && u.r === hex.r);
    if (existing) {
      onHoverUnit(null);
      onSelectUnit(existing.id);
      setDraggingUnitId(existing.id);
      const unitPt = gameAxialToArenaPixel(existing.q, existing.r, 'castle_west');
      dragMetaRef.current = {
        unitId: existing.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        canvasX: unitPt.x,
        canvasY: unitPt.y,
        moved: false,
        inPortal: false,
        animState: 'lift',
        frame: 0,
        timer: 0,
        isMachine: false,
        unitX: unitPt.x,
        unitY: unitPt.y,
        ufoX: unitPt.x,
        ufoY: unitPt.y - 42,
        ufoTilt: 0,
        ufoPropFrame: 0,
        ufoPropTimer: 0,
      };
    } else if (showLastAiOverlay) {
      const aiGhost = lastKnownAiFormation.find((u) => u.q === hex.q && u.r === hex.r);
      if (aiGhost) {
        onSelectUnit(aiGhost.id);
      } else if (armedBenchClass && isHexInTeamZone(hex.q, hex.r, 'player')) {
        onPlaceNewUnit(armedBenchClass, hex.q, hex.r);
      } else {
        onSelectUnit(null);
      }
    } else if (armedBenchClass && isHexInTeamZone(hex.q, hex.r, 'player')) {
      onPlaceNewUnit(armedBenchClass, hex.q, hex.r);
    } else {
      onSelectUnit(null);
    }
  };

  const dragCallbacksRef = useRef({
    playerFormation,
    onMoveUnit,
    onRecallUnit,
    onDragUnitStateChange,
    getHexFromPointer,
    clientToCanvasCoords,
  });
  dragCallbacksRef.current = {
    playerFormation,
    onMoveUnit,
    onRecallUnit,
    onDragUnitStateChange,
    getHexFromPointer,
    clientToCanvasCoords,
  };

  useEffect(() => {
    if (!draggingUnitId || phase !== 'PLAN') {
      dragMetaRef.current = null;
      setDragOverlay(null);
      dragCallbacksRef.current.onDragUnitStateChange?.(null);
      if (draggingUnitId && phase !== 'PLAN') {
        setDraggingUnitId(null);
      }
      return;
    }

    const isPointOverBench = (clientX: number, clientY: number): boolean => {
      const benchEl = document.querySelector('[data-tutorial-target="left-bench"]');
      if (!benchEl) return false;
      const rect = benchEl.getBoundingClientRect();
      return (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      );
    };

    const handleWindowPointerMove = (ev: PointerEvent) => {
      const meta = dragMetaRef.current;
      if (!meta) return;
      const moved =
        meta.moved ||
        Math.hypot(ev.clientX - meta.startClientX, ev.clientY - meta.startClientY) > 5;
      meta.moved = moved;
      const coords = dragCallbacksRef.current.clientToCanvasCoords(ev.clientX, ev.clientY);
      meta.canvasX = Math.max(0, Math.min(ARENA_CANVAS_W, coords.px));
      meta.canvasY = Math.max(0, Math.min(displayCanvasH, coords.py));
      if (!moved) return;

      const overBench = isPointOverBench(ev.clientX, ev.clientY);
      const stageRect = containerRef.current?.getBoundingClientRect();
      const canvasRect = canvasRef.current?.getBoundingClientRect();
      const inPortal =
        overBench ||
        (stageRect
          ? ev.clientY >= stageRect.bottom - 38 ||
            ev.clientX <= stageRect.left + 14 ||
            ev.clientX >= stageRect.right - 14
          : false) ||
        (canvasRect ? ev.clientY >= canvasRect.bottom - 20 : false);
      meta.inPortal = inPortal;
      setDragOverlay({
        unitId: meta.unitId,
        x: ev.clientX,
        y: ev.clientY,
        overBench,
        inPortal,
      });
      dragCallbacksRef.current.onDragUnitStateChange?.({ unitId: meta.unitId, overBench });
    };

    const cleanup = () => {
      dragMetaRef.current = null;
      setDraggingUnitId(null);
      setDragOverlay(null);
      dragCallbacksRef.current.onDragUnitStateChange?.(null);
    };

    const handleWindowPointerUp = (ev: PointerEvent) => {
      const meta = dragMetaRef.current;
      const moved = meta?.moved ?? false;
      const overBench = moved ? isPointOverBench(ev.clientX, ev.clientY) : false;

      if (overBench) {
        dragCallbacksRef.current.onRecallUnit(draggingUnitId, {
          source: 'bench_drop',
          clientX: ev.clientX,
          clientY: ev.clientY,
        });
      } else {
        const hex = dragCallbacksRef.current.getHexFromPointer(ev.clientX, ev.clientY);
        if (hex && isHexInTeamZone(hex.q, hex.r, 'player')) {
          const dragged = dragCallbacksRef.current.playerFormation.find(
            (u) => u.id === draggingUnitId
          );
          if (dragged && (dragged.q !== hex.q || dragged.r !== hex.r)) {
            dragCallbacksRef.current.onMoveUnit(draggingUnitId, hex.q, hex.r);
          }
        }
        if (moved) {
          dropAnimsRef.current.set(draggingUnitId, { frame: 0, timer: 0 });
        }
      }
      cleanup();
    };

    const handleWindowKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') cleanup();
    };

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', cleanup);
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', cleanup);
      window.removeEventListener('keydown', handleWindowKeyDown);
    };
  }, [draggingUnitId, phase]);

  // Animate & draw floating board-unit portal sprite when hovering over/onto the bench
  const portalUnit = useMemo(() => {
    if (!dragOverlay?.inPortal || phase !== 'PLAN') return null;
    return playerFormation.find((item) => item.id === dragOverlay.unitId) ?? null;
  }, [dragOverlay?.inPortal, dragOverlay?.unitId, phase, playerFormation]);

  useEffect(() => {
    if (!portalUnit) return;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setPortalFloatFrame(0);
      return;
    }
    const timer = window.setInterval(() => {
      setPortalFloatFrame((f) => (f + 1) % 8);
    }, 95);
    return () => window.clearInterval(timer);
  }, [portalUnit?.id]);

  useEffect(() => {
    if (!portalUnit || !dragOverlay?.inPortal) return;
    const canvas = portalDragCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const unitDef = BATTLER_UNITS.find((u) => u.id === portalUnit.classId);
    if (!unitDef) return;
    const sprite = unitDef.drawFn('S', 'float', portalFloatFrame);
    if (canvas.width !== sprite.width || canvas.height !== sprite.height) {
      canvas.width = sprite.width;
      canvas.height = sprite.height;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, 0, 0);
  }, [portalUnit, dragOverlay?.inPortal, portalFloatFrame]);

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (phase !== 'PLAN') return;
    const hex = getHexFromPointer(e.clientX, e.clientY);
    if (!hex) return;
    const existing = playerFormation.find((u) => u.q === hex.q && u.r === hex.r);
    if (existing) {
      onRecallUnit(existing.id);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    if (phase !== 'PLAN') return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    onHoverUnit(null);
    setDragBenchActive(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (phase !== 'PLAN') return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    onHoverUnit(null);
    setDragBenchActive(true);
    const hex = getHexFromPointer(e.clientX, e.clientY);
    setHoveredHex(hex);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setDragBenchActive(false);
    setHoveredHex(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragBenchActive(false);
    setHoveredHex(null);
    if (phase !== 'PLAN') return;

    let classId: UnitClassId | null = null;
    if (e.dataTransfer) {
      try {
        const raw =
          e.dataTransfer.getData('application/epoch-class') ||
          e.dataTransfer.getData('text/plain') ||
          e.dataTransfer.getData('text');
        if (raw && isValidClassId(raw)) {
          classId = raw;
        }
      } catch {
        // Fall back cleanly
      }
    }
    if (!classId) {
      classId = getActiveBenchDragClass();
    }
    setActiveBenchDragClass(null);
    if (!classId) return;

    const hex = getHexFromPointer(e.clientX, e.clientY);
    if (hex) {
      onPlaceNewUnit(classId, hex.q, hex.r);
    }
  };

  return (
    <div
      ref={containerRef}
      data-tutorial-target="board-canvas"
      className="relative w-full h-full min-h-[260px] flex items-center justify-center bg-transparent select-none overflow-hidden"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <canvas
        ref={canvasRef}
        width={ARENA_CANVAS_W}
        height={displayCanvasH}
        style={{ width: fitW, height: fitH, imageRendering: 'pixelated' }}
        className={`block pixelated ${
          phase === 'PLAN' && (draggingUnitId || armedBenchClass) ? 'cursor-crosshair' : 'cursor-pointer'
        }`}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          lastPointerRef.current = null;
          setHoveredHex(null);
          onHoverUnit(null);
        }}
        onPointerCancel={() => {
          lastPointerRef.current = null;
          setHoveredHex(null);
          onHoverUnit(null);
        }}
        onPointerDown={handlePointerDown}
        onContextMenu={handleContextMenu}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      />
      {dragOverlay &&
        dragOverlay.inPortal &&
        portalUnit &&
        typeof document !== 'undefined' &&
        (() => {
          const boardDrawPx = (72 / ARENA_CANVAS_W) * fitW;
          const benchCanvas = document.querySelector<HTMLCanvasElement>('.sprite-bench-canvas');
          const benchRect = benchCanvas?.getBoundingClientRect();
          const benchDrawPx =
            benchRect && benchRect.width > 0 ? (156 / 648) * benchRect.width * 1.04 : boardDrawPx * 1.06;
          const portalDrawPx = dragOverlay.overBench
            ? Math.max(boardDrawPx, benchDrawPx)
            : boardDrawPx;
          return createPortal(
            <canvas
              ref={portalDragCanvasRef}
              width={100}
              height={100}
              aria-hidden="true"
              className="fixed pointer-events-none select-none"
              style={{
                left: dragOverlay.x,
                top: dragOverlay.y,
                width: portalDrawPx,
                height: portalDrawPx,
                transform: 'translate(-50%, -64%)',
                imageRendering: 'pixelated',
                zIndex: 9999,
                filter: 'drop-shadow(0 8px 10px rgba(4, 3, 12, 0.72))',
              }}
            />,
            document.body
          );
        })()}
      {dragOverlay &&
        phase === 'PLAN' &&
        !hoveredHex &&
        !dragOverlay.inPortal &&
        (() => {
          const u = playerFormation.find((item) => item.id === dragOverlay.unitId);
          if (!u) return null;
          return (
            <div
              className="fixed pointer-events-none flex items-center gap-2 px-2.5 py-1.5 border-2"
              style={{
                left: dragOverlay.x + 12,
                top: dragOverlay.y + 12,
                zIndex: 'var(--z-tooltip)',
                backgroundColor: dragOverlay.overBench ? '#642F32' : '#1C2228',
                borderColor: dragOverlay.overBench ? '#C65B59' : '#E4BC78',
                boxShadow: '2px 2px 0 #0B0D10',
              }}
            >
              <UnitPortrait
                classId={u.classId}
                team="player"
                tier={u.tier}
                variant="icon"
                size={24}
                colorBlindMode={settings.colorBlindMode}
              />
              <div className="text-[11px] font-semibold text-[#EADCC0] whitespace-nowrap">
                Drop on Bench to discard
              </div>
            </div>
          );
        })()}
    </div>
  );
};
