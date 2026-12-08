import {
  AbilityCastId,
  CLASS_BALANCE,
  CLASS_DEFS,
  COMBAT_RULES_VERSION,
  MAGE_STATUS,
  SynergyTag,
  TeamSynergyRanks,
  computeDominionDurationSec,
  computeEffectiveMoveSpeed,
  computeTeamSynergyRanks,
  getAbilityCastConfig,
  getArcherRamp,
  getArcherSuper,
  getAssassinStealthConfig,
  getClassAbilityCastConfig,
  getClassAbilityCastId,
  getDefaultPSOProfile,
  getEligibleArtilleryAtkSpeedBonus,
  getEligiblePrecisionCritBonus,
  getEligibleSkirmisherMoveBonus,
  getEligibleVanguardHpThreshold,
  getUnitStatsForTier,
  msToCastTicks,
  resolveCastPhase,
} from './classes';
import { DIRECTION_MAP, vectorToDirection8 } from '../../engine/directions';
import {
  BATTLEFIELD_CONFIG,
  CENTER_ROW,
  GRID_COLS,
  GRID_ROWS,
  HEX_DIRS,
  axialToOffset,
  axialToUnitXY,
  closestHexDir,
  defaultFacingDir,
  getArcherBarrageRays,
  getFlowerCluster,
  hexDistance,
  hexKey,
  hexNeighbors,
  isAttackFromRear,
  isHexInTeamZone,
  isValidHex,
  offsetToAxial,
} from './hex';
import { SeededRNG } from './rng';
import {
  ActiveCastState,
  AxialCoord,
  BattleResult,
  BattleSnapshot,
  BattleTacticalTelemetry,
  BattleTelemetrySummary,
  BattleUnitState,
  BattleUnitTelemetry,
  BattleFitnessSnapshot,
  BattleFitnessSideSnapshot,
  ClassPSOProfile,
  CombatLogEntry,
  PSOWeights,
  PlacedUnit,
  ShadowSlashTier3Event,
  Team,
  TeamBattleTelemetry,
  UnitClassId,
  VisualEffect,
} from './types';

export interface TrainingDemoUnitOverride {
  maxHp?: number;
  hp?: number;
  energy?: number;
  atk?: number;
  def?: number;
  attackCount?: number;
  incomingAttackCount?: number;
  atkSpeedStacks?: number;
  initialVanishTicks?: number;
  facingDir?: number;
  allowMove?: boolean;
  allowBasicAttack?: boolean;
  allowSuper?: boolean;
  basicAttackIntervalTicks?: number;
  initialActionCooldownTicks?: number;
}

export interface TrainingDemoConfig {
  unitOverrides?: Record<string, TrainingDemoUnitOverride>;
  maxTicks?: number;
  tailTicksAfterTeamWipe?: number;
}

export interface BalanceOverrides {
  vanguardThresholds?: readonly [number, number];
  knightProvocationRadiusT1?: number;
  assassinOpenStealthSec?: readonly [number, number];
  assassinKillStealthSec?: readonly [number, number];
  assassinStealthMovePct?: readonly [number, number];
  assassinSuperRaw?: readonly [number, number];
  assassinSuperMissingHpPct?: number;
}

export interface SimulationOptions {
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  playerWeights?: ClassPSOProfile;
  aiWeights?: ClassPSOProfile;
  seed: number;
  isOverclock: boolean;
  recordSnapshots?: boolean;
  recordLogs?: boolean;
  recordTelemetry?: boolean;
  assassinExperiment?: 'opening-stealth' | 'teleport-reach' | 'opening-mobility';
  balanceOverrides?: BalanceOverrides;
  trainingDemo?: TrainingDemoConfig;
}

interface SimContext {
  tick: number;
  units: BattleUnitState[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  rng: SeededRNG;
  isOverclock: boolean;
  assassinExperiment?: SimulationOptions['assassinExperiment'];
  balanceOverrides?: BalanceOverrides;
  trainingDemo?: TrainingDemoConfig;
  recordSnapshots: boolean;
  recordLogs: boolean;
  recordTelemetry: boolean;
  logs: CombatLogEntry[];
  effects: VisualEffect[];
  effectSeq: number;
  initialPlayerMaxHp: number;
  initialAiMaxHp: number;
  synergyRanks: Record<Team, Partial<Record<SynergyTag, 2 | 3>>>;
  frostFields: { team: Team; hexes: AxialCoord[]; ticks: number }[];
  telemetryMap: Map<string, BattleUnitTelemetry>;
  shieldSourceByUnitId: Map<string, string>;
  stunSourceByUnitId: Map<string, string>;
  freezeSourceByUnitId: Map<string, string>;
  shatterSourceByUnitId: Map<string, string>;
  diedAtTickByUnitId: Map<string, number>;
  unitLastKillTick: Map<string, number>;
  moveLockUntilTickByUnitId: Map<string, number>;
  pendingPassiveLockByUnitId: Map<string, { abilityId: AbilityCastId; startedTick: number; durationTicks: number }>;
  suddenDeathDamage: Record<Team, number>;
  suddenDeathDeaths: Record<Team, number>;
  tactical: BattleTacticalTelemetry;
}

type TargetingContext = Pick<SimContext, 'units' | 'synergyRanks'> & {
  assassinExperiment?: SimulationOptions['assassinExperiment'];
  balanceOverrides?: BalanceOverrides;
};

const MAX_TICKS = Math.round((CLASS_BALANCE.maxBattleSec * 1000) / CLASS_BALANCE.tickMs); // 600 (30.0s)
const SUDDEN_DEATH_HARD_CAP = MAX_TICKS + 400;
const OVERCLOCK_TICKS = Math.round((CLASS_BALANCE.overclockIntervalSec * 1000) / CLASS_BALANCE.tickMs); // 40
const SUPER_WAIT_TICKS = Math.round((CLASS_BALANCE.superWaitFallbackSec * 1000) / CLASS_BALANCE.tickMs); // 60
const TICKS_PER_SECOND = 1000 / CLASS_BALANCE.tickMs;
const VANISH_TICKS = Math.round(CLASS_BALANCE.assassinStealthSec * TICKS_PER_SECOND);
const AMBUSH_MULTIPLIER = CLASS_BALANCE.assassinAmbushMultiplier;
const SHADOW_SLASH_EFFECT_TICKS = 8;

function getEffectiveUnitMoveSpeed(ctx: TargetingContext, unit: BattleUnitState): number {
  const stealthOverride = ctx.balanceOverrides?.assassinStealthMovePct
    ? (unit.tier >= 2 ? ctx.balanceOverrides.assassinStealthMovePct[1] : ctx.balanceOverrides.assassinStealthMovePct[0])
    : undefined;
  return computeEffectiveMoveSpeed({
    classId: unit.classId,
    tier: unit.tier,
    baseMoveSpeed: unit.moveSpeed,
    frenzyTicks: unit.frenzyTicks,
    vanishTicks: unit.vanishTicks,
    moveSlowTicks: unit.moveSlowTicks,
    skirmisherBonus: getEligibleSkirmisherMoveBonus(unit.classId, ctx.synergyRanks[unit.team]),
    openingMobilityMult: ctx.assassinExperiment === 'opening-mobility' && unit.initialVanishTicks > 0 ? 1.25 : 1,
    stealthMoveBonusOverride: stealthOverride,
  });
}

function getMoveTicks(ctx: TargetingContext, unit: BattleUnitState): number {
  const effectiveSpeed = getEffectiveUnitMoveSpeed(ctx, unit);
  return Math.max(1, Math.round(1000 / effectiveSpeed / CLASS_BALANCE.tickMs));
}

function rescaleMoveCooldown(ctx: SimContext, unit: BattleUnitState, prevInterval: number): void {
  if (!unit.alive || unit.moveCooldownTicks <= 0) return;
  const nextInterval = getMoveTicks(ctx, unit);
  if (nextInterval === prevInterval || prevInterval <= 0) return;
  unit.moveCooldownTicks = Math.max(1, Math.round((unit.moveCooldownTicks * nextInterval) / prevInterval));
}

function getOpeningStealthTicks(
  tier: PlacedUnit['tier'],
  experiment?: SimulationOptions['assassinExperiment'],
  balanceOverrides?: BalanceOverrides
): number {
  if (balanceOverrides?.assassinOpenStealthSec) {
    const sec = tier >= 2 ? balanceOverrides.assassinOpenStealthSec[1] : balanceOverrides.assassinOpenStealthSec[0];
    return Math.round(sec * TICKS_PER_SECOND);
  }
  const baseSec = getAssassinStealthConfig(tier).openingSec;
  return Math.round(baseSec * TICKS_PER_SECOND) + Number(experiment === 'opening-stealth') * VANISH_TICKS;
}

function getKillStealthTicks(tier: PlacedUnit['tier'], balanceOverrides?: BalanceOverrides): number {
  if (balanceOverrides?.assassinKillStealthSec) {
    const sec = tier >= 2 ? balanceOverrides.assassinKillStealthSec[1] : balanceOverrides.assassinKillStealthSec[0];
    return Math.round(sec * TICKS_PER_SECOND);
  }
  return Math.round(getAssassinStealthConfig(tier).killSec * TICKS_PER_SECOND);
}

function toBattleUnit(
  placed: PlacedUnit,
  team: Team,
  experiment?: SimulationOptions['assassinExperiment'],
  balanceOverrides?: BalanceOverrides
): BattleUnitState {
  const stats = getUnitStatsForTier(placed.classId, placed.tier);
  const initialVanishTicks = placed.classId === 'assassin'
    ? getOpeningStealthTicks(placed.tier, experiment, balanceOverrides)
    : 0;
  return {
    id: placed.id,
    team,
    classId: placed.classId,
    tier: placed.tier,
    q: placed.q,
    r: placed.r,
    hp: stats.hp,
    maxHp: stats.hp,
    atk: stats.atk,
    def: stats.def,
    baseAtkSpeed: stats.atkSpeed,
    moveSpeed: stats.moveSpeed,
    range: stats.range,
    critRate: stats.critRate,
    maxEnergy: stats.energyCost,
    energy: 0,
    shield: 0,
    shieldTicks: 0,
    tauntTicks: 0,
    tauntSourceId: null,
    freezeTicks: 0,
    stunTicks: 0,
    slowTicks: 0,
    atkSlowTicks: 0,
    moveSlowTicks: 0,
    attackCount: 0,
    incomingAttackCount: 0,
    atkSpeedStacks: 0,
    hpLostRemainder: 0,
    frenzyTicks: 0,
    frenzyUsed: false,
    initialVanishTicks,
    killVanishTicks: 0,
    vanishTicks: initialVanishTicks,
    vanishBonusReady: placed.classId === 'assassin' && placed.tier >= 2,
    actionCooldownTicks: 2, // slight initial cadence
    moveCooldownTicks: 2,
    superWaitTicks: 0,
    facingDir: defaultFacingDir(team),
    targetId: null,
    alive: true,
    hitFlashTicks: 0,
    kills: 0,
    damageDealt: 0,
    damageTaken: 0,
    activeCast: null,
  };
}

function cloneActiveCast(cast: ActiveCastState | null | undefined): ActiveCastState | null {
  if (!cast) return null;
  return {
    ...cast,
    lockedHex: { ...cast.lockedHex },
  };
}

function buildActiveCastState(
  unit: BattleUnitState,
  abilityId: AbilityCastId,
  startedTick: number,
  durationTicks: number,
  currentTick: number
): ActiveCastState {
  const cfg = getAbilityCastConfig(abilityId);
  const elapsedTicks = Math.max(0, currentTick - startedTick);
  return {
    abilityId,
    kind: cfg.kind,
    phase: resolveCastPhase(cfg, elapsedTicks * CLASS_BALANCE.tickMs),
    startedTick,
    durationTicks,
    remainingTicks: Math.max(0, durationTicks - elapsedTicks),
    locksMovement: cfg.locksMovement,
    locksBasicAttack: cfg.locksBasicAttack,
    lockedHex: { q: unit.q, r: unit.r },
  };
}

function clearUnitCastState(ctx: SimContext, unit: BattleUnitState): void {
  unit.activeCast = null;
  ctx.moveLockUntilTickByUnitId.delete(unit.id);
  ctx.pendingPassiveLockByUnitId.delete(unit.id);
}

function isUnitMovementLockedByCast(ctx: SimContext, unit: BattleUnitState): boolean {
  if (unit.activeCast?.locksMovement) return true;
  const until = ctx.moveLockUntilTickByUnitId.get(unit.id) ?? 0;
  return until > ctx.tick;
}

function startActiveCast(ctx: SimContext, unit: BattleUnitState, abilityId: AbilityCastId): void {
  if (!unit.alive) return;
  const cfg = getAbilityCastConfig(abilityId);
  const durationTicks = msToCastTicks(cfg.movementLockDurationMs, CLASS_BALANCE.tickMs);
  if (!cfg.locksMovement || durationTicks <= 0) return;

  const lockEndTick = ctx.tick + durationTicks;
  const prevMoveLockEnd = ctx.moveLockUntilTickByUnitId.get(unit.id) ?? 0;
  if (lockEndTick > prevMoveLockEnd) {
    ctx.moveLockUntilTickByUnitId.set(unit.id, lockEndTick);
  }

  if (ctx.recordTelemetry) {
    const ut = ctx.telemetryMap.get(unit.id);
    if (ut) ut.stationaryCasts = (ut.stationaryCasts ?? 0) + 1;
  }

  // If a passive triggers while a stationary Super is still resolving, preserve the Super's
  // attack/super lock cleanly and resume any leftover passive movement lock after the Super finishes.
  if (unit.activeCast && unit.activeCast.kind === 'super' && cfg.kind === 'passive') {
    const superEndTick = unit.activeCast.startedTick + unit.activeCast.durationTicks;
    if (lockEndTick > superEndTick) {
      ctx.pendingPassiveLockByUnitId.set(unit.id, {
        abilityId,
        startedTick: ctx.tick,
        durationTicks,
      });
    }
    return;
  }

  ctx.pendingPassiveLockByUnitId.delete(unit.id);
  unit.activeCast = buildActiveCastState(unit, abilityId, ctx.tick, durationTicks, ctx.tick);
}

function refreshUnitActiveCast(ctx: SimContext, unit: BattleUnitState): void {
  if (!unit.activeCast) {
    if ((ctx.moveLockUntilTickByUnitId.get(unit.id) ?? 0) <= ctx.tick) {
      ctx.moveLockUntilTickByUnitId.delete(unit.id);
    }
    return;
  }

  const elapsedTicks = ctx.tick - unit.activeCast.startedTick;
  if (elapsedTicks >= unit.activeCast.durationTicks) {
    const pending = ctx.pendingPassiveLockByUnitId.get(unit.id);
    ctx.pendingPassiveLockByUnitId.delete(unit.id);
    if (pending && ctx.tick < pending.startedTick + pending.durationTicks) {
      unit.activeCast = buildActiveCastState(
        unit,
        pending.abilityId,
        pending.startedTick,
        pending.durationTicks,
        ctx.tick
      );
    } else {
      unit.activeCast = null;
      if ((ctx.moveLockUntilTickByUnitId.get(unit.id) ?? 0) <= ctx.tick) {
        ctx.moveLockUntilTickByUnitId.delete(unit.id);
      }
    }
    return;
  }

  const cfg = getAbilityCastConfig(unit.activeCast.abilityId);
  unit.activeCast.remainingTicks = unit.activeCast.durationTicks - elapsedTicks;
  unit.activeCast.phase = resolveCastPhase(cfg, elapsedTicks * CLASS_BALANCE.tickMs);
  unit.activeCast.lockedHex = { q: unit.q, r: unit.r };
}

function isUnitInvisible(unit: BattleUnitState): boolean {
  return unit.classId === 'assassin' && (unit.initialVanishTicks > 0 || unit.killVanishTicks > 0);
}

function syncVanishTicks(unit: BattleUnitState): void {
  unit.vanishTicks = Math.max(unit.initialVanishTicks, unit.killVanishTicks);
}

function clearVanish(unit: BattleUnitState): void {
  unit.initialVanishTicks = 0;
  unit.killVanishTicks = 0;
  unit.vanishTicks = 0;
  unit.vanishBonusReady = false;
}

function cancelKillVanish(ctx: SimContext, unit: BattleUnitState, action: string): void {
  if (unit.killVanishTicks <= 0) return;
  const prevInterval = getMoveTicks(ctx, unit);
  const wasInvisible = isUnitInvisible(unit);
  unit.killVanishTicks = 0;
  syncVanishTicks(unit);
  rescaleMoveCooldown(ctx, unit, prevInterval);
  if (wasInvisible && !isUnitInvisible(unit)) {
    addEffect(ctx, { type: 'stealth_end', team: unit.team, classId: unit.classId, sourceId: unit.id, q: unit.q, r: unit.r, ttlTicks: 8 });
  }
  if (ctx.recordLogs) {
    addLog(ctx, unit.team, 'status', `${unitLabel(unit)} loses kill-triggered invisibility after ${action}`, unit.id);
  }
}

function activateKillVanish(ctx: SimContext, unit: BattleUnitState): void {
  const prevInterval = getMoveTicks(ctx, unit);
  unit.killVanishTicks = getKillStealthTicks(unit.tier, ctx.balanceOverrides);
  unit.vanishBonusReady = unit.tier >= 2;
  syncVanishTicks(unit);
  rescaleMoveCooldown(ctx, unit, prevInterval);
  if (ctx.recordTelemetry) {
    const ut = ctx.telemetryMap.get(unit.id);
    if (ut) {
      ut.passiveActivations += 1;
      ut.killStealthActivations = (ut.killStealthActivations ?? 0) + 1;
    }
  }
  for (const enemy of ctx.units) {
    if (enemy.alive && enemy.team !== unit.team && enemy.targetId === unit.id) {
      enemy.targetId = null;
    }
  }
  if (ctx.recordLogs) {
    addLog(ctx, unit.team, 'status', `${unitLabel(unit)} activates kill-triggered ${CLASS_DEFS.assassin.passiveName[unit.team]}`, unit.id);
  }
  addEffect(ctx, { type: 'aoe_ring', team: unit.team, classId: unit.classId, sourceId: unit.id, q: unit.q, r: unit.r, ttlTicks: 12 });
}

function endVanish(ctx: SimContext, reason: 'Sudden Death' | 'combat end'): void {
  for (const unit of ctx.units) {
    if (unit.classId !== 'assassin') continue;
    const prevInterval = getMoveTicks(ctx, unit);
    if (ctx.recordLogs && isUnitInvisible(unit)) {
      addLog(ctx, unit.team, 'status', `${unitLabel(unit)}'s ${CLASS_DEFS.assassin.passiveName[unit.team]} ends at ${reason}`, unit.id);
    }
    clearVanish(unit);
    rescaleMoveCooldown(ctx, unit, prevInterval);
  }
}

function unitLabel(u: BattleUnitState): string {
  const name = u.team === 'player' ? CLASS_DEFS[u.classId].playerName : CLASS_DEFS[u.classId].aiName;
  return `${name} T${u.tier}`;
}

function addLog(ctx: SimContext, team: Team | 'system', type: CombatLogEntry['type'], message: string, sourceId?: string, targetId?: string): CombatLogEntry | undefined {
  if (!ctx.recordLogs) return;
  const entry = {
    tick: ctx.tick,
    timeSec: +(ctx.tick * (CLASS_BALANCE.tickMs / 1000)).toFixed(2),
    team,
    type,
    message,
    sourceId,
    targetId,
  } satisfies CombatLogEntry;
  ctx.logs.push(entry);
  return entry;
}

function addEffect(ctx: SimContext, eff: Omit<VisualEffect, 'id' | 'maxTtlTicks'>): VisualEffect | undefined {
  if (!ctx.recordSnapshots) return undefined;
  ctx.effectSeq += 1;
  const created: VisualEffect = {
    ...eff,
    id: `fx_${ctx.tick}_${ctx.effectSeq}`,
    maxTtlTicks: eff.ttlTicks,
  };
  ctx.effects.push(created);
  return created;
}

function gainEnergy(unit: BattleUnitState, amount: number) {
  if (!unit.alive) return;
  unit.energy = Math.min(unit.maxEnergy, unit.energy + amount);
}

function getDominionTicks(ctx: SimContext, source: BattleUnitState, durationSec: number): number {
  const effectiveSec = computeDominionDurationSec(source.classId, ctx.synergyRanks[source.team], durationSec);
  return Math.round(effectiveSec * TICKS_PER_SECOND);
}

function getVanguardThreshold(ctx: SimContext, unit: BattleUnitState): number | null {
  const threshold = getEligibleVanguardHpThreshold(unit.classId, ctx.synergyRanks[unit.team]);
  if (threshold === null || !ctx.balanceOverrides?.vanguardThresholds) return threshold;
  const rank = ctx.synergyRanks[unit.team].vanguard;
  return rank === 3 ? ctx.balanceOverrides.vanguardThresholds[1] : rank === 2 ? ctx.balanceOverrides.vanguardThresholds[0] : null;
}

function applyProvocation(ctx: SimContext, knight: BattleUnitState) {
  knight.incomingAttackCount += 1;
  if (knight.incomingAttackCount % CLASS_BALANCE.knightProvocationEveryAttacks !== 0) return;
  const radius = knight.tier >= 2
    ? CLASS_BALANCE.knightProvocationRadiusT2
    : (ctx.balanceOverrides?.knightProvocationRadiusT1 ?? CLASS_BALANCE.knightProvocationRadiusT1);
  const baseDuration = knight.tier >= 2
    ? CLASS_BALANCE.knightProvocationDurationT2Sec
    : CLASS_BALANCE.knightProvocationDurationT1Sec;
  const duration = getDominionTicks(ctx, knight, baseDuration);
  let affected = 0;
  for (const enemy of ctx.units) {
    if (enemy.alive && enemy.team !== knight.team && !isUnitInvisible(enemy) && hexDistance(knight, enemy) <= radius) {
      if (duration >= enemy.tauntTicks) {
        enemy.tauntTicks = duration;
        enemy.tauntSourceId = knight.id;
      }
      affected += 1;
    }
  }
  if (affected > 0) {
    if (ctx.recordTelemetry) {
      const kt = ctx.telemetryMap.get(knight.id);
      if (kt) {
        kt.passiveActivations += 1;
        kt.tauntActivations = (kt.tauntActivations ?? 0) + 1;
        kt.tauntAffectedEnemies = (kt.tauntAffectedEnemies ?? 0) + affected;
      }
    }
    startActiveCast(ctx, knight, 'knight_passive_taunt');
    addEffect(ctx, {
      type: 'taunt_ring',
      team: knight.team,
      classId: knight.classId,
      casterTier: knight.tier,
      sourceId: knight.id,
      q: knight.q,
      r: knight.r,
      ttlTicks: 9,
    });
    addLog(ctx, knight.team, 'status', `${unitLabel(knight)} activates ${CLASS_DEFS.knight.passiveName[knight.team]} and provokes ${affected} nearby ${affected === 1 ? 'enemy' : 'enemies'}`, knight.id);
  }
}

function getWeightsForUnit(ctx: SimContext, unit: BattleUnitState): PSOWeights {
  return unit.team === 'player' ? ctx.playerWeights[unit.classId] : ctx.aiWeights[unit.classId];
}

function getEffectiveAtkSpeed(ctx: SimContext, unit: BattleUnitState): number {
  const rampBonus = unit.atkSpeedStacks * CLASS_BALANCE.archerRampPctPerStack;
  const artilleryMult = 1 + getEligibleArtilleryAtkSpeedBonus(unit.classId, ctx.synergyRanks[unit.team]);
  const frenzyMult = unit.frenzyTicks > 0
    ? 1 + (unit.tier >= 2 ? CLASS_BALANCE.barbarianFrenzySpeedPctT2 : CLASS_BALANCE.barbarianFrenzySpeedPctT1)
    : 1;
  const slowMult = (unit.slowTicks > 0 ? 0.75 : 1) * (unit.atkSlowTicks > 0 ? 1 - CLASS_BALANCE.mageFrostAttackSlowPct : 1);
  return Math.max(0.2, unit.baseAtkSpeed * artilleryMult * (1 + rampBonus) * frenzyMult * slowMult);
}

function getEffectiveAtk(unit: Pick<BattleUnitState, 'classId' | 'tier' | 'atk' | 'frenzyTicks'>): number {
  let atk = unit.atk;
  if (unit.classId === 'barbarian' && unit.frenzyTicks > 0) {
    atk *= unit.tier >= 2 ? 1 + CLASS_BALANCE.barbarianFrenzyAtkPctT2 : 1 + CLASS_BALANCE.barbarianFrenzyAtkPctT1;
  }
  return atk;
}

function getActionIntervalTicks(ctx: SimContext, unit: BattleUnitState): number {
  return Math.max(2, Math.round(20 / getEffectiveAtkSpeed(ctx, unit)));
}

function getOccupiedSet(ctx: SimContext, excludeId?: string): Set<string> {
  const set = new Set<string>();
  for (const u of ctx.units) {
    if (u.alive && u.id !== excludeId) {
      set.add(hexKey(u.q, u.r));
    }
  }
  return set;
}

function getUnitAtHex(ctx: SimContext, q: number, r: number): BattleUnitState | undefined {
  return ctx.units.find((u) => u.alive && u.q === q && u.r === r);
}

const BOARD_CELLS = GRID_ROWS * GRID_COLS;
const CELL_Q = new Int8Array(BOARD_CELLS);
const CELL_R = new Int8Array(BOARD_CELLS);
const CELL_NEIGHBORS: number[][] = Array.from({ length: BOARD_CELLS }, () => []);

for (let row = 0; row < GRID_ROWS; row++) {
  for (let col = 0; col < GRID_COLS; col++) {
    const idx = row * GRID_COLS + col;
    const { q, r } = offsetToAxial(col, row);
    CELL_Q[idx] = q;
    CELL_R[idx] = r;
    for (const dir of HEX_DIRS) {
      const nq = q + dir.q;
      const nr = r + dir.r;
      if (isValidHex(nq, nr)) {
        const off = axialToOffset(nq, nr);
        CELL_NEIGHBORS[idx].push(off.row * GRID_COLS + off.col);
      }
    }
  }
}

function hexIndex(q: number, r: number): number {
  const { col, row } = axialToOffset(q, r);
  return row * GRID_COLS + col;
}

function axialDistByIdx(idxA: number, qB: number, rB: number): number {
  const dq = CELL_Q[idxA] - qB;
  const dr = CELL_R[idxA] - rB;
  const ds = -CELL_Q[idxA] - CELL_R[idxA] - (-qB - rB);
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) / 2;
}

