import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { canReplayBattle, getPlaybackEndIndex, getPlaybackSnapshot } from './components/battlePlayback';
import { EpochSummaryScreen } from './components/EpochSummaryScreen';
import {
  FloatingBattleDock,
  FloatingCornerActions,
  TopCenterEpochHud,
} from './components/FloatingBattleControls';
import { HexBoardCanvas, HoverUnitInfo } from './components/HexBoardCanvas';
import {
  HelpModal,
  SettingsModal,
  TutorialOverlay,
} from './components/Modals';
import { ResultPanel } from './components/ResultPanel';
import { SynergyColumn } from './components/SynergyColumn';
import { ArmyPresetId, TarotPrepFooter } from './components/TarotPrepFooter';
import type { BenchDiscardEvent } from './components/SpriteBench';
import { AbilityInspector, type InspectedAbilityTarget } from './components/AbilityInspector';
import { TitleScreen } from './components/TitleScreen';
import { UnitTooltip } from './components/UnitTooltip';
import { ValorRefundOverlay, type CurrencyFlightBurst } from './components/ValorRefundOverlay';
import { preloadScreenAssets } from './components/unitSprites';
import { ARENA_CANVAS_H, ARENA_CANVAS_W, gameAxialToArenaPixel } from '../engine/hexArenaBoard';
import { registerPixelButtonCssVars } from './engine/pixelButtonSprites';
import { registerPixelPanelCssVars } from './engine/pixelPanelSprites';
import { runGAInWorker, runPSOInWorker } from './engine/aiWorkerClient';
import {
  CLASS_DEFS,
  COMBAT_RULES_VERSION,
  TIER_BONUSES,
  clonePSOProfile,
  getDefaultPSOProfile,
  getTierDisplayName,
} from './engine/classes';
import {
  autoFillFormation,
  cloneFormation,
  getInvestedValor,
  getSpaceCapForYear,
  getUpgradeCostToNextTier,
  getUsedSpace,
  nextUnitId,
  validateFormation,
} from './engine/economy';
import { buildBattleExplanation } from './engine/explainer';
import { BATTLEFIELD_CONFIG, isHexInTeamZone, offsetToAxial } from './engine/hex';
import {
  clearSavedCampaign,
  createInitialCampaignState,
  exportSaveJson,
  importSaveJson,
  loadCampaignState,
  loadSettings,
  saveCampaignState,
  saveSettings,
} from './engine/persistence';
import { runBattleSimulation } from './engine/simulator';
import { playPlaceSound, playUpgradeSound, playVictorySound } from './engine/sound';
import {
  BalanceStats,
  BattleResult,
  BattleSnapshot,
  CampaignState,
  DamageMeterEntry,
  Difficulty,
  GameSettings,
  PlacedUnit,
  Tier,
  UnitClassId,
  YearLog,
} from './engine/types';

registerPixelButtonCssVars();
registerPixelPanelCssVars();

function dropDifficultyTier(d: Difficulty): Difficulty {
  if (d === 'hard') return 'normal';
  return 'easy';
}

export interface GameAppProps {
  onSwitchToStudio?: () => void;
}

