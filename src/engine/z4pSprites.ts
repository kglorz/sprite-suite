/**
 * Procedural 8-Directional Z4P (Tesla Core & Twin Drone Pods · Machines Faction · Mage) Sprite Engine
 * Anatomy (100x100 Native / 32x32 Blueprint):
 * - Three hovering bots drawn in one cell, no legs, each floating on a teal-cyan bottom thruster glow:
 *   1) Main body: small round dark steel-blue gunmetal orb core (matched to orb reference) with a
 *      copper-wound tesla coil on top (sparking yellow-white at tip) and a small glowing teal-cyan
 *      arc reactor in its middle front equator.
 *   2) Two identical small floating drone pods (~half size of main body), each with a miniature
 *      gunmetal orb body, tiny top coil spike, one glowing teal-cyan front lens, and individual
 *      bottom thruster glow, hovering left and right slightly behind the main body across all 8 dirs.
 * Animations (10 states: 8f standard, 12f super):
 * - IDLE (8f): Main body bobs slowly with crackling coil tip; drones bob out of sync with main body
 *   and each other; tiny yellow-white/cyan sparks jump between the coil and the drones.
 * - MOVE / BOOST (8f): No legs, so it boosts — main body bursts forward in a quick thruster arc,
 *   the two drones trail behind in a tight V slightly later, then re-form and hover.
 * - ATTACK (8f): Main body flicks its coil to give the order (f0–1); Drone A flares its lens, emits
 *   a short crackling arc & recoils (f2–3); Drone B flares, shoots a short arc & recoils (f4–5);
 *   both settle back into formation (f6–7).
 * - SUPER Thunder Signal (12f): Drones fly in over f0–2 and fuse with main body into ONE large
 *   tesla-like tower structure (f3–4) with the two drones docked as side coils; f5–7 fires upward &
 *   forward (recoil shake, whole structure glows hot white, super-bright glowing tip — no beam drawn);
 *   f8–11 powers down and splits back apart into the 3 bots.
 * - PASSIVE Chain Lightning (8f): f0–5 small arcs jump out from the coil and hop spot-to-spot in a
 *   ring around the body while the coil head sparks and drones flash whenever an arc passes through;
 *   f6–7 arcs fade and sparks settle.
 * - HIT (8f): Main body jolts, drones scatter a pixel & flicker with sparks, then snap back.
 * - DEATH (8f): Drones lose power first, flicker & drop; main body's coil cracks & sparks, drops and
 *   falls apart into a small parts pile flanked by the two broken drone pods.
 * - LIFT / FLOAT / DROP (8f): Domed Machines UFO tractor-beam pickup (supports hideCarryUfo), thruster
 *   cushion landing on drop.
 */
import { Direction8, DIRECTION_MAP } from './directions';
import { AnimState } from './directionalSprites';
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid, drawEtchedCodeName, hex } from './pixel';
import { drawMachineUfoAndBeam } from './machineUfo';
import { mirrorCanvasX } from './spriteVfx';

const Z4P_PAL = {
  outline: hex('#0a131a'),
  // Machines faction dark slate-teal armored chassis (matched to E-403, RZR, ==>)
  shellAbyss: hex('#08171f'),
  shellDeep: hex('#0d1f29'),
  shellDark: hex('#16313e'),
  shellMid: hex('#234b5c'),
  shellLit: hex('#32677c'),
  shellHi: hex('#4f8fa3'),
  shellRim: hex('#73b7c4'),
  seamLine: hex('#0b1a22'),
  voidCore: hex('#16142A'),
  // Grounded mechanical stabilizer feet (matched to ==> legs)
  legBlack: hex('#05070a'),
  legBevel: hex('#334756'),
  // Copper tesla coil windings (matched to ==> coils)
  copperDark: hex('#451a03'),
  copperMid: hex('#92400e'),
  copperLit: hex('#d97706'),
  copperHi: hex('#fbbf24'),
  // Arc reactor & lens teal-cyan glow (matched to E-403 / RZR / ==>)
  tealDim: hex('#115e59'),
  tealDeep: hex('#0f766e'),
  tealMid: hex('#14b8a6'),
  tealBright: hex('#2dd4bf'),
  tealLight: hex('#5eead4'),
  tealCore: hex('#e0fffe'),
  // Thruster & ambient glow (blue-cyan hover energy)
  thrusterHalo: [59, 130, 246, 48] as ColorRGBA,
  thrusterMid: [96, 165, 250, 82] as ColorRGBA,
  thrusterCore: [239, 246, 255, 200] as ColorRGBA,
  shadowGround: [12, 24, 34, 96] as ColorRGBA,
  hoverGroundLight: [59, 130, 246, 68] as ColorRGBA,
  // Pure electric BLUE & WHITE lightning sparks
  sparkCore: [255, 255, 255, 254] as ColorRGBA,
  sparkYellow: [191, 219, 254, 248] as ColorRGBA,
  sparkGold: [96, 165, 250, 242] as ColorRGBA,
  sparkCyan: [59, 130, 246, 236] as ColorRGBA,
  sparkSoftCyan: [37, 99, 235, 172] as ColorRGBA,
  // Dust, failure & flash
  dustLit: [203, 213, 225, 205] as ColorRGBA,
  dustMid: [100, 116, 139, 160] as ColorRGBA,
  whiteFlash: [255, 255, 255, 255] as ColorRGBA,
  cyanWhiteFlash: [219, 234, 254, 255] as ColorRGBA,
  deadDim: hex('#1e293b'),
  deadLens: hex('#334155'),
  crackHot: hex('#60a5fa'),
  surpriseGold: [96, 165, 250, 245] as ColorRGBA,
};

export interface Z4pRenderOptions {
  hideCarryUfo?: boolean;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function fillFacetTriangle(
  g: ScaledPixelGrid,
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  colorAt: (w0: number, w1: number, w2: number) => ColorRGBA
): void {
  const s = g.scale;
  const x0 = p0.x * s;
  const y0 = p0.y * s;
  const x1 = p1.x * s;
  const y1 = p1.y * s;
  const x2 = p2.x * s;
  const y2 = p2.y * s;

  const denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  if (Math.abs(denom) < 0.001) return;

  const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)) - 1);
  const maxX = Math.min(g.grid.w - 1, Math.ceil(Math.max(x0, x1, x2)) + 1);
  const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)) - 1);
  const maxY = Math.min(g.grid.h - 1, Math.ceil(Math.max(y0, y1, y2)) + 1);

  for (let py = minY; py <= maxY; py++) {
    const sy = py + 0.5;
    for (let px = minX; px <= maxX; px++) {
      const sx = px + 0.5;
      const w0 = ((y1 - y2) * (sx - x2) + (x2 - x1) * (sy - y2)) / denom;
      const w1 = ((y2 - y0) * (sx - x2) + (x0 - x2) * (sy - y2)) / denom;
      const w2 = 1 - w0 - w1;
      if (w0 < -0.025 || w1 < -0.025 || w2 < -0.025) continue;
      g.grid.set(px, py, colorAt(Math.max(0, w0), Math.max(0, w1), Math.max(0, w2)));
    }
  }
}

function shadeDiamondFacet(ndotl: number, dead: boolean, glowBoost: number): ColorRGBA {
  const v = ndotl + glowBoost * 0.14;
  if (dead) {
    return v > 0.35 ? Z4P_PAL.shellMid : v > 0 ? Z4P_PAL.shellDark : Z4P_PAL.shellAbyss;
  }
  if (v > 0.72) return Z4P_PAL.shellRim;
  if (v > 0.52) return Z4P_PAL.shellHi;
  if (v > 0.3) return Z4P_PAL.shellLit;
  if (v > 0.08) return Z4P_PAL.shellMid;
  if (v > -0.18) return Z4P_PAL.shellDark;
  if (v > -0.44) return Z4P_PAL.shellDeep;
  return Z4P_PAL.shellAbyss;
}

/**
 * Draws a crisp 3D rotating bipyramid diamond body (4 upper pyramid facets + 4 lower inverted pyramid facets).
 * When `lowerOpenT > 0` (Super grounding), the 4 lower inverted pyramid facets hinge outward from the equator
 * to plant onto `groundY` as 4 armored ground-anchor petals, exposing a glowing electric core shaft inside!
 */