// Reusable scratch buffers (safe for single-threaded sync battle sim)
const bfsOccupied = new Uint8Array(BOARD_CELLS);
const bfsVisited = new Uint8Array(BOARD_CELLS);
const bfsSteps = new Uint8Array(BOARD_CELLS);
const bfsFirstStep = new Uint16Array(BOARD_CELLS);
const bfsQueue = new Uint16Array(BOARD_CELLS);
const bfsStartNeighbors = new Uint16Array(6);

function runBfsFromUnit(
  ctx: TargetingContext,
  unit: BattleUnitState,
  preferredTarget?: AxialCoord
): number {
  bfsOccupied.fill(0);
  for (const u of ctx.units) {
    if (u.alive && u.id !== unit.id) {
      bfsOccupied[hexIndex(u.q, u.r)] = 1;
    }
  }

  bfsVisited.fill(0);
  const startIdx = hexIndex(unit.q, unit.r);
  bfsVisited[startIdx] = 1;
  bfsSteps[startIdx] = 0;

  let snLen = 0;
  const startNeighbors = CELL_NEIGHBORS[startIdx];
  for (let i = 0; i < startNeighbors.length; i++) {
    const nIdx = startNeighbors[i];
    if (!bfsOccupied[nIdx]) {
      bfsStartNeighbors[snLen++] = nIdx;
    }
  }

  if (preferredTarget && snLen > 1) {
    for (let i = 1; i < snLen; i++) {
      const key = bfsStartNeighbors[i];
      const keyDist = axialDistByIdx(key, preferredTarget.q, preferredTarget.r);
      const keyCenter = Math.abs(CELL_R[key] - CENTER_ROW);
      let j = i - 1;
      while (j >= 0) {
        const cur = bfsStartNeighbors[j];
        const curDist = axialDistByIdx(cur, preferredTarget.q, preferredTarget.r);
        const curCenter = Math.abs(CELL_R[cur] - CENTER_ROW);
        if (curDist < keyDist || (curDist === keyDist && curCenter <= keyCenter)) break;
        bfsStartNeighbors[j + 1] = cur;
        j--;
      }
      bfsStartNeighbors[j + 1] = key;
    }
  }

  let qLen = 0;
  for (let i = 0; i < snLen; i++) {
    const nIdx = bfsStartNeighbors[i];
    bfsVisited[nIdx] = 1;
    bfsSteps[nIdx] = 1;
    bfsFirstStep[nIdx] = nIdx;
    bfsQueue[qLen++] = nIdx;
  }

  let head = 0;
  while (head < qLen) {
    const currIdx = bfsQueue[head++];
    const nextStepCount = bfsSteps[currIdx] + 1;
    const fs = bfsFirstStep[currIdx];
    const neighbors = CELL_NEIGHBORS[currIdx];
    for (let i = 0; i < neighbors.length; i++) {
      const nIdx = neighbors[i];
      if (bfsOccupied[nIdx] || bfsVisited[nIdx]) continue;
      bfsVisited[nIdx] = 1;
      bfsSteps[nIdx] = nextStepCount;
      bfsFirstStep[nIdx] = fs;
      bfsQueue[qLen++] = nIdx;
    }
  }

  return qLen;
}

function isEnemyReachableFromBfs(
  unit: BattleUnitState,
  enemy: BattleUnitState,
  qLen: number
): boolean {
  if (hexDistance(unit, enemy) <= unit.range) return true;
  if (unit.range === 1) {
    const eNeighbors = CELL_NEIGHBORS[hexIndex(enemy.q, enemy.r)];
    for (let i = 0; i < eNeighbors.length; i++) {
      if (bfsVisited[eNeighbors[i]]) return true;
    }
    return false;
  }
  for (let i = 0; i < qLen; i++) {
    if (axialDistByIdx(bfsQueue[i], enemy.q, enemy.r) <= unit.range) return true;
  }
  return false;
}

function normalizeSpreadAngleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function getMageSplashTargets(ctx: TargetingContext, unit: BattleUnitState, target: BattleUnitState): BattleUnitState[] {
  const srcPt = axialToUnitXY(unit.q, unit.r);
  const tgtPt = axialToUnitXY(target.q, target.r);
  const dx = tgtPt.x - srcPt.x;
  const dy = tgtPt.y - srcPt.y;
  const travelDir = Math.hypot(dx, dy) > 1e-6
    ? vectorToDirection8(dx, dy)
    : vectorToDirection8(axialToUnitXY(HEX_DIRS[unit.facingDir].q, HEX_DIRS[unit.facingDir].r).x, axialToUnitXY(HEX_DIRS[unit.facingDir].q, HEX_DIRS[unit.facingDir].r).y);
  const travelRad = (DIRECTION_MAP[travelDir].degrees * Math.PI) / 180;
  const count = unit.tier >= 2 ? 4 : 2;
  const splashDirs = HEX_DIRS.map((offset, dir) => {
    const pt = axialToUnitXY(offset.q, offset.r);
    const angle = Math.atan2(pt.y, pt.x);
    const diff = normalizeSpreadAngleDiff(angle, travelRad);
    const score = Math.abs(diff) + (diff < 0 ? 0.005 : 0);
    return { dir, score };
  })
    .sort((a, b) => a.score - b.score)
    .slice(0, count)
    .map((item) => item.dir);
  const splashHexes = splashDirs.map((dir) => ({ q: target.q + HEX_DIRS[dir].q, r: target.r + HEX_DIRS[dir].r }));
  return ctx.units.filter((enemy) =>
    enemy.alive && enemy.team !== unit.team && enemy.id !== target.id &&
    splashHexes.some((hex) => hex.q === enemy.q && hex.r === enemy.r)
  );
}

export interface PredictedHitOutcome {
  rawDamage: number;
  totalHitValue: number;
  shieldAbsorbed: number;
  actualHpLost: number;
  overkill: number;
}

export interface PredictedBasicDamage {
  normal: number;
  critical: number;
  normalHit: number;
  criticalHit: number;
  expectedHpDamage: number;
  critChance: number;
}

export function computeDamageAfterDefense(defenderDef: number, rawDamage: number, ignoreDef = 0): number {
  return Math.max(1, rawDamage - Math.max(0, defenderDef - ignoreDef));
}

export function predictHitOutcome(
  defender: Pick<BattleUnitState, 'hp' | 'def' | 'shield'>,
  rawDamage: number,
  ignoreDef = 0
): PredictedHitOutcome {
  const totalHitValue = computeDamageAfterDefense(defender.def, rawDamage, ignoreDef);
  const shieldAbsorbed = Math.min(Math.max(0, defender.shield), totalHitValue);
  const hpAfterShield = Math.max(0, totalHitValue - shieldAbsorbed);
  const actualHpLost = Math.min(Math.max(0, defender.hp), hpAfterShield);
  const overkill = Math.max(0, hpAfterShield - actualHpLost);
  return { rawDamage, totalHitValue, shieldAbsorbed, actualHpLost, overkill };
}

