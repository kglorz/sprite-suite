/**
 * Procedural Connected 2.5D Battlefield Outer Terrain Engine
 *
 * Renders the compact, continuous non-hex outer landscape surrounding the 7×9 pointy-top hex arena
 * in unified 2.5D top-down perspective (no hexes outside the playable 7×9 grid, no units):
 *
 * - Compact North & South Borders hugging the 7×9 hex board closely (zero hex coverage)
 * - West Zone: Castle Keep courtyard, center sandstone cobble road leading from the East Gatehouse
 *   to row 3, plus olive-moss courtyard gardens with bushes, flowers, stone curbs, and tiny critters
 * - Center Zone: Ashen Clearing outer rim (#3A3A42 ash, pebbles, faint ember specks) bridging biomes
 * - East Zone: Robot Crash Site outer scorched plateau (#1F3A40–#2C5258) packed with machine-unit-inspired
 *   robot scraps lying around the ground (E-403 petals, RZR saw-discs & dormant sirens, Strider leg blades,
 *   Z4P copper coils, UFO/glass shards, cables, and hairline teal sparks)
 */

import { ASH_PAL } from './ashenClearingTiles';
import { ENV_PAL } from './environmentTiles';
import { KEEP_PAL } from './castleKeepPieces';
import { CRASH_PIECE_PAL } from './robotCrashPieces';
import { CRASH_PAL } from './robotCrashSiteTiles';
import { ColorRGBA, PixelGrid, hex } from './pixel';

export const BATTLEFIELD_ORIGIN_X = 96;
export const BATTLEFIELD_ORIGIN_Y = 63;
export const BATTLEFIELD_W = 616;
export const BATTLEFIELD_H = 350;
export const BATTLEFIELD_MIRROR_SUM = 623;

export type MapSideLayout = 'castle_west' | 'machines_west';

const PITCH_X = 36;
const PITCH_Y = 31;

function detHash(x: number, y: number, salt = 0): number {
  let n = Math.imul(x + 17, 374761393) ^ Math.imul(y + 31, 668265263) ^ Math.imul(salt + 1, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return (n ^ (n >>> 16)) >>> 0;
}

/** Draws a tiny flat olive-moss shrub / fern cluster */
function drawGardenBush(g: PixelGrid, cx: number, cy: number, radius = 4): void {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius - 1; dx <= radius + 1; dx++) {
      const dist = (dx / (radius + 1)) ** 2 + (dy / radius) ** 2;
      if (dist > 1.0) continue;
      let col: ColorRGBA = ENV_PAL.oliveDark;
      if (dy < 0 && dx <= 0) col = ENV_PAL.oliveTuft;
      else if (dy <= 1 && dist < 0.72) col = ENV_PAL.oliveLight;
      else if (dy >= radius - 1) col = ENV_PAL.oliveRimDark;
      g.set(cx + dx, cy + dy, col);
    }
  }
}

/** Draws a tiny wildflower patch in cream, lilac, gold, or bluebell */
function drawFlowerCluster(
  g: PixelGrid,
  x: number,
  y: number,
  variant: 'cream' | 'gold' | 'lilac' | 'blue'
): void {
  const petal =
    variant === 'gold'
      ? KEEP_PAL.goldHi
      : variant === 'lilac'
        ? ENV_PAL.flowerCenter
        : variant === 'blue'
          ? KEEP_PAL.blueLight
          : ENV_PAL.flowerPetal;
  const center =
    variant === 'gold'
      ? KEEP_PAL.torchFlame
      : variant === 'cream'
        ? ENV_PAL.flowerCenter
        : KEEP_PAL.goldMid;

  g.set(x, y, ENV_PAL.oliveDark);
  g.set(x - 1, y, petal);
  g.set(x + 1, y, petal);
  g.set(x, y - 1, petal);
  g.set(x, y + 1, ENV_PAL.oliveTuft);
  g.set(x, y, center);
}

/** Tiny static garden critters (NO combat units — ambient 2-4px pixel wildlife) */
function drawGardenFrog(g: PixelGrid, x: number, y: number): void {
  g.rect(x - 2, y + 1, 6, 3, KEEP_PAL.stoneMid);
  g.rect(x - 1, y + 3, 4, 1, KEEP_PAL.stoneShadow);
  g.rect(x, y, 3, 2, ENV_PAL.oliveTuft);
  g.set(x, y - 1, ENV_PAL.oliveLight);
  g.set(x + 2, y - 1, ENV_PAL.oliveLight);
  g.set(x + 1, y + 1, ENV_PAL.flowerPetal);
}

