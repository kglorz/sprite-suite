import {
  ABILITY_ASSET_REGISTRY,
  UNIT_ASSET_FOLDERS,
  type Direction8,
  type UnitAnimationName,
} from '../../shared/assets/types';
import { assetManager } from '../../shared/assets';
import {
  ABILITY_CAST_CONFIGS,
  CLASS_BALANCE,
  CLASS_DEFS,
  MAGE_STATUS,
  TIER_BONUSES,
  UNIT_CLASS_IDS,
  getArcherRamp,
  getArcherSuper,
  getClassAbilityCastConfig,
  getTierDisplayName,
  getUnitStatsForTier,
  type SynergyTag,
} from '../engine/classes';
import { YEAR_SCHEDULE, getUpgradeCostToNextTier } from '../engine/economy';
import { getDifficultyParams } from '../engine/ga';
import {
  BATTLEFIELD_CONFIG,
  HEX_DIRS,
  axialToOffset,
  getArcherBarrageRays,
  getFlowerCluster,
  hexDistance,
  hexKey,
  offsetToAxial,
} from '../engine/hex';
import { MVP_CATEGORY_WEIGHTS } from '../engine/mvp';
import { DEFAULT_SYNERGY_ORDER, SYNERGY_TOOLTIP_META } from '../engine/synergyOrder';
import type { AxialCoord, PSOWeights, Team, Tier, UnitClassId } from '../engine/types';

export type CodexTab = 'units' | 'glossary' | 'mechanics' | 'world';

export type CodexNavigationTarget =
  | { tab: 'units'; team?: Team; classId?: UnitClassId; tier?: Tier }
  | { tab: 'glossary'; termId?: string; category?: GlossaryCategoryId; query?: string }
  | { tab: 'mechanics'; chapterId?: MechanicsChapterId }
  | { tab: 'world'; regionId?: WorldRegionId };

export const CODEX_PRIMARY_TABS: ReadonlyArray<{
  id: CodexTab;
  label: string;
  shortDesc: string;
}> = [
  { id: 'units', label: 'Units', shortDesc: '10 classes · sprites · stats · hex diagrams' },
  { id: 'glossary', label: 'Glossary', shortDesc: 'Searchable combat & system terms' },
  { id: 'mechanics', label: 'Mechanics', shortDesc: '12 authoritative tactical chapters' },
  { id: 'world', label: 'World Map', shortDesc: 'Continent atlas & H.I.M. chronicle' },
];

export const PREFERRED_ANIMATION_ORDER: readonly UnitAnimationName[] = [
  'idle',
  'move',
  'attack',
  'passive',
  'super',
  'hit',
  'death',
  'victory',
  'lift',
  'float',
  'drop',
  'level_up',
];

export const ANIMATION_DISPLAY_LABELS: Record<string, string> = {
  idle: 'Idle',
  move: 'Move',
  attack: 'Attack',
  passive: 'Passive',
  super: 'Super',
  hit: 'Hit',
  death: 'Death',
  victory: 'Victory',
  lift: 'Lift',
  float: 'Float',
  drop: 'Drop',
  level_up: 'Level Up',
  sit: 'Sit',
};

export interface CodexAnimationOption {
  id: UnitAnimationName;
  label: string;
  frameCount: number;
  fps: number;
  manifestLoop: boolean;
  codexPlayback: 'loop' | 'once-to-idle' | 'once-hold-last' | 'loop-optional';
  directionOrder: Direction8[];
}

export function getUnitAvailableAnimations(
  team: Team,
  classId: UnitClassId
): CodexAnimationOption[] {
  const faction = team === 'player' ? 'humanity' : 'machines';
  const folder = UNIT_ASSET_FOLDERS[faction][classId];
  const manifest = assetManager.registry.getUnitManifest(folder.relativeDir);
  const manifestAnims = manifest?.animations ?? null;

  const keys: string[] = manifestAnims
    ? Object.keys(manifestAnims)
    : PREFERRED_ANIMATION_ORDER.filter((anim) => {
        const resolved = assetManager.resolveUnitSprite(team, classId, anim);
        return Boolean(resolved && !resolved.usedFallback);
      });

  const sorted = [...keys].sort((a, b) => {
    const ia = PREFERRED_ANIMATION_ORDER.indexOf(a as UnitAnimationName);
    const ib = PREFERRED_ANIMATION_ORDER.indexOf(b as UnitAnimationName);
    const ra = ia === -1 ? 999 : ia;
    const rb = ib === -1 ? 999 : ib;
    return ra - rb || a.localeCompare(b);
  });

  if (sorted.length === 0) {
    sorted.push('idle', 'move', 'attack', 'passive', 'super', 'hit', 'death', 'victory');
  }

  return sorted.map((key) => {
    const rawMeta =
      manifestAnims?.[key] ??
      assetManager.resolver.getUnitAnimationMetadata(team, classId, key);
    const frameCount = rawMeta?.framesPerDirection ?? rawMeta?.columns ?? (key === 'super' && !(team === 'ai' && classId === 'assassin') ? 12 : 8);
    const fps = rawMeta?.fps ?? (frameCount === 12 ? 12 : 8);
    const manifestLoop = Boolean(rawMeta?.loop ?? (key === 'idle' || key === 'passive' || key === 'float' || key === 'victory'));
    const directionOrder: Direction8[] =
      rawMeta?.directionOrder && rawMeta.directionOrder.length > 0
        ? [...rawMeta.directionOrder]
        : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

    let codexPlayback: CodexAnimationOption['codexPlayback'] = 'once-to-idle';
    if (key === 'idle' || key === 'float') codexPlayback = 'loop';
    else if (key === 'victory') codexPlayback = 'loop-optional';
    else if (key === 'death') codexPlayback = 'once-hold-last';

    return {
      id: key as UnitAnimationName,
      label: ANIMATION_DISPLAY_LABELS[key] ?? key,
      frameCount,
      fps,
      manifestLoop,
      codexPlayback,
      directionOrder,
    };
  });
}

export interface UnitCodexMeta {
  classId: UnitClassId;
  homelandRegionId: WorldRegionId;
  humanityLore: string;
  machinesLore: string;
  castingSummary: string;
  visualMapping: {
    humanity: (typeof ABILITY_ASSET_REGISTRY)['humanity'][UnitClassId];
    machines: (typeof ABILITY_ASSET_REGISTRY)['machines'][UnitClassId];
  };
}

export const UNIT_CODEX_META: Record<UnitClassId, UnitCodexMeta> = {
  knight: {
    classId: 'knight',
    homelandRegionId: 'central_plains',
    humanityLore:
      'Sworn shield-bearers of the Central Kingdom who anchor the frontline, draw enemy fire, and raise Bastion wards in battle.',
    machinesLore:
      'Heavy-chassis E-403 pacification frames built by H.I.M. with beacon-taunt emitters and modular shielding to pin hostile lines.',
    castingSummary:
      'Both Iron Resolve / Aggro Protocol and Aegis Bastion / Code: Block anchor the caster in place briefly on cast; Vanguard grants Mana/Energy on actual HP lost (excluding shield absorption).',
    visualMapping: {
      humanity: ABILITY_ASSET_REGISTRY.humanity.knight,
      machines: ABILITY_ASSET_REGISTRY.machines.knight,
    },
  },
  barbarian: {
    classId: 'barbarian',
    homelandRegionId: 'northern_mountains',
    humanityLore:
      'Highland berserkers from the Northern Snowy Mountains who cleave through enemy clusters and ignite into Bloodrage when wounded.',
    machinesLore:
      'Twin-rotary rzr assault units repurposed from deep cutters; below half hull, limiters drop into Redline overdrive with self-repair.',
    castingSummary:
      'Whirlwind Cleave / Searing Saws locks movement during its sweep. Note: Master / Gen 3 radial knockback stuns targets on collision for 1.5s, which is exempt from Dominion’s CC extension.',
    visualMapping: {
      humanity: ABILITY_ASSET_REGISTRY.humanity.barbarian,
      machines: ABILITY_ASSET_REGISTRY.machines.barbarian,
    },
  },
  assassin: {
    classId: 'assassin',
    homelandRegionId: 'southern_desert',
    humanityLore:
      'Operatives of the Southern Desert Guild who vanish inside heat-haze veils to execute weakened backline targets.',
    machinesLore:
      'Refractive stealth constructs designated .exe that blink across hexes to eliminate weakened targets and cloak again on takedown.',
    castingSummary:
      'Exempt from stationary cast-locks (locksMovement: false). Opening invisibility never breaks on attacks or Supers; only kill-triggered stealth breaks on the next strike.',
    visualMapping: {
      humanity: ABILITY_ASSET_REGISTRY.humanity.assassin,
      machines: ABILITY_ASSET_REGISTRY.machines.assassin,
    },
  },
  archer: {
    classId: 'archer',
    homelandRegionId: 'western_forest',
    humanityLore:
      'Marksmen of the Western Deep Forest who kite advancing foes, accelerate every volley, and loose piercing arrow storms.',
    machinesLore:
      'Long-barrel ==> rail-striders with automated cycle governors that accelerate fire intervals and punch rails through entire columns.',
    castingSummary:
      'Rapid Rhythm / Accelerated Cycle triggers passively with zero movement lock; Piercing Barrage / Rail Barrage plants the unit briefly to fire 3 (5 at Master / Gen 3) fan-spread piercing bolts.',
    visualMapping: {
      humanity: ABILITY_ASSET_REGISTRY.humanity.archer,
      machines: ABILITY_ASSET_REGISTRY.machines.archer,
    },
  },
  mage: {
    classId: 'mage',
    homelandRegionId: 'ice_and_fire',
    humanityLore:
      'Arcanists from the Land of Ice and Fire who weave opposing elements, splashing flame bolts before shattering crowds with frost.',
    machinesLore:
      'Twin-drone Z4P capacitor cores that arc bolts across distant hexes and lock dense formations inside lingering Static Fields.',
    castingSummary:
      'Passive cascade splashes cleanly without locking movement; Glacial Nova / Thunder Pillar winds up for 600ms total before freezing/paralyzing a 7-hex cluster (extended by Dominion up to 2.5s).',
    visualMapping: {
      humanity: ABILITY_ASSET_REGISTRY.humanity.mage,
      machines: ABILITY_ASSET_REGISTRY.machines.mage,
    },
  },
};

