import assert from 'node:assert/strict';
import test from 'node:test';
import { assetManager, gameAssetAdapter, sliceSpriteFrame, UNIT_ASSET_FOLDERS } from '../../shared/assets';
import { getUnitAnimationCues } from '../components/battlePlayback';
import { CLASS_DEFS, UNIT_CLASS_IDS } from './classes';
import { hexDistance, offsetToAxial } from './hex';
import { runBattleSimulation } from './simulator';
import type { Team } from './types';

const TEAMS = ['player', 'ai'] as const;
const ANIMATIONS = ['idle', 'move', 'attack', 'hit', 'death', 'passive', 'super', 'lift', 'float', 'drop'] as const;

test('all faction portraits resolve from their mapped unit folders without faction fallbacks', () => {
  for (const team of TEAMS) {
    for (const classId of UNIT_CLASS_IDS) {
      const folder = gameAssetAdapter.getUnitFolderSpec(team, classId);
      for (const variant of ['icon', 'bust', 'full_body'] as const) {
        const portrait = assetManager.resolveUnitPortrait(team, classId, variant);
        assert.ok(portrait?.staticMetadata, `${team}/${classId}/${variant}`);
        assert.equal(portrait.relativePath, `${folder.relativeDir}/portraits/${variant}.png`);
        assert.equal(portrait.usedFallback, false);
      }
    }
  }
  assert.equal(UNIT_ASSET_FOLDERS.machines.archer.displayName, '==>');
  assert.equal(CLASS_DEFS.archer.aiName, '==>');
});

test('approved branding, codex, H.I.M. and interface assets resolve centrally', () => {
  const masthead = assetManager.resolver.resolveBranding('title_masthead');
  const machineEye = assetManager.resolver.resolveBranding('him_logo');
  const crashSite = assetManager.resolver.resolveStory('time_portal_crash_site');
  const uiIcons = assetManager.resolver.resolveUi('icons');
  const humanitySynergies = assetManager.resolver.resolveUi('synergy_humanity');
  const machineSynergies = assetManager.resolver.resolveUi('synergy_machines');
  const animatedEye = assetManager.resolver.resolveBattlefield('time_portal_him_eyes');

  assert.equal(masthead?.staticMetadata?.width, 1984);
  assert.equal(masthead?.staticMetadata?.height, 793);
  assert.equal(machineEye?.staticMetadata?.width, 112);
  assert.equal(crashSite?.staticMetadata?.width, 577);
  assert.equal(uiIcons?.staticMetadata?.width, 186);
  assert.equal(humanitySynergies?.staticMetadata?.width, 156);
  assert.equal(machineSynergies?.staticMetadata?.width, 156);
  assert.equal(animatedEye?.staticMetadata?.atlas?.columns, 8);
});

test('each combatant resolves its approved directional sheets and combat assets', () => {
  const folders = {
    player: ['knight', 'barbarian', 'assassin', 'archer', 'mage'],
    ai: ['E-403', 'rzr', '.exe', 'eq_eq_gt', 'Z4P'],
  };
  for (const team of TEAMS) {
    for (const [index, classId] of UNIT_CLASS_IDS.entries()) {
      const folder = gameAssetAdapter.getUnitFolderSpec(team, classId);
      assert.equal(folder.folderName, folders[team][index]);
      for (const animation of ANIMATIONS) {
        const asset = assetManager.resolveUnitSprite(team, classId, animation);
        assert.ok(asset?.metadata && !asset.usedFallback, `${team}/${classId}/${animation}`);
        assert.equal(asset.relativePath, `${folder.relativeDir}/sprites/${animation}.png`);
        const { metadata } = asset;
        const spec = gameAssetAdapter.getUnitAnimationSpec(team, classId, animation);
        assert.equal(spec.frameCount, metadata.framesPerDirection);
        assert.equal(spec.fps, metadata.fps);
        const last = sliceSpriteFrame({} as HTMLImageElement, metadata, 'NW', spec.frameCount - 1);
        assert.ok(last.sx + last.sw <= metadata.width && last.sy + last.sh <= metadata.height);
      }
      const assets = gameAssetAdapter.getAbilityMapping(team, classId);
      assert.equal(Boolean(assets.projectileId), CLASS_DEFS[classId].range > 1);
      if (assets.projectileId) {
        for (const stage of ['launch', 'flight', 'impact'] as const) {
          assert.ok(assetManager.resolver.resolveCombatProjectile(assets.projectileId, stage)?.metadata);
        }
      }
      for (const id of [...Object.values(assets.passiveEffectIds ?? {}), ...Object.values(assets.superEffectIds ?? {})]) {
        assert.ok(assetManager.resolver.resolveCombatEffect(id)?.metadata, id);
      }
    }
    const stacks = gameAssetAdapter.getUnitAnimationSpec(team, 'archer', 'passive').stackFrames;
    assert.deepEqual(stacks?.map(({ start }) => start), [0, 2, 4, 6]);
  }
  assert.equal(gameAssetAdapter.getUnitAnimationSpec('ai', 'assassin', 'super').frameCount, 8);
  assert.equal(gameAssetAdapter.getUnitAnimationSpec('player', 'assassin', 'super').frameCount, 12);
});