export function computeBasicRawDamage(
  attacker: Pick<BattleUnitState, 'classId' | 'tier' | 'atk' | 'frenzyTicks' | 'vanishBonusReady'>,
  isCrit: boolean
): number {
  const baseRaw = getEffectiveAtk(attacker);
  const critAdjusted = isCrit ? Math.ceil(baseRaw * 1.5) : baseRaw;
  const ambushMultiplier = attacker.classId === 'assassin' && attacker.vanishBonusReady ? AMBUSH_MULTIPLIER : 1;
  return critAdjusted * ambushMultiplier;
}

export function getEffectiveCritChanceForUnit(
  attacker: Pick<BattleUnitState, 'classId' | 'critRate'>,
  teamRanks: TeamSynergyRanks
): number {
  const critBonus = getEligiblePrecisionCritBonus(attacker.classId, teamRanks);
  return Math.min(1, attacker.critRate + critBonus);
}

function getEffectiveCritChance(ctx: TargetingContext, attacker: BattleUnitState): number {
  return getEffectiveCritChanceForUnit(attacker, ctx.synergyRanks[attacker.team]);
}

export function predictBasicDamageOutcomes(
  attacker: Pick<BattleUnitState, 'classId' | 'tier' | 'atk' | 'critRate' | 'frenzyTicks' | 'vanishBonusReady'>,
  target: Pick<BattleUnitState, 'hp' | 'def' | 'shield'>,
  teamRanks: TeamSynergyRanks = {}
): PredictedBasicDamage {
  const normalRaw = computeBasicRawDamage(attacker, false);
  const criticalRaw = computeBasicRawDamage(attacker, true);
  const normalOutcome = predictHitOutcome(target, normalRaw);
  const criticalOutcome = predictHitOutcome(target, criticalRaw);
  const critChance = getEffectiveCritChanceForUnit(attacker, teamRanks);
  const expectedHpDamage = normalOutcome.actualHpLost * (1 - critChance) + criticalOutcome.actualHpLost * critChance;
  return {
    normal: normalOutcome.actualHpLost,
    critical: criticalOutcome.actualHpLost,
    normalHit: normalOutcome.totalHitValue,
    criticalHit: criticalOutcome.totalHitValue,
    expectedHpDamage,
    critChance,
  };
}

function getBasicDamageOutcomes(ctx: TargetingContext, attacker: BattleUnitState, target: BattleUnitState): PredictedBasicDamage {
  return predictBasicDamageOutcomes(attacker, target, ctx.synergyRanks[attacker.team]);
}

function preference(weights: PSOWeights, key: keyof PSOWeights): number {
  const value = weights[key];
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value!)) : 0.5;
}

function scoreTargetPool(
  ctx: TargetingContext,
  unit: BattleUnitState,
  pool: BattleUnitState[],
  weights: PSOWeights
): BattleUnitState {
  let candidates = pool;
  const invisible = isUnitInvisible(unit);
  if (unit.attackCount === 0 && candidates.length > 1 && !invisible) {
    let minFirstDist = Infinity;
    for (const e of candidates) {
      const d = hexDistance(unit, e);
      if (d < minFirstDist) minFirstDist = d;
    }
    candidates = candidates.filter((e) => hexDistance(unit, e) === minFirstDist);
  }
  if (candidates.length === 1) return candidates[0];

  let minDist = Infinity;
  let maxDist = -Infinity;
  let minHpRatio = Infinity;
  let maxHpRatio = -Infinity;
  let minThreat = Infinity;
  let maxThreat = -Infinity;

  const alliedUnits = unit.classId === 'knight'
    ? ctx.units.filter((ally) => ally.alive && ally.team === unit.team)
    : [];
  const weakestAlly = Math.max(0, ...alliedUnits.map((ally) => 1 - ally.hp / ally.maxHp));
  const entries = candidates.map((e) => {
    const dist = hexDistance(unit, e);
    const hpRatio = e.hp / e.maxHp;
    const threat = e.atk * e.baseAtkSpeed + (e.tier - 1) * 0.5;
    if (dist < minDist) minDist = dist;
    if (dist > maxDist) maxDist = dist;
    if (hpRatio < minHpRatio) minHpRatio = hpRatio;
    if (hpRatio > maxHpRatio) maxHpRatio = hpRatio;
    if (threat < minThreat) minThreat = threat;
    if (threat > maxThreat) maxThreat = threat;
    return { e, dist, hpRatio, threat };
  });

  const distSpan = Math.max(1, maxDist - minDist);
  const hpSpan = Math.max(1e-6, maxHpRatio - minHpRatio);
  const threatSpan = Math.max(1e-6, maxThreat - minThreat);

  let best = entries[0].e;
  let bestScore = -Infinity;

  for (const item of entries) {
    const nearNorm = maxDist === minDist ? 1 : 1 - (item.dist - minDist) / distSpan;
    const lowNorm = maxHpRatio === minHpRatio ? 1 : 1 - (item.hpRatio - minHpRatio) / hpSpan;
    const threatNorm = maxThreat === minThreat ? 0.5 : (item.threat - minThreat) / threatSpan;

    const nearestWeight = invisible ? 0.05 : 0.2;
    let score = nearestWeight * nearNorm + 0.1 * lowNorm + 0.1 * threatNorm;
    switch (unit.classId) {
      case 'knight': {
        const tauntRadius = unit.tier >= 2
          ? CLASS_BALANCE.knightProvocationRadiusT2
          : (ctx.balanceOverrides?.knightProvocationRadiusT1 ?? CLASS_BALANCE.knightProvocationRadiusT1);
        const alliesThreatened = alliedUnits.filter((ally) => hexDistance(ally, item.e) <= Math.max(1, item.e.range)).length;
        const zoneEnemies = entries.filter((other) => hexDistance(item.e, other.e) <= tauntRadius).length;
        const zoneCoverage = Math.min(1, Math.max(0, zoneEnemies - 1) / 3);
        const allyProtection = Math.min(
          1,
          (alliesThreatened / Math.max(1, alliedUnits.length)) * (0.5 + 0.5 * weakestAlly) * (0.85 + 0.15 * zoneCoverage)
        );
        score += (0.2 + 0.6 * preference(weights, 'w_allyProtection')) * allyProtection;
        score += (0.2 + 0.6 * preference(weights, 'w_engagement')) * nearNorm;
        break;
      }
      case 'barbarian': {
        const clusteredEnemies = ctx.units.filter((other) => other.alive && other.team !== unit.team && hexDistance(item.e, other) <= 1).length;
        const cluster = Math.min(1, Math.max(0, clusteredEnemies - 1) / 3);
        score += (0.2 + 0.6 * preference(weights, 'w_cluster')) * cluster;
        score += (0.2 + 0.6 * preference(weights, 'w_nearest')) * nearNorm;
        break;
      }
      case 'assassin': {
        const { normal, critical, critChance } = getBasicDamageOutcomes(ctx, unit, item.e);
        let execution = critChance * Number(critical >= item.e.hp) + (1 - critChance) * Number(normal >= item.e.hp);
        const missingRatio = Math.max(0, item.e.maxHp - item.e.hp) / Math.max(1, item.e.maxHp);
        const weakenedScore = Math.min(1, missingRatio * 1.15);
        let superExecuteBonus = 0;
        if (unit.energy >= unit.maxEnergy) {
          const superBase = ctx.balanceOverrides?.assassinSuperRaw
            ? (unit.tier >= 3 ? ctx.balanceOverrides.assassinSuperRaw[1] : ctx.balanceOverrides.assassinSuperRaw[0])
            : (unit.tier >= 3 ? CLASS_BALANCE.assassinSuperRawT3 : CLASS_BALANCE.assassinSuperRawT1);
          const missingPct = ctx.balanceOverrides?.assassinSuperMissingHpPct ?? CLASS_BALANCE.assassinSuperMissingHpPct;
          const superRaw = computeShadowSlashRawDamage(item.e, superBase, missingPct);
          const ignoreDef = unit.tier === 3 ? CLASS_BALANCE.assassinSuperIgnoreDefT3 : 0;
          const sNormal = predictHitOutcome(item.e, superRaw, ignoreDef).actualHpLost;
          const sCrit = predictHitOutcome(item.e, Math.ceil(superRaw * 1.5), ignoreDef).actualHpLost;
          superExecuteBonus = critChance * Number(sCrit >= item.e.hp) + (1 - critChance) * Number(sNormal >= item.e.hp);
        }
        execution = Math.min(1, Math.max(execution, 0.5 * superExecuteBonus + 0.25 * weakenedScore));
        let backline = item.e.range > 1 ? 1 : 0.15;
        if (invisible && unit.vanishTicks > 0 && item.e.range > 1) {
          const moveTicks = getMoveTicks(ctx, unit);
          const etaTicks = Math.max(0, item.dist - unit.range) * moveTicks;
          backline *= etaTicks <= unit.vanishTicks ? 1 : 0.72;
        }
        score += (0.2 + 0.6 * preference(weights, 'w_execute')) * execution;
        score += (0.2 + 0.6 * preference(weights, 'w_backline')) * backline;
        break;
      }
      case 'archer': {
        const { normal, critical, critChance } = getBasicDamageOutcomes(ctx, unit, item.e);
        const maxHp = Math.max(1, item.e.maxHp);
        const effectiveDamage = Math.min(1, (normal / maxHp) * (1 - critChance) + (critical / maxHp) * critChance);
        score += (0.2 + 0.6 * preference(weights, 'w_effectiveDamage')) * effectiveDamage;
        break;
      }
      case 'mage': {
        const ratio = unit.tier >= 2 ? CLASS_BALANCE.mageSplashPctT2 : CLASS_BALANCE.mageSplashPctT1;
        const raw = getEffectiveAtk(unit) * ratio;
        const splashDamage = getMageSplashTargets(ctx, unit, item.e).reduce((sum, splashTarget) => {
          const outcome = predictHitOutcome(splashTarget, raw);
          return sum + outcome.actualHpLost / Math.max(1, splashTarget.maxHp);
        }, 0);
        score += (0.2 + 0.6 * preference(weights, 'w_splash')) * Math.min(1, splashDamage / 2);
        break;
      }
    }

    if (
      score > bestScore + 1e-6 ||
      (Math.abs(score - bestScore) <= 1e-6 &&
        (item.dist < hexDistance(unit, best) ||
          (item.dist === hexDistance(unit, best) && item.e.id < best.id)))
    ) {
      bestScore = score;
      best = item.e;
    }
  }

  return best;
}

function selectTarget(ctx: TargetingContext, unit: BattleUnitState, weights: PSOWeights): BattleUnitState | null {
  const aliveEnemies = ctx.units.filter((u) => u.alive && u.team !== unit.team);
  if (aliveEnemies.length === 0) return null;

  const visibleEnemies = aliveEnemies.filter((enemy) => !isUnitInvisible(enemy));
  if (unit.tauntTicks > 0 && unit.tauntSourceId) {
    const taunter = visibleEnemies.find((e) => e.id === unit.tauntSourceId);
    if (taunter) return taunter;
  }

  // Invisible Assassins cannot be direct targets. Area attacks still use all living enemies.
  if (visibleEnemies.length === 0) return null;

  const initialPick = scoreTargetPool(ctx, unit, visibleEnemies, weights);
  if (hexDistance(unit, initialPick) <= unit.range || visibleEnemies.length === 1) {
    return initialPick;
  }

  // Only check BFS reachability when the preferred target is currently out of range
  const qLen = runBfsFromUnit(ctx, unit);
  if (isEnemyReachableFromBfs(unit, initialPick, qLen)) {
    return initialPick;
  }

  const reachableEnemies = visibleEnemies.filter((e) => isEnemyReachableFromBfs(unit, e, qLen));
  if (reachableEnemies.length === 0) {
    return initialPick;
  }
  return scoreTargetPool(ctx, unit, reachableEnemies, weights);
}

export function selectOpeningTarget(
  unitId: string,
  playerFormation: readonly PlacedUnit[],
  aiFormation: readonly PlacedUnit[],
  playerWeights: ClassPSOProfile,
  aiWeights: ClassPSOProfile
): BattleUnitState | null {
  const units = createBattleUnits(playerFormation, aiFormation);
  const unit = units.find((candidate) => candidate.id === unitId);
  if (!unit) return null;

  const synergyRanks = {
    player: computeTeamSynergyRanks(playerFormation),
    ai: computeTeamSynergyRanks(aiFormation),
  };
  const weights = unit.team === 'player' ? playerWeights : aiWeights;
  return selectTarget({ units, synergyRanks }, unit, weights[unit.classId]);
}

function applyDamage(
  ctx: SimContext,
  attacker: BattleUnitState | null,
  defender: BattleUnitState,
  rawDamage: number,
  opts: {
    isRanged: boolean;
    isCrit: boolean;
    ignoreDef?: number;
    label?: string;
    sourceHex?: AxialCoord;
    batchedStrike?: boolean;
    skipProvocation?: boolean;
  }
): { actualHPDamage: number; killed: boolean } {
  if (!defender.alive) return { actualHPDamage: 0, killed: false };

  const { totalHitValue, shieldAbsorbed: absorbed, actualHpLost, overkill } = predictHitOutcome(
    defender,
    rawDamage,
    opts.ignoreDef
  );

  if (absorbed > 0) {
    defender.shield -= absorbed;
    if (ctx.recordTelemetry) {
      const defT = ctx.telemetryMap.get(defender.id);
      if (defT) defT.shieldAbsorbed += absorbed;
      const sourceId = ctx.shieldSourceByUnitId.get(defender.id);
      if (sourceId && sourceId !== defender.id) {
        const srcT = ctx.telemetryMap.get(sourceId);
        if (srcT) {
          srcT.shieldAbsorbedForAllies += absorbed;
          srcT.allyProtectionValue += absorbed;
        }
      }
    }
    if (defender.shield <= 0) {
      defender.shield = 0;
      ctx.shieldSourceByUnitId.delete(defender.id);
    }
  }

  defender.hp -= actualHpLost;
  defender.damageTaken += totalHitValue;
  defender.hitFlashTicks = 3;

  if (attacker) {
    attacker.damageDealt += actualHpLost;
  }

  if (ctx.recordTelemetry) {
    const defT = ctx.telemetryMap.get(defender.id);
    if (defT) {
      defT.actualDamageTaken += actualHpLost;
      if (defT.firstEngagementMs === null || defT.firstEngagementMs === undefined) {
        defT.damageTakenBeforeEngagement = (defT.damageTakenBeforeEngagement ?? 0) + actualHpLost;
      }
      if (attacker && attacker.tauntTicks > 0 && attacker.tauntSourceId === defender.id) {
        defT.tauntedHitsIntercepted += 1;
        defT.allyProtectionValue += 8;
      }
    }
    if (attacker) {
      const atkT = ctx.telemetryMap.get(attacker.id);
      if (atkT) {
        atkT.actualDamageDealt += actualHpLost;
        atkT.overkillDealt += overkill;
        if (atkT.firstEngagementMs === null || atkT.firstEngagementMs === undefined) {
          atkT.firstEngagementMs = ctx.tick * CLASS_BALANCE.tickMs;
        }
        const opposingTeam: Team = attacker.team === 'player' ? 'ai' : 'player';
        if (defender.range > 1 || isHexInTeamZone(defender.q, defender.r, opposingTeam)) {
          atkT.accessedBackline = true;
        }
      }
    }
  }

  // Vanguard converts actual HP lost (not shield absorption) into Mana.
  const vanguardThreshold = getVanguardThreshold(ctx, defender);
  if (actualHpLost > 0 && vanguardThreshold !== null) {
    defender.hpLostRemainder += actualHpLost;
    let vanguardManaGained = 0;
    while (defender.hpLostRemainder >= vanguardThreshold) {
      defender.hpLostRemainder -= vanguardThreshold;
      const beforeEnergy = defender.energy;
      gainEnergy(defender, 1);
      if (defender.energy > beforeEnergy) vanguardManaGained += 1;
    }
    if (ctx.recordTelemetry) {
      const defT = ctx.telemetryMap.get(defender.id);
      if (defT) {
        defT.vanguardHpLost = (defT.vanguardHpLost ?? 0) + actualHpLost;
        defT.vanguardManaGained = (defT.vanguardManaGained ?? 0) + vanguardManaGained;
      }
    }
  }

  if (defender.classId === 'knight' && attacker && !opts.skipProvocation) applyProvocation(ctx, defender);

  if (ctx.recordSnapshots && !opts.batchedStrike) {
    addEffect(ctx, {
      type: 'damage',
      team: attacker?.team ?? (defender.team === 'player' ? 'ai' : 'player'),
      q: defender.q,
      r: defender.r,
      text: opts.isCrit ? `${totalHitValue}!` : `${totalHitValue}`,
      isCrit: opts.isCrit,
      ttlTicks: 14,
    });
  }

  if (ctx.recordLogs && attacker) {
    if (opts.isCrit) {
      addLog(ctx, attacker.team, 'crit', `${unitLabel(attacker)} crits ${unitLabel(defender)}${opts.label ? ' (' + opts.label + ')' : ''} for ${totalHitValue}`, attacker.id, defender.id);
    } else if (opts.label) {
      addLog(ctx, attacker.team, 'attack', `${unitLabel(attacker)} hits ${unitLabel(defender)} (${opts.label}) for ${totalHitValue}`, attacker.id, defender.id);
    }
  }

  let killed = false;
  if (defender.hp <= 0) {
    defender.hp = 0;
    defender.alive = false;
    defender.tauntTicks = 0;
    defender.tauntSourceId = null;
    clearUnitCastState(ctx, defender);
    killed = true;
    ctx.shieldSourceByUnitId.delete(defender.id);
    ctx.stunSourceByUnitId.delete(defender.id);
    ctx.freezeSourceByUnitId.delete(defender.id);
    ctx.shatterSourceByUnitId.delete(defender.id);
    for (const other of ctx.units) {
      if (other.alive && other.tauntSourceId === defender.id) {
        other.tauntTicks = 0;
        other.tauntSourceId = null;
      }
    }
    if (ctx.recordTelemetry && !ctx.diedAtTickByUnitId.has(defender.id)) {
      ctx.diedAtTickByUnitId.set(defender.id, ctx.tick);
    }
    if (defender.classId === 'assassin') clearVanish(defender);
    if (attacker && attacker.alive) {
      attacker.kills += 1;
      ctx.unitLastKillTick.set(attacker.id, ctx.tick);
      if (ctx.recordTelemetry) {
        const atkT = ctx.telemetryMap.get(attacker.id);
        if (atkT) atkT.kills += 1;
      }
      if (!opts.batchedStrike) {
        gainEnergy(attacker, 1);
        if (attacker.classId === 'assassin') activateKillVanish(ctx, attacker);
      }
      addLog(ctx, attacker.team, 'kill', `${unitLabel(attacker)} eliminated ${unitLabel(defender)}`, attacker.id, defender.id);
    } else {
      addLog(ctx, defender.team === 'player' ? 'ai' : 'player', 'kill', `${unitLabel(defender)} was eliminated`, undefined, defender.id);
    }

    if (ctx.recordTelemetry && defender.range > 1) {
      const hasUnengagedKnight = ctx.units.some((ally) => {
        if (!ally.alive || ally.team !== defender.team || ally.classId !== 'knight') return false;
        const kt = ctx.telemetryMap.get(ally.id);
        return (kt?.allyProtectionValue ?? 0) === 0;
      });
      if (hasUnengagedKnight) {
        ctx.tactical.byTeam[defender.team].backlineDeathsWithoutProtection += 1;
      }
    }
  }

  return { actualHPDamage: actualHpLost, killed };
}

