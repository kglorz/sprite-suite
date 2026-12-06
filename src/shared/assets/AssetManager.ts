import JSZip from 'jszip';
import { AssetCache } from './AssetCache';
import { AssetLoader, type ScreenPreloadTarget } from './AssetLoader';
import { AssetRegistry } from './AssetRegistry';
import { AssetResolver } from './AssetResolver';
import { AssetStorage } from './AssetStorage';
import {
  DEFAULT_DIRECTION_ORDER,
  UNIT_ASSET_FOLDERS,
  normalizeRelativeAssetPath,
  type AssetRegistryEntry,
  type PortraitVariant,
  type ResolvedAsset,
  type SpriteSheetAssetMetadata,
  type StoredAssetRecord,
  type UnitClassKey,
} from './types';

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode canvas blob'));
    }, 'image/png');
  });
}

export class AssetManager {
  readonly cache = new AssetCache();
  readonly storage = new AssetStorage();
  readonly registry = new AssetRegistry(this.storage, this.cache);
  readonly resolver = new AssetResolver(this.registry);
  readonly loader = new AssetLoader(this.storage, this.cache, this.registry, this.resolver, () =>
    this.notifyListeners()
  );

  private listeners = new Set<() => void>();
  private unsubStorage: (() => void) | null = null;

