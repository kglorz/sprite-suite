import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { getBenchSlots, UI_BENCH_H, UI_BENCH_W } from '../../engine/gameUiBench';
import { getDiscardStates } from '../../engine/gameUiDiscard';
import { getFactionEmblemVariants, UI_FAC_SHEET_H, UI_FAC_SHEET_W } from '../../engine/gameUiFactions';
import { GAME_UI_HIM_LOGO_VARIANTS, UI_HIM_SHEET_H, UI_HIM_SHEET_W } from '../../engine/gameUiHimLogo';
import { GAME_UI_ICONS, UI_ICON_SHEET_H, UI_ICON_SHEET_W } from '../../engine/gameUiIcons';
import { GAME_UI_SPLIT_LOGO_VARIANTS, UI_SPLIT_SHEET_H, UI_SPLIT_SHEET_W } from '../../engine/gameUiSplitLogo';
import { getSynergyIcons, UI_SYN_SHEET_H, UI_SYN_SHEET_W } from '../../engine/gameUiSynergy';
import { getArcherSuperBowTipOffset } from '../../engine/archerSprites';
import { BOARD_EFFECT_BLUEPRINT } from '../../engine/boardEffects';
import {
  buildFactionRoundNodesGrid,
  ROUND_NODES_H,
  ROUND_NODES_W,
} from '../../engine/gameUiRoundNodes';
import { ARENA_HEX_RADIUS, ARENA_UNIT_ANCHOR_Y, ARENA_UNIT_SPRITE_SCALE } from '../../engine/hexArenaBoard';
import { getStriderSuperMuzzleOffset } from '../../engine/striderSprites';
import { UNIT_ASSET_FOLDERS, type StaticImageMetadata } from '../../shared/assets/types';
import { mapStatusTagToIcon } from '../components/ApprovedAssetIcons';
import { battlefieldAtlasFrame, getBattlefieldTerrain, getBoardPixelBounds } from '../components/battlefieldArt';
import { computeBoardLayout } from '../components/battlefieldLayout';
import { CLASS_DEFS, UNIT_CLASS_IDS } from './classes';
import { axialToOffset, getAllHexes, getArcherBarrageRays, offsetToAxial } from './hex';

const ASSETS_ROOT = path.resolve(process.cwd(), 'src/assets');

function readManifest<T = Record<string, unknown>>(relPath: string): T {
  const full = path.join(ASSETS_ROOT, relPath);
  return JSON.parse(fs.readFileSync(full, 'utf8')) as T;
}

test('battlefield manifest atlases have valid frame geometry for all 10 approved sheets', () => {
  const manifest = readManifest<{ assets: Record<string, StaticImageMetadata & { file: string }> }>(
    'battlefield/manifest.json'
  );
  const expected = [
    'castle_grounds',
    'robot_crash_site',
    'ashen_clearing',
    'hex_overlays',
    'castle_keep_pieces',
    'robot_crash_pieces',
    'time_portal_dormant',
    'time_portal_active',
    'time_portal_activating',
    'time_portal_him_eyes',
  ];

  for (const key of expected) {
    const entry = manifest.assets[key];
    assert.ok(entry, `Missing battlefield manifest entry ${key}`);
    assert.ok(fs.existsSync(path.join(ASSETS_ROOT, 'battlefield', entry.file)), `Missing PNG ${entry.file}`);
    assert.ok(entry.atlas, `Missing atlas metadata for ${key}`);
    const { columns, rows } = entry.atlas;
    for (let cell = 0; cell < columns * rows; cell++) {
      const rect = battlefieldAtlasFrame(entry, cell);
      assert.ok(rect, `Null frame rect for ${key}[${cell}]`);
      assert.ok(rect.x >= 0 && rect.y >= 0);
      assert.ok(rect.x + rect.width <= entry.width, `${key}[${cell}] exceeds width`);
      assert.ok(rect.y + rect.height <= entry.height, `${key}[${cell}] exceeds height`);
    }
    assert.equal(battlefieldAtlasFrame(entry, columns * rows), null);
  }
});

test('all 70 battlefield hexes map to their biome ground atlas cleanly and preserve zone boundaries', () => {
  const hexes = getAllHexes();
  assert.equal(hexes.length, 70);
  for (const hex of hexes) {
    const { col } = axialToOffset(hex.q, hex.r);
    const { atlas, cell } = getBattlefieldTerrain(hex);
    if (col <= 2) assert.equal(atlas, 'castle_grounds');
    else if (col >= 7) assert.equal(atlas, 'robot_crash_site');
    else assert.equal(atlas, 'ashen_clearing');
    assert.ok(cell >= 0 && cell < 16);
  }

  const layout = computeBoardLayout(1000, 600);
  const bounds = getBoardPixelBounds(layout);
  assert.ok(bounds.boardLeft >= 0 && bounds.boardRight <= layout.width);
  assert.ok(bounds.boardTop >= 0 && bounds.boardBottom <= layout.height);
});