function singleShadowSlashRadius(ctx: SimContext): number {
  return CLASS_BALANCE.assassinSuperRadiusT1 + Number(ctx.assassinExperiment === 'teleport-reach');
}

function getShadowSlashLandings(target: BattleUnitState, occupied: Set<string>): AxialCoord[] {
  const free = hexNeighbors(target.q, target.r).filter((hex) => !occupied.has(hexKey(hex.q, hex.r)));
  return free.sort((a, b) => Number(isAttackFromRear(target, target.facingDir, b)) - Number(isAttackFromRear(target, target.facingDir, a)));
}

export function computeShadowSlashRawDamage(
  target: Pick<BattleUnitState, 'hp' | 'maxHp'>,
  base: number,
  missingHpPct = CLASS_BALANCE.assassinSuperMissingHpPct
): number {
  const missingHp = Math.max(0, target.maxHp - target.hp);
  return base + missingHp * missingHpPct;
}

function shadowSlashRawDamage(ctx: Pick<SimContext, 'balanceOverrides'>, target: BattleUnitState, base: number): number {
  const missingPct = ctx.balanceOverrides?.assassinSuperMissingHpPct ?? CLASS_BALANCE.assassinSuperMissingHpPct;
  return computeShadowSlashRawDamage(target, base, missingPct);
}

interface ShadowSlashCandidate {
  target: BattleUnitState;
  distance: number;
  landings: AxialCoord[];
}

function planTier3ShadowSlash(ctx: SimContext, unit: BattleUnitState, origin: AxialCoord) {
  // The caster occupies its origin until every strike resolves.
  const occupied = getOccupiedSet(ctx);
  const candidates: ShadowSlashCandidate[] = [];
  for (const target of ctx.units) {
    if (!target.alive || target.team === unit.team || isUnitInvisible(target)) continue;
    const distance = hexDistance(origin, target);
    if (distance > CLASS_BALANCE.assassinSuperRadiusT3) continue;
    const landings = getShadowSlashLandings(target, occupied);
    if (landings.length > 0) candidates.push({ target, distance, landings });
  }
  candidates.sort((a, b) => {
    if (a.distance !== b.distance) return b.distance - a.distance;
    if (a.target.id === b.target.id) return 0;
    return a.target.id < b.target.id ? -1 : 1;
  });

  const assigned = new Map<ShadowSlashCandidate, AxialCoord>();
  const reservations = new Map<string, ShadowSlashCandidate>();
  function reserve(candidate: ShadowSlashCandidate, visited: Set<string>): boolean {
    // Move an earlier reservation only when a new target has no free landing of its own.
    for (const landing of candidate.landings) {
      const key = hexKey(landing.q, landing.r);
      if (visited.has(key) || reservations.has(key)) continue;
      reservations.set(key, candidate);
      assigned.set(candidate, landing);
      return true;
    }
    for (const landing of candidate.landings) {
      const key = hexKey(landing.q, landing.r);
      if (visited.has(key)) continue;
      visited.add(key);
      const reservedBy = reservations.get(key);
      if (reservedBy && reserve(reservedBy, visited)) {
        reservations.set(key, candidate);
        assigned.set(candidate, landing);
        return true;
      }
    }
    return false;
  }

  const selected: ShadowSlashCandidate[] = [];
  for (const candidate of candidates) {
    if (reserve(candidate, new Set())) selected.push(candidate);
    if (selected.length === CLASS_BALANCE.assassinSuperMaxClones) break;
  }
  const superRawT3 = ctx.balanceOverrides?.assassinSuperRaw?.[1] ?? CLASS_BALANCE.assassinSuperRawT3;
  return {
    availableTargets: candidates.length,
    clones: selected.map((candidate) => {
      // A candidate enters selected only after a successful reservation.
      const landing = assigned.get(candidate)!;
      return {
        target: candidate.target,
        distance: candidate.distance,
        landing,
        facingDir: closestHexDir(landing, candidate.target, unit.facingDir),
        rawDamage: shadowSlashRawDamage(ctx, candidate.target, superRawT3),
      };
    }),
  };
}

function planArcherBarrage(ctx: TargetingContext, unit: BattleUnitState, preferred: BattleUnitState | null, weights: PSOWeights) {
  const enemies = ctx.units.filter((enemy) => enemy.alive && enemy.team !== unit.team &&
    hexDistance(unit, enemy) <= CLASS_BALANCE.archerSuperRange);
  const legalTargets = enemies.filter((enemy) => !isUnitInvisible(enemy));
  const { projectileCount } = getArcherSuper(unit.tier);
  const aimAt = (target: BattleUnitState) => {
    const rays = getArcherBarrageRays(unit, unit.facingDir, target, projectileCount);
    if (!rays.some(({ hexes }) => hexes.some(({ q, r }) => q === target.q && r === target.r))) return null;
    const hitCounts = new Map<string, number>();
    const rayHits = rays.map(({ hexes }) => enemies.filter((enemy) => {
      const prior = hitCounts.get(enemy.id) ?? 0;
      if (prior >= CLASS_BALANCE.archerSuperMaxHitsPerEnemy ||
          !hexes.some(({ q, r }) => q === enemy.q && r === enemy.r)) return false;
      hitCounts.set(enemy.id, prior + 1);
      return true;
    }));
    const potentialHits = rayHits.reduce((total, hits) => total + hits.length, 0);
    return { origin: { q: unit.q, r: unit.r }, target, rays, rayHits, potentialHits };
  };

  if (preferred && legalTargets.includes(preferred)) {
    const plan = aimAt(preferred);
    if (plan) return plan;
  }
  if (unit.tauntTicks > 0 && unit.tauntSourceId === preferred?.id) return null;
  let alternatives = legalTargets.filter((target) => target !== preferred);
  while (alternatives.length) {
    const target = scoreTargetPool(ctx, unit, alternatives, weights);
    const plan = aimAt(target);
    if (plan) return plan;
    alternatives = alternatives.filter((enemy) => enemy !== target);
  }
  return null;
}

export function previewArcherBarrage(
  units: BattleUnitState[], unit: BattleUnitState, playerWeights = getDefaultPSOProfile(), aiWeights = getDefaultPSOProfile(),
) {
  const ctx = { units, synergyRanks: {
    player: computeTeamSynergyRanks(units.filter(({ team }) => team === 'player')),
    ai: computeTeamSynergyRanks(units.filter(({ team }) => team === 'ai')),
  } };
  const weights = (unit.team === 'player' ? playerWeights : aiWeights).archer;
  return planArcherBarrage(ctx, unit, selectTarget(ctx, unit, weights), weights);
}

export function previewOpeningArcherBarrage(
  unitId: string, playerFormation: readonly PlacedUnit[], aiFormation: readonly PlacedUnit[],
  playerWeights?: ClassPSOProfile, aiWeights?: ClassPSOProfile,
) {
  const units = createBattleUnits(playerFormation, aiFormation);
  const unit = units.find((candidate) => candidate.id === unitId && candidate.classId === 'archer');
  return unit ? previewArcherBarrage(units, unit, playerWeights, aiWeights) : null;
}

function prepareArcherBarragePlan(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState, weights: PSOWeights) {
  const plan = planArcherBarrage(ctx, unit, target, weights);
  if (!plan) return null;
  const utility = Math.min(1, plan.potentialHits * 0.12);
  const basicUtility = hexDistance(unit, target) <= unit.range ? getBasicActionUtility(ctx, unit, target) : 0;
  if (utility - basicUtility < getSuperThreshold(weights, 'archer') && unit.superWaitTicks < SUPER_WAIT_TICKS) return null;
  return plan;
}

function tryCastArcherBarrage(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState, weights: PSOWeights): boolean {
  const plan = prepareArcherBarragePlan(ctx, unit, target, weights);
  if (!plan) return false;

  unit.facingDir = closestHexDir(unit, plan.target, unit.facingDir);
  if (ctx.recordTelemetry) {
    const ut = ctx.telemetryMap.get(unit.id);
    if (ut) ut.supersCast += 1;
  }
  if (ctx.recordSnapshots) {
    addEffect(ctx, {
      type: 'cone_rays', team: unit.team, q: unit.q, r: unit.r, ttlTicks: 10,
      rayAnglesRad: plan.rays.map(({ angle }) => angle),
      rayLengths: plan.rays.map(({ length }) => length),
    });
  }
  const name = CLASS_DEFS.archer.superName[unit.team];
  const castLog = addLog(ctx, unit.team, 'super', `${unitLabel(unit)} fires ${name}!`, unit.id, plan.target.id);
  const { rawDamage, ignoreDef } = getArcherSuper(unit.tier);
  const hitRecords = ctx.recordLogs || ctx.recordTelemetry ? new Map<BattleUnitState, number>() : undefined;
  let hits = 0;
  for (const enemies of plan.rayHits) {
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      applyDamage(ctx, unit, enemy, rawDamage, { isRanged: true, isCrit: false, ignoreDef, label: castLog ? name : undefined });
      if (hitRecords) hitRecords.set(enemy, (hitRecords.get(enemy) ?? 0) + 1);
      hits += 1;
    }
  }
  if (ctx.recordTelemetry) {
    const teamTac = ctx.tactical.byTeam[unit.team];
    teamTac.barrageCasts += 1;
    teamTac.barrageTotalHits += hits;
    teamTac.barragePotentialHits += plan.potentialHits;
    if (hitRecords && hitRecords.size >= 2) {
      const victimTeam = unit.team === 'player' ? 'ai' : 'player';
      ctx.tactical.byTeam[victimTeam].aoeMultiHitsTaken += 1;
    }
  }
  if (castLog && hitRecords) {
    castLog.archerBarrage = {
      origin: plan.origin,
      aim: { q: plan.target.q, r: plan.target.r },
      projectileCount: plan.rays.length,
      potentialHits: plan.potentialHits,
      hits,
      hitsByTarget: Array.from(hitRecords, ([enemy, count]) => ({ q: enemy.q, r: enemy.r, targetId: enemy.id, count })),
    };
  }
  unit.energy = 0;
  unit.superWaitTicks = 0;
  startActiveCast(ctx, unit, 'archer_super_barrage');
  return true;
}

function getBasicActionUtility(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState): number {
  const damage = getBasicDamageOutcomes(ctx, unit, target);
  let utility = damage.expectedHpDamage / Math.max(1, target.maxHp);
  if (unit.classId === 'mage') {
    utility += getMageSplashTargets(ctx, unit, target).reduce((sum, enemy) => {
      const pct = unit.tier >= 2 ? CLASS_BALANCE.mageSplashPctT2 : CLASS_BALANCE.mageSplashPctT1;
      const raw = getEffectiveAtk(unit) * pct;
      return sum + predictHitOutcome(enemy, raw).actualHpLost / Math.max(1, enemy.maxHp);
    }, 0);
  }
  return Math.max(0, Math.min(1, utility));
}

function getSuperUtility(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState): number {
  const enemies = ctx.units.filter((enemy) => enemy.alive && enemy.team !== unit.team);
  switch (unit.classId) {
    case 'knight': {
      const selfNeed = 1 - unit.shield / Math.max(1, Math.round(unit.maxHp * (unit.tier === 3 ? CLASS_BALANCE.knightShieldPctT3 : CLASS_BALANCE.knightShieldPctT1)));
      const allies = ctx.units.filter((ally) => ally.alive && ally.team === unit.team && ally.id !== unit.id && hexDistance(unit, ally) === 1);
      const allyNeed = unit.tier === 3 && allies.length > 0
        ? allies.reduce((sum, ally) => sum + (1 - ally.shield / Math.max(1, ally.maxHp * CLASS_BALANCE.knightAllyShieldPctT3)), 0) / allies.length
        : 0;
      const tauntRadius = unit.tier >= 2
        ? CLASS_BALANCE.knightProvocationRadiusT2
        : (ctx.balanceOverrides?.knightProvocationRadiusT1 ?? CLASS_BALANCE.knightProvocationRadiusT1);
      const threat = enemies.filter((enemy) => hexDistance(unit, enemy) <= Math.max(tauntRadius, enemy.range)).length / Math.max(1, enemies.length);
      return Math.max(0, Math.min(1, 0.45 * selfNeed + 0.4 * allyNeed + 0.15 * threat));
    }
    case 'barbarian': {
      const raw = unit.tier === 3 ? CLASS_BALANCE.barbarianSuperRawT3 : CLASS_BALANCE.barbarianSuperRawT1;
      const ignoreDef = unit.tier === 3 ? CLASS_BALANCE.barbarianSuperIgnoreDefT3 : 0;
      const hits = enemies.filter((enemy) => hexDistance(unit, enemy) === 1);
      const damage = hits.reduce((sum, enemy) => {
        const hit = predictHitOutcome(enemy, raw, ignoreDef);
        return sum + (hit.actualHpLost + hit.shieldAbsorbed) / Math.max(1, enemy.maxHp);
      }, 0);
      const collisions = unit.tier === 3 ? hits.filter((enemy) => {
        const dq = enemy.q - unit.q;
        const dr = enemy.r - unit.r;
        return !isValidHex(enemy.q + dq, enemy.r + dr) || Boolean(getUnitAtHex(ctx, enemy.q + dq, enemy.r + dr));
      }).length * 0.12 : 0;
      return Math.max(0, Math.min(1, damage * 0.45 + collisions));
    }
    case 'assassin': {
      const radius = singleShadowSlashRadius(ctx);
      const occupied = getOccupiedSet(ctx, unit.id);
      const candidates = enemies.filter((enemy) => !isUnitInvisible(enemy) && hexDistance(unit, enemy) <= radius &&
        hexNeighbors(enemy.q, enemy.r).some((hex) => !occupied.has(hexKey(hex.q, hex.r))));
      candidates.sort((a, b) => hexDistance(unit, b) - hexDistance(unit, a) || a.id.localeCompare(b.id));
      const victim = candidates[0];
      if (!victim) return 0;
      const superRawT1 = ctx.balanceOverrides?.assassinSuperRaw?.[0] ?? CLASS_BALANCE.assassinSuperRawT1;
      const raw = shadowSlashRawDamage(ctx, victim, superRawT1);
      const critChance = getEffectiveCritChance(ctx, unit);
      const normalHit = predictHitOutcome(victim, raw);
      const critHit = predictHitOutcome(victim, Math.ceil(raw * 1.5));
      const killProbability = (1 - critChance) * Number(normalHit.actualHpLost >= victim.hp) + critChance * Number(critHit.actualHpLost >= victim.hp);
      const expectedValue = (normalHit.actualHpLost + normalHit.shieldAbsorbed) * (1 - critChance) +
        (critHit.actualHpLost + critHit.shieldAbsorbed) * critChance;
      return Math.max(0, Math.min(1, 0.45 * killProbability + 0.35 * Math.min(1, expectedValue / victim.maxHp) + 0.2));
    }
    case 'archer': return 0; // Barrage utility is evaluated with its firing solution.
    case 'mage': {
      const cluster = getFlowerCluster(target);
      const affected = enemies.filter((enemy) => cluster.some((hex) => hex.q === enemy.q && hex.r === enemy.r));
      const raw = unit.tier === 3 ? CLASS_BALANCE.mageSuperRawT3 : CLASS_BALANCE.mageSuperRawT1;
      const damageValue = affected.reduce((sum, enemy) => {
        const hit = predictHitOutcome(enemy, raw);
        return sum + (hit.actualHpLost + hit.shieldAbsorbed) / Math.max(1, enemy.maxHp);
      }, 0);
      const controlValue = affected.filter((enemy) => enemy.freezeTicks <= 0 && enemy.stunTicks <= 0).length * 0.08;
      const uncovered = affected.filter((enemy) => !ctx.frostFields.some((field) =>
        field.ticks > 0 && field.hexes.some((hex) => hex.q === enemy.q && hex.r === enemy.r)
      )).length;
      const fieldValue = unit.tier === 3 ? uncovered * 0.025 : 0;
      return Math.max(0, Math.min(1, damageValue * 0.25 + controlValue + fieldValue));
    }
  }
}

