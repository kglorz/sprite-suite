import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Coins,
  FastForward,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Swords,
  Trash2,
  Trophy,
} from 'lucide-react';
import { DIRECTION_MAP, Direction8 } from '../engine/directions';
import {
  AnimState,
  BATTLER_UNITS,
  UnitDef,
  drawBarrierBreakCanvas,
  drawBlueBarrierBubble,
  drawShieldAuraSprite,
  isShieldAuraBehind,
} from '../engine/directionalSprites';
import { drawBarbarianRageFlameSprites } from '../engine/spriteVfx';
import {
  HexCoord,
  findHexPath,
  getHexFacingDirection,
  getHexPolygonPoints,
  hexDistance,
  hexEquals,
  hexKey,
  hexToPixel,
  pixelToHex,
} from '../engine/hexMath';
import { SPRITE_SIZE, ScaledPixelGrid } from '../engine/pixel';
import { DirectCanvas } from './SpriteCanvas';

const BOARD_COLS = 7;
const BOARD_ROWS = 6;
const HEX_RADIUS = 34;
const CANVAS_W = 680;
const CANVAS_H = 440;
const BOARD_ORIGIN = { x: 86, y: 76 };

function buildHexBoard(): HexCoord[] {
  const hexes: HexCoord[] = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    const rOffset = Math.floor(r / 2);
    for (let col = 0; col < BOARD_COLS; col++) {
      hexes.push({ q: col - rOffset, r });
    }
  }
  return hexes;
}

const ALL_HEXES = buildHexBoard();
const VALID_HEX_SET = new Set(ALL_HEXES.map(hexKey));

function isValidBoardHex(h: HexCoord): boolean {
  return VALID_HEX_SET.has(hexKey(h));
}

function isPlayerZone(h: HexCoord): boolean {
  return h.r >= 3 && h.r < BOARD_ROWS && isValidBoardHex(h);
}

type Phase = 'PREP' | 'COMBAT' | 'VICTORY' | 'DEFEAT';

interface PlacedUnit {
  uid: string;
  def: UnitDef;
  team: 'player' | 'enemy';
  hex: HexCoord;
}

interface CombatUnit extends PlacedUnit {
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  mana: number;
  maxMana: number;
  visualX: number;
  visualY: number;
  facing: Direction8;
  animState: AnimState;
  animFrame: number;
  animTimer: number;
  atkCooldown: number;
  deathDone: boolean;
  barrierBreakTimer: number;
  auraHitTimer: number;
  rageActive: boolean;
  roarAnnounced: boolean;
  wispTimer: number;
  alive: boolean;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  groundY: number;
  bounces: number;
  life: number;
  maxLife: number;
  color: string;
}

interface RangedProjectile {
  x: number;
  y: number;
  startX: number;
  startY: number;
  vx: number;
  vy: number;
  targetUid: string;
  dmg: number;
  life: number;
  color: string;
}

