import React, { useEffect, useState } from 'react';
import {
  getFactionEmblemVariants,
  UI_FAC_SHEET_H,
  UI_FAC_SHEET_W,
  type FactionEmblemVariantId,
} from '../../engine/gameUiFactions';
import {
  getFactionRoundNodesDataUrl,
  ROUND_NODES_H,
  ROUND_NODES_W,
  type RoundNodeFaction,
} from '../../engine/gameUiRoundNodes';
import {
  GAME_UI_HIM_LOGO_VARIANTS,
  UI_HIM_SHEET_H,
  UI_HIM_SHEET_W,
  type HimLogoVariantId,
} from '../../engine/gameUiHimLogo';
import {
  GAME_UI_BUTTONS,
  UI_BTN_SHEET_H,
  UI_BTN_SHEET_W,
  makeGameUiButtonSheet,
} from '../../engine/gameUiButtons';
import { GAME_UI_ICONS, UI_ICON_SHEET_H, UI_ICON_SHEET_W } from '../../engine/gameUiIcons';
import {
  GAME_UI_SPLIT_LOGO_VARIANTS,
  UI_SPLIT_SHEET_H,
  UI_SPLIT_SHEET_W,
  type SplitLogoVariantId,
} from '../../engine/gameUiSplitLogo';
import {
  getSynergyIcons,
  UI_SYN_SHEET_H,
  UI_SYN_SHEET_W,
  type SynergyId,
  type SynergyTier,
} from '../../engine/gameUiSynergy';
import {
  GAME_UI_TOOLTIP_PIECES,
  UI_TOOLTIP_SHEET_H,
  UI_TOOLTIP_SHEET_W,
} from '../../engine/gameUiTooltip';
import { assetManager, type ResolvedAsset } from '../../shared/assets';

const TIER_ICON_NAMES = {
  humanity: ['rank_humanity_novice', 'rank_humanity_veteran', 'rank_humanity_master'],
  machines: ['rank_machine_gen1', 'rank_machine_gen2', 'rank_machine_gen3'],
} as const;

function useAssetRevision(asset?: ResolvedAsset | null): number {
  const [revision, setRevision] = useState(0);
  useEffect(() => assetManager.subscribe(() => setRevision((value) => value + 1)), []);
  useEffect(() => {
    if (asset && !assetManager.getImageSync(asset)) {
      void assetManager.loadImage(asset);
    }
  }, [asset?.url, asset?.id]);
  return revision;
}

interface ApprovedUiIconProps {
  name: string;
  size?: number;
  label?: string;
  decorative?: boolean;
}

export function ApprovedUiIcon({ name, size = 16, label, decorative = true }: ApprovedUiIconProps) {
  const asset = assetManager.resolver.resolveUi('icons');
  useAssetRevision(asset);
  const icon = GAME_UI_ICONS.find((item) => item.id === name);
  if (!asset?.url || !icon) return null;

  const scale = size / icon.width;
  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : label ?? icon.name}
      className="inline-block shrink-0"
      style={{
        width: size,
        height: size,
        backgroundImage: `url("${asset.url}")`,
        backgroundPosition: `${-icon.sheetX * scale}px ${-icon.sheetY * scale}px`,
        backgroundSize: `${UI_ICON_SHEET_W * scale}px ${UI_ICON_SHEET_H * scale}px`,
        backgroundRepeat: 'no-repeat',
        imageRendering: 'pixelated',
      }}
    />
  );
}

interface ApprovedSynergyIconProps {
  faction: 'humanity' | 'machines';
  synergyId: SynergyId;
  tier?: SynergyTier;
  size?: number;
  label?: string;
}

export function ApprovedSynergyIcon({
  faction,
  synergyId,
  tier = 'lv1',
  size = 18,
  label,
}: ApprovedSynergyIconProps) {
  const asset = assetManager.resolver.resolveUi(faction === 'humanity' ? 'synergy_humanity' : 'synergy_machines');
  useAssetRevision(asset);
  const icon = getSynergyIcons(faction).find((item) => item.synergyId === synergyId && item.tier === tier);
  if (!asset?.url || !icon) return null;

  const sheetW = asset.staticMetadata?.width ?? UI_SYN_SHEET_W;
  const sheetH = asset.staticMetadata?.height ?? UI_SYN_SHEET_H;
  const scale = size / icon.width;
  return (
    <span
      role={label ? 'img' : undefined}
      aria-hidden={!label || undefined}
      aria-label={label}
      className="inline-block shrink-0"
      style={{
        width: size,
        height: size,
        backgroundImage: `url("${asset.url}")`,
        backgroundPosition: `${-icon.sheetX * scale}px ${-icon.sheetY * scale}px`,
        backgroundSize: `${sheetW * scale}px ${sheetH * scale}px`,
        backgroundRepeat: 'no-repeat',
        imageRendering: 'pixelated',
      }}
    />
  );
}

