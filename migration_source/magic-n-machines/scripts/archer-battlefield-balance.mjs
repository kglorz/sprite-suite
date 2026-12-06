import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const baseline = process.argv[2] ?? '3d88285';
const seeds = Number(process.argv[3] ?? 32);
if (!Number.isInteger(seeds) || seeds < 1) throw new Error('Expected a positive seed count.');

function replace(source, before, after) {
  if (!source.includes(before)) throw new Error('Benchmark source anchor changed: ' + before);
  return source.replace(before, () => after);
}

async function loadEngine(variant) {
  const bundle = await build({
    absWorkingDir: root,
    stdin: {
      contents: ['simulator', 'hex', 'classes', 'ga'].map((name) => "export * from './" + name + "';").join('\n'),
    },
    bundle: true, platform: 'node', format: 'esm', write: false,
    plugins: [{
      name: 'balance-source',
      setup(builder) {
        builder.onResolve({ filter: /^\.\// }, ({ path }) => ({ path: basename(path) + '.ts', namespace: 'engine' }));
        builder.onLoad({ filter: /\.ts$/, namespace: 'engine' }, ({ path }) => {
          const current = variant === 'current' || variant === 'rangeOnly';
          const read = (ref) => execFileSync('git', ['show', ref + ':src/engine/' + path], { cwd: root, encoding: 'utf8' });
          let contents = current ? readFileSync(join(root, 'src', 'engine', path), 'utf8') : read(baseline);
          if (variant === 'boardOnly' && path === 'hex.ts') {
            contents = replace(contents, 'columns: 9', 'columns: 10')
              .replace('maxColumn: 5', 'maxColumn: 6').replace('minColumn: 6, maxColumn: 8', 'minColumn: 7, maxColumn: 9');
          }
          if (variant === 'stackOnly' && path === 'classes.ts') contents = replace(contents, 'archerRampMaxStacksT2: 4', 'archerRampMaxStacksT2: 5');
          if (variant === 'rangeOnly' && path === 'hex.ts') {
            contents = replace(contents, 'columns: 10', 'columns: 9')
              .replace('maxColumn: 6', 'maxColumn: 5').replace('minColumn: 7, maxColumn: 9', 'minColumn: 6, maxColumn: 8');
          }
          if (variant === 'rangeOnly' && path === 'classes.ts') contents = replace(contents, 'archerRampMaxStacksT2: 5', 'archerRampMaxStacksT2: 4');
          if (variant === 'rangeOnly' && path === 'simulator.ts') {
            contents = replace(contents, '    actionCooldownTicks: 2,', '    overdriveTicks: 0,\n    actionCooldownTicks: 2,');
            contents = replace(contents, '1 + rampBonus', '1 + rampBonus + (unit.overdriveTicks > 0 ? 0.4 : 0)');
            contents = replace(contents, '  const utility = Math.min(1, plan.potentialHits * 0.12);',
              '  const remaining = Math.max(0, 30 - ctx.tick / 20);\n' +
              '  const burst = unit.tier === 3 ? 0.4 * Math.min(1, Math.min(3, remaining) * unit.baseAtkSpeed / 4) : 0;\n' +
              '  const utility = Math.min(1, plan.potentialHits * 0.12 + burst);');
            contents = replace(contents, '  if (castLog && hitRecords) {', '  if (unit.tier === 3) unit.overdriveTicks = 60;\n  if (castLog && hitRecords) {');
            contents = replace(contents, '      if (u.atkSlowTicks > 0)', '      if (u.overdriveTicks > 0) u.overdriveTicks -= 1;\n      if (u.atkSlowTicks > 0)');
            contents = replace(contents, '        if (u.energy >= u.maxEnergy) {', '        if (u.energy >= u.maxEnergy && !(u.overdriveTicks > 0)) {');
            contents = replace(contents, '  gainEnergy(unit, 1);\n\n  // Barbarian', '  if (!(unit.overdriveTicks > 0)) gainEnergy(unit, 1);\n\n  // Barbarian');
          }
          if (variant === 'removalOnly' && path === 'simulator.ts') {
            contents = replace(contents, 'rampBonus + overdriveBonus', 'rampBonus')
              .replace('hits * 0.12 + overdrive', 'hits * 0.12')
              .replace('if (unit.tier === 3 && unit.overdriveTicks <= 0)', 'if (false)')
              .replace("if (!(unit.classId === 'archer' && unit.overdriveTicks > 0)) gainEnergy(unit, 1);", 'gainEnergy(unit, 1);')
              .replace(" && !(u.classId === 'archer' && u.overdriveTicks > 0)", '');
          }
          if (!current && path === 'simulator.ts') {
            const anchor = contents.indexOf('      const rayAnglesRad = getArcherVolleyAngles(');
            if (anchor === -1) throw new Error('Expected baseline Archer resolver.');
            contents = contents.slice(0, anchor) + contents.slice(anchor)
              .replace('      addLog(ctx, unit.team, \'super\',', '      const castLog = addLog(ctx, unit.team, \'super\',')
              .replace('      const hitCounts =', '      let hitsLanded = 0;\n      const hitCounts =')
              .replace('            hitCounts.set(e.id, hits + 1);','            hitCounts.set(e.id, hits + 1);\n            hitsLanded++;')
              .replace('      unit.energy = 0;', '      if (castLog) castLog.archerBarrage = { hits: hitsLanded };\n      unit.energy = 0;');
          }
          return { contents, loader: 'ts' };
        });
      },
    }],
  });
  return import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
}

const variants = ['baseline', 'boardOnly', 'stackOnly', 'rangeOnly', 'removalOnly', 'current'];
const engines = await Promise.all(variants.map(loadEngine));
const clustered = [[0, 3], [0, 2], [1, 3], [2, 3], [1, 4], [2, 4]];
const spread = [[0, 0], [0, 5], [1, 1], [2, 2], [0, 6], [2, 5]];
const archerArmy = (tier) => [['knight', 3], ['barbarian', 2], ['assassin', 3], ['archer', tier], ['mage', 2], ['archer', tier]];
const assault = [['knight', 3], ['barbarian', 2], ['assassin', 3], ['assassin', 2], ['mage', 2], ['archer', 2]];
const fortress = [['knight', 3], ['knight', 2], ['barbarian', 3], ['archer', 2], ['mage', 3], ['mage', 2]];
const scenarios = [1, 2, 3].flatMap((tier) => [
  { name: 'T' + tier + ' clustered vs assault', tier, players: archerArmy(tier), ai: assault, playerCells: clustered, aiCells: spread, overclock: false },
  { name: 'T' + tier + ' spread vs fortress', tier, players: archerArmy(tier), ai: fortress, playerCells: spread, aiCells: clustered, overclock: true },
]);
scenarios.push(
  { name: 'T2 spread vs same assault', players: archerArmy(2), ai: assault, playerCells: spread, aiCells: spread, overclock: false },
  { name: 'T2 clustered vs same fortress', players: archerArmy(2), ai: fortress, playerCells: clustered, aiCells: clustered, overclock: true },
  { name: 'Fortress vs raiders', players: fortress,
    ai: [['barbarian', 3], ['barbarian', 2], ['assassin', 3], ['assassin', 2], ['assassin', 1], ['barbarian', 1]],
    playerCells: clustered, aiCells: spread, overclock: false },
  { name: 'Raiders vs gunners', players: [['barbarian', 3], ['barbarian', 2], ['assassin', 3], ['assassin', 2], ['assassin', 1], ['barbarian', 1]],
    ai: [['archer', 3], ['archer', 2], ['archer', 2], ['mage', 3], ['mage', 2], ['mage', 1]],
    playerCells: spread, aiCells: clustered, overclock: true },
);
const average = (sum, n) => n ? Math.round(sum / n * 1000) / 1000 : null;

function evaluate(engine) {
  const formation = (team, lineup, cells) => lineup.map(([classId, tier], i) => ({
    id: team + '_' + i, classId, tier, ...engine.deploymentHex(team, ...cells[i]),
  }));
  const pair = (scenario) => ({
    playerFormation: formation('player', scenario.players, scenario.playerCells),
    aiFormation: formation('ai', scenario.ai, scenario.aiCells),
  });
  const matchesByClass = Object.fromEntries(engine.UNIT_CLASS_IDS.map((id) => [id, { wins: 0, matches: 0, first: 0, firstCount: 0 }]));
  const results = scenarios.map((scenario) => {
    let wins = 0, suddenDeath = 0, damage = 0, casts = 0, hits = 0, peakStacks = 0, archerCount = 0;
    let backline = 0, assassins = 0, duration = 0, engage = 0, engaged = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const result = engine.runBattleSimulation({
        ...pair(scenario), seed, isOverclock: scenario.overclock, recordLogs: true, recordSnapshots: true,
      });
      const archers = result.finalUnits.filter((u) => u.team === 'player' && u.classId === 'archer');
      archerCount += archers.length;
      const ids = new Set(archers.map((unit) => unit.id));
      const volleys = result.logs.filter((log) => ids.has(log.sourceId) && log.archerBarrage);
      const first = new Map();
      const reached = new Set();
      let firstContact;
      for (const snapshot of result.snapshots) {
        if (snapshot.isSuddenDeath) break;
        if (firstContact === undefined && snapshot.units.some((u) => u.damageDealt > 0)) firstContact = snapshot.elapsedMs;
        for (const u of snapshot.units) {
          if (u.attackCount && !first.has(u.classId)) first.set(u.classId, snapshot.elapsedMs);
          if (u.alive && u.classId === 'assassin' && snapshot.units.some((enemy) =>
            enemy.alive && enemy.team !== u.team && enemy.range > 1 && engine.hexDistance(u, enemy) === 1)) reached.add(u.id);
        }
      }
      for (const [id, firstMs] of first) {
        matchesByClass[id].first += firstMs;
        matchesByClass[id].firstCount++;
      }
      for (const team of ['player', 'ai']) {
        for (const id of new Set(result.finalUnits.filter((u) => u.team === team).map((u) => u.classId))) {
          matchesByClass[id].matches++;
          matchesByClass[id].wins += Number(result.winner === team);
        }
      }
      wins += Number(result.winner === 'player');
      suddenDeath += Number(result.snapshots.some((snapshot) => snapshot.isSuddenDeath));
      damage += archers.reduce((sum, unit) => sum + unit.damageDealt, 0);
      peakStacks += archers.reduce((sum, unit) => sum + unit.atkSpeedStacks, 0);
      casts += volleys.length;
      hits += volleys.reduce((sum, log) => sum + log.archerBarrage.hits, 0);
      backline += reached.size;
      assassins += result.finalUnits.filter((u) => u.classId === 'assassin').length;
      duration += result.durationMs;
      if (firstContact !== undefined) {
        engage += firstContact;
        engaged++;
      }
    }
    return {
      name: scenario.name, wins, suddenDeath, firstContactMs: average(engage, engaged), durationMs: average(duration, seeds),
      archerDamagePerBattle: archerCount ? average(damage, seeds) : null,
      archerCastsPerBattle: archerCount ? average(casts, seeds) : null,
      hitsPerCast: average(hits, casts), peakStacksPerArcher: average(peakStacks, archerCount),
      assassinBacklineRate: average(backline, assassins),
    };
  });
  return { scenarios: results, classes: Object.fromEntries(Object.entries(matchesByClass).map(([id, info]) => [
    id, { wins: info.wins, matches: info.matches, firstBasicMs: average(info.first, info.firstCount) },
  ])) };
}

function evaluateGa(engine) {
  const counts = Object.fromEntries(engine.UNIT_CLASS_IDS.map((id) => [id, 0]));
  let battles = 0;
  const clock = globalThis.performance;
  // Keep the configured searches intact and give each seed a complete search in the comparison.
  globalThis.performance = { now: () => 0 };
  try {
    for (const seed of [71, 245, 529, 761, 1277, 9239, 12647, 49919]) {
      const result = engine.runGeneticAlgorithm({
        epoch: 1, year: 3, spaceCap: 5, valorCap: 6, difficulty: 'easy',
        currentEpochLogs: [], trainingHistory: [], aiWeights: engine.getDefaultPSOProfile(), seed,
      });
      for (const unit of result.formation) counts[unit.classId]++;
      battles += result.battlesSimulated;
    }
  } finally {
    globalThis.performance = clock;
  }
  return { counts, battles };
}

const metrics = Object.fromEntries(variants.map((variant, i) => [
  variant, { ...evaluate(engines[i]), ...(['baseline', 'current'].includes(variant) ? { ga: evaluateGa(engines[i]) } : {}) },
]));
console.log(JSON.stringify({ baseline, seeds, metrics }, null, 2));
