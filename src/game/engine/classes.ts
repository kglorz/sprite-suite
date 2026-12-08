import { ClassPSOProfile, PSOWeights, PlacedUnit, ShapeType, Team, Tier, UnitClassId } from './types';

type FactionText = Record<'player' | 'ai', string>;

export interface ClassDefinition {
  id: UnitClassId;
  playerName: string;
  aiName: string;
  role: string;
  initial: string;
  shape: ShapeType;
  sizeScale: number;
  space: number;
  hp: number;
  atk: number;
  def: number;
  atkSpeed: number;
  moveSpeed: number;
  range: number;
  critRate: number;
  energyCost: number;
  isTankOrBruiser: boolean;
  tags: readonly SynergyTag[];
  basicAttackName: FactionText;
  basicAttackDescription: FactionText;
  passiveName: FactionText;
  passiveShort: FactionText;
  passiveTier1: FactionText;
  passiveTier2: FactionText;
  superName: FactionText;
  superShort: FactionText;
  superTier1: FactionText;
  superTier3: FactionText;
}

export type SynergyTag = 'vanguard' | 'dominion' | 'skirmisher' | 'precision' | 'artillery';
export const COMBAT_RULES_VERSION = 7;

export {
  ABILITY_CAST_CONFIGS,
  getAbilityCastConfig,
  getClassAbilityCastConfig,
  getClassAbilityCastId,
  msToCastTicks,
  resolveCastPhase,
} from './casting';
export type {
  AbilityCastConfig,
  AbilityCastId,
  AbilityCastKind,
  AbilityCastPhase,
} from './casting';

export const UNIT_CLASS_IDS: UnitClassId[] = [
  'knight',
  'barbarian',
  'assassin',
  'archer',
  'mage',
];

export const TIER_BONUSES: Record<Tier, { valorTotal: number; multiplier: number; label: { player: string; ai: string } }> = {
  1: { valorTotal: 0, multiplier: 1, label: { player: 'Novice', ai: 'Gen 1' } },
  2: { valorTotal: 2, multiplier: 1.1, label: { player: 'Veteran', ai: 'Gen 2' } },
  3: { valorTotal: 5, multiplier: 1.32, label: { player: 'Master', ai: 'Gen 3' } },
};

export const CLASS_BALANCE = {
  knightProvocationEveryAttacks: 7,
  knightProvocationRadiusT1: 1,
  knightProvocationRadiusT2: 2,
  knightProvocationDurationT1Sec: 1,
  knightProvocationDurationT2Sec: 1.5,
  knightShieldPctT1: 0.2,
  knightShieldPctT3: 0.3,
  knightAllyShieldPctT3: 0.2,
  knightShieldDurationSec: 5,
  barbarianFrenzyAtkPctT1: 0.2,
  barbarianFrenzyAtkPctT2: 0.3,
  barbarianFrenzySpeedPctT1: 0.2,
  barbarianFrenzySpeedPctT2: 0.35,
  barbarianFrenzyMovePctT1: 0.25,
  barbarianFrenzyMovePctT2: 0.5,
  barbarianFrenzyDurationSec: 7,
  barbarianFrenzyHpThreshold: 0.5,
  barbarianHealEveryAttacks: 3,
  barbarianHealPctMaxHp: 0.05,
  barbarianSuperRawT1: 30,
  barbarianSuperRawT3: 42,
  barbarianSuperIgnoreDefT3: 3,
  barbarianStunSec: 1.5,
  assassinStealthSec: 1.0,
  assassinAmbushMultiplier: 1.3,
  assassinSuperRadiusT1: 4,
  assassinSuperRadiusT3: 5,
  assassinSuperRawT1: 20,
  assassinSuperRawT3: 18,
  assassinSuperMaxClones: 3,
  assassinSuperMissingHpPct: 0.1,
  assassinSuperIgnoreDefT3: 3,
  archerRampIntervalT1: 3,
  archerRampIntervalT2: 2,
  archerRampMaxStacksT1: 3,
  archerRampMaxStacksT2: 5,
  archerRampPctPerStack: 0.15,
  archerSuperRawT1: 21,
  archerSuperRawT3: 18,
  archerSuperProjectilesT1: 3,
  archerSuperProjectilesT3: 5,
  archerSuperMaxHitsPerEnemy: 3,
  archerSuperIgnoreDefT3: 2,
  archerSuperRange: 6,
  mageSplashPctT1: 0.3,
  mageSplashPctT2: 0.5,
  mageSuperRawT1: 30,
  mageSuperRawT3: 36,
  mageSuperFreezeSecT1: 1.5,
  mageSuperFreezeSecT3: 2,
  mageSuperShatterBonus: 11,
  mageFrostFieldSec: 4,
  mageFrostAttackSlowPct: 0.3,
  mageFrostMoveSlowPct: 0.5,
  vanguardManaHpThresholdT2: 10,
  vanguardManaHpThresholdT3: 8,
  dominionDurationPctT2: 0.15,
  dominionDurationPctT3: 0.25,
  maxHardCcSec: 2.5,
  overclockIntervalSec: 2.0,
  maxBattleSec: 30.0,
  suddenDeathDamagePerTick: 3,
  tickMs: 50,
  moveIntervalMs: 500,
  superWaitFallbackSec: 3.0,
} as const;

