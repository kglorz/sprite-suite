import { CLASS_DEFS } from './classes';
import { makeSeedList } from './rng';
import { runBattleSimulation } from './simulator';
import {
  AblationImpact,
  BattleExplanation,
  BattleTelemetrySummary,
  ClassPSOProfile,
  GAResultPayload,
  PlacedUnit,
  PSOResultPayload,
  PSOWeights,
  PsoWeightChange,
  Team,
  UnitClassId,
  YearLog,
} from './types';

const PSO_PARAM_META: Record<
  UnitClassId,
  Array<{ key: keyof PSOWeights; label: string }>
> = {
  knight: [
    { key: 'w_allyProtection', label: 'Ally Protection' },
    { key: 'w_engagement', label: 'Frontline Engage' },
    { key: 'p_shield', label: 'Shield Timing' },
  ],
  barbarian: [
    { key: 'w_cluster', label: 'Cluster Focus' },
    { key: 'w_nearest', label: 'Nearest Target' },
    { key: 'p_cleave', label: 'Cleave Timing' },
  ],
  assassin: [
    { key: 'w_execute', label: 'Execute Focus' },
    { key: 'w_backline', label: 'Backline Dive' },
    { key: 'p_shadowSlash', label: 'Shadow Slash' },
  ],
  archer: [
    { key: 'w_effectiveDamage', label: 'Effective DPS' },
    { key: 'd_kite', label: 'Kiting Distance' },
    { key: 'p_volley', label: 'Volley Timing' },
  ],
  mage: [
    { key: 'w_splash', label: 'Splash Priority' },
    { key: 'd_kite', label: 'Kiting Distance' },
    { key: 'p_freeze', label: 'Freeze Timing' },
  ],
};

function computePsoWeightChanges(
  deployedClasses: UnitClassId[],
  previousAiWeights: ClassPSOProfile | undefined,
  aiWeights: ClassPSOProfile
): PsoWeightChange[] {
  if (!previousAiWeights) return [];
  const changes: PsoWeightChange[] = [];
  for (const cls of deployedClasses) {
    const prevUnit = previousAiWeights[cls];
    const currUnit = aiWeights[cls];
    if (!prevUnit || !currUnit) continue;
    for (const { key, label } of PSO_PARAM_META[cls]) {
      const prevVal = prevUnit[key] ?? 0.5;
      const currVal = currUnit[key] ?? 0.5;
      const delta = +(currVal - prevVal).toFixed(3);
      if (Math.abs(delta) >= 0.015) {
        changes.push({
          classId: cls,
          unitName: CLASS_DEFS[cls].aiName,
          paramKey: key,
          label,
          previous: +prevVal.toFixed(2),
          current: +currVal.toFixed(2),
          delta,
        });
      }
    }
  }
  changes.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.unitName.localeCompare(b.unitName));
  return changes;
}

function buildHimQuote(params: {
  epoch: number;
  year: number;
  winner?: Team;
  enteredSuddenDeath: boolean;
  isEpochFinished?: boolean;
}): string {
  if (params.isEpochFinished) {
    return params.winner === 'player'
      ? 'Epoch complete. Your tactical signatures are archived; the next swarm will remember.'
      : 'Epoch concluded within optimal parameters. Your formations are indexed for future iterations.';
  }
  if (params.enteredSuddenDeath) {
    return params.winner === 'player'
      ? 'Forced into Overclock and still your ranks held. Recalibrating attrition tolerances.'
      : 'Overclock attrition favored superior targeting precision. Adapting for your next pivot.';
  }
  if (params.year === 1 && params.epoch === 1) {
    return params.winner === 'player'
      ? 'Baseline engagement recorded. Your opening preferences are now entering my evolutionary archive.'
      : 'Opening telemetry logged. Counter-evolution begins in earnest next Year.';
  }
  return params.winner === 'player'
    ? 'Your formation broke my projection. Feeding this defeat back into the Genetic Algorithm.'
    : 'Efficiency confirmed. Your combat habits were mapped and countered.';
}