function drawGardenButterfly(g: PixelGrid, x: number, y: number, gold = true): void {
  const wing = gold ? KEEP_PAL.goldHi : KEEP_PAL.blueLight;
  const edge = gold ? KEEP_PAL.goldMid : KEEP_PAL.blueMid;
  g.set(x - 1, y, wing);
  g.set(x - 1, y + 1, edge);
  g.set(x + 1, y, wing);
  g.set(x + 1, y + 1, edge);
  g.set(x, y, KEEP_PAL.outline);
  g.set(x, y + 1, KEEP_PAL.outline);
}

function drawGardenSnail(g: PixelGrid, x: number, y: number): void {
  g.rect(x - 1, y + 1, 4, 1, ENV_PAL.flowerPetal);
  g.rect(x, y - 1, 2, 2, KEEP_PAL.stoneLight);
  g.set(x + 1, y, KEEP_PAL.woodMid);
}

function drawGardenSongbird(g: PixelGrid, x: number, y: number): void {
  g.set(x, y, KEEP_PAL.woodMid);
  g.set(x + 1, y, KEEP_PAL.stoneLight);
  g.set(x + 1, y - 1, ENV_PAL.flowerPetal);
  g.set(x + 2, y - 1, KEEP_PAL.goldHi);
  g.set(x, y + 1, KEEP_PAL.stoneShadow);
}

/** Ground Scrap 1: Fallen E-403 curved armored petal plate */
function drawScrapE403Petal(g: PixelGrid, x: number, y: number, flipped = false): void {
  g.rect(x, y + 4, 9, 2, CRASH_PIECE_PAL.scorchDark);
  g.rect(x, y, 8, 4, CRASH_PIECE_PAL.shellMid);
  g.rect(x, y, 6, 2, CRASH_PIECE_PAL.shellHi);
  g.rect(x + (flipped ? 4 : 1), y, 3, 1, CRASH_PIECE_PAL.shellRim);
  g.rect(x + (flipped ? 1 : 5), y + 2, 3, 2, CRASH_PIECE_PAL.shellDark);
  g.set(x + (flipped ? 5 : 2), y + 2, CRASH_PIECE_PAL.voidCore);
}

/** Ground Scrap 2: Snapped ==> Strider sawblade-steel spider-leg spur */
function drawScrapStriderBlade(g: PixelGrid, x: number, y: number, dir: 1 | -1 = 1): void {
  g.rect(x - 1, y + 3, 11, 2, CRASH_PIECE_PAL.scorchDark);
  for (let i = 0; i < 8; i++) {
    const px = dir === 1 ? x + i : x + 7 - i;
    const py = y + Math.floor(i * 0.45);
    g.set(px, py, i < 3 ? CRASH_PIECE_PAL.sawBright : CRASH_PIECE_PAL.sawSteel);
    g.set(px, py + 1, CRASH_PIECE_PAL.shellDark);
  }
  g.rect(dir === 1 ? x : x + 6, y, 3, 2, CRASH_PIECE_PAL.shellMid);
}

/** Ground Scrap 3: Half-buried RZR saw-tooth disc + optional cracked dormant red siren cap */
function drawScrapRzrDisc(g: PixelGrid, x: number, y: number, withSiren = false): void {
  g.rect(x - 1, y + 3, 11, 2, CRASH_PIECE_PAL.scorchDark);
  g.rect(x, y + 1, 9, 3, CRASH_PIECE_PAL.sawSteel);
  g.rect(x + 1, y, 7, 1, CRASH_PIECE_PAL.sawBright);
  g.set(x + 3, y, CRASH_PIECE_PAL.shellDark);
  g.set(x + 6, y, CRASH_PIECE_PAL.shellDark);
  g.rect(x + 3, y + 2, 3, 2, CRASH_PIECE_PAL.voidCore);
  if (withSiren) {
    g.rect(x + 10, y + 1, 4, 3, CRASH_PIECE_PAL.sirenDark);
    g.set(x + 10, y + 1, CRASH_PIECE_PAL.shellRim);
  }
}