function draw3dDiamondBody(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  rx: number,
  topH: number,
  botH: number,
  ux: number,
  uy: number,
  glowBoost = 0,
  dead = false,
  lowerOpenT = 0,
  anchorFloorY?: number,
  shadow?: ScaledPixelGrid
): void {
  const isoY = 0.44;
  const facingRad = Math.atan2(uy, ux);
  const top3: Vec3 = { x: 0, y: 0, z: topH };
  const bot3: Vec3 = { x: 0, y: 0, z: -botH };
  const eq3: Vec3[] = [];
  for (let k = 0; k < 4; k++) {
    const a = facingRad + k * (Math.PI / 2);
    eq3.push({ x: Math.cos(a) * rx, y: Math.sin(a) * rx, z: 0 });
  }

  const proj = (v: Vec3) => ({
    x: cx + v.x,
    y: cy + v.y * isoY - v.z,
  });

  // View vector & light vector in 3D space (X=right, Y=toward viewer, Z=up)
  const viewLen = Math.hypot(0, 0.9, 0.44);
  const viewDir: Vec3 = { x: 0, y: 0.9 / viewLen, z: 0.44 / viewLen };
  const lightLen = Math.hypot(-0.48, 0.44, 0.76);
  const lightDir: Vec3 = { x: -0.48 / lightLen, y: 0.44 / lightLen, z: 0.76 / lightLen };

  const cross = (a: Vec3, b: Vec3): Vec3 => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  });
  const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
  const norm = (v: Vec3): Vec3 => {
    const l = Math.hypot(v.x, v.y, v.z) || 1;
    return { x: v.x / l, y: v.y / l, z: v.z / l };
  };

  interface DiamondTri {
    a: Vec3;
    b: Vec3;
    c: Vec3;
    isUpper: boolean;
    depth: number;
    ndotl: number;
    visible: boolean;
  }

  const buildTri = (a: Vec3, b: Vec3, c: Vec3, isUpper: boolean, forceVisible = false): DiamondTri => {
    const centroid: Vec3 = {
      x: (a.x + b.x + c.x) / 3,
      y: (a.y + b.y + c.y) / 3,
      z: (a.z + b.z + c.z) / 3,
    };
    let n = norm(cross(sub(b, a), sub(c, a)));
    if (dot(n, centroid) < 0) {
      n = { x: -n.x, y: -n.y, z: -n.z };
    }
    const vis = forceVisible || dot(n, viewDir) > -0.04;
    return {
      a,
      b,
      c,
      isUpper,
      depth: dot(centroid, viewDir),
      ndotl: dot(n, lightDir),
      visible: vis,
    };
  };

  const upperTris: DiamondTri[] = [];
  const lowerTris: DiamondTri[] = [];
  const floorZ = anchorFloorY !== undefined ? -(anchorFloorY - cy) : -botH;

  for (let k = 0; k < 4; k++) {
    const e0 = eq3[k];
    const e1 = eq3[(k + 1) % 4];
    upperTris.push(buildTri(top3, e0, e1, true));

    if (lowerOpenT <= 0.02) {
      lowerTris.push(buildTri(bot3, e1, e0, false));
    } else {
      // Hinge lower inverted pyramid petal outward along its radial bisector down to floorZ!
      const midX = (e0.x + e1.x) * 0.5;
      const midY = (e0.y + e1.y) * 0.5;
      const midLen = Math.hypot(midX, midY) || 1;
      const outX = midX / midLen;
      const outY = midY / midLen;
      const openR = rx * 1.48 * lowerOpenT;
      const tip3: Vec3 = {
        x: outX * openR,
        y: outY * openR,
        z: -botH * (1 - lowerOpenT) + floorZ * lowerOpenT,
      };
      lowerTris.push(buildTri(tip3, e1, e0, false, true));
    }
  }

  // Sort back-to-front by centroid depth
  const sortDepth = (t1: DiamondTri, t2: DiamondTri) => t1.depth - t2.depth;
  lowerTris.sort(sortDepth);
  upperTris.sort(sortDepth);

  // If lower pyramid is opened, render rear petals first, then glowing central pylon core, then front petals
  const drawFacet = (tri: DiamondTri) => {
    if (!tri.visible) return;
    const p0 = proj(tri.a);
    const p1 = proj(tri.b);
    const p2 = proj(tri.c);
    const baseCol = shadeDiamondFacet(tri.ndotl, dead, glowBoost);
    const ridgeCol = shadeDiamondFacet(tri.ndotl + 0.24, dead, glowBoost);
    const edgeRimCol = !dead && tri.ndotl > 0.1 ? Z4P_PAL.shellRim : baseCol;

    fillFacetTriangle(g, p0, p1, p2, (w0, w1, w2) => {
      // Crisp beveled equator seam
      if (w0 < 0.095) return Z4P_PAL.seamLine;
      // Crisp illuminated bevel ridge edges on front facets
      if (w0 > 0.14 && (w1 < 0.085 || w2 < 0.085)) {
        return tri.isUpper && tri.ndotl > 0.35 ? edgeRimCol : ridgeCol;
      }
      // Subtle top apex highlight / bottom abyss tip
      if (tri.isUpper && w0 > 0.72 && !dead) return Z4P_PAL.shellHi;
      if (!tri.isUpper && w0 > 0.76) return Z4P_PAL.shellAbyss;
      return baseCol;
    });
  };

  if (lowerOpenT > 0.08) {
    for (const tri of lowerTris) {
      if (tri.depth <= 0) drawFacet(tri);
    }
    // Exposed glowing inner grounding core shaft inside opened lower pyramid
    const floorScreenY = cy - floorZ;
    if (shadow) {
      shadow.ellipse(cx, floorScreenY + 0.15, rx * 1.45, rx * 0.55, Z4P_PAL.shadowGround, true);
    }
    g.ellipse(cx, floorScreenY - 0.35, 2.2, 0.78, Z4P_PAL.shellAbyss);
    g.line(cx - 1.1, cy, cx - 1.1, floorScreenY - 0.5, Z4P_PAL.shellDark);
    g.line(cx + 1.1, cy, cx + 1.1, floorScreenY - 0.5, Z4P_PAL.shellDark);
    g.line(cx, cy, cx, floorScreenY - 0.5, Z4P_PAL.sparkGold);
    g.line(cx - 0.35, cy + 0.3, cx - 0.35, floorScreenY - 0.7, Z4P_PAL.sparkCore);
    g.ellipse(cx, floorScreenY - 0.55, 1.55, 0.52, Z4P_PAL.sparkCyan);

    for (const tri of lowerTris) {
      if (tri.depth > 0) drawFacet(tri);
    }
    // Ground contact shadows under each opened pyramid petal tip
    if (shadow) {
      for (const tri of lowerTris) {
        const pt = proj(tri.a);
        shadow.ellipse(pt.x, pt.y + 0.18, 1.45, 0.52, Z4P_PAL.shadowGround, true);
      }
    }
  } else {
    for (const tri of lowerTris) drawFacet(tri);
  }

  for (const tri of upperTris) drawFacet(tri);
}

/**
 * Draws the recessed dark socket (#16142A) + glowing teal-cyan arc reactor / drone lens
 */
function drawArcReactor(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  orbRx: number,
  orbRy: number,
  ux: number,
  uy: number,
  radius: number,
  glow = 1.0,
  isMain = true,
  dead = false
): void {
  const frontVisible = uy > -0.82 || Math.abs(ux) > 0.35;
  if (!frontVisible) return;

  const offX = ux * orbRx * (isMain ? 0.52 : 0.48);
  const offY = uy * orbRy * (isMain ? 0.28 : 0.34) + (isMain ? 0.15 : 0.22);
  const rx = cx + offX;
  const ry = cy + offY;
  const squashX = Math.max(0.45, Math.min(1.0, 0.55 + Math.max(0, uy) * 0.45 + (1 - Math.abs(ux)) * 0.25));
  const radX = radius * squashX;
  const radY = radius;

  // Recessed armored collar & deep navy-black socket (#16142A matching E-403 visor void)
  const collarPad = isMain ? 0.52 : 0.34;
  const socketPad = isMain ? 0.24 : 0.15;
  g.ellipse(rx, ry, radX + collarPad, radY + collarPad, Z4P_PAL.seamLine);
  g.ellipse(rx, ry, radX + socketPad, radY + socketPad, Z4P_PAL.voidCore);

  if (dead) {
    g.ellipse(rx, ry, radX * 0.75, radY * 0.75, Z4P_PAL.deadLens);
    return;
  }

  const outerCol = glow > 1.25 ? Z4P_PAL.sparkYellow : Z4P_PAL.sparkGold;
  const midCol = glow > 1.2 ? Z4P_PAL.sparkCore : Z4P_PAL.sparkYellow;
  g.ellipse(rx, ry, radX * 0.88, radY * 0.88, Z4P_PAL.sparkCyan);
  g.ellipse(rx, ry, radX * 0.76, radY * 0.76, outerCol);
  g.ellipse(rx, ry, Math.max(0.38, radX * 0.52), Math.max(0.38, radY * 0.52), midCol);
  g.ellipse(
    rx - radX * 0.12,
    ry - radY * 0.12,
    Math.max(0.24, radX * 0.3),
    Math.max(0.24, radY * 0.3),
    Z4P_PAL.sparkCore
  );
  if (glow > 1.15) {
    g.set(rx, ry, Z4P_PAL.sparkCore);
  }
}

/**
 * Draws a small underside hover thruster dish + soft diffused teal-cyan exhaust plume (matched to RZR)
 */
function drawThrusterExhaust(
  fx: ScaledPixelGrid,
  shadow: ScaledPixelGrid,
  x: number,
  bottomY: number,
  groundY: number,
  scale: number,
  strength = 1.0,
  boostDirX = 0,
  boostDirY = 0
): void {
  if (strength <= 0.05) return;
  const jetLen = (1.9 + strength * 1.45) * scale;
  const wOuter = 1.38 * scale * (0.85 + strength * 0.22);
  const wInner = 0.72 * scale;
  const tx = x + boostDirX * jetLen;

  // Soft diffused hover thruster plume
  fx.ellipse(x + boostDirX * 0.6, bottomY + jetLen * 0.44, wOuter, jetLen * 0.58, Z4P_PAL.thrusterHalo, true);
  fx.ellipse(x + boostDirX * 0.35, bottomY + jetLen * 0.3, wInner, jetLen * 0.4, Z4P_PAL.thrusterMid, true);
  fx.line(x, bottomY + 0.15, tx * 0.35 + x * 0.65, bottomY + jetLen * 0.36 + boostDirY * 0.3, Z4P_PAL.thrusterCore);

  // Ground reflection shadow underneath
  const dropDist = Math.max(1, groundY - bottomY);
  const shadowFade = Math.max(0.35, Math.min(1.0, 1.15 - dropDist * 0.05));
  const rx = 2.9 * scale * shadowFade;
  const ry = 0.95 * scale * shadowFade;
  shadow.ellipse(x, groundY, rx, ry, Z4P_PAL.shadowGround, true);
  shadow.ellipse(x, groundY, rx * 0.56, ry * 0.54, Z4P_PAL.hoverGroundLight, true);
}