const b = CLASS_BALANCE;
const pct = (value: number) => Math.round(value * 100);
const sameText = (text: string) => ({ player: text, ai: text });

export const MAGE_STATUS = {
  immobilized: { player: 'Frozen', ai: 'Paralyzed' },
  secondaryHit: { player: 'Ice Shatter', ai: 'Aftershock' },
  field: { player: 'Frost Field', ai: 'Static Field' },
} as const;

export function getArcherRamp(tier: Tier) {
  return tier === 1
    ? { interval: b.archerRampIntervalT1, maxStacks: b.archerRampMaxStacksT1 }
    : { interval: b.archerRampIntervalT2, maxStacks: b.archerRampMaxStacksT2 };
}

export function getArcherSuper(tier: Tier) {
  return tier === 3
    ? { projectileCount: b.archerSuperProjectilesT3, rawDamage: b.archerSuperRawT3, ignoreDef: b.archerSuperIgnoreDefT3 }
    : { projectileCount: b.archerSuperProjectilesT1, rawDamage: b.archerSuperRawT1, ignoreDef: 0 };
}

function archerRampDescription(tier: Tier) {
  const { interval, maxStacks } = getArcherRamp(tier);
  return `Every ${interval} successful basic attacks grant a stack for the rest of normal combat. Each grants +${pct(b.archerRampPctPerStack)}% additive attack speed, up to ${maxStacks} stacks (+${pct(maxStacks * b.archerRampPctPerStack)}%).`;
}

function archerSuperDescription(tier: Tier, projectile: string) {
  const { projectileCount, rawDamage, ignoreDef } = getArcherSuper(tier);
  return `Fires ${projectileCount} piercing ${projectile} for ${rawDamage} raw damage each, up to ${b.archerSuperRange} hexes and ${b.archerSuperMaxHitsPerEnemy} hits per enemy. DEF penetration: ${ignoreDef}.`;
}

function mageSuperUpgrade(team: 'player' | 'ai') {
  return `Deals ${b.mageSuperRawT3} raw damage and leaves targets ${MAGE_STATUS.immobilized[team].toLowerCase()} for ${b.mageSuperFreezeSecT3} seconds. ${MAGE_STATUS.secondaryHit[team]} deals ${b.mageSuperShatterBonus} raw damage when control ends. ${MAGE_STATUS.field[team]} lasts ${b.mageFrostFieldSec} seconds and slows attack speed by ${pct(b.mageFrostAttackSlowPct)}% and movement by ${pct(b.mageFrostMoveSlowPct)}%.`;
}