/** Ground Scrap 4: Fallen Z4P copper-wound induction spool / drone shell */
function drawScrapZ4pSpool(g: PixelGrid, x: number, y: number, sparking = false): void {
  g.rect(x, y + 3, 8, 2, CRASH_PIECE_PAL.scorchDark);
  g.rect(x, y, 7, 3, CRASH_PIECE_PAL.shellLit);
  g.rect(x + 1, y, 2, 3, CRASH_PIECE_PAL.copperLit);
  g.rect(x + 4, y, 2, 3, CRASH_PIECE_PAL.copperMid);
  g.set(x, y, CRASH_PIECE_PAL.shellRim);
  if (sparking) {
    g.set(x + 7, y + 1, CRASH_PIECE_PAL.tealDim);
    g.set(x + 8, y + 1, CRASH_PIECE_PAL.tealGlow);
  }
}

/** Ground Scrap 5: Cracked UFO / .exe glass shard & scattered metallic bolts */
function drawScrapGlassAndBolts(g: PixelGrid, x: number, y: number): void {
  g.rect(x, y + 2, 6, 2, CRASH_PIECE_PAL.scorchDark);
  g.rect(x, y, 5, 2, CRASH_PIECE_PAL.shellMid);
  g.set(x + 1, y, CRASH_PIECE_PAL.tealDim);
  g.set(x + 2, y, CRASH_PIECE_PAL.tealGlow);
  g.set(x + 6, y + 2, CRASH_PIECE_PAL.sawBright);
  g.set(x - 2, y + 3, CRASH_PIECE_PAL.copperLit);
}

/** Ground Scrap 6: Frayed copper wiring & bolt cluster */
function drawScrapCopperCables(g: PixelGrid, x: number, y: number, len = 10): void {
  for (let i = 0; i < len; i++) {
    const yy = y + Math.round(Math.sin(i * 0.7));
    g.set(x + i, yy, i % 2 === 0 ? CRASH_PIECE_PAL.copperLit : CRASH_PIECE_PAL.copperMid);
    if (i % 3 === 0) g.set(x + i, yy + 1, CRASH_PIECE_PAL.scorchDark);
  }
}

/** Broken Unit Wreck 1: Cracked & half-buried E-403 petal-shell knight (dead T-visor, splayed petals) */
function drawBrokenE403Wreck(g: PixelGrid, x: number, y: number): void {
  // Ground contact scorch shadow
  g.rect(x + 1, y + 12, 20, 4, CRASH_PIECE_PAL.scorchDark);
  g.rect(x + 3, y + 14, 16, 2, CRASH_PIECE_PAL.tealGround);

  // Splayed open left & right detached armor petals resting in dark teal dirt
  g.rect(x, y + 9, 6, 4, CRASH_PIECE_PAL.shellMid);
  g.rect(x, y + 9, 4, 2, CRASH_PIECE_PAL.shellHi);
  g.rect(x + 16, y + 10, 6, 4, CRASH_PIECE_PAL.shellDark);
  g.rect(x + 17, y + 10, 3, 2, CRASH_PIECE_PAL.shellLit);

  // Tilted rounded orb shell body (E-403 silhouette)
  for (let dy = 0; dy < 12; dy++) {
    const hw = dy < 3 ? 4 + dy : dy > 9 ? 7 - (dy - 9) * 2 : 7;
    for (let dx = -hw; dx <= hw; dx++) {
      // Cracked open top-right crown wedge revealing dark #16142A core
      if (dy <= 4 && dx >= 2) {
        g.set(x + 11 + dx, y + dy + 1, CRASH_PIECE_PAL.voidCore);
        continue;
      }
      let col: ColorRGBA = CRASH_PIECE_PAL.shellLit;
      if (dy <= 2 && dx < 1) col = CRASH_PIECE_PAL.shellRim;
      else if (dy <= 5 && dx < 3) col = CRASH_PIECE_PAL.shellHi;
      else if (dx > 3 || dy >= 10) col = CRASH_PIECE_PAL.shellMid;
      if (dx === -2 || dx === 3) col = CRASH_PIECE_PAL.shellDark; // petal hinge seam
      g.set(x + 11 + dx, y + dy + 1, col);
    }
  }
  // Exposed copper wire dangling out of top-right crack
  g.set(x + 14, y + 2, CRASH_PIECE_PAL.copperLit);
  g.set(x + 15, y + 3, CRASH_PIECE_PAL.copperMid);

  // Signature E-403 T-shaped dark visor with 1 faint dying teal optic
  g.rect(x + 7, y + 6, 7, 2, CRASH_PIECE_PAL.voidCore);
  g.rect(x + 10, y + 8, 2, 4, CRASH_PIECE_PAL.voidCore);
  g.set(x + 8, y + 7, CRASH_PIECE_PAL.tealDim);
  g.set(x + 9, y + 7, CRASH_PIECE_PAL.tealGlow);
}