function getSuperThreshold(weights: PSOWeights, classId: UnitClassId): number {
  const key: keyof PSOWeights = classId === 'knight' ? 'p_shield'
    : classId === 'barbarian' ? 'p_cleave'
      : classId === 'assassin' ? 'p_shadowSlash'
        : classId === 'archer' ? 'p_volley' : 'p_freeze';
  return 0.03 + preference(weights, key) * 0.15;
}

function tryCastTier3ShadowSlash(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState, weights: PSOWeights): boolean {
  const origin = { q: unit.q, r: unit.r };
  const plan = planTier3ShadowSlash(ctx, unit, origin);
  if (plan.clones.length === 0) return false;

  const critChance = getEffectiveCritChance(ctx, unit);
  const executionWeight = 0.2 + 0.25 * preference(weights, 'w_execute');
  const backlineWeight = 0.03 + 0.09 * preference(weights, 'w_backline');
  const ignoreDef = CLASS_BALANCE.assassinSuperIgnoreDefT3;
  let utility = 0.12;
  for (const { target: victim, rawDamage: raw } of plan.clones) {
    const normalHit = predictHitOutcome(victim, raw, ignoreDef);
    const critHit = predictHitOutcome(victim, Math.ceil(raw * 1.5), ignoreDef);
    const expectedDamage = normalHit.actualHpLost * (1 - critChance) + critHit.actualHpLost * critChance;
    const killChance = Number(normalHit.actualHpLost >= victim.hp) * (1 - critChance) + Number(critHit.actualHpLost >= victim.hp) * critChance;
    utility += 0.5 * expectedDamage / victim.maxHp + executionWeight * killChance;
    if (victim.range > 1) utility += backlineWeight * expectedDamage / victim.hp;
  }
  const basicUtility = hexDistance(unit, target) <= unit.range ? getBasicActionUtility(ctx, unit, target) : 0;
  const meetsThreshold = Math.min(1, utility) - basicUtility >= getSuperThreshold(weights, unit.classId);
  if (!meetsThreshold && unit.superWaitTicks < SUPER_WAIT_TICKS) return false;

  // The plan is fixed before any strike can change HP, occupancy, or visibility.
  unit.energy -= unit.maxEnergy;
  unit.superWaitTicks = 0;
  if (ctx.recordTelemetry) {
    const ut = ctx.telemetryMap.get(unit.id);
    if (ut) ut.supersCast += 1;
  }
  cancelKillVanish(ctx, unit, CLASS_DEFS.assassin.superName[unit.team]);
  const castLog = ctx.recordLogs
    ? addLog(ctx, unit.team, 'super', `${unitLabel(unit)} casts ${CLASS_DEFS.assassin.superName[unit.team]} with ${plan.clones.length} ${plan.clones.length === 1 ? 'clone' : 'clones'}!`, unit.id)
    : undefined;
  const originFacingDir = unit.facingDir;
  const results: ShadowSlashTier3Event['clones'] | undefined = ctx.recordSnapshots || castLog ? [] : undefined;
  let winningCloneIndex = 0;
  let highestDamage = -Infinity;
  let killedAny = false;
  let cloneKillCount = 0;
  let totalSuperHpDamage = 0;

  for (const [index, { target: victim, landing, distance, facingDir, rawDamage: raw }] of plan.clones.entries()) {
    const critical = ctx.rng.chance(critChance);
    const { actualHPDamage, killed } = applyDamage(ctx, unit, victim, critical ? Math.ceil(raw * 1.5) : raw, {
      isRanged: false,
      isCrit: critical,
      ignoreDef,
      label: CLASS_DEFS.assassin.superName[unit.team],
      batchedStrike: true,
    });
    totalSuperHpDamage += actualHPDamage;
    if (killed) cloneKillCount += 1;
    // The plan is already ordered by distance and ID. Keep the first result on a tie.
    if (actualHPDamage > highestDamage + 1e-9) {
      winningCloneIndex = index;
      highestDamage = actualHPDamage;
    }
    killedAny ||= killed;
    results?.push({
      targetId: victim.id,
      targetHex: { q: victim.q, r: victim.r },
      landingHex: landing,
      facingDir,
      targetDistance: distance,
      actualHPDamage,
      critical,
      killed,
    });
  }

  const winner = plan.clones[winningCloneIndex];
  unit.q = winner.landing.q;
  unit.r = winner.landing.r;
  unit.facingDir = winner.facingDir;
  if (ctx.recordTelemetry) {
    const ut = ctx.telemetryMap.get(unit.id);
    if (ut) {
      ut.superDamageDealt = (ut.superDamageDealt ?? 0) + totalSuperHpDamage;
      ut.cloneKills = (ut.cloneKills ?? 0) + cloneKillCount;
      ut.superKills = (ut.superKills ?? 0) + cloneKillCount;
      ut.superRelocations = (ut.superRelocations ?? 0) + 1;
      const opposingTeam: Team = unit.team === 'player' ? 'ai' : 'player';
      if (!isHexInTeamZone(origin.q, origin.r, opposingTeam) && isHexInTeamZone(unit.q, unit.r, opposingTeam)) {
        ut.accessedBackline = true;
      }
    }
  }
  const energyBeforeRefund = unit.energy;
  if (killedAny) {
    gainEnergy(unit, 1);
    activateKillVanish(ctx, unit);
  }
  // Occupancy and pathfinding read current unit coordinates. Refresh any targets displaced by the blink.
  unit.targetId = selectTarget(ctx, unit, weights)?.id ?? null;
  for (const enemy of ctx.units) {
    if (enemy.alive && enemy.team !== unit.team && enemy.targetId === unit.id) {
      enemy.targetId = selectTarget(ctx, enemy, getWeightsForUnit(ctx, enemy))?.id ?? null;
    }
  }

  if (results) {
    const opposingTeam = unit.team === 'player' ? 'ai' : 'player';
    const shadowSlash: ShadowSlashTier3Event = {
      assassinId: unit.id,
      timestampMs: ctx.tick * CLASS_BALANCE.tickMs,
      origin,
      originFacingDir,
      initialVanishActive: unit.initialVanishTicks > 0,
      criticalChance: critChance,
      availableTargets: plan.availableTargets,
      clones: results,
      winningCloneIndex,
      finalPosition: winner.landing,
      manaRefund: unit.energy - energyBeforeRefund,
      vanishTriggered: killedAny,
      activationReason: meetsThreshold ? 'utility' : 'patience',
      superPatience: preference(weights, 'p_shadowSlash'),
      backlineInfiltration: !isHexInTeamZone(origin.q, origin.r, opposingTeam) && isHexInTeamZone(unit.q, unit.r, opposingTeam),
    };
    if (castLog) castLog.shadowSlash = shadowSlash;
    addEffect(ctx, { type: 'shadow_slash', team: unit.team, ...origin, shadowSlash, ttlTicks: SHADOW_SLASH_EFFECT_TICKS });
  }
  return true;
}

function castSuper(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState): boolean {
  const enemies = ctx.units.filter((u) => u.alive && u.team !== unit.team);
  const superName = unit.team === 'player' ? CLASS_DEFS[unit.classId].superName.player : CLASS_DEFS[unit.classId].superName.ai;

  switch (unit.classId) {
    case 'knight': {
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      const shieldDurationTicks = Math.round(CLASS_BALANCE.knightShieldDurationSec * TICKS_PER_SECOND);
      const applyShield = (recipient: BattleUnitState, targetAmount: number): number => {
        const prevShield = recipient.shield;
        const nextShield = Math.max(prevShield, targetAmount);
        const addedShield = Math.max(0, nextShield - prevShield);
        recipient.shield = nextShield;
        if (targetAmount >= prevShield) {
          recipient.shieldTicks = shieldDurationTicks;
          if (ctx.recordTelemetry) ctx.shieldSourceByUnitId.set(recipient.id, unit.id);
        } else {
          recipient.shieldTicks = Math.max(recipient.shieldTicks, shieldDurationTicks);
        }
        return addedShield;
      };
      const ownPct = unit.tier === 3 ? CLASS_BALANCE.knightShieldPctT3 : CLASS_BALANCE.knightShieldPctT1;
      const selfAdded = applyShield(unit, Math.round(unit.maxHp * ownPct));
      if (ctx.recordTelemetry) {
        const kt = ctx.telemetryMap.get(unit.id);
        if (kt) {
          kt.supersCast += 1;
          kt.shieldGrantedSelf += selfAdded;
          if (getVanguardThreshold(ctx, unit) !== null) {
            kt.vanguardSuperCasts = (kt.vanguardSuperCasts ?? 0) + 1;
          }
        }
      }
      if (unit.tier === 3) {
        for (const ally of ctx.units) {
          if (ally.alive && ally.team === unit.team && ally.id !== unit.id && hexDistance(unit, ally) === 1) {
            const allyAdded = applyShield(ally, Math.round(ally.maxHp * CLASS_BALANCE.knightAllyShieldPctT3));
            if (ctx.recordTelemetry) {
              const kt = ctx.telemetryMap.get(unit.id);
              if (kt) kt.shieldGrantedAllies += allyAdded;
            }
          }
        }
      }
      if (unit.tier === 3) {
        addEffect(ctx, { type: 'aoe_ring', classId: 'knight', team: unit.team, q: unit.q, r: unit.r, ttlTicks: 12 });
      }
      addLog(ctx, unit.team, 'super', `${unitLabel(unit)} casts ${superName} (+${unit.shield} shield)`, unit.id);
      unit.energy = 0;
      unit.superWaitTicks = 0;
      startActiveCast(ctx, unit, 'knight_super_aegis');
      return true;
    }
    case 'barbarian': {
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      if (ctx.recordTelemetry) {
        const bt = ctx.telemetryMap.get(unit.id);
        if (bt) {
          bt.supersCast += 1;
          if (getVanguardThreshold(ctx, unit) !== null) {
            bt.vanguardSuperCasts = (bt.vanguardSuperCasts ?? 0) + 1;
          }
        }
      }
      const neighbors = hexNeighbors(unit.q, unit.r);
      const occupied = getOccupiedSet(ctx);
      addEffect(ctx, {
        type: 'barbarian_cleave',
        team: unit.team,
        q: unit.q,
        r: unit.r,
        directions: [unit.facingDir],
        ttlTicks: 10,
      });
      addLog(ctx, unit.team, 'super', `${unitLabel(unit)} casts ${superName}!`, unit.id);
      const hitList: BattleUnitState[] = [];
      for (const n of neighbors) {
        const enemy = enemies.find((e) => e.q === n.q && e.r === n.r);
        if (enemy) hitList.push(enemy);
      }
      if (ctx.recordTelemetry) {
        const teamTac = ctx.tactical.byTeam[unit.team];
        teamTac.cleaveCasts += 1;
        teamTac.cleaveTotalTargetsHit += hitList.length;
        if (hitList.length <= 1) {
          const clusterExists = enemies.some(
            (e) => enemies.some((other) => other.id !== e.id && hexDistance(e, other) <= 1)
          );
          if (clusterExists) {
            teamTac.cleaveSingleTargetCastsWhenClusterAvailable += 1;
          }
        }
      }
      for (const enemy of hitList) {
        const raw = unit.tier === 3 ? CLASS_BALANCE.barbarianSuperRawT3 : CLASS_BALANCE.barbarianSuperRawT1;
        const { killed } = applyDamage(ctx, unit, enemy, raw, {
          isRanged: false,
          isCrit: false,
          ignoreDef: unit.tier === 3 ? CLASS_BALANCE.barbarianSuperIgnoreDefT3 : 0,
          sourceHex: { q: unit.q, r: unit.r },
        });
        if (killed) occupied.delete(hexKey(enemy.q, enemy.r));
        if (!killed && unit.tier === 3 && enemy.alive) {
          // Radial knockback 1 hex away from Barbarian + 1.5s stun
          const dq = enemy.q - unit.q;
          const dr = enemy.r - unit.r;
          const pushQ = enemy.q + dq;
          const pushR = enemy.r + dr;
          const stunDurationTicks = Math.round(CLASS_BALANCE.barbarianStunSec * TICKS_PER_SECOND);
          if (!isValidHex(pushQ, pushR) || occupied.has(hexKey(pushQ, pushR))) {
            if (stunDurationTicks >= enemy.stunTicks) {
              enemy.stunTicks = stunDurationTicks;
              if (ctx.recordTelemetry) ctx.stunSourceByUnitId.set(enemy.id, unit.id);
            }
            addLog(ctx, unit.team, 'status', `${unitLabel(enemy)} collided and is stunned for ${CLASS_BALANCE.barbarianStunSec}s`, unit.id, enemy.id);
          } else {
            occupied.delete(hexKey(enemy.q, enemy.r));
            enemy.q = pushQ;
            enemy.r = pushR;
            if (enemy.activeCast) {
              enemy.activeCast.lockedHex = { q: pushQ, r: pushR };
            }
            occupied.add(hexKey(enemy.q, enemy.r));
            if (stunDurationTicks >= enemy.stunTicks) {
              enemy.stunTicks = stunDurationTicks;
              if (ctx.recordTelemetry) ctx.stunSourceByUnitId.set(enemy.id, unit.id);
            }
            addLog(ctx, unit.team, 'status', `${unitLabel(enemy)} is knocked back and stunned for ${CLASS_BALANCE.barbarianStunSec}s`, unit.id, enemy.id);
          }
        }
      }
      unit.energy = 0;
      unit.superWaitTicks = 0;
      startActiveCast(ctx, unit, 'barbarian_super_cleave');
      return true;
    }
    case 'assassin': {
      const radius = singleShadowSlashRadius(ctx);
      const occupied = getOccupiedSet(ctx, unit.id);
      const sorted = enemies
        .filter((e) => !isUnitInvisible(e) && hexDistance(unit, e) <= radius)
        .sort((a, b) => hexDistance(unit, b) - hexDistance(unit, a) || a.id.localeCompare(b.id));

      let chosenEnemy: BattleUnitState | null = null;
      let destHex: AxialCoord | null = null;

      for (const cand of sorted) {
        const freeAdj = getShadowSlashLandings(cand, occupied);
        if (freeAdj.length > 0) {
          chosenEnemy = cand;
          destHex = freeAdj[0];
          break;
        }
      }

      if (!chosenEnemy || !destHex) return false;

      cancelKillVanish(ctx, unit, CLASS_DEFS.assassin.superName[unit.team]);

      const oldQ = unit.q;
      const oldR = unit.r;
      unit.q = destHex.q;
      unit.r = destHex.r;
      unit.facingDir = closestHexDir(unit, chosenEnemy, unit.facingDir);
      unit.targetId = chosenEnemy.id;

      const teleportFx = addEffect(ctx, {
        type: 'teleport',
        sourceId: unit.id,
        classId: unit.classId,
        team: unit.team,
        q: oldQ,
        r: oldR,
        targetQ: unit.q,
        targetR: unit.r,
        victimQ: chosenEnemy.q,
        victimR: chosenEnemy.r,
        ttlTicks: 10,
      });

      const isCrit = ctx.rng.chance(getEffectiveCritChance(ctx, unit));
      const superRawT1 = ctx.balanceOverrides?.assassinSuperRaw?.[0] ?? CLASS_BALANCE.assassinSuperRawT1;
      const uncritDamage = shadowSlashRawDamage(ctx, chosenEnemy, superRawT1);
      const rawDamage = isCrit ? Math.ceil(uncritDamage * 1.5) : uncritDamage;

      const swipeFx = addEffect(ctx, {
        type: 'melee_swipe',
        sourceId: unit.id,
        classId: unit.classId,
        team: unit.team,
        q: unit.q,
        r: unit.r,
        targetQ: chosenEnemy.q,
        targetR: chosenEnemy.r,
        isCrit,
        ttlTicks: 6,
      });

      addLog(ctx, unit.team, 'super', `${unitLabel(unit)} blinks to ${unitLabel(chosenEnemy)} with ${superName}!`, unit.id, chosenEnemy.id);
      const { actualHPDamage, killed } = applyDamage(ctx, unit, chosenEnemy, rawDamage, {
        isRanged: false,
        isCrit,
        sourceHex: { q: unit.q, r: unit.r },
      });
      if (teleportFx) teleportFx.killed = killed;
      if (swipeFx) swipeFx.killed = killed;
      if (ctx.recordTelemetry) {
        const at = ctx.telemetryMap.get(unit.id);
        if (at) {
          at.supersCast += 1;
          at.superDamageDealt = (at.superDamageDealt ?? 0) + actualHPDamage;
          at.superRelocations = (at.superRelocations ?? 0) + 1;
          if (killed) at.superKills = (at.superKills ?? 0) + 1;
        }
      }

      unit.energy = 0;
      unit.superWaitTicks = 0;
      return true;
    }
    case 'archer': return false; // Barrage is cast from its validated firing solution.
    case 'mage': {
      // Pick target (or best cluster center among enemies in range)
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      if (ctx.recordTelemetry) {
        const mt = ctx.telemetryMap.get(unit.id);
        if (mt) mt.supersCast += 1;
      }
      const cluster = getFlowerCluster(target);
      const clusterSet = new Set(cluster.map((h) => hexKey(h.q, h.r)));

      addEffect(ctx, {
        type: 'flower_aoe',
        team: unit.team,
        q: target.q,
        r: target.r,
        sourceQ: unit.q,
        sourceR: unit.r,
        sourceId: unit.id,
        ttlTicks: unit.tier === 3 ? Math.round(CLASS_BALANCE.mageFrostFieldSec * TICKS_PER_SECOND) : 14,
      });
      addLog(ctx, unit.team, 'super', `${unitLabel(unit)} casts ${superName} at (${target.q},${target.r})!`, unit.id);

      const freezeBase = unit.tier === 3 ? CLASS_BALANCE.mageSuperFreezeSecT3 : CLASS_BALANCE.mageSuperFreezeSecT1;
      const freezeDuration = getDominionTicks(ctx, unit, freezeBase);
      if (unit.tier === 3) {
        ctx.frostFields.push({
          team: unit.team,
          hexes: cluster.map((h) => ({ ...h })),
          ticks: Math.round(CLASS_BALANCE.mageFrostFieldSec * TICKS_PER_SECOND),
        });
      }
      let pillarTargetsHit = 0;
      for (const e of enemies) {
        if (clusterSet.has(hexKey(e.q, e.r))) {
          pillarTargetsHit += 1;
          const rawDamage = unit.tier === 3 ? CLASS_BALANCE.mageSuperRawT3 : CLASS_BALANCE.mageSuperRawT1;
          const { killed } = applyDamage(ctx, unit, e, rawDamage, {
            isRanged: true,
            isCrit: false,
            sourceHex: { q: unit.q, r: unit.r },
          });
          if (!killed && e.alive) {
            if (freezeDuration >= e.freezeTicks) {
              e.freezeSourceTeam = unit.team;
              if (ctx.recordTelemetry) ctx.freezeSourceByUnitId.set(e.id, unit.id);
            }
            if (unit.tier === 3 && (!ctx.shatterSourceByUnitId.has(e.id) || freezeDuration >= e.freezeTicks)) {
              ctx.shatterSourceByUnitId.set(e.id, unit.id);
            }
            e.freezeTicks = Math.max(e.freezeTicks, freezeDuration);
          }
        }
      }
      if (ctx.recordTelemetry) {
        const teamTac = ctx.tactical.byTeam[unit.team];
        teamTac.pillarCasts += 1;
        teamTac.pillarTotalTargetsHit += pillarTargetsHit;
        let maxCluster = pillarTargetsHit;
        for (const cand of enemies) {
          const candCluster = getFlowerCluster(cand);
          const count = enemies.filter((other) => candCluster.some((h) => h.q === other.q && h.r === other.r)).length;
          if (count > maxCluster) maxCluster = count;
        }
        teamTac.pillarMaxClusterAvailable += maxCluster;
        if (pillarTargetsHit >= 2) {
          const victimTeam = unit.team === 'player' ? 'ai' : 'player';
          ctx.tactical.byTeam[victimTeam].aoeMultiHitsTaken += 1;
        }
      }
      unit.energy = 0;
      unit.superWaitTicks = 0;
      startActiveCast(ctx, unit, 'mage_super_nova');
      return true;
    }
  }
}