function frenzyDescription() {
  return `Once per battle below ${pct(b.barbarianFrenzyHpThreshold)}% HP, gains +${pct(b.barbarianFrenzyAtkPctT1)}% ATK, +${pct(b.barbarianFrenzySpeedPctT1)}% attack speed, and +${pct(b.barbarianFrenzyMovePctT1)}% movement speed for ${b.barbarianFrenzyDurationSec} seconds. Heals ${pct(b.barbarianHealPctMaxHp)}% max HP every ${b.barbarianHealEveryAttacks} basic attacks.`;
}

export const CLASS_DEFS: Record<UnitClassId, ClassDefinition> = {
  knight: {
    id: 'knight',
    playerName: 'Knight',
    aiName: 'E-403',
    role: 'Main Tank',
    initial: 'K',
    shape: 'square',
    sizeScale: 1.0,
    space: 1,
    hp: 227,
    atk: 11,
    def: 7,
    atkSpeed: 0.8,
    moveSpeed: 2,
    range: 1,
    critRate: 0.05,
    energyCost: 5,
    isTankOrBruiser: true,
    tags: ['vanguard', 'dominion'],
    basicAttackName: { player: 'Sword Strike', ai: 'Steel Strike' },
    basicAttackDescription: { player: 'Strikes with a sword.', ai: 'Strikes with a mechanical melee weapon.' },
    passiveName: { player: 'Iron Resolve', ai: 'Aggro Protocol' },
    passiveShort: {
      player: 'Taunts nearby foes every 7 hits taken.',
      ai: 'Redirects nearby foes every 7 hits taken.',
    },
    passiveTier1: {
      player: `Provokes enemies within ${b.knightProvocationRadiusT1} hex for ${b.knightProvocationDurationT1Sec} second after every ${b.knightProvocationEveryAttacks} incoming attacks.`,
      ai: `Redirects enemies within ${b.knightProvocationRadiusT1} hex for ${b.knightProvocationDurationT1Sec} second after every ${b.knightProvocationEveryAttacks} incoming attacks.`,
    },
    passiveTier2: sameText(`Taunt radius increases to ${b.knightProvocationRadiusT2} hexes and duration to ${b.knightProvocationDurationT2Sec} seconds.`),
    superName: { player: 'Aegis Bastion', ai: 'Code: Block' },
    superShort: {
      player: 'Raises a 20% max HP barrier (30% + allies at Master).',
      ai: 'Activates a 20% max HP shield (30% + allies at Gen 3).',
    },
    superTier1: {
      player: `Raises a barrier worth ${pct(b.knightShieldPctT1)}% of max HP for ${b.knightShieldDurationSec} seconds.`,
      ai: `Activates an energy shield worth ${pct(b.knightShieldPctT1)}% of max HP for ${b.knightShieldDurationSec} seconds.`,
    },
    superTier3: sameText(`Shields adjacent allies for ${pct(b.knightAllyShieldPctT3)}% of their max HP and increases the self-shield to ${pct(b.knightShieldPctT3)}%.`),
  },
  barbarian: {
    id: 'barbarian',
    playerName: 'Barbarian',
    aiName: 'rzr',
    role: 'Bruiser',
    initial: 'B',
    shape: 'pentagon',
    sizeScale: 0.88,
    space: 1,
    hp: 180,
    atk: 14,
    def: 4,
    atkSpeed: 1.0,
    moveSpeed: 2,
    range: 1,
    critRate: 0.15,
    energyCost: 5,
    isTankOrBruiser: true,
    tags: ['vanguard', 'skirmisher'],
    basicAttackName: { player: 'Savage Chop', ai: 'Razor Cleave' },
    basicAttackDescription: { player: 'Chops with a heavy axe.', ai: 'Cuts with mechanical saw blades.' },
    passiveName: { player: 'Bloodrage', ai: 'Redline' },
    passiveShort: {
      player: 'Gains frenzy below 50% HP; heals every 3rd hit.',
      ai: 'Enters Redline below 50% HP; repairs every 3rd hit.',
    },
    passiveTier1: {
      player: `Enters a martial frenzy. ${frenzyDescription()}`,
      ai: `Pushes its systems beyond operating limits. ${frenzyDescription()}`,
    },
    passiveTier2: sameText(`Bonuses increase to +${pct(b.barbarianFrenzyAtkPctT2)}% ATK, +${pct(b.barbarianFrenzySpeedPctT2)}% attack speed, and +${pct(b.barbarianFrenzyMovePctT2)}% movement speed.`),
    superName: { player: 'Whirlwind Cleave', ai: 'Searing Saws' },
    superShort: {
      player: 'Cleaves all adjacent hexes; knocks back at Master.',
      ai: 'Sweeps adjacent hexes; knocks back at Gen 3.',
    },
    superTier1: {
      player: `Sweeps its axe through all 6 adjacent hexes for ${b.barbarianSuperRawT1} raw damage.`,
      ai: `Sweeps its rotating saws through all 6 adjacent hexes for ${b.barbarianSuperRawT1} raw damage.`,
    },
    superTier3: sameText(`Deals ${b.barbarianSuperRawT3} raw damage, penetrates ${b.barbarianSuperIgnoreDefT3} DEF, and knocks hit enemies back 1 hex. Collisions stun for ${b.barbarianStunSec} seconds.`),
  },
  assassin: {
    id: 'assassin',
    playerName: 'Assassin',
    aiName: '.exe',
    role: 'Burst Diver',
    initial: 'As',
    shape: 'triangle',
    sizeScale: 0.72,
    space: 1,
    hp: 120,
    atk: 16,
    def: 2,
    atkSpeed: 1.5,
    moveSpeed: 2,
    range: 1,
    critRate: 0.25,
    energyCost: 4,
    isTankOrBruiser: false,
    tags: ['skirmisher', 'precision'],
    basicAttackName: { player: 'Dagger Strike', ai: 'Ghastly Grasp' },
    basicAttackDescription: { player: 'Strikes with a dagger.', ai: 'Strikes with mechanical claws.' },
    passiveName: { player: 'Shadow Veil', ai: 'Cloak Protocol' },
    passiveShort: {
      player: 'Starts invisible; kills grant brief stealth.',
      ai: 'Opens cloaked; kills grant brief stealth.',
    },
    passiveTier1: sameText('Starts each battle invisible for 1 second. Basic attacks and Supers do not break opening invisibility. Each basic attack or Super kill starts or refreshes a separate 1-second invisibility that breaks on the next basic attack or Super. Enemies cannot target invisible Assassins directly. Area damage and crowd control still apply.'),
    passiveTier2: sameText(`Both invisibility timers last ${2 * b.assassinStealthSec} seconds. Each activation grants a single +${pct(b.assassinAmbushMultiplier - 1)}% damage bonus for the next basic attack. A new activation refreshes any unused bonus.`),
    superName: { player: 'Shadow Slash', ai: 'Phantom Execution' },
    superShort: {
      player: 'Blinks to farthest foe for missing-HP burst.',
      ai: 'Teleports to farthest foe for execute burst.',
    },
    superTier1: {
      player: `Blinks through shadows to the farthest reachable enemy within ${b.assassinSuperRadiusT1} hexes and deals ${b.assassinSuperRawT1} raw damage plus ${pct(b.assassinSuperMissingHpPct)}% of its missing HP.`,
      ai: `Teleports to execute the farthest reachable enemy within ${b.assassinSuperRadiusT1} hexes and deals ${b.assassinSuperRawT1} raw damage plus ${pct(b.assassinSuperMissingHpPct)}% of its missing HP.`,
    },
    superTier3: sameText(`Up to ${b.assassinSuperMaxClones} clones blink next to the furthest eligible enemies within ${b.assassinSuperRadiusT3} hexes. Each strikes for ${b.assassinSuperRawT3} raw damage plus ${pct(b.assassinSuperMissingHpPct)}% of missing HP and ignores ${b.assassinSuperIgnoreDefT3} DEF. The caster stays where the clone that removed the most HP landed. One or more kills grant invisibility and refund 1 Mana total.`),
  },
  archer: {
    id: 'archer',
    playerName: 'Archer',
    aiName: '==>',
    role: 'Line DPS',
    initial: 'Ar',
    shape: 'circle',
    sizeScale: 0.72,
    space: 1,
    hp: 114,
    atk: 10,
    def: 2,
    atkSpeed: 1.3,
    moveSpeed: 1,
    range: 4,
    critRate: 0.2,
    energyCost: 6,
    isTankOrBruiser: false,
    tags: ['precision', 'artillery'],
    basicAttackName: { player: 'Swift Shot', ai: 'Pulse Shot' },
    basicAttackDescription: { player: 'Fires an arrow.', ai: 'Fires an energy pulse.' },
    passiveName: { player: 'Rapid Rhythm', ai: 'Accelerated Cycle' },
    passiveShort: {
      player: 'Attacks ramp attack speed up to +45% (+75% Veteran+).',
      ai: 'Attacks ramp cycle speed up to +45% (+75% Gen 2+).',
    },
    passiveTier1: sameText(archerRampDescription(1)),
    passiveTier2: sameText(archerRampDescription(2)),
    superName: { player: 'Piercing Barrage', ai: 'Rail Barrage' },
    superShort: {
      player: 'Fires piercing arrows across up to 6 hexes.',
      ai: 'Fires piercing energy bolts up to 6 hexes.',
    },
    superTier1: { player: archerSuperDescription(1, 'arrows'), ai: archerSuperDescription(1, 'energy bolts') },
    superTier3: { player: archerSuperDescription(3, 'arrows'), ai: archerSuperDescription(3, 'energy bolts') },
  },
  mage: {
    id: 'mage',
    playerName: 'Mage',
    aiName: 'Z4P',
    role: 'AoE Control',
    initial: 'M',
    shape: 'hexagon',
    sizeScale: 0.82,
    space: 1,
    hp: 126,
    atk: 14,
    def: 2,
    atkSpeed: 0.9,
    moveSpeed: 1,
    range: 3,
    critRate: 0.1,
    energyCost: 7,
    isTankOrBruiser: false,
    tags: ['artillery', 'dominion'],
    basicAttackName: { player: 'Firebolt', ai: 'Twin Discharge' },
    basicAttackDescription: { player: 'Launches a fire projectile.', ai: 'Both drones fire lightning at the same target as one basic attack.' },
    passiveName: { player: 'Fiery Cascade', ai: 'Chain Surge' },
    passiveShort: {
      player: 'Basic attacks splash fire to rear-adjacent hexes.',
      ai: 'Basic attacks arc lightning to rear-adjacent hexes.',
    },
    passiveTier1: {
      player: `Basic attacks spread fire to the two rear-adjacent hexes for ${pct(b.mageSplashPctT1)}% ATK.`,
      ai: `Basic attacks arc lightning to the two rear-adjacent hexes for ${pct(b.mageSplashPctT1)}% ATK.`,
    },
    passiveTier2: sameText(`Splash increases to ${pct(b.mageSplashPctT2)}% ATK across the four adjacent far-side hexes.`),
    superName: { player: 'Glacial Nova', ai: 'Thunder Pillar' },
    superShort: {
      player: 'Blasts and freezes a 7-hex cluster.',
      ai: 'Drops a thunder pillar that paralyzes 7 hexes.',
    },
    superTier1: {
      player: `Detonates a freezing blast across a 7-hex cluster for ${b.mageSuperRawT1} raw damage. Targets are frozen for ${b.mageSuperFreezeSecT1} seconds.`,
      ai: `Both drones converge a lightning pillar on a 7-hex cluster for ${b.mageSuperRawT1} raw damage. Targets are paralyzed for ${b.mageSuperFreezeSecT1} seconds.`,
    },
    superTier3: { player: mageSuperUpgrade('player'), ai: mageSuperUpgrade('ai') },
  },
};

