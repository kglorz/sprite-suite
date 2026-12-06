import React, { useEffect, useState } from 'react';
import { GAME_UI_HIM_LOGO_VARIANTS, UI_HIM_SHEET_H, UI_HIM_SHEET_W } from '../../engine/gameUiHimLogo';
import { GAME_UI_ICONS, UI_ICON_SHEET_H, UI_ICON_SHEET_W } from '../../engine/gameUiIcons';
import { getSynergyIcons, type SynergyId, type SynergyTier } from '../../engine/gameUiSynergy';
import { assetManager } from '../../shared/assets';

const TIER_ICON_NAMES = {
  humanity: ['rank_humanity_novice', 'rank_humanity_veteran', 'rank_humanity_master'],
  machines: ['rank_machine_gen1', 'rank_machine_gen2', 'rank_machine_gen3'],
} as const;

function useAssetRevision(): number {
  const [revision, setRevision] = useState(0);
  useEffect(() => assetManager.subscribe(() => setRevision((value) => value + 1)), []);
  return revision;
}

interface ApprovedUiIconProps {
  name: string;
  size?: number;
  label?: string;
  decorative?: boolean;
}

export function ApprovedUiIcon({ name, size = 16, label, decorative = true }: ApprovedUiIconProps) {
  useAssetRevision();
  const asset = assetManager.resolver.resolveUi('icons');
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
}

export function ApprovedSynergyIcon({
  faction,
  synergyId,
  tier = 'inactive',
  size = 18,
}: ApprovedSynergyIconProps) {
  useAssetRevision();
  const asset = assetManager.resolver.resolveUi(faction === 'humanity' ? 'synergy_humanity' : 'synergy_machines');
  const icon = getSynergyIcons(faction).find((item) => item.synergyId === synergyId && item.tier === tier);
  if (!asset?.url || !asset.staticMetadata || !icon) return null;

  const scale = size / icon.width;
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0"
      style={{
        width: size,
        height: size,
        backgroundImage: `url("${asset.url}")`,
        backgroundPosition: `${-icon.sheetX * scale}px ${-icon.sheetY * scale}px`,
        backgroundSize: `${asset.staticMetadata.width * scale}px ${asset.staticMetadata.height * scale}px`,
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
}

export function TierRankIcon({ faction, tier, size = 16 }: TierRankIconProps) {
  return <ApprovedUiIcon name={TIER_ICON_NAMES[faction][tier - 1]} size={size} />;
}

export function HimEyeMark({ size = 24 }: { size?: number }) {
  useAssetRevision();
  const asset = assetManager.resolver.resolveBranding('him_logo');
  const frame = GAME_UI_HIM_LOGO_VARIANTS.find((item) => item.id === 'mini_16');
  if (!asset?.url || !frame) return null;

  const scale = size / frame.width;
  return (
    <span
      role="img"
      aria-label="H.I.M. mechanical eye"
      className="inline-block shrink-0"
      style={{
        width: size,
        height: size,
        backgroundImage: `url("${asset.url}")`,
        backgroundPosition: `${-frame.sheetX * scale}px ${-frame.sheetY * scale}px`,
        backgroundSize: `${UI_HIM_SHEET_W * scale}px ${UI_HIM_SHEET_H * scale}px`,
        backgroundRepeat: 'no-repeat',
        imageRendering: 'pixelated',
      }}
    />
  );
}

export function HimEyeAnimation({ size = 32 }: { size?: number }) {
  useAssetRevision();
  const asset = assetManager.resolver.resolveBattlefield('time_portal_him_eyes');
  const atlas = asset?.staticMetadata?.atlas;
  if (!asset?.url || !atlas) return null;

  return (
    <span
      role="img"
      aria-label="H.I.M. processing"
      className="him-eye-animation inline-block shrink-0"
      style={{
        width: size,
        height: size,
        backgroundImage: `url("${asset.url}")`,
        backgroundSize: `${atlas.columns * 100}% ${atlas.rows * 100}%`,
      }}
    />
  );
}
