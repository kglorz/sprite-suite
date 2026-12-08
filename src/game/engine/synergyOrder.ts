import type { SynergyId, SynergyTier } from '../../engine/gameUiSynergy';
import { CLASS_DEFS } from './classes';
import type { PlacedUnit } from './types';

export const DEFAULT_SYNERGY_ORDER: readonly SynergyId[] = [
  'vanguard',
  'skirmisher',
  'precision',
  'artillery',
  'dominion',
];

export type SynergyLevel = 0 | 1 | 2;

export type SynergyCounts = Record<SynergyId, number>;

export interface SynergyTrackEntry {
  lv1Seq: number | null;
  lv2Seq: number | null;
}

export interface SynergyFormationTrack {
  nextSeq: number;
  entries: Record<SynergyId, SynergyTrackEntry>;
}

export interface SynergyTooltipMeta {
  id: SynergyId;
  name: string;
  contributors: string;
  lv1Effect: string;
  lv2Effect: string;
  eligibilityNote?: string;
}

export const SYNERGY_TOOLTIP_META: Record<SynergyId, SynergyTooltipMeta> = {
  vanguard: {
    id: 'vanguard',
    name: 'Vanguard',
    contributors: 'Knight · Barbarian / E-403 · rzr',
    lv1Effect: '2+ units: Eligible Knights, Barbarians, E-403 & rzr gain 1 Mana/Energy per 20 actual HP lost.',
    lv2Effect: '3+ units: Eligible Knights, Barbarians, E-403 & rzr gain 1 Mana/Energy per 16 actual HP lost.',
    eligibilityNote: 'Applies strictly to Knight, Barbarian, E-403, and rzr units belonging to the active faction.',
  },
  skirmisher: {
    id: 'skirmisher',
    name: 'Skirmisher',
    contributors: 'Barbarian · Assassin',
    lv1Effect: '2+ units: +10% movement speed for Barbarians & Assassins.',
    lv2Effect: '3+ units: +20% movement speed for Barbarians & Assassins.',
  },
  precision: {
    id: 'precision',
    name: 'Precision',
    contributors: 'Assassin · Archer',
    lv1Effect: '2+ units: +5% critical chance for Assassins & Archers.',
    lv2Effect: '3+ units: +10% critical chance for Assassins & Archers.',
  },
  artillery: {
    id: 'artillery',
    name: 'Artillery',
    contributors: 'Archer · Mage',
    lv1Effect: '2+ units: +5% attack speed for Archers & Mages.',
    lv2Effect: '3+ units: +10% attack speed for Archers & Mages.',
  },
  dominion: {
    id: 'dominion',
    name: 'Dominion',
    contributors: 'Mage · Knight',
    lv1Effect: '2+ units: +15% CC duration for Mages & Knights (max 2.5s).',
    lv2Effect: '3+ units: +25% CC duration for Mages & Knights (max 2.5s).',
  },
};

export function computeSynergyCounts(formation: readonly PlacedUnit[]): SynergyCounts {
  const counts: SynergyCounts = {
    vanguard: 0,
    skirmisher: 0,
    precision: 0,
    artillery: 0,
    dominion: 0,
  };
  for (const unit of formation) {
    for (const tag of CLASS_DEFS[unit.classId].tags) {
      counts[tag] += 1;
    }
  }
  return counts;
}

export function getSynergyLevel(count: number): SynergyLevel {
  if (count >= 3) return 2;
  if (count >= 2) return 1;
  return 0;
}

export function getSynergyTier(level: SynergyLevel): SynergyTier {
  if (level === 2) return 'lv2';
  if (level === 1) return 'lv1';
  return 'inactive';
}

export function createInitialSynergyTrack(): SynergyFormationTrack {
  return {
    nextSeq: 1,
    entries: {
      vanguard: { lv1Seq: null, lv2Seq: null },
      skirmisher: { lv1Seq: null, lv2Seq: null },
      precision: { lv1Seq: null, lv2Seq: null },
      artillery: { lv1Seq: null, lv2Seq: null },
      dominion: { lv1Seq: null, lv2Seq: null },
    },
  };
}

export function advanceSynergyTrack(
  prevTrack: SynergyFormationTrack,
  counts: SynergyCounts
): SynergyFormationTrack {
  let nextSeq = prevTrack.nextSeq;
  let changed = false;
  const nextEntries = { ...prevTrack.entries };

  for (const id of DEFAULT_SYNERGY_ORDER) {
    const level = getSynergyLevel(counts[id]);
    const prev = prevTrack.entries[id];
    let nextEntry = prev;

    if (level === 0) {
      if (prev.lv1Seq !== null || prev.lv2Seq !== null) {
        nextEntry = { lv1Seq: null, lv2Seq: null };
      }
    } else if (level === 1) {
      const lv1Seq = prev.lv1Seq ?? nextSeq++;
      if (lv1Seq !== prev.lv1Seq || prev.lv2Seq !== null) {
        nextEntry = { lv1Seq, lv2Seq: null };
      }
    } else {
      const lv1Seq = prev.lv1Seq ?? nextSeq++;
      const lv2Seq = prev.lv2Seq ?? nextSeq++;
      if (lv1Seq !== prev.lv1Seq || lv2Seq !== prev.lv2Seq) {
        nextEntry = { lv1Seq, lv2Seq };
      }
    }

    if (nextEntry !== prev) {
      changed = true;
      nextEntries[id] = nextEntry;
    }
  }

  if (!changed) return prevTrack;
  return {
    nextSeq,
    entries: nextEntries,
  };
}

export function getOrderedSynergies(
  counts: SynergyCounts,
  track: SynergyFormationTrack
): SynergyId[] {
  return [...DEFAULT_SYNERGY_ORDER].sort((a, b) => {
    const lvlA = getSynergyLevel(counts[a]);
    const lvlB = getSynergyLevel(counts[b]);
    if (lvlA !== lvlB) return lvlB - lvlA;

    if (lvlA === 2) {
      const diff = (track.entries[a].lv2Seq ?? 0) - (track.entries[b].lv2Seq ?? 0);
      if (diff !== 0) return diff;
    } else if (lvlA === 1) {
      const diff = (track.entries[a].lv1Seq ?? 0) - (track.entries[b].lv1Seq ?? 0);
      if (diff !== 0) return diff;
    }

    return DEFAULT_SYNERGY_ORDER.indexOf(a) - DEFAULT_SYNERGY_ORDER.indexOf(b);
  });
}