export function getTierDisplayName(tier: Tier, team: Team): string {
  return TIER_BONUSES[tier].label[team];
}

export function getUnitStatsForTier(classId: UnitClassId, tier: Tier) {
  const base = CLASS_DEFS[classId];
  const bonus = TIER_BONUSES[tier];
  return {
    space: base.space,
    hp: Math.round(base.hp * bonus.multiplier),
    atk: Math.round(base.atk * bonus.multiplier),
    def: Math.round(base.def * bonus.multiplier),
    atkSpeed: base.atkSpeed,
    moveSpeed: base.moveSpeed,
    range: base.range,
    critRate: base.critRate,
    energyCost: base.energyCost,
  };
}

export type TeamSynergyRanks = Partial<Record<SynergyTag, 2 | 3>>;
export type EligibleSynergyRank = 0 | 2 | 3;

export function computeTeamSynergyRanks(formation: readonly Pick<PlacedUnit, 'classId'>[]): TeamSynergyRanks {
  const counts: Partial<Record<SynergyTag, number>> = {};
  for (const unit of formation) {
    for (const tag of CLASS_DEFS[unit.classId].tags) {
      counts[tag] = (counts[tag] ?? 0) + 1;
    }
  }
  const ranks: TeamSynergyRanks = {};
  for (const tag of Object.keys(counts) as SynergyTag[]) {
    const count = counts[tag] ?? 0;
    if (count >= 3) ranks[tag] = 3;
    else if (count >= 2) ranks[tag] = 2;
  }
  return ranks;
}