interface TierRankIconProps {
  faction: 'humanity' | 'machines';
  tier: 1 | 2 | 3;
  size?: number;
  label?: string;
  decorative?: boolean;
}

export function TierRankIcon({
  faction,
  tier,
  size = 16,
  label,
  decorative = true,
}: TierRankIconProps) {
  return (
    <ApprovedUiIcon
      name={TIER_ICON_NAMES[faction][tier - 1]}
      size={size}
      label={label}
      decorative={decorative}
    />
  );
}

interface SplitLogoIconProps {
  variant?: SplitLogoVariantId;
  size?: number;
  decorative?: boolean;
  label?: string;
}

export function SplitLogoIcon({
  variant = 'icon_32',
  size = 32,
  decorative = false,
  label = 'Magic & Machines',
}: SplitLogoIconProps) {
  const asset = assetManager.resolver.resolveBranding('split_logo');
  useAssetRevision(asset);
  const frame = GAME_UI_SPLIT_LOGO_VARIANTS.find((item) => item.id === variant);
  if (!asset?.url || !frame) {
    return <span className="title-mark">M&amp;M</span>;
  }

  const sheetW = asset.staticMetadata?.width ?? UI_SPLIT_SHEET_W;
  const sheetH = asset.staticMetadata?.height ?? UI_SPLIT_SHEET_H;
  const scale = size / frame.width;
  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : label}
      className="inline-block shrink-0"
      style={{
        width: size,
        height: size,
        backgroundImage: `url("${asset.url}")`,
        backgroundPosition: `${-frame.sheetX * scale}px ${-frame.sheetY * scale}px`,
        backgroundSize: `${sheetW * scale}px ${sheetH * scale}px`,
        backgroundRepeat: 'no-repeat',
        imageRendering: 'pixelated',
      }}
    />
  );
}

interface HimCrestIconProps {
  variant?: HimLogoVariantId;
  size?: number;
  decorative?: boolean;
  label?: string;
}

export function HimCrestIcon({
  variant = 'badge_32',
  size = 24,
  decorative = false,
  label = 'H.I.M. mechanical eye',
}: HimCrestIconProps) {
  const asset = assetManager.resolver.resolveBranding('him_logo');
  useAssetRevision(asset);
  const frame = GAME_UI_HIM_LOGO_VARIANTS.find((item) => item.id === variant);
  if (!asset?.url || !frame) return null;

  const sheetW = asset.staticMetadata?.width ?? UI_HIM_SHEET_W;
  const sheetH = asset.staticMetadata?.height ?? UI_HIM_SHEET_H;
  const scale = size / frame.width;
  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : label}
      className="inline-block shrink-0"
      style={{
        width: size,
        height: size,
        backgroundImage: `url("${asset.url}")`,
        backgroundPosition: `${-frame.sheetX * scale}px ${-frame.sheetY * scale}px`,
        backgroundSize: `${sheetW * scale}px ${sheetH * scale}px`,
        backgroundRepeat: 'no-repeat',
        imageRendering: 'pixelated',
      }}
    />
  );
}

export function HimEyeMark({ size = 24 }: { size?: number }) {
  return <HimCrestIcon variant="mini_16" size={size} />;
}

const cachedFactionEmblemFallbackUrls = new Map<string, string>();
function getFactionEmblemFallbackDataUrl(
  emblemFaction: 'arcane' | 'void_eye',
  variant: FactionEmblemVariantId
): string | null {
  const key = `${emblemFaction}:${variant}`;
  const cached = cachedFactionEmblemFallbackUrls.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const frame = getFactionEmblemVariants(emblemFaction).find((item) => item.id === variant);
  if (!frame) return null;
  const url = frame.drawFn().toDataURL('image/png');
  cachedFactionEmblemFallbackUrls.set(key, url);
  return url;
}