function performBasicAttack(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState) {
  if (ctx.recordTelemetry) {
    const teamTac = ctx.tactical.byTeam[unit.team];
    const forcedByTaunt = unit.tauntTicks > 0 && unit.tauntSourceId === target.id;
    if (forcedByTaunt) {
      teamTac.attacksForcedByTaunt += 1;
      if (unit.tauntSourceId) {
        const srcT = ctx.telemetryMap.get(unit.tauntSourceId);
        if (srcT) srcT.tauntRedirects = (srcT.tauntRedirects ?? 0) + 1;
      }
    } else {
      teamTac.freeTargetAttacks += 1;
      if (unit.classId === 'assassin') {
        if (target.range > 1) teamTac.assassinBacklineAttacks += 1;
        else teamTac.assassinFrontlineAttacks += 1;
        if (target.hp / Math.max(1, target.maxHp) <= 0.45) {
          teamTac.lowHpExecutes += 1;
        }
        const chosenOutcome = getBasicDamageOutcomes(ctx, unit, target);
        if (chosenOutcome.normal < target.hp) {
          const missed = ctx.units.some((other) => {
            if (!other.alive || other.team === unit.team || other.id === target.id || isUnitInvisible(other)) {
              return false;
            }
            if (hexDistance(unit, other) > unit.range) return false;
            return getBasicDamageOutcomes(ctx, unit, other).normal >= other.hp;
          });
          if (missed) teamTac.missedExecutions += 1;
        }
      }
    }
  }
  if (unit.classId === 'assassin') cancelKillVanish(ctx, unit, 'basic attack');
  unit.facingDir = closestHexDir(unit, target, unit.facingDir);
  unit.attackCount += 1;

  const isRanged = unit.range > 1;
  const isCrit = ctx.rng.chance(getEffectiveCritChance(ctx, unit));
  const effectiveAtk = getEffectiveAtk(unit);
  const ambushUsed = unit.classId === 'assassin' && unit.vanishBonusReady;
  const rawDamage = computeBasicRawDamage(unit, isCrit);
  if (ambushUsed) {
    unit.vanishBonusReady = false;
    if (ctx.recordTelemetry) {
      const ut = ctx.telemetryMap.get(unit.id);
      if (ut) ut.passiveActivations += 1;
    }
  }

  if (isRanged) {
    addEffect(ctx, {
      type: 'projectile',
      team: unit.team,
      q: unit.q,
      r: unit.r,
      targetQ: target.q,
      targetR: target.r,
      projectileStyle: unit.classId === 'mage' ? (unit.team === 'ai' ? 'twin_lightning' : 'orb') :
        unit.team === 'ai' ? 'pulse' : 'arrow',
      isCrit,
      ttlTicks: 5,
    });
  } else {
    addEffect(ctx, {
      type: 'melee_swipe',
      team: unit.team,
      q: unit.q,
      r: unit.r,
      targetQ: target.q,
      targetR: target.r,
      isCrit,
      classId: unit.classId,
      ttlTicks: 5,
    });
  }

  applyDamage(ctx, unit, target, rawDamage, {
    isRanged,
    isCrit,
    label: ctx.recordLogs ? CLASS_DEFS[unit.classId].basicAttackName[unit.team] : undefined,
    sourceHex: { q: unit.q, r: unit.r },
  });

  gainEnergy(unit, 1);

  // Barbarian / rzr Passive: heal 5% max HP (rounded up) every 3rd basic attack
  if (unit.classId === 'barbarian') {
    if (unit.attackCount % CLASS_BALANCE.barbarianHealEveryAttacks === 0 && unit.alive) {
      const rawHeal = Math.ceil(unit.maxHp * CLASS_BALANCE.barbarianHealPctMaxHp);
      const healed = Math.min(unit.maxHp - unit.hp, rawHeal);
      const overheal = Math.max(0, rawHeal - healed);
      if (ctx.recordTelemetry) {
        const ut = ctx.telemetryMap.get(unit.id);
        if (ut) {
          ut.healingDone += healed;
          ut.overhealing += overheal;
          if (healed > 0) ut.passiveActivations += 1;
        }
      }
      if (healed > 0) {
        unit.hp += healed;
        addEffect(ctx, { type: 'heal', team: unit.team, q: unit.q, r: unit.r, text: `+${healed}`, ttlTicks: 12 });
      }
    }
  }

  // Archer / ==> Passive: attack speed ramp
  if (unit.classId === 'archer') {
    const { interval, maxStacks } = getArcherRamp(unit.tier);
    if (unit.attackCount % interval === 0 && unit.atkSpeedStacks < maxStacks) {
      unit.atkSpeedStacks += 1;
      if (ctx.recordTelemetry) {
        const ut = ctx.telemetryMap.get(unit.id);
        if (ut) ut.passiveActivations += 1;
      }
      if (ctx.recordLogs) addLog(ctx, unit.team, 'status', `${unitLabel(unit)} gains ${CLASS_DEFS.archer.passiveName[unit.team]} (${unit.atkSpeedStacks}/${maxStacks})`, unit.id);
    }
  }

  // Mage passive splashes to two or four cells on the far side of its target.
  if (unit.classId === 'mage') {
    const splashPct = unit.tier >= 2 ? CLASS_BALANCE.mageSplashPctT2 : CLASS_BALANCE.mageSplashPctT1;
    const splashRaw = effectiveAtk * splashPct;
    const splashTargets = getMageSplashTargets(ctx, unit, target);
    if (splashTargets.length > 0 && ctx.recordTelemetry) {
      const ut = ctx.telemetryMap.get(unit.id);
      if (ut) ut.passiveActivations += 1;
      const teamTac = ctx.tactical.byTeam[unit.team];
      teamTac.mageSplashHits += splashTargets.length;
      if (splashTargets.length >= 2) {
        const victimTeam = unit.team === 'player' ? 'ai' : 'player';
        ctx.tactical.byTeam[victimTeam].aoeMultiHitsTaken += 1;
      }
    }
    for (const s of splashTargets) {
      addEffect(ctx, {
        type: 'splash_arc',
        team: unit.team,
        casterTier: unit.tier,
        q: target.q,
        r: target.r,
        targetQ: s.q,
        targetR: s.r,
        sourceQ: unit.q,
        sourceR: unit.r,
        sourceId: unit.id,
        ttlTicks: 8,
      });
      applyDamage(ctx, unit, s, splashRaw, {
        isRanged: true,
        isCrit: false,
        label: CLASS_DEFS.mage.passiveName[unit.team],
        sourceHex: { q: unit.q, r: unit.r },
      });
    }
  }
}

function moveUnit(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState, weights: PSOWeights) {
  const occupied = getOccupiedSet(ctx, unit.id);
  const neighbors = hexNeighbors(unit.q, unit.r).filter((h) => !occupied.has(hexKey(h.q, h.r)));
  if (neighbors.length === 0) {
    if (ctx.recordTelemetry && hexDistance(unit, target) > unit.range) {
      ctx.tactical.byTeam[unit.team].moveBlockedByNoPath = (ctx.tactical.byTeam[unit.team].moveBlockedByNoPath ?? 0) + 1;
    }
    return;
  }

  const dist = hexDistance(unit, target);

  // Ranged kiting check
  if (unit.range > 1) {
    const desiredDist = unit.range + (1 - unit.range) * (1 - preference(weights, 'd_kite'));
    if (dist < desiredDist && dist < unit.range) {
      // Find nearest enemy to kite away from
      const enemies = ctx.units.filter((u) => u.alive && u.team !== unit.team);
      let nearestEnemy = target;
      let nearestD = dist;
      for (const e of enemies) {
        const d = hexDistance(unit, e);
        if (d < nearestD) {
          nearestD = d;
          nearestEnemy = e;
        }
      }
      let bestKite: AxialCoord | null = null;
      let bestKiteScore = -Infinity;
      for (const n of neighbors) {
        const dEnemy = hexDistance(n, nearestEnemy);
        const dTarget = hexDistance(n, target);
        if (dEnemy > nearestD && dTarget <= unit.range) {
          const score = dEnemy * 10 - dTarget;
          if (score > bestKiteScore) {
            bestKiteScore = score;
            bestKite = n;
          }
        }
      }
      if (bestKite) {
        if (ctx.recordTelemetry) {
          ctx.tactical.byTeam[unit.team].rangedKiteMoves += 1;
        }
        unit.q = bestKite.q;
        unit.r = bestKite.r;
        unit.facingDir = closestHexDir(unit, target, unit.facingDir);
        unit.moveCooldownTicks = getMoveTicks(ctx, unit);
        return;
      } else if (ctx.recordTelemetry) {
        ctx.tactical.byTeam[unit.team].rangedKiteBlocked += 1;
      }
    } else if (ctx.recordTelemetry && dist <= 1) {
      const couldHaveKited = neighbors.some((n) => hexDistance(n, target) > dist && hexDistance(n, target) <= unit.range);
      if (couldHaveKited) {
        ctx.tactical.byTeam[unit.team].rangedKiteOpportunitiesMissed += 1;
      }
    }
  }

  // Advance toward target if out of range (BFS around allies, enemies, and invisible blockers)
  if (dist > unit.range) {
    const qLen = runBfsFromUnit(ctx, unit, target);
    if (qLen === 0) {
      if (ctx.recordTelemetry) {
        ctx.tactical.byTeam[unit.team].moveBlockedByNoPath = (ctx.tactical.byTeam[unit.team].moveBlockedByNoPath ?? 0) + 1;
      }
      return;
    }

    let bestFirstIdx = -1;
    let bestGoalSteps = Infinity;
    let bestFirstDist = Infinity;
    let bestCenterDiff = Infinity;

    for (let i = 0; i < qLen; i++) {
      const idx = bfsQueue[i];
      const s = bfsSteps[idx];
      if (s > bestGoalSteps) break;
      if (axialDistByIdx(idx, target.q, target.r) <= unit.range) {
        const fsIdx = bfsFirstStep[idx];
        const fDist = axialDistByIdx(fsIdx, target.q, target.r);
        const cDiff = Math.abs(CELL_R[fsIdx] - CENTER_ROW);
        if (
          s < bestGoalSteps ||
          fDist < bestFirstDist ||
          (fDist === bestFirstDist && cDiff < bestCenterDiff)
        ) {
          bestGoalSteps = s;
          bestFirstDist = fDist;
          bestCenterDiff = cDiff;
          bestFirstIdx = fsIdx;
        }
      }
    }

    // Fallback if target is completely walled off: advance toward the closest reachable hex
    if (bestFirstIdx === -1) {
      let minReachDist = dist;
      let minSteps = Infinity;
      for (let i = 0; i < qLen; i++) {
        const idx = bfsQueue[i];
        const hd = axialDistByIdx(idx, target.q, target.r);
        if (hd >= dist) continue;
        const s = bfsSteps[idx];
        const fsIdx = bfsFirstStep[idx];
        const cDiff = Math.abs(CELL_R[fsIdx] - CENTER_ROW);
        if (
          hd < minReachDist ||
          (hd === minReachDist &&
            (s < minSteps || (s === minSteps && cDiff < bestCenterDiff)))
        ) {
          minReachDist = hd;
          minSteps = s;
          bestCenterDiff = cDiff;
          bestFirstIdx = fsIdx;
        }
      }
    }

    if (bestFirstIdx !== -1) {
      unit.q = CELL_Q[bestFirstIdx];
      unit.r = CELL_R[bestFirstIdx];
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      unit.moveCooldownTicks = getMoveTicks(ctx, unit);
    } else if (ctx.recordTelemetry) {
      ctx.tactical.byTeam[unit.team].moveBlockedByNoPath = (ctx.tactical.byTeam[unit.team].moveBlockedByNoPath ?? 0) + 1;
    }
  } else if (ctx.recordTelemetry) {
    ctx.tactical.byTeam[unit.team].tacticalHoldTicks = (ctx.tactical.byTeam[unit.team].tacticalHoldTicks ?? 0) + 1;
  }
}