export function isClassEligibleForSynergy(classId: UnitClassId, synergyId: SynergyTag): boolean {
  return CLASS_DEFS[classId].tags.includes(synergyId);
}

export function getEligibleSynergyRank(
  classId: UnitClassId,
  synergyId: SynergyTag,
  teamRanks: TeamSynergyRanks
): EligibleSynergyRank {
  if (!isClassEligibleForSynergy(classId, synergyId)) return 0;
  return teamRanks[synergyId] ?? 0;
}

export function getEligibleVanguardHpThreshold(
  classId: UnitClassId,
  teamRanks: TeamSynergyRanks
): number | null {
  const rank = getEligibleSynergyRank(classId, 'vanguard', teamRanks);
  if (rank === 3) return CLASS_BALANCE.vanguardManaHpThresholdT3;
  if (rank === 2) return CLASS_BALANCE.vanguardManaHpThresholdT2;
  return null;
}

export function getEligibleSkirmisherMoveBonus(
  classId: UnitClassId,
  teamRanks: TeamSynergyRanks
): number {
  const rank = getEligibleSynergyRank(classId, 'skirmisher', teamRanks);
  return rank === 3 ? 0.2 : rank === 2 ? 0.1 : 0;
}

export function getEligiblePrecisionCritBonus(
  classId: UnitClassId,
  teamRanks: TeamSynergyRanks
): number {
  const rank = getEligibleSynergyRank(classId, 'precision', teamRanks);
  return rank === 3 ? 0.1 : rank === 2 ? 0.05 : 0;
}