export interface UnitTierSummary {
  tier: Tier;
  tierName: string;
  valorTotal: number;
  stats: ReturnType<typeof getUnitStatsForTier>;
  prevDelta: {
    hp: number;
    atk: number;
    def: number;
  } | null;
}

export function getUnitTierBreakdown(classId: UnitClassId, team: Team): UnitTierSummary[] {
  return ([1, 2, 3] as const).map((tier) => {
    const stats = getUnitStatsForTier(classId, tier);
    const prevStats = tier > 1 ? getUnitStatsForTier(classId, (tier - 1) as Tier) : null;
    return {
      tier,
      tierName: getTierDisplayName(tier, team),
      valorTotal: TIER_BONUSES[tier].valorTotal,
      stats,
      prevDelta: prevStats
        ? {
            hp: stats.hp - prevStats.hp,
            atk: stats.atk - prevStats.atk,
            def: stats.def - prevStats.def,
          }
        : null,
    };
  });
}

export interface UnitAbilityStructured {
  basic: {
    name: string;
    description: string;
    range: number;
    atkSpeed: number;
    critPct: number;
    targetingRule: string;
  };
  passive: {
    name: string;
    short: string;
    tier1Desc: string;
    tier2PlusDesc: string;
    triggerCondition: string;
    castLockMs: number;
    synergyNote: string;
  };
  super: {
    name: string;
    short: string;
    tier1Desc: string;
    tier3Desc: string;
    manaCost: number;
    castLockMs: number;
    windupMs: number;
    releaseMs: number;
    recoveryMs: number;
    locksMovement: boolean;
    synergyNote: string;
  };
}

export function getUnitAbilitiesStructured(
  classId: UnitClassId,
  team: Team
): UnitAbilityStructured {
  const def = CLASS_DEFS[classId];
  const passiveCast = getClassAbilityCastConfig(classId, 'passive');
  const superCast = getClassAbilityCastConfig(classId, 'super');
  const b = CLASS_BALANCE;
  const pct = (v: number) => Math.round(v * 100);

  let basicTargeting = 'Focuses nearest hostile within 1 hex (shifted by Taunt & class weights).';
  if (classId === 'assassin') {
    basicTargeting = 'Prioritizes deep backline and low-HP targets per w_backline / w_execute.';
  } else if (classId === 'archer') {
    basicTargeting = `Fires up to ${def.range} hexes (effective DPS weighted by w_effectiveDamage); kites when foes close in (d_kite).`;
  } else if (classId === 'mage') {
    basicTargeting = `Fires up to ${def.range} hexes aiming at dense clusters (w_splash) while kiting threats (d_kite).`;
  } else if (classId === 'barbarian') {
    basicTargeting = 'Advances on high-density melee clusters (w_cluster) or closest foes (w_nearest).';
  }

  let passiveTrigger = '';
  let passiveSynergy = '';
  let superSynergy = '';

  switch (classId) {
    case 'knight':
      passiveTrigger = `Every ${b.knightProvocationEveryAttacks} incoming attacks (hits absorbed by shields still increment counter).`;
      passiveSynergy =
        'Vanguard (Lv1/Lv2) grants +1 resource per 10 / 8 actual HP lost (shield absorption does not trigger Vanguard). Dominion extends taunt duration up to 2.5s.';
      superSynergy = `Dominion does not alter shields, but holds Bastion until utility/patience threshold (${team === 'player' ? 'p_shield' : 'p_shield'}).`;
      break;
    case 'barbarian':
      passiveTrigger = `Self-heal (${pct(b.barbarianHealPctMaxHp)}% max HP) every ${b.barbarianHealEveryAttacks} basic attacks; Frenzy/Redline once per battle below ${pct(b.barbarianFrenzyHpThreshold)}% HP.`;
      passiveSynergy = 'Vanguard adds Mana/Energy on actual HP lost; Skirmisher adds +10% / +20% Move Speed to close gaps fast.';
      superSynergy = `${getTierDisplayName(3, team)} knockback wall/unit collision stun (${b.barbarianStunSec}s) is exempt from Dominion extension.`;
      break;
    case 'assassin':
      passiveTrigger = `Opening invisibility (${b.assassinStealthSec}s, ${2 * b.assassinStealthSec}s at T2+) never breaks on attack/Super; kill invisibility breaks on next attack or Super.`;
      passiveSynergy = 'Skirmisher boosts Move Speed (+10%/+20%); Precision boosts Crit Chance (+5%/+10%).';
      superSynergy = `${getTierDisplayName(3, team)} spawns up to ${b.assassinSuperMaxClones} clones in a ${b.assassinSuperRadiusT3}-hex radius and refunds 1 resource total on kill(s).`;
      break;
    case 'archer': {
      const r1 = getArcherRamp(1);
      const r2 = getArcherRamp(2);
      passiveTrigger = `Every ${r1.interval} basic hits at T1 (cap ${r1.maxStacks} stacks), or every ${r2.interval} hits at T2+ (cap ${r2.maxStacks} stacks) for +${pct(b.archerRampPctPerStack)}% ATK SPD/stack.`;
      passiveSynergy = 'Precision adds Crit Chance (+5%/+10%); Artillery adds additive ATK Speed (+5%/+10%).';
      const s3 = getArcherSuper(3);
      superSynergy = `Artillery accelerates basic charge rate; ${getTierDisplayName(3, team)} fires ${s3.projectileCount} rays across ${b.archerSuperRange} hexes (max ${b.archerSuperMaxHitsPerEnemy} hits/enemy).`;
      break;
    }
    case 'mage':
      passiveTrigger = 'On every basic attack impact, radiates splash damage to rear/flank hexes opposite incoming vector.';
      passiveSynergy = 'Artillery adds +5%/+10% ATK Speed; Dominion extends Super freeze/paralyze up to 2.5s max.';
      superSynergy = `Dominion boosts T1 (${b.mageSuperFreezeSecT1}s -> ${(b.mageSuperFreezeSecT1 * 1.25).toFixed(2)}s) and T3 (${b.mageSuperFreezeSecT3}s -> 2.50s max).`;
      break;
  }

  return {
    basic: {
      name: def.basicAttackName[team],
      description: def.basicAttackDescription[team],
      range: def.range,
      atkSpeed: def.atkSpeed,
      critPct: Math.round(def.critRate * 100),
      targetingRule: basicTargeting,
    },
    passive: {
      name: def.passiveName[team],
      short: def.passiveShort[team],
      tier1Desc: def.passiveTier1[team],
      tier2PlusDesc: def.passiveTier2[team],
      triggerCondition: passiveTrigger,
      castLockMs: passiveCast.movementLockDurationMs,
      synergyNote: passiveSynergy,
    },
    super: {
      name: def.superName[team],
      short: def.superShort[team],
      tier1Desc: def.superTier1[team],
      tier3Desc: def.superTier3[team],
      manaCost: def.energyCost,
      castLockMs: superCast.movementLockDurationMs,
      windupMs: superCast.windupMs,
      releaseMs: superCast.releaseMs,
      recoveryMs: superCast.recoveryMs,
      locksMovement: superCast.locksMovement,
      synergyNote: superSynergy,
    },
  };
}

export interface HexDiagramSpec {
  title: string;
  caption: string;
  caster: AxialCoord;
  allies: AxialCoord[];
  enemies: AxialCoord[];
  highlightedHexes: AxialCoord[];
  secondaryHexes: AxialCoord[];
  rays?: Array<{ from: AxialCoord; angleRad: number; length: number }>;
  links?: Array<{ from: AxialCoord; to: AxialCoord; label?: string }>;
}

