import { DIR_ANGLES_RAD } from '../engine/hex';
import type { Team, UnitClassId } from '../engine/types';

export type SpriteAnimation = 'idle' | 'move' | 'attack' | 'hit' | 'death' | 'passive' | 'super' | 'lift' | 'float' | 'drop';

const GRID_SIZE = 8;
const ASSET_FACTION = { player: 'humanity', ai: 'machines' } as const;
const LEGACY_ABILITY_ASSET: Record<Team, Record<UnitClassId, { passive: string; super: string }>> = {
  player: {
    knight: { passive: 'provocation', super: 'aegis-barrier' },
    barbarian: { passive: 'frenzy', super: 'seismic-cleave' },
    assassin: { passive: 'vanish', super: 'shadow-slash' },
    archer: { passive: 'rapid-rhythm', super: 'tri-piercing-volley' },
    mage: { passive: 'fiery-cascade', super: 'glacial-nova' },
  },
  ai: {
    knight: { passive: 'provocation', super: 'aegis-barrier' },
    barbarian: { passive: 'frenzy', super: 'seismic-cleave' },
    assassin: { passive: 'vanish', super: 'shadow-slash' },
    archer: { passive: 'rapid-rhythm', super: 'prism-beam' },
    mage: { passive: 'fiery-cascade', super: 'glacial-nova' },
  },
};
const assets = import.meta.glob<string>('../assets/units/**/*.{png,webp}', {
  eager: true, query: '?url', import: 'default',
});
const sheets = new Map<string, HTMLImageElement>();
let loading: Promise<void> | undefined;

export function loadUnitSprites(): Promise<void> {
  loading ??= Promise.all(Object.entries(assets).map(([path, url]) =>
    new Promise<void>((resolve) => {
      const image = new Image();
      image.onload = () => {
        if (image.naturalWidth >= GRID_SIZE && image.naturalHeight >= GRID_SIZE &&
            image.naturalWidth % GRID_SIZE === 0 && image.naturalHeight % GRID_SIZE === 0) {
          sheets.set(path, image);
        }
        resolve();
      };
      image.onerror = () => resolve();
      image.src = url;
    })
  )).then(() => undefined);
  return loading;
}

export function getSpriteFrame(facingDir: number, animationFrame: number) {
  const angle = DIR_ANGLES_RAD[facingDir] ?? 0;
  const row = (Math.round(angle / (Math.PI / 4)) + 2 + GRID_SIZE) % GRID_SIZE;
  const column = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(animationFrame)));
  return { row, column };
}

export function drawUnitSprite(
  ctx: CanvasRenderingContext2D, team: Team, classId: UnitClassId, animation: SpriteAnimation,
  facingDir: number, frame: number, x: number, y: number, radius: number
): boolean {
  const folders = ['../assets/units/' + ASSET_FACTION[team] + '/' + classId + '/', '../assets/units/' + team + '/' + classId + '/'];
  const findSheet = (names: string[]) => {
    for (const folder of folders) {
      for (const name of names) {
        const image = sheets.get(folder + name + '.png') ?? sheets.get(folder + name + '.webp');
        if (image) return image;
      }
    }
  };
  const names = [animation as string];
  if (animation === 'move') names.push('hop');
  if (animation === 'super' || animation === 'passive') names.push(LEGACY_ABILITY_ASSET[team][classId][animation]);
  const sprite = findSheet(names);
  const image = sprite ?? findSheet(['idle']);
  if (!image) return false;

  const { row, column } = getSpriteFrame(facingDir, sprite ? frame : 0);
  const width = image.naturalWidth / GRID_SIZE;
  const height = image.naturalHeight / GRID_SIZE;
  const scale = (2.5 * radius) / Math.max(width, height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, column * width, row * height, width, height,
    x - width * scale / 2, y + radius * 0.85 - height * scale, width * scale, height * scale);
  return true;
}