/**
 * Draws a copper-wound Tesla Coil tower or spike mounted at `(baseX, baseY)` leaning by `(tiltX, tiltY)`
 */
function drawTeslaCoil(
  body: ScaledPixelGrid,
  fx: ScaledPixelGrid,
  baseX: number,
  baseY: number,
  height: number,
  baseW: number,
  tiltX: number,
  windings: number,
  sparkSeed: number,
  sparkStrength: number,
  cracked = false,
  whiteHot = false
): { tipX: number; tipY: number } {
  // Base slate-teal armored collar seat
  body.ellipse(baseX, baseY + 0.22, baseW * 1.15, 0.78, Z4P_PAL.shellDeep);
  body.ellipse(baseX, baseY, baseW * 0.98, 0.56, Z4P_PAL.shellLit);

  const tipX = baseX + tiltX;
  const tipY = baseY - height;

  // Central spindle + alternating copper windings
  const steps = Math.max(4, Math.round(height * 3));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = baseX + tiltX * t;
    const y = baseY - height * t;
    const halfW = baseW * (1 - t * 0.48);

    const crackShift = cracked && t > 0.35 && t < 0.75 ? 0.65 : cracked && t >= 0.75 ? 1.1 : 0;

    const bandPhase = (t * windings) % 1;
    const isCopper = t > 0.1 && t < 0.85;
    let col: ColorRGBA;
    if (whiteHot) {
      col = bandPhase < 0.5 ? Z4P_PAL.sparkCore : Z4P_PAL.tealCore;
    } else if (isCopper) {
      col =
        bandPhase < 0.28
          ? Z4P_PAL.copperHi
          : bandPhase < 0.62
          ? Z4P_PAL.copperLit
          : bandPhase < 0.84
          ? Z4P_PAL.copperMid
          : Z4P_PAL.copperDark;
    } else {
      col = t > 0.85 ? Z4P_PAL.shellHi : Z4P_PAL.shellMid;
    }

    body.line(x + crackShift - halfW, y, x + crackShift + halfW, y, col);
    if (!whiteHot && halfW >= 0.75) {
      body.set(x + crackShift + halfW, y, isCopper ? Z4P_PAL.copperDark : Z4P_PAL.shellDeep);
    }
  }

  // Top metallic toroid terminal ring + tip nub
  const capShift = cracked ? 1.1 : 0;
  const toroidW = Math.max(1.0, baseW * 1.12);
  body.ellipse(tipX + capShift, tipY + 0.5, toroidW, 0.72, whiteHot ? Z4P_PAL.sparkCore : Z4P_PAL.shellLit);
  body.ellipse(tipX + capShift - toroidW * 0.22, tipY + 0.38, toroidW * 0.55, 0.38, whiteHot ? Z4P_PAL.sparkCore : Z4P_PAL.shellRim);
  body.set(tipX + capShift, tipY - 0.15, whiteHot ? Z4P_PAL.sparkCore : Z4P_PAL.shellHi);

  // Tip electric spark crackle
  if (sparkStrength > 0.05) {
    const sCount = sparkStrength > 1.3 ? 4 : sparkStrength > 0.75 ? 2 : 1;
    for (let s = 0; s < sCount; s++) {
      const a = -Math.PI * 0.5 + Math.sin(sparkSeed * 2.3 + s * 2.1) * 1.15;
      const r1 = 0.8 + ((sparkSeed + s) % 2) * 0.45;
      const r2 = r1 + 0.85 * Math.min(1.8, sparkStrength);
      const midX = tipX + capShift + Math.cos(a + 0.25) * r1;
      const midY = tipY - 0.3 + Math.sin(a + 0.25) * r1;
      const endX = tipX + capShift + Math.cos(a) * r2;
      const endY = tipY - 0.3 + Math.sin(a) * r2;
      fx.line(tipX + capShift, tipY - 0.2, midX, midY, Z4P_PAL.sparkCore);
      fx.line(midX, midY, endX, endY, s % 2 === 0 ? Z4P_PAL.sparkYellow : Z4P_PAL.sparkCyan);
    }
    fx.ellipse(
      tipX + capShift,
      tipY - 0.25,
      0.65 * Math.min(1.9, sparkStrength),
      0.65 * Math.min(1.9, sparkStrength),
      sparkStrength > 1.2 ? Z4P_PAL.sparkCore : Z4P_PAL.sparkYellow,
      true
    );
  }

  return { tipX: tipX + capShift, tipY: tipY - 0.25 };
}

/**
 * Draws a jagged multi-segment lightning arc on `fx` between two blueprint coordinates
 */
function drawJaggedArc(
  fx: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  seed: number,
  amp = 0.9,
  cyanBias = false
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 0.3) return;
  const px = -dy / len;
  const py = dx / len;
  const segs = Math.max(3, Math.round(len * 0.9));
  let prevX = x0;
  let prevY = y0;
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const j = i === segs ? 0 : Math.sin(seed * 4.7 + i * 3.1) * amp * Math.sin(t * Math.PI);
    const nx = x0 + dx * t + px * j;
    const ny = y0 + dy * t + py * j;
    fx.line(prevX, prevY, nx, ny, cyanBias ? Z4P_PAL.sparkCyan : Z4P_PAL.sparkYellow);
    if (i % 2 === 1) {
      fx.blend((prevX + nx) * 0.5, (prevY + ny) * 0.5, Z4P_PAL.sparkCore);
    }
    prevX = nx;
    prevY = ny;
  }
}

interface BotSpritePose {
  x: number;
  y: number;
  rx: number;
  ry: number;
  ux: number;
  uy: number;
  isMain: boolean;
  tiltX: number;
  thrusterStrength: number;
  thrusterDirX: number;
  thrusterDirY: number;
  glow: number;
  sparkSeed: number;
  sparkStrength: number;
  flashStrength: number;
  flashColor?: ColorRGBA;
  alpha?: number;
  dead?: boolean;
  crackedCoil?: boolean;
  lensFlare?: boolean;
  shortFireArc?: boolean;
  etchChar?: string;
}