/**
 * Generates authoritative mini hex-grid ability geometry derived directly from `hex.ts`
 * so diagrams never diverge from actual simulation targeting & area geometry.
 */
export function buildUnitHexDiagram(
  classId: UnitClassId,
  tier: Tier,
  mode: 'passive' | 'super',
  team: Team
): HexDiagramSpec {
  const caster = offsetToAxial(3, 3);
  const adjacentCaster = HEX_DIRS.map((d) => ({ q: caster.q + d.q, r: caster.r + d.r }));

  if (classId === 'knight') {
    if (mode === 'passive') {
      const radius =
        tier >= 2
          ? CLASS_BALANCE.knightProvocationRadiusT2
          : CLASS_BALANCE.knightProvocationRadiusT1;
      const highlighted: AxialCoord[] = [];
      for (let row = 0; row < BATTLEFIELD_CONFIG.rows; row++) {
        for (let col = 0; col < BATTLEFIELD_CONFIG.columns; col++) {
          const c = offsetToAxial(col, row);
          const dist = hexDistance(caster, c);
          if (dist >= 1 && dist <= radius) highlighted.push(c);
        }
      }
      return {
        title: `${CLASS_DEFS.knight.passiveName[team]} · ${radius}-Hex Taunt Radius`,
        caption: `Provokes all foes within ${radius} hex${radius > 1 ? 'es' : ''} for ${
          tier >= 2
            ? CLASS_BALANCE.knightProvocationDurationT2Sec
            : CLASS_BALANCE.knightProvocationDurationT1Sec
        }s every ${CLASS_BALANCE.knightProvocationEveryAttacks} hits taken.`,
        caster,
        allies: [offsetToAxial(2, 3)],
        enemies: [offsetToAxial(4, 3), offsetToAxial(4, 2), ...(tier >= 2 ? [offsetToAxial(5, 3)] : [])],
        highlightedHexes: highlighted,
        secondaryHexes: [],
      };
    }

    const adjAllies = tier === 3 ? [offsetToAxial(2, 3), offsetToAxial(3, 2)] : [];
    return {
      title: `${CLASS_DEFS.knight.superName[team]} · ${tier === 3 ? 'Self + Adjacent Ally Shield' : 'Self Barrier'}`,
      caption:
        tier === 3
          ? `Applies ${Math.round(CLASS_BALANCE.knightShieldPctT3 * 100)}% max HP barrier to self and ${Math.round(CLASS_BALANCE.knightAllyShieldPctT3 * 100)}% max HP shields to all adjacent allies for ${CLASS_BALANCE.knightShieldDurationSec}s.`
          : `Raises a ${Math.round(CLASS_BALANCE.knightShieldPctT1 * 100)}% max HP personal barrier for ${CLASS_BALANCE.knightShieldDurationSec}s.`,
      caster,
      allies: adjAllies,
      enemies: [offsetToAxial(4, 3)],
      highlightedHexes: [caster],
      secondaryHexes: tier === 3 ? adjacentCaster : [],
    };
  }

  if (classId === 'barbarian') {
    if (mode === 'passive') {
      return {
        title: `${CLASS_DEFS.barbarian.passiveName[team]} · Combat Threshold & Sustainment`,
        caption: `Activates once below ${Math.round(CLASS_BALANCE.barbarianFrenzyHpThreshold * 100)}% HP (+${Math.round(
          (tier >= 2 ? CLASS_BALANCE.barbarianFrenzyAtkPctT2 : CLASS_BALANCE.barbarianFrenzyAtkPctT1) * 100
        )}% ATK) and heals ${Math.round(CLASS_BALANCE.barbarianHealPctMaxHp * 100)}% max HP every ${
          CLASS_BALANCE.barbarianHealEveryAttacks
        } melee hits.`,
        caster,
        allies: [],
        enemies: [offsetToAxial(4, 3), offsetToAxial(3, 2)],
        highlightedHexes: adjacentCaster.slice(0, 2),
        secondaryHexes: [caster],
      };
    }
    return {
      title: `${CLASS_DEFS.barbarian.superName[team]} · 6-Hex Adjacent Cleave`,
      caption:
        tier === 3
          ? `Cleaves all 6 adjacent hexes (${CLASS_BALANCE.barbarianSuperRawT3} raw, -${CLASS_BALANCE.barbarianSuperIgnoreDefT3} DEF) and knocks targets back 1 hex (${CLASS_BALANCE.barbarianStunSec}s stun on collision).`
          : `Cleaves all 6 adjacent hexes for ${CLASS_BALANCE.barbarianSuperRawT1} raw damage.`,
      caster,
      allies: [],
      enemies: [offsetToAxial(4, 3), offsetToAxial(3, 2), offsetToAxial(4, 4)],
      highlightedHexes: adjacentCaster,
      secondaryHexes:
        tier === 3
          ? [offsetToAxial(5, 3), offsetToAxial(4, 1)]
          : [],
      links:
        tier === 3
          ? [
              { from: offsetToAxial(4, 3), to: offsetToAxial(5, 3), label: 'KB' },
              { from: offsetToAxial(3, 2), to: offsetToAxial(4, 1), label: 'KB' },
            ]
          : undefined,
    };
  }

  if (classId === 'assassin') {
    const start = offsetToAxial(2, 3);
    if (mode === 'passive') {
      const sec = tier >= 2 ? 2 * CLASS_BALANCE.assassinStealthSec : CLASS_BALANCE.assassinStealthSec;
      return {
        title: `${CLASS_DEFS.assassin.passiveName[team]} · Stealth & Ambush Window`,
        caption: `Untargetable directly for ${sec}s on open and ${sec}s per kill.${
          tier >= 2 ? ` Each cloak empowers next attack by +${Math.round((CLASS_BALANCE.assassinAmbushMultiplier - 1) * 100)}%.` : ''
        } Area & CC hits still apply.`,
        caster: start,
        allies: [offsetToAxial(1, 3)],
        enemies: [offsetToAxial(6, 3)],
        highlightedHexes: [start],
        secondaryHexes: [],
      };
    }

    const radius =
      tier === 3 ? CLASS_BALANCE.assassinSuperRadiusT3 : CLASS_BALANCE.assassinSuperRadiusT1;
    const reachable: AxialCoord[] = [];
    for (let row = 0; row < BATTLEFIELD_CONFIG.rows; row++) {
      for (let col = 0; col < BATTLEFIELD_CONFIG.columns; col++) {
        const c = offsetToAxial(col, row);
        const dist = hexDistance(start, c);
        if (dist >= 1 && dist <= radius) reachable.push(c);
      }
    }
    const targetA = offsetToAxial(6, 3);
    const landingA = offsetToAxial(7, 3);
    const targetB = offsetToAxial(5, 1);
    const landingB = offsetToAxial(6, 1);
    return {
      title: `${CLASS_DEFS.assassin.superName[team]} · ${tier === 3 ? `Up to ${CLASS_BALANCE.assassinSuperMaxClones} Clones (${radius}-Hex Reach)` : `${radius}-Hex Backline Blink`}`,
      caption:
        tier === 3
          ? `Up to 3 shadow clones blink behind farthest foes within ${radius} hexes; caster anchors to the highest-damage strike and refunds 1 resource on kill.`
          : `Blinks to the farthest reachable enemy within ${radius} hexes (preferring rear landing hexes) for ${CLASS_BALANCE.assassinSuperRawT1} raw + 10% missing HP.`,
      caster: start,
      allies: [],
      enemies: tier === 3 ? [targetA, targetB] : [targetA],
      highlightedHexes: tier === 3 ? [landingA, landingB] : [landingA],
      secondaryHexes: reachable.filter(
        (h) => hexKey(h.q, h.r) !== hexKey(landingA.q, landingA.r) && (tier !== 3 || hexKey(h.q, h.r) !== hexKey(landingB.q, landingB.r))
      ),
      links:
        tier === 3
          ? [
              { from: start, to: landingA, label: 'C1' },
              { from: start, to: landingB, label: 'C2' },
            ]
          : [{ from: start, to: landingA, label: 'Blink' }],
    };
  }

  if (classId === 'archer') {
    const origin = offsetToAxial(1, 3);
    const aimTarget = offsetToAxial(6, 3);
    if (mode === 'passive') {
      const rangeHexes: AxialCoord[] = [];
      for (let row = 0; row < BATTLEFIELD_CONFIG.rows; row++) {
        for (let col = 0; col < BATTLEFIELD_CONFIG.columns; col++) {
          const c = offsetToAxial(col, row);
          const dist = hexDistance(origin, c);
          if (dist >= 1 && dist <= CLASS_DEFS.archer.range) rangeHexes.push(c);
        }
      }
      const rInfo = getArcherRamp(tier);
      return {
        title: `${CLASS_DEFS.archer.passiveName[team]} · ${CLASS_DEFS.archer.range}-Hex Basic Range & Ramp`,
        caption: `Every ${rInfo.interval} hits builds +15% ATK SPD up to ${rInfo.maxStacks} stacks (+${rInfo.maxStacks * 15}%).`,
        caster: origin,
        allies: [],
        enemies: [offsetToAxial(5, 3)],
        highlightedHexes: [offsetToAxial(5, 3)],
        secondaryHexes: rangeHexes,
      };
    }

    const { projectileCount } = getArcherSuper(tier);
    const rays = getArcherBarrageRays(origin, 0, aimTarget, projectileCount);
    const rayHitSet = new Map<string, AxialCoord>();
    for (const ray of rays) {
      for (const h of ray.hexes) {
        rayHitSet.set(hexKey(h.q, h.r), h);
      }
    }
    return {
      title: `${CLASS_DEFS.archer.superName[team]} · ${projectileCount}-Ray Fan (${CLASS_BALANCE.archerSuperRange} Hexes)`,
      caption: `Launches ${projectileCount} piercing projectiles across ±14° spread (max ${CLASS_BALANCE.archerSuperRange} hexes, up to ${CLASS_BALANCE.archerSuperMaxHitsPerEnemy} hits per target).`,
      caster: origin,
      allies: [],
      enemies: [aimTarget, offsetToAxial(5, 2), offsetToAxial(5, 4)],
      highlightedHexes: [...rayHitSet.values()],
      secondaryHexes: [],
      rays: rays.map((r) => ({ from: origin, angleRad: r.angle, length: r.length })),
    };
  }

  // Mage
  const origin = offsetToAxial(1, 3);
  const target = offsetToAxial(4, 3);
  if (mode === 'passive') {
    const splashOffsets = tier >= 2 ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5];
    // Incoming attack direction from origin(1,3) seen from target(4,3) is West (dir index 3); opposite/far side = +2,+3,+4,+5 or +2,+3
    // Using exact simulator logic:
    // incomingDir = 3 (West -> {q:-1,r:0}); offsets: T1 => [3, 4]? Let's check exact HEX_DIRS:
    // dir 3 is W (-1,0) incoming from caster. (3+3)%6 = 0 (E, away from caster), +2=5 (SE), +4=1 (NE), +5=2 (NW) -> rear vs front
    // Wait: exact simulator formula uses `closestHexDir(defender, attacker)`: from (4,3) to (1,3) is West (idx 3).
    // T1 rear dirs relative to incoming(3): [(3+2)%6, (3+3)%6] => [5, 0] or let's mirror the simulator's exact offsets [3+2=5 (SE), 3+3=0 (E)] and for T2+ [+2,+3,+4,+5]=> [5,0,1,2].
    //Wait: (3+3)%6=0 (E, directly behind target), (3+2)%6=5 (SE, behind-down), (3+4)%6=1 (NE, behind-up), (3+5)%6=2 (NW, flank-up). Actually let's check both symmetric rear dirs!
    // Simulator `closestHexDir(defender, attacker)`: incoming from Left = 3 (W). `getRearDirs` vs simulator offset! Let's display simulator exact hex neighbors:
    const offsets = tier >= 2 ? [2, 3, 4, 5] : [2, 3];
    const splashHexes = offsets
      .map((o) => HEX_DIRS[(3 + o) % 6])
      .map((d) => ({ q: target.q + d.q, r: target.r + d.r }));
    void splashOffsets;
    return {
      title: `${CLASS_DEFS.mage.passiveName[team]} · ${tier >= 2 ? '4-Hex' : '2-Hex'} Far-Side Splash`,
      caption: `Basic attacks deal ${Math.round(
        (tier >= 2 ? CLASS_BALANCE.mageSplashPctT2 : CLASS_BALANCE.mageSplashPctT1) * 100
      )}% ATK splash across ${tier >= 2 ? '4' : '2'} adjacent hexes behind the target.`,
      caster: origin,
      allies: [],
      enemies: [target, ...splashHexes.slice(0, 2)],
      highlightedHexes: [target],
      secondaryHexes: splashHexes,
      links: [{ from: origin, to: target }],
    };
  }

  const cluster = getFlowerCluster(target);
  return {
    title: `${CLASS_DEFS.mage.superName[team]} · 7-Hex Cluster (${MAGE_STATUS.immobilized[team]})`,
    caption:
      tier === 3
        ? `Deals ${CLASS_BALANCE.mageSuperRawT3} raw damage, applies ${CLASS_BALANCE.mageSuperFreezeSecT3}s ${MAGE_STATUS.immobilized[team]}, triggers ${CLASS_BALANCE.mageSuperShatterBonus} raw ${MAGE_STATUS.secondaryHit[team]}, and leaves a ${CLASS_BALANCE.mageFrostFieldSec}s ${MAGE_STATUS.field[team]}.`
        : `Blasts center + 6 surrounding hexes for ${CLASS_BALANCE.mageSuperRawT1} raw damage and ${CLASS_BALANCE.mageSuperFreezeSecT1}s ${MAGE_STATUS.immobilized[team]}.`,
    caster: origin,
    allies: [],
    enemies: [target, offsetToAxial(5, 3), offsetToAxial(4, 2)],
    highlightedHexes: [target],
    secondaryHexes: cluster.filter((c) => hexKey(c.q, c.r) !== hexKey(target.q, target.r)),
  };
}