function captureSnapshot(ctx: SimContext): BattleSnapshot {
  const isSuddenDeath = ctx.tick > MAX_TICKS;
  const overclockCountdownMs =
    ctx.isOverclock && !isSuddenDeath
      ? (OVERCLOCK_TICKS - (ctx.tick % OVERCLOCK_TICKS)) * CLASS_BALANCE.tickMs
      : null;

  return {
    tick: ctx.tick,
    elapsedMs: ctx.tick * CLASS_BALANCE.tickMs,
    units: ctx.units.map((u) => ({ ...u, activeCast: cloneActiveCast(u.activeCast) })),
    effects: ctx.effects.map((e) => ({ ...e })),
    overclockCountdownMs,
    isSuddenDeath,
  };
}

function captureFitnessSide(ctx: SimContext, team: Team): BattleFitnessSideSnapshot {
  const side = ctx.units.filter((u) => u.team === team);
  const living = side.filter((u) => u.alive);
  return {
    initialHp: side.reduce((sum, unit) => sum + unit.maxHp, 0),
    remainingHp: living.reduce((sum, unit) => sum + unit.hp, 0),
    maxInitialUnitHp: Math.max(0, ...side.map((unit) => unit.maxHp)),
    maxRemainingUnitHp: Math.max(0, ...living.map((unit) => unit.hp)),
    initialCount: side.length,
    aliveCount: living.length,
  };
}

function captureFitnessSnapshot(ctx: SimContext): BattleFitnessSnapshot {
  return {
    player: captureFitnessSide(ctx, 'player'),
    ai: captureFitnessSide(ctx, 'ai'),
  };
}

function createBattleUnits(
  playerFormation: readonly PlacedUnit[],
  aiFormation: readonly PlacedUnit[],
  experiment?: SimulationOptions['assassinExperiment'],
  balanceOverrides?: BalanceOverrides
): BattleUnitState[] {
  const units = [
    ...playerFormation.map((u) => toBattleUnit(u, 'player', experiment, balanceOverrides)),
    ...aiFormation.map((u) => toBattleUnit(u, 'ai', experiment, balanceOverrides)),
  ];
  const seenIds = new Set<string>();
  const cells = new Set<number>();
  for (const unit of units) {
    if (!unit.id || typeof unit.id !== 'string' || !unit.id.trim()) {
      throw new Error('Every unit must have a non-empty unique ID');
    }
    if (seenIds.has(unit.id)) {
      throw new Error(`Duplicate unit ID detected across battle formations: "${unit.id}"`);
    }
    seenIds.add(unit.id);
    if (!isValidHex(unit.q, unit.r)) throw new RangeError(`Unit ${unit.id} is outside the battlefield`);
    const cell = hexIndex(unit.q, unit.r);
    if (cells.has(cell)) throw new RangeError(`Multiple units occupy hex ${unit.q},${unit.r}`);
    cells.add(cell);
  }
  return units.sort((a, b) => a.id.localeCompare(b.id));
}

