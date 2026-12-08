import { CLASS_DEFS } from './classes';
import { makeSeedList } from './rng';
import { runBattleSimulation } from './simulator';
import {
  AblationImpact,
  BattleExplanation,
  BattleTelemetrySummary,
  ClassPSOProfile,
  GAResultPayload,
  HimIntelBlock,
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
    { key: 'w_allyProtection', label: 'Ally Guard' },
    { key: 'w_engagement', label: 'Frontline' },
    { key: 'p_shield', label: 'Shield Hold' },
  ],
  barbarian: [
    { key: 'w_cluster', label: 'Cluster Focus' },
    { key: 'w_nearest', label: 'Close Focus' },
    { key: 'p_cleave', label: 'Cleave Hold' },
  ],
  assassin: [
    { key: 'w_execute', label: 'Execute' },
    { key: 'w_backline', label: 'Backline Dive' },
    { key: 'p_shadowSlash', label: 'Shadow Slash' },
  ],
  archer: [
    { key: 'w_effectiveDamage', label: 'Target DPS' },
    { key: 'd_kite', label: 'Kite Range' },
    { key: 'p_volley', label: 'Volley Hold' },
  ],
  mage: [
    { key: 'w_splash', label: 'Splash Focus' },
    { key: 'd_kite', label: 'Kite Range' },
    { key: 'p_freeze', label: 'Freeze Hold' },
  ],
};