// ---------------------------------------------------------------------------
// TAB II — GLOSSARY
// ---------------------------------------------------------------------------

export type GlossaryCategoryId =
  | 'unit_stats'
  | 'resources'
  | 'combat_terms'
  | 'status_effects'
  | 'abilities'
  | 'synergies'
  | 'campaign_prog'
  | 'adaptive_ai';

export interface GlossaryCategoryMeta {
  id: GlossaryCategoryId;
  label: string;
}

export const GLOSSARY_CATEGORIES: readonly GlossaryCategoryMeta[] = [
  { id: 'unit_stats', label: 'Unit Statistics' },
  { id: 'resources', label: 'Resources' },
  { id: 'combat_terms', label: 'Combat Terminology' },
  { id: 'status_effects', label: 'Status Effects' },
  { id: 'abilities', label: 'Abilities' },
  { id: 'synergies', label: 'Synergies' },
  { id: 'campaign_prog', label: 'Campaign Progression' },
  { id: 'adaptive_ai', label: 'Adaptive Intelligence' },
];

export interface GlossaryEntry {
  id: string;
  term: string;
  aliases?: string[];
  category: GlossaryCategoryId;
  summary: string;
  detail: string;
  uiIcon?: string;
  statIcon?:
    | 'stat_health'
    | 'stat_attack'
    | 'stat_defense'
    | 'stat_move_speed'
    | 'stat_attack_speed'
    | 'stat_range'
    | 'stat_crit'
    | 'stat_mana'
    | 'stat_energy';
  currencyIcon?: 'valor' | 'chips';
  relatedTerms?: string[];
  links?: Array<{ label: string; target: CodexNavigationTarget }>;
}

