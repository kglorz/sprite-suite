import { useEffect, useState } from 'react';
import { Gamepad2, Wrench } from 'lucide-react';
import { GameApp } from './game/GameApp';
import { StudioApp } from './StudioApp';

export type AppMode = 'studio' | 'game';

const SHELL_MODE_STORAGE_KEY = 'sprite_suite_shell_mode_v1';

function readInitialMode(): AppMode {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('mode');
    if (param === 'game' || param === 'studio') {
      return param;
    }
    try {
      const saved = window.localStorage.getItem(SHELL_MODE_STORAGE_KEY);
      if (saved === 'game' || saved === 'studio') {
        return saved;
      }
    } catch {
      // Ignore storage access failures
    }
  }
  return 'studio';
}

export default function App() {
  const [mode, setMode] = useState<AppMode>(readInitialMode);

  useEffect(() => {
    try {
      window.localStorage.setItem(SHELL_MODE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage access failures
    }

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', mode);
      window.history.replaceState(null, '', url.toString());
    }
  }, [mode]);

  return (
    <div className={mode === 'game' ? 'h-screen flex flex-col overflow-hidden' : 'min-h-screen flex flex-col'}>
      {/* Unified Mode Switcher Bar */}
      <div
        role="region"
        aria-label="Application Mode Switcher"
        className="sticky top-0 z-50 h-10 shrink-0 bg-[#101216] border-b border-[#46515A] px-4 sm:px-6 flex items-center justify-between gap-4 text-xs"
      >
        <div className="flex items-center gap-2 text-[#94a3b8] font-mono tracking-tight">
          <span className="font-semibold text-[#e6ebf5]">Magic &amp; Machines</span>
          <span className="text-[#475569]">/</span>
          <span>Unified Shell</span>
        </div>

        <div
          role="tablist"
          aria-label="Workspace Mode"
          className="inline-flex items-center bg-[#141925] border border-[#262e40] rounded-md p-0.5 gap-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'game'}
            onClick={() => setMode('game')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm font-medium transition-colors cursor-pointer ${
              mode === 'game'
                ? 'bg-[#B18A50] text-[#101216] font-semibold'
                : 'text-[#A9B5BF] hover:text-[#EADCC0]'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span>Game Mode</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'studio'}
            onClick={() => setMode('studio')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm font-medium transition-colors cursor-pointer ${
              mode === 'studio'
                ? 'bg-[#E4BC78] text-[#101216] font-semibold'
                : 'text-[#A9B5BF] hover:text-[#EADCC0]'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Developer Studio</span>
          </button>
        </div>
      </div>

      {mode === 'game' ? (
        <GameApp onSwitchToStudio={() => setMode('studio')} />
      ) : (
        <StudioApp />
      )}
    </div>
  );
}