function renderBotLayer(
  bot: BotSpritePose,
  fxLayer: ScaledPixelGrid,
  shadowLayer: ScaledPixelGrid,
  groundY: number,
  scaleFactor = 1.0
): ScaledPixelGrid {
  const layer = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);

  // Thruster exhaust underneath lower diamond apex (not outlined)
  if (!bot.dead && bot.thrusterStrength > 0.05) {
    drawThrusterExhaust(
      fxLayer,
      shadowLayer,
      bot.x,
      bot.y + bot.ry * (bot.isMain ? 1.03 : 0.98),
      groundY,
      scaleFactor,
      bot.thrusterStrength,
      bot.thrusterDirX,
      bot.thrusterDirY
    );
  } else if (bot.dead) {
    shadowLayer.ellipse(bot.x, groundY + 0.3, bot.rx * 1.15, bot.ry * 0.45, Z4P_PAL.shadowGround, true);
  }

  // 3D faceted bipyramid diamond chassis
  const topH = bot.isMain ? bot.ry * 0.92 : bot.ry * 0.9;
  const botH = bot.isMain ? bot.ry * 1.06 : bot.ry * 1.04;
  draw3dDiamondBody(
    layer,
    bot.x,
    bot.y,
    bot.rx,
    topH,
    botH,
    bot.ux,
    bot.uy,
    bot.glow > 1.2 ? 0.8 : 0,
    Boolean(bot.dead)
  );

  // Middle front Arc Reactor (main) / Cute Glowing Lens (drone)
  drawArcReactor(
    layer,
    bot.x,
    bot.y,
    bot.rx,
    bot.ry,
    bot.ux,
    bot.uy,
    bot.isMain ? 1.38 : 0.74,
    bot.lensFlare ? 1.65 : bot.glow,
    bot.isMain,
    Boolean(bot.dead)
  );

  // Side miniature vents & underside thruster dish tucked near lower diamond point
  if (bot.isMain) {
    const px = -bot.uy;
    const ventY = bot.y + 0.15;
    if (Math.abs(px) > 0.25) {
      const vxL = bot.x - px * (bot.rx * 0.78);
      const vxR = bot.x + px * (bot.rx * 0.78);
      layer.set(vxL, ventY, Z4P_PAL.seamLine);
      layer.set(vxR, ventY, Z4P_PAL.seamLine);
    }
    if (!bot.dead) {
      layer.ellipse(bot.x, bot.y + botH - 0.15, 0.95, 0.32, Z4P_PAL.shellDeep);
    }
  } else if (!bot.dead) {
    layer.ellipse(bot.x, bot.y + botH - 0.1, 0.55, 0.22, Z4P_PAL.shellDeep);
  }

  // Top Tesla coil (main) or miniature coil spike (drone)
  let tip = { tipX: bot.x, tipY: bot.y - topH };
  if (bot.isMain) {
    tip = drawTeslaCoil(
      layer,
      fxLayer,
      bot.x,
      bot.y - topH + 0.25,
      3.95,
      1.25,
      bot.tiltX,
      3.5,
      bot.sparkSeed,
      bot.dead ? 0 : bot.sparkStrength,
      Boolean(bot.crackedCoil),
      bot.flashStrength > 0.55
    );
  } else {
    // Drone tiny copper-ringed coil spike seated cleanly atop upper diamond apex
    const baseY = bot.y - topH + 0.1;
    const spikeH = 1.95;
    const spikeTipX = bot.x + bot.tiltX * 0.65;
    const spikeTipY = baseY - spikeH;
    layer.line(bot.x - 0.5, baseY, bot.x + 0.5, baseY, Z4P_PAL.shellMid);
    layer.line(bot.x + bot.tiltX * 0.22 - 0.4, baseY - 0.65, bot.x + bot.tiltX * 0.22 + 0.4, baseY - 0.65, Z4P_PAL.copperLit);
    layer.line(bot.x + bot.tiltX * 0.45 - 0.26, baseY - 1.25, bot.x + bot.tiltX * 0.45 + 0.26, baseY - 1.25, Z4P_PAL.copperHi);
    layer.line(bot.x + bot.tiltX * 0.4, baseY - 1.25, spikeTipX, spikeTipY, Z4P_PAL.shellHi);
    layer.set(spikeTipX, spikeTipY, Z4P_PAL.shellRim);
    tip = { tipX: spikeTipX, tipY: spikeTipY };

    if (!bot.dead && bot.sparkStrength > 0.15) {
      fxLayer.blend(tip.tipX, tip.tipY - 0.35, Z4P_PAL.sparkGold);
      if (bot.sparkStrength > 0.85) {
        fxLayer.blend(tip.tipX + Math.sin(bot.sparkSeed) * 0.65, tip.tipY - 0.85, Z4P_PAL.sparkCore);
      }
    }
  }

  // Etch crisp robot designation ('Z' on first drone, '4' on main diamond, 'P' on last drone) onto upper front facet
  if (bot.etchChar) {
    const etchShiftX = bot.ux * (bot.isMain ? 0.95 : 0.38);
    const etchY = bot.y - topH * (bot.isMain ? 0.36 : 0.32);
    drawEtchedCodeName(
      layer.grid,
      layer.sx(bot.x + etchShiftX),
      layer.sy(etchY),
      bot.etchChar,
      hex('#050e15'),
      [147, 197, 253, 195],
      0
    );
  }

  // Lens flare + short crackling arc on Attack fire frames (NO long bolt)
  if (bot.lensFlare) {
    const lensX = bot.x + bot.ux * (bot.rx * 0.75);
    const lensY = bot.y + bot.uy * (bot.ry * 0.45);
    fxLayer.ellipse(lensX, lensY, 1.55, 1.55, Z4P_PAL.sparkCyan, true);
    fxLayer.ellipse(lensX, lensY, 0.85, 0.85, Z4P_PAL.sparkCore, true);
    if (bot.shortFireArc) {
      const arcEndX = lensX + bot.ux * 3.2;
      const arcEndY = lensY + bot.uy * 2.5 - 0.35;
      drawJaggedArc(fxLayer, lensX + bot.ux * 0.5, lensY + bot.uy * 0.4, arcEndX, arcEndY, bot.sparkSeed * 3.1, 0.65, false);
      drawJaggedArc(fxLayer, tip.tipX, tip.tipY, arcEndX - bot.ux * 0.6, arcEndY - bot.uy * 0.5, bot.sparkSeed * 1.9, 0.45, true);
      fxLayer.ellipse(arcEndX, arcEndY, 0.75, 0.75, Z4P_PAL.sparkCore, true);
    }
  }

  if (bot.flashStrength > 0.01) {
    layer.applyFlash(bot.flashColor ?? Z4P_PAL.whiteFlash, bot.flashStrength);
  }
  if (bot.isMain) {
    layer.outline(Z4P_PAL.outline);
  } else {
    layer.grid.outline(Z4P_PAL.outline, 1.45);
  }
  if (bot.alpha !== undefined && bot.alpha < 1) {
    layer.scaleAlpha(bot.alpha);
  }
  return layer;
}

/**
 * Computes formation positions for Drone A ('Z', viewer-left) & Drone B ('P', viewer-right) relative to main orb
 */
function getDroneFormationOffsets(
  ux: number,
  uy: number,
  sideDist = 8.6,
  backDist = 3.2
): { ax: number; ay: number; bx: number; by: number } {
  const rx = -uy;
  const ry = ux;
  const isoY = 0.66;
  // First drone ('Z') on +rx (screen-left when facing S/SE/SW), last drone ('P') on -rx (screen-right)
  const ax = -ux * backDist + rx * sideDist;
  const ay = (-uy * backDist + ry * sideDist) * isoY;
  const bx = -ux * backDist - rx * sideDist;
  const by = (-uy * backDist - ry * sideDist) * isoY;
  return { ax, ay, bx, by };
}

/**
 * Returns the glowing tower tip offset in canvas pixels (relative to actor center `(x, y)` drawn
 * at `anchorYRatio` vertical anchor) during Z4P's Super Thunder Signal for exact board-beam alignment.
 */
export function getZ4pSuperTipOffset(
  _dir: Direction8,
  frame: number,
  unitScale = 0.72,
  anchorYRatio = 0.64
): { dxPx: number; dyPx: number } {
  const f = ((frame % 12) + 12) % 12;
  const isFiring = f >= 5 && f <= 7;
  const isCooling = f === 8;
  // Tower fires strictly straight upwards from central vertical tip (no horizontal tilt offset)
  const recoilShakeY = f === 5 ? 0.45 : f === 6 ? -0.2 : f === 7 ? 0.12 : 0;
  const tipBx = 16;
  const tipBy =
    (f >= 3 && f <= 7
      ? isFiring
        ? 8.2
        : 7.9
      : isCooling
      ? 9.1
      : 11.1) + recoilShakeY;

  const dw = SPRITE_SIZE * unitScale;
  const dh = SPRITE_SIZE * unitScale;
  return {
    dxPx: (tipBx - 16) * (dw / 32),
    dyPx: (tipBy - 32 * anchorYRatio) * (dh / 32),
  };
}

/**
 * Renders 1 frame of Z4P's Super ("Thunder Signal"):
 * - f0..2: Main diamond descends while its lower inverted pyramid splits & opens outwards to anchor to ground;
 *          both drones fly upward toward the top Tesla coil.
 * - f3..4: Lower inverted pyramid petals are planted wide into the ground as 4 armored anchors; both drones
 *          latch onto the top Tesla coil while blue-white arcs charge the spire.
 * - f5..7: Grounded tower glows brilliant electric blue-white and fires a lightning signal ONLY straight upwards!
 * - f8..11: Lower inverted pyramid folds shut back into a diamond, thrusters re-ignite, and drones detach back out.
 */