const cachedFactionEmblemSheetCropUrls = new Map<string, string>();
function getFactionEmblemCroppedDataUrl(
  asset: ResolvedAsset,
  loadedImg: HTMLImageElement,
  emblemFaction: 'arcane' | 'void_eye',
  variant: FactionEmblemVariantId
): string | null {
  const key = `${asset.id}:${asset.url}:${emblemFaction}:${variant}:${loadedImg.naturalWidth}x${loadedImg.naturalHeight}`;
  const cached = cachedFactionEmblemSheetCropUrls.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const frame = getFactionEmblemVariants(emblemFaction).find((item) => item.id === variant);
  if (!frame || loadedImg.naturalWidth <= 0 || loadedImg.naturalHeight <= 0) return null;

  const scaleX = loadedImg.naturalWidth / UI_FAC_SHEET_W;
  const scaleY = loadedImg.naturalHeight / UI_FAC_SHEET_H;
  const sx = Math.round(frame.sheetX * scaleX);
  const sy = Math.round(frame.sheetY * scaleY);
  const sw = Math.max(1, Math.round(frame.width * scaleX));
  const sh = Math.max(1, Math.round(frame.height * scaleY));

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(loadedImg, sx, sy, sw, sh, 0, 0, sw, sh);

  try {
    const pixels = ctx.getImageData(0, 0, sw, sh).data;
    let hasVisiblePixel = false;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] > 0) {
        hasVisiblePixel = true;
        break;
      }
    }
    if (!hasVisiblePixel) return null;
  } catch {
    return null;
  }

  const dataUrl = canvas.toDataURL('image/png');
  cachedFactionEmblemSheetCropUrls.set(key, dataUrl);
  return dataUrl;
}

interface FactionEmblemIconProps {
  faction: 'humanity' | 'machines';
  variant?: FactionEmblemVariantId;
  size?: number;
  decorative?: boolean;
  label?: string;
}

export function FactionEmblemIcon({
  faction,
  variant = 'badge_32',
  size = 20,
  decorative = true,
  label,
}: FactionEmblemIconProps) {
  const asset = assetManager.resolver.resolveFactionEmblem(faction);
  useAssetRevision(asset);
  const emblemFaction = faction === 'humanity' ? 'arcane' : 'void_eye';
  const frame = getFactionEmblemVariants(emblemFaction).find((item) => item.id === variant);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [asset?.url, variant, faction]);

  if (!frame) return null;

  const loadedImg = asset ? assetManager.getImageSync(asset) : null;
  const croppedUrl =
    !imgFailed && asset && loadedImg
      ? getFactionEmblemCroppedDataUrl(asset, loadedImg, emblemFaction, variant)
      : null;
  const fallbackUrl = getFactionEmblemFallbackDataUrl(emblemFaction, variant);
  const resolvedSrc = croppedUrl ?? fallbackUrl;

  if (!resolvedSrc) return null;

  const altText = decorative
    ? ''
    : label ?? (faction === 'humanity' ? 'Humanity emblem' : 'Machines emblem');

  return (
    <img
      src={resolvedSrc}
      alt={altText}
      aria-hidden={decorative || undefined}
      width={size}
      height={size}
      draggable={false}
      onError={() => setImgFailed(true)}
      className="block shrink-0 select-none"
      style={{
        width: size,
        height: size,
        imageRendering: 'pixelated',
      }}
    />
  );
}

interface FactionRoundNodesProps {
  faction: RoundNodeFaction;
  wins: number;
  height?: number;
  className?: string;
}

export function FactionRoundNodes({
  faction,
  wins,
  height = ROUND_NODES_H,
  className = '',
}: FactionRoundNodesProps) {
  const clampedWins = Math.max(0, Math.min(3, Math.floor(wins)));
  const src = getFactionRoundNodesDataUrl(faction, clampedWins);
  if (!src) return null;

  const width = Math.round((ROUND_NODES_W / ROUND_NODES_H) * height);
  const label =
    faction === 'humanity'
      ? `Humanity round wins: ${clampedWins} of 3`
      : `Machines round wins: ${clampedWins} of 3`;

  return (
    <img
      src={src}
      alt={label}
      title={`${faction === 'humanity' ? 'Humanity' : 'Machines'} round wins: ${clampedWins}/3`}
      width={width}
      height={height}
      draggable={false}
      className={`block shrink-0 select-none ${className}`}
      style={{
        width,
        height,
        imageRendering: 'pixelated',
      }}
    />
  );
}