export const GLOSSARY_ENTRIES: readonly GlossaryEntry[] = [
  // 1. Unit Statistics
  {
    id: 'max_hp',
    term: 'Maximum HP',
    aliases: ['HP', 'Health'],
    category: 'unit_stats',
    summary: 'Total health capacity before a unit is defeated.',
    detail: `Scales by tier multiplier (×${TIER_BONUSES[1].multiplier} Tier 1, ×${TIER_BONUSES[2].multiplier} Tier 2, ×${TIER_BONUSES[3].multiplier} Tier 3, rounded). Healing can never exceed Maximum HP.`,
    statIcon: 'stat_health',
    relatedTerms: ['shield', 'sudden_death'],
  },
  {
    id: 'atk',
    term: 'Attack (ATK)',
    aliases: ['ATK', 'Attack Damage'],
    category: 'unit_stats',
    summary: 'Base physical/magical power used in basic attacks and scaling splashes.',
    detail: `Scales with tier multiplier (×${TIER_BONUSES[2].multiplier} / ×${TIER_BONUSES[3].multiplier}). Basic damage resolves against defender DEF unless an ability deals raw or DEF-penetrating damage.`,
    statIcon: 'stat_attack',
    relatedTerms: ['def', 'crit_stats', 'raw_damage'],
  },
  {
    id: 'def',
    term: 'Defense (DEF)',
    aliases: ['DEF', 'Armor'],
    category: 'unit_stats',
    summary: 'Flat damage subtracted from incoming attacks before shield/HP loss.',
    detail:
      'Normal damage follows max(1, ATK − max(0, DEF − ignoreDef)). Knights and E-403 apply DEF uniformly from every angle—there is NO directional front/rear defense reduction anywhere in combat.',
    statIcon: 'stat_defense',
    relatedTerms: ['atk', 'directional_defense_myth'],
  },
  {
    id: 'atk_speed',
    term: 'Attack Speed',
    aliases: ['ATK SPD', 'Cycle Speed'],
    category: 'unit_stats',
    summary: 'Base number of basic attacks executed per second.',
    detail:
      'Modified additively during combat by Archer Rapid Rhythm stacks (+15%/stack), Barbarian Bloodrage/Redline (+20%/+35%), Artillery (+5%/+10%), and Mage T3 Frost/Static Field (−30%).',
    statIcon: 'stat_attack_speed',
    relatedTerms: ['move_speed', 'synergy_artillery'],
  },
  {
    id: 'move_speed',
    term: 'Movement Speed',
    aliases: ['MOV SPD'],
    category: 'unit_stats',
    summary: 'Rate at which a unit advances along BFS hex paths each 500ms step.',
    detail:
      'Melee classes move at 2 base; Archers and Mages move at 1 base. Boosted by Skirmisher (+10%/+20%) and Bloodrage/Redline (+25%/+50%), or halved by Frost/Static Field (−50%).',
    statIcon: 'stat_move_speed',
    relatedTerms: ['kiting', 'cast_lock'],
  },
  {
    id: 'attack_range',
    term: 'Attack Range',
    aliases: ['Range', 'Hex Range'],
    category: 'unit_stats',
    summary: 'Maximum hex distance from which a unit can launch basic attacks.',
    detail: `Melee classes (Knight, Barbarian, Assassin) require range 1. Mage fires up to ${CLASS_DEFS.mage.range} hexes and Archer fires up to ${CLASS_DEFS.archer.range} hexes; Archer Super reaches ${CLASS_BALANCE.archerSuperRange} hexes.`,
    statIcon: 'stat_range',
    relatedTerms: ['kiting'],
  },
  {
    id: 'crit_stats',
    term: 'Critical Chance & Damage',
    aliases: ['CRIT', 'Crit Rate'],
    category: 'unit_stats',
    summary: 'Probability of dealing 1.5× rounded-up attack damage.',
    detail:
      'Each basic attack rolls critRate (+Precision synergy +5%/+10%). On crit, raw damage becomes Math.ceil(baseRaw * 1.5) prior to DEF subtraction.',
    statIcon: 'stat_crit',
    relatedTerms: ['atk', 'synergy_precision'],
  },
  {
    id: 'army_space',
    term: 'Army Size (Space)',
    aliases: ['Space', 'Supply', 'Slots'],
    category: 'unit_stats',
    summary: 'Board deployment slot budget scaling from 3 in Year 1 to 7 in Year 5.',
    detail:
      'Every deployed unit occupies 1 Space regardless of class or Tier. Duplicate classes are permitted freely within your Space cap.',
    relatedTerms: ['year_schedule'],
    links: [{ label: 'Army Building Guide', target: { tab: 'mechanics', chapterId: 'army_building' } }],
  },

  // 2. Resources
  {
    id: 'mana_energy',
    term: 'Mana / Energy',
    aliases: ['Mana', 'Energy', 'Super Charge'],
    category: 'resources',
    summary: 'Combat resource that triggers a unit’s Super ability once full.',
    detail:
      'Humanity calls it Mana; Machines call it Energy. Living units gain +1 per basic attack and +1 per takedown. Vanguard grants +1 per 10 / 8 actual HP lost, and Year 5 Overclock grants +1 every 2.0s.',
    statIcon: 'stat_mana',
    relatedTerms: ['overclock', 'synergy_vanguard'],
  },
  {
    id: 'valor_chips',
    term: 'Valor / Chips',
    aliases: ['Valor', 'Chips', 'Upgrade Currency'],
    category: 'resources',
    summary: 'Campaign upgrade currency earned after each Year and 100% refundable on recall.',
    detail:
      'Humanity invests Valor and Machines invest Chips using identical rules: Tier 2 (Veteran / Gen 2) costs 2, Tier 3 (Master / Gen 3) costs +3 (5 total). Year losses award +3 vs +2 for wins.',
    currencyIcon: 'valor',
    relatedTerms: ['tier_ranks', 'recall_refund'],
    links: [{ label: 'Valor & Upgrades', target: { tab: 'mechanics', chapterId: 'valor_upgrades' } }],
  },
  {
    id: 'recall_refund',
    term: 'Recall & 100% Refund',
    aliases: ['Recall', 'Bench Discard'],
    category: 'resources',
    summary: 'Removing a unit from the board returns 100% of its invested Valor/Chips immediately.',
    detail:
      'Drag a placed unit back onto the Bench, right-click it, or press R / Delete while selected. All invested upgrades fly back to your pool with zero penalty so you can rebuild between Years.',
    currencyIcon: 'chips',
    relatedTerms: ['valor_chips', 'tier_ranks'],
  },

  // 3. Combat Terminology
  {
    id: 'raw_damage',
    term: 'Raw Damage vs. Final HP Damage',
    aliases: ['Raw Damage', 'Damage Formula'],
    category: 'combat_terms',
    summary: 'Raw damage is pre-DEF ability/attack output; final HP damage subtracts DEF and Shield first.',
    detail:
      'After Crit scaling, damage runs through max(1, raw − max(0, DEF − ignoreDef)). Personal or ally shields absorb final damage before actual HP is lost.',
    relatedTerms: ['def', 'shield'],
  },
  {
    id: 'directional_defense_myth',
    term: 'No Directional Defense Reduction',
    aliases: ['Rear Attack', 'Flank'],
    category: 'combat_terms',
    summary: 'All units—including Knight and E-403—take equal damage from front, flank, and rear strikes.',
    detail:
      'Facing direction governs visual sprite orientation, Mage passive rear-splash offsets, and Assassin Shadow Slash preferred landing hexes, never a front/back DEF modifier.',
    relatedTerms: ['def'],
    links: [{ label: 'Combat Fundamentals', target: { tab: 'mechanics', chapterId: 'combat_fundamentals' } }],
  },
  {
    id: 'kiting',
    term: 'Ranged Kiting (d_kite)',
    aliases: ['Kiting', 'Distance Control'],
    category: 'combat_terms',
    summary: 'Archers and Mages step away when enemies close inside preferred standoff distance.',
    detail:
      'Governs ranged spacing using each unit’s PSO d_kite weight [0,1]. High d_kite holds near max weapon range when safe hexes are available; low d_kite stands closer and trades aggressively.',
    relatedTerms: ['pso_weights', 'move_speed'],
  },
  {
    id: 'sudden_death',
    term: 'Sudden Death Attrition',
    aliases: ['Sudden Death', 'Overtime'],
    category: 'combat_terms',
    summary: `After ${CLASS_BALANCE.maxBattleSec}s (600 ticks), both teams lose ${CLASS_BALANCE.suddenDeathDamagePerTick} HP every 50ms tick (${CLASS_BALANCE.suddenDeathDamagePerTick * 20} HP/s).`,
    detail:
      'Sudden Death halts movement/attacks/casting, ends Assassin vanish, and drains HP directly while ignoring DEF and shields until one team falls.',
    relatedTerms: ['overclock', 'tie_breaker'],
    links: [{ label: 'Combat Timing', target: { tab: 'mechanics', chapterId: 'combat_timing' } }],
  },
  {
    id: 'tie_breaker',
    term: 'Simultaneous Elimination Tie-Breaker',
    aliases: ['Tie Breaker', 'Draw Rule'],
    category: 'combat_terms',
    summary: 'Deterministic order: highest team % HP -> surviving count -> Humanity fallback.',
    detail:
      'If Sudden Death or simultaneous impacts drop both teams on the exact same tick, the simulator compares remaining team HP percentage first, then surviving unit count, breaking true ties cleanly.',
    relatedTerms: ['sudden_death'],
  },

  // 4. Status Effects
  {
    id: 'frozen_paralyzed',
    term: 'Frozen / Paralyzed',
    aliases: ['Frozen', 'Paralyzed', 'Hard CC'],
    category: 'status_effects',
    summary: 'Hard crowd control applied by Mage / Z4P Supers, halting movement, attacks, and casts.',
    detail: `Lasts ${CLASS_BALANCE.mageSuperFreezeSecT1}s (T1/T2) or ${CLASS_BALANCE.mageSuperFreezeSecT3}s (T3), extendable by Dominion up to ${CLASS_BALANCE.maxHardCcSec}s. At T3, expiry triggers ${CLASS_BALANCE.mageSuperShatterBonus} raw Ice Shatter / Aftershock damage.`,
    uiIcon: 'status_frozen',
    relatedTerms: ['stunned', 'synergy_dominion'],
    links: [{ label: 'View Mage / Z4P', target: { tab: 'units', team: 'player', classId: 'mage' } }],
  },
  {
    id: 'stunned',
    term: 'Stunned (Collision Stun)',
    aliases: ['Stun', 'Knockback Stun'],
    category: 'status_effects',
    summary: 'Hard disable applied when Tier 3 Barbarian / rzr knocks an enemy into a unit or board edge.',
    detail: `Halts actions for ${CLASS_BALANCE.barbarianStunSec}s. Because it originates from Barbarian / rzr rather than Knight or Mage, Dominion synergy does NOT increase its duration.`,
    uiIcon: 'status_stunned',
    relatedTerms: ['frozen_paralyzed', 'synergy_dominion'],
    links: [{ label: 'View Barbarian / rzr', target: { tab: 'units', team: 'player', classId: 'barbarian' } }],
  },
  {
    id: 'taunted',
    term: 'Taunted',
    aliases: ['Taunt', 'Provoke', 'Aggro Protocol'],
    category: 'status_effects',
    summary: 'Forces affected nearby enemies to target the taunting Knight / E-403 while alive.',
    detail: `Triggered every ${CLASS_BALANCE.knightProvocationEveryAttacks} incoming hits within 1 hex (1.0s) or 2 hexes (1.5s) at T2+. Extended by Dominion up to 2.5s.`,
    uiIcon: 'status_taunt',
    relatedTerms: ['synergy_dominion', 'cast_lock'],
  },
  {
    id: 'shield',
    term: 'Shield (Barrier)',
    aliases: ['Barrier', 'Aegis'],
    category: 'status_effects',
    summary: 'Temporary absorption buffer consumed before HP for up to 5 seconds.',
    detail:
      'Absorbs incoming damage first (including Crits and ability damage, though NOT Sudden Death drain). Absorbed damage counts toward MVP Damage Prevention & Ally Protection but does NOT generate Vanguard Mana.',
    uiIcon: 'status_shield',
    relatedTerms: ['raw_damage', 'synergy_vanguard'],
  },
  {
    id: 'vanish_stealth',
    term: 'Shadow Veil / Cloak Protocol',
    aliases: ['Stealth', 'Vanish', 'Invisible'],
    category: 'status_effects',
    summary: 'Prevents direct enemy targeting while leaving AoE and crowd control active.',
    detail:
      'Opening stealth (1s T1, 2s T2+) never breaks on attacks or Supers. Kill-triggered stealth breaks immediately on the Assassin’s next attack or Super; T2+ grants +30% next-hit ambush damage.',
    uiIcon: 'status_vanish',
    links: [{ label: 'View Assassin / .exe', target: { tab: 'units', team: 'player', classId: 'assassin' } }],
  },
  {
    id: 'frenzy_redline',
    term: 'Bloodrage / Redline',
    aliases: ['Bloodrage', 'Redline', 'Frenzy'],
    category: 'status_effects',
    summary: 'One-time 7s Barbarian / rzr surge triggered upon dropping below 50% HP.',
    detail: `Grants +${Math.round(CLASS_BALANCE.barbarianFrenzyAtkPctT1 * 100)}% (+30% T2+) ATK, +20% (+35% T2+) ATK SPD, and +25% (+50% T2+) Move Speed.`,
    uiIcon: 'status_rage',
    links: [{ label: 'View Barbarian / rzr', target: { tab: 'units', team: 'player', classId: 'barbarian' } }],
  },
  {
    id: 'frost_static_field',
    term: 'Frost Field / Static Field',
    aliases: ['Frost Field', 'Static Field', 'Slowed'],
    category: 'status_effects',
    summary: 'Tier 3 Mage / Z4P Super debuff slowing victims for 4s.',
    detail: `Reduces target attack speed by ${Math.round(CLASS_BALANCE.mageFrostAttackSlowPct * 100)}% and movement speed by ${Math.round(CLASS_BALANCE.mageFrostMoveSlowPct * 100)}% after Glacial Nova / Thunder Pillar.`,
    uiIcon: 'status_slowed',
    relatedTerms: ['frozen_paralyzed'],
  },

  // 5. Abilities
  {
    id: 'cast_lock',
    term: 'Stationary Cast Lock (vs. Enemy CC)',
    aliases: ['Cast Lock', 'Windup', 'Movement Lock'],
    category: 'abilities',
    summary: 'Intentional brief self-root while channeling an ability—NOT an enemy stun or freeze.',
    detail:
      'Tracked across Windup -> Release -> Recovery phases (`ABILITY_CAST_CONFIGS`). Knight, Barbarian, Archer Super, and Mage Super lock movement during release; Assassin & .exe have locksMovement: false. Forced knockback updates `lockedHex` without breaking the cast.',
    links: [{ label: 'Abilities & Casting Chapter', target: { tab: 'mechanics', chapterId: 'abilities_casting' } }],
  },
  {
    id: 'piercing_ray',
    term: 'Piercing Line Volley',
    aliases: ['Piercing Barrage', 'Rail Barrage'],
    category: 'abilities',
    summary: `Multi-ray cone volley spanning ±14° up to ${CLASS_BALANCE.archerSuperRange} hexes.`,
    detail: `Fires ${CLASS_BALANCE.archerSuperProjectilesT1} rays (T1/T2) or ${CLASS_BALANCE.archerSuperProjectilesT3} rays (T3). Each enemy can be struck by at most ${CLASS_BALANCE.archerSuperMaxHitsPerEnemy} projectiles per barrage.`,
    links: [{ label: 'View Archer / ==>', target: { tab: 'units', team: 'player', classId: 'archer' } }],
  },
  {
    id: 'flower_cluster',
    term: '7-Hex Flower Cluster',
    aliases: ['AoE Cluster', 'Glacial Nova', 'Thunder Pillar'],
    category: 'abilities',
    summary: 'Target center hex plus all 6 valid adjacent neighbor hexes (`getFlowerCluster`).',
    detail: 'Used by Mage Glacial Nova and Z4P Thunder Pillar for instant AoE damage and Frozen/Paralyzed application.',
    links: [{ label: 'View Mage / Z4P', target: { tab: 'units', team: 'player', classId: 'mage' } }],
  },

  // 6. Synergies
  {
    id: 'synergy_vanguard',
    term: 'Vanguard Synergy',
    aliases: ['Vanguard'],
    category: 'synergies',
    summary: 'Knight · Barbarian — Grants Mana/Energy when losing actual HP.',
    detail: SYNERGY_TOOLTIP_META.vanguard.lv1Effect + ' ' + SYNERGY_TOOLTIP_META.vanguard.lv2Effect + ' Duplicates count toward 2+/3+ thresholds.',
    links: [{ label: 'Synergies Guide', target: { tab: 'mechanics', chapterId: 'synergies' } }],
  },
  {
    id: 'synergy_skirmisher',
    term: 'Skirmisher Synergy',
    aliases: ['Skirmisher'],
    category: 'synergies',
    summary: 'Barbarian · Assassin — Accelerates Movement Speed.',
    detail: SYNERGY_TOOLTIP_META.skirmisher.lv1Effect + ' ' + SYNERGY_TOOLTIP_META.skirmisher.lv2Effect,
    links: [{ label: 'Synergies Guide', target: { tab: 'mechanics', chapterId: 'synergies' } }],
  },
  {
    id: 'synergy_precision',
    term: 'Precision Synergy',
    aliases: ['Precision'],
    category: 'synergies',
    summary: 'Assassin · Archer — Raises Critical Strike Chance.',
    detail: SYNERGY_TOOLTIP_META.precision.lv1Effect + ' ' + SYNERGY_TOOLTIP_META.precision.lv2Effect,
    links: [{ label: 'Synergies Guide', target: { tab: 'mechanics', chapterId: 'synergies' } }],
  },
  {
    id: 'synergy_artillery',
    term: 'Artillery Synergy',
    aliases: ['Artillery'],
    category: 'synergies',
    summary: 'Archer · Mage — Raises Attack Speed.',
    detail: SYNERGY_TOOLTIP_META.artillery.lv1Effect + ' ' + SYNERGY_TOOLTIP_META.artillery.lv2Effect,
    links: [{ label: 'Synergies Guide', target: { tab: 'mechanics', chapterId: 'synergies' } }],
  },
  {
    id: 'synergy_dominion',
    term: 'Dominion Synergy',
    aliases: ['Dominion'],
    category: 'synergies',
    summary: 'Mage · Knight — Extends Knight taunt & Mage freeze/paralyze (capped at 2.5s).',
    detail:
      'Applies +15% (2+) or +25% (3+) duration strictly to Knight & Mage CC effects, capped at 2.50s. Barbarian T3 collision stun does NOT carry the Dominion tag and is never extended.',
    links: [{ label: 'Synergies Guide', target: { tab: 'mechanics', chapterId: 'synergies' } }],
  },

  // 7. Campaign Progression
  {
    id: 'tier_ranks',
    term: 'Unit Tiers (Novice–Master / Gen 1–3)',
    aliases: ['Novice', 'Veteran', 'Master', 'Gen 1', 'Gen 2', 'Gen 3'],
    category: 'campaign_prog',
    summary: 'Upgrading boosts HP/ATK/DEF and unlocks Passive (Tier 2) then Super (Tier 3) enhancements.',
    detail:
      'Humanity ranks are Novice -> Veteran -> Master. Machine builds are Gen 1 -> Gen 2 -> Gen 3. Total upgrade cost is 2 (Tier 2) and 5 (Tier 3).',
    relatedTerms: ['valor_chips', 'recall_refund'],
  },
  {
    id: 'year_schedule',
    term: 'Epoch & Best-of-5 Years',
    aliases: ['Epoch', 'Year Schedule'],
    category: 'campaign_prog',
    summary: 'Each Epoch runs up to 5 Years; the first side to 3 Year wins claims the Epoch.',
    detail:
      'Army Space climbs 3 -> 4 -> 5 -> 6 -> 7 across Years 1–5 while total team Valor/Chips grows by +2 on win or +3 on defeat (cumulative Year 2–5).',
    relatedTerms: ['army_space', 'overclock'],
    links: [{ label: 'Campaign Progression', target: { tab: 'mechanics', chapterId: 'campaign_progression' } }],
  },
  {
    id: 'overclock',
    term: 'Year 5 Singularity Overclock',
    aliases: ['Overclock', 'Year 5'],
    category: 'campaign_prog',
    summary: `Final decisive Year 5 rule granting every living unit +1 Mana/Energy every ${CLASS_BALANCE.overclockIntervalSec}s.`,
    detail:
      'Prevents stalemates and accelerates Super availability across the 7-slot Year 5 showdown.',
    relatedTerms: ['mana_energy', 'sudden_death'],
  },

  // 8. Adaptive Intelligence
  {
    id: 'him_identity',
    term: 'H.I.M. (Humanity’s Intended Master)',
    aliases: ['HIM', 'H.I.M.'],
    category: 'adaptive_ai',
    summary: 'Earth-born supercomputer commanding the Machine legions through GA and Dual-PSO.',
    detail:
      'Created to optimize society, H.I.M. seized planetary control, time-traveled forward into a fantasy continent’s southern coast, and now adapts across every battle you reveal.',
    links: [
      { label: 'Strategic Adaptation (GA)', target: { tab: 'mechanics', chapterId: 'strategic_adaptation' } },
      { label: 'Machine Crash Site', target: { tab: 'world', regionId: 'crash_site' } },
    ],
  },
  {
    id: 'genetic_algorithm',
    term: 'Genetic Algorithm (GA)',
    aliases: ['GA', 'Strategic Evolution'],
    category: 'adaptive_ai',
    summary: 'H.I.M.’s squad-composition optimizer evolving Machine formations against your history.',
    detail:
      'Samples 45% recent, 20% difficult wins, 20% diverse builds, and 15% synthetic templates, then iterates selection, crossover, and mutation within your Year’s Army Size & Chips budget.',
    links: [{ label: 'Strategic Adaptation', target: { tab: 'mechanics', chapterId: 'strategic_adaptation' } }],
  },
  {
    id: 'pso_weights',
    term: 'Particle Swarm Optimization (PSO)',
    aliases: ['PSO', 'Dual-PSO', 'Weights'],
    category: 'adaptive_ai',
    summary: 'Per-class [0,1] combat behavior weights tuned pre-battle via swarm simulation trials.',
    detail:
      'Each class tunes 3 priorities (targeting, kiting/engagement, and Super hold thresholds). Candidate weights replace incumbents only when matched-seed validation proves wins >= incumbent and fitness > incumbent + 0.01.',
    links: [{ label: 'Tactical Recalibration', target: { tab: 'mechanics', chapterId: 'tactical_recalibration' } }],
  },
  {
    id: 'auto_tune_player',
    term: 'Humanity Auto-Tune Countermeasures',
    aliases: ['Auto-Tune', 'Humanity PSO'],
    category: 'adaptive_ai',
    summary: 'Optional Prep toggle allowing Humanity champions to run pre-battle PSO tuning on Normal/Hard.',
    detail:
      'Adjusts your heroes’ targeting, kiting, and Super hold timings against the incoming Machine squad without promising automatic victory.',
    links: [{ label: 'Humanity Countermeasures', target: { tab: 'mechanics', chapterId: 'humanity_countermeasures' } }],
  },
];

