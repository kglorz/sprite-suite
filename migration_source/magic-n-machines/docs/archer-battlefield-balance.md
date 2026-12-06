# Battlefield and Archer balance evaluation

Run `node scripts/archer-battlefield-balance.mjs 3d88285 32` to reproduce the comparison against the previous commit. Each ruleset ran ten matched lineups on seeds 1–32, for 320 battles per ruleset and 1,920 recorded battles across the six rulesets. Formations used matching deployment depths, lane positions, unit IDs, opposing profiles, and Overclock settings. Manual profiles used the default settings throughout. Each Archer-centered scenario fielded two Humanity Archers. T2 and T3 comparisons include the normal tier stat and Valor differences.

First contact is the first tick with damage dealt. First basic attack is the earliest basic attack by either side for the given class in each battle. Class win rate counts each team fielding that class once per battle. An Assassin reaches the backline when it lives long enough to stand adjacent to a living Archer or Mage. Archer damage uses engine damage credit, including shield absorption and damage above remaining HP. Barrage hits count resolved damage instances, and stack counts are the per-Archer peaks.

## Matched battles

| Formation | Humanity wins / 32 | First contact (s) | Mean duration (s) | Sudden Death / 32 | Assassin backline rate |
| --- | ---: | ---: | ---: | ---: | ---: |
| T1 clustered vs assault | 27 → 26 | 0.12 → 0.62 | 15.33 → 18.57 | 3 → 3 | 79.2% → 69.8% |
| T1 spread vs fortress | 9 → 5 | 0.24 → 0.76 | 24.90 → 17.60 | 19 → 8 | 68.8% → 18.8% |
| T2 clustered vs assault | 27 → 27 | 0.12 → 0.62 | 12.44 → 16.56 | 1 → 3 | 70.8% → 70.8% |
| T2 spread vs fortress | 16 → 17 | 0.24 → 0.76 | 20.51 → 20.77 | 9 → 8 | 75.0% → 28.1% |
| T3 clustered vs assault | 32 → 31 | 0.12 → 0.62 | 7.88 → 9.89 | 0 → 0 | 71.9% → 70.8% |
| T3 spread vs fortress | 27 → 26 | 0.23 → 0.76 | 13.41 → 13.50 | 2 → 3 | 65.6% → 28.1% |
| T2 spread vs same assault | 25 → 26 | 0.10 → 0.11 | 18.96 → 19.73 | 10 → 11 | 91.7% → 80.2% |
| T2 clustered vs same fortress | 16 → 22 | 0.11 → 0.60 | 21.26 → 20.77 | 10 → 12 | 93.8% → 93.8% |
| Fortress vs raiders | 32 → 32 | 0.53 → 0.90 | 6.16 → 6.24 | 0 → 0 | 56.3% → 42.7% |
| Raiders vs gunners | 6 → 4 | 0.10 → 0.11 | 4.53 → 4.87 | 0 → 0 | 64.6% → 53.1% |

## Humanity Archer performance

| Formation | Damage / battle | Barrages / battle | Hits / barrage | Peak stacks / Archer |
| --- | ---: | ---: | ---: | ---: |
| T1 clustered vs assault | 188.72 → 212.25 | 7.69 → 9.88 | 1.42 → 1.26 | 2.63 → 2.69 |
| T1 spread vs fortress | 417.34 → 313.78 | 17.31 → 12.00 | 2.32 → 2.44 | 2.91 → 2.78 |
| T2 clustered vs assault | 173.31 → 194.50 | 4.31 → 5.81 | 1.78 → 1.28 | 3.64 → 4.23 |
| T2 spread vs fortress | 378.53 → 389.63 | 12.53 → 13.06 | 2.42 → 2.33 | 3.81 → 4.61 |
| T3 clustered vs assault | 216.22 → 221.34 | 2.69 → 4.59 | 2.90 → 2.51 | 3.89 → 4.52 |
| T3 spread vs fortress | 391.13 → 378.75 | 4.91 → 7.44 | 4.40 → 4.27 | 3.89 → 4.56 |
| T2 spread vs same assault | 153.88 → 182.53 | 3.69 → 5.25 | 1.48 → 1.26 | 3.02 → 3.80 |
| T2 clustered vs same fortress | 327.09 → 327.41 | 12.03 → 13.06 | 2.15 → 1.80 | 3.86 → 4.77 |
| Fortress vs raiders | 101.50 → 94.19 | 1.50 → 1.50 | 2.75 → 2.58 | 3.97 → 3.78 |

## Class outcomes and GA selections

| Class | First basic attack (s) | Team win rate | GA selections before → after |
| --- | ---: | ---: | ---: |
| Knight / E-403 | 0.60 → 0.88 | 52.9% → 52.9% | 13 → 14 |
| Barbarian / rzr | 0.63 → 0.95 | 48.4% → 48.0% | 4 → 3 |
| Assassin / .exe | 1.64 → 1.90 | 45.1% → 45.1% | 7 → 7 |
| Archer / ==&gt; | 0.40 → 0.86 | 54.5% → 54.9% | 7 → 9 |
| Mage / Z4P | 0.24 → 0.69 | 54.5% → 54.9% | 9 → 7 |

GA selections count the 40 final unit slots from eight seeded Easy Year 3 searches per ruleset. The benchmark clock allowed each search to complete its configured generations. The previous search ran 268 simulations and the revised search ran 273. These counts describe selection frequency under this setup.

## Isolated changes

This table uses the six primary Archer formations only, with 192 battles per variant. The range variant retains the previous board, stack cap, and temporary T3 effect. It includes legal alternate aiming and the same cast selection used by the revised bounded solver.

| Ruleset | Humanity wins / 192 | First contact (s) | Mean duration (s) | Sudden Death / 192 | Assassin backline rate | T3 barrages / battle | T3 damage / battle |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous | 138 | 0.18 | 15.75 | 34 | 71.9% | 3.80 | 303.67 |
| Battlefield only | 132 | 0.69 | 16.89 | 35 | 48.8% | 3.86 | 289.53 |
| Stack cap only | 137 | 0.18 | 15.53 | 28 | 71.9% | 3.95 | 308.80 |
| Six-hex firing solution only | 143 | 0.18 | 16.17 | 37 | 72.6% | 4.03 | 306.14 |
| Temporary T3 effect removal only | 140 | 0.18 | 15.55 | 34 | 72.6% | 5.70 | 300.44 |
| Combined | 132 | 0.69 | 16.15 | 25 | 47.7% | 6.02 | 300.05 |

## Potential balance concerns

- The wider battlefield added about 0.51 seconds to first contact across the six primary fixtures. It accounted for most of the decline in Assassin backline access. In the revised T2 fortress matchup, clustering instead of spreading increased Humanity’s wins from 17 to 22 of 32 and raised backline access from 28% to 94%. This is sensitive to the two tested placements.
- The revised T3 Archer cast more often than the previous T3 in both primary fixtures. Across those fixtures, mean T3 damage stayed close to the previous version. In the revised fortress fixture, T3 won 26 of 32 compared with 17 of 32 for T2, even though T2 dealt more credited Archer damage in that fixture.
- The GA selected two more Archers across the 40 sampled slots. The seed count, selected lineups, and default tactical profiles limit campaign-wide conclusions.

## Proposed follow-up checks

- Compare more matched flank and center placements against the same defenders before considering any changes to deployment or Assassin access.
- Compare the T3 Archer promotion against spending the same Valor on an ally. If Barrage frequency remains the concern in those fixtures, test the existing Barrage selectivity separately from damage or range.