export function getEligibleArtilleryAtkSpeedBonus(
  classId: UnitClassId,
  teamRanks: TeamSynergyRanks
): number {
  const rank = getEligibleSynergyRank(classId, 'artillery', teamRanks);
  return rank === 3 ? 0.1 : rank === 2 ? 0.05 : 0;
}

export function getEligibleDominionCcBonus(
  classId: UnitClassId,
  teamRanks: TeamSynergyRanks
): number {
  const rank = getEligibleSynergyRank(classId, 'dominion', teamRanks);
  return rank === 3
    ? CLASS_BALANCE.dominionDurationPctT3
    : rank === 2
      ? CLASS_BALANCE.dominionDurationPctT2
      : 0;
}

export function computeDominionDurationSec(
  classId: UnitClassId,
  teamRanks: TeamSynergyRanks,
  baseDurationSec: number
): number {
  const bonus = getEligibleDominionCcBonus(classId, teamRanks);
  return Math.min(CLASS_BALANCE.maxHardCcSec, baseDurationSec * (1 + bonus));
}

export function getDefaultPSOWeights(): PSOWeights {
  return {
    w_allyProtection: 0.5,
    w_engagement: 0.5,
    p_shield: 0.5,
    w_cluster: 0.5,
    w_nearest: 0.5,
    p_cleave: 0.5,
    w_execute: 0.5,
    w_backline: 0.5,
    p_shadowSlash: 0.5,
    w_effectiveDamage: 0.5,
    d_kite: 0.5,
    p_volley: 0.5,
    w_splash: 0.5,
    p_freeze: 0.5,
  };
}