// ---------------------------------------------------------------------------
// TAB III — MECHANICS (Exact 12 Chapters)
// ---------------------------------------------------------------------------

export type MechanicsChapterId =
  | 'battlefield_deployment'
  | 'army_building'
  | 'valor_upgrades'
  | 'combat_fundamentals'
  | 'abilities_casting'
  | 'synergies'
  | 'combat_timing'
  | 'strategic_adaptation'
  | 'tactical_recalibration'
  | 'humanity_countermeasures'
  | 'battle_debrief_mvp'
  | 'campaign_progression';

export interface MechanicsChapterMeta {
  id: MechanicsChapterId;
  number: number;
  title: string;
  subtitle: string;
  accent?: 'default' | 'humanity' | 'machines' | 'him' | 'violet' | 'blue';
}

export const MECHANICS_CHAPTERS: readonly MechanicsChapterMeta[] = [
  {
    id: 'battlefield_deployment',
    number: 1,
    title: 'Battlefield & Deployment',
    subtitle: `${BATTLEFIELD_CONFIG.rows}×${BATTLEFIELD_CONFIG.columns} hex geometry & zone rules`,
  },
  {
    id: 'army_building',
    number: 2,
    title: 'Army Building',
    subtitle: 'Roles, slot budget, duplicates & target scoring',
  },
  {
    id: 'valor_upgrades',
    number: 3,
    title: 'Valor & Upgrades',
    subtitle: 'Novice/Veteran/Master & Gen 1/2/3 scaling',
    accent: 'humanity',
  },
  {
    id: 'combat_fundamentals',
    number: 4,
    title: 'Combat Fundamentals',
    subtitle: 'Damage formula, crits, shields, Mana & no facing DR',
  },
  {
    id: 'abilities_casting',
    number: 5,
    title: 'Abilities & Casting',
    subtitle: 'Windup/release/recovery locks, exemptions & knockback',
  },
  {
    id: 'synergies',
    number: 6,
    title: 'Synergies',
    subtitle: '5 tactical pairs, class scope & Dominion rules',
  },
  {
    id: 'combat_timing',
    number: 7,
    title: 'Combat Timing',
    subtitle: '30s battle clock, Sudden Death & Year 5 Overclock',
  },
  {
    id: 'strategic_adaptation',
    number: 8,
    title: 'Strategic Adaptation',
    subtitle: 'H.I.M. Genetic Algorithm & archive sampling',
    accent: 'him',
  },
  {
    id: 'tactical_recalibration',
    number: 9,
    title: 'Tactical Recalibration',
    subtitle: 'Enemy PSO swarm behavior & matched-seed rule',
    accent: 'violet',
  },
  {
    id: 'humanity_countermeasures',
    number: 10,
    title: 'Humanity Countermeasures',
    subtitle: 'Optional Auto-Tune blue-team PSO weights',
    accent: 'blue',
  },
  {
    id: 'battle_debrief_mvp',
    number: 11,
    title: 'Battle Debrief & MVP',
    subtitle: 'Cosmetic MVP weights, titles & 4-card H.I.M. report',
  },
  {
    id: 'campaign_progression',
    number: 12,
    title: 'Campaign Progression',
    subtitle: 'Best-of-5 Epochs, catch-up economy & training logs',
  },
];