  constructor() {
    this.unsubStorage = this.storage.subscribe(() => {
      this.notifyListeners();
    });
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Ignore subscriber failures
      }
    }
  }

  async init(): Promise<void> {
    await this.storage.init();
  }

  resolveByPath(relativePath: string): ResolvedAsset | null {
    return this.resolver.resolveByPath(relativePath);
  }

  resolveUnitSprite(
    teamOrFaction: 'player' | 'ai' | 'humanity' | 'machines',
    classId: UnitClassKey,
    animation: string
  ): ResolvedAsset | null {
    return this.resolver.resolveUnitSprite(teamOrFaction, classId, animation);
  }

  resolveUnitPortrait(
    teamOrFaction: 'player' | 'ai' | 'humanity' | 'machines',
    classId: UnitClassKey,
    variant: PortraitVariant = 'bust'
  ): ResolvedAsset | null {
    return this.resolver.resolveUnitPortrait(teamOrFaction, classId, variant);
  }

  getImageSync(resolved: ResolvedAsset | null | undefined): HTMLImageElement | null {
    return this.loader.getLoadedImageSync(resolved);
  }

  async loadImage(resolved: ResolvedAsset | null | undefined): Promise<HTMLImageElement | null> {
    return this.loader.loadImage(resolved);
  }

  async preloadScreen(screen: ScreenPreloadTarget): Promise<void> {
    return this.loader.preloadScreen(screen);
  }

  async preloadMatchUnits(
    units: Array<{ team: 'player' | 'ai'; classId: UnitClassKey }>,
    animations?: string[]
  ): Promise<void> {
    return this.loader.preloadMatchUnits(units, animations);
  }

  async replaceAssetFromCanvas(
    relativePath: string,
    canvas: HTMLCanvasElement,
    metadata?: Partial<SpriteSheetAssetMetadata>
  ): Promise<StoredAssetRecord> {
    const clean = normalizeRelativeAssetPath(relativePath);
    const blob = await canvasToBlob(canvas);
    this.cache.invalidate(`storage:${clean}`);
    this.cache.invalidate(clean);
    const url = URL.createObjectURL(blob);
    this.cache.registerObjectUrl(clean, url);
    const rec = await this.storage.saveAsset({
      relativePath: clean,
      blob,
      width: canvas.width,
      height: canvas.height,
      metadata,
      approved: true,
    });
    const entry = this.resolver.resolveByPath(clean);
    if (entry) {
      await this.loader.loadImage(entry);
    }
    this.notifyListeners();
    return rec;
  }

  async approveUnitSheet(params: {
    faction: 'humanity' | 'machines';
    classId: UnitClassKey;
    animation: string;
    canvas: HTMLCanvasElement;
    metadata?: Partial<SpriteSheetAssetMetadata>;
  }): Promise<StoredAssetRecord | null> {
    const folderSpec = UNIT_ASSET_FOLDERS[params.faction]?.[params.classId];
    if (!folderSpec) return null;
    const anim = params.animation === 'hop' ? 'move' : params.animation;
    const cols = params.metadata?.columns ?? Math.max(1, Math.round(params.canvas.width / 100));
    const rows = params.metadata?.rows ?? 8;
    const frameW = Math.round(params.canvas.width / cols);
    const frameH = Math.round(params.canvas.height / rows);

    return this.replaceAssetFromCanvas(`${folderSpec.relativeDir}/sprites/${anim}.png`, params.canvas, {
      width: params.canvas.width,
      height: params.canvas.height,
      rows,
      columns: cols,
      framesPerDirection: cols,
      frameWidth: frameW,
      frameHeight: frameH,
      directions: [...DEFAULT_DIRECTION_ORDER],
      directionOrder: [...DEFAULT_DIRECTION_ORDER],
      fps: anim === 'super' && cols === 12 ? 12 : 8,
      loop: anim === 'idle' || anim === 'passive' || anim === 'float' || anim === 'victory' || anim === 'sit',
      anchor: { x: 0.5, y: 0.85 },
      padding: 0,
      spacing: 0,
      ...params.metadata,
    });
  }

  async approveUnitPortrait(params: {
    faction: 'humanity' | 'machines';
    classId: UnitClassKey;
    variant: PortraitVariant;
    canvas: HTMLCanvasElement;
  }): Promise<StoredAssetRecord | null> {
    const folderSpec = UNIT_ASSET_FOLDERS[params.faction]?.[params.classId];
    if (!folderSpec) return null;
    return this.replaceAssetFromCanvas(`${folderSpec.relativeDir}/portraits/${params.variant}.png`, params.canvas);
  }

  async resetSavedOverrides(): Promise<void> {
    const records = this.storage.listRecords();
    await this.storage.clearAll();
    for (const rec of records) {
      this.cache.invalidate(`storage:${rec.relativePath}`);
      this.cache.invalidate(rec.relativePath);
    }
    this.notifyListeners();
  }

  getStorageOverrideCount(): number {
    return this.storage.listRecords().length;
  }

  listAllEntries(): AssetRegistryEntry[] {
    return this.registry.listAllEntries();
  }

  /**
   * Exports a clean `src/assets/`-ready ZIP containing all active assets
   * (persisted overrides taking priority over bundled files), preserving
   * exact unit folder names including `.exe` and `eq_eq_gt`, plus manifests.
   */
  async exportSrcAssetsBundleZip(): Promise<Blob> {
    await this.storage.init();
    const zip = new JSZip();
    const entries = this.registry.listAllEntries();
    const snapshot: Record<string, unknown> = {};

    for (const entry of entries) {
      let bytes: Blob | null = null;
      if (entry.source === 'storage') {
        bytes = await this.storage.getBlob(entry.relativePath);
      }
      if (!bytes) {
        const res = await fetch(entry.url);
        if (res.ok) {
          bytes = await res.blob();
        }
      }
      if (bytes) {
        zip.file(`src/assets/${entry.relativePath}`, bytes);
        snapshot[entry.relativePath] = {
          source: entry.source,
          category: entry.category,
          metadata: entry.metadata ?? null,
        };
      }
    }

    zip.file(
      'src/assets/bundle-snapshot.json',
      JSON.stringify(
        {
          schemaVersion: 1,
          exportedAt: new Date().toISOString(),
          assetCount: Object.keys(snapshot).length,
          assets: snapshot,
        },
        null,
        2
      )
    );

    return zip.generateAsync({ type: 'blob' });
  }

  dispose(): void {
    this.unsubStorage?.();
    this.cache.clear();
    this.listeners.clear();
  }
}

export const assetManager = new AssetManager();