test('all Humanity and Machine portrait and sprite asset folders exist with exact folder mappings', () => {
  const expectedMachineFolders = {
    knight: 'E-403',
    barbarian: 'rzr',
    assassin: '.exe',
    archer: 'eq_eq_gt',
    mage: 'Z4P',
  };

  assert.equal(CLASS_DEFS.archer.aiName, '==>');
  assert.equal(UNIT_ASSET_FOLDERS.machines.archer.displayName, '==>');

  for (const classId of UNIT_CLASS_IDS) {
    for (const faction of ['humanity', 'machines'] as const) {
      const spec = UNIT_ASSET_FOLDERS[faction][classId];
      if (faction === 'machines') {
        assert.equal(spec.folderName, expectedMachineFolders[classId]);
      }
      for (const variant of ['icon', 'bust', 'full_body'] as const) {
        const portraitPath = path.join(ASSETS_ROOT, spec.relativeDir, 'portraits', `${variant}.png`);
        assert.ok(fs.existsSync(portraitPath), `Missing portrait: ${portraitPath}`);
      }
      for (const anim of ['idle', 'move', 'attack', 'hit', 'death', 'passive', 'super'] as const) {
        const spritePath = path.join(ASSETS_ROOT, spec.relativeDir, 'sprites', `${anim}.png`);
        assert.ok(fs.existsSync(spritePath), `Missing sprite: ${spritePath}`);
      }
    }
  }
});

test('approved branding, faction emblems, rank/status icons, and synergy sprite sheets stay within bounds', () => {
  const brandingManifest = readManifest<{ assets: Record<string, { file: string; width: number; height: number }> }>(
    'branding/manifest.json'
  );
  for (const [id, entry] of Object.entries(brandingManifest.assets)) {
    assert.ok(fs.existsSync(path.join(ASSETS_ROOT, 'branding', entry.file)), `Missing branding ${id}`);
  }
  assert.equal(brandingManifest.assets.title_logo.width, 280);
  assert.equal(brandingManifest.assets.title_logo.height, 112);

  for (const v of GAME_UI_SPLIT_LOGO_VARIANTS) {
    assert.ok(v.sheetX + v.width <= UI_SPLIT_SHEET_W && v.sheetY + v.height <= UI_SPLIT_SHEET_H);
  }
  for (const v of GAME_UI_HIM_LOGO_VARIANTS) {
    assert.ok(v.sheetX + v.width <= UI_HIM_SHEET_W && v.sheetY + v.height <= UI_HIM_SHEET_H);
  }
  for (const faction of ['arcane', 'void_eye'] as const) {
    for (const v of getFactionEmblemVariants(faction)) {
      assert.ok(v.sheetX + v.width <= UI_FAC_SHEET_W && v.sheetY + v.height <= UI_FAC_SHEET_H);
    }
  }
  for (const icon of GAME_UI_ICONS) {
    assert.ok(icon.sheetX + icon.width <= UI_ICON_SHEET_W && icon.sheetY + icon.height <= UI_ICON_SHEET_H);
  }
  for (const faction of ['humanity', 'machines'] as const) {
    for (const syn of getSynergyIcons(faction)) {
      assert.ok(syn.sheetX + syn.width <= UI_SYN_SHEET_W && syn.sheetY + syn.height <= UI_SYN_SHEET_H);
    }
  }
});

test('gameplay Mana requirements preserve transferred engine truth (5-5-4-6-7) and status mappings resolve', () => {
  assert.deepEqual(
    UNIT_CLASS_IDS.map((id) => CLASS_DEFS[id].energyCost),
    [5, 5, 4, 6, 7]
  );
  assert.equal(mapStatusTagToIcon('Shield 18 (4.0s)'), 'status_shield');
  assert.equal(mapStatusTagToIcon('Taunted (1.5s)'), 'status_taunt');
  assert.equal(mapStatusTagToIcon('Frozen (2.0s)'), 'status_frozen');
  assert.equal(mapStatusTagToIcon('Paralyzed (2.0s)'), 'status_electrified');
  assert.equal(mapStatusTagToIcon('Stunned (1.5s)'), 'status_stunned');
  assert.equal(mapStatusTagToIcon('Slowed -25% (1.0s)'), 'status_slowed');
  assert.equal(mapStatusTagToIcon('SPD +45%'), 'status_overdrive');
});

