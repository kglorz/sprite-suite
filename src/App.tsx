/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useState } from 'react';
import JSZip from 'jszip';
import { Download } from 'lucide-react';
import {
  ANIM_STATE_META,
  BATTLER_UNITS,
  getUnitAnimFrameCount,
  make8DirectionSheet,
} from './engine/directionalSprites';
import { DirectionalInspector } from './components/DirectionalInspector';
import { AnimationMatrixView } from './components/AnimationMatrixView';
import { ProjectileStudio } from './components/ProjectileStudio';
import { EffectsStudio } from './components/EffectsStudio';
import { SkillsStudio } from './components/SkillsStudio';
import { HexAutobattler } from './components/HexAutobattler';
import {
  PROJECTILES,
  PROJECTILE_ANIM_META,
  makeProjectile8DirectionSheet,
} from './engine/projectileSprites';
import { BOARD_EFFECTS, makeBoardEffectSheet } from './engine/boardEffects';
import { CALLOUT_EFFECTS, makeCalloutEffectSheet } from './engine/calloutEffects';
import { STATUS_EFFECTS, makeStatusEffectSheet } from './engine/statusEffects';
import { ExportFormat, canvasToPngBlob, canvasToSvgBlob } from './engine/svgExport';

type ActiveTab = 'units' | 'skills' | 'effects' | 'matrix' | 'projectiles' | 'arena';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('units');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('svg');
  const [exporting, setExporting] = useState(false);

  const handleExportZip = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const zip = new JSZip();
      const isSvg = exportFormat === 'svg';
      const folderSvg = isSvg ? zip.folder('sheets_svg') : null;
      const folder1x = !isSvg ? zip.folder('sheets_1x') : null;
      const folder4x = !isSvg ? zip.folder('sheets_4x') : null;
      const projSvg = isSvg ? zip.folder('projectiles_svg') : null;
      const proj1x = !isSvg ? zip.folder('projectiles_1x') : null;
      const proj4x = !isSvg ? zip.folder('projectiles_4x') : null;
      const effectsSvg = isSvg ? zip.folder('effects_svg') : null;
      const effects1x = !isSvg ? zip.folder('effects_1x') : null;
      const effects4x = !isSvg ? zip.folder('effects_4x') : null;
      const statusSvg = isSvg ? zip.folder('status_svg') : null;
      const status1x = !isSvg ? zip.folder('status_1x') : null;
      const status4x = !isSvg ? zip.folder('status_4x') : null;
      const calloutsSvg = isSvg ? zip.folder('callouts_svg') : null;
      const callouts1x = !isSvg ? zip.folder('callouts_1x') : null;
      const callouts4x = !isSvg ? zip.folder('callouts_4x') : null;

      const manifest: Array<{
        category: 'unit' | 'projectile' | 'effect' | 'status' | 'callout';
        format: ExportFormat;
        id: string;
        name: string;
        animation: string;
        directions: string[];
        framesPerAnim: number;
        cellW: number;
        cellH: number;
      }> = [];

      for (const unit of BATTLER_UNITS) {
        for (const anim of ANIM_STATE_META) {
          const frameCount = getUnitAnimFrameCount(unit, anim.id);
          const sheet = make8DirectionSheet(unit, anim.id);
          if (isSvg && folderSvg) {
            folderSvg.file(
              `${unit.id}_${anim.id}_8dir_${frameCount}f.svg`,
              canvasToSvgBlob(sheet, 1)
            );
          } else {
            const blob1x = await canvasToPngBlob(sheet, 1);
            const blob4x = await canvasToPngBlob(sheet, 4);

            if (blob1x && folder1x) {
              folder1x.file(`${unit.id}_${anim.id}_8dir_${frameCount}f_1x.png`, blob1x);
            }
            if (blob4x && folder4x) {
              folder4x.file(`${unit.id}_${anim.id}_8dir_${frameCount}f_4x.png`, blob4x);
            }
          }

          manifest.push({
            category: 'unit',
            format: exportFormat,
            id: unit.id,
            name: unit.name,
            animation: anim.id,
            directions: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
            framesPerAnim: frameCount,
            cellW: unit.cellW,
            cellH: unit.cellH,
          });
        }
      }

      for (const proj of PROJECTILES) {
        for (const phase of PROJECTILE_ANIM_META) {
          const sheet = makeProjectile8DirectionSheet(proj, phase.id);
          if (isSvg && projSvg) {
            projSvg.file(
              `${proj.id}_${phase.id}_8dir_${proj.framesPerAnim}f.svg`,
              canvasToSvgBlob(sheet, 1)
            );
          } else {
            const blob1x = await canvasToPngBlob(sheet, 1);
            const blob4x = await canvasToPngBlob(sheet, 4);

            if (blob1x && proj1x) {
              proj1x.file(`${proj.id}_${phase.id}_8dir_${proj.framesPerAnim}f_1x.png`, blob1x);
            }
            if (blob4x && proj4x) {
              proj4x.file(`${proj.id}_${phase.id}_8dir_${proj.framesPerAnim}f_4x.png`, blob4x);
            }
          }

          manifest.push({
            category: 'projectile',
            format: exportFormat,
            id: proj.id,
            name: proj.name,
            animation: phase.id,
            directions: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
            framesPerAnim: proj.framesPerAnim,
            cellW: proj.cellW,
            cellH: proj.cellH,
          });
        }
      }

      for (const eff of BOARD_EFFECTS) {
        const sheet = makeBoardEffectSheet(eff, 'SE');
        if (isSvg && effectsSvg) {
          effectsSvg.file(
            `${eff.id}_SE_${eff.framesPerAnim}f.svg`,
            canvasToSvgBlob(sheet, 1)
          );
        } else {
          const blob1x = await canvasToPngBlob(sheet, 1);
          const blob4x = await canvasToPngBlob(sheet, 4);

          if (blob1x && effects1x) {
            effects1x.file(`${eff.id}_SE_${eff.framesPerAnim}f_1x.png`, blob1x);
          }
          if (blob4x && effects4x) {
            effects4x.file(`${eff.id}_SE_${eff.framesPerAnim}f_4x.png`, blob4x);
          }
        }

        manifest.push({
          category: 'effect',
          format: exportFormat,
          id: eff.id,
          name: eff.name,
          animation: eff.abilityName,
          directions: ['SE'],
          framesPerAnim: eff.framesPerAnim,
          cellW: eff.cellW,
          cellH: eff.cellH,
        });
      }

      for (const status of STATUS_EFFECTS) {
        const sheet = makeStatusEffectSheet(status);
        if (isSvg && statusSvg) {
          statusSvg.file(
            `${status.id}_${status.framesPerAnim}f.svg`,
            canvasToSvgBlob(sheet, 1)
          );
        } else {
          const blob1x = await canvasToPngBlob(sheet, 1);
          const blob4x = await canvasToPngBlob(sheet, 4);

          if (blob1x && status1x) {
            status1x.file(`${status.id}_${status.framesPerAnim}f_1x.png`, blob1x);
          }
          if (blob4x && status4x) {
            status4x.file(`${status.id}_${status.framesPerAnim}f_4x.png`, blob4x);
          }
        }

        manifest.push({
          category: 'status',
          format: exportFormat,
          id: status.id,
          name: status.name,
          animation: status.abilityName,
          directions: ['UNIT_OVERLAY'],
          framesPerAnim: status.framesPerAnim,
          cellW: status.cellW,
          cellH: status.cellH,
        });
      }

      for (const callout of CALLOUT_EFFECTS) {
        const sheet = makeCalloutEffectSheet(callout);
        if (isSvg && calloutsSvg) {
          calloutsSvg.file(
            `${callout.id}_${callout.framesPerAnim}f.svg`,
            canvasToSvgBlob(sheet, 1)
          );
        } else {
          const blob1x = await canvasToPngBlob(sheet, 1);
          const blob4x = await canvasToPngBlob(sheet, 4);

          if (blob1x && callouts1x) {
            callouts1x.file(`${callout.id}_${callout.framesPerAnim}f_1x.png`, blob1x);
          }
          if (blob4x && callouts4x) {
            callouts4x.file(`${callout.id}_${callout.framesPerAnim}f_4x.png`, blob4x);
          }
        }

        manifest.push({
          category: 'callout',
          format: exportFormat,
          id: callout.id,
          name: callout.name,
          animation: callout.abilityName,
          directions: ['HEAD'],
          framesPerAnim: callout.framesPerAnim,
          cellW: callout.cellW,
          cellH: callout.cellH,
        });
      }

      zip.file('manifest.json', JSON.stringify(manifest, null, 2));

      const archiveBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(archiveBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `autobattler-sprite-suite-${exportFormat}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#12161f] text-[#e6ebf5]">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#12161f]/95 backdrop-blur-xs border-b border-[#262e40]">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
              onClick={(e) => {
              e.preventDefault();
              setActiveTab('units');
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <span>AutoBattler Sprite Suite</span>
          </a>

          {/* Zone 2: Single-Line Navigation Links */}
          <nav
            aria-label="Primary Workspace Views"
            className="flex items-center gap-6 overflow-x-auto no-scrollbar"
          >
            {(
              [
                { id: 'units', label: 'Units' },
                { id: 'skills', label: 'Skills' },
                { id: 'effects', label: 'Effects' },
                { id: 'projectiles', label: 'Projectiles' },
                { id: 'matrix', label: 'Animation Matrix' },
                { id: 'arena', label: 'Hex Arena' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'border-amber-400 text-white'
                      : 'border-transparent text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="shrink-0 flex items-center gap-2">
            <div
              role="group"
              aria-label="Export Format"
              className="flex items-center bg-[#181d29] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
            >
              <button
                type="button"
                onClick={() => setExportFormat('svg')}
                className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  exportFormat === 'svg'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                SVG
              </button>
              <button
                type="button"
                onClick={() => setExportFormat('png')}
                className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  exportFormat === 'png'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                PNG
              </button>
            </div>
            <button
              onClick={handleExportZip}
              disabled={exporting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {exporting
                  ? `Packing ${exportFormat.toUpperCase()} ZIP...`
                  : `Export All (${exportFormat.toUpperCase()})`}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1">
        {activeTab === 'units' && <DirectionalInspector />}
        {activeTab === 'skills' && <SkillsStudio />}
        {activeTab === 'effects' && <EffectsStudio />}
        {activeTab === 'projectiles' && <ProjectileStudio />}
        {activeTab === 'matrix' && <AnimationMatrixView />}
        {activeTab === 'arena' && <HexAutobattler />}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#262e40] py-5 px-6 text-xs text-[#64748b]">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>AutoBattler Sprite Suite</span>
          <span>8-Directional 10-Animation Engine · SVG &amp; 1× / 4× PNG ZIP Export</span>
        </div>
      </footer>
    </div>
  );
}