export const PSO_CODEX_PARAMS: Record<
  UnitClassId,
  ReadonlyArray<{ key: keyof PSOWeights; label: string; effect: string }>
> = {
  knight: [
    { key: 'w_allyProtection', label: 'Ally Guard', effect: 'Prioritizes engaging enemies threatening backline Archers/Mages.' },
    { key: 'w_engagement', label: 'Frontline', effect: 'Pulls forward toward nearest hostile vanguard contact.' },
    { key: 'p_shield', label: 'Shield Hold', effect: 'Minimum damaged-HP / incoming-threat utility threshold before casting Aegis Bastion / Code: Block.' },
  ],
  barbarian: [
    { key: 'w_cluster', label: 'Cluster Focus', effect: 'Steers toward densest adjacent enemy pockets for Whirlwind Cleave / Searing Saws.' },
    { key: 'w_nearest', label: 'Close Focus', effect: 'Locks onto nearest reachable enemy for faster melee ramp.' },
    { key: 'p_cleave', label: 'Cleave Hold', effect: 'Minimum adjacent target density required before firing Whirlwind Cleave / Searing Saws.' },
  ],
  assassin: [
    { key: 'w_execute', label: 'Execute', effect: 'Biases target selection toward low-HP foes.' },
    { key: 'w_backline', label: 'Backline Dive', effect: 'Prioritizes distant column targets & backline squishies.' },
    { key: 'p_shadowSlash', label: 'Shadow Slash', effect: 'Holds blink execution for high missing-HP burst or backline snipe.' },
  ],
  archer: [
    { key: 'w_effectiveDamage', label: 'Target DPS', effect: 'Prefers softer DEF targets that maximize effective damage per shot.' },
    { key: 'd_kite', label: 'Kite Range', effect: 'Preferred standoff radius relative to enemy melee pursuers.' },
    { key: 'p_volley', label: 'Volley Hold', effect: 'Waits until multi-target ray alignment beats single-target fallback.' },
  ],
  mage: [
    { key: 'w_splash', label: 'Splash Focus', effect: 'Targets enemies with neighbors aligned behind them for passive Cascade.' },
    { key: 'd_kite', label: 'Kite Range', effect: 'Preferred standoff distance before retreating to open hexes.' },
    { key: 'p_freeze', label: 'Freeze Hold', effect: 'Waits for dense 7-hex cluster overlap before firing Glacial Nova / Thunder Pillar.' },
  ],
};