export function buildBattleExplanation(params: {
  epoch: number;
  year: number;
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  previousAiWeights?: ClassPSOProfile;
  currentEpochLogs: readonly YearLog[];
  trainingHistory: readonly YearLog[];
  isOverclock: boolean;
  seed: number;
  aiValidated: boolean;
  gaStats?: GAResultPayload | null;
  psoStats?: PSOResultPayload | null;
  telemetry?: BattleTelemetrySummary | null;
  winner?: Team;
  isEpochFinished?: boolean;
}): BattleExplanation {
  const {
    playerFormation,
    aiFormation,
    playerWeights,
    aiWeights,
    previousAiWeights,
    currentEpochLogs,
    trainingHistory,
    gaStats,
    psoStats,
    telemetry,
    winner,
    isEpochFinished,
  } = params;

  const evalWinRate = (pForm: readonly PlacedUnit[]): number => {
    if (pForm.length === 0) return 1.0;
    const seeds = makeSeedList(params.seed + 331, 8);
    let aiWins = 0;
    for (const s of seeds) {
      const res = runBattleSimulation({
        playerFormation: pForm,
        aiFormation,
        playerWeights,
        aiWeights,
        seed: s,
        isOverclock: params.isOverclock,
        recordSnapshots: false,
        recordLogs: false,
        recordTelemetry: false,
      });
      if (res.winner === 'ai') aiWins++;
    }
    return aiWins / seeds.length;
  };

  const baseAiWinRate = evalWinRate(playerFormation);
  const classCounts = new Map<UnitClassId, number>();
  for (const u of playerFormation) {
    classCounts.set(u.classId, (classCounts.get(u.classId) ?? 0) + 1);
  }

  const ablations: AblationImpact[] = [];
  for (const [cls, count] of classCounts.entries()) {
    const ablated = playerFormation.filter((u) => u.classId !== cls);
    const ablatedAiWinRate = ablated.length === 0 ? 1.0 : evalWinRate(ablated);
    ablations.push({
      classId: cls,
      count,
      baseAiWinRate,
      ablatedAiWinRate,
      deltaWinRate: +(ablatedAiWinRate - baseAiWinRate).toFixed(3),
    });
  }
  ablations.sort((a, b) => b.deltaWinRate - a.deltaWinRate);

  const history = [...trainingHistory, ...currentEpochLogs];
  const aiCounts = new Map<UnitClassId, number>();
  for (const u of aiFormation) {
    aiCounts.set(u.classId, (aiCounts.get(u.classId) ?? 0) + 1);
  }
  const deployedAiClasses = Array.from(aiCounts.keys());
  const aiSummary = Array.from(aiCounts.entries())
    .map(([c, n]) => `${n}x ${CLASS_DEFS[c].aiName}`)
    .join(', ');

  const psoRan = psoStats ? psoStats.battlesSimulated > 0 : false;
  const weightChanges = psoRan ? computePsoWeightChanges(deployedAiClasses, previousAiWeights, aiWeights) : [];
  const postBattleObservations: string[] = [];

  if (telemetry) {
    const aiTeam = telemetry.teams.ai;
    const plTeam = telemetry.teams.player;
    postBattleObservations.push(
      `Machines cast ${aiTeam.supersCast} super${aiTeam.supersCast === 1 ? '' : 's'} and dealt ${Math.round(aiTeam.actualDamageDealt)} HP damage vs Humanity's ${Math.round(plTeam.actualDamageDealt)}.`
    );
    if (aiTeam.ccInflictedMs > 0 || aiTeam.shieldAbsorbed > 0) {
      const parts: string[] = [];
      if (aiTeam.shieldAbsorbed > 0) parts.push(`${Math.round(aiTeam.shieldAbsorbed)} shield absorbed`);
      if (aiTeam.ccInflictedMs > 0) parts.push(`${(aiTeam.ccInflictedMs / 1000).toFixed(1)}s CC applied`);
      postBattleObservations.push(`Observed AI defensive/control output: ${parts.join(', ')}.`);
    }
    if (telemetry.enteredSuddenDeath) {
      postBattleObservations.push(
        `Match entered Sudden Death for ${(telemetry.suddenDeathDurationMs / 1000).toFixed(1)}s (${Math.round(aiTeam.suddenDeathDamageTaken + plTeam.suddenDeathDamageTaken)} Overclock HP drained).`
      );
    }
  }

  const pendingNote = isEpochFinished
    ? 'Epoch concluded; match outcome logged for future Epochs while saved campaign incumbent remains intact.'
    : 'Saved campaign incumbent stays unchanged until next Year’s pre-battle PSO tuning.';

  const himQuote = buildHimQuote({
    epoch: params.epoch,
    year: params.year,
    winner,
    enteredSuddenDeath: Boolean(telemetry?.enteredSuddenDeath),
    isEpochFinished,
  });

  if (history.length === 0) {
    const headline = `Epoch ${params.epoch}, Year ${params.year}: H.I.M. compiled ${aiSummary} for its opening squad.`;
    const compositionReasons = [
      `No prior match logs existed yet, so the Genetic Algorithm evolved ${aiSummary} through ${gaStats ? `${gaStats.generationsRun} sparring generations` : 'synthetic sparring simulations'}.`,
      'This match has been logged and will inform counter-evolution from the next Year onward.',
    ];
    const tacticalReasons = psoRan
      ? params.aiValidated
        ? ['Pre-battle PSO matched-seed validation passed for this opening deployment.']
        : ['Pre-battle PSO ran matched-seed trials; campaign incumbent weights stayed near balanced 0.50 defaults.']
      : ['PSO tuning did not run for this match; units used baseline 0.50 tactical weights.'];

    return {
      headline,
      compositionReasons,
      tacticalReasons,
      ablations,
      himQuote,
      gaInsights: {
        summary: `Opening baseline: evolved ${aiSummary} without prior player match history.`,
        findings: compositionReasons,
      },
      psoInsights: {
        ran: psoRan,
        validated: Boolean(psoStats?.aiValidated ?? params.aiValidated),
        summary: tacticalReasons[0],
        weightChanges,
        postBattleObservations,
        pendingNote,
      },
    };
  }

  const compositionReasons: string[] = [];
  const totalLogs = Math.max(1, history.length);

  let bestHistClass: UnitClassId | null = null;
  let bestPct = 0;
  for (const cls of ['knight', 'archer', 'mage', 'barbarian', 'assassin'] as UnitClassId[]) {
    const yearsWith = history.filter((l) => l.playerFormation.some((u) => u.classId === cls)).length;
    const pct = Math.round((yearsWith / totalLogs) * 100);
    if (pct > bestPct) {
      bestPct = pct;
      bestHistClass = cls;
    }
  }
  if (bestHistClass) {
    compositionReasons.push(
      `Across ${totalLogs} recorded match${totalLogs === 1 ? '' : 'es'}, you fielded ${CLASS_DEFS[bestHistClass].playerName} in ${bestPct}% of logs; GA evolved ${aiSummary} in response.`
    );
  } else {
    compositionReasons.push(`GA evolved ${aiSummary} from ${totalLogs} recorded match logs.`);
  }

  if (ablations.length > 0) {
    const topThreat = ablations[0];
    const deltaPp = Math.round(topThreat.deltaWinRate * 100);
    if (deltaPp > 0) {
      compositionReasons.push(
        `Counterfactual sim (8 seeds): removing your ${CLASS_DEFS[topThreat.classId].playerName} shifts simulated AI win rate by +${deltaPp} pp.`
      );
    } else if (deltaPp < 0) {
      compositionReasons.push(
        `Counterfactual sim (8 seeds): removing your ${CLASS_DEFS[topThreat.classId].playerName} shifts simulated AI win rate by ${deltaPp} pp.`
      );
    } else {
      compositionReasons.push(
        `Counterfactual sim (8 seeds): your ${CLASS_DEFS[topThreat.classId].playerName} showed neutral 0 pp win-rate swing on these seeds.`
      );
    }
  }

  const tacticalReasons: string[] = [];
  if (!psoRan) {
    tacticalReasons.push('Pre-battle PSO tuning did not run; units used default 0.50 tactical weights.');
  } else if (!params.aiValidated) {
    tacticalReasons.push(
      `Matched-seed validation (${psoStats?.validationSeeds ?? 0} seeds) kept the saved campaign incumbent unchanged.`
    );
  } else {
    for (const cls of deployedAiClasses) {
      const w = aiWeights[cls];
      const name = CLASS_DEFS[cls].aiName;
      if (cls === 'archer' || cls === 'mage') {
        const kite = w.d_kite ?? 0.5;
        if (kite >= 0.65) {
          tacticalReasons.push(`${name} used a longer preferred ranged distance (d_kite ${kite.toFixed(2)}).`);
        } else if (kite <= 0.35) {
          tacticalReasons.push(`${name} used a shorter preferred ranged distance (d_kite ${kite.toFixed(2)}).`);
        }
      }
      const targeting = w.w_execute ?? w.w_effectiveDamage ?? w.w_splash ?? w.w_cluster ?? w.w_allyProtection ?? 0.5;
      if (targeting >= 0.68) {
        tacticalReasons.push(`${name} emphasized class targeting priority (${targeting.toFixed(2)}).`);
      }
      const cast = w.p_shield ?? w.p_cleave ?? w.p_shadowSlash ?? w.p_volley ?? w.p_freeze ?? 0.5;
      if (cast >= 0.68) {
        tacticalReasons.push(`${name} held ${CLASS_DEFS[cls].superName.ai} for higher utility (${cast.toFixed(2)} threshold).`);
      }
    }
    if (tacticalReasons.length === 0) {
      tacticalReasons.push('Validated pre-battle weights stayed near balanced 0.50 role defaults.');
    }
  }

  const gaSummary = gaStats
    ? `Evolved ${aiSummary} over ${gaStats.generationsRun} generations (${gaStats.uniqueFormationsEvaluated} unique squads vs ${totalLogs} logs).`
    : `Evolved ${aiSummary} from ${totalLogs} prior match log${totalLogs === 1 ? '' : 's'}.`;

  const psoSummary = !psoRan
    ? 'PSO tuning skipped; Machines fought with baseline 0.50 tactical weights.'
    : params.aiValidated
      ? `Validated match weights across ${psoStats?.validationSeeds ?? 0} matched seeds (${weightChanges.length} adjusted parameter${weightChanges.length === 1 ? '' : 's'}).`
      : `Evaluated ${psoStats?.battlesSimulated ?? 0} swarm trials (${psoStats?.validationSeeds ?? 0} validation seeds); challenger did not clear retention rule.`;

  return {
    headline: `H.I.M. fielded ${aiSummary}`,
    compositionReasons,
    tacticalReasons,
    ablations,
    himQuote,
    gaInsights: {
      summary: gaSummary,
      findings: compositionReasons,
    },
    psoInsights: {
      ran: psoRan,
      validated: Boolean(psoStats?.aiValidated ?? params.aiValidated),
      summary: psoSummary,
      weightChanges,
      postBattleObservations,
      pendingNote,
    },
  };
}