export function getDefaultPSOProfile(): ClassPSOProfile {
  return {
    schemaVersion: 2,
    knight: { w_allyProtection: 0.5, w_engagement: 0.5, p_shield: 0.5 },
    barbarian: { w_cluster: 0.5, w_nearest: 0.5, p_cleave: 0.5 },
    assassin: { w_execute: 0.5, w_backline: 0.5, p_shadowSlash: 0.5 },
    archer: { w_effectiveDamage: 0.5, d_kite: 0.5, p_volley: 0.5 },
    mage: { w_splash: 0.5, d_kite: 0.5, p_freeze: 0.5 },
  };
}

export function clonePSOProfile(profile: ClassPSOProfile): ClassPSOProfile {
  const defaults = getDefaultPSOProfile();
  const old = profile as ClassPSOProfile & Record<UnitClassId, PSOWeights>;
  const migrated = {} as ClassPSOProfile;
  for (const cls of UNIT_CLASS_IDS) {
    const current = old[cls] ?? ({} as PSOWeights);
    const legacy = current as PSOWeights;
    const fallback = defaults[cls];
    switch (cls) {
      case 'knight':
        migrated[cls] = {
          w_allyProtection: clampPreference(current.w_allyProtection ?? legacy.w_threat ?? fallback.w_allyProtection),
          w_engagement: clampPreference(current.w_engagement ?? legacy.w_nearest ?? fallback.w_engagement),
          p_shield: clampPreference(current.p_shield ?? legacy.p_super ?? fallback.p_shield),
        };
        break;
      case 'barbarian':
        migrated[cls] = {
          w_cluster: clampPreference(current.w_cluster ?? legacy.w_threat ?? fallback.w_cluster),
          w_nearest: clampPreference(current.w_nearest ?? fallback.w_nearest),
          p_cleave: clampPreference(current.p_cleave ?? legacy.p_super ?? fallback.p_cleave),
        };
        break;
      case 'assassin':
        migrated[cls] = {
          w_execute: clampPreference(current.w_execute ?? legacy.w_lowestHP ?? fallback.w_execute),
          w_backline: clampPreference(current.w_backline ?? legacy.w_nearest ?? fallback.w_backline),
          p_shadowSlash: clampPreference(current.p_shadowSlash ?? legacy.p_super ?? fallback.p_shadowSlash),
        };
        break;
      case 'archer':
        migrated[cls] = {
          w_effectiveDamage: clampPreference(current.w_effectiveDamage ?? legacy.w_threat ?? fallback.w_effectiveDamage),
          d_kite: clampPreference(current.d_kite ?? fallback.d_kite),
          p_volley: clampPreference(current.p_volley ?? legacy.p_super ?? fallback.p_volley),
        };
        break;
      case 'mage':
        migrated[cls] = {
          w_splash: clampPreference(current.w_splash ?? legacy.w_threat ?? fallback.w_splash),
          d_kite: clampPreference(current.d_kite ?? fallback.d_kite),
          p_freeze: clampPreference(current.p_freeze ?? legacy.p_super ?? fallback.p_freeze),
        };
        break;
    }
  }
  migrated.schemaVersion = 2;
  return migrated;
}

function clampPreference(value: number | undefined): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value! : 0.5));
}