function renderFusedTeslaSuper(
  dir: Direction8,
  ux: number,
  uy: number,
  frame: number
): HTMLCanvasElement {
  const shadow = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const body = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const fx = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const cx = 16;
  const groundY = 27.0;
  const rxVec = -uy;
  const ryVec = ux;

  // Approach & split-back phases (f0..2, f9..11)
  if (frame <= 2 || frame >= 9) {
    const fuseT =
      frame === 0
        ? 0.25
        : frame === 1
        ? 0.62
        : frame === 2
        ? 0.94
        : frame === 9
        ? 0.72
        : frame === 10
        ? 0.36
        : 0.1;
    const baseMainY =
      frame === 0
        ? 20.5
        : frame === 1
        ? 21.2
        : frame === 2
        ? 21.8
        : frame === 9
        ? 21.3
        : frame === 10
        ? 20.8
        : 20.3;
    const lowerOpenT = frame === 0 ? 0 : frame === 1 ? 0.38 : frame === 2 ? 0.78 : frame === 9 ? 0.42 : frame === 10 ? 0.14 : 0;

    // Main body diamond (with lower inverted pyramid beginning to open / closing back)
    const mainLayer = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
    const topH = 4.15;
    const botH = 4.65;
    if (lowerOpenT <= 0.1) {
      drawThrusterExhaust(fx, shadow, cx, baseMainY + botH - 0.15, groundY, 1.0, frame >= 9 ? 1.25 : 0.9);
    }
    draw3dDiamondBody(
      mainLayer,
      cx,
      baseMainY,
      5.0,
      topH,
      botH,
      ux,
      uy,
      0.4 + fuseT * 0.5,
      false,
      lowerOpenT,
      groundY - 0.15,
      shadow
    );
    drawArcReactor(mainLayer, cx, baseMainY, 5.0, 4.3, ux, uy, 1.45, 1.2 + fuseT * 0.4, true, false);
    drawTeslaCoil(
      mainLayer,
      fx,
      cx,
      baseMainY - topH + 0.25,
      3.95 + fuseT * 3.8,
      1.3,
      0,
      4.5,
      frame * 2.1 + 1,
      1.2 + fuseT * 0.6,
      false,
      false
    );
    drawEtchedCodeName(
      mainLayer.grid,
      mainLayer.sx(cx + ux * 0.95),
      mainLayer.sy(baseMainY - topH * 0.36),
      '4',
      hex('#050e15'),
      [147, 197, 253, 195],
      0
    );
    if (frame === 2) {
      mainLayer.applyFlash(Z4P_PAL.cyanWhiteFlash, 0.28);
    }
    mainLayer.outline(Z4P_PAL.outline);

    // Drones climb HIGH toward the top Tesla coil as they converge inward!
    const { ax, ay, bx, by } = getDroneFormationOffsets(ux, uy, 8.6 * (1 - fuseT * 0.55), 3.2 * (1 - fuseT * 0.85));
    const climbUpY = fuseT * 7.4;

    const droneA: BotSpritePose = {
      x: cx + ax,
      y: baseMainY + ay - climbUpY,
      rx: 2.75,
      ry: 2.35,
      ux,
      uy,
      isMain: false,
      tiltX: -ax * 0.06,
      thrusterStrength: fuseT > 0.85 ? 0.35 : 1.2,
      thrusterDirX: (cx - (cx + ax)) * 0.12,
      thrusterDirY: 0.25,
      glow: 1.15 + fuseT * 0.45,
      sparkSeed: frame * 3.1 + 4,
      sparkStrength: 1.0 + fuseT * 0.5,
      flashStrength: frame === 2 ? 0.38 : 0,
      flashColor: Z4P_PAL.cyanWhiteFlash,
      etchChar: 'Z',
    };

    const droneB: BotSpritePose = {
      x: cx + bx,
      y: baseMainY + by - climbUpY,
      rx: 2.75,
      ry: 2.35,
      ux,
      uy,
      isMain: false,
      tiltX: -bx * 0.06,
      thrusterStrength: fuseT > 0.85 ? 0.35 : 1.2,
      thrusterDirX: (cx - (cx + bx)) * 0.12,
      thrusterDirY: 0.25,
      glow: 1.15 + fuseT * 0.45,
      sparkSeed: frame * 3.7 + 7,
      sparkStrength: 1.0 + fuseT * 0.5,
      flashStrength: frame === 2 ? 0.38 : 0,
      flashColor: Z4P_PAL.cyanWhiteFlash,
      etchChar: 'P',
    };

    const coilTargetY = baseMainY - topH - 2.6 - fuseT * 2.5;
    drawJaggedArc(fx, cx, coilTargetY, droneA.x, droneA.y - 1.5, frame * 2.5 + 1, 0.75, true);
    drawJaggedArc(fx, cx, coilTargetY, droneB.x, droneB.y - 1.5, frame * 2.5 + 5, 0.75, false);

    const layers: Array<{ y: number; grid: ScaledPixelGrid }> = [
      { y: baseMainY, grid: mainLayer },
      { y: droneA.y, grid: renderBotLayer(droneA, fx, shadow, groundY, 0.62) },
      { y: droneB.y, grid: renderBotLayer(droneB, fx, shadow, groundY, 0.62) },
    ];
    layers.sort((a, b) => a.y - b.y);

    const out = shadow.toCanvas();
    const ctx = out.getContext('2d');
    if (ctx) {
      for (const l of layers) ctx.drawImage(l.grid.toCanvas(), 0, 0);
      ctx.drawImage(fx.toCanvas(), 0, 0);
    }
    void dir;
    return out;
  }

  // Frames 3..8: Grounded diamond with lower inverted pyramid opened outwards into 4 anchors,
  // central tall Tesla coil, both drones docked onto the TOP Tesla coil, firing ONLY straight upwards!
  const isFiring = frame >= 5 && frame <= 7;
  const isCooling = frame === 8;
  const shakeY = frame === 5 ? 0.45 : frame === 6 ? -0.2 : frame === 7 ? 0.12 : 0;
  const tx = cx;
  const ty = (isCooling ? 21.1 : 21.8) + shakeY;
  const openT = isCooling ? 0.52 : 1.0;

  if (isCooling) {
    drawThrusterExhaust(fx, shadow, tx, ty + 4.4, groundY + 0.2, 1.25, 1.0);
  } else {
    shadow.ellipse(tx, groundY + 0.15, 7.8, 2.5, Z4P_PAL.shadowGround, true);
    if (frame === 3 || isFiring) {
      fx.ring(tx, groundY - 0.1, isFiring ? 8.2 : 6.8, isFiring ? 2.6 : 2.1, 0.45, Z4P_PAL.sparkCyan, true);
    }
    if (frame === 3 || frame === 5) {
      fx.ellipse(tx - 5.4, groundY, 2.2, 0.85, Z4P_PAL.dustLit, true);
      fx.ellipse(tx + 5.4, groundY, 2.2, 0.85, Z4P_PAL.dustLit, true);
    }
  }

  // Main 3D diamond body with lower inverted pyramid OPENED OUTWARDS acting as ground anchors!
  const mainTopH = 4.2;
  const mainBotH = 4.8;
  draw3dDiamondBody(
    body,
    tx,
    ty,
    5.2,
    mainTopH,
    mainBotH,
    ux,
    uy,
    isFiring ? 1.0 : 0.48,
    false,
    openT,
    groundY - 0.15,
    shadow
  );
  drawArcReactor(body, tx, ty, 5.2, 4.4, ux, uy, 1.85, isFiring ? 1.8 : 1.35, true, false);
  drawEtchedCodeName(
    body.grid,
    body.sx(tx + ux * 0.95),
    body.sy(ty - mainTopH * 0.36),
    '4',
    hex('#050e15'),
    [147, 197, 253, 195],
    0
  );

  // Tall vertical central Tesla coil spire rising straight upward from diamond crown
  const coilBaseY = ty - mainTopH + 0.2;
  const coilH = isFiring ? 9.6 : isCooling ? 8.1 : 9.9;
  const towerTip = drawTeslaCoil(
    body,
    fx,
    tx,
    coilBaseY,
    coilH,
    1.75,
    0,
    6.5,
    frame * 2.7,
    isFiring ? 2.2 : 1.35,
    false,
    isFiring
  );

  // Heavy capacitor rings around central vertical spire
  for (const frac of [0.26, 0.56, 0.84]) {
    const ryPos = coilBaseY - coilH * frac;
    const rw = 2.35 - frac * 0.65;
    body.ellipse(tx, ryPos, rw, 0.62, isFiring ? Z4P_PAL.sparkCore : Z4P_PAL.shellHi);
    body.ellipse(tx, ryPos - 0.14, rw * 0.7, 0.32, isFiring ? Z4P_PAL.sparkCore : Z4P_PAL.sparkGold);
  }

  // Drones 'Z' and 'P' ATTACHED HIGH ON THE TOP TESLA COIL (not low on the main core!)
  const dockSpan = isCooling ? 4.8 : 3.9;
  const dockY = coilBaseY - coilH * 0.68;
  const sideNodes = [
    { sx: rxVec * dockSpan, sy: ryVec * dockSpan * 0.32, ch: 'Z' },
    { sx: -rxVec * dockSpan, sy: -ryVec * dockSpan * 0.32, ch: 'P' },
  ];
  for (let i = 0; i < sideNodes.length; i++) {
    const nx = tx + sideNodes[i].sx;
    const ny = dockY + sideNodes[i].sy;
    const outLean = (sideNodes[i].sx === 0 ? (i === 0 ? -1 : 1) : Math.sign(sideNodes[i].sx)) * 1.1;

    // Upper coil clamping brackets latching both drones onto the top Tesla coil ring
    body.line(tx, dockY + 0.3, nx, ny + 0.25, Z4P_PAL.shellDark);
    body.line(tx, dockY - 0.2, nx, ny - 0.25, Z4P_PAL.shellLit);
    body.line(tx, dockY, nx, ny, Z4P_PAL.sparkGold);

    // Cute docked 3D diamond drone pod
    draw3dDiamondBody(body, nx, ny, 2.55, 2.05, 2.15, ux, uy, isFiring ? 1.0 : 0.45, false);
    drawArcReactor(body, nx, ny, 2.55, 2.1, ux, uy, 0.78, isFiring ? 1.7 : 1.25, false, false);
    const sideTip = drawTeslaCoil(
      body,
      fx,
      nx,
      ny - 1.85,
      2.65,
      0.65,
      outLean,
      2.5,
      frame * 3.1 + i * 2.2,
      isFiring ? 1.6 : 1.0,
      false,
      isFiring
    );
    drawEtchedCodeName(
      body.grid,
      body.sx(nx + ux * 0.38),
      body.sy(ny - 2.05 * 0.32),
      sideNodes[i].ch,
      hex('#050e15'),
      [147, 197, 253, 195],
      0
    );
    // Blue-white electric arcs bridging docked drones straight into the crown tip!
    drawJaggedArc(
      fx,
      sideTip.tipX,
      sideTip.tipY,
      towerTip.tipX,
      towerTip.tipY + 0.3,
      frame * 4.3 + i * 5.1,
      0.65,
      i === 0
    );
  }

  // Frames 6–8 (0-indexed 5–7): Structure glows bright white-blue + vertical signal muzzle firing ONLY straight upwards!
  if (isFiring) {
    body.applyFlash(frame === 6 ? Z4P_PAL.whiteFlash : Z4P_PAL.cyanWhiteFlash, frame === 6 ? 0.88 : 0.72);
    fx.ellipse(towerTip.tipX, towerTip.tipY, 2.45, 2.45, Z4P_PAL.sparkCyan, true);
    fx.ellipse(towerTip.tipX, towerTip.tipY, 1.55, 1.55, Z4P_PAL.sparkGold, true);
    fx.ellipse(towerTip.tipX, towerTip.tipY, 0.95, 0.95, Z4P_PAL.sparkCore, true);
    // Pure straight-upward muzzle bolt stub (vertical only, zero forward tilt)
    fx.line(towerTip.tipX - 0.4, towerTip.tipY, towerTip.tipX - 0.4, Math.max(0.5, towerTip.tipY - 5.0), Z4P_PAL.sparkGold);
    fx.line(towerTip.tipX + 0.4, towerTip.tipY, towerTip.tipX + 0.4, Math.max(0.5, towerTip.tipY - 5.0), Z4P_PAL.sparkGold);
    fx.line(towerTip.tipX, towerTip.tipY, towerTip.tipX, Math.max(0.2, towerTip.tipY - 6.2), Z4P_PAL.sparkCore);
  } else if (isCooling) {
    body.applyFlash(Z4P_PAL.cyanWhiteFlash, 0.25);
  }

  body.outline(Z4P_PAL.outline);

  const out = shadow.toCanvas();
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.drawImage(body.toCanvas(), 0, 0);
    ctx.drawImage(fx.toCanvas(), 0, 0);
  }
  return out;
}