function computePsoWeightChanges(
  deployedClasses: UnitClassId[],
  previousWeights: ClassPSOProfile | undefined,
  currentWeights: ClassPSOProfile,
  team: Team
): PsoWeightChange[] {
  if (!previousWeights) return [];
  const changes: PsoWeightChange[] = [];
  for (const cls of deployedClasses) {
    const prevUnit = previousWeights[cls];
    const currUnit = currentWeights[cls];
    if (!prevUnit || !currUnit) continue;
    for (const { key, label } of PSO_PARAM_META[cls]) {
      const prevVal = prevUnit[key] ?? 0.5;
      const currVal = currUnit[key] ?? 0.5;
      const delta = +(currVal - prevVal).toFixed(3);
      if (Math.abs(delta) >= 0.015) {
        changes.push({
          classId: cls,
          unitName: team === 'ai' ? CLASS_DEFS[cls].aiName : CLASS_DEFS[cls].playerName,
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
      ? 'Epoch complete. Your tactics are archived; my swarm remembers.'
      : 'Epoch resolved in my favor. Every habit you showed is indexed.';
  }
  if (params.enteredSuddenDeath) {
    return params.winner === 'player'
      ? 'Overclock pushed your ranks hard—reassessing endurance limits.'
      : 'Overclock rewarded my targeting discipline. Refining thresholds.';
  }
  if (params.year === 1 && params.epoch === 1) {
    return params.winner === 'player'
      ? 'Opening duel logged. Your vanguard choices enter my archive.'
      : 'First clash recorded. Counter-evolution deepens next Year.';
  }
  return params.winner === 'player'
    ? 'You broke my projection. Feeding this loss into the next swarm.'
    : 'Projection confirmed. Your combat habits were read and countered.';
}

const GA_THREAT_META: Record<
  UnitClassId,
  {
    plural: string;
    role: string;
    threat: string;
    objective: string;
  }
> = {
  knight: {
    plural: 'Knights',
    role: 'defensive formation',
    threat: 'Frontline durability',
    objective: 'Evaluate anti-tank formations',
  },
  barbarian: {
    plural: 'Barbarians',
    role: 'relentless melee pressure',
    threat: 'Sustained melee brawl',
    objective: 'Evaluate kiting & cleave spacing',
  },
  assassin: {
    plural: 'Assassins',
    role: 'backline infiltration',
    threat: 'Backline assassination',
    objective: 'Evaluate flank screening lines',
  },
  archer: {
    plural: 'Archers',
    role: 'sustained ranged volleys',
    threat: 'Backline firepower',
    objective: 'Evaluate gap-closer formations',
  },
  mage: {
    plural: 'Mages',
    role: 'arcane crowd control',
    threat: 'Arcane burst & control',
    objective: 'Evaluate dispersed strike lines',
  },
};

function mapParamToAdjustmentLabel(paramKey: keyof PSOWeights): string {
  if (paramKey === 'd_kite') return 'Kiting distance';
  if (paramKey.startsWith('p_')) return 'Ability timing';
  if (paramKey === 'w_allyProtection' || paramKey === 'w_engagement') {
    return 'Frontline protection';
  }
  return 'Target prioritization';
}

function summarizeClasses(formation: readonly PlacedUnit[], side: Team): string {
  const counts = new Map<UnitClassId, number>();
  for (const u of formation) {
    counts.set(u.classId, (counts.get(u.classId) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([cls, n]) => `${n}x ${side === 'ai' ? CLASS_DEFS[cls].aiName : CLASS_DEFS[cls].playerName}`)
    .join(', ');
}

export function buildBattleExplanation(params: {
  epoch: number;
  year: number;
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  previousAiWeights?: ClassPSOProfile;
  previousPlayerWeights?: ClassPSOProfile;
  playerPsoEnabled?: boolean;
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
    previousPlayerWeights,
    playerPsoEnabled,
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
  const deployedPlayerClasses = Array.from(classCounts.keys());
  const aiSummary = summarizeClasses(aiFormation, 'ai');
  const playerSummary = summarizeClasses(playerFormation, 'player');

  const psoRan = psoStats ? psoStats.battlesSimulated > 0 : false;
  const weightChanges = psoRan
    ? computePsoWeightChanges(deployedAiClasses, previousAiWeights, aiWeights, 'ai')
    : [];
  const playerAutoTuned = Boolean(
    psoRan &&
      (playerPsoEnabled ||
        (psoStats &&
          (psoStats.playerValidated ||
            psoStats.playerTunedFitness > 0 ||
            psoStats.playerDefaultFitness > 0)))
  );
  const playerWeightChanges = playerAutoTuned
    ? computePsoWeightChanges(deployedPlayerClasses, previousPlayerWeights, playerWeights, 'player')
    : [];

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

  // Identify player's recurring class from history for narrative clarity (no pp/jargon)
  const totalLogs = history.length;
  let bestHistClass: UnitClassId | null = null;
  let bestPct = 0;
  if (totalLogs > 0) {
    for (const cls of ['knight', 'archer', 'mage', 'barbarian', 'assassin'] as UnitClassId[]) {
      const yearsWith = history.filter((l) => l.playerFormation.some((u) => u.classId === cls)).length;
      const pct = Math.round((yearsWith / totalLogs) * 100);
      if (pct > bestPct) {
        bestPct = pct;
        bestHistClass = cls;
      }
    }
  }

  // Pick genuine top player unit threat class from ablations, telemetry, or deployment count
  const sortedByCount = Array.from(classCounts.entries()).sort((a, b) => b[1] - a[1]);
  const primaryThreatClass: UnitClassId =
    ablations.length > 0 && ablations[0].deltaWinRate > 0.02
      ? ablations[0].classId
      : sortedByCount[0]?.[0] ?? 'knight';
  const threatMeta = GA_THREAT_META[primaryThreatClass];

  // Character-driven narrative report blocks for the default Battle Debrief UI
  const gaBlock: HimIntelBlock = {
    narrative:
      winner === 'player'
        ? `Your ${threatMeta.plural} proved more troublesome than anticipated. Their ${threatMeta.role} deserves further analysis.`
        : `My evolved formation contained your ${threatMeta.plural}, though their ${threatMeta.role} merits continued study.`,
    primaryLabel: 'Observed threat',
    primaryValue: threatMeta.threat,
    secondaryLabel: 'Next objective',
    secondaryValue: isEpochFinished
      ? `Archive matchup for Epoch ${params.epoch + 1}`
      : threatMeta.objective,
    observed:
      totalLogs === 0
        ? `No prior battles on record; scanned your ${playerSummary || 'opening'} ranks.`
        : bestHistClass
          ? `Tracked your recurring ${CLASS_DEFS[bestHistClass].playerName} core across ${totalLogs} prior ${totalLogs === 1 ? 'clash' : 'clashes'}.`
          : `Reviewed ${totalLogs} prior engagements for formation patterns.`,
    optimized: `Evolved ${aiSummary} to challenge your frontline and backline spacing.`,
    next: isEpochFinished
      ? `Archiving this lineup to sharpen Epoch ${params.epoch + 1} counter-drafts.`
      : winner === 'player'
        ? 'Will explore heavier Machine synergies to break your formation next Year.'
        : 'May double down on winning Machine roles if your lineup repeats.',
  };

  const aiTel = telemetry?.teams.ai;
  const plTel = telemetry?.teams.player;
  const topCandidateLabel = !psoRan
    ? 'Baseline combat instincts'
    : weightChanges.length > 0
      ? mapParamToAdjustmentLabel(weightChanges[0].paramKey)
      : 'Target prioritization';

  const enemyPsoBlock: HimIntelBlock = !psoRan
    ? {
        narrative:
          winner === 'player'
            ? 'My droids engaged on baseline instincts and failed to break your remaining forces.'
            : 'My droids executed baseline targeting cleanly to secure the arena.',
        primaryLabel: 'Candidate adjustment',
        primaryValue: topCandidateLabel,
        observed: 'Engagement stayed on baseline tactical discipline.',
        optimized: 'Machines fought using standard 0.50 combat instincts.',
        next: 'Tactical swarm recalibration activates on higher difficulty.',
      }
    : {
        narrative:
          winner === 'player'
            ? aiTel && aiTel.actualDamageDealt >= 120
              ? 'My droids inflicted considerable damage but failed to secure the elimination of your remaining forces.'
              : 'My swarm failed to establish targeting leverage before your ranks closed the engagement.'
            : plTel && plTel.survivingUnits === 0 && aiTel && aiTel.kills >= 2
              ? 'My droids held precise targeting discipline and completed the elimination of your frontline.'
              : 'My swarm converted damage efficiency and pacing into a decisive combat advantage.',
        primaryLabel: 'Candidate adjustment',
        primaryValue: topCandidateLabel,
        observed:
          winner === 'player'
            ? 'Machine ability pacing slipped under your formation pressure.'
            : 'Machine targeting priorities held cleanly through key exchanges.',
        optimized:
          weightChanges.length > 0
            ? `Shifted ${weightChanges.length} Machine ${weightChanges.length === 1 ? 'instinct' : 'instincts'} for this duel:`
            : 'Kept saved Machine combat instincts intact after pre-battle trials.',
        next: isEpochFinished
          ? 'Carrying proven combat timings into the next Epoch.'
          : 'May test tighter target focus and cast timing before next Year.',
        changes: weightChanges.slice(0, 2),
      };

  const humanityPsoBlock: HimIntelBlock = !psoRan
    ? {
        observed: 'Heroes engaged with standard tactical instincts.',
        optimized: 'No automated hero recalibration ran for this difficulty.',
        next: 'Countermeasures engage automatically on Normal and Hard.',
      }
    : !playerAutoTuned
      ? {
          observed: 'Hero Auto-Tune is toggled off in Prep.',
          optimized: 'Your champions relied on balanced baseline priorities.',
          next: 'Enable Auto-Tune in Prep to let heroes adapt countermeasures.',
        }
      : {
          observed:
            playerWeightChanges.length > 0
              ? 'Spotted openings in Machine positioning and cast cadence.'
              : 'Measured your champions against the incoming Machine squad.',
          optimized:
            playerWeightChanges.length > 0
              ? `Adjusted ${playerWeightChanges.length} hero counter-${playerWeightChanges.length === 1 ? 'timing' : 'timings'}:`
              : 'Kept hero combat instincts steady against this Machine draft.',
          next: isEpochFinished
            ? 'Hero counter-adaptations logged for future campaigns.'
            : 'Will probe fresh hero countermeasures once next Year drafts form.',
          changes: playerWeightChanges.slice(0, 2),
        };

  const telemetryBlock: HimIntelBlock = telemetry
    ? {
        observed: `Machines dealt ${Math.round(telemetry.teams.ai.actualDamageDealt)} dmg, cast ${telemetry.teams.ai.supersCast} super${telemetry.teams.ai.supersCast === 1 ? '' : 's'}, ${telemetry.teams.ai.survivingUnits}/${telemetry.teams.ai.unitCount} survived.`,
        optimized:
          telemetry.teams.ai.shieldAbsorbed > 0 || telemetry.teams.ai.ccInflictedMs > 0
            ? `Absorbed ${Math.round(telemetry.teams.ai.shieldAbsorbed)} via shields; ${(telemetry.teams.ai.ccInflictedMs / 1000).toFixed(1)}s control applied.`
            : telemetry.enteredSuddenDeath
              ? `Sustained ${(telemetry.suddenDeathDurationMs / 1000).toFixed(1)}s inside Overclock attrition.`
              : `Secured ${telemetry.teams.ai.kills} clean combat elimination${telemetry.teams.ai.kills === 1 ? '' : 's'}.`,
        next: telemetry.enteredSuddenDeath
          ? 'Evaluating higher burst finishers to prevent Overclock stalls.'
          : 'Weighing Machine survival margin against raw damage next Year.',
      }
    : {
        observed: `${aiFormation.length} Machine unit${aiFormation.length === 1 ? '' : 's'} deployed in this clash.`,
        optimized: 'Archived combat outcome telemetry recorded.',
        next: 'Full combat telemetry updates on live engagements.',
      };

  const himReport = {
    ga: gaBlock,
    enemyPso: enemyPsoBlock,
    humanityPso: humanityPsoBlock,
    telemetry: telemetryBlock,
  };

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
        playerWeightChanges,
        postBattleObservations,
        pendingNote,
      },
      himReport,
    };
  }

  const compositionReasons: string[] = [];
  const safeTotalLogs = Math.max(1, totalLogs);

  if (bestHistClass) {
    compositionReasons.push(
      `Across ${safeTotalLogs} recorded match${safeTotalLogs === 1 ? '' : 'es'}, you fielded ${CLASS_DEFS[bestHistClass].playerName} in ${bestPct}% of logs; GA evolved ${aiSummary} in response.`
    );
  } else {
    compositionReasons.push(`GA evolved ${aiSummary} from ${safeTotalLogs} recorded match logs.`);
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
    ? `Evolved ${aiSummary} over ${gaStats.generationsRun} generations (${gaStats.uniqueFormationsEvaluated} unique squads vs ${safeTotalLogs} logs).`
    : `Evolved ${aiSummary} from ${safeTotalLogs} prior match log${safeTotalLogs === 1 ? '' : 's'}.`;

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
      playerWeightChanges,
      postBattleObservations,
      pendingNote,
    },
    himReport,
  };
}
