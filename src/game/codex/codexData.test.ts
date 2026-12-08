import assert from 'node:assert/strict';
import test from 'node:test';
import { ABILITY_CAST_CONFIGS } from '../engine/casting';
import {
  CLASS_DEFS,
  getUnitStatsForTier,
  TIER_BONUSES,
  UNIT_CLASS_IDS,
} from '../engine/classes';
import { YEAR_SCHEDULE } from '../engine/economy';
import {
  CODEX_PRIMARY_TABS,
  ENGINE_ABILITY_CAST_ROWS,
  GLOSSARY_CATEGORIES,
  GLOSSARY_ENTRIES,
  MECHANICS_CHAPTERS,
  WORLD_CHRONICLE,
  WORLD_REGIONS,
  buildUnitHexDiagram,
  getUnitAvailableAnimations,
  getUnitTierBreakdown,
} from './codexData';

test('Codex primary navigation strictly contains exact 4 tabs', () => {
  assert.deepEqual(
    CODEX_PRIMARY_TABS.map((t) => t.id),
    ['units', 'glossary', 'mechanics', 'world']
  );
  assert.deepEqual(
    CODEX_PRIMARY_TABS.map((t) => t.label),
    ['Units', 'Glossary', 'Mechanics', 'World Map']
  );
});

test('All 10 faction-unit pairs return manifest animations matching actual metadata', () => {
  for (const team of ['player', 'ai'] as const) {
    for (const classId of UNIT_CLASS_IDS) {
      const anims = getUnitAvailableAnimations(team, classId);
      assert.ok(anims.length > 0, `${team}/${classId} should expose animations`);
      assert.ok(
        anims.some((a) => a.id === 'idle' || a.id === 'float'),
        `${team}/${classId} must have idle/float default loop`
      );
      for (const a of anims) {
        assert.ok(a.frameCount >= 1);
        assert.ok(a.fps >= 1);
      }
    }
  }

  // Verify specific manifest differences (.exe super 8 frames @ 8fps vs assassin super 12 @ 12fps)
  const exeSuper = getUnitAvailableAnimations('ai', 'assassin').find((a) => a.id === 'super');
  const assassinSuper = getUnitAvailableAnimations('player', 'assassin').find(
    (a) => a.id === 'super'
  );
  assert.ok(exeSuper && assassinSuper);
  assert.equal(exeSuper.frameCount, 8);
  assert.equal(exeSuper.fps, 8);
  assert.equal(assassinSuper.frameCount, 12);
  assert.equal(assassinSuper.fps, 12);
});

test('Unit tier breakdown matches authoritative engine stats across Tiers 1-3', () => {
  for (const team of ['player', 'ai'] as const) {
    for (const classId of UNIT_CLASS_IDS) {
      const breakdown = getUnitTierBreakdown(classId, team);
      assert.equal(breakdown.length, 3);
      for (const row of breakdown) {
        const expected = getUnitStatsForTier(classId, row.tier);
        assert.equal(row.stats.hp, expected.hp);
        assert.equal(row.stats.atk, expected.atk);
        assert.equal(row.stats.def, expected.def);
        assert.equal(row.stats.space, CLASS_DEFS[classId].space);
        assert.equal(row.valorTotal, TIER_BONUSES[row.tier].valorTotal);
      }
    }
  }
});

test('Unit hex diagrams derive valid coordinates for both passive and super', () => {
  for (const team of ['player', 'ai'] as const) {
    for (const classId of UNIT_CLASS_IDS) {
      for (const mode of ['passive', 'super'] as const) {
        for (const tier of [1, 2, 3] as const) {
          const diagram = buildUnitHexDiagram(classId, tier, mode, team);
          assert.ok(diagram.title.length > 0);
          assert.ok(diagram.caption.length > 0);
          assert.equal(typeof diagram.caster.q, 'number');
          assert.equal(typeof diagram.caster.r, 'number');
        }
      }
    }
  }
});

test('Glossary has exact 8 categories and valid cross-links', () => {
  assert.equal(GLOSSARY_CATEGORIES.length, 8);
  const categoryIds = new Set(GLOSSARY_CATEGORIES.map((c) => c.id));
  const termIds = new Set(GLOSSARY_ENTRIES.map((e) => e.id));

  for (const entry of GLOSSARY_ENTRIES) {
    assert.ok(categoryIds.has(entry.category), `Invalid category on ${entry.id}`);
    for (const rel of entry.relatedTerms ?? []) {
      assert.ok(termIds.has(rel), `Missing related term ${rel} referenced by ${entry.id}`);
    }
  }
});

test('Mechanics chapters cover exact 12 chapters and live casting/year tables', () => {
  assert.equal(MECHANICS_CHAPTERS.length, 12);
  assert.equal(ENGINE_ABILITY_CAST_ROWS.length, Object.values(ABILITY_CAST_CONFIGS).length);
  assert.equal(YEAR_SCHEDULE.length, 5);
});

test('World Map archive contains all 7 canon regions and 4 historical chronicle eras', () => {
  assert.equal(WORLD_REGIONS.length, 7);
  assert.equal(WORLD_CHRONICLE.length, 4);
});