/** Broken Unit Wreck 2: Slumped RZR saw-core droid with jammed sawblade & cracked dormant red siren */
function drawBrokenRzrWreck(g: PixelGrid, x: number, y: number): void {
  // Scorch contact shadow
  g.rect(x + 1, y + 13, 20, 4, CRASH_PIECE_PAL.scorchDark);

  // Lower slumped chassis thruster base half-buried
  g.rect(x + 5, y + 10, 12, 4, CRASH_PIECE_PAL.shellMid);
  g.rect(x + 12, y + 10, 5, 4, CRASH_PIECE_PAL.shellDark);
  g.rect(x + 6, y + 9, 8, 2, CRASH_PIECE_PAL.shellLit);

  // Jammed tilted RZR circular sawblade steel disc sticking out of middle torso
  g.rect(x + 2, y + 7, 17, 3, CRASH_PIECE_PAL.sawSteel);
  g.rect(x + 3, y + 6, 13, 2, CRASH_PIECE_PAL.sawBright);
  g.set(x + 1, y + 8, CRASH_PIECE_PAL.sawBright); // jagged saw teeth
  g.set(x + 5, y + 6, CRASH_PIECE_PAL.shellDark);
  g.set(x + 11, y + 6, CRASH_PIECE_PAL.shellDark);
  g.set(x + 18, y + 9, CRASH_PIECE_PAL.sawSteel);
  g.set(x + 18, y + 12, CRASH_PIECE_PAL.tealGlow); // 1px dying thruster spark

  // Upper chassis tilted left + cracked dormant red police siren dome on top
  g.rect(x + 5, y + 2, 11, 5, CRASH_PIECE_PAL.shellLit);
  g.rect(x + 5, y + 2, 7, 2, CRASH_PIECE_PAL.shellHi);
  g.rect(x + 13, y + 3, 3, 4, CRASH_PIECE_PAL.shellDark);
  // Dormant cracked red siren beacon
  g.rect(x + 8, y, 5, 3, CRASH_PIECE_PAL.sirenDark);
  g.set(x + 9, y, CRASH_PIECE_PAL.shellRim);
  g.set(x + 11, y + 1, CRASH_PIECE_PAL.voidCore); // crack across siren
}

/** Broken Unit Wreck 3: Collapsed ==> Strider spider-tank with snapped steel legs & leaked plasma rig */
function drawBrokenStriderWreck(g: PixelGrid, x: number, y: number): void {
  // Scorch crater beneath collapsed walker
  g.rect(x + 2, y + 11, 24, 5, CRASH_PIECE_PAL.scorchDark);

  // Buckled / snapped sawblade-steel spider legs splayed out (left tall knee broken, right leg bent flat)
  // Left rear tall knee arch snapped mid-air
  g.rect(x + 2, y + 6, 2, 7, CRASH_PIECE_PAL.sawSteel);
  g.rect(x + 3, y + 4, 4, 2, CRASH_PIECE_PAL.sawBright);
  g.set(x + 6, y + 5, CRASH_PIECE_PAL.shellDark);
  // Front-left splayed foot blade
  g.rect(x + 5, y + 12, 5, 2, CRASH_PIECE_PAL.sawSteel);
  // Right buckled/severed spider leg lying in dirt
  g.rect(x + 20, y + 9, 5, 2, CRASH_PIECE_PAL.sawBright);
  g.rect(x + 23, y + 11, 4, 3, CRASH_PIECE_PAL.sawSteel);

  // Low-slung chevron hull belly-down in scorch earth
  g.rect(x + 7, y + 8, 15, 5, CRASH_PIECE_PAL.shellMid);
  g.rect(x + 8, y + 8, 11, 2, CRASH_PIECE_PAL.shellHi);
  g.rect(x + 18, y + 9, 4, 4, CRASH_PIECE_PAL.shellDark);
  g.rect(x + 10, y + 10, 6, 1, CRASH_PIECE_PAL.tealDim); // dim hull stripe

  // Upper turret pylon & cracked landscape plasma glass rig + tilted dark railgun nose
  g.rect(x + 11, y + 4, 8, 4, CRASH_PIECE_PAL.shellLit);
  g.rect(x + 12, y + 5, 5, 2, CRASH_PIECE_PAL.voidCore); // cracked empty plasma glass
  g.set(x + 13, y + 6, CRASH_PIECE_PAL.tealGlow); // leaked plasma droplet
  g.rect(x + 18, y + 5, 7, 2, CRASH_PIECE_PAL.voidCore); // dead dark railgun barrel
  g.set(x + 19, y + 4, CRASH_PIECE_PAL.shellRim);
  g.rect(x + 10, y + 7, 3, 2, CRASH_PIECE_PAL.copperLit); // coil pod
}