export function TitleMasthead({ className = '' }: { className?: string }) {
  const asset = assetManager.resolver.resolveBranding('title_logo');
  const [failed, setFailed] = useState(false);
  useAssetRevision(asset);

  useEffect(() => {
    setFailed(false);
  }, [asset?.url]);

  if (asset?.url && !failed) {
    return (
      <div className={`inline-block ${className}`}>
        <img
          src={asset.url}
          alt="MAGIC & MACHINES"
          width={280}
          height={112}
          draggable={false}
          onError={() => setFailed(true)}
          style={{ imageRendering: 'pixelated' }}
          className="w-full max-w-[336px] h-auto select-none block drop-shadow-[0_4px_12px_rgba(4,2,8,0.75)]"
        />
        <h1 className="sr-only">MAGIC &amp; MACHINES</h1>
      </div>
    );
  }

  return (
    <h1 className={`pixel-title text-4xl sm:text-5xl 2xl:text-6xl leading-[1.35] text-[var(--gold)] ${className}`}>
      MAGIC&amp;<br />
      <span className="text-[var(--player-bright)]">MACHINES</span>
    </h1>
  );
}

export function mapStatusTagToIcon(label: string): string | null {
  const lower = label.toLowerCase();
  if (lower.startsWith('shield')) return 'status_shield';
  if (lower.startsWith('taunted')) return 'status_taunt';
  if (lower.startsWith('frozen') || lower.startsWith('frost field')) return 'status_frozen';
  if (lower.startsWith('paralyzed') || lower.startsWith('static field')) return 'status_electrified';
  if (lower.startsWith('stunned')) return 'status_stunned';
  if (lower.startsWith('slowed')) return 'status_slowed';
  if (lower.startsWith('opening ') || lower.startsWith('kill ')) return 'status_vanish';
  if (lower.includes('bloodrage') || lower.includes('redline')) return 'status_rage';
  if (lower.startsWith('ambush')) return 'status_buff_up';
  if (lower.startsWith('spd +')) return 'status_overdrive';
  return null;
}

export function ApprovedStatusIcon({ label, size = 12 }: { label: string; size?: number }) {
  const iconId = mapStatusTagToIcon(label);
  if (!iconId) return null;
  return <ApprovedUiIcon name={iconId} size={size} />;
}

export function HimEyeAnimation({ size = 32, active = true }: { size?: number; active?: boolean }) {
  const asset = assetManager.resolver.resolveBattlefield('time_portal_him_eyes');
  useAssetRevision(asset);
  const atlas = asset?.staticMetadata?.atlas;
  if (!asset?.url || !atlas) {
    return <HimCrestIcon variant="square_32" size={size} />;
  }
  if (!active) {
    return <HimCrestIcon variant="square_32" size={size} />;
  }

  const cols = Math.max(1, atlas.columns);
  const fps = 8;
  const durationSec = cols / fps;
  const style = {
    width: size,
    height: size,
    backgroundImage: `url("${asset.url}")`,
    backgroundSize: `${cols * size}px ${Math.max(1, atlas.rows) * size}px`,
    backgroundRepeat: 'no-repeat',
    imageRendering: 'pixelated',
    animationName: 'himEyeCycle',
    animationDuration: `${durationSec}s`,
    animationTimingFunction: `steps(${cols}, end)`,
    animationIterationCount: 'infinite',
    '--him-end-x': `${-cols * size}px`,
  } as React.CSSProperties;

  return (
    <span
      role="img"
      aria-label="H.I.M. processing"
      className="him-eye-animation inline-block shrink-0"
      style={style}
    />
  );
}

let cachedButtonSheetUrl: string | null = null;
function getFallbackButtonSheetUrl(): string | null {
  if (cachedButtonSheetUrl) return cachedButtonSheetUrl;
  if (typeof document === 'undefined') return null;
  cachedButtonSheetUrl = makeGameUiButtonSheet('transparent').toDataURL('image/png');
  return cachedButtonSheetUrl;
}