test('combat cues trace real attacks, casts, deaths, displacements, and fields for both factions', () => {
  const seen = new Set<string>();
  const formation = (prefix: string, col: number, rows: number[]) =>
    UNIT_CLASS_IDS.map((classId, i) => ({ id: `${prefix}${i}`, classId, tier: 3 as const, ...offsetToAxial(col, rows[i]) }));
  const west = formation('w', 2, [3, 2, 6, 5, 0]);
  const east = formation('e', 6, [0, 2, 1, 6, 5]);
  for (const seed of [1, 2, 6, 14, 17, 61]) {
    for (const [playerFormation, aiFormation] of [[west, east], [east, west]]) {
      const result = runBattleSimulation({ playerFormation, aiFormation, seed, isOverclock: true, recordSnapshots: true, recordLogs: true });
      for (const snapshot of result.snapshots!) {
        const prev = result.snapshots![snapshot.tick - 1];
        const cues = getUnitAnimationCues(snapshot);
        for (const cue of cues.values()) {
          seen.add(`${cue.team}:${cue.classId}:${cue.animation}`);
        }
        for (const effect of snapshot.effects.filter((fx) => fx.ttlTicks === fx.maxTtlTicks)) {
          const unit = snapshot.units.find(({ id }) => id === effect.sourceId);
          if (effect.animation === 'attack') {
            assert.ok(unit && prev);
            assert.equal(effect.type, unit.range > 1 ? 'projectile' : 'melee_swipe');
            const before = prev.units.find(({ id }) => id === unit.id)!;
            assert.equal(unit.attackCount, before.attackCount + 1);
          }
          if (effect.animation === 'death') assert.equal(unit?.alive, false);
          if (effect.type === 'knockback') {
            assert.ok(unit && effect.targetQ !== undefined && effect.targetR !== undefined);
            assert.equal(hexDistance(effect, { q: effect.targetQ, r: effect.targetR }), 1);
            seen.add(`knockback:${unit.team}`);
          }
          if (effect.type === 'flower_aoe' && effect.tier === 3) {
            assert.ok(snapshot.fields?.some(({ team, hexes }) =>
              team === effect.team && hexes.some(({ q, r }) => q === effect.q && r === effect.r)));
            seen.add(`field:${effect.team}`);
          }
        }
      }
    }
  }
  const requireCoverage = (team: Team) => {
    for (const classId of UNIT_CLASS_IDS) {
      for (const cue of ['attack', 'passive', 'super', 'death']) {
        assert.ok(seen.has(`${team}:${classId}:${cue}`), `${team}/${classId}/${cue}`);
      }
    }
    assert.ok(seen.has(`field:${team}`));
    assert.ok(seen.has(`knockback:${team}`));
  };
  TEAMS.forEach(requireCoverage);
});