export function runBattleSimulation(options: SimulationOptions): BattleResult {
  const rng = new SeededRNG(options.seed);
  const playerWeights = options.playerWeights ?? getDefaultPSOProfile();
  const aiWeights = options.aiWeights ?? getDefaultPSOProfile();
  const demo = options.trainingDemo;
  const units = createBattleUnits(
    options.playerFormation,
    options.aiFormation,
    options.assassinExperiment,
    options.balanceOverrides
  );

  if (demo?.unitOverrides) {
    for (const u of units) {
      const ov = demo.unitOverrides[u.id];
      if (!ov) continue;
      if (ov.maxHp !== undefined) {
        u.maxHp = Math.max(1, ov.maxHp);
        u.hp = u.maxHp;
      }
      if (ov.hp !== undefined) {
        u.hp = Math.max(1, Math.min(u.maxHp, ov.hp));
      }
      if (ov.atk !== undefined) u.atk = Math.max(0, ov.atk);
      if (ov.def !== undefined) u.def = Math.max(0, ov.def);
      if (ov.energy !== undefined) {
        u.energy = Math.max(0, Math.min(u.maxEnergy, ov.energy));
      }
      if (ov.attackCount !== undefined) u.attackCount = Math.max(0, ov.attackCount);
      if (ov.incomingAttackCount !== undefined) {
        u.incomingAttackCount = Math.max(0, ov.incomingAttackCount);
      }
      if (ov.atkSpeedStacks !== undefined) u.atkSpeedStacks = Math.max(0, ov.atkSpeedStacks);
      if (ov.initialVanishTicks !== undefined) {
        u.initialVanishTicks = Math.max(0, ov.initialVanishTicks);
        if (u.initialVanishTicks === 0) u.vanishBonusReady = false;
        syncVanishTicks(u);
      }
      if (ov.facingDir !== undefined) u.facingDir = ((ov.facingDir % 6) + 6) % 6;
      if (ov.initialActionCooldownTicks !== undefined) {
        u.actionCooldownTicks = Math.max(0, ov.initialActionCooldownTicks);
      }
    }
  }

  const initialPlayerMaxHp = Math.max(
    1,
    units.filter((u) => u.team === 'player').reduce((s, u) => s + u.maxHp, 0)
  );
  const initialAiMaxHp = Math.max(
    1,
    units.filter((u) => u.team === 'ai').reduce((s, u) => s + u.maxHp, 0)
  );

  const synergyRanks: Record<Team, Partial<Record<SynergyTag, 2 | 3>>> = {
    player: computeTeamSynergyRanks(options.playerFormation),
    ai: computeTeamSynergyRanks(options.aiFormation),
  };

  const recordTelemetry = options.recordTelemetry !== false;
  const telemetryMap = new Map<string, BattleUnitTelemetry>();
  if (recordTelemetry) {
    for (const u of units) {
      telemetryMap.set(u.id, {
        id: u.id,
        team: u.team,
        classId: u.classId,
        tier: u.tier,
        actualDamageDealt: 0,
        actualDamageTaken: 0,
        overkillDealt: 0,
        healingDone: 0,
        overhealing: 0,
        shieldGrantedSelf: 0,
        shieldGrantedAllies: 0,
        shieldAbsorbed: 0,
        shieldAbsorbedForAllies: 0,
        allyProtectionValue: 0,
        tauntedHitsIntercepted: 0,
        kills: 0,
        supersCast: 0,
        passiveActivations: isUnitInvisible(u) ? 1 : 0,
        ccInflictedMs: 0,
        basicAttacks: 0,
        survivedMs: 0,
        diedAtMs: null,
        finalHp: u.hp,
        maxHp: u.maxHp,
        survived: true,
        suddenDeathDamageTaken: 0,
        killedBySuddenDeath: false,
        castLockMs: 0,
        stationaryCasts: 0,
        vanguardHpLost: 0,
        vanguardManaGained: 0,
        vanguardSuperCasts: 0,
        tauntActivations: 0,
        tauntAffectedEnemies: 0,
        tauntTotalDurationMs: 0,
        tauntRedirects: 0,
        openingStealthMs: u.initialVanishTicks * CLASS_BALANCE.tickMs,
        killStealthActivations: 0,
        invisibleHexesMoved: 0,
        totalStealthMs: 0,
        firstEngagementMs: null,
        accessedBackline: false,
        damageTakenBeforeEngagement: 0,
        superDamageDealt: 0,
        superKills: 0,
        cloneKills: 0,
        superRelocations: 0,
        postKillMoves: 0,
      });
    }
  }

  const ctx: SimContext = {
    tick: 0,
    units,
    playerWeights,
    aiWeights,
    rng,
    isOverclock: options.isOverclock,
    assassinExperiment: options.assassinExperiment,
    balanceOverrides: options.balanceOverrides,
    trainingDemo: demo,
    recordSnapshots: !!options.recordSnapshots,
    recordLogs: !!options.recordLogs,
    recordTelemetry,
    logs: [],
    effects: [],
    effectSeq: 0,
    initialPlayerMaxHp,
    initialAiMaxHp,
    synergyRanks,
    frostFields: [],
    telemetryMap,
    shieldSourceByUnitId: new Map(),
    stunSourceByUnitId: new Map(),
    freezeSourceByUnitId: new Map(),
    shatterSourceByUnitId: new Map(),
    diedAtTickByUnitId: new Map(),
    unitLastKillTick: new Map(),
    moveLockUntilTickByUnitId: new Map(),
    pendingPassiveLockByUnitId: new Map(),
    suddenDeathDamage: { player: 0, ai: 0 },
    suddenDeathDeaths: { player: 0, ai: 0 },
    tactical: {
      byTeam: {
        player: {
          attacksForcedByTaunt: 0,
          freeTargetAttacks: 0,
          missedExecutions: 0,
          lowHpExecutes: 0,
          assassinBacklineAttacks: 0,
          assassinFrontlineAttacks: 0,
          rangedKiteMoves: 0,
          rangedKiteBlocked: 0,
          rangedKiteOpportunitiesMissed: 0,
          rangedMeleeHitsWhileAbleToKite: 0,
          barrageCasts: 0,
          barrageTotalHits: 0,
          barragePotentialHits: 0,
          cleaveCasts: 0,
          cleaveTotalTargetsHit: 0,
          cleaveSingleTargetCastsWhenClusterAvailable: 0,
          pillarCasts: 0,
          pillarTotalTargetsHit: 0,
          pillarMaxClusterAvailable: 0,
          mageSplashHits: 0,
          unusedShieldExpired: 0,
          aoeMultiHitsTaken: 0,
          backlineDeathsWithoutProtection: 0,
          castLockedTicks: 0,
          moveBlockedByCastLock: 0,
          moveBlockedByCc: 0,
          moveBlockedByCooldown: 0,
          moveBlockedByNoPath: 0,
          tacticalHoldTicks: 0,
        },
        ai: {
          attacksForcedByTaunt: 0,
          freeTargetAttacks: 0,
          missedExecutions: 0,
          lowHpExecutes: 0,
          assassinBacklineAttacks: 0,
          assassinFrontlineAttacks: 0,
          rangedKiteMoves: 0,
          rangedKiteBlocked: 0,
          rangedKiteOpportunitiesMissed: 0,
          rangedMeleeHitsWhileAbleToKite: 0,
          barrageCasts: 0,
          barrageTotalHits: 0,
          barragePotentialHits: 0,
          cleaveCasts: 0,
          cleaveTotalTargetsHit: 0,
          cleaveSingleTargetCastsWhenClusterAvailable: 0,
          pillarCasts: 0,
          pillarTotalTargetsHit: 0,
          pillarMaxClusterAvailable: 0,
          mageSplashHits: 0,
          unusedShieldExpired: 0,
          aoeMultiHitsTaken: 0,
          backlineDeathsWithoutProtection: 0,
          castLockedTicks: 0,
          moveBlockedByCastLock: 0,
          moveBlockedByCc: 0,
          moveBlockedByCooldown: 0,
          moveBlockedByNoPath: 0,
          tacticalHoldTicks: 0,
        },
      },
    },
  };

  const snapshots: BattleSnapshot[] = [];
  let fitnessSnapshot: BattleFitnessSnapshot | null = null;
  if (ctx.recordLogs || ctx.recordSnapshots) {
    for (const unit of ctx.units) {
      if (!isUnitInvisible(unit)) continue;
      if (ctx.recordLogs) {
        addLog(ctx, unit.team, 'status', `${unitLabel(unit)} begins combat with ${unit.initialVanishTicks / TICKS_PER_SECOND}s initial invisibility`, unit.id);
      }
      addEffect(ctx, { type: 'aoe_ring', team: unit.team, q: unit.q, r: unit.r, ttlTicks: 12 });
    }
  }
  if (ctx.recordSnapshots) {
    snapshots.push(captureSnapshot(ctx));
  }

  const hardTickLimit = demo?.maxTicks !== undefined
    ? Math.max(1, Math.min(MAX_TICKS, demo.maxTicks))
    : SUDDEN_DEATH_HARD_CAP;
  let wipeTick: number | null = null;

  while (ctx.tick < hardTickLimit) {
    const playerAlive = ctx.units.some((u) => u.alive && u.team === 'player');
    const aiAlive = ctx.units.some((u) => u.alive && u.team === 'ai');
    if (!playerAlive || !aiAlive) {
      if (demo?.tailTicksAfterTeamWipe && demo.tailTicksAfterTeamWipe > 0) {
        if (wipeTick === null) wipeTick = ctx.tick;
        if (ctx.tick - wipeTick >= demo.tailTicksAfterTeamWipe) break;
      } else {
        break;
      }
    }

    ctx.tick += 1;

    // Decay visual effects
    if (ctx.recordSnapshots && ctx.effects.length > 0) {
      ctx.effects = ctx.effects
        .map((e) => ({ ...e, ttlTicks: e.ttlTicks - 1 }))
        .filter((e) => e.ttlTicks > 0);
    }

    // Time Up (30.0s): Sudden Death — all units pause in place and rapidly lose HP until last unit stands
    if (ctx.tick > MAX_TICKS) {
      if (ctx.tick === MAX_TICKS + 1) {
        fitnessSnapshot = captureFitnessSnapshot(ctx);
        endVanish(ctx, 'Sudden Death');
        for (const u of ctx.units) {
          clearUnitCastState(ctx, u);
        }
        addLog(
          ctx,
          'system',
          'overclock',
          'Time Up (30.0s): Sudden Death! All units halt and HP rapidly drains.'
        );
      }

      const sdStep = ctx.tick - MAX_TICKS;
      for (const u of ctx.units) {
        if (!u.alive) continue;
        if (u.hitFlashTicks > 0) u.hitFlashTicks -= 1;
        const drain = Math.min(u.hp, CLASS_BALANCE.suddenDeathDamagePerTick);
        u.hp -= drain;
        if (ctx.recordTelemetry && drain > 0) {
          const ut = ctx.telemetryMap.get(u.id);
          if (ut) ut.suddenDeathDamageTaken += drain;
          ctx.suddenDeathDamage[u.team] += drain;
        }
        if (sdStep % 4 === 1 && u.hp > 0) {
          u.hitFlashTicks = 1;
        }
        if (u.hp <= 0) {
          u.hp = 0;
          u.alive = false;
          clearUnitCastState(ctx, u);
          if (ctx.recordTelemetry) {
            const ut = ctx.telemetryMap.get(u.id);
            if (ut) ut.killedBySuddenDeath = true;
            if (!ctx.diedAtTickByUnitId.has(u.id)) {
              ctx.diedAtTickByUnitId.set(u.id, ctx.tick);
            }
            ctx.suddenDeathDeaths[u.team] += 1;
          }
          addLog(
            ctx,
            u.team === 'player' ? 'ai' : 'player',
            'kill',
            `${unitLabel(u)} fell to Time-Up HP drain`,
            undefined,
            u.id
          );
        }
      }

      if (ctx.recordSnapshots) {
        snapshots.push(captureSnapshot(ctx));
      }
      continue;
    }

    // Attribute realized effective crowd-control & stealth ticks on living units before ticking down timers
    if (ctx.recordTelemetry) {
      for (const u of ctx.units) {
        if (!u.alive) continue;
        if (isUnitInvisible(u)) {
          const ut = ctx.telemetryMap.get(u.id);
          if (ut) ut.totalStealthMs = (ut.totalStealthMs ?? 0) + CLASS_BALANCE.tickMs;
        }
        if (u.tauntTicks > 0 && u.tauntSourceId) {
          const srcT = ctx.telemetryMap.get(u.tauntSourceId);
          if (srcT) srcT.tauntTotalDurationMs = (srcT.tauntTotalDurationMs ?? 0) + CLASS_BALANCE.tickMs;
        }
        const hardSourceId =
          u.freezeTicks > 0
            ? ctx.freezeSourceByUnitId.get(u.id)
            : u.stunTicks > 0
              ? ctx.stunSourceByUnitId.get(u.id)
              : undefined;
        if (hardSourceId) {
          const srcT = ctx.telemetryMap.get(hardSourceId);
          if (srcT) srcT.ccInflictedMs += CLASS_BALANCE.tickMs;
        } else if (u.tauntTicks > 0 && u.tauntSourceId) {
          const srcT = ctx.telemetryMap.get(u.tauntSourceId);
          if (srcT) srcT.ccInflictedMs += CLASS_BALANCE.tickMs;
        }
      }
    }

    // Singularity Overclock (Year 5): +1 Energy Pip every 2 seconds
    if (ctx.isOverclock && ctx.tick % OVERCLOCK_TICKS === 0) {
      for (const u of ctx.units) {
        if (u.alive) gainEnergy(u, 1);
      }
      addLog(ctx, 'system', 'overclock', 'Singularity Overclock: +1 Mana to all units');
    }

    // Tick down status timers, active casts, & cooldowns
    for (const u of ctx.units) {
      if (!u.alive) continue;
      refreshUnitActiveCast(ctx, u);
      const prevMoveInterval = getMoveTicks(ctx, u);
      const wasInvisible = isUnitInvisible(u);
      if (u.classId === 'barbarian' && !u.frenzyUsed && u.hp < u.maxHp * CLASS_BALANCE.barbarianFrenzyHpThreshold) {
        u.frenzyUsed = true;
        u.frenzyTicks = Math.round(CLASS_BALANCE.barbarianFrenzyDurationSec * TICKS_PER_SECOND);
        if (ctx.recordTelemetry) {
          const ut = ctx.telemetryMap.get(u.id);
          if (ut) ut.passiveActivations += 1;
        }
        startActiveCast(ctx, u, 'barbarian_passive_frenzy');
        addLog(ctx, u.team, 'status', `${unitLabel(u)} activates ${CLASS_DEFS.barbarian.passiveName[u.team]}`, u.id);
      }
      if (u.frenzyTicks > 0) u.frenzyTicks -= 1;
      if (u.initialVanishTicks > 0) {
        u.initialVanishTicks -= 1;
        if (ctx.recordLogs && u.initialVanishTicks === 0) {
          addLog(ctx, u.team, 'status', `${unitLabel(u)}'s initial invisibility ends`, u.id);
        }
      }
      if (u.killVanishTicks > 0) {
        u.killVanishTicks -= 1;
        if (ctx.recordLogs && u.killVanishTicks === 0) {
          addLog(ctx, u.team, 'status', `${unitLabel(u)}'s kill-triggered invisibility ends`, u.id);
        }
      }
      syncVanishTicks(u);
      if (u.atkSlowTicks > 0) u.atkSlowTicks -= 1;
      if (u.moveSlowTicks > 0) u.moveSlowTicks -= 1;
      rescaleMoveCooldown(ctx, u, prevMoveInterval);
      if (wasInvisible && !isUnitInvisible(u)) {
        addEffect(ctx, { type: 'stealth_end', team: u.team, classId: u.classId, sourceId: u.id, q: u.q, r: u.r, ttlTicks: 8 });
      }
      if (u.hitFlashTicks > 0) u.hitFlashTicks -= 1;
      if (u.shieldTicks > 0) {
        u.shieldTicks -= 1;
        if (u.shieldTicks === 0) {
          if (ctx.recordTelemetry && u.shield > 0) {
            ctx.tactical.byTeam[u.team].unusedShieldExpired += u.shield;
          }
          u.shield = 0;
          if (ctx.recordTelemetry) ctx.shieldSourceByUnitId.delete(u.id);
        }
      }
      if (u.tauntTicks > 0) {
        u.tauntTicks -= 1;
        if (u.tauntTicks === 0) u.tauntSourceId = null;
      }
      if (u.slowTicks > 0) u.slowTicks -= 1;
      if (u.stunTicks > 0) {
        u.stunTicks -= 1;
        if (u.stunTicks === 0 && ctx.recordTelemetry) ctx.stunSourceByUnitId.delete(u.id);
      }

      if (u.freezeTicks > 0) {
        u.freezeTicks -= 1;
        if (u.freezeTicks === 0 && ctx.recordTelemetry) ctx.freezeSourceByUnitId.delete(u.id);
        if (u.freezeTicks === 0 && ctx.shatterSourceByUnitId.has(u.id)) {
          const casterId = ctx.shatterSourceByUnitId.get(u.id)!;
          ctx.shatterSourceByUnitId.delete(u.id);
          const caster = ctx.units.find((c) => c.id === casterId) ?? null;
          addEffect(ctx, { type: 'shatter', team: caster?.team ?? 'player', q: u.q, r: u.r, ttlTicks: 10 });
          applyDamage(ctx, caster, u, CLASS_BALANCE.mageSuperShatterBonus, {
            isRanged: true,
            isCrit: false,
            label: MAGE_STATUS.secondaryHit[caster?.team ?? 'player'],
            skipProvocation: true,
          });
        }
      }

      if (u.alive && u.freezeTicks <= 0 && u.stunTicks <= 0) {
        if (u.actionCooldownTicks > 0) u.actionCooldownTicks -= 1;
        if (u.moveCooldownTicks > 0) u.moveCooldownTicks -= 1;
        if (u.energy >= u.maxEnergy && !u.activeCast?.locksBasicAttack) u.superWaitTicks += 1;
      }
    }

    for (const field of ctx.frostFields) {
      field.ticks -= 1;
      for (const u of ctx.units) {
        if (!u.alive || u.team === field.team) continue;
        if (u.freezeTicks <= 0 && field.hexes.some((h) => h.q === u.q && h.r === u.r)) {
          const prevMoveInterval = getMoveTicks(ctx, u);
          u.fieldSourceTeam = field.team;
          u.atkSlowTicks = Math.max(u.atkSlowTicks, 2);
          u.moveSlowTicks = Math.max(u.moveSlowTicks, 2);
          rescaleMoveCooldown(ctx, u, prevMoveInterval);
        }
      }
    }
    ctx.frostFields = ctx.frostFields.filter((field) => field.ticks > 0);

    // Deterministic shuffled unit order per tick to avoid persistent index bias
    const order = [...ctx.units].filter((u) => u.alive);
    if (order.length > 1) {
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.rng.next() * (i + 1));
        const tmp = order[i];
        order[i] = order[j];
        order[j] = tmp;
      }
    }

    for (const u of order) {
      if (!u.alive) continue;
      const moveLockedByCast = isUnitMovementLockedByCast(ctx, u);
      const attackLockedByCast = Boolean(u.activeCast?.locksBasicAttack);

      if (ctx.recordTelemetry && moveLockedByCast) {
        ctx.tactical.byTeam[u.team].castLockedTicks = (ctx.tactical.byTeam[u.team].castLockedTicks ?? 0) + 1;
        const ut = ctx.telemetryMap.get(u.id);
        if (ut) ut.castLockMs = (ut.castLockMs ?? 0) + CLASS_BALANCE.tickMs;
      }

      if (u.freezeTicks > 0 || u.stunTicks > 0) {
        if (ctx.recordTelemetry) {
          ctx.tactical.byTeam[u.team].moveBlockedByCc = (ctx.tactical.byTeam[u.team].moveBlockedByCc ?? 0) + 1;
        }
        continue;
      }

      const weights = getWeightsForUnit(ctx, u);
      const target = selectTarget(ctx, u, weights);
      if (!target) {
        u.targetId = null;
        continue;
      }

      u.targetId = target.id;

      const unitDemoCfg = ctx.trainingDemo?.unitOverrides?.[u.id];

      // Movement phase (step toward or kite unless locked by an active stationary cast)
      const preMoveQ = u.q;
      const preMoveR = u.r;
      if (u.moveCooldownTicks <= 0 && !moveLockedByCast && unitDemoCfg?.allowMove !== false) {
        moveUnit(ctx, u, target, weights);
      } else if (ctx.recordTelemetry) {
        const distNow = hexDistance(u, target);
        const wantsKite = u.range > 1 && distNow < u.range &&
          distNow < u.range + (1 - u.range) * (1 - preference(weights, 'd_kite'));
        if (moveLockedByCast) {
          if (u.moveCooldownTicks <= 0 && (distNow > u.range || wantsKite)) {
            ctx.tactical.byTeam[u.team].moveBlockedByCastLock =
              (ctx.tactical.byTeam[u.team].moveBlockedByCastLock ?? 0) + 1;
          }
        } else if (u.moveCooldownTicks > 0 && (distNow > u.range || wantsKite)) {
          ctx.tactical.byTeam[u.team].moveBlockedByCooldown =
            (ctx.tactical.byTeam[u.team].moveBlockedByCooldown ?? 0) + 1;
        }
      }
      const movedVoluntarilyThisTick = u.q !== preMoveQ || u.r !== preMoveR;
      if (movedVoluntarilyThisTick && ctx.recordTelemetry) {
        const ut = ctx.telemetryMap.get(u.id);
        if (ut) {
          if (isUnitInvisible(u)) {
            ut.invisibleHexesMoved = (ut.invisibleHexesMoved ?? 0) + 1;
          }
          if (u.classId === 'assassin' && (ctx.unitLastKillTick.get(u.id) ?? -1) >= 0) {
            ut.postKillMoves = (ut.postKillMoves ?? 0) + 1;
          }
          const opposingTeam: Team = u.team === 'player' ? 'ai' : 'player';
          if (u.classId === 'assassin' && isHexInTeamZone(u.q, u.r, opposingTeam)) {
            ut.accessedBackline = true;
          }
        }
      }

      // Action phase
      const distAfterMove = hexDistance(u, target);
      const nextActionCooldown = () =>
        unitDemoCfg?.basicAttackIntervalTicks ?? getActionIntervalTicks(ctx, u);
      if (u.actionCooldownTicks <= 0 && !attackLockedByCast) {
        if (unitDemoCfg?.allowSuper !== false && u.energy >= u.maxEnergy) {
          const superCfg = getClassAbilityCastConfig(u.classId, 'super');
          if (u.classId === 'archer') {
            const plan = prepareArcherBarragePlan(ctx, u, target, weights);
            if (plan) {
              if (movedVoluntarilyThisTick && superCfg.locksMovement) {
                continue;
              }
              if (tryCastArcherBarrage(ctx, u, target, weights)) {
                u.actionCooldownTicks = nextActionCooldown();
                continue;
              }
            }
          } else if (u.classId === 'assassin' && u.tier === 3) {
            if (tryCastTier3ShadowSlash(ctx, u, target, weights)) {
              u.actionCooldownTicks = nextActionCooldown();
              continue;
            }
          } else {
            const superUtility = getSuperUtility(ctx, u, target);
            const normalUtility = getBasicActionUtility(ctx, u, target);
            const canCastNow = superUtility > 0.02 && (
              superUtility - normalUtility >= getSuperThreshold(weights, u.classId) ||
              u.superWaitTicks >= SUPER_WAIT_TICKS
            );
            if (canCastNow && (u.classId === 'knight' || u.classId === 'assassin' || distAfterMove <= u.range)) {
              if (movedVoluntarilyThisTick && superCfg.locksMovement) {
                continue;
              }
              if (castSuper(ctx, u, target)) {
                u.actionCooldownTicks = nextActionCooldown();
                continue;
              }
            }
          }
        }

        if (unitDemoCfg?.allowBasicAttack !== false && distAfterMove <= u.range) {
          performBasicAttack(ctx, u, target);
          u.actionCooldownTicks = nextActionCooldown();
        }
      }
    }

    if (ctx.recordSnapshots) {
      snapshots.push(captureSnapshot(ctx));
    }
  }

  endVanish(ctx, 'combat end');
  if (ctx.recordSnapshots && snapshots.length > 0 && snapshots[snapshots.length - 1].tick === ctx.tick) {
    snapshots[snapshots.length - 1] = captureSnapshot(ctx);
  }

  const livingPlayer = ctx.units.filter((u) => u.alive && u.team === 'player');
  const livingAi = ctx.units.filter((u) => u.alive && u.team === 'ai');

  const playerHpSum = livingPlayer.reduce((s, u) => s + u.hp, 0);
  const aiHpSum = livingAi.reduce((s, u) => s + u.hp, 0);

  const playerRemainingHpPct = +(playerHpSum / initialPlayerMaxHp).toFixed(4);
  const aiRemainingHpPct = +(aiHpSum / initialAiMaxHp).toFixed(4);

  let winner: Team;
  if (livingPlayer.length > 0 && livingAi.length === 0) {
    winner = 'player';
  } else if (livingAi.length > 0 && livingPlayer.length === 0) {
    winner = 'ai';
  } else if (Math.abs(playerRemainingHpPct - aiRemainingHpPct) > 1e-6) {
    winner = playerRemainingHpPct > aiRemainingHpPct ? 'player' : 'ai';
  } else if (livingPlayer.length !== livingAi.length) {
    winner = livingPlayer.length > livingAi.length ? 'player' : 'ai';
  } else {
    winner = 'player';
  }

  const playerTotalDamage = ctx.units.filter((u) => u.team === 'player').reduce((s, u) => s + u.damageDealt, 0);
  const aiTotalDamage = ctx.units.filter((u) => u.team === 'ai').reduce((s, u) => s + u.damageDealt, 0);
  fitnessSnapshot ??= captureFitnessSnapshot(ctx);

  let telemetry: BattleTelemetrySummary | undefined;
  if (ctx.recordTelemetry) {
    const normalDurationMs = Math.min(ctx.tick, MAX_TICKS) * CLASS_BALANCE.tickMs;
    const suddenDeathDurationMs = Math.max(0, ctx.tick - MAX_TICKS) * CLASS_BALANCE.tickMs;
    const unitList: BattleUnitTelemetry[] = ctx.units.map((u) => {
      const ut = ctx.telemetryMap.get(u.id)!;
      const diedTick = ctx.diedAtTickByUnitId.get(u.id) ?? null;
      const survivedTicks = diedTick ?? ctx.tick;
      return {
        ...ut,
        basicAttacks: u.attackCount,
        survivedMs: survivedTicks * CLASS_BALANCE.tickMs,
        diedAtMs: diedTick !== null ? diedTick * CLASS_BALANCE.tickMs : null,
        finalHp: u.hp,
        maxHp: u.maxHp,
        survived: u.alive,
      };
    });

    const buildTeamSummary = (team: Team): TeamBattleTelemetry => {
      const sideUnits = unitList.filter((u) => u.team === team);
      const sideInitHp = team === 'player' ? initialPlayerMaxHp : initialAiMaxHp;
      const remHp = sideUnits.filter((u) => u.survived).reduce((s, u) => s + u.finalHp, 0);
      return {
        team,
        unitCount: sideUnits.length,
        survivingUnits: sideUnits.filter((u) => u.survived).length,
        remainingHp: remHp,
        initialHp: sideInitHp,
        remainingHpPct: team === 'player' ? playerRemainingHpPct : aiRemainingHpPct,
        actualDamageDealt: sideUnits.reduce((s, u) => s + u.actualDamageDealt, 0),
        actualDamageTaken: sideUnits.reduce((s, u) => s + u.actualDamageTaken, 0),
        healingDone: sideUnits.reduce((s, u) => s + u.healingDone, 0),
        shieldGranted: sideUnits.reduce((s, u) => s + u.shieldGrantedSelf + u.shieldGrantedAllies, 0),
        shieldAbsorbed: sideUnits.reduce((s, u) => s + u.shieldAbsorbed, 0),
        kills: sideUnits.reduce((s, u) => s + u.kills, 0),
        supersCast: sideUnits.reduce((s, u) => s + u.supersCast, 0),
        passiveActivations: sideUnits.reduce((s, u) => s + u.passiveActivations, 0),
        ccInflictedMs: sideUnits.reduce((s, u) => s + u.ccInflictedMs, 0),
        allyProtectionValue: sideUnits.reduce((s, u) => s + u.allyProtectionValue, 0),
        suddenDeathDamageTaken: ctx.suddenDeathDamage[team],
        suddenDeathDeaths: ctx.suddenDeathDeaths[team],
      };
    };

    telemetry = {
      normalDurationMs,
      suddenDeathDurationMs,
      enteredSuddenDeath: ctx.tick > MAX_TICKS,
      teams: {
        player: buildTeamSummary('player'),
        ai: buildTeamSummary('ai'),
      },
      units: unitList,
      tactical: ctx.tactical,
    };
  }

  return {
    battlefieldVersion: BATTLEFIELD_CONFIG.version,
    rulesVersion: COMBAT_RULES_VERSION,
    winner,
    ticks: ctx.tick,
    durationMs: ctx.tick * CLASS_BALANCE.tickMs,
    seed: options.seed,
    playerRemainingHpPct,
    aiRemainingHpPct,
    playerSurvivors: livingPlayer.length,
    aiSurvivors: livingAi.length,
    playerTotalDamage,
    aiTotalDamage,
    finalUnits: ctx.units.map((u) => ({ ...u, activeCast: cloneActiveCast(u.activeCast) })),
    logs: ctx.logs,
    snapshots: ctx.recordSnapshots ? snapshots : undefined,
    fitnessSnapshot,
    telemetry,
  };
}