/**
 * Renders the unified 598×340 connected outer terrain canvas (behind the 7×9 hex board & keep).
 * Compact north & south borders hug the playable hex board without covering any hexes.
 */
export function buildBattlefieldOuterTerrainGrid(): PixelGrid {
  const g = new PixelGrid(BATTLEFIELD_W, BATTLEFIELD_H);
  g.fill(hex('#0D0E14'));

  // 1. Compact 2.5D Battlefield Ground Slab Bounds (+10px north breathing room, wide enough for 128×128 portal)
  const leftEdge = 24;
  const rightEdge = 598;
  const topEdge = 22;
  const botEdge = 332;

  // Draw outer 2.5D cliff skirt underneath ground plateau (clean rectangular slab perimeter)
  for (let y = topEdge; y <= botEdge + 8; y++) {
    const isSkirt = y > botEdge;
    for (let x = leftEdge; x <= rightEdge; x++) {
      const h = detHash(x, y, 11);

      // Biome horizontal blend zones matching the 7×9 board columns
      // (col 2 fade_ash transitions around x = 199..210; col 6 crash_fade transitions around x = 336..362)
      let biome: 'castle' | 'ash' | 'crash' = 'castle';
      const jitter = ((h & 7) - 3) * 3;
      if (x + jitter >= 362) biome = 'crash';
      else if (x + jitter >= 200) biome = 'ash';

      if (isSkirt) {
        if (y === botEdge + 8) {
          g.set(
            x,
            y,
            biome === 'crash'
              ? CRASH_PAL.scorchRimDark
              : biome === 'ash'
                ? ASH_PAL.sootDark
                : ENV_PAL.oliveRimDark
          );
        } else if (biome === 'castle') {
          g.set(x, y, y < botEdge + 4 ? ENV_PAL.oliveDark : ENV_PAL.oliveRimDark);
        } else if (biome === 'ash') {
          g.set(x, y, y < botEdge + 4 ? ASH_PAL.ashDark : ASH_PAL.sootDark);
        } else {
          g.set(x, y, y < botEdge + 4 ? CRASH_PAL.tealDark : CRASH_PAL.scorchRimDark);
        }
        continue;
      }

      // Soft outline-free outer 1px bevel along flat rectangular edges
      const isTopRim = y === topEdge;
      const isSideRim = x === leftEdge || x === rightEdge;
      if (isTopRim || isSideRim) {
        g.set(
          x,
          y,
          biome === 'crash'
            ? CRASH_PAL.scorchRimDark
            : biome === 'ash'
              ? ASH_PAL.sootDark
              : ENV_PAL.oliveRimDark
        );
        continue;
      }

      // Interior non-hex surface texture by biome
      if (biome === 'castle') {
        let col: ColorRGBA = ENV_PAL.oliveMid;
        if (y <= topEdge + 3) col = ENV_PAL.oliveDark;
        else if (h % 19 === 0) col = ENV_PAL.oliveLight;
        else if (h % 13 === 0) col = ENV_PAL.oliveDark;
        else if (h % 47 === 0) col = ENV_PAL.oliveTuft;
        g.set(x, y, col);
      } else if (biome === 'ash') {
        let col: ColorRGBA = ASH_PAL.ashMid;
        if (y <= topEdge + 3) col = ASH_PAL.ashDark;
        else if (h % 11 === 0) col = ASH_PAL.ashSoftDark;
        else if (h % 17 === 0) col = ASH_PAL.ashLight;
        else if (h % 31 === 0) col = ASH_PAL.ashPale;
        else if (h % 53 === 0) col = ASH_PAL.sootDark;
        else if (h % 211 === 0 && y < 53) col = ASH_PAL.emberDim;
        else if (h % 337 === 0 && y > 286) col = ASH_PAL.emberDot;
        g.set(x, y, col);
      } else {
        let col: ColorRGBA = CRASH_PAL.tealMid;
        if (y <= topEdge + 3 || x >= rightEdge - 3) col = CRASH_PAL.tealDark;
        else if (h % 15 === 0) col = CRASH_PAL.tealLight;
        else if (h % 13 === 0) col = CRASH_PAL.tealDark;
        else if (h % 41 === 0) col = CRASH_PAL.scorchRimDark;
        g.set(x, y, col);
      }
    }
  }

  // 2. Center Cobblestone Gatehouse Road (row 3 center y = 179: y = 165..194)
  const roadTop = 165;
  const roadBot = 194;
  for (let y = roadTop; y <= roadBot; y++) {
    for (let x = 58; x <= 122; x++) {
      if (y === roadTop || y === roadBot) {
        g.set(x, y, KEEP_PAL.stoneShadow);
      } else if (y === roadTop + 1 || y === roadBot - 1) {
        g.set(x, y, x % 6 === 0 ? KEEP_PAL.stoneShadow : KEEP_PAL.stoneLight);
      } else if (y === roadTop + 2 || y === roadBot - 2) {
        g.set(x, y, KEEP_PAL.stoneShadow);
      } else {
        const rowBlock = Math.floor((y - roadTop) / 5);
        const isHSeam = (y - roadTop) % 5 === 0;
        const isVSeam = (x + rowBlock * 4) % 8 === 0;
        if (isHSeam || isVSeam) {
          g.set(x, y, KEEP_PAL.stoneShadow);
        } else {
          const h = detHash(x, y, 77);
          let col: ColorRGBA = KEEP_PAL.stoneMid;
          if (h % 7 === 0) col = KEEP_PAL.stoneLight;
          else if (h % 11 === 0) col = KEEP_PAL.stoneShadow;
          g.set(x, y, col);
        }
      }
    }
  }
  // Gold road lantern/curb studs framing entrance to row 3
  for (const bx of [70, 92]) {
    for (const by of [roadTop - 1, roadBot - 1]) {
      g.rect(bx, by, 3, 3, KEEP_PAL.goldMid);
      g.set(bx, by, KEEP_PAL.goldHi);
    }
  }

  // 3. Castle Courtyard Gardens (tucked cleanly between left keep wall & col 0 hexes + north/south terraces)
  for (let y = 56; y <= 161; y += 6) {
    g.rect(65, y, 2, 4, KEEP_PAL.stoneShadow);
    g.set(65, y, KEEP_PAL.stoneMid);
  }
  for (let y = 199; y <= 293; y += 6) {
    g.rect(65, y, 2, 4, KEEP_PAL.stoneShadow);
    g.set(65, y, KEEP_PAL.stoneMid);
  }

  const bushCoords: Array<[number, number, number]> = [
    [76, 62, 4],
    [82, 95, 5],
    [75, 126, 4],
    [90, 152, 4],
    [136, 56, 3],
    [174, 57, 3],
    [79, 208, 4],
    [75, 238, 5],
    [86, 268, 4],
    [76, 289, 3],
  ];
  for (const [bx, by, br] of bushCoords) {
    drawGardenBush(g, bx, by, br);
  }

  const flowers: Array<[number, number, 'cream' | 'gold' | 'lilac' | 'blue']> = [
    [91, 59, 'cream'],
    [77, 81, 'gold'],
    [92, 108, 'lilac'],
    [87, 134, 'blue'],
    [77, 152, 'cream'],
    [118, 57, 'gold'],
    [156, 57, 'lilac'],
    [186, 58, 'cream'],
    [92, 206, 'blue'],
    [78, 224, 'cream'],
    [90, 248, 'gold'],
    [77, 260, 'lilac'],
    [90, 284, 'cream'],
    [164, 306, 'gold'],
    [180, 312, 'blue'],
  ];
  for (const [fx, fy, fcol] of flowers) {
    drawFlowerCluster(g, fx, fy, fcol);
  }

  for (const [px, py] of [
    [84, 73],
    [88, 118],
    [83, 144],
    [85, 231],
    [89, 257],
    [156, 310],
  ]) {
    g.rect(px, py, 3, 2, KEEP_PAL.stoneMid);
    g.set(px, py, KEEP_PAL.stoneLight);
    g.set(px + 2, py + 1, KEEP_PAL.stoneShadow);
  }

  drawGardenFrog(g, 82, 217);
  drawGardenButterfly(g, 86, 114, true);
  drawGardenButterfly(g, 174, 303, false);
  drawGardenSnail(g, 87, 277);
  drawGardenSongbird(g, 154, 300);

  // 4. Ashen Clearing Outer Ground Details (north y=38..56 & south y=304..322)
  for (const [ax, ay] of [
    [222, 46],
    [256, 44],
    [292, 38],
    [328, 49],
    [226, 310],
    [264, 308],
    [304, 316],
    [336, 305],
  ]) {
    g.rect(ax, ay, 4, 3, ASH_PAL.stoneMid);
    g.rect(ax, ay, 2, 1, ASH_PAL.stoneLight);
    g.rect(ax + 1, ay + 2, 3, 1, ASH_PAL.stoneDark);
    g.set(ax + 6, ay + 1, ASH_PAL.emberDot);
  }

  // 5. Compact Robot Crash Site Outer Perimeter + Scattered Machine-Unit Scraps (zero hex overlap!)
  // Scattered Machine-Unit Robot Scraps lying around the Crash Site ground (north, east, south banks)
  // North crash ground scraps (y = 34..56, safely north of row 0 top hex y = 65)
  drawScrapE403Petal(g, 366, 44, false);
  drawScrapStriderBlade(g, 434, 42, 1);
  drawScrapZ4pSpool(g, 542, 42, true);
  drawScrapCopperCables(g, 400, 52, 10);

  // East crash ground scraps surrounding the closer-to-edge 128×128 West-facing Time Portal
  drawScrapRzrDisc(g, 456, 94, true);
  drawScrapE403Petal(g, 574, 118, true);
  drawScrapStriderBlade(g, 456, 134, -1);
  drawScrapGlassAndBolts(g, 460, 198);
  drawScrapZ4pSpool(g, 576, 224, true);
  drawScrapStriderBlade(g, 570, 244, 1);
  drawScrapCopperCables(g, 458, 234, 12);
  drawScrapE403Petal(g, 460, 258, false);
  drawScrapRzrDisc(g, 572, 260, false);

  // South crash ground scraps (y = 300..324, safely south of row 6 bottom hex y = 294)
  drawScrapGlassAndBolts(g, 370, 304);
  drawScrapZ4pSpool(g, 540, 312, false);
  drawScrapE403Petal(g, 568, 302, true);
  drawScrapCopperCables(g, 398, 317, 11);

  // 3 Broken Versions of Machine Units around the Crash Site (E-403, RZR, and ==> Strider — NOT all units!)
  drawBrokenE403Wreck(g, 456, 68);
  drawBrokenRzrWreck(g, 574, 204);
  drawBrokenStriderWreck(g, 444, 298);

  // Tiny calm hairline teal sparks & scorch bolts across outer crash bank
  for (const [tx, ty] of [
    [466, 112],
    [578, 148],
    [468, 222],
    [448, 49],
    [390, 318],
  ]) {
    g.set(tx, ty, CRASH_PAL.glowTealDim);
    g.set(tx + 1, ty, CRASH_PAL.glowTeal);
    g.set(tx + 2, ty + 1, CRASH_PAL.glowTealDim);
  }

  return g;
}

export function mirrorCanvasHorizontal(source: HTMLCanvasElement): HTMLCanvasElement {
  const flipped = document.createElement('canvas');
  flipped.width = source.width;
  flipped.height = source.height;
  const ctx = flipped.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.translate(source.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(source, 0, 0);
  }
  return flipped;
}

export function makeBattlefieldOuterTerrainCanvas(
  layout: MapSideLayout = 'castle_west'
): HTMLCanvasElement {
  const base = buildBattlefieldOuterTerrainGrid().toCanvas();
  if (layout === 'castle_west') return base;

  const mirrored = document.createElement('canvas');
  mirrored.width = BATTLEFIELD_W;
  mirrored.height = BATTLEFIELD_H;
  const ctx = mirrored.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0D0E14';
    ctx.fillRect(0, 0, BATTLEFIELD_W, BATTLEFIELD_H);
    ctx.save();
    // Mirror the inner [24..598] rectangular slab onto itself around 622 (24 + 598)
    ctx.translate(BATTLEFIELD_MIRROR_SUM, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(base, 0, 0);
    ctx.restore();
  }
  return mirrored;
}