interface SlashSwipeEffect {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FlameWispParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface RoarCallout {
  unitUid: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

function generateEnemyWave(wave: number): PlacedUnit[] {
  const count = Math.min(4, 1 + Math.floor((wave + 1) / 2));
  const enemyHexes = ALL_HEXES.filter((h) => h.r <= 2);
  const shuffledHexes = [...enemyHexes].sort(() => Math.random() - 0.5);

  const enemies: PlacedUnit[] = [];
  for (let i = 0; i < count; i++) {
    const def = BATTLER_UNITS[i % BATTLER_UNITS.length];
    enemies.push({
      uid: `enemy_${wave}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      def,
      team: 'enemy',
      hex: shuffledHexes[i],
    });
  }
  return enemies;
}

const combatSpriteCache = new Map<string, HTMLCanvasElement>();
function getCombatSprite(
  def: UnitDef,
  dir: Direction8,
  state: AnimState,
  frame: number
): HTMLCanvasElement {
  const f = frame % def.framesPerAnim;
  const key = `${def.id}_${dir}_${state}_${f}`;
  const cached = combatSpriteCache.get(key);
  if (cached) return cached;
  const c = def.drawFn(dir, state, f);
  combatSpriteCache.set(key, c);
  return c;
}

const barrierBubbleFrames = [0, 1].map((tick) => {
  const g = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  drawBlueBarrierBubble(g, 16, 16, 13, 14, tick);
  return g.toCanvas();
});
const barrierBreakSprite = drawBarrierBreakCanvas(SPRITE_SIZE, SPRITE_SIZE);

export const HexAutobattler: React.FC = () => {
  const [recruitUnitId, setRecruitUnitId] = useState<string>(BATTLER_UNITS[0].id);
  const recruitUnit = useMemo(
    () => BATTLER_UNITS.find((u) => u.id === recruitUnitId) ?? BATTLER_UNITS[0],
    [recruitUnitId]
  );
  const knightUnit = BATTLER_UNITS[0];
  const barbarianUnit = BATTLER_UNITS.find((u) => u.id === 'barbarian') ?? BATTLER_UNITS[0];

  const [phase, setPhase] = useState<Phase>('PREP');
  const [wave, setWave] = useState(1);
  const [gold, setGold] = useState(8);
  const [speedMult, setSpeedMult] = useState<1 | 2>(1);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [battleLog, setBattleLog] = useState<string>(
    'Drag units to lift/float/drop onto emerald hexes, then start battle.'
  );

  const [playerUnits, setPlayerUnits] = useState<PlacedUnit[]>(() => [
    { uid: 'p_init_1', def: knightUnit, team: 'player', hex: { q: 1, r: 3 } },
    { uid: 'p_init_2', def: barbarianUnit, team: 'player', hex: { q: 3, r: 4 } },
  ]);
  const [enemyUnits, setEnemyUnits] = useState<PlacedUnit[]>(() =>
    generateEnemyWave(1)
  );

  const maxTeamSize = Math.min(5, 2 + wave);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const combatUnitsRef = useRef<CombatUnit[]>([]);
  const floatersRef = useRef<FloatingText[]>([]);
  const sparksRef = useRef<SparkParticle[]>([]);
  const projectilesRef = useRef<RangedProjectile[]>([]);
  const swipesRef = useRef<SlashSwipeEffect[]>([]);
  const wispsRef = useRef<FlameWispParticle[]>([]);
  const roarCalloutsRef = useRef<RoarCallout[]>([]);
  const phaseRef = useRef<Phase>(phase);
  const speedRef = useRef<1 | 2>(speedMult);
  const prepAnimFrameRef = useRef(0);
  const dragRef = useRef<{
    uid: string;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
    animState: 'lift' | 'float';
    frame: number;
    timer: number;
    hoverHex: HexCoord | null;
  } | null>(null);
  const dropAnimsRef = useRef<Map<string, { frame: number; timer: number }>>(new Map());

  phaseRef.current = phase;
  speedRef.current = speedMult;

  const selectedUnit = useMemo(
    () => playerUnits.find((u) => u.uid === selectedUid) ?? null,
    [playerUnits, selectedUid]
  );

  useEffect(() => {
    if (phase !== 'PREP') return;
    const t = window.setInterval(() => {
      prepAnimFrameRef.current = (prepAnimFrameRef.current + 1) % 8;
    }, 140);
    return () => window.clearInterval(t);
  }, [phase]);

  const handleRecruitKnight = () => {
    if (phase !== 'PREP') return;
    if (gold < recruitUnit.cost) {
      setBattleLog(`Need ${recruitUnit.cost} gold to recruit ${recruitUnit.name}.`);
      return;
    }
    if (playerUnits.length >= maxTeamSize) {
      setBattleLog(`Squad cap (${maxTeamSize}/${maxTeamSize}) reached.`);
      return;
    }

    const occupied = new Set(playerUnits.map((u) => hexKey(u.hex)));
    const freeHex = ALL_HEXES.find(
      (h) => isPlayerZone(h) && !occupied.has(hexKey(h))
    );
    if (!freeHex) return;

    const newUnit: PlacedUnit = {
      uid: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      def: recruitUnit,
      team: 'player',
      hex: freeHex,
    };

    setGold((g) => g - recruitUnit.cost);
    setPlayerUnits((prev) => [...prev, newUnit]);
    setSelectedUid(newUnit.uid);
    setBattleLog(`Recruited ${recruitUnit.name} onto hex (${freeHex.q}, ${freeHex.r}).`);
  };

  const handleSellSelected = () => {
    if (phase !== 'PREP' || !selectedUnit) return;
    setGold((g) => g + selectedUnit.def.cost);
    setPlayerUnits((prev) => prev.filter((u) => u.uid !== selectedUnit.uid));
    setBattleLog(`Dismissed ${selectedUnit.def.name} for +${selectedUnit.def.cost} gold.`);
    setSelectedUid(null);
  };

  const handleStartBattle = () => {
    if (phase !== 'PREP') return;
    if (playerUnits.length === 0) {
      setBattleLog('Recruit at least 1 Royal Knight before starting battle.');
      return;
    }

    const toCombatUnit = (u: PlacedUnit): CombatUnit => {
      const pt = hexToPixel(u.hex, HEX_RADIUS, BOARD_ORIGIN);
      const waveScale = u.team === 'enemy' ? 0.9 + (wave - 1) * 0.12 : 1;
      const maxHp = Math.round(u.def.maxHp * waveScale);
      const isBarbarian = u.def.id === 'barbarian';
      return {
        ...u,
        hp: maxHp,
        maxHp,
        shield: 0,
        maxShield: 260,
        mana: 20,
        maxMana: u.def.maxMana,
        visualX: pt.x,
        visualY: pt.y,
        facing: u.team === 'player' ? 'N' : 'S',
        animState: isBarbarian ? 'passive' : 'idle',
        animFrame: 0,
        animTimer: 0,
        atkCooldown: isBarbarian ? 0.95 : 0.25 + Math.random() * 0.25,
        deathDone: false,
        barrierBreakTimer: 0,
        auraHitTimer: 0,
        rageActive: false,
        roarAnnounced: false,
        wispTimer: 0,
        alive: true,
      };
    };

    combatUnitsRef.current = [
      ...playerUnits.map(toCombatUnit),
      ...enemyUnits.map(toCombatUnit),
    ];
    floatersRef.current = [];
    sparksRef.current = [];
    projectilesRef.current = [];
    swipesRef.current = [];
    wispsRef.current = [];
    roarCalloutsRef.current = [];
    setSelectedUid(null);
    setPhase('COMBAT');
    setBattleLog(`Wave ${wave} duel underway!`);
  };

  const handleNextWave = () => {
    const nextW = wave + 1;
    setWave(nextW);
    setGold((g) => g + 4);
    setEnemyUnits(generateEnemyWave(nextW));
    floatersRef.current = [];
    sparksRef.current = [];
    projectilesRef.current = [];
    swipesRef.current = [];
    wispsRef.current = [];
    roarCalloutsRef.current = [];
    setPhase('PREP');
    setBattleLog(`Wave ${nextW} Prep — +4 gold earned.`);
  };

  const handleRetryWave = () => {
    setGold((g) => g + 2);
    floatersRef.current = [];
    sparksRef.current = [];
    projectilesRef.current = [];
    swipesRef.current = [];
    wispsRef.current = [];
    roarCalloutsRef.current = [];
    setPhase('PREP');
    setBattleLog(`Regrouped for Wave ${wave} (+2 bonus gold).`);
  };

  const handleResetRun = () => {
    setWave(1);
    setGold(8);
    setPlayerUnits([
      { uid: 'p_init_1', def: knightUnit, team: 'player', hex: { q: 1, r: 3 } },
      { uid: 'p_init_2', def: barbarianUnit, team: 'player', hex: { q: 3, r: 4 } },
    ]);
    setEnemyUnits(generateEnemyWave(1));
    floatersRef.current = [];
    sparksRef.current = [];
    projectilesRef.current = [];
    swipesRef.current = [];
    wispsRef.current = [];
    roarCalloutsRef.current = [];
    setSelectedUid(null);
    setPhase('PREP');
    setBattleLog('New arena session ready.');
  };

  const spawnAuraSparks = useCallback(
    (
      hitX: number,
      hitY: number,
      nx: number,
      ny: number,
      inDirX: number,
      inDirY: number,
      groundY: number
    ) => {
      const palette = ['#ffffff', '#fde047', '#bae6fd', '#38bdf8'];
      // Reflect incoming vector across outward shield normal (R = I - 2*(I.N)*N)
      const inDotN = inDirX * nx + inDirY * ny;
      let rx = inDirX - 2 * inDotN * nx;
      let ry = inDirY - 2 * inDotN * ny;
      // Ensure sparks always bounce outward off the front of the shield aura
      if (rx * nx + ry * ny < 0.25) {
        rx = nx * 0.8 + rx * 0.2;
        ry = ny * 0.8 + ry * 0.2;
      }
      const bounceAngle = Math.atan2(ry, rx);

      for (let i = 0; i < 14; i++) {
        const spread = (Math.random() - 0.5) * 1.9;
        const angle = bounceAngle + spread;
        const speed = 85 + Math.random() * 105;
        const maxLife = 0.34 + Math.random() * 0.22;
        const upwardKick = i % 2 === 0 ? -45 - Math.random() * 45 : -10;
        sparksRef.current.push({
          x: hitX + (Math.random() - 0.5) * 5,
          y: hitY + (Math.random() - 0.5) * 5,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed + upwardKick,
          groundY: groundY + (Math.random() - 0.5) * 4,
          bounces: 0,
          life: maxLife,
          maxLife,
          color: palette[i % palette.length],
        });
      }
    },
    []
  );

  const applyDamage = useCallback(
    (
      target: CombatUnit,
      rawDmg: number,
      attacker?: CombatUnit,
      opts?: { isRanged?: boolean; originX?: number; originY?: number }
    ) => {
      if (!target.alive) return;
      const mitigation = 100 / (100 + target.def.armor);
      let dmg = Math.max(10, Math.round(rawDmg * mitigation));

      const isRangedHit =
        opts?.isRanged ?? (attacker ? attacker.def.attackRange > 1 : false);
      const srcX = opts?.originX ?? attacker?.visualX;
      const srcY = opts?.originY ?? attacker?.visualY;

      // Check permanent frontal shield aura passive
      if (srcX !== undefined && srcY !== undefined && target.def.frontalReductionPct > 0) {
        const rad = (DIRECTION_MAP[target.facing].degrees * Math.PI) / 180;
        const fx = Math.cos(rad);
        const fy = Math.sin(rad);
        const ax = srcX - target.visualX;
        const ay = srcY - target.visualY;
        const len = Math.hypot(ax, ay) || 1;
        const dot = (ax / len) * fx + (ay / len) * fy;

        if (dot >= 0.35) {
          const reduced = Math.max(
            8,
            Math.round(dmg * (1 - target.def.frontalReductionPct / 100))
          );
          const prevented = Math.max(0, dmg - reduced);
          dmg = reduced;

          const impactX = target.visualX + fx * 22;
          const impactY = target.visualY - 2 + fy * 17;

          // Bouncing shield aura sparks only trigger when hit by ranged attacks
          if (isRangedHit) {
            target.auraHitTimer = 0.28;
            spawnAuraSparks(
              impactX,
              impactY,
              fx,
              fy,
              -ax / len,
              -ay / len,
              target.visualY + 12
            );
          }

          if (prevented > 0) {
            floatersRef.current.push({
              x: impactX,
              y: impactY - 12,
              text: `WARD -${prevented}`,
              color: '#7dd3fc',
              life: 0.6,
            });
          }
        }
      }

      if (target.shield > 0) {
        const absorbed = Math.min(target.shield, dmg);
        target.shield -= absorbed;
        dmg -= absorbed;

        floatersRef.current.push({
          x: target.visualX + (Math.random() - 0.5) * 12,
          y: target.visualY - 26,
          text: `BLOCKED ${absorbed}`,
          color: '#38bdf8',
          life: 0.65,
        });

        if (target.shield <= 0) {
          target.barrierBreakTimer = 0.45;
          floatersRef.current.push({
            x: target.visualX,
            y: target.visualY - 38,
            text: 'BARRIER BROKEN!',
            color: '#7dd3fc',
            life: 0.9,
          });
        }
      }

      if (dmg > 0) {
        target.hp = Math.max(0, target.hp - dmg);
        target.mana = Math.min(target.maxMana, target.mana + 12);

        // Trigger HIT animation (with frames 2-3 white flash) if not mid-super/attack
        if (target.hp > 0 && target.animState !== 'super') {
          target.animState = 'hit';
          target.animFrame = 0;
          target.animTimer = 0;
        }

        floatersRef.current.push({
          x: target.visualX + (Math.random() - 0.5) * 14,
          y: target.visualY - 22,
          text: `-${dmg}`,
          color: '#f87171',
          life: 0.75,
        });

        if (target.hp <= 0) {
          target.alive = false;
          target.shield = 0;
          target.animState = 'death';
          target.animFrame = 0;
          target.animTimer = 0;
        }
      }
    },
    [spawnAuraSparks]
  );

  const fireTestRangedBolt = useCallback(
    (targetUnit?: CombatUnit, origin?: { x: number; y: number }) => {
      if (phaseRef.current !== 'COMBAT') return;
      const alive = combatUnitsRef.current.filter((u) => u.alive);
      if (alive.length === 0) return;

      const target =
        targetUnit && targetUnit.alive
          ? targetUnit
          : alive.find((u) => u.team === 'player') ?? alive[0];
      const rad = (DIRECTION_MAP[target.facing].degrees * Math.PI) / 180;
      const startX =
        origin?.x ??
        Math.max(20, Math.min(CANVAS_W - 20, target.visualX + Math.cos(rad) * 185));
      const startY =
        origin?.y ??
        Math.max(20, Math.min(CANVAS_H - 20, target.visualY + Math.sin(rad) * 145));
      const dx = target.visualX - startX;
      const dy = target.visualY - 4 - startY;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = 380;

      projectilesRef.current.push({
        x: startX,
        y: startY,
        startX,
        startY,
        vx: (dx / dist) * speed,
        vy: (dy / dist) * speed,
        targetUid: target.uid,
        dmg: 70,
        life: 1.5,
        color: '#fbbf24',
      });
    },
    []
  );

  const getBoardCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return { px: 0, py: 0 };
    const rect = c.getBoundingClientRect();
    return {
      px: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
      py: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
    };
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    if (phase === 'COMBAT') {
      const { px, py } = getBoardCoords(e);
      const alive = combatUnitsRef.current.filter((u) => u.alive);
      if (alive.length > 0) {
        let closest = alive[0];
        let bestD = Math.hypot(closest.visualX - px, closest.visualY - py);
        for (const u of alive) {
          const d = Math.hypot(u.visualX - px, u.visualY - py);
          if (d < bestD) {
            bestD = d;
            closest = u;
          }
        }
        fireTestRangedBolt(closest, bestD > 28 ? { x: px, y: py } : undefined);
      }
      return;
    }
    if (phase !== 'PREP') return;
    const { px, py } = getBoardCoords(e);
    const clickedHex = pixelToHex({ x: px, y: py }, HEX_RADIUS, BOARD_ORIGIN);
    if (!isPlayerZone(clickedHex)) {
      setSelectedUid(null);
      return;
    }

    const clickedUnit = playerUnits.find((u) => hexEquals(u.hex, clickedHex));
    if (clickedUnit) {
      dragRef.current = {
        uid: clickedUnit.uid,
        startX: px,
        startY: py,
        x: px,
        y: py,
        moved: false,
        animState: 'lift',
        frame: 0,
        timer: 0,
        hoverHex: clickedHex,
      };
      setSelectedUid(clickedUnit.uid);
    } else if (selectedUid) {
      setPlayerUnits((prev) =>
        prev.map((u) => (u.uid === selectedUid ? { ...u, hex: clickedHex } : u))
      );
      dropAnimsRef.current.set(selectedUid, { frame: 0, timer: 0 });
      setSelectedUid(null);
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (phase !== 'PREP' || !dragRef.current) return;
    const { px, py } = getBoardCoords(e);
    const drag = dragRef.current;
    drag.x = px;
    drag.y = py;
    if (Math.hypot(px - drag.startX, py - drag.startY) > 3) {
      drag.moved = true;
    }
    const h = pixelToHex({ x: px, y: py }, HEX_RADIUS, BOARD_ORIGIN);
    drag.hoverHex = isPlayerZone(h) ? h : null;
  };

  const handleCanvasMouseUp = () => {
    if (phase !== 'PREP' || !dragRef.current) return;
    const drag = dragRef.current;
    dragRef.current = null;

    if (!drag.moved) {
      return;
    }

    const targetHex = drag.hoverHex;
    if (targetHex) {
      const dragged = playerUnits.find((u) => u.uid === drag.uid);
      const occupant = playerUnits.find(
        (u) => u.uid !== drag.uid && hexEquals(u.hex, targetHex)
      );
      if (dragged) {
        const oldHex = dragged.hex;
        setPlayerUnits((prev) =>
          prev.map((u) => {
            if (u.uid === dragged.uid) return { ...u, hex: targetHex };
            if (occupant && u.uid === occupant.uid) return { ...u, hex: oldHex };
            return u;
          })
        );
      }
    }
    dropAnimsRef.current.set(drag.uid, { frame: 0, timer: 0 });
  };

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const stepCombat = (dt: number) => {
      const units = combatUnitsRef.current;
      const alivePlayers = units.filter((u) => u.alive && u.team === 'player');
      const aliveEnemies = units.filter((u) => u.alive && u.team === 'enemy');
      const anyDying = units.some((u) => !u.alive && !u.deathDone);

      if (alivePlayers.length === 0 && !anyDying) {
        setPhase('DEFEAT');
        setBattleLog(`Wave ${wave} enemies defeated your Knights.`);
        return;
      }
      if (aliveEnemies.length === 0 && !anyDying) {
        setPhase('VICTORY');
        setBattleLog(`Victory! Wave ${wave} cleared.`);
        return;
      }

      const isBlocked = (h: HexCoord) =>
        units.some((u) => u.alive && hexEquals(u.hex, h));

      for (const u of units) {
        if (u.barrierBreakTimer > 0) {
          u.barrierBreakTimer = Math.max(0, u.barrierBreakTimer - dt);
        }
        if (u.auraHitTimer > 0) {
          u.auraHitTimer = Math.max(0, u.auraHitTimer - dt);
        }

        // Handle DEATH 8-frame sequence
        if (!u.alive) {
          if (!u.deathDone) {
            u.animTimer += dt;
            if (u.animTimer >= 0.11) {
              u.animTimer = 0;
              if (u.animFrame < 7) {
                u.animFrame++;
              } else {
                u.deathDone = true;
              }
            }
          }
          continue;
        }

        // Barbarian passive: roar first on frame 0 with floating angry-icon callout, then ignite red rage aura on frame 1+
        if (u.def.id === 'barbarian' && u.animState === 'passive') {
          if (!u.roarAnnounced) {
            u.roarAnnounced = true;
            roarCalloutsRef.current.push({
              unitUid: u.uid,
              x: u.visualX,
              y: u.visualY - 46,
              life: 0.9,
              maxLife: 0.9,
            });
          }
          if (u.animFrame >= 1 && !u.rageActive) {
            u.rageActive = true;
          }
        }

        // Smooth visual movement between hexes + trailing red rage aura wisps
        const prevX = u.visualX;
        const prevY = u.visualY;
        const targetPt = hexToPixel(u.hex, HEX_RADIUS, BOARD_ORIGIN);
        u.visualX += (targetPt.x - u.visualX) * Math.min(1, dt * 10);
        u.visualY += (targetPt.y - u.visualY) * Math.min(1, dt * 10);

        const moveDist = Math.hypot(u.visualX - prevX, u.visualY - prevY);
        if (u.rageActive && (u.animState === 'move' || moveDist > 0.35)) {
          u.wispTimer -= dt;
          if (u.wispTimer <= 0) {
            u.wispTimer = 0.045;
            const wispColors = ['#dc2626', '#ef4444', '#b91c1c', '#f87171'];
            const trailDx = moveDist > 0.05 ? (prevX - u.visualX) / moveDist : 0;
            const trailDy = moveDist > 0.05 ? (prevY - u.visualY) / moveDist : 0;
            for (let k = 0; k < 2; k++) {
              const maxLife = 0.35 + Math.random() * 0.2;
              wispsRef.current.push({
                x: u.visualX + (Math.random() - 0.5) * 14,
                y: u.visualY + 2 + (Math.random() - 0.5) * 10,
                vx: trailDx * (18 + Math.random() * 20) + (Math.random() - 0.5) * 16,
                vy: trailDy * 12 - 20 - Math.random() * 18,
                size: 2.5 + Math.random() * 2.5,
                life: maxLife,
                maxLife,
                color: wispColors[Math.floor(Math.random() * wispColors.length)],
              });
            }
          }
        }

        // Step 8-frame animation
        u.animTimer += dt;
        const frameDuration =
          u.animState === 'attack' || u.animState === 'super'
            ? 0.08
            : u.animState === 'move'
            ? 0.075
            : u.animState === 'hit'
            ? 0.065
            : 0.115;
        if (u.animTimer >= frameDuration) {
          u.animTimer = 0;
          const nextF = u.animFrame + 1;
          if (nextF >= 8) {
            u.animFrame = 0;
            if (
              u.animState === 'attack' ||
              u.animState === 'hit' ||
              u.animState === 'super' ||
              u.animState === 'passive' ||
              u.animState === 'move'
            ) {
              u.animState = 'idle';
            }
          } else {
            u.animFrame = nextF;
          }
        }

        const opponents = u.team === 'player' ? aliveEnemies : alivePlayers;
        if (opponents.length === 0) continue;

        let nearest = opponents[0];
        let bestDist = hexDistance(u.hex, nearest.hex);
        for (const opp of opponents) {
          const d = hexDistance(u.hex, opp.hex);
          if (d < bestDist) {
            bestDist = d;
            nearest = opp;
          }
        }

        u.facing = getHexFacingDirection(u.hex, nearest.hex, HEX_RADIUS);
        u.atkCooldown -= dt;

        if (bestDist <= u.def.attackRange) {
          if (u.atkCooldown <= 0 && u.animState !== 'super') {
            u.atkCooldown = 1 / u.def.attackSpeed;

            if (u.mana >= u.maxMana) {
              u.mana = 0;
              u.animState = 'super';
              u.animFrame = 0;
              u.animTimer = 0;
              if (u.def.id === 'barbarian') {
                floatersRef.current.push({
                  x: u.visualX,
                  y: u.visualY - 32,
                  text: 'WHIRLWIND SPIN!',
                  color: '#f59e0b',
                  life: 0.9,
                });
                for (const opp of opponents) {
                  if (hexDistance(u.hex, opp.hex) <= 1) {
                    applyDamage(opp, 165, u, { isRanged: false });
                  }
                }
              } else {
                // SUPER: Slam shield into ground -> Blue Barrier Bubble!
                u.shield = u.maxShield;
                floatersRef.current.push({
                  x: u.visualX,
                  y: u.visualY - 32,
                  text: 'AEGIS BARRIER!',
                  color: '#38bdf8',
                  life: 0.9,
                });
              }
            } else {
              // ATTACK: Shield bash then crescent melee sword swipe!
              u.animState = 'attack';
              u.animFrame = 0;
              u.animTimer = 0;
              u.mana = Math.min(u.maxMana, u.mana + 18);
              const atkAngle = Math.atan2(
                nearest.visualY - u.visualY,
                nearest.visualX - u.visualX
              );
              swipesRef.current.push({
                x: u.visualX + Math.cos(atkAngle) * 18,
                y: u.visualY - 4 + Math.sin(atkAngle) * 15,
                angle: atkAngle,
                life: 0.2,
                maxLife: 0.2,
                color: u.team === 'player' ? '#e0f2fe' : '#fecdd3',
              });
              applyDamage(nearest, u.def.attackDmg, u, {
                isRanged: u.def.attackRange > 1,
              });
            }
          }
        } else if (u.atkCooldown <= 0 && u.animState !== 'super') {
          const path = findHexPath(
            u.hex,
            nearest.hex,
            isBlocked,
            isValidBoardHex
          );
          if (path.length > 0 && !isBlocked(path[0])) {
            u.facing = getHexFacingDirection(u.hex, path[0], HEX_RADIUS);
            u.hex = path[0];
            u.animState = 'move';
            u.animFrame = 0;
            u.animTimer = 0;
            u.atkCooldown = 0.58;
          }
        }
      }

      // Advance ranged projectiles and resolve impact on shield aura or body
      const remainingProj: RangedProjectile[] = [];
      for (const pr of projectilesRef.current) {
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.life -= dt;
        const tgt = units.find((u) => u.uid === pr.targetUid);
        if (!tgt || !tgt.alive || pr.life <= 0) continue;

        const rad = (DIRECTION_MAP[tgt.facing].degrees * Math.PI) / 180;
        const fx = Math.cos(rad);
        const fy = Math.sin(rad);
        const ax = pr.startX - tgt.visualX;
        const ay = pr.startY - tgt.visualY;
        const len = Math.hypot(ax, ay) || 1;
        const frontal =
          tgt.def.frontalReductionPct > 0 &&
          (ax / len) * fx + (ay / len) * fy >= 0.35;
        const hitX = frontal ? tgt.visualX + fx * 20 : tgt.visualX;
        const hitY = frontal ? tgt.visualY - 3 + fy * 16 : tgt.visualY - 4;

        if (Math.hypot(hitX - pr.x, hitY - pr.y) <= 16) {
          applyDamage(tgt, pr.dmg, undefined, {
            isRanged: true,
            originX: pr.startX,
            originY: pr.startY,
          });
        } else {
          remainingProj.push(pr);
        }
      }
      projectilesRef.current = remainingProj;

      floatersRef.current = floatersRef.current
        .map((fl) => ({ ...fl, y: fl.y - 24 * dt, life: fl.life - dt }))
        .filter((fl) => fl.life > 0);

      sparksRef.current = sparksRef.current
        .map((sp) => {
          let x = sp.x + sp.vx * dt;
          let y = sp.y + sp.vy * dt;
          let vx = sp.vx * Math.pow(0.42, dt);
          let vy = sp.vy + 340 * dt;
          let bounces = sp.bounces;
          if (y >= sp.groundY && vy > 0 && bounces < 2) {
            y = sp.groundY;
            vy = -vy * 0.48;
            vx *= 0.82;
            bounces++;
          }
          return {
            ...sp,
            x,
            y,
            vx,
            vy,
            bounces,
            life: sp.life - dt,
          };
        })
        .filter((sp) => sp.life > 0);

      swipesRef.current = swipesRef.current
        .map((sw) => ({ ...sw, life: sw.life - dt }))
        .filter((sw) => sw.life > 0);

      wispsRef.current = wispsRef.current
        .map((w) => ({
          ...w,
          x: w.x + w.vx * dt,
          y: w.y + w.vy * dt,
          vx: w.vx * Math.pow(0.25, dt),
          vy: w.vy - 18 * dt,
          life: w.life - dt,
        }))
        .filter((w) => w.life > 0);

      roarCalloutsRef.current = roarCalloutsRef.current
        .map((rc) => {
          const owner = units.find((u) => u.uid === rc.unitUid);
          return {
            ...rc,
            x: owner ? owner.visualX : rc.x,
            y: (owner ? owner.visualY - 48 : rc.y) - (1 - rc.life / rc.maxLife) * 8,
            life: rc.life - dt,
          };
        })
        .filter((rc) => rc.life > 0);
    };

    const renderArena = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (phaseRef.current === 'COMBAT') {
        stepCombat(rawDt * speedRef.current);
      } else if (phaseRef.current === 'PREP') {
        if (dragRef.current) {
          const d = dragRef.current;
          d.timer += rawDt;
          const stepTime = d.animState === 'lift' ? 0.055 : 0.09;
          if (d.timer >= stepTime) {
            d.timer = 0;
            if (d.animState === 'lift') {
              if (d.frame < 7) d.frame++;
              else {
                d.animState = 'float';
                d.frame = 0;
              }
            } else {
              d.frame = (d.frame + 1) % 8;
            }
          }
        }
        for (const [uid, drop] of dropAnimsRef.current.entries()) {
          drop.timer += rawDt;
          if (drop.timer >= 0.065) {
            drop.timer = 0;
            if (drop.frame < 7) {
              drop.frame++;
            } else {
              dropAnimsRef.current.delete(uid);
            }
          }
        }
      }

      const c = canvasRef.current;
      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

          // 1. Hex Tiles
          for (const h of ALL_HEXES) {
            const center = hexToPixel(h, HEX_RADIUS, BOARD_ORIGIN);
            const pts = getHexPolygonPoints(center, HEX_RADIUS - 1.5);

            ctx.beginPath();
            pts.forEach((pt, idx) =>
              idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
            );
            ctx.closePath();

            const playerSide = isPlayerZone(h);
            const isDragHover =
              phaseRef.current === 'PREP' &&
              dragRef.current?.hoverHex &&
              hexEquals(dragRef.current.hoverHex, h);

            ctx.fillStyle = isDragHover
              ? '#24403e'
              : playerSide
              ? '#1a2628'
              : '#251c29';
            ctx.fill();

            ctx.lineWidth = isDragHover ? 2 : 1.5;
            ctx.strokeStyle = isDragHover
              ? '#34d399'
              : phaseRef.current === 'PREP' && playerSide
              ? 'rgba(52, 211, 153, 0.38)'
              : 'rgba(148, 163, 184, 0.18)';
            ctx.stroke();
          }

          // 2. Units (sorted back-to-front by Y, dragged unit drawn on top)
          const activeDrag = dragRef.current;
          const drawUnits: CombatUnit[] =
            phaseRef.current === 'PREP'
              ? [...playerUnits, ...enemyUnits].map((u) => {
                  const pt = hexToPixel(u.hex, HEX_RADIUS, BOARD_ORIGIN);
                  const isDragged = activeDrag?.uid === u.uid && activeDrag.moved;
                  const dropAnim = dropAnimsRef.current.get(u.uid);
                  const animState: AnimState = isDragged
                    ? activeDrag.animState
                    : dropAnim
                    ? 'drop'
                    : 'idle';
                  const animFrame = isDragged
                    ? activeDrag.frame
                    : dropAnim
                    ? dropAnim.frame
                    : prepAnimFrameRef.current;

                  const facing: Direction8 =
                    animState === 'lift' || animState === 'float'
                      ? 'S'
                      : animState === 'drop'
                      ? 'N'
                      : u.team === 'player'
                      ? 'N'
                      : 'S';

                  return {
                    ...u,
                    hp: u.def.maxHp,
                    maxHp: u.def.maxHp,
                    shield: 0,
                    maxShield: 260,
                    mana: 0,
                    maxMana: u.def.maxMana,
                    visualX: isDragged ? activeDrag.x : pt.x,
                    visualY: isDragged ? activeDrag.y : pt.y,
                    facing,
                    animState,
                    animFrame,
                    animTimer: 0,
                    atkCooldown: 0,
                    deathDone: false,
                    barrierBreakTimer: 0,
                    auraHitTimer: 0,
                    rageActive: false,
                    roarAnnounced: false,
                    wispTimer: 0,
                    alive: true,
                  };
                })
              : [...combatUnitsRef.current];

          drawUnits.sort((a, b) => {
            if (activeDrag?.moved) {
              if (a.uid === activeDrag.uid) return 1;
              if (b.uid === activeDrag.uid) return -1;
            }
            if (a.alive !== b.alive) return a.alive ? 1 : -1;
            return a.visualY - b.visualY;
          });

          for (const u of drawUnits) {
            if (u.alive) {
              if (phaseRef.current === 'PREP' && u.uid === selectedUid) {
                ctx.beginPath();
                ctx.ellipse(u.visualX, u.visualY + 10, 22, 10, 0, 0, Math.PI * 2);
                ctx.strokeStyle = '#34d399';
                ctx.lineWidth = 2;
                ctx.stroke();
              }

              ctx.beginPath();
              ctx.ellipse(u.visualX, u.visualY + 12, 16, 6, 0, 0, Math.PI * 2);
              ctx.fillStyle =
                u.team === 'player'
                  ? 'rgba(52, 211, 153, 0.25)'
                  : 'rgba(244, 63, 94, 0.25)';
              ctx.fill();
            }

            const sprite = getCombatSprite(
              u.def,
              u.facing,
              u.animState,
              u.animFrame
            );
            const scale = 0.62;
            const dw = Math.round(sprite.width * scale);
            const dh = Math.round(sprite.height * scale);
            const drawX = Math.round(u.visualX - dw / 2);
            const drawY = Math.round(u.visualY - dh * 0.65);

            ctx.imageSmoothingEnabled = false;

            const showShieldAura =
              u.alive &&
              u.def.frontalReductionPct > 0 &&
              u.animState !== 'lift' &&
              u.animState !== 'float' &&
              u.animState !== 'drop';
            const auraBehind = isShieldAuraBehind(u.facing);
            const auraSparkPhase: 0 | 1 | 2 =
              u.auraHitTimer > 0.14 ? 1 : u.auraHitTimer > 0 ? 2 : 0;
            const auraSprite = showShieldAura
              ? drawShieldAuraSprite(
                  u.facing,
                  Math.floor(now / 260) % 2,
                  u.auraHitTimer > 0.14,
                  auraSparkPhase
                )
              : null;

            const showRageFlames =
              u.alive &&
              u.rageActive &&
              u.animState !== 'passive' &&
              u.animState !== 'lift' &&
              u.animState !== 'float' &&
              u.animState !== 'drop';
            const rageFlameSprites = showRageFlames
              ? drawBarbarianRageFlameSprites(Math.floor(now / 95) % 8)
              : null;

            // Back directions (N, NE, NW): draw shield aura BEHIND Knight so body hides it
            if (auraSprite && auraBehind) {
              ctx.drawImage(auraSprite, drawX, drawY, dw, dh);
            }
            if (rageFlameSprites) {
              ctx.drawImage(rageFlameSprites.bg, drawX, drawY, dw, dh);
            }

            ctx.drawImage(sprite, drawX, drawY, dw, dh);

            if (rageFlameSprites) {
              ctx.drawImage(rageFlameSprites.fg, drawX, drawY, dw, dh);
            }

            // Front & side directions (S, SE, SW, E, W): draw shield aura OVER body
            if (auraSprite && !auraBehind) {
              ctx.drawImage(auraSprite, drawX, drawY, dw, dh);
            }

            // Active Blue Barrier Bubble around Knight while shield > 0 (and not already drawn in super frames 5-7)
            if (
              u.alive &&
              u.shield > 0 &&
              !(u.animState === 'super' && u.animFrame >= 5)
            ) {
              const bubble =
                barrierBubbleFrames[Math.floor(now / 200) % barrierBubbleFrames.length];
              ctx.drawImage(bubble, drawX, drawY, dw, dh);
            }

            // Shattering Blue Barrier Shards when destroyed
            if (u.barrierBreakTimer > 0) {
              ctx.drawImage(barrierBreakSprite, drawX, drawY, dw, dh);
            }

            // HP, Shield & Mana Bars for alive units
            if (u.alive) {
              const barW = 38;
              const bx = Math.round(u.visualX - barW / 2);
              const by = Math.round(drawY - 6);

              ctx.fillStyle = '#0f172a';
              ctx.fillRect(bx - 1, by - 1, barW + 2, 7);

              const hpPct = Math.max(0, Math.min(1, u.hp / u.maxHp));
              ctx.fillStyle = u.team === 'player' ? '#10b981' : '#ef4444';
              ctx.fillRect(bx, by, Math.round(barW * hpPct), 3);

              if (u.shield > 0) {
                const shPct = Math.min(1, u.shield / u.maxShield);
                ctx.fillStyle = '#7dd3fc';
                ctx.fillRect(bx, by, Math.round(barW * shPct), 2);
              }

              const manaPct = Math.max(0, Math.min(1, u.mana / u.maxMana));
              ctx.fillStyle = '#38bdf8';
              ctx.fillRect(bx, by + 4, Math.round(barW * manaPct), 2);
            }
          }

          // 3. Melee Slash Swipe Arcs
          for (const sw of swipesRef.current) {
            const progress = 1 - sw.life / sw.maxLife;
            const alpha = Math.max(0, 1 - progress * 0.9);
            const sweepEnd = sw.angle - 1.05 + Math.min(1, progress * 1.45) * 2.1;
            const sweepStart = sw.angle - 1.05 + Math.max(0, progress - 0.3) * 2.1;
            if (sweepEnd > sweepStart) {
              ctx.save();
              ctx.globalAlpha = alpha * 0.7;
              ctx.strokeStyle = sw.color;
              ctx.lineWidth = 4;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.arc(sw.x, sw.y, 17, sweepStart, sweepEnd);
              ctx.stroke();

              ctx.globalAlpha = alpha;
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(sw.x, sw.y, 18.5, sweepStart + 0.15, sweepEnd);
              ctx.stroke();
              ctx.restore();
            }
          }

          // 4. Ranged Projectiles
          for (const pr of projectilesRef.current) {
            const mag = Math.hypot(pr.vx, pr.vy) || 1;
            const tx = pr.x - (pr.vx / mag) * 11;
            const ty = pr.y - (pr.vy / mag) * 11;
            ctx.save();
            ctx.strokeStyle = pr.color;
            ctx.lineWidth = 3;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(pr.x, pr.y);
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(Math.round(pr.x - 1.5), Math.round(pr.y - 1.5), 3, 3);
            ctx.restore();
          }

          // 5. Shield Aura Ranged Deflection Spark Particles & Barbarian Red Rage Aura Wisps
          for (const w of wispsRef.current) {
            const t = Math.max(0, w.life / w.maxLife);
            const sz = Math.max(1, Math.round(w.size * t));
            ctx.save();
            ctx.globalAlpha = t * 0.88;
            ctx.fillStyle = w.color;
            ctx.fillRect(Math.round(w.x - sz / 2), Math.round(w.y - sz / 2), sz, sz);
            ctx.fillStyle = '#fecaca';
            ctx.fillRect(Math.round(w.x), Math.round(w.y - sz / 2), 1, 1);
            ctx.restore();
          }

          // 5b. Floating Angry-Icon Roar Callout Bubbles (visible on passive activation, disappears after)
          for (const rc of roarCalloutsRef.current) {
            const elapsed = rc.maxLife - rc.life;
            const popIn = Math.min(1, elapsed / 0.12);
            const fadeOut = Math.min(1, rc.life / 0.2);
            const scale = 0.7 + 0.3 * popIn;
            ctx.save();
            ctx.globalAlpha = popIn * fadeOut;
            ctx.translate(rc.x, rc.y);
            ctx.scale(scale, scale);

            // Speech callout pill with downward pointer tail
            const bw = 30;
            const bh = 22;
            const rx = -bw / 2;
            const ry = -bh;
            ctx.fillStyle = '#fef2f2';
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(rx, ry, bw, bh, 6);
            ctx.fill();
            ctx.stroke();

            // Pointer triangle tail
            ctx.beginPath();
            ctx.moveTo(-4, 0);
            ctx.lineTo(0, 6);
            ctx.lineTo(4, 0);
            ctx.closePath();
            ctx.fillStyle = '#fef2f2';
            ctx.fill();
            ctx.strokeStyle = '#dc2626';
            ctx.stroke();
            ctx.fillRect(-3, -2, 6, 3);

            // Crisp 4-quadrant angry mark icon inside bubble
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 2.2;
            ctx.lineCap = 'round';
            const iconCx = 0;
            const iconCy = ry + bh / 2;
            const rIn = 2.5;
            const rOut = 6.5;
            const corners: Array<[number, number]> = [
              [-1, -1],
              [1, -1],
              [-1, 1],
              [1, 1],
            ];
            for (const [sx, sy] of corners) {
              ctx.beginPath();
              ctx.moveTo(iconCx + sx * rOut, iconCy + sy * rIn);
              ctx.quadraticCurveTo(
                iconCx + sx * rIn,
                iconCy + sy * rIn,
                iconCx + sx * rIn,
                iconCy + sy * rOut
              );
              ctx.stroke();
            }

            ctx.restore();
          }

          for (const sp of sparksRef.current) {
            const alpha = Math.max(0, sp.life / sp.maxLife);
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = sp.color;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(sp.x, sp.y);
            ctx.lineTo(sp.x - sp.vx * 0.025, sp.y - sp.vy * 0.025);
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(Math.round(sp.x - 1), Math.round(sp.y - 1), 2, 2);
            ctx.restore();
          }
          ctx.globalAlpha = 1;

          // 5. Floating Combat Text
          ctx.font = 'bold 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          for (const fl of floatersRef.current) {
            ctx.globalAlpha = Math.min(1, fl.life * 1.6);
            ctx.fillStyle = '#000000';
            ctx.fillText(fl.text, fl.x + 1, fl.y + 1);
            ctx.fillStyle = fl.color;
            ctx.fillText(fl.text, fl.x, fl.y);
          }
          ctx.globalAlpha = 1;
        }
      }

      rafId = requestAnimationFrame(renderArena);
    };

    rafId = requestAnimationFrame(renderArena);
    return () => cancelAnimationFrame(rafId);
  }, [playerUnits, enemyUnits, selectedUid, wave, applyDamage]);

  const recruitThumb = useMemo(() => recruitUnit.drawFn('SE', 'idle', 0), [recruitUnit]);

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#262e40] pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#f1f5f9] text-balance">
            Hexagonal Autobattler Test Arena
          </h1>
          <p className="text-sm text-[#94a3b8]">
            Test Royal Knights in live 8-directional combat: permanent frontal shield aura that bounces sparks off when struck by ranged attacks, shield bash, sword slash, white hit flashes, death piles, and destructible blue barrier bubbles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-4 px-4 py-2 rounded-lg bg-[#181d29] border border-[#262e40] text-xs font-mono tabular-nums">
            <span className="text-[#cbd5e1]">Wave {wave}</span>
            <span aria-hidden="true" className="text-[#475569]">·</span>
            <span className="text-amber-400 inline-flex items-center gap-1">
              <Coins className="w-3.5 h-3.5" /> {gold} Gold
            </span>
            <span aria-hidden="true" className="text-[#475569]">·</span>
            <span className="text-emerald-400">
              Squad {playerUnits.length}/{maxTeamSize}
            </span>
          </div>

          <button
            onClick={() => setSpeedMult((s) => (s === 1 ? 2 : 1))}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-mono font-semibold cursor-pointer ${
              speedMult === 2
                ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                : 'bg-[#181d29] border-[#262e40] text-[#cbd5e1]'
            }`}
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>{speedMult}× Speed</span>
          </button>

          {phase === 'PREP' && (
            <button
              onClick={handleStartBattle}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-slate-950 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start Battle</span>
            </button>
          )}

          {phase === 'COMBAT' && (
            <button
              onClick={() => fireTestRangedBolt()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Test Ranged Shot</span>
            </button>
          )}

          <button
            onClick={handleResetRun}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#181d29] border border-[#262e40] hover:border-[#3b4761] text-xs font-medium text-[#cbd5e1] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Arena</span>
          </button>
        </div>
      </div>

      {/* Arena Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <aside className="xl:col-span-3 space-y-4">
          {/* Recruit Unit Card */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-3">
            {BATTLER_UNITS.length > 1 && (
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#12161f] border border-[#232a3b] rounded-lg">
                {BATTLER_UNITS.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => setRecruitUnitId(u.id)}
                    className={`py-1 px-2 rounded text-xs font-semibold truncate cursor-pointer ${
                      u.id === recruitUnit.id
                        ? 'bg-[#1f293d] border border-emerald-500/60 text-white'
                        : 'text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {u.name}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-lg checker-bg border border-[#262e40] flex items-center justify-center shrink-0">
                <DirectCanvas source={recruitThumb} scale={0.5} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">{recruitUnit.name}</h2>
                <p className="text-xs text-[#94a3b8]">
                  {recruitUnit.role} · {recruitUnit.cost} Gold
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums text-[#cbd5e1]">
              <div className="bg-[#12161f] border border-[#232a3b] rounded p-2">
                HP {recruitUnit.maxHp}
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded p-2">
                DMG {recruitUnit.attackDmg}
              </div>
            </div>

            <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-2.5 text-xs text-[#94a3b8] leading-relaxed">
              <span className="font-semibold text-cyan-400">
                Passive ({recruitUnit.passiveName}):
              </span>{' '}
              {recruitUnit.passiveDesc}
            </div>

            <button
              onClick={handleRecruitKnight}
              disabled={
                phase !== 'PREP' ||
                gold < recruitUnit.cost ||
                playerUnits.length >= maxTeamSize
              }
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-xs font-semibold text-slate-950 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Recruit {recruitUnit.name} ({recruitUnit.cost}g)</span>
            </button>
          </div>

          {/* Selected Unit or Battle Log */}
          {selectedUnit ? (
            <div className="bg-[#181d29] border border-emerald-500/40 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">
                  {selectedUnit.def.name}
                </span>
                <span className="text-xs font-mono text-[#94a3b8]">
                  Hex ({selectedUnit.hex.q}, {selectedUnit.hex.r})
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono text-[#cbd5e1] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Swords className="w-3.5 h-3.5 text-rose-400" />
                  {selectedUnit.def.attackDmg}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-sky-400" />
                  {selectedUnit.def.armor}
                </span>
              </div>
              {phase === 'PREP' && (
                <button
                  onClick={handleSellSelected}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs font-medium text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Sell (+{selectedUnit.def.cost}g)</span>
                </button>
              )}
            </div>
          ) : (
            <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 text-xs text-[#94a3b8] leading-relaxed">
              {battleLog}
            </div>
          )}
        </aside>

        {/* Hex Board */}
        <div className="xl:col-span-9">
          <div className="relative bg-[#181d29] border border-[#262e40] rounded-xl p-4 flex items-center justify-center overflow-hidden">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onMouseDown={handleCanvasMouseDown}
              onMouseMove={handleCanvasMouseMove}
              onMouseUp={handleCanvasMouseUp}
              onMouseLeave={handleCanvasMouseUp}
              className="w-full max-w-[760px] h-auto block cursor-grab active:cursor-grabbing select-none"
            />

            {(phase === 'VICTORY' || phase === 'DEFEAT') && (
              <div className="absolute inset-0 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-[#181d29] border border-[#2c354a] rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
                  <div className="flex justify-center">
                    <Trophy
                      className={`w-10 h-10 ${
                        phase === 'VICTORY'
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-xl font-bold text-white">
                      {phase === 'VICTORY'
                        ? `Wave ${wave} Cleared`
                        : `Wave ${wave} Defeat`}
                    </h3>
                    <p className="text-xs text-[#94a3b8]">
                      {phase === 'VICTORY'
                        ? 'Your Royal Knights held the line! Claim +4 gold for the next wave.'
                        : 'Enemy knights overwhelmed your formation. Regroup with +2 bonus gold.'}
                    </p>
                  </div>
                  {phase === 'VICTORY' ? (
                    <button
                      onClick={handleNextWave}
                      className="w-full py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-slate-950 cursor-pointer"
                    >
                      Advance to Wave {wave + 1}
                    </button>
                  ) : (
                    <button
                      onClick={handleRetryWave}
                      className="w-full py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 cursor-pointer"
                    >
                      Retry Wave {wave}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