interface ApprovedCloseButtonProps {
  onClick: () => void;
  label?: string;
  size?: number;
  className?: string;
}

export function ApprovedCloseButton({
  onClick,
  label = 'Close',
  size = 28,
  className = '',
}: ApprovedCloseButtonProps) {
  const asset = assetManager.resolver.resolveUi('buttons');
  useAssetRevision(asset);
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  const stateId = pressed ? 'btn_close_pressed' : hovered ? 'btn_close_hover' : 'btn_close_normal';
  const frame = GAME_UI_BUTTONS.find((item) => item.id === stateId);
  const sheetUrl = asset?.url || getFallbackButtonSheetUrl();
  const sheetW = asset?.staticMetadata?.width ?? UI_BTN_SHEET_W;
  const sheetH = asset?.staticMetadata?.height ?? UI_BTN_SHEET_H;

  if (!sheetUrl || !frame) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={label}
        className={`btn-close ${className}`}
        style={{ width: size, height: size }}
      >
        ×
      </button>
    );
  }

  const scale = size / frame.width;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setPressed(false);
      }}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onBlur={() => setPressed(false)}
      className={`btn-close-sprite inline-block shrink-0 cursor-pointer border-0 bg-transparent p-0 ${className}`}
      style={{
        width: size,
        height: size,
        backgroundImage: `url("${sheetUrl}")`,
        backgroundPosition: `${-frame.sheetX * scale}px ${-frame.sheetY * scale}px`,
        backgroundSize: `${sheetW * scale}px ${sheetH * scale}px`,
        backgroundRepeat: 'no-repeat',
        imageRendering: 'pixelated',
      }}
    />
  );
}

export type TooltipStatIconId =
  | 'stat_health'
  | 'stat_attack'
  | 'stat_defense'
  | 'stat_move_speed'
  | 'stat_attack_speed'
  | 'stat_range'
  | 'stat_crit'
  | 'stat_mana'
  | 'stat_energy';

const cachedTooltipStatUrls = new Map<string, string>();
function getTooltipPieceDataUrl(id: TooltipStatIconId): string | null {
  const cached = cachedTooltipStatUrls.get(id);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const piece = GAME_UI_TOOLTIP_PIECES.find((item) => item.id === id);
  if (!piece) return null;
  const url = piece.drawFn().toDataURL('image/png');
  cachedTooltipStatUrls.set(id, url);
  return url;
}

interface ApprovedTooltipStatIconProps {
  id: TooltipStatIconId;
  size?: number;
  label?: string;
  decorative?: boolean;
}

export function ApprovedTooltipStatIcon({
  id,
  size = 12,
  label,
  decorative = true,
}: ApprovedTooltipStatIconProps) {
  const asset = assetManager.resolver.resolveUi('tooltips');
  useAssetRevision(asset);
  const piece = GAME_UI_TOOLTIP_PIECES.find((item) => item.id === id);
  if (!piece) return null;

  const loadedImg = asset ? assetManager.getImageSync(asset) : null;
  if (asset?.url && loadedImg) {
    const sheetW = asset.staticMetadata?.width ?? UI_TOOLTIP_SHEET_W;
    const sheetH = asset.staticMetadata?.height ?? UI_TOOLTIP_SHEET_H;
    const scale = size / piece.width;
    return (
      <span
        role={decorative ? undefined : 'img'}
        aria-hidden={decorative || undefined}
        aria-label={decorative ? undefined : label ?? piece.shortLabel}
        className="inline-block shrink-0"
        style={{
          width: size,
          height: size,
          backgroundImage: `url("${asset.url}")`,
          backgroundPosition: `${-piece.sheetX * scale}px ${-piece.sheetY * scale}px`,
          backgroundSize: `${sheetW * scale}px ${sheetH * scale}px`,
          backgroundRepeat: 'no-repeat',
          imageRendering: 'pixelated',
        }}
      />
    );
  }

  const dataUrl = getTooltipPieceDataUrl(id);
  if (!dataUrl) return null;
  return (
    <img
      src={dataUrl}
      alt={decorative ? '' : label ?? piece.shortLabel}
      aria-hidden={decorative || undefined}
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      className="inline-block shrink-0 select-none"
    />
  );
}