const z4pCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..7 standard, 0..11 super) of Z4P in any 8 direction and animation state
 */
export function drawZ4pDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number,
  options?: Z4pRenderOptions
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const hideUfo = Boolean(options?.hideCarryUfo);
  const key = `z4p_v4_${dir}_${state}_${frame}${hideUfo ? '_noufo' : ''}`;
  const cached = z4pCache.get(key);
  if (cached) return cached;

  const info = DIRECTION_MAP[dir];
  const rad = (info.degrees * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const rxVec = -uy;
  const ryVec = ux;

  // Special fused multi-stage render for SUPER
  if (state === 'super') {
    const out = renderFusedTeslaSuper(dir, ux, uy, frame);
    z4pCache.set(key, out);
    return out;
  }

  const shadow = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const fx = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const cx = 16;
  const groundY = 26.8;

  // Compute poses for main body + Drone A (left) + Drone B (right)
  let mainX = cx;
  let mainY = 20.3;
  let mainTiltX = ux * 0.2;
  let mainThruster = 1.0;
  let mainTdx = 0;
  let mainTdy = 0;
  let mainGlow = 1.0;
  let mainSpark = 0.85;
  let mainFlash = 0;
  let mainFlashCol: ColorRGBA = Z4P_PAL.whiteFlash;
  let mainDead = false;
  let mainCracked = false;

  // Out-of-sync idle bobs
  const bobMain = Math.sin((frame / 8) * Math.PI * 2) * 0.6;
  const bobA = Math.sin((frame / 8) * Math.PI * 2 + 2.05) * 0.55;
  const bobB = Math.sin((frame / 8) * Math.PI * 2 + 4.35) * 0.55;

  const baseForm = getDroneFormationOffsets(ux, uy, 8.6, 3.2);
  let ax = cx + baseForm.ax;
  let ay = mainY + baseForm.ay;
  let bx = cx + baseForm.bx;
  let by = mainY + baseForm.by;

  let tiltA = 0;
  let tiltB = 0;
  let thrustA = 0.88;
  let thrustB = 0.88;
  let tdxA = 0;
  let tdyA = 0;
  let tdxB = 0;
  let tdyB = 0;
  let glowA = 1.0;
  let glowB = 1.0;
  let sparkA = 0.45;
  let sparkB = 0.45;
  let flashA = 0;
  let flashB = 0;
  let alphaA = 1;
  let alphaB = 1;
  let deadA = false;
  let deadB = false;
  let flareA = false;
  let flareB = false;
  let fireA = false;
  let fireB = false;

  let carryUfoPos: { ufoX: number; ufoY: number; beam: number; tilt: number } | null = null;
  let showSurprise = false;

  if (state === 'idle') {
    // Lift hover base slightly during idle orbit so front-sweeping drone thruster stays well clear of floor
    mainY = 19.7 + bobMain * 0.85;
    const orbitRad = (frame / 8) * Math.PI * 2;
    const cosO = Math.cos(orbitRad);
    const sinO = Math.sin(orbitRad);
    const uaX = baseForm.ax;
    const uaY = baseForm.ay / 0.66;
    const ubX = baseForm.bx;
    const ubY = baseForm.by / 0.66;
    const orbitIsoY = 0.44;
    ax = mainX + (uaX * cosO - uaY * sinO);
    ay = mainY + (uaX * sinO + uaY * cosO) * orbitIsoY + bobA * 0.55;
    bx = mainX + (ubX * cosO - ubY * sinO);
    by = mainY + (ubX * sinO + ubY * cosO) * orbitIsoY + bobB * 0.55;
    mainSpark = frame % 2 === 0 ? 1.05 : 0.72;
    // Tiny crackling sparks between central coil and orbiting drones
    if (frame === 1 || frame === 4) {
      drawJaggedArc(fx, mainX, mainY - 7.8, ax, ay - 3.6, frame * 3.1, 0.55, true);
    }
    if (frame === 2 || frame === 6) {
      drawJaggedArc(fx, mainX, mainY - 7.8, bx, by - 3.6, frame * 4.3, 0.55, false);
    }
  } else if (state === 'move') {
    // {HOP FLAVOR}: main body boosts forward in a quick arc, drones trail in tight V, then re-form
    const mainAlong = [0, -0.9, 1.8, 3.1, 2.2, 0.8, 0.2, 0][frame];
    const mainLift = [0, 0.5, -1.5, -2.3, -1.2, 0.3, -0.1, 0][frame];
    mainX = cx + ux * mainAlong;
    mainY = 20.3 + uy * mainAlong * 0.55 + mainLift;
    mainTiltX = ux * (frame >= 2 && frame <= 4 ? 1.1 : -0.3);
    mainThruster = frame >= 1 && frame <= 4 ? 1.55 : 1.0;
    mainTdx = -ux * (frame >= 2 && frame <= 4 ? 1.35 : 0);
    mainTdy = -uy * (frame >= 2 && frame <= 4 ? 0.5 : 0);

    // Drones lag behind main body & tighten into V on f2..f4 before flaring back out
    const droneLagDist = [0, 0.2, 3.6, 5.2, 4.4, 2.0, 0.5, 0][frame];
    const spreadScale = [1.0, 1.05, 0.62, 0.5, 0.6, 0.84, 0.96, 1.0][frame];
    const dForm = getDroneFormationOffsets(ux, uy, 8.6 * spreadScale, 3.2 + droneLagDist);
    const dLift = [0, 0.1, -0.6, -1.6, -1.2, -0.3, 0.1, 0][frame];
    ax = mainX + dForm.ax;
    ay = mainY + dForm.ay + dLift;
    bx = mainX + dForm.bx;
    by = mainY + dForm.by + dLift;
    thrustA = thrustB = frame >= 2 && frame <= 5 ? 1.4 : 0.9;
    tdxA = tdxB = -ux * (frame >= 2 && frame <= 5 ? 1.1 : 0);
    tdyA = tdyB = -uy * (frame >= 2 && frame <= 5 ? 0.4 : 0);

    if (frame === 5) {
      // Braking hover air-cushion ring
      fx.ellipse(mainX, groundY - 0.5, 4.2, 1.4, Z4P_PAL.dustLit, true);
    }
  } else if (state === 'attack') {
    mainY += bobMain * 0.4;
    if (frame === 0) {
      // Main body leans coil back slightly to prep command
      mainTiltX = -ux * 0.95;
      mainSpark = 1.15;
    } else if (frame === 1) {
      // Main body flicks its coil forward sharply to give the order!
      mainTiltX = ux * 1.65;
      mainSpark = 1.55;
      mainGlow = 1.35;
      const tipX = mainX + mainTiltX;
      const tipY = mainY - 8.1;
      fx.ring(tipX, tipY, 1.6, 1.6, 0.45, Z4P_PAL.sparkYellow, true);
      drawJaggedArc(fx, tipX, tipY, ax, ay - 3.6, 9, 0.45, true);
      drawJaggedArc(fx, tipX, tipY, bx, by - 3.6, 14, 0.45, true);
    } else if (frame === 2 || frame === 3) {
      // Drone A flares & fires short arc + recoil (f2 = flare+fire, f3 = recoil kick)
      const shiftA = frame === 2 ? 1.4 : -1.35;
      ax += ux * shiftA;
      ay += uy * shiftA * 0.55 - (frame === 2 ? 0.4 : 0);
      tiltA = frame === 2 ? ux * 0.6 : -ux * 0.7;
      flareA = true;
      fireA = frame === 2 || frame === 3;
      glowA = 1.6;
      sparkA = 1.45;
      thrustA = frame === 3 ? 1.3 : 1.1;
      // Drone B subtly coils ready
      bx -= ux * 0.4;
    } else if (frame === 4 || frame === 5) {
      // Drone B flares & fires short arc + recoil (f4 = flare+fire, f5 = recoil kick)
      const shiftB = frame === 4 ? 1.4 : -1.35;
      bx += ux * shiftB;
      by += uy * shiftB * 0.55 - (frame === 4 ? 0.4 : 0);
      tiltB = frame === 4 ? ux * 0.6 : -ux * 0.7;
      flareB = true;
      fireB = frame === 4 || frame === 5;
      glowB = 1.6;
      sparkB = 1.45;
      thrustB = frame === 5 ? 1.3 : 1.1;
      // Drone A recovers back toward formation
      ax -= ux * (frame === 4 ? 0.55 : 0.2);
    } else {
      // f6–7: settle smoothly back to formation
      ax += ux * (frame === 6 ? -0.25 : 0);
      bx += ux * (frame === 6 ? -0.25 : 0);
    }
  } else if (state === 'passive') {
    // Chain Lightning: f0..5 ring arcs hop clockwise spot-to-spot around body, drones flash when passed!
    mainY += bobMain * 0.55;
    ay += bobA * 0.6;
    by += bobB * 0.6;

    if (frame <= 5) {
      mainSpark = 1.7;
      mainGlow = 1.4;
      const ringRadius = 9.0;
      const a0 = rad + frame * (Math.PI / 3);
      const a1 = rad + (frame + 1) * (Math.PI / 3);
      const a2 = rad + (frame + 2) * (Math.PI / 3);

      const p0x = mainX + Math.cos(a0) * ringRadius;
      const p0y = mainY - 1.2 + Math.sin(a0) * ringRadius * 0.58;
      const p1x = mainX + Math.cos(a1) * ringRadius;
      const p1y = mainY - 1.2 + Math.sin(a1) * ringRadius * 0.58;
      const p2x = mainX + Math.cos(a2) * ringRadius * 0.85;
      const p2y = mainY - 1.2 + Math.sin(a2) * ringRadius * 0.5;

      // Coil head emits arc out to ring spot p0 -> hops to p1 -> trails toward p2
      const coilTipX = mainX + mainTiltX;
      const coilTipY = mainY - 8.1;
      drawJaggedArc(fx, coilTipX, coilTipY, p0x, p0y, frame * 5.2 + 1, 0.85, false);
      drawJaggedArc(fx, p0x, p0y, p1x, p1y, frame * 5.2 + 7, 0.9, true);
      if (frame >= 1) {
        drawJaggedArc(fx, p1x, p1y, p2x, p2y, frame * 5.2 + 13, 0.65, false);
      }
      fx.ellipse(p0x, p0y, 0.95, 0.95, Z4P_PAL.sparkCore, true);
      fx.ellipse(p1x, p1y, 0.85, 0.85, Z4P_PAL.sparkCyan, true);

      // Check angular proximity to Drone A and Drone B -> flash the drone as arc passes through it!
      const angA = Math.atan2((ay - mainY) / 0.66, ax - mainX);
      const angB = Math.atan2((by - mainY) / 0.66, bx - mainX);
      const angDiff = (x: number, y: number) => {
        let d = (x - y) % (Math.PI * 2);
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        return Math.abs(d);
      };
      if (angDiff(a0, angA) < 1.15 || angDiff(a1, angA) < 0.85) {
        flashA = 0.72;
        glowA = 1.65;
        sparkA = 1.5;
        drawJaggedArc(fx, p0x, p0y, ax, ay - 2.5, frame * 2.1 + 3, 0.5, false);
      }
      if (angDiff(a0, angB) < 1.15 || angDiff(a1, angB) < 0.85) {
        flashB = 0.72;
        glowB = 1.65;
        sparkB = 1.5;
        drawJaggedArc(fx, p0x, p0y, bx, by - 2.5, frame * 2.7 + 9, 0.5, false);
      }
    } else {
      // f6..7: arcs fade and sparks settle cleanly around coil head
      mainSpark = frame === 6 ? 0.95 : 0.6;
      const settleR = frame === 6 ? 6.5 : 4.2;
      for (let i = 0; i < 4; i++) {
        const a = rad + (i * Math.PI) / 2 + frame * 0.4;
        fx.blend(mainX + Math.cos(a) * settleR, mainY - 3 + Math.sin(a) * settleR * 0.5, Z4P_PAL.sparkCyan);
      }
    }
  } else if (state === 'hit') {
    // Main body jolts back, drones scatter outward a pixel & flicker + sparks, then snap back
    const jolt = [-1.4, -1.9, -1.3, -0.7, -0.35, 0.2, 0, 0][frame];
    mainX += ux * jolt;
    mainY += uy * jolt * 0.45 + (frame <= 2 ? -0.5 : 0);
    mainTiltX = -ux * (frame <= 3 ? 1.1 : 0.2);

    const scatter = [1.2, 2.2, 1.9, 1.3, 0.8, 0.25, 0, 0][frame];
    ax += (-rxVec * scatter) + (frame === 1 ? -0.6 : 0.4);
    ay += (-ryVec * scatter * 0.65) + (frame === 2 ? -0.9 : 0.3);
    bx += (rxVec * scatter) + (frame === 2 ? 0.6 : -0.3);
    by += (ryVec * scatter * 0.65) + (frame === 1 ? 0.7 : -0.4);

    if (frame === 1 || frame === 2) {
      mainFlash = frame === 1 ? 0.88 : 0.62;
      flashA = frame === 1 ? 0.85 : 0.45;
      flashB = frame === 2 ? 0.85 : 0.45;
      alphaA = frame === 2 ? 0.52 : 1;
      alphaB = frame === 1 ? 0.6 : 1;
      for (let s = 0; s < 5; s++) {
        const sa = rad + (s - 2) * 0.95 + frame;
        fx.blend(mainX + Math.cos(sa) * 5.2, mainY + Math.sin(sa) * 3.4, s % 2 === 0 ? Z4P_PAL.sparkYellow : Z4P_PAL.sparkCore);
      }
    } else if (frame === 5) {
      // Snap back into formation spark cue
      fx.blend(ax, ay - 2.6, Z4P_PAL.sparkCyan);
      fx.blend(bx, by - 2.6, Z4P_PAL.sparkCyan);
    }
  } else if (state === 'death') {
    // Drones lose power first (f0-2), flicker and fall; main body's coil cracks & sparks, drops & falls apart (f3-7)
    const droneGroundY = groundY - 1.35;
    if (frame === 0) {
      // Drones lose power & drop slightly while flickering
      deadA = true;
      deadB = true;
      thrustA = thrustB = 0;
      alphaA = 0.58;
      alphaB = 0.78;
      ay = Math.min(droneGroundY - 1.8, ay + 2.5);
      by = Math.min(droneGroundY - 1.5, by + 2.1);
      mainSpark = 1.4;
    } else if (frame === 1) {
      // Drones hit the ground left and right; main coil cracks & sparks!
      deadA = true;
      deadB = true;
      thrustA = thrustB = 0;
      ay = droneGroundY;
      by = droneGroundY;
      fx.ellipse(ax, droneGroundY + 1.2, 2.8, 1.0, Z4P_PAL.dustLit, true);
      fx.ellipse(bx, droneGroundY + 1.2, 2.8, 1.0, Z4P_PAL.dustLit, true);
      mainCracked = true;
      mainY += 1.4;
      mainThruster = 0.35;
      mainSpark = 1.6;
      fx.line(mainX - 1.2, mainY - 6.0, mainX + 1.4, mainY - 7.4, Z4P_PAL.sparkYellow);
    } else if (frame === 2) {
      // Main body drops downward as coil snaps & thruster dies
      deadA = true;
      deadB = true;
      thrustA = thrustB = 0;
      ay = droneGroundY + 0.3;
      by = droneGroundY + 0.3;
      mainCracked = true;
      mainY = groundY - 3.6;
      mainThruster = 0;
      mainSpark = 1.1;
      mainFlash = 0.35;
      fx.ellipse(mainX, groundY, 4.5, 1.5, Z4P_PAL.dustMid, true);
    } else {
      // Frames 3..7: Broken drones rest beside a small pile of gunmetal parts + bent snapped coil
      const bodyLayer = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
      const pileAlpha = frame >= 6 ? (frame === 6 ? 0.85 : 0.78) : 1;

      // Ground shadow beneath wreckage pile
      shadow.ellipse(cx, groundY + 0.3, 6.2, 1.9, Z4P_PAL.shadowGround, true);

      // Two broken miniature diamond drones resting left ('Z') & right ('P')
      const dAPos: BotSpritePose = {
        x: cx - 7.4,
        y: droneGroundY + 0.5,
        rx: 2.65,
        ry: 1.95,
        ux,
        uy,
        isMain: false,
        tiltX: -0.95,
        thrusterStrength: 0,
        thrusterDirX: 0,
        thrusterDirY: 0,
        glow: 0,
        sparkSeed: 0,
        sparkStrength: 0,
        flashStrength: 0,
        dead: true,
        alpha: pileAlpha,
        etchChar: 'Z',
      };
      const dBPos: BotSpritePose = {
        x: cx + 7.4,
        y: droneGroundY + 0.4,
        rx: 2.65,
        ry: 1.95,
        ux,
        uy,
        isMain: false,
        tiltX: 1.05,
        thrusterStrength: 0,
        thrusterDirX: 0,
        thrusterDirY: 0,
        glow: 0,
        sparkSeed: 0,
        sparkStrength: 0,
        flashStrength: 0,
        dead: true,
        alpha: pileAlpha,
        etchChar: 'P',
      };
      const dALayer = renderBotLayer(dAPos, fx, shadow, groundY, 0.5);
      const dBLayer = renderBotLayer(dBPos, fx, shadow, groundY, 0.5);

      // Main diamond fallen apart into sharp faceted slate-teal pyramid shards, dark reactor ring & bent copper coil
      fillFacetTriangle(bodyLayer, { x: cx - 4.4, y: groundY - 0.1 }, { x: cx - 0.6, y: groundY - 0.5 }, { x: cx - 2.3, y: groundY - 2.3 }, () => Z4P_PAL.shellDark);
      fillFacetTriangle(bodyLayer, { x: cx - 2.3, y: groundY - 2.3 }, { x: cx - 0.6, y: groundY - 0.5 }, { x: cx - 1.2, y: groundY - 1.7 }, () => Z4P_PAL.shellMid);
      fillFacetTriangle(bodyLayer, { x: cx + 0.6, y: groundY - 0.3 }, { x: cx + 4.3, y: groundY - 0.1 }, { x: cx + 2.2, y: groundY - 2.0 }, () => Z4P_PAL.shellDeep);
      fillFacetTriangle(bodyLayer, { x: cx + 0.6, y: groundY - 0.3 }, { x: cx + 2.2, y: groundY - 2.0 }, { x: cx + 1.0, y: groundY - 1.2 }, () => Z4P_PAL.shellDark);
      // Darkened broken arc reactor ring
      bodyLayer.ellipse(cx + 0.1, groundY - 0.85, 1.35, 0.95, Z4P_PAL.voidCore);
      bodyLayer.ellipse(cx + 0.1, groundY - 0.85, 0.75, 0.52, Z4P_PAL.deadLens);
      // Snapped copper-wound coil cylinder lying on its side
      bodyLayer.line(cx - 2.4, groundY - 2.1, cx + 1.3, groundY - 1.6, Z4P_PAL.copperDark);
      bodyLayer.line(cx - 2.0, groundY - 2.3, cx + 1.1, groundY - 1.8, Z4P_PAL.copperLit);
      bodyLayer.ellipse(cx + 1.4, groundY - 1.7, 0.8, 0.55, Z4P_PAL.shellMid);

      if (frame === 3 || frame === 4) {
        fx.ellipse(cx, groundY + 0.1, 5.8 - (frame - 3), 1.8, Z4P_PAL.dustLit, true);
        fx.blend(cx - 0.5, groundY - 2.7, Z4P_PAL.sparkGold);
        fx.blend(cx + 2.2, groundY - 1.6, Z4P_PAL.sparkCore);
      }

      bodyLayer.outline(Z4P_PAL.outline);
      if (pileAlpha < 1) bodyLayer.scaleAlpha(pileAlpha);

      const out = shadow.toCanvas();
      const ctx = out.getContext('2d');
      if (ctx) {
        ctx.drawImage(dALayer.toCanvas(), 0, 0);
        ctx.drawImage(dBLayer.toCanvas(), 0, 0);
        ctx.drawImage(bodyLayer.toCanvas(), 0, 0);
        ctx.drawImage(fx.toCanvas(), 0, 0);
      }
      return out;
    }
  } else if (state === 'lift') {
    const hoverRise = [0, 0, -0.5, -1.6, -3.0, -3.5, -3.4, -3.3][frame];
    const sway = [0, 0, 0, 0, 0, -0.5, 0.5, 0][frame];
    mainX = cx + sway;
    mainY = 20.3 + hoverRise;
    ax = mainX + baseForm.ax * (frame >= 3 ? 0.86 : 1.0);
    ay = mainY + baseForm.ay + (frame >= 3 ? -0.4 : 0);
    bx = mainX + baseForm.bx * (frame >= 3 ? 0.86 : 1.0);
    by = mainY + baseForm.by + (frame >= 3 ? -0.4 : 0);
    mainThruster = frame <= 1 ? 1.0 : 0.45;
    thrustA = thrustB = frame <= 1 ? 0.88 : 0.35;
    showSurprise = frame === 1;
    const ufoEnterY = frame === 0 ? 3.5 : 5.4;
    const beam = frame === 0 ? 0 : frame === 1 ? 0.45 : frame <= 3 ? 0.85 : 1.0;
    carryUfoPos = { ufoX: cx + sway * 0.5, ufoY: ufoEnterY, beam, tilt: sway * 0.35 };
  } else if (state === 'float') {
    const swayX = Math.sin((frame / 8) * Math.PI * 2) * 1.1;
    const swayY = Math.cos((frame / 8) * Math.PI * 4) * 0.55;
    mainX = cx + swayX;
    mainY = 16.8 + swayY;
    const lagX = Math.sin(((frame - 1) / 8) * Math.PI * 2) * 1.3;
    ax = cx + lagX + baseForm.ax * 0.88;
    ay = mainY + baseForm.ay - 0.3;
    bx = cx + lagX + baseForm.bx * 0.88;
    by = mainY + baseForm.by - 0.3;
    mainThruster = 0.42;
    thrustA = thrustB = 0.35;
    carryUfoPos = { ufoX: cx + swayX * 0.45, ufoY: 5.2, beam: 1.0, tilt: swayX * 0.3 };
  } else if (state === 'drop') {
    const dropY = [-4.2, -3.5, -1.2, 1.3, -0.5, 0.25, 0, 0][frame];
    mainY = 20.3 + dropY;
    ay = mainY + baseForm.ay + (frame <= 2 ? -0.6 : frame === 3 ? 0.5 : 0);
    by = mainY + baseForm.by + (frame <= 2 ? -0.6 : frame === 3 ? 0.5 : 0);
    mainThruster = frame === 3 || frame === 4 ? 1.6 : 1.0;
    thrustA = thrustB = frame === 3 || frame === 4 ? 1.45 : 0.88;
    if (frame === 3 || frame === 4) {
      fx.ellipse(mainX, groundY, frame === 3 ? 6.2 : 7.0, 1.8, Z4P_PAL.dustLit, true);
    }
  }

  const mainPos: BotSpritePose = {
    x: mainX,
    y: mainY,
    rx: 5.0,
    ry: 4.45,
    ux,
    uy,
    isMain: true,
    tiltX: mainTiltX,
    thrusterStrength: mainThruster,
    thrusterDirX: mainTdx,
    thrusterDirY: mainTdy,
    glow: mainGlow,
    sparkSeed: frame * 1.9 + 2,
    sparkStrength: mainSpark,
    flashStrength: mainFlash,
    flashColor: mainFlashCol,
    dead: mainDead,
    crackedCoil: mainCracked,
    etchChar: '4',
  };

  const droneAPos: BotSpritePose = {
    x: ax,
    y: ay,
    rx: 2.75,
    ry: 2.35,
    ux,
    uy,
    isMain: false,
    tiltX: tiltA,
    thrusterStrength: thrustA,
    thrusterDirX: tdxA,
    thrusterDirY: tdyA,
    glow: glowA,
    sparkSeed: frame * 2.3 + 5,
    sparkStrength: sparkA,
    flashStrength: flashA,
    alpha: alphaA,
    dead: deadA,
    lensFlare: flareA,
    shortFireArc: fireA,
    etchChar: 'Z',
  };

  const droneBPos: BotSpritePose = {
    x: bx,
    y: by,
    rx: 2.75,
    ry: 2.35,
    ux,
    uy,
    isMain: false,
    tiltX: tiltB,
    thrusterStrength: thrustB,
    thrusterDirX: tdxB,
    thrusterDirY: tdyB,
    glow: glowB,
    sparkSeed: frame * 2.9 + 9,
    sparkStrength: sparkB,
    flashStrength: flashB,
    alpha: alphaB,
    dead: deadB,
    lensFlare: flareB,
    shortFireArc: fireB,
    etchChar: 'P',
  };

  // Depth-sort all 3 bots cleanly by Y so background pods tuck behind main orb & foreground pods layer cleanly in front
  const sorted = [
    { y: mainPos.y, grid: renderBotLayer(mainPos, fx, shadow, groundY, 1.0) },
    { y: droneAPos.y, grid: renderBotLayer(droneAPos, fx, shadow, groundY, 0.58) },
    { y: droneBPos.y, grid: renderBotLayer(droneBPos, fx, shadow, groundY, 0.58) },
  ].sort((a, b) => a.y - b.y);

  if (showSurprise) {
    fx.line(mainX + 4.8, mainY - 10.5, mainX + 4.8, mainY - 7.8, Z4P_PAL.surpriseGold);
    fx.set(mainX + 4.8, mainY - 6.7, Z4P_PAL.surpriseGold);
  }

  const out = shadow.toCanvas();
  const ctx = out.getContext('2d');
  if (ctx) {
    if (carryUfoPos && !hideUfo) {
      const ufoBg = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
      const ufoLight = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
      const ufoLayer = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
      drawMachineUfoAndBeam(ufoBg, ufoLight, ufoLayer, {
        ufoX: carryUfoPos.ufoX,
        ufoY: carryUfoPos.ufoY,
        targetX: mainX,
        targetY: mainY + 2.5,
        targetTopY: mainY - 7.5,
        tilt: carryUfoPos.tilt,
        beamStrength: carryUfoPos.beam,
        frame,
        beamBottomRx: 10.5,
        ufoScale: 1.0,
      });
      ctx.drawImage(ufoBg.toCanvas(), 0, 0);
      for (const s of sorted) {
        ctx.drawImage(s.grid.toCanvas(), 0, 0);
      }
      ctx.drawImage(fx.toCanvas(), 0, 0);
      ctx.drawImage(ufoLight.toCanvas(), 0, 0);
      ctx.drawImage(ufoLayer.toCanvas(), 0, 0);
    } else {
      for (const s of sorted) {
        ctx.drawImage(s.grid.toCanvas(), 0, 0);
      }
      ctx.drawImage(fx.toCanvas(), 0, 0);
    }
  }

  void mirrorCanvasX;
  z4pCache.set(key, out);
  return out;
}
