/**
 * Deterministic Node-side Baker for Sprite Suit's Approved Procedural Pixel Art
 * Renders every approved unit sheet, portrait, branding logo, faction emblem,
 * combat projectile/VFX/status/callout/particle sheet, battlefield tileset, and UI sheet
 * directly into src/assets/ as transparent RGBA PNGs with accurate manifest.json metadata.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// ---------------------------------------------------------------------------
// 1. Minimal Offscreen Canvas2D & ImageData Polyfill for Pure-Node Execution
// ---------------------------------------------------------------------------

class NodeImageData {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray<ArrayBuffer>;

  constructor(dataOrWidth: Uint8ClampedArray | number, widthOrHeight: number, maybeHeight?: number) {
    if (typeof dataOrWidth === 'number') {
      this.width = dataOrWidth;
      this.height = widthOrHeight;
      this.data = new Uint8ClampedArray(this.width * this.height * 4) as Uint8ClampedArray<ArrayBuffer>;
    } else {
      this.width = widthOrHeight;
      this.height = maybeHeight ?? Math.floor(dataOrWidth.length / (4 * widthOrHeight));
      this.data = new Uint8ClampedArray(dataOrWidth.length) as Uint8ClampedArray<ArrayBuffer>;
      this.data.set(dataOrWidth);
    }
  }
}

interface CtxState {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  globalAlpha: number;
  globalCompositeOperation: string;
  fillStyle: string;
}

function parseColorCss(color: string): [number, number, number, number] {
  const s = color.trim();
  if (s.startsWith('#')) {
    const hexStr = s.slice(1);
    if (hexStr.length === 3) {
      return [
        parseInt(hexStr[0] + hexStr[0], 16),
        parseInt(hexStr[1] + hexStr[1], 16),
        parseInt(hexStr[2] + hexStr[2], 16),
        255,
      ];
    }
    if (hexStr.length >= 6) {
      const r = parseInt(hexStr.slice(0, 2), 16);
      const g = parseInt(hexStr.slice(2, 4), 16);
      const b = parseInt(hexStr.slice(4, 6), 16);
      const a = hexStr.length === 8 ? parseInt(hexStr.slice(6, 8), 16) : 255;
      return [r, g, b, a];
    }
  }
  const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (m) {
    return [
      Number(m[1]) & 255,
      Number(m[2]) & 255,
      Number(m[3]) & 255,
      m[4] !== undefined ? Math.round(Math.max(0, Math.min(1, Number(m[4]))) * 255) : 255,
    ];
  }
  return [0, 0, 0, 255];
}

class NodeCanvas2DContext {
  readonly canvas: NodeCanvas;
  imageSmoothingEnabled = false;
  globalAlpha = 1;
  globalCompositeOperation = 'source-over';
  fillStyle = '#000000';
  // 2D affine matrix: x' = a*x + c*y + e, y' = b*x + d*y + f
  private a = 1;
  private b = 0;
  private c = 0;
  private d = 1;
  private e = 0;
  private f = 0;
  private stack: CtxState[] = [];

  constructor(canvas: NodeCanvas) {
    this.canvas = canvas;
  }

  save(): void {
    this.stack.push({
      a: this.a,
      b: this.b,
      c: this.c,
      d: this.d,
      e: this.e,
      f: this.f,
      globalAlpha: this.globalAlpha,
      globalCompositeOperation: this.globalCompositeOperation,
      fillStyle: this.fillStyle,
    });
  }

  restore(): void {
    const prev = this.stack.pop();
    if (!prev) return;
    this.a = prev.a;
    this.b = prev.b;
    this.c = prev.c;
    this.d = prev.d;
    this.e = prev.e;
    this.f = prev.f;
    this.globalAlpha = prev.globalAlpha;
    this.globalCompositeOperation = prev.globalCompositeOperation;
    this.fillStyle = prev.fillStyle;
  }

  private multiply(ma: number, mb: number, mc: number, md: number, me: number, mf: number): void {
    const na = this.a * ma + this.c * mb;
    const nb = this.b * ma + this.d * mb;
    const nc = this.a * mc + this.c * md;
    const nd = this.b * mc + this.d * md;
    const ne = this.a * me + this.c * mf + this.e;
    const nf = this.b * me + this.d * mf + this.f;
    this.a = na;
    this.b = nb;
    this.c = nc;
    this.d = nd;
    this.e = ne;
    this.f = nf;
  }

  translate(x: number, y: number): void {
    this.multiply(1, 0, 0, 1, x, y);
  }

  scale(x: number, y: number): void {
    this.multiply(x, 0, 0, y, 0, 0);
  }

  rotate(rad: number): void {
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    this.multiply(cos, sin, -sin, cos, 0, 0);
  }

  clearRect(x: number, y: number, w: number, h: number): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.canvas.width, Math.ceil(x + w));
    const y1 = Math.min(this.canvas.height, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const idx = (yy * this.canvas.width + xx) * 4;
        this.canvas._buf[idx] = 0;
        this.canvas._buf[idx + 1] = 0;
        this.canvas._buf[idx + 2] = 0;
        this.canvas._buf[idx + 3] = 0;
      }
    }
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    const col = parseColorCss(this.fillStyle);
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.canvas.width, Math.ceil(x + w));
    const y1 = Math.min(this.canvas.height, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        this.compositePixel(xx, yy, col[0], col[1], col[2], Math.round(col[3] * this.globalAlpha));
      }
    }
  }

  createImageData(w: number, h: number): NodeImageData {
    return new NodeImageData(w, h);
  }

  getImageData(x: number, y: number, w: number, h: number): NodeImageData {
    const out = new NodeImageData(w, h);
    for (let yy = 0; yy < h; yy++) {
      const sy = y + yy;
      if (sy < 0 || sy >= this.canvas.height) continue;
      for (let xx = 0; xx < w; xx++) {
        const sx = x + xx;
        if (sx < 0 || sx >= this.canvas.width) continue;
        const si = (sy * this.canvas.width + sx) * 4;
        const di = (yy * w + xx) * 4;
        out.data[di] = this.canvas._buf[si];
        out.data[di + 1] = this.canvas._buf[si + 1];
        out.data[di + 2] = this.canvas._buf[si + 2];
        out.data[di + 3] = this.canvas._buf[si + 3];
      }
    }
    return out;
  }

  putImageData(img: NodeImageData, dx: number, dy: number): void {
    const ox = Math.round(dx);
    const oy = Math.round(dy);
    for (let yy = 0; yy < img.height; yy++) {
      const ty = oy + yy;
      if (ty < 0 || ty >= this.canvas.height) continue;
      for (let xx = 0; xx < img.width; xx++) {
        const tx = ox + xx;
        if (tx < 0 || tx >= this.canvas.width) continue;
        const si = (yy * img.width + xx) * 4;
        const di = (ty * this.canvas.width + tx) * 4;
        this.canvas._buf[di] = img.data[si];
        this.canvas._buf[di + 1] = img.data[si + 1];
        this.canvas._buf[di + 2] = img.data[si + 2];
        this.canvas._buf[di + 3] = img.data[si + 3];
      }
    }
  }

  drawImage(img: NodeCanvas, ...args: number[]): void {
    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;
    let dx = 0;
    let dy = 0;
    let dw = img.width;
    let dh = img.height;

    if (args.length === 2) {
      [dx, dy] = args;
    } else if (args.length === 4) {
      [dx, dy, dw, dh] = args;
    } else if (args.length >= 8) {
      [sx, sy, sw, sh, dx, dy, dw, dh] = args;
    }

    if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return;

    // Fast path for identity translate-only 1:1 blit (majority of calls)
    if (
      this.a === 1 &&
      this.b === 0 &&
      this.c === 0 &&
      this.d === 1 &&
      sw === dw &&
      sh === dh &&
      this.globalCompositeOperation === 'source-over'
    ) {
      const ox = Math.round(dx + this.e);
      const oy = Math.round(dy + this.f);
      const startY = Math.max(0, -oy, -sy);
      const endY = Math.min(sh, this.canvas.height - oy, img.height - sy);
      const startX = Math.max(0, -ox, -sx);
      const endX = Math.min(sw, this.canvas.width - ox, img.width - sx);
      for (let yy = startY; yy < endY; yy++) {
        const srcRow = (sy + yy) * img.width;
        const dstRow = (oy + yy) * this.canvas.width;
        for (let xx = startX; xx < endX; xx++) {
          const si = (srcRow + sx + xx) * 4;
          const a0 = img._buf[si + 3];
          if (a0 === 0) continue;
          const saByte = this.globalAlpha === 1 ? a0 : Math.round(a0 * this.globalAlpha);
          if (saByte <= 0) continue;
          this.compositePixelFast((dstRow + ox + xx) * 4, img._buf[si], img._buf[si + 1], img._buf[si + 2], saByte);
        }
      }
      return;
    }

    // Transform bounding box corners to determine destination loop bounds
    const corners = [
      [dx, dy],
      [dx + dw, dy],
      [dx, dy + dh],
      [dx + dw, dy + dh],
    ];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [cx, cy] of corners) {
      const tx = this.a * cx + this.c * cy + this.e;
      const ty = this.b * cx + this.d * cy + this.f;
      if (tx < minX) minX = tx;
      if (tx > maxX) maxX = tx;
      if (ty < minY) minY = ty;
      if (ty > maxY) maxY = ty;
    }

    const det = this.a * this.d - this.b * this.c;
    if (Math.abs(det) < 1e-8) return;

    const pxStart = Math.max(0, Math.floor(minX));
    const pxEnd = Math.min(this.canvas.width, Math.ceil(maxX));
    const pyStart = Math.max(0, Math.floor(minY));
    const pyEnd = Math.min(this.canvas.height, Math.ceil(maxY));

    for (let py = pyStart; py < pyEnd; py++) {
      const ry = py + 0.5 - this.f;
      for (let px = pxStart; px < pxEnd; px++) {
        const rx = px + 0.5 - this.e;
        const localX = (this.d * rx - this.c * ry) / det;
        const localY = (-this.b * rx + this.a * ry) / det;
        const u = (localX - dx) / dw;
        const v = (localY - dy) / dh;
        if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
        const srcX = Math.min(img.width - 1, Math.max(0, Math.floor(sx + u * sw)));
        const srcY = Math.min(img.height - 1, Math.max(0, Math.floor(sy + v * sh)));

        const si = (srcY * img.width + srcX) * 4;
        const saByte = Math.round(img._buf[si + 3] * this.globalAlpha);
        if (saByte <= 0) continue;
        this.compositePixel(px, py, img._buf[si], img._buf[si + 1], img._buf[si + 2], saByte);
      }
    }
  }

  private compositePixelFast(di: number, sr: number, sg: number, sb: number, saByte: number): void {
    const buf = this.canvas._buf;
    if (saByte >= 255) {
      buf[di] = sr;
      buf[di + 1] = sg;
      buf[di + 2] = sb;
      buf[di + 3] = 255;
      return;
    }
    const sa = saByte / 255;
    const da = buf[di + 3] / 255;
    const outA = sa + da * (1 - sa);
    if (outA <= 0) {
      buf[di + 3] = 0;
      return;
    }
    buf[di] = Math.round((sr * sa + buf[di] * da * (1 - sa)) / outA);
    buf[di + 1] = Math.round((sg * sa + buf[di + 1] * da * (1 - sa)) / outA);
    buf[di + 2] = Math.round((sb * sa + buf[di + 2] * da * (1 - sa)) / outA);
    buf[di + 3] = Math.round(outA * 255);
  }

  private compositePixel(x: number, y: number, sr: number, sg: number, sb: number, saByte: number): void {
    const di = (y * this.canvas.width + x) * 4;
    const buf = this.canvas._buf;
    if (this.globalCompositeOperation === 'destination-out') {
      const keep = 1 - saByte / 255;
      buf[di + 3] = Math.round(buf[di + 3] * keep);
      return;
    }
    if (saByte >= 255 && buf[di + 3] === 0) {
      buf[di] = sr;
      buf[di + 1] = sg;
      buf[di + 2] = sb;
      buf[di + 3] = 255;
      return;
    }
    const sa = saByte / 255;
    const da = buf[di + 3] / 255;
    const outA = sa + da * (1 - sa);
    if (outA <= 0) {
      buf[di + 3] = 0;
      return;
    }
    buf[di] = Math.round((sr * sa + buf[di] * da * (1 - sa)) / outA);
    buf[di + 1] = Math.round((sg * sa + buf[di + 1] * da * (1 - sa)) / outA);
    buf[di + 2] = Math.round((sb * sa + buf[di + 2] * da * (1 - sa)) / outA);
    buf[di + 3] = Math.round(outA * 255);
  }
}

class NodeCanvas {
  private _w = 300;
  private _h = 150;
  _buf: Uint8ClampedArray;
  private _ctx: NodeCanvas2DContext;

  constructor() {
    this._buf = new Uint8ClampedArray(this._w * this._h * 4);
    this._ctx = new NodeCanvas2DContext(this);
  }

  get width(): number {
    return this._w;
  }

  set width(val: number) {
    this._w = Math.max(0, Math.floor(val));
    this._buf = new Uint8ClampedArray(this._w * this._h * 4);
  }

  get height(): number {
    return this._h;
  }

  set height(val: number) {
    this._h = Math.max(0, Math.floor(val));
    this._buf = new Uint8ClampedArray(this._w * this._h * 4);
  }

  getContext(type: string): NodeCanvas2DContext | null {
    return type === '2d' ? this._ctx : null;
  }
}

// Install DOM globals BEFORE importing any src/engine modules
(globalThis as Record<string, unknown>).ImageData = NodeImageData;
(globalThis as Record<string, unknown>).document = {
  createElement(tag: string) {
    if (tag === 'canvas') return new NodeCanvas();
    return {};
  },
};

// ---------------------------------------------------------------------------
// 2. Lossless RGBA PNG Writer (Pure Node zlib + CRC32)
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const len = data.length;
  const out = Buffer.allocUnsafe(12 + len);
  out.writeUInt32BE(len, 0);
  out.write(type, 4, 4, 'ascii');
  Buffer.from(data).copy(out, 8);
  const crc = crc32(out.subarray(4, 8 + len));
  out.writeUInt32BE(crc, 8 + len);
  return out;
}

function encodePng(canvas: HTMLCanvasElement): Buffer {
  const nc = canvas as unknown as NodeCanvas;
  const w = nc.width;
  const h = nc.height;
  const stride = w * 4;
  const raw = Buffer.allocUnsafe(h * (1 + stride));
  for (let y = 0; y < h; y++) {
    const rowStart = y * (1 + stride);
    raw[rowStart] = 0; // Filter type 0 (None)
    const srcOffset = y * stride;
    raw.set(nc._buf.subarray(srcOffset, srcOffset + stride), rowStart + 1);
  }

  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function writePng(filePath: string, canvas: HTMLCanvasElement): { width: number; height: number } {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, encodePng(canvas));
  return { width: canvas.width, height: canvas.height };
}

function writeJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

// ---------------------------------------------------------------------------
// 3. Portrait Cropping Helpers (Preserving Exact Crisp Pixels, No Rescaling Blur)
// ---------------------------------------------------------------------------

function extractPortraitVariants(fullCanvas: HTMLCanvasElement): {
  fullBody: HTMLCanvasElement;
  bust: HTMLCanvasElement;
  icon: HTMLCanvasElement;
} {
  const nc = fullCanvas as unknown as NodeCanvas;
  const w = nc.width;
  const h = nc.height;

  // Find opaque bounding box of unit
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (nc._buf[(y * w + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) {
    minX = 0;
    maxX = w - 1;
    minY = 0;
    maxY = h - 1;
  }

  const contentW = Math.max(16, maxX - minX + 1);
  const contentH = Math.max(16, maxY - minY + 1);
  const centerX = Math.round((minX + maxX) / 2);

  // Bust (64x64): upper-body & torso framed cleanly
  const bustSize = 64;
  const bustCropSize = Math.max(44, Math.min(w, Math.round(Math.max(contentW, contentH * 0.72) + 8)));
  const bustSx = Math.max(0, Math.min(w - bustCropSize, Math.round(centerX - bustCropSize / 2)));
  const bustSy = Math.max(0, Math.min(h - bustCropSize, Math.max(0, minY - 4)));
  const bust = document.createElement('canvas');
  bust.width = bustSize;
  bust.height = bustSize;
  const bCtx = bust.getContext('2d');
  if (bCtx) {
    bCtx.imageSmoothingEnabled = false;
    bCtx.drawImage(fullCanvas, bustSx, bustSy, bustCropSize, bustCropSize, 0, 0, bustSize, bustSize);
  }

  // Icon (32x32): head/emblem crop
  const iconSize = 32;
  const iconCropSize = Math.max(28, Math.min(w, Math.round(Math.max(contentW * 0.65, contentH * 0.45) + 4)));
  const iconSx = Math.max(0, Math.min(w - iconCropSize, Math.round(centerX - iconCropSize / 2)));
  const iconSy = Math.max(0, Math.min(h - iconCropSize, Math.max(0, minY - 2)));
  const icon = document.createElement('canvas');
  icon.width = iconSize;
  icon.height = iconSize;
  const iCtx = icon.getContext('2d');
  if (iCtx) {
    iCtx.imageSmoothingEnabled = false;
    iCtx.drawImage(fullCanvas, iconSx, iconSy, iconCropSize, iconCropSize, 0, 0, iconSize, iconSize);
  }

  return { fullBody: fullCanvas, bust, icon };
}

// ---------------------------------------------------------------------------
// 4. Main Bake Routine
// ---------------------------------------------------------------------------

async function main() {
  const ROOT = path.resolve(process.cwd(), 'src/assets');
  const DIRECTION_ORDER = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

  const {
    ANIM_STATE_META,
    BATTLER_UNITS,
    getUnitAnimFrameCount,
    make8DirectionSheet,
  } = await import('../src/engine/directionalSprites');
  const { PROJECTILES, makeProjectile8DirectionSheet } = await import('../src/engine/projectileSprites');
  const { BOARD_EFFECTS, makeBoardEffectSheet } = await import('../src/engine/boardEffects');
  const { STATUS_EFFECTS, makeStatusEffectSheet } = await import('../src/engine/statusEffects');
  const { CALLOUT_EFFECTS, makeCalloutEffectSheet } = await import('../src/engine/calloutEffects');
  const { PARTICLE_EFFECTS, makeParticleEffectSheet } = await import('../src/engine/particleEffects');
  const { makeCastleGroundsSheet } = await import('../src/engine/environmentTiles');
  const { makeCrashSiteSheet } = await import('../src/engine/robotCrashSiteTiles');
  const { makeAshenClearingSheet } = await import('../src/engine/ashenClearingTiles');
  const { makeHexOverlaysSheet } = await import('../src/engine/hexOverlayTiles');
  const { makeKeepPiecesSheet } = await import('../src/engine/castleKeepPieces');
  const { makeCrashPiecesSheet } = await import('../src/engine/robotCrashPieces');
  const { makeTimePortalStateSheet } = await import('../src/engine/timePortalSprite');
  const { makeGameUiTitleLogo, makeTitleLogoPart } = await import('../src/engine/gameUiTitleLogo');
  const { makeGameUiSplitLogoSheet } = await import('../src/engine/gameUiSplitLogo');
  const { makeGameUiHimLogoSheet } = await import('../src/engine/gameUiHimLogo');
  const { makeFactionEmblemSheet } = await import('../src/engine/gameUiFactions');
  const { makeGameUiPanelSheet } = await import('../src/engine/gameUiSprites');
  const { makeGameUiButtonSheet } = await import('../src/engine/gameUiButtons');
  const { makeGameUiIconSheet } = await import('../src/engine/gameUiIcons');
  const { makeGameUiSynergySheet } = await import('../src/engine/gameUiSynergy');
  const { makeGameUiBenchSheet } = await import('../src/engine/gameUiBench');
  const { makeGameUiDiscardSheet } = await import('../src/engine/gameUiDiscard');
  const { makeGameUiTooltipSheet } = await import('../src/engine/gameUiTooltip');
  const { makeGameUiBannersSheet } = await import('../src/engine/gameUiBanners');
  const { makeGameUiCursorSheet } = await import('../src/engine/gameUiCursors');
  const { PixelGrid, hex } = await import('../src/engine/pixel');

  // Exact Machine directory mapping (authoritative!)
  const UNIT_FOLDER_BY_ID: Record<string, { relDir: string; faction: 'humanity' | 'machines' | 'npc'; classId: string; displayName: string }> = {
    knight: { relDir: 'units/humanity/knight', faction: 'humanity', classId: 'knight', displayName: 'Knight' },
    barbarian: { relDir: 'units/humanity/barbarian', faction: 'humanity', classId: 'barbarian', displayName: 'Barbarian' },
    assassin: { relDir: 'units/humanity/assassin', faction: 'humanity', classId: 'assassin', displayName: 'Assassin' },
    archer: { relDir: 'units/humanity/archer', faction: 'humanity', classId: 'archer', displayName: 'Archer' },
    mage: { relDir: 'units/humanity/mage', faction: 'humanity', classId: 'mage', displayName: 'Mage' },
    e403: { relDir: 'units/machines/E-403', faction: 'machines', classId: 'knight', displayName: 'E-403' },
    rzr: { relDir: 'units/machines/rzr', faction: 'machines', classId: 'barbarian', displayName: 'rzr' },
    exe: { relDir: 'units/machines/.exe', faction: 'machines', classId: 'assassin', displayName: '.exe' },
    strider: { relDir: 'units/machines/eq_eq_gt', faction: 'machines', classId: 'archer', displayName: '==>' },
    z4p: { relDir: 'units/machines/Z4P', faction: 'machines', classId: 'mage', displayName: 'Z4P' },
    lex: { relDir: 'world/npcs/lex', faction: 'npc', classId: 'lex', displayName: 'Lex' },
  };

  let bakedFiles = 0;

  // -------------------------------------------------------------------------
  // A. Units (Humanity, Machines including .exe & eq_eq_gt, plus NPC Lex)
  // -------------------------------------------------------------------------
  const unitRegistryEntries: Record<string, unknown> = {};

  for (const unit of BATTLER_UNITS) {
    const folderSpec = UNIT_FOLDER_BY_ID[unit.id];
    if (!folderSpec) continue;
    const unitRoot = path.join(ROOT, folderSpec.relDir);
    const animEntries: Record<string, unknown> = {};

    for (const animMeta of ANIM_STATE_META) {
      const state = animMeta.id;
      const frameCount = getUnitAnimFrameCount(unit, state);
      const sheet = make8DirectionSheet(unit, state);
      const relFile = `sprites/${state}.png`;
      const dims = writePng(path.join(unitRoot, relFile), sheet);
      bakedFiles++;

      animEntries[state] = {
        file: relFile,
        width: dims.width,
        height: dims.height,
        rows: DIRECTION_ORDER.length,
        columns: frameCount,
        framesPerDirection: frameCount,
        frameWidth: unit.cellW,
        frameHeight: unit.cellH,
        directions: [...DIRECTION_ORDER],
        directionOrder: [...DIRECTION_ORDER],
        fps: state === 'super' && frameCount === 12 ? 12 : 8,
        loop: state === 'idle' || state === 'passive' || state === 'float' || state === 'victory',
        anchor: { x: 0.5, y: 0.85 },
        padding: 0,
        spacing: 0,
      };
    }

    // Portraits generated from approved South idle frame 0
    const southIdle = unit.drawFn('S', 'idle', 0);
    const { fullBody, bust, icon } = extractPortraitVariants(southIdle);
    const fullDims = writePng(path.join(unitRoot, 'portraits/full_body.png'), fullBody);
    const bustDims = writePng(path.join(unitRoot, 'portraits/bust.png'), bust);
    const iconDims = writePng(path.join(unitRoot, 'portraits/icon.png'), icon);
    bakedFiles += 3;

    const unitManifest = {
      schemaVersion: 1,
      unitId: unit.id,
      classId: folderSpec.classId,
      faction: folderSpec.faction,
      displayName: folderSpec.displayName,
      folder: folderSpec.relDir,
      defaultFps: 8,
      cellWidth: unit.cellW,
      cellHeight: unit.cellH,
      directionOrder: [...DIRECTION_ORDER],
      portraits: {
        icon: { file: 'portraits/icon.png', width: iconDims.width, height: iconDims.height },
        bust: { file: 'portraits/bust.png', width: bustDims.width, height: bustDims.height },
        full_body: { file: 'portraits/full_body.png', width: fullDims.width, height: fullDims.height },
      },
      animations: animEntries,
    };

    writeJson(path.join(unitRoot, 'manifest.json'), unitManifest);
    bakedFiles++;
    unitRegistryEntries[`${folderSpec.faction}:${folderSpec.classId}`] = {
      unitId: unit.id,
      displayName: folderSpec.displayName,
      folder: folderSpec.relDir,
      manifestPath: `${folderSpec.relDir}/manifest.json`,
    };
  }

  // -------------------------------------------------------------------------
  // B. Branding & Factions
  // -------------------------------------------------------------------------
  const brandingDir = path.join(ROOT, 'branding');
  const titleDims = writePng(path.join(brandingDir, 'title_logo.png'), makeGameUiTitleLogo('transparent'));
  const line1Dims = writePng(path.join(brandingDir, 'title_logo_magic.png'), makeTitleLogoPart('line1_magic_and', 'transparent'));
  const line2Dims = writePng(path.join(brandingDir, 'title_logo_machines.png'), makeTitleLogoPart('line2_machines', 'transparent'));
  const splitDims = writePng(path.join(brandingDir, 'split_logo.png'), makeGameUiSplitLogoSheet('transparent'));
  const himDims = writePng(path.join(brandingDir, 'him_logo.png'), makeGameUiHimLogoSheet('transparent'));
  bakedFiles += 5;

  writeJson(path.join(brandingDir, 'manifest.json'), {
    schemaVersion: 1,
    assets: {
      title_logo: { file: 'title_logo.png', ...titleDims },
      title_logo_magic: { file: 'title_logo_magic.png', ...line1Dims },
      title_logo_machines: { file: 'title_logo_machines.png', ...line2Dims },
      split_logo: { file: 'split_logo.png', ...splitDims },
      him_logo: { file: 'him_logo.png', ...himDims },
    },
  });
  bakedFiles++;

  const factionsDir = path.join(ROOT, 'factions');
  const humEmblemDims = writePng(path.join(factionsDir, 'humanity_emblem.png'), makeFactionEmblemSheet('transparent', 'arcane'));
  const macEmblemDims = writePng(path.join(factionsDir, 'machines_emblem.png'), makeFactionEmblemSheet('transparent', 'void_eye'));
  bakedFiles += 2;
  writeJson(path.join(factionsDir, 'manifest.json'), {
    schemaVersion: 1,
    assets: {
      humanity_emblem: { file: 'humanity_emblem.png', ...humEmblemDims, columns: 4, rows: 1 },
      machines_emblem: { file: 'machines_emblem.png', ...macEmblemDims, columns: 4, rows: 1 },
    },
  });
  bakedFiles++;

  // -------------------------------------------------------------------------
  // C. Combat Projectiles, Board Effects, Statuses, Callouts, Particles
  // -------------------------------------------------------------------------
  const projStates = ['launch', 'flight', 'impact', 'deflect'] as const;
  const projManifest: Record<string, unknown> = {};
  for (const proj of PROJECTILES) {
    const stateEntries: Record<string, unknown> = {};
    for (const st of projStates) {
      const sheet = makeProjectile8DirectionSheet(proj, st);
      const rel = `${proj.id}/${st}.png`;
      const dims = writePng(path.join(ROOT, 'combat/projectiles', rel), sheet);
      bakedFiles++;
      stateEntries[st] = {
        file: rel,
        ...dims,
        rows: 8,
        columns: proj.framesPerAnim,
        framesPerDirection: proj.framesPerAnim,
        frameWidth: proj.cellW,
        frameHeight: proj.cellH,
        directionOrder: [...DIRECTION_ORDER],
        fps: st === 'flight' ? 12 : 10,
        loop: st === 'flight',
        anchor: { x: 0.5, y: 0.5 },
        padding: 0,
        spacing: 0,
      };
    }
    projManifest[proj.id] = {
      id: proj.id,
      name: proj.name,
      sourceUnit: proj.sourceUnit,
      states: stateEntries,
    };
  }
  writeJson(path.join(ROOT, 'combat/projectiles/manifest.json'), { schemaVersion: 1, projectiles: projManifest });
  bakedFiles++;

  const effectManifest: Record<string, unknown> = {};
  for (const eff of BOARD_EFFECTS) {
    const sheet = makeBoardEffectSheet(eff, 'SE');
    const rel = `${eff.id}.png`;
    const dims = writePng(path.join(ROOT, 'combat/effects', rel), sheet);
    bakedFiles++;
    effectManifest[eff.id] = {
      id: eff.id,
      file: rel,
      sourceUnitId: eff.sourceUnitId,
      effectKind: eff.effectKind,
      anchorMode: eff.anchorMode,
      spreadTier: eff.spreadTier ?? 1,
      ...dims,
      rows: 1,
      columns: eff.framesPerAnim,
      framesPerDirection: eff.framesPerAnim,
      frameWidth: eff.cellW,
      frameHeight: eff.cellH,
      directions: ['SE'],
      directionOrder: ['SE'],
      fps: 12,
      loop: false,
      anchor: { x: 0.5, y: 0.5 },
      padding: 0,
      spacing: 0,
    };
  }
  writeJson(path.join(ROOT, 'combat/effects/manifest.json'), { schemaVersion: 1, effects: effectManifest });
  bakedFiles++;

  const statusManifest: Record<string, unknown> = {};
  for (const st of STATUS_EFFECTS) {
    const combined = makeStatusEffectSheet(st);
    const combDims = writePng(path.join(ROOT, `combat/status/${st.id}.png`), combined);
    bakedFiles++;

    let bgRel: string | undefined;
    let fgRel: string | undefined;
    if (st.drawLayeredFn) {
      const bgSheet = document.createElement('canvas');
      bgSheet.width = st.cellW * st.framesPerAnim;
      bgSheet.height = st.cellH;
      const fgSheet = document.createElement('canvas');
      fgSheet.width = st.cellW * st.framesPerAnim;
      fgSheet.height = st.cellH;
      const bgCtx = bgSheet.getContext('2d');
      const fgCtx = fgSheet.getContext('2d');
      for (let f = 0; f < st.framesPerAnim; f++) {
        const layers = st.drawLayeredFn(f);
        bgCtx?.drawImage(layers.bg, f * st.cellW, 0);
        fgCtx?.drawImage(layers.fg, f * st.cellW, 0);
      }
      bgRel = `${st.id}_bg.png`;
      fgRel = `${st.id}_fg.png`;
      writePng(path.join(ROOT, 'combat/status', bgRel), bgSheet);
      writePng(path.join(ROOT, 'combat/status', fgRel), fgSheet);
      bakedFiles += 2;
    }

    statusManifest[st.id] = {
      id: st.id,
      effectKind: st.effectKind,
      file: `${st.id}.png`,
      bgFile: bgRel,
      fgFile: fgRel,
      ...combDims,
      rows: 1,
      columns: st.framesPerAnim,
      framesPerDirection: st.framesPerAnim,
      frameWidth: st.cellW,
      frameHeight: st.cellH,
      fps: 8,
      loop: true,
      anchor: { x: 0.5, y: 0.85 },
      padding: 0,
      spacing: 0,
    };
  }
  writeJson(path.join(ROOT, 'combat/status/manifest.json'), { schemaVersion: 1, statuses: statusManifest });
  bakedFiles++;

  const calloutManifest: Record<string, unknown> = {};
  for (const co of CALLOUT_EFFECTS) {
    const sheet = makeCalloutEffectSheet(co);
    const rel = `${co.id}.png`;
    const dims = writePng(path.join(ROOT, 'combat/callouts', rel), sheet);
    bakedFiles++;
    calloutManifest[co.id] = {
      id: co.id,
      effectKind: co.effectKind,
      file: rel,
      ...dims,
      rows: 1,
      columns: co.framesPerAnim,
      framesPerDirection: co.framesPerAnim,
      frameWidth: co.cellW,
      frameHeight: co.cellH,
      fps: 8,
      loop: true,
      anchor: co.anchor,
      padding: 0,
      spacing: 0,
    };
  }
  writeJson(path.join(ROOT, 'combat/callouts/manifest.json'), { schemaVersion: 1, callouts: calloutManifest });
  bakedFiles++;

  const particleManifest: Record<string, unknown> = {};
  for (const pt of PARTICLE_EFFECTS) {
    const sheet = makeParticleEffectSheet(pt);
    const rel = `${pt.id}.png`;
    const dims = writePng(path.join(ROOT, 'combat/particles', rel), sheet);
    bakedFiles++;
    particleManifest[pt.id] = {
      id: pt.id,
      effectKind: pt.effectKind,
      file: rel,
      ...dims,
      rows: 1,
      columns: pt.framesPerAnim,
      framesPerDirection: pt.framesPerAnim,
      frameWidth: pt.cellW,
      frameHeight: pt.cellH,
      fps: 8,
      loop: true,
      padding: 0,
      spacing: 0,
    };
  }
  writeJson(path.join(ROOT, 'combat/particles/manifest.json'), { schemaVersion: 1, particles: particleManifest });
  bakedFiles++;

  // -------------------------------------------------------------------------
  // D. Battlefield Tilesets & Props (Preserving battlefields/ashen-clearing.png)
  // -------------------------------------------------------------------------
  const hexAtlas4x4 = {
    columns: 4,
    rows: 4,
    cellWidth: 48,
    cellHeight: 48,
    padding: 8,
    spacing: 8,
    content: { x: 5, y: 2, width: 38, height: 44 },
  };
  const hexAtlas4x2 = {
    columns: 4,
    rows: 2,
    cellWidth: 48,
    cellHeight: 48,
    padding: 8,
    spacing: 8,
    content: { x: 5, y: 2, width: 38, height: 44 },
  };
  const portalAtlas8x1 = {
    columns: 8,
    rows: 1,
    cellWidth: 128,
    cellHeight: 128,
    padding: 0,
    spacing: 0,
  };
  const bfDir = path.join(ROOT, 'battlefield');
  const bfAssets: Record<string, unknown> = {
    castle_grounds: { file: 'castle_grounds.png', ...writePng(path.join(bfDir, 'castle_grounds.png'), makeCastleGroundsSheet('transparent')), atlas: hexAtlas4x4 },
    robot_crash_site: { file: 'robot_crash_site.png', ...writePng(path.join(bfDir, 'robot_crash_site.png'), makeCrashSiteSheet('transparent')), atlas: hexAtlas4x4 },
    ashen_clearing: { file: 'ashen_clearing.png', ...writePng(path.join(bfDir, 'ashen_clearing.png'), makeAshenClearingSheet('transparent')), atlas: hexAtlas4x2 },
    hex_overlays: { file: 'hex_overlays.png', ...writePng(path.join(bfDir, 'hex_overlays.png'), makeHexOverlaysSheet('transparent')), atlas: hexAtlas4x2 },
    castle_keep_pieces: {
      file: 'castle_keep_pieces.png',
      ...writePng(path.join(bfDir, 'castle_keep_pieces.png'), makeKeepPiecesSheet('transparent')),
      atlas: { columns: 4, rows: 3, cellWidth: 64, cellHeight: 64, padding: 8, spacing: 8 },
    },
    robot_crash_pieces: {
      file: 'robot_crash_pieces.png',
      ...writePng(path.join(bfDir, 'robot_crash_pieces.png'), makeCrashPiecesSheet('transparent')),
      atlas: { columns: 4, rows: 2, cellWidth: 64, cellHeight: 64, padding: 8, spacing: 8 },
    },
    time_portal_dormant: { file: 'time_portal_dormant.png', ...writePng(path.join(bfDir, 'time_portal_dormant.png'), makeTimePortalStateSheet('dormant', 'transparent')), atlas: portalAtlas8x1 },
    time_portal_active: { file: 'time_portal_active.png', ...writePng(path.join(bfDir, 'time_portal_active.png'), makeTimePortalStateSheet('active', 'transparent')), atlas: portalAtlas8x1 },
    time_portal_activating: { file: 'time_portal_activating.png', ...writePng(path.join(bfDir, 'time_portal_activating.png'), makeTimePortalStateSheet('activating', 'transparent')), atlas: portalAtlas8x1 },
    time_portal_him_eyes: { file: 'time_portal_him_eyes.png', ...writePng(path.join(bfDir, 'time_portal_him_eyes.png'), makeTimePortalStateSheet('him_eyes', 'transparent')), atlas: portalAtlas8x1 },
  };
  bakedFiles += Object.keys(bfAssets).length;
  writeJson(path.join(bfDir, 'manifest.json'), { schemaVersion: 1, assets: bfAssets });
  bakedFiles++;

  // -------------------------------------------------------------------------
  // E. UI Sheets
  // -------------------------------------------------------------------------
  const uiDir = path.join(ROOT, 'ui');
  const uiAssets: Record<string, unknown> = {
    panels: { file: 'panels.png', ...writePng(path.join(uiDir, 'panels.png'), makeGameUiPanelSheet('transparent')) },
    buttons: { file: 'buttons.png', ...writePng(path.join(uiDir, 'buttons.png'), makeGameUiButtonSheet('transparent')) },
    icons: { file: 'icons.png', ...writePng(path.join(uiDir, 'icons.png'), makeGameUiIconSheet('transparent')) },
    synergy_humanity: { file: 'synergy_humanity.png', ...writePng(path.join(uiDir, 'synergy_humanity.png'), makeGameUiSynergySheet('transparent', 'all', 'humanity')) },
    synergy_machines: { file: 'synergy_machines.png', ...writePng(path.join(uiDir, 'synergy_machines.png'), makeGameUiSynergySheet('transparent', 'all', 'machines')) },
    bench_humanity: { file: 'bench_humanity.png', ...writePng(path.join(uiDir, 'bench_humanity.png'), makeGameUiBenchSheet('transparent', 'both', 'humanity')) },
    bench_machines: { file: 'bench_machines.png', ...writePng(path.join(uiDir, 'bench_machines.png'), makeGameUiBenchSheet('transparent', 'both', 'machines')) },
    discard_humanity: { file: 'discard_humanity.png', ...writePng(path.join(uiDir, 'discard_humanity.png'), makeGameUiDiscardSheet('transparent', 'row', 'humanity')) },
    discard_machines: { file: 'discard_machines.png', ...writePng(path.join(uiDir, 'discard_machines.png'), makeGameUiDiscardSheet('transparent', 'row', 'machines')) },
    tooltips: { file: 'tooltips.png', ...writePng(path.join(uiDir, 'tooltips.png'), makeGameUiTooltipSheet('transparent')) },
    banners: { file: 'banners.png', ...writePng(path.join(uiDir, 'banners.png'), makeGameUiBannersSheet('transparent')) },
    cursors: { file: 'cursors.png', ...writePng(path.join(uiDir, 'cursors.png'), makeGameUiCursorSheet('transparent')) },
  };
  bakedFiles += Object.keys(uiAssets).length;
  writeJson(path.join(uiDir, 'manifest.json'), { schemaVersion: 1, assets: uiAssets });
  bakedFiles++;

  // -------------------------------------------------------------------------
  // F. Scaffold Future Asset Buckets (world, story, audio, fonts, placeholders)
  // -------------------------------------------------------------------------
  const phGrid = new PixelGrid(32, 32);
  const phOutline = hex('#1B1830');
  const phFill = hex('#3B3360');
  const phAccent = hex('#F2C28D');
  phGrid.rect(8, 8, 16, 16, phFill);
  phGrid.rect(8, 8, 16, 2, phOutline);
  phGrid.rect(8, 22, 16, 2, phOutline);
  phGrid.rect(8, 8, 2, 16, phOutline);
  phGrid.rect(22, 8, 2, 16, phOutline);
  phGrid.rect(14, 14, 4, 4, phAccent);
  const phDims = writePng(path.join(ROOT, 'placeholders/unit_fallback.png'), phGrid.toCanvas());
  writeJson(path.join(ROOT, 'placeholders/manifest.json'), {
    schemaVersion: 1,
    assets: { unit_fallback: { file: 'unit_fallback.png', ...phDims } },
  });
  writeJson(path.join(ROOT, 'world/manifest.json'), {
    schemaVersion: 1,
    npcs: { lex: 'world/npcs/lex/manifest.json' },
  });
  writeJson(path.join(ROOT, 'story/manifest.json'), { schemaVersion: 1, assets: {} });
  writeJson(path.join(ROOT, 'audio/manifest.json'), { schemaVersion: 1, assets: {} });
  writeJson(path.join(ROOT, 'fonts/manifest.json'), { schemaVersion: 1, assets: {} });
  bakedFiles += 7;

  // Root bundle manifest
  writeJson(path.join(ROOT, 'manifest.json'), {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    units: unitRegistryEntries,
    categories: [
      'branding',
      'factions',
      'units/humanity',
      'units/machines',
      'combat/projectiles',
      'combat/effects',
      'combat/status',
      'combat/callouts',
      'combat/particles',
      'battlefield',
      'world',
      'story',
      'ui',
      'audio',
      'fonts',
      'placeholders',
    ],
  });
  bakedFiles++;

  console.log(`Baked ${bakedFiles} approved asset files into ${ROOT}`);
}

main().catch((err) => {
  console.error('Asset baking failed:', err);
  process.exit(1);
});