export function GameApp(_props: GameAppProps = {}) {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [savedSnapshot, setSavedSnapshot] = useState<CampaignState | null>(() => loadCampaignState());
  const [campaign, setCampaign] = useState<CampaignState>(() => {
    const existing = loadCampaignState();
    const init = existing ?? createInitialCampaignState(false);
    return { ...init, screen: 'TITLE' };
  });

  // Planning Undo/Redo & Selection
  const [undoStack, setUndoStack] = useState<PlacedUnit[][]>([]);
  const [redoStack, setRedoStack] = useState<PlacedUnit[][]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [armedBenchClass, setArmedBenchClass] = useState<UnitClassId | null>(null);
  const [showLastAiOverlay, setShowLastAiOverlay] = useState(true);
  // Pure UI hover & ability inspector state
  const [hoverInfo, setHoverInfo] = useState<HoverUnitInfo | null>(null);
  const [inspectedAbility, setInspectedAbility] = useState<InspectedAbilityTarget | null>(null);
  const hoverClearTimerRef = useRef<number | null>(null);
  const tooltipHoveredRef = useRef(false);
  const [toast, setToast] = useState<string | null>(null);

  // Portal Analysis & Battle Intro Coordination
  const [analysisWorkerDone, setAnalysisWorkerDone] = useState(false);
  const [battleIntroDone, setBattleIntroDone] = useState(true);
  const portalAnalysisResolverRef = useRef<(() => void) | null>(null);
  const pipelineRunIdRef = useRef(0);

  // Battle Playback & Replay
  const [activeBattle, setActiveBattle] = useState<BattleResult | null>(null);
  const [tickIndex, setTickIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [victoryCelebration, setVictoryCelebration] = useState(false);
  const [battleSpeed, setBattleSpeed] = useState<1 | 2>(() =>
    settings.animationSpeed === 2 ? 2 : 1
  );
  const [isReplayMode, setIsReplayMode] = useState(false);
  const campaignBeforeReplay = useRef<CampaignState | null>(null);

  // Modals, Damage Meter & Tutorial
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [damageMeterOpen, setDamageMeterOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const [boardDragState, setBoardDragState] = useState<{
    unitId: string;
    overBench: boolean;
  } | null>(null);
  const [benchDiscardEvent, setBenchDiscardEvent] = useState<BenchDiscardEvent | null>(null);
  const discardSeqRef = useRef(0);
  const [currencyBursts, setCurrencyBursts] = useState<CurrencyFlightBurst[]>([]);
  const [valorPulseKey, setValorPulseKey] = useState(0);
  const burstSeqRef = useRef(0);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const spawnCurrencyFlight = useCallback(
    (
      unit: PlacedUnit,
      count: number,
      origin?: { source: 'bench_drop'; clientX: number; clientY: number }
    ) => {
      if (count <= 0 || typeof document === 'undefined') return;
      const counterEl = document.querySelector<HTMLElement>(
        '[data-valor-counter="true"]'
      );
      if (!counterEl) return;
      const targetRect = counterEl.getBoundingClientRect();
      const targetX = targetRect.left + targetRect.width / 2;
      const targetY = targetRect.top + targetRect.height / 2;

      let startX = targetX;
      let startY = targetY;

      if (origin?.source === 'bench_drop') {
        startX = origin.clientX;
        startY = origin.clientY;
      } else {
        const boardCanvas = document.querySelector<HTMLCanvasElement>(
          '[data-tutorial-target="board-canvas"] canvas'
        );
        if (boardCanvas) {
          const rect = boardCanvas.getBoundingClientRect();
          const arenaPt = gameAxialToArenaPixel(unit.q, unit.r, 'castle_west');
          const canvasW = Math.max(1, boardCanvas.width || ARENA_CANVAS_W);
          const canvasH = Math.max(1, boardCanvas.height || ARENA_CANVAS_H);
          startX = rect.left + (arenaPt.x / canvasW) * rect.width;
          startY = rect.top + (arenaPt.y / canvasH) * rect.height;
        }
      }

      const id = ++burstSeqRef.current;
      setCurrencyBursts((prev) => [
        ...prev,
        {
          id,
          kind: 'valor',
          startX,
          startY,
          targetX,
          targetY,
          count,
        },
      ]);
    },
    []
  );

  const clearHoverImmediately = useCallback(() => {
    if (hoverClearTimerRef.current !== null) {
      window.clearTimeout(hoverClearTimerRef.current);
      hoverClearTimerRef.current = null;
    }
    tooltipHoveredRef.current = false;
    setHoverInfo(null);
  }, []);

  const handleHoverUnit = useCallback((next: HoverUnitInfo | null) => {
    if (next) {
      if (hoverClearTimerRef.current !== null) {
        window.clearTimeout(hoverClearTimerRef.current);
        hoverClearTimerRef.current = null;
      }
      setHoverInfo(next);
      return;
    }
    if (tooltipHoveredRef.current) return;
    if (hoverClearTimerRef.current !== null) {
      window.clearTimeout(hoverClearTimerRef.current);
    }
    hoverClearTimerRef.current = window.setTimeout(() => {
      hoverClearTimerRef.current = null;
      if (!tooltipHoveredRef.current) {
        setHoverInfo(null);
      }
    }, 180);
  }, []);

  useEffect(() => {
    if (boardDragState) {
      clearHoverImmediately();
    }
  }, [boardDragState, clearHoverImmediately]);

  useEffect(() => {
    const onDragStart = () => clearHoverImmediately();
    window.addEventListener('dragstart', onDragStart, true);
    return () => {
      window.removeEventListener('dragstart', onDragStart, true);
      if (hoverClearTimerRef.current !== null) {
        window.clearTimeout(hoverClearTimerRef.current);
      }
    };
  }, [clearHoverImmediately]);

  useEffect(() => {
    if (campaign.screen !== 'GAME') {
      clearHoverImmediately();
      setInspectedAbility(null);
      setCurrencyBursts([]);
      setVictoryCelebration(false);
      pipelineRunIdRef.current += 1;
      portalAnalysisResolverRef.current?.();
      portalAnalysisResolverRef.current = null;
    }
  }, [campaign.screen, clearHoverImmediately]);

  useEffect(() => {
    if (campaign.phase !== 'PLAN') {
      setCurrencyBursts([]);
    }
  }, [campaign.phase]);

  const waitForPortalAnalysisDone = useCallback(() => {
    return new Promise<void>((resolve) => {
      portalAnalysisResolverRef.current?.();
      portalAnalysisResolverRef.current = resolve;
    });
  }, []);

  const handlePortalAnalysisComplete = useCallback(() => {
    const resolve = portalAnalysisResolverRef.current;
    portalAnalysisResolverRef.current = null;
    resolve?.();
  }, []);

  const handleBattleIntroComplete = useCallback(() => {
    setBattleIntroDone(true);
  }, []);

  // Persist settings
  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next: GameSettings = { ...prev, ...patch };
      if (next.animationSpeed !== 1 && next.animationSpeed !== 2) {
        next.animationSpeed = 2;
      }
      saveSettings(next);
      if (patch.animationSpeed) {
        setBattleSpeed(next.animationSpeed);
      }
      return next;
    });
  }, []);

  // Color-blind theme attribute is scoped directly to the .mm-app wrapper below.

  // Autosave campaign when in GAME or EPOCH_SUMMARY
  useEffect(() => {
    if (campaign.screen !== 'TITLE' && !isReplayMode) {
      saveCampaignState(campaign);
      setSavedSnapshot(campaign);
    }
  }, [campaign, isReplayMode]);

  // Selective screen-based preloading (never load unused studio/audio/heavy sheets upfront)
  useEffect(() => {
    if (campaign.screen === 'TITLE') {
      void preloadScreenAssets('TITLE');
    } else if (campaign.phase === 'BATTLE' || campaign.phase === 'RESULT') {
      void preloadScreenAssets('BATTLE');
    } else {
      void preloadScreenAssets('PLAN');
    }
  }, [campaign.screen, campaign.phase]);

  const aiEvolutionSummary = useMemo(() => {
    if (campaign.lastKnownAiFormation.length === 0) return null;
    const summarize = (list: PlacedUnit[]) => {
      const counts: Record<string, number> = {};
      let tierSum = 0;
      for (const u of list) {
        counts[u.classId] = (counts[u.classId] ?? 0) + 1;
        tierSum += u.tier;
      }
      return { counts, tierSum };
    };

    let prevFormation: PlacedUnit[] | null = null;
    if (campaign.currentEpochLogs.length >= 2) {
      prevFormation = campaign.currentEpochLogs[campaign.currentEpochLogs.length - 2].aiFormation;
    } else if (campaign.trainingHistory.length > 0 && campaign.currentEpochLogs.length === 0) {
      prevFormation = campaign.trainingHistory[campaign.trainingHistory.length - 1].aiFormation;
    }

    if (!prevFormation) {
      const curText = (Object.keys(summarize(campaign.lastKnownAiFormation).counts) as UnitClassId[])
        .map((c) => `${summarize(campaign.lastKnownAiFormation).counts[c]}x ${CLASS_DEFS[c].aiName}`)
        .join(' · ');
      return `Last seen: ${curText}`;
    }

    const cur = summarize(campaign.lastKnownAiFormation);
    const prev = summarize(prevFormation);
    const changes: string[] = [];
    for (const c of Object.keys({ ...cur.counts, ...prev.counts }) as UnitClassId[]) {
      const diff = (cur.counts[c] ?? 0) - (prev.counts[c] ?? 0);
      if (diff > 0) changes.push(`+${diff} ${CLASS_DEFS[c].aiName}`);
      else if (diff < 0) changes.push(`${diff} ${CLASS_DEFS[c].aiName}`);
    }
    const tierDiff = cur.tierSum - prev.tierSum;
    if (tierDiff > 0) changes.push(`+${tierDiff} Tier`);
    return changes.length > 0
      ? changes.join(' · ')
      : `Repositioned (${campaign.lastKnownAiFormation.length} units)`;
  }, [campaign.lastKnownAiFormation, campaign.currentEpochLogs, campaign.trainingHistory, campaign.epoch]);

  const effectiveDifficulty: Difficulty = useMemo(() => {
    if (campaign.effectiveDifficultyDrop) {
      return dropDifficultyTier(settings.difficulty);
    }
    return settings.difficulty;
  }, [campaign.effectiveDifficultyDrop, settings.difficulty]);

  const spaceCap = getSpaceCapForYear(campaign.year);
  const usedSpace = getUsedSpace(campaign.playerFormation);
  const investedValor = getInvestedValor(campaign.playerFormation);
  const availableValor = campaign.playerValorEarned - investedValor;

  const validationIssues = useMemo(
    () =>
      validateFormation(
        campaign.playerFormation,
        'player',
        spaceCap,
        campaign.playerValorEarned
      ),
    [campaign.playerFormation, spaceCap, campaign.playerValorEarned]
  );

  const warningUnitIds = useMemo(() => {
    const ids = new Set<string>();
    for (const iss of validationIssues) {
      if (iss.code === 'OVER_SPACE' || iss.code === 'OVER_VALOR') continue;
      for (const id of iss.unitIds) ids.add(id);
    }
    return ids;
  }, [validationIssues]);

  const selectedPlacedUnit = useMemo(
    () => campaign.playerFormation.find((u) => u.id === selectedUnitId) ?? null,
    [campaign.playerFormation, selectedUnitId]
  );

  // Planning mutation helper with Undo/Redo support
  const applyFormationChange = useCallback((nextFormation: PlacedUnit[]) => {
    setCampaign((prev) => {
      setUndoStack((u) => [...u.slice(-29), cloneFormation(prev.playerFormation)]);
      setRedoStack([]);
      return {
        ...prev,
        playerFormation: nextFormation,
      };
    });
  }, []);

  const handleUndo = useCallback(() => {
    if (campaign.phase !== 'PLAN' || undoStack.length === 0) return;
    const prevForm = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, cloneFormation(campaign.playerFormation)]);
    setCampaign((c) => ({ ...c, playerFormation: prevForm }));
  }, [campaign.phase, campaign.playerFormation, undoStack]);

  const handleRedo = useCallback(() => {
    if (campaign.phase !== 'PLAN' || redoStack.length === 0) return;
    const nextForm = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, cloneFormation(campaign.playerFormation)]);
    setCampaign((c) => ({ ...c, playerFormation: nextForm }));
  }, [campaign.phase, campaign.playerFormation, redoStack]);

  const handlePlaceNewUnit = useCallback(
    (classId: UnitClassId, q: number, r: number) => {
      if (campaign.phase !== 'PLAN') return;
      if (!isHexInTeamZone(q, r, 'player')) {
        showToast('Units cannot be placed in the Neutral Zone or AI Zone.');
        return;
      }
      const occupant = campaign.playerFormation.find((u) => u.q === q && u.r === r);
      if (occupant) {
        showToast('Hex is already occupied.');
        return;
      }
      const newUnit: PlacedUnit = {
        id: nextUnitId('p'),
        classId,
        tier: 1,
        q,
        r,
      };
      applyFormationChange([...campaign.playerFormation, newUnit]);
      setSelectedUnitId(newUnit.id);
      setArmedBenchClass(null);
      playPlaceSound(settings.soundEnabled);
    },
    [campaign.phase, campaign.playerFormation, applyFormationChange, showToast, settings.soundEnabled]
  );

  const handleMoveUnit = useCallback(
    (unitId: string, q: number, r: number) => {
      if (campaign.phase !== 'PLAN') return;
      if (!isHexInTeamZone(q, r, 'player')) return;
      const occupant = campaign.playerFormation.find((u) => u.q === q && u.r === r && u.id !== unitId);
      const moving = campaign.playerFormation.find((u) => u.id === unitId);
      if (!moving) return;

      let next: PlacedUnit[];
      if (occupant) {
        // Swap positions cleanly
        next = campaign.playerFormation.map((u) => {
          if (u.id === unitId) return { ...u, q, r };
          if (u.id === occupant.id) return { ...u, q: moving.q, r: moving.r };
          return u;
        });
      } else {
        next = campaign.playerFormation.map((u) => (u.id === unitId ? { ...u, q, r } : u));
      }
      applyFormationChange(next);
      playPlaceSound(settings.soundEnabled);
    },
    [campaign.phase, campaign.playerFormation, applyFormationChange, settings.soundEnabled]
  );

  const handleRecallUnit = useCallback(
    (
      unitId: string,
      discardOrigin?: { source: 'bench_drop'; clientX: number; clientY: number }
    ) => {
      if (campaign.phase !== 'PLAN') return;
      const target = campaign.playerFormation.find((u) => u.id === unitId);
      if (!target) return;
      if (discardOrigin?.source === 'bench_drop') {
        setBenchDiscardEvent({
          key: ++discardSeqRef.current,
          classId: target.classId,
          clientX: discardOrigin.clientX,
          clientY: discardOrigin.clientY,
        });
      }
      const refund = TIER_BONUSES[target.tier].valorTotal;
      if (refund > 0) {
        spawnCurrencyFlight(target, refund, discardOrigin);
      }
      const next = campaign.playerFormation.filter((u) => u.id !== unitId);
      applyFormationChange(next);
      if (selectedUnitId === unitId) setSelectedUnitId(null);
      const tierName = getTierDisplayName(target.tier, 'player');
      const unitName = CLASS_DEFS[target.classId].playerName;
      showToast(
        refund > 0
          ? `Recalled ${tierName} ${unitName} (+${refund} Valor refunded)`
          : `Recalled ${unitName}`
      );
    },
    [
      campaign.phase,
      campaign.playerFormation,
      applyFormationChange,
      selectedUnitId,
      showToast,
      spawnCurrencyFlight,
    ]
  );

  const handleUpgradeUnit = useCallback(
    (unitId: string) => {
      if (campaign.phase !== 'PLAN') return;
      const target = campaign.playerFormation.find((u) => u.id === unitId);
      if (!target || target.tier >= 3) return;
      const nextTier = (target.tier + 1) as Tier;
      const nextTierName = getTierDisplayName(nextTier, 'player');
      const unitName = CLASS_DEFS[target.classId].playerName;
      const cost = getUpgradeCostToNextTier(target.tier);
      if (availableValor < cost) {
        showToast(`Not enough Valor for ${nextTierName} (needs ${cost}).`);
        return;
      }
      const next = campaign.playerFormation.map((u) =>
        u.id === unitId ? { ...u, tier: nextTier } : u
      );
      applyFormationChange(next);
      playUpgradeSound(settings.soundEnabled);
      showToast(`Upgraded ${unitName} to ${nextTierName}`);
    },
    [campaign.phase, campaign.playerFormation, availableValor, applyFormationChange, showToast, settings.soundEnabled]
  );

  const handleAutoFill = useCallback(() => {
    if (campaign.phase !== 'PLAN') return;
    const filled = autoFillFormation(spaceCap, campaign.playerValorEarned, 'player');
    applyFormationChange(filled);
    setSelectedUnitId(null);
    showToast('Auto-filled balanced formation within Army Size and Valor.');
  }, [campaign.phase, spaceCap, campaign.playerValorEarned, applyFormationChange, showToast]);

  const handleCopyLastYear = useCallback(() => {
    if (campaign.phase !== 'PLAN' || campaign.lastYearPlayerFormation.length === 0) return;
    const copied = campaign.lastYearPlayerFormation.map((u) => ({
      ...u,
      id: nextUnitId('p'),
    }));
    applyFormationChange(copied);
    setSelectedUnitId(null);
    showToast("Copied last Year's formation.");
  }, [campaign.phase, campaign.lastYearPlayerFormation, applyFormationChange, showToast]);

  const handleClearBoard = useCallback(() => {
    if (campaign.phase !== 'PLAN') return;
    for (const unit of campaign.playerFormation) {
      const refund = TIER_BONUSES[unit.tier].valorTotal;
      if (refund > 0) {
        spawnCurrencyFlight(unit, refund);
      }
    }
    applyFormationChange([]);
    setSelectedUnitId(null);
  }, [campaign.phase, campaign.playerFormation, applyFormationChange, spawnCurrencyFlight]);

  const handleSelectPreset = useCallback(
    (preset: ArmyPresetId) => {
      if (campaign.phase !== 'PLAN') return;
      if (preset === 'auto') {
        handleAutoFill();
        return;
      }
      if (preset === 'last_year') {
        handleCopyLastYear();
        return;
      }

      const slots: Array<{ col: number; row: number; classId: UnitClassId }> =
        preset === 'vanguard'
          ? [
              { col: 2, row: 3, classId: 'knight' },
              { col: 2, row: 1, classId: 'barbarian' },
              { col: 0, row: 3, classId: 'archer' },
              { col: 2, row: 5, classId: 'knight' },
              { col: 1, row: 2, classId: 'barbarian' },
              { col: 0, row: 5, classId: 'mage' },
              { col: 1, row: 4, classId: 'knight' },
            ]
          : [
              { col: 2, row: 3, classId: 'knight' },
              { col: 0, row: 2, classId: 'mage' },
              { col: 0, row: 4, classId: 'archer' },
              { col: 2, row: 1, classId: 'knight' },
              { col: 0, row: 1, classId: 'mage' },
              { col: 0, row: 5, classId: 'archer' },
              { col: 1, row: 3, classId: 'barbarian' },
            ];

      const formation: PlacedUnit[] = slots.slice(0, spaceCap).map((slot) => {
        const { q, r } = offsetToAxial(slot.col, slot.row);
        return {
          id: nextUnitId('p'),
          classId: slot.classId,
          tier: 1,
          q,
          r,
        };
      });

      applyFormationChange(formation);
      setSelectedUnitId(null);
      setArmedBenchClass(null);
      playPlaceSound(settings.soundEnabled);
      showToast(
        preset === 'vanguard'
          ? 'Applied Iron Vanguard preset.'
          : 'Applied Arcane Volley preset.'
      );
    },
    [
      campaign.phase,
      spaceCap,
      applyFormationChange,
      handleAutoFill,
      handleCopyLastYear,
      settings.soundEnabled,
      showToast,
    ]
  );

  // Finalize battle into RESULT phase
  const finalizeBattleResult = useCallback(
    (res: BattleResult, currentState: CampaignState, psoPayload?: typeof currentState.lastPsoStats) => {
      const playerWon = res.winner === 'player';
      const valorGain = currentState.year < 5 ? (playerWon ? 2 : 3) : 0;

      const isEpochDone = currentState.year >= 5;
      const explanation = buildBattleExplanation({
        epoch: currentState.epoch,
        year: currentState.year,
        playerFormation: currentState.playerFormation,
        aiFormation: currentState.aiFormation,
        playerWeights: currentState.playerWeights,
        aiWeights: currentState.aiWeights,
        previousAiWeights: currentState.lastBestAiWeights,
        currentEpochLogs: currentState.currentEpochLogs,
        trainingHistory: currentState.trainingHistory,
        isOverclock: currentState.year === 5,
        seed: res.seed,
        aiValidated: psoPayload ? psoPayload.aiValidated : false,
        gaStats: currentState.lastGaStats,
        psoStats: psoPayload ?? currentState.lastPsoStats,
        telemetry: res.telemetry ?? null,
        winner: res.winner,
        isEpochFinished: isEpochDone,
      });

      const yearLog: YearLog = {
        epoch: currentState.epoch,
        year: currentState.year,
        playerFormation: cloneFormation(currentState.playerFormation),
        aiFormation: cloneFormation(currentState.aiFormation),
        playerWeights: clonePSOProfile(currentState.playerWeights),
        aiWeights: clonePSOProfile(currentState.aiWeights),
        winner: res.winner,
        seed: res.seed,
        durationMs: res.durationMs,
        playerRemainingHpPct: res.playerRemainingHpPct,
        aiRemainingHpPct: res.aiRemainingHpPct,
        playerSurvivors: res.playerSurvivors,
        aiSurvivors: res.aiSurvivors,
        unitDamage: res.finalUnits
          .map((u) => ({
            id: u.id,
            team: u.team,
            classId: u.classId,
            tier: u.tier,
            damageDealt: u.damageDealt,
          }))
          .sort((a, b) => b.damageDealt - a.damageDealt || a.id.localeCompare(b.id)),
        rulesVersion: COMBAT_RULES_VERSION,
        battlefieldVersion: BATTLEFIELD_CONFIG.version,
        formationBattlefieldVersion: BATTLEFIELD_CONFIG.version,
      };

      setCampaign((prev) => {
        const nextBalance = {
          ...prev.balanceStats,
          classWins: { ...prev.balanceStats.classWins },
          classMatches: { ...prev.balanceStats.classMatches },
          classTierSum: { ...prev.balanceStats.classTierSum },
          classDeployCount: { ...prev.balanceStats.classDeployCount },
        };

        for (const u of prev.aiFormation) {
          nextBalance.classMatches[u.classId] += 1;
          if (res.winner === 'ai') nextBalance.classWins[u.classId] += 1;
          nextBalance.classTierSum[u.classId] += u.tier;
          nextBalance.classDeployCount[u.classId] += 1;
        }
        for (const u of prev.playerFormation) {
          nextBalance.classMatches[u.classId] += 1;
          if (res.winner === 'player') nextBalance.classWins[u.classId] += 1;
          nextBalance.classTierSum[u.classId] += u.tier;
          nextBalance.classDeployCount[u.classId] += 1;
        }

        const nextConsecutiveLosses = playerWon ? 0 : prev.consecutiveLosses + 1;
        const dropNext = nextConsecutiveLosses >= 3;

        // Avoid duplicating yearLog if re-running same seed in Result
        const filteredLogs = prev.currentEpochLogs.filter((l) => l.year !== prev.year);
        const alreadyScoredThisYear = prev.currentEpochLogs.some((l) => l.year === prev.year);

        return {
          ...prev,
          phase: 'RESULT',
          playerWins: alreadyScoredThisYear ? prev.playerWins : prev.playerWins + (playerWon ? 1 : 0),
          aiWins: alreadyScoredThisYear ? prev.aiWins : prev.aiWins + (playerWon ? 0 : 1),
          playerValorEarned: alreadyScoredThisYear
            ? prev.playerValorEarned
            : prev.playerValorEarned + valorGain,
          aiValorEarned: alreadyScoredThisYear
            ? prev.aiValorEarned
            : prev.aiValorEarned + (currentState.year < 5 ? (playerWon ? 3 : 2) : 0),
          consecutiveLosses: nextConsecutiveLosses,
          effectiveDifficultyDrop: dropNext,
          lastKnownAiFormation: cloneFormation(prev.aiFormation),
          currentEpochLogs: [...filteredLogs, yearLog],
          lastBattleResult: res,
          lastExplanation: explanation,
          balanceStats: nextBalance,
        };
      });

      playVictorySound(settings.soundEnabled, playerWon);
    },
    [settings.soundEnabled]
  );

  // Start AI Preparing -> PSO Tuning -> Battle pipeline
  const handleStartYearPipeline = useCallback(async () => {
    if (campaign.phase !== 'PLAN' || validationIssues.length > 0) return;

    setSelectedUnitId(null);
    setArmedBenchClass(null);
    setIsReplayMode(false);
    setVictoryCelebration(false);
    const runId = ++pipelineRunIdRef.current;

    // 1. AI PREPARING (H.I.M. eye GA analysis inside the Time Portal)
    let chosenAiFormation: PlacedUnit[] = [];
    let gaStatsPayload = null as CampaignState['lastGaStats'];

    setAnalysisWorkerDone(false);
    const gaAnimPromise = waitForPortalAnalysisDone();
    setCampaign((prev) => ({
      ...prev,
      phase: 'AI_PREPARING',
      lastYearPlayerFormation: cloneFormation(prev.playerFormation),
    }));

    const gaRes = await runGAInWorker(
      {
        epoch: campaign.epoch,
        year: campaign.year,
        spaceCap: getSpaceCapForYear(campaign.year),
        valorCap: campaign.aiValorEarned,
        difficulty: effectiveDifficulty,
        currentEpochLogs: campaign.currentEpochLogs,
        trainingHistory: campaign.trainingHistory,
        aiWeights: campaign.lastBestAiWeights,
        seed: campaign.battleSeed + campaign.epoch * 1000 + campaign.year * 77,
      },
      () => {}
    );
    if (pipelineRunIdRef.current !== runId) return;

    chosenAiFormation = gaRes.formation;
    gaStatsPayload = gaRes;
    setAnalysisWorkerDone(true);
    await gaAnimPromise;
    if (pipelineRunIdRef.current !== runId) return;

    // 2. PSO TUNING (H.I.M. eye PSO analysis inside the Time Portal)
    setAnalysisWorkerDone(false);
    const psoAnimPromise = waitForPortalAnalysisDone();

    setCampaign((prev) => {
      const nextBalance = {
        ...prev.balanceStats,
        classTopAppearanceCounts: { ...prev.balanceStats.classTopAppearanceCounts },
      };
      if (gaStatsPayload) {
        nextBalance.totalAiCandidatesEvaluated += gaStatsPayload.candidateCount;
        for (const k of Object.keys(gaStatsPayload.classAppearances) as UnitClassId[]) {
          nextBalance.classTopAppearanceCounts[k] += gaStatsPayload.classAppearances[k];
        }
      }
      return {
        ...prev,
        aiFormation: chosenAiFormation,
        lastGaStats: gaStatsPayload,
        balanceStats: nextBalance,
        phase: 'PSO_TUNING',
      };
    });

    let nextAiWeights = getDefaultPSOProfile();
    let nextPlayerWeights = settings.autoTunePlayer
      ? getDefaultPSOProfile()
      : clonePSOProfile(campaign.playerWeights);
    let psoStatsPayload: CampaignState['lastPsoStats'] = null;

    if (effectiveDifficulty !== 'easy') {
      const psoRes = await runPSOInWorker(
        {
          playerFormation: campaign.playerFormation,
          aiFormation: chosenAiFormation,
          previousAiWeights: campaign.lastBestAiWeights,
          previousPlayerWeights: campaign.lastBestPlayerWeights,
          previousAiFormation: campaign.lastKnownAiFormation,
          previousPlayerFormation: [...campaign.trainingHistory, ...campaign.currentEpochLogs]
            .reverse()
            .find((log) => log.formationBattlefieldVersion === BATTLEFIELD_CONFIG.version)?.playerFormation,
          epoch: campaign.epoch,
          year: campaign.year,
          autoTunePlayer: settings.autoTunePlayer,
          difficulty: effectiveDifficulty,
          isOverclock: campaign.year === 5,
          seed: campaign.battleSeed + campaign.year * 313,
        },
        () => {}
      );
      if (pipelineRunIdRef.current !== runId) return;
      nextAiWeights = psoRes.aiWeights;
      nextPlayerWeights = psoRes.playerWeights;
      psoStatsPayload = psoRes;
    }

    setAnalysisWorkerDone(true);
    await psoAnimPromise;
    if (pipelineRunIdRef.current !== runId) return;

    // 3. Run full deterministic simulation with snapshots & transition to BATTLE deployment intro
    const simResult = runBattleSimulation({
      playerFormation: campaign.playerFormation,
      aiFormation: chosenAiFormation,
      playerWeights: nextPlayerWeights,
      aiWeights: nextAiWeights,
      seed: campaign.battleSeed,
      isOverclock: campaign.year === 5,
      recordSnapshots: true,
      recordLogs: true,
    });

    setBattleIntroDone(false);
    setCampaign((prev) => ({
      ...prev,
      phase: 'BATTLE',
      aiFormation: chosenAiFormation,
      aiWeights: nextAiWeights,
      playerWeights: nextPlayerWeights,
      lastBestAiWeights: psoStatsPayload?.aiCampaignValidated
        ? psoStatsPayload.aiCampaignWeights
        : prev.lastBestAiWeights,
      lastBestPlayerWeights: psoStatsPayload?.playerCampaignValidated
        ? psoStatsPayload.playerCampaignWeights
        : prev.lastBestPlayerWeights,
      lastPsoStats: psoStatsPayload,
    }));

    setActiveBattle(simResult);
    setTickIndex(0);
    setIsPlaying(true);
  }, [
    campaign.phase,
    campaign.epoch,
    campaign.year,
    campaign.aiValorEarned,
    campaign.currentEpochLogs,
    campaign.trainingHistory,
    campaign.lastBestAiWeights,
    campaign.lastBestPlayerWeights,
    campaign.lastKnownAiFormation,
    campaign.battleSeed,
    campaign.playerFormation,
    campaign.playerWeights,
    validationIssues.length,
    effectiveDifficulty,
    settings.autoTunePlayer,
    waitForPortalAnalysisDone,
  ]);

  const playbackEndIndex = activeBattle?.snapshots
    ? getPlaybackEndIndex(activeBattle.snapshots, window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    : -1;

  // Playback may finish a visual effect after the last combat snapshot.
  useEffect(() => {
    if (campaign.phase !== 'BATTLE' || !isPlaying || !activeBattle?.snapshots) return;
    if (!battleIntroDone && tickIndex === 0) return;

    if (tickIndex >= playbackEndIndex) {
      setIsPlaying(false);
      if (!isReplayMode) {
        const finalSnap = getPlaybackSnapshot(activeBattle.snapshots, playbackEndIndex);
        const hasWinnerSurvivors =
          finalSnap?.units.some((u) => u.alive && u.team === activeBattle.winner) ?? false;
        const reduced =
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (hasWinnerSurvivors && !reduced) {
          setVictoryCelebration(true);
        } else {
          finalizeBattleResult(activeBattle, campaign, campaign.lastPsoStats);
        }
      }
      return;
    }

    const delayMs =
      tickIndex === 0
        ? Math.max(80, Math.round(220 / battleSpeed))
        : Math.max(12, Math.round(50 / battleSpeed));
    const id = window.setTimeout(() => {
      setTickIndex((prev) => Math.min(playbackEndIndex, prev + 1));
    }, delayMs);

    return () => window.clearTimeout(id);
  }, [
    campaign,
    isPlaying,
    battleIntroDone,
    activeBattle,
    tickIndex,
    playbackEndIndex,
    battleSpeed,
    isReplayMode,
    finalizeBattleResult,
  ]);

  // Hold for 1.5s on the unobstructed battlefield so surviving winners play their victory animation before results appear.
  useEffect(() => {
    if (!victoryCelebration || campaign.phase !== 'BATTLE' || !activeBattle || isReplayMode) return;
    const id = window.setTimeout(() => {
      setVictoryCelebration(false);
      finalizeBattleResult(activeBattle, campaign, campaign.lastPsoStats);
    }, 1500);
    return () => window.clearTimeout(id);
  }, [victoryCelebration, campaign, activeBattle, isReplayMode, finalizeBattleResult]);

  const handleSkipToResult = useCallback(() => {
    if (!activeBattle?.snapshots) return;
    setVictoryCelebration(false);
    setBattleIntroDone(true);
    setIsPlaying(false);
    setTickIndex(playbackEndIndex);
    if (!isReplayMode) {
      finalizeBattleResult(activeBattle, campaign, campaign.lastPsoStats);
    }
  }, [activeBattle, playbackEndIndex, isReplayMode, finalizeBattleResult, campaign]);

  const handleRestartBattle = useCallback(
    (newSeed?: number) => {
      const seedToUse = newSeed ?? campaign.battleSeed;
      const simResult = runBattleSimulation({
        playerFormation: campaign.playerFormation,
        aiFormation: campaign.aiFormation,
        playerWeights: campaign.playerWeights,
        aiWeights: campaign.aiWeights,
        seed: seedToUse,
        isOverclock: campaign.year === 5,
        recordSnapshots: true,
        recordLogs: true,
      });
      setVictoryCelebration(false);
      setBattleIntroDone(false);
      setCampaign((prev) => ({ ...prev, battleSeed: seedToUse, phase: 'BATTLE' }));
      setActiveBattle(simResult);
      setTickIndex(0);
      setIsPlaying(true);
    },
    [campaign.battleSeed, campaign.playerFormation, campaign.aiFormation, campaign.playerWeights, campaign.aiWeights, campaign.year]
  );

  const handleWatchAgain = useCallback(() => {
    if (!campaign.lastBattleResult || !canReplayBattle(campaign.lastBattleResult)) return;
    let sim = activeBattle;
    if (!sim?.snapshots || !canReplayBattle(sim) || sim.seed !== campaign.lastBattleResult.seed) {
      sim = runBattleSimulation({
        playerFormation: campaign.playerFormation,
        aiFormation: campaign.aiFormation,
        playerWeights: campaign.playerWeights,
        aiWeights: campaign.aiWeights,
        seed: campaign.lastBattleResult.seed,
        isOverclock: campaign.year === 5,
        recordSnapshots: true,
        recordLogs: true,
      });
      setActiveBattle(sim);
    }
    setVictoryCelebration(false);
    setIsReplayMode(true);
    setBattleIntroDone(false);
    setTickIndex(0);
    setIsPlaying(true);
    setCampaign((prev) => ({ ...prev, phase: 'BATTLE' }));
  }, [campaign, activeBattle]);

  const handleReplayYearLog = useCallback((log: YearLog) => {
    if (!canReplayBattle(log) || log.formationBattlefieldVersion !== BATTLEFIELD_CONFIG.version) return;
    const sim = runBattleSimulation({
      playerFormation: log.playerFormation,
      aiFormation: log.aiFormation,
      playerWeights: log.playerWeights,
      aiWeights: log.aiWeights,
      seed: log.seed,
      isOverclock: log.year === 5,
      recordSnapshots: true,
      recordLogs: true,
    });
    setActiveBattle(sim);
    setVictoryCelebration(false);
    setBattleIntroDone(false);
    setTickIndex(0);
    setIsPlaying(true);
    setIsReplayMode(true);
    campaignBeforeReplay.current = campaign;
    setCampaign((prev) => ({
      ...prev,
      screen: 'GAME',
      phase: 'BATTLE',
      year: log.year,
      battleSeed: log.seed,
      playerFormation: cloneFormation(log.playerFormation),
      aiFormation: cloneFormation(log.aiFormation),
      playerWeights: log.playerWeights,
      aiWeights: log.aiWeights,
    }));
  }, [campaign]);

  const isEpochFinished = campaign.playerWins >= 3 || campaign.aiWins >= 3 || campaign.year >= 5;

  const handleNextYearOrEpoch = useCallback(() => {
    setVictoryCelebration(false);
    if (isEpochFinished) {
      setCampaign((prev) => ({ ...prev, screen: 'EPOCH_SUMMARY' }));
      return;
    }

    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setIsReplayMode(false);
    setActiveBattle(null);
    setCampaign((prev) => ({
      ...prev,
      year: prev.year + 1,
      phase: 'PLAN',
      battleSeed: prev.battleSeed + 1013,
      lastBattleResult: null,
      lastExplanation: null,
    }));
  }, [isEpochFinished]);

  const handleRetryYear = useCallback(() => {
    setVictoryCelebration(false);
    setIsPlaying(false);
    setBattleIntroDone(true);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setIsReplayMode(false);
    setActiveBattle(null);
    setCampaign((prev) => {
      // 1. Keep only completed logs from earlier years in this epoch (invalidating current year's match)
      const priorLogs = prev.currentEpochLogs.filter((l) => l.year < prev.year);

      // 2. Recompute prior player & AI wins strictly from previous completed years in this epoch
      const priorPlayerWins = priorLogs.filter((l) => l.winner === 'player').length;
      const priorAiWins = priorLogs.filter((l) => l.winner === 'ai').length;

      // 3. Recompute prior player & AI valor earned strictly from previous completed years in this epoch
      const priorPlayerValor = priorLogs.reduce(
        (sum, l) => sum + (l.year < 5 ? (l.winner === 'player' ? 2 : 3) : 0),
        0
      );
      const priorAiValor = priorLogs.reduce(
        (sum, l) => sum + (l.year < 5 ? (l.winner === 'player' ? 3 : 2) : 0),
        0
      );

      // 4. Revert balance stats if this match was recorded
      const nextBalance: BalanceStats = {
        totalAiCandidatesEvaluated: prev.balanceStats.totalAiCandidatesEvaluated,
        classTopAppearanceCounts: { ...prev.balanceStats.classTopAppearanceCounts },
        classWins: { ...prev.balanceStats.classWins },
        classMatches: { ...prev.balanceStats.classMatches },
        classTierSum: { ...prev.balanceStats.classTierSum },
        classDeployCount: { ...prev.balanceStats.classDeployCount },
      };

      if (prev.lastBattleResult) {
        const lastWinner = prev.lastBattleResult.winner;
        for (const u of prev.aiFormation) {
          nextBalance.classMatches[u.classId] = Math.max(0, nextBalance.classMatches[u.classId] - 1);
          if (lastWinner === 'ai') {
            nextBalance.classWins[u.classId] = Math.max(0, nextBalance.classWins[u.classId] - 1);
          }
          nextBalance.classTierSum[u.classId] = Math.max(0, nextBalance.classTierSum[u.classId] - u.tier);
          nextBalance.classDeployCount[u.classId] = Math.max(0, nextBalance.classDeployCount[u.classId] - 1);
        }
        for (const u of prev.playerFormation) {
          nextBalance.classMatches[u.classId] = Math.max(0, nextBalance.classMatches[u.classId] - 1);
          if (lastWinner === 'player') {
            nextBalance.classWins[u.classId] = Math.max(0, nextBalance.classWins[u.classId] - 1);
          }
          nextBalance.classTierSum[u.classId] = Math.max(0, nextBalance.classTierSum[u.classId] - u.tier);
          nextBalance.classDeployCount[u.classId] = Math.max(0, nextBalance.classDeployCount[u.classId] - 1);
        }
      }

      // 5. Recompute consecutive losses from prior logs in current epoch
      const priorConsecutiveLosses = priorLogs.reduce(
        (acc, l) => (l.winner === 'player' ? 0 : acc + 1),
        0
      );

      // 6. Ensure player's board formation does not exceed priorPlayerValor
      let sanitizedFormation = cloneFormation(prev.playerFormation);
      while (getInvestedValor(sanitizedFormation) > priorPlayerValor) {
        const upgraded = sanitizedFormation.filter((u) => u.tier > 1);
        if (upgraded.length === 0) break;
        const target = upgraded[upgraded.length - 1];
        target.tier = (target.tier - 1) as Tier;
      }

      const lastCompletedLog = priorLogs[priorLogs.length - 1] ?? null;

      return {
        ...prev,
        phase: 'PLAN',
        playerWins: priorPlayerWins,
        aiWins: priorAiWins,
        playerValorEarned: priorPlayerValor,
        aiValorEarned: priorAiValor,
        consecutiveLosses: priorConsecutiveLosses,
        effectiveDifficultyDrop: priorConsecutiveLosses >= 3,
        playerFormation: sanitizedFormation,
        lastYearPlayerFormation: lastCompletedLog ? cloneFormation(lastCompletedLog.playerFormation) : [],
        aiFormation: [],
        lastKnownAiFormation: lastCompletedLog ? cloneFormation(lastCompletedLog.aiFormation) : [],
        currentEpochLogs: priorLogs,
        battleSeed: prev.battleSeed + 1013,
        lastBattleResult: null,
        lastGaStats: null,
        lastPsoStats: null,
        lastExplanation: null,
        balanceStats: nextBalance,
      };
    });
    showToast(`Year ${campaign.year} reset. Outcomes and Valor earned this Year were discarded.`);
  }, [campaign.year, showToast]);

  const handleCommitAndAdvanceEpoch = useCallback(() => {
    setVictoryCelebration(false);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setActiveBattle(null);
    setIsReplayMode(false);
    setCampaign((prev) => ({
      ...prev,
      screen: 'GAME',
      epoch: prev.epoch + 1,
      year: 1,
      phase: 'PLAN',
      playerWins: 0,
      aiWins: 0,
      playerValorEarned: 0,
      aiValorEarned: 0,
      playerFormation: [],
      lastYearPlayerFormation: [],
      aiFormation: [],
      lastKnownAiFormation: [],
      trainingHistory: [...prev.trainingHistory, ...prev.currentEpochLogs],
      currentEpochLogs: [],
      battleSeed: prev.battleSeed + 7919,
      lastBattleResult: null,
      lastGaStats: null,
      lastPsoStats: null,
      lastExplanation: null,
    }));
    showToast('Battle logs committed to AI training history.');
  }, [showToast]);

  const handleRetryCurrentEpoch = useCallback(() => {
    setVictoryCelebration(false);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setActiveBattle(null);
    setIsReplayMode(false);
    setCampaign((prev) => ({
      ...prev,
      screen: 'GAME',
      year: 1,
      phase: 'PLAN',
      playerWins: 0,
      aiWins: 0,
      playerValorEarned: 0,
      aiValorEarned: 0,
      playerFormation: [],
      lastYearPlayerFormation: [],
      aiFormation: [],
      lastKnownAiFormation: [],
      currentEpochLogs: [],
      battleSeed: prev.battleSeed + 3571,
      lastBattleResult: null,
      lastExplanation: null,
    }));
  }, []);

  const handleNewGame = useCallback(() => {
    clearSavedCampaign();
    const fresh = createInitialCampaignState(campaign.tutorialCompleted);
    setVictoryCelebration(false);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setArmedBenchClass(null);
    setActiveBattle(null);
    setIsReplayMode(false);
    setCampaign(fresh);
    if (!fresh.tutorialCompleted) {
      setTutorialStep(0);
    }
  }, [campaign.tutorialCompleted]);

  const restoreCampaign = useCallback((saved: CampaignState) => {
    const safePhase =
      saved.phase === 'AI_PREPARING' || saved.phase === 'PSO_TUNING'
        ? 'PLAN'
        : saved.phase;
    setVictoryCelebration(false);
    setCampaign({ ...saved, screen: saved.screen === 'EPOCH_SUMMARY' ? 'EPOCH_SUMMARY' : 'GAME', phase: safePhase });
    campaignBeforeReplay.current = null;
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setArmedBenchClass(null);
    setHoverInfo(null);
    setIsReplayMode(false);
    setTickIndex(0);
    setIsPlaying(false);
    if (safePhase === 'BATTLE') {
      const sim = runBattleSimulation({
        playerFormation: saved.playerFormation,
        aiFormation: saved.aiFormation,
        playerWeights: saved.playerWeights,
        aiWeights: saved.aiWeights,
        seed: saved.battleSeed,
        isOverclock: saved.year === 5,
        recordSnapshots: true,
        recordLogs: true,
      });
      setActiveBattle(sim);
    } else {
      setActiveBattle(null);
    }
  }, []);

  const handleContinue = useCallback(() => {
    if (!savedSnapshot) return;
    restoreCampaign(savedSnapshot);
    if (savedSnapshot.incompatibleDeployments) showToast('An incompatible deployment was preserved in the save archive.');
  }, [savedSnapshot, restoreCampaign, showToast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setHelpOpen((o) => !o);
        return;
      }

      if (campaign.screen !== 'GAME') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.key === ' ' && campaign.phase === 'BATTLE') {
        e.preventDefault();
        setIsPlaying((p) => !p);
        return;
      }

      if (campaign.phase === 'BATTLE') {
        if (e.key === '1') setBattleSpeed(1);
        if (e.key === '2') setBattleSpeed(2);
      }

      if (campaign.phase === 'PLAN') {
        if ((e.key === 'r' || e.key === 'R' || e.key === 'Delete' || e.key === 'Backspace') && selectedUnitId) {
          e.preventDefault();
          handleRecallUnit(selectedUnitId);
        } else if ((e.key === 'u' || e.key === 'U') && selectedUnitId) {
          e.preventDefault();
          handleUpgradeUnit(selectedUnitId);
        } else if ((e.key === 'n' || e.key === 'N') && validationIssues.length === 0) {
          e.preventDefault();
          handleStartYearPipeline();
        }
      } else if (campaign.phase === 'RESULT') {
        if (e.key === 'n' || e.key === 'N') {
          e.preventDefault();
          handleNextYearOrEpoch();
        } else if (e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          handleRetryYear();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    campaign.screen,
    campaign.phase,
    selectedUnitId,
    validationIssues.length,
    handleUndo,
    handleRedo,
    handleRecallUnit,
    handleUpgradeUnit,
    handleStartYearPipeline,
    handleNextYearOrEpoch,
    handleRetryYear,
  ]);

  const currentBattleSnapshot: BattleSnapshot | null = useMemo(() => {
    return activeBattle?.snapshots ? getPlaybackSnapshot(activeBattle.snapshots, tickIndex) : null;
  }, [activeBattle, tickIndex]);

  const lastCompletedYearLog = useMemo(() => {
    const prior = campaign.currentEpochLogs.filter((l) => l.year < campaign.year);
    if (prior.length === 0) return null;
    return [...prior].sort((a, b) => b.year - a.year)[0] ?? null;
  }, [campaign.currentEpochLogs, campaign.year]);

  const lastYearDamageEntries = useMemo<DamageMeterEntry[]>(() => {
    if (campaign.year <= 1 || !lastCompletedYearLog) return [];
    if (lastCompletedYearLog.unitDamage && lastCompletedYearLog.unitDamage.length > 0) {
      return [...lastCompletedYearLog.unitDamage]
        .sort((a, b) => b.damageDealt - a.damageDealt || a.id.localeCompare(b.id))
        .slice(0, 5);
    }
    if (canReplayBattle(lastCompletedYearLog)) {
      const sim = runBattleSimulation({
        playerFormation: lastCompletedYearLog.playerFormation,
        aiFormation: lastCompletedYearLog.aiFormation,
        playerWeights: lastCompletedYearLog.playerWeights,
        aiWeights: lastCompletedYearLog.aiWeights,
        seed: lastCompletedYearLog.seed,
        isOverclock: lastCompletedYearLog.year === 5,
        recordSnapshots: false,
        recordLogs: false,
        recordTelemetry: false,
      });
      return sim.finalUnits
        .map((u) => ({
          id: u.id,
          team: u.team,
          classId: u.classId,
          tier: u.tier,
          damageDealt: u.damageDealt,
        }))
        .sort((a, b) => b.damageDealt - a.damageDealt || a.id.localeCompare(b.id))
        .slice(0, 5);
    }
    return [];
  }, [campaign.year, lastCompletedYearLog]);

  const damageMeterState = useMemo(() => {
    if (campaign.phase === 'BATTLE') {
      const units = currentBattleSnapshot?.units ?? activeBattle?.finalUnits ?? [];
      const entries: DamageMeterEntry[] = units
        .map((u) => ({
          id: u.id,
          team: u.team,
          classId: u.classId,
          tier: u.tier,
          damageDealt: u.damageDealt,
        }))
        .sort((a, b) => b.damageDealt - a.damageDealt || a.id.localeCompare(b.id))
        .slice(0, 5);
      return {
        title: 'Total Damage',
        entries,
        emptyLabel: 'No Damage Recorded',
      };
    }

    if (campaign.phase === 'RESULT') {
      const units = campaign.lastBattleResult?.finalUnits ?? [];
      const entries: DamageMeterEntry[] = units
        .map((u) => ({
          id: u.id,
          team: u.team,
          classId: u.classId,
          tier: u.tier,
          damageDealt: u.damageDealt,
        }))
        .sort((a, b) => b.damageDealt - a.damageDealt || a.id.localeCompare(b.id))
        .slice(0, 5);
      return {
        title: 'Total Damage',
        entries,
        emptyLabel: 'No Battle Record Yet',
      };
    }

    return {
      title: "Last Year's Battle Record",
      entries: lastYearDamageEntries,
      emptyLabel: 'No Battle Record Yet',
    };
  }, [
    campaign.phase,
    campaign.lastBattleResult,
    currentBattleSnapshot,
    activeBattle,
    lastYearDamageEntries,
  ]);

  const handleExportSave = () => {
    const json = exportSaveJson(campaign, settings);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `magic-and-machines-save-e${campaign.epoch}-y${campaign.year}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported save JSON.');
  };

  const handleImportSave = (raw: string) => {
    const parsed = importSaveJson(raw);
    if (!parsed) {
      showToast('Invalid save file.');
      return;
    }
    restoreCampaign(parsed.campaign);
    if (parsed.settings) updateSettings(parsed.settings);
    saveCampaignState(parsed.campaign);
    setSavedSnapshot(parsed.campaign);
    setSettingsOpen(false);
    showToast(parsed.campaign.incompatibleDeployments
      ? 'Save imported. An incompatible deployment was preserved in the save archive.'
      : `Imported save (Epoch ${parsed.campaign.epoch}, Year ${parsed.campaign.year}).`);
  };

  const handleResetSave = () => {
    clearSavedCampaign();
    setSavedSnapshot(null);
    setSettingsOpen(false);
    setCampaign({ ...createInitialCampaignState(false), screen: 'TITLE' });
    showToast('Save data cleared.');
  };

  const isPlanning = campaign.phase === 'PLAN';
  const navigationActions = {
    onGoTitle: () => setCampaign((previous) => ({ ...previous, screen: 'TITLE' })),
    onOpenSettings: () => setSettingsOpen(true),
    onToggleDamageMeter: () => setDamageMeterOpen((open) => !open),
    onOpenHelp: () => setHelpOpen(true),
  };

  return (
    <div
      data-theme={settings.colorBlindMode ? 'colorblind' : 'default'}
      className="mm-app flex-1 min-h-0 flex flex-col overflow-hidden text-[var(--text-primary)]"
    >
      {campaign.screen === 'TITLE' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <TitleScreen
            savedCampaign={savedSnapshot}
            colorBlindMode={settings.colorBlindMode}
            difficulty={settings.difficulty}
            onNewGame={handleNewGame}
            onContinue={handleContinue}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenHelp={() => setHelpOpen(true)}
            onChangeDifficulty={(difficulty) => updateSettings({ difficulty })}
          />
        </div>
      )}

      {campaign.screen === 'EPOCH_SUMMARY' && (
        <div className="flex-1 min-h-0 overflow-y-auto">
          <EpochSummaryScreen
            epoch={campaign.epoch}
            playerWins={campaign.playerWins}
            aiWins={campaign.aiWins}
            yearLogs={campaign.currentEpochLogs}
            trainingHistoryCount={campaign.trainingHistory.length}
            onReplayYearLog={handleReplayYearLog}
            onCommitAndAdvance={handleCommitAndAdvanceEpoch}
            onRetryEpoch={handleRetryCurrentEpoch}
          />
        </div>
      )}

      {campaign.screen === 'GAME' && (
        <div
          className={`h-full min-h-0 flex flex-col relative overflow-hidden text-[var(--text-primary)] ${
            isPlanning ? 'army-prep' : 'war-room-bg'
          }`}
        >
          <main
            className={`game-stage flex-1 min-h-0 flex flex-col relative overflow-hidden ${
              isPlanning ? 'game-stage-prep' : 'game-stage-battle'
            }`}
          >
            {/* Unobtrusive Floating Corner Actions */}
            <FloatingCornerActions
              phase={campaign.phase}
              canRetryBattle={!campaignBeforeReplay.current}
              damageMeterOpen={damageMeterOpen}
              onRetryBattle={handleRetryYear}
              {...navigationActions}
            />

            {/* Top-Center Faction Crests (64px), 3 Round-Win Nodes, Split Banner, Battle Hourglass & Enemy Scout */}
            <TopCenterEpochHud
              phase={campaign.phase}
              epoch={campaign.epoch}
              year={campaign.year}
              playerWins={campaign.playerWins}
              aiWins={campaign.aiWins}
              effectiveDifficulty={effectiveDifficulty}
              lastAiCount={campaign.lastKnownAiFormation.length}
              showLastAiOverlay={showLastAiOverlay}
              aiEvolutionSummary={aiEvolutionSummary}
              onToggleLastAiOverlay={() => setShowLastAiOverlay((visible) => !visible)}
              battleElapsedMs={currentBattleSnapshot?.elapsedMs ?? 0}
              sandRatio={
                campaign.phase === 'BATTLE'
                  ? Math.max(0, Math.min(1, 1 - (currentBattleSnapshot?.elapsedMs ?? 0) / 30000))
                  : 1
              }
              isSuddenDeath={
                campaign.phase === 'BATTLE'
                  ? Boolean(currentBattleSnapshot?.isSuddenDeath)
                  : false
              }
            />

            {/* Middle-Left Vertical Synergy Column & Total Damage Bar */}
            <SynergyColumn
              playerFormation={campaign.playerFormation}
              disabled={Boolean(boardDragState)}
              damageMeter={{
                open: damageMeterOpen,
                title: damageMeterState.title,
                entries: damageMeterState.entries,
                emptyLabel: damageMeterState.emptyLabel,
                colorBlindMode: settings.colorBlindMode,
              }}
            />

            {/* Enlarged Floating-Island Hex Battlefield */}
            <section className="game-board-stage flex-1 min-h-0 w-full relative overflow-hidden pt-[72px]">
              <HexBoardCanvas
                phase={campaign.phase}
                playerFormation={campaign.playerFormation}
                aiFormation={campaign.aiFormation}
                lastKnownAiFormation={campaign.lastKnownAiFormation}
                showLastAiOverlay={showLastAiOverlay}
                battleSnapshot={currentBattleSnapshot}
                selectedUnitId={selectedUnitId}
                armedBenchClass={armedBenchClass}
                warningUnitIds={warningUnitIds}
                settings={settings}
                playerWeights={campaign.playerWeights}
                aiWeights={campaign.aiWeights}
                analysisWorkerDone={analysisWorkerDone}
                battleSpeed={battleSpeed}
                victoryCelebrating={
                  victoryCelebration ||
                  (isReplayMode && !isPlaying && playbackEndIndex >= 0 && tickIndex >= playbackEndIndex)
                }
                battleWinner={activeBattle?.winner ?? campaign.lastBattleResult?.winner ?? null}
                onPortalAnalysisComplete={handlePortalAnalysisComplete}
                onBattleIntroComplete={handleBattleIntroComplete}
                onPlaceNewUnit={handlePlaceNewUnit}
                onMoveUnit={handleMoveUnit}
                onSelectUnit={setSelectedUnitId}
                onRecallUnit={handleRecallUnit}
                onHoverUnit={handleHoverUnit}
                onDragUnitStateChange={setBoardDragState}
              />
            </section>

            {/* Centered Tarot Table Footer during Army Prep */}
            {isPlanning && (
              <TarotPrepFooter
                spaceCap={spaceCap}
                usedSpace={usedSpace}
                availableValor={availableValor}
                armedBenchClass={armedBenchClass}
                selectedUnit={selectedPlacedUnit}
                isDraggingBoardUnit={Boolean(boardDragState)}
                boardDragOverBench={Boolean(boardDragState?.overBench)}
                discardEvent={benchDiscardEvent}
                planToast={toast}
                valorPulseKey={valorPulseKey}
                hasLastYearFormation={campaign.lastYearPlayerFormation.length > 0}
                hasUnits={campaign.playerFormation.length > 0}
                validationIssues={validationIssues}
                onArmBenchClass={setArmedBenchClass}
                onHoverBench={handleHoverUnit}
                onSelectPreset={handleSelectPreset}
                onClearBoard={handleClearBoard}
                onUpgradeUnit={handleUpgradeUnit}
                onReady={handleStartYearPipeline}
              />
            )}

            {/* Compact Floating Playback Dock during Battle */}
            {campaign.phase === 'BATTLE' && !victoryCelebration && (
              <FloatingBattleDock
                snapshot={currentBattleSnapshot}
                totalTicks={activeBattle?.snapshots?.length ?? 0}
                currentTickIndex={Math.min(tickIndex, (activeBattle?.snapshots?.length ?? 1) - 1)}
                isPlaying={isPlaying}
                speed={battleSpeed}
                isReplayMode={isReplayMode}
                logs={activeBattle?.logs ?? []}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onChangeSpeed={setBattleSpeed}
                onStepTick={() => {
                  if (!isPlaying && activeBattle?.snapshots) {
                    setBattleIntroDone(true);
                    setTickIndex((t) => Math.min(playbackEndIndex, t + 1));
                  }
                }}
                onSkipToResult={handleSkipToResult}
                onRestartBattle={handleRestartBattle}
                onScrubTick={(idx) => {
                  setBattleIntroDone(true);
                  setIsPlaying(false);
                  setTickIndex(idx);
                }}
                onExitReplayToResult={
                  isReplayMode
                    ? () => {
                        setBattleIntroDone(true);
                        setIsPlaying(false);
                        setIsReplayMode(false);
                        const original = campaignBeforeReplay.current;
                        campaignBeforeReplay.current = null;
                        setCampaign((p) => original ?? { ...p, phase: 'RESULT' });
                        setActiveBattle(null);
                      }
                    : undefined
                }
              />
            )}

            {/* Floating Result Overlay */}
            {campaign.phase === 'RESULT' && campaign.lastBattleResult && (
              <ResultPanel
                epoch={campaign.epoch}
                year={campaign.year}
                playerWins={campaign.playerWins}
                aiWins={campaign.aiWins}
                valorGainedThisYear={campaign.lastBattleResult.winner === 'player' ? 2 : 3}
                result={campaign.lastBattleResult}
                explanation={campaign.lastExplanation}
                gaStats={campaign.lastGaStats}
                psoStats={campaign.lastPsoStats}
                aiFormation={campaign.aiFormation}
                isEpochFinished={isEpochFinished}
                onWatchAgain={handleWatchAgain}
                onNextStep={handleNextYearOrEpoch}
                onRetryYear={handleRetryYear}
              />
            )}
            {/* Right-Side Ability Inspector Panel */}
            <AbilityInspector
              target={(() => {
                if (!inspectedAbility) return null;
                if (
                  (campaign.phase === 'BATTLE' || campaign.phase === 'RESULT') &&
                  currentBattleSnapshot &&
                  inspectedAbility.unitId
                ) {
                  const synced = currentBattleSnapshot.units.find(
                    (u) => u.id === inspectedAbility.unitId
                  );
                  if (synced) {
                    return {
                      ...inspectedAbility,
                      tier: synced.tier,
                      liveUnit: synced,
                      allLiveUnits: currentBattleSnapshot.units,
                    };
                  }
                }
                return inspectedAbility;
              })()}
              onSelectKind={(abilityKind) =>
                setInspectedAbility((prev) => (prev ? { ...prev, abilityKind } : prev))
              }
              onClose={() => setInspectedAbility(null)}
            />
          </main>
        </div>
      )}

      {/* Floating Tooltip & Toast */}
      <UnitTooltip
        info={(() => {
          if (!hoverInfo) return null;
          if (
            (campaign.phase === 'BATTLE' || campaign.phase === 'RESULT') &&
            currentBattleSnapshot &&
            hoverInfo.unitId
          ) {
            const synced = currentBattleSnapshot.units.find(
              (u) => u.id === hoverInfo.unitId && u.alive
            );
            if (synced) {
              return {
                ...hoverInfo,
                q: synced.q,
                r: synced.r,
                tier: synced.tier,
                hp: synced.hp,
                maxHp: synced.maxHp,
                shield: synced.shield,
                energy: synced.energy,
                maxEnergy: synced.maxEnergy,
                liveUnit: synced,
                allLiveUnits: currentBattleSnapshot.units,
              };
            }
          }
          return hoverInfo;
        })()}
        onInspectAbility={(req) => {
          clearHoverImmediately();
          setInspectedAbility(req);
        }}
        onTooltipMouseEnter={() => {
          tooltipHoveredRef.current = true;
          if (hoverClearTimerRef.current !== null) {
            window.clearTimeout(hoverClearTimerRef.current);
            hoverClearTimerRef.current = null;
          }
        }}
        onTooltipMouseLeave={() => {
          tooltipHoveredRef.current = false;
          if (hoverClearTimerRef.current !== null) {
            window.clearTimeout(hoverClearTimerRef.current);
          }
          hoverClearTimerRef.current = window.setTimeout(() => {
            hoverClearTimerRef.current = null;
            if (!tooltipHoveredRef.current) {
              setHoverInfo(null);
            }
          }, 90);
        }}
      />

      {toast && !(campaign.screen === 'GAME' && isPlanning) && (
        <div
          role="status"
          aria-live="polite"
          style={{ zIndex: 'var(--z-toast)' }}
          className="mm-toast fixed bottom-4 left-1/2 -translate-x-1/2 text-[var(--fi-text-primary)] text-xs font-medium px-4 py-1.5"
        >
          {toast}
        </div>
      )}

      <ValorRefundOverlay
        bursts={currencyBursts}
        onTokenArrive={() => setValorPulseKey((k) => k + 1)}
        onBurstComplete={(id) =>
          setCurrencyBursts((prev) => prev.filter((burst) => burst.id !== id))
        }
      />

      {/* Modals & Tutorial */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        effectiveDifficulty={effectiveDifficulty}
        antiFrustrationActive={campaign.effectiveDifficultyDrop}
        allowDifficultyChange={campaign.screen === 'TITLE'}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onExportSave={handleExportSave}
        onImportSave={handleImportSave}
        onResetSave={handleResetSave}
      />

      <HelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onStartTutorial={() => setTutorialStep(0)}
      />

      <TutorialOverlay
        step={tutorialStep}
        onNext={() => {
          if (tutorialStep === null) return;
          if (tutorialStep >= 5) {
            setTutorialStep(null);
            setCampaign((p) => ({ ...p, tutorialCompleted: true }));
          } else {
            setTutorialStep(tutorialStep + 1);
          }
        }}
        onPrev={() => setTutorialStep((s) => (s && s > 0 ? s - 1 : 0))}
        onSkip={() => {
          setTutorialStep(null);
          setCampaign((p) => ({ ...p, tutorialCompleted: true }));
        }}
      />
    </div>
  );
}

export default GameApp;