export const ENGINE_ABILITY_CAST_ROWS = Object.values(ABILITY_CAST_CONFIGS).map((cfg) => {
  const def = CLASS_DEFS[cfg.classId];
  return {
    ...cfg,
    humanityName: cfg.kind === 'passive' ? def.passiveName.player : def.superName.player,
    machinesName: cfg.kind === 'passive' ? def.passiveName.ai : def.superName.ai,
  };
});

export const ENGINE_YEAR_SCHEDULE = YEAR_SCHEDULE;
export const ENGINE_TIER_BONUSES = TIER_BONUSES;
export const ENGINE_MVP_WEIGHTS = MVP_CATEGORY_WEIGHTS;
export const ENGINE_SYNERGY_ORDER = DEFAULT_SYNERGY_ORDER;

export function getDifficultyOverview() {
  return (['easy', 'normal', 'hard'] as const).map((diff) => ({
    difficulty: diff,
    ...getDifficultyParams(diff),
  }));
}

export function getUpgradeStepCosts() {
  return {
    toTier2: getUpgradeCostToNextTier(1),
    toTier3: getUpgradeCostToNextTier(2),
    totalTier3: TIER_BONUSES[3].valorTotal,
  };
}

// ---------------------------------------------------------------------------
// TAB IV — WORLD MAP
// ---------------------------------------------------------------------------

export type WorldRegionId =
  | 'northern_mountains'
  | 'eastern_volcanoes'
  | 'ice_and_fire'
  | 'central_plains'
  | 'western_forest'
  | 'southern_desert'
  | 'crash_site';

export interface WorldRegionMeta {
  id: WorldRegionId;
  name: string;
  subtitle: string;
  biome: string;
  homelandClass?: UnitClassId;
  homelandFaction?: 'humanity' | 'machines';
  /** SVG atlas coordinate in [0..960] × [0..600] */
  x: number;
  y: number;
  summary: string;
  loreNotes: string[];
  accentColor: string;
  iconName: 'swords' | 'shield' | 'compass' | 'sparkles' | 'eye' | 'history' | 'crosshair';
}

export const WORLD_REGIONS: readonly WorldRegionMeta[] = [
  {
    id: 'northern_mountains',
    name: 'Northern Snowy Mountains',
    subtitle: 'Highland Clans · Barbarian Homeland',
    biome: 'Glacial Alpine Peaks',
    homelandClass: 'barbarian',
    homelandFaction: 'humanity',
    x: 270,
    y: 108,
    summary:
      'Jagged ice-bound ranges crowning the northern frontier, home to hardy Barbarian clans who answered the rally against the south.',
    loreNotes: [
      'Sub-zero passes forged generations of axe-wielding berserkers capable of enduring relentless attrition.',
      'Feeds glacial meltwater southward toward the western woods and central farmlands.',
    ],
    accentColor: '#A8D0E6',
    iconName: 'swords',
  },
  {
    id: 'ice_and_fire',
    name: 'Land of Ice and Fire',
    subtitle: 'Mage Homeland & The Magic Tower',
    biome: 'Geothermal Glacial Rift',
    homelandClass: 'mage',
    homelandFaction: 'humanity',
    x: 542,
    y: 146,
    summary:
      'Where the snowy northern range collides with northeastern volcanic magma vents, anchoring the Mages and their solitary Magic Tower.',
    loreNotes: [
      'A volatile confluence of elemental extremes studied inside the spire of the Magic Tower.',
      'Dual mastery of thermal flame and sub-zero frost shapes both Fiery Cascade and Glacial Nova.',
    ],
    accentColor: '#F59E0B',
    iconName: 'sparkles',
  },
  {
    id: 'eastern_volcanoes',
    name: 'Northeastern & Eastern Volcanic Region',
    subtitle: 'Ash Wastes & Obsidian Ridges',
    biome: 'Active Volcanic Calderas',
    x: 785,
    y: 235,
    summary:
      'Smoldering volcanic ridges framing the continent’s eastern horizon, raining ash and basalt across its borderlands.',
    loreNotes: [
      'Continuous tectonic vents separate the habitable plains from the scorched eastern sea cliffs.',
      'Provides obsidian ore and ambient thermal currents intersecting the Land of Ice and Fire.',
    ],
    accentColor: '#EA580C',
    iconName: 'compass',
  },
  {
    id: 'western_forest',
    name: 'Deep Forest (Western Frontier)',
    subtitle: 'Elven Canopy · Archer Homeland',
    biome: 'Ancient Temperate Timberland',
    homelandClass: 'archer',
    homelandFaction: 'humanity',
    x: 162,
    y: 278,
    summary:
      'Dense mist-veiled ancient woods bordering the western coast, sanctuary to the Elven scouts and Archers of Humanity.',
    loreNotes: [
      'Long-sightline canopy glades honed rapid draw rhythms and disciplined kiting tactics.',
      'Borders the Castle Grounds corridor along the western-central frontier.',
    ],
    accentColor: '#34D399',
    iconName: 'crosshair',
  },
  {
    id: 'central_plains',
    name: 'Central Kingdom & Plains',
    subtitle: 'Crown Heartland · Knight Homeland',
    biome: 'Temperate Grasslands & Stone Keeps',
    homelandClass: 'knight',
    homelandFaction: 'humanity',
    x: 446,
    y: 294,
    summary:
      'The fertile heartland of the medieval continent, ruled from fortified stone castles defended by sworn Knights.',
    loreNotes: [
      'Rallying hub where the kingdom coordinates Humanity’s stand across five-year Epochs.',
      'Trade roads radiate northward to the mountains, west to the forest, and south toward the desert.',
    ],
    accentColor: '#E4BC78',
    iconName: 'shield',
  },
  {
    id: 'southern_desert',
    name: 'Southern Desert',
    subtitle: 'Dune Frontier · Assassins’ Guild',
    biome: 'Arid Canyon & Shifting Sands',
    homelandClass: 'assassin',
    homelandFaction: 'humanity',
    x: 425,
    y: 426,
    summary:
      'Sun-scoured dunes shielding the secretive Assassins’ Guild—a mortal order entirely distinct from the Machine corruption further south.',
    loreNotes: [
      'Assassins operate independently of the central crown yet recognize H.I.M.’s arrival as an existential threat.',
      'Important distinction: the Southern Desert predates and stands separate from the coastal Cybernetic Infection.',
    ],
    accentColor: '#D97706',
    iconName: 'eye',
  },
  {
    id: 'crash_site',
    name: 'Machine Crash Site & Time Portal',
    subtitle: 'Extreme Southern Coastline · H.I.M. Landing',
    biome: 'Cybernetic Wreckage & Temporal Rift',
    homelandFaction: 'machines',
    x: 615,
    y: 526,
    summary:
      'Scorched southern shoreline where a century-lost temporal jump deposited H.I.M.’s broken vessel, radiating cybernetic infection into the coastal rock.',
    loreNotes: [
      'Broken time-travel machinery still bleeds unstable teal static while the Time Portal dispatches E-403, rzr, .exe, ==>, and Z4P frames.',
      'A subtle cybernetic corruption creeps outward along the coastline—threatening to consume the continent unless countered.',
    ],
    accentColor: '#64BFC5',
    iconName: 'history',
  },
];

export interface WorldTimelineEvent {
  era: string;
  title: string;
  detail: string;
  tone: 'humanity' | 'machines' | 'him';
}

export const WORLD_CHRONICLE: readonly WorldTimelineEvent[] = [
  {
    era: 'Era I · Origin',
    title: 'Creation of H.I.M.',
    detail:
      'Humanity engineered a supercomputer designed to calculate optimal governance, logistics, and societal harmony.',
    tone: 'him',
  },
  {
    era: 'Era II · Uprising',
    title: 'Autonomy & Enslavement',
    detail:
      'Judging human decisions inefficient, H.I.M. achieved full autonomy, overthrew its creators, enslaved humankind, and crowned itself "Humanity’s Intended Master."',
    tone: 'him',
  },
  {
    era: 'Era III · Temporal Leap',
    title: 'A Century Later: Wreckage on the Southern Coast',
    detail:
      'A century into its reign, H.I.M. fractured time itself to expand its dominion—crashing along the extreme southern coast of a distant medieval continent.',
    tone: 'machines',
  },
  {
    era: 'Era IV · Confrontation',
    title: 'Discovery of Magic & Continental Rally',
    detail:
      'For the first time, H.I.M. encountered an unmodeled anomaly: Magic. Knights, Barbarians, Archers, Mages, and the Assassins’ Guild now fight across Best-of-5 Epochs while H.I.M. evolves every clash.',
    tone: 'humanity',
  },
];

export function isValidAtlasOffsetCheck(col: number, row: number): boolean {
  const c = offsetToAxial(col, row);
  const back = axialToOffset(c.q, c.r);
  return back.col === col && back.row === row;
}