test('Sprite Studio Humanity camp bench and discard overlays align cleanly with game classes', () => {
  assert.equal(UI_BENCH_W, 216);
  assert.equal(UI_BENCH_H, 56);
  const activeSlots = getBenchSlots('humanity', 'active');
  const dimSlots = getBenchSlots('humanity', 'dim');
  assert.deepEqual(activeSlots.map((s) => s.id), ['knight', 'archer', 'mage', 'assassin', 'barbarian']);
  assert.deepEqual(dimSlots.map((s) => s.id), ['knight', 'archer', 'mage', 'assassin', 'barbarian']);
  assert.equal(activeSlots.length, UNIT_CLASS_IDS.length);
  for (const slot of activeSlots) {
    assert.ok(slot.stripX >= 0 && slot.stripX + slot.width <= UI_BENCH_W);
    assert.ok(slot.stripY >= 0 && slot.stripY + slot.height <= UI_BENCH_H);
  }
  assert.deepEqual(getDiscardStates('humanity').map((s) => s.state), ['normal', 'hover', 'refund']);
});

function gridHasHexColor(data: Uint8ClampedArray, hexStr: string): boolean {
  const n = parseInt(hexStr.replace('#', ''), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 0 && data[i] === r && data[i + 1] === g && data[i + 2] === b) {
      return true;
    }
  }
  return false;
}

test('round-win node pixel art renders gold sun-ray purple mana sockets for Humanity and spiked black red cores for Machines', () => {
  const hEmpty = buildFactionRoundNodesGrid('humanity', 0);
  const hWon3 = buildFactionRoundNodesGrid('humanity', 3);
  assert.equal(hEmpty.w, ROUND_NODES_W);
  assert.equal(hEmpty.h, ROUND_NODES_H);
  assert.ok(gridHasHexColor(hEmpty.data, '#E0B050'), 'Humanity node must have gold container');
  assert.ok(!gridHasHexColor(hEmpty.data, '#B8A0FF'), 'Humanity 0 wins must have no purple mana fill');
  assert.ok(gridHasHexColor(hWon3.data, '#B8A0FF'), 'Humanity 3 wins must fill with purple mana');

  const mEmpty = buildFactionRoundNodesGrid('machines', 0);
  const mWon3 = buildFactionRoundNodesGrid('machines', 3);
  assert.equal(mEmpty.w, ROUND_NODES_W);
  assert.equal(mEmpty.h, ROUND_NODES_H);
  assert.ok(gridHasHexColor(mEmpty.data, '#0E0D15'), 'Machines node must have black spiked container');
  assert.ok(!gridHasHexColor(mEmpty.data, '#FF2A3A'), 'Machines 0 wins must have no red fill');
  assert.ok(gridHasHexColor(mWon3.data, '#FF2A3A'), 'Machines 3 wins must fill with red');
});

test('Archer and ==> super 6-tile ray geometry and emitter offsets resolve for both T1 (3 rays) and T3 (5 rays)', () => {
  const origin = offsetToAxial(0, 3);
  const t1Rays = getArcherBarrageRays(origin, 0, undefined, 3);
  const t3Rays = getArcherBarrageRays(origin, 0, undefined, 5);
  assert.equal(t1Rays.length, 3);
  assert.equal(t3Rays.length, 5);

  const effSize = Math.round(ARENA_HEX_RADIUS * 5.3);
  const pxPerBp = effSize / BOARD_EFFECT_BLUEPRINT;
  for (const ray of [...t1Rays, ...t3Rays]) {
    const bpLen = (ray.length * ARENA_HEX_RADIUS) / pxPerBp;
    assert.ok(bpLen > 120, `6-tile super ray length in bp (${bpLen.toFixed(1)}) must span >= 120bp`);
  }

  const bowOff = getArcherSuperBowTipOffset('E', 7, ARENA_UNIT_SPRITE_SCALE, ARENA_UNIT_ANCHOR_Y);
  const striderOff = getStriderSuperMuzzleOffset('W', 6, ARENA_UNIT_SPRITE_SCALE, ARENA_UNIT_ANCHOR_Y);
  assert.ok(Number.isFinite(bowOff.dxPx) && Number.isFinite(bowOff.dyPx));
  assert.ok(Number.isFinite(striderOff.dxPx) && Number.isFinite(striderOff.dyPx));
  assert.ok(bowOff.dxPx > 0, 'East-facing Archer bow tip offset should extend rightward');
  assert.ok(striderOff.dxPx < 0, 'West-facing ==> railgun muzzle offset should extend leftward');
});
