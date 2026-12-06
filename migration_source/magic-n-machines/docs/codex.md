# Epoch Unit Codex

This file documents the unit rules currently implemented in the game engine. Unit shapes and display scales are unchanged. The two factions use the same class mechanics and have their own ability names and visuals.

## Global combat rules

- The battlefield has 70 hexes in 7 rows and 10 columns. Humanity deploys in columns 0–2 (21 cells). Machines deploy in columns 7–9 (21 cells). Columns 3–6 are neutral (28 cells). Both factions can traverse all 70 cells when combat starts.
- Each unit uses 1 Army Space and has exactly two synergy tags. Duplicate units count separately.
- Combat runs for 30 seconds at 50 ms per simulation tick (600 ticks). If both teams still have units, combat enters sudden death.
- At 30 seconds, units stop moving, attacking, casting, healing, gaining Mana, and triggering passives. Every following 50 ms, each living unit loses 1 actual HP. This ignores DEF and shields. The last team with a survivor wins. If both teams lose their last units on the same tick, the existing player-win tie rule applies.
- Every unit starts with 0 Mana. Basic attacks normally grant 1 Mana and kills normally grant 1 Mana. Vanguard is the only synergy that grants Mana from damage taken. Year 5 Overclock grants all living units 1 Mana every 2 seconds during normal combat.
- Critical hits deal 1.5x raw damage, rounded upward. DEF is flat damage reduction; damage cannot be reduced below 1. Super attacks use an attack action.
- Shield absorption is not actual HP loss. Healing is capped at maximum HP. Battle-only counters, buffs, and stacks reset for the next battle.
- The internal state still calls Mana `energy` for compatibility; all player-facing labels say Mana.

## Tiers

Tier 2 enhances a unit's passive. Tier 3 enhances its Super. HP, ATK, and DEF are calculated from the Tier 1 values using unrounded base stats, then rounded to the nearest integer.

| Tier | Player label | Total Valor invested | Cost to reach tier | Stat multiplier | Passive | Super |
| --- | --- | ---: | ---: | ---: | --- | --- |
| T1 | Novice | 0 | 0 | 100% | Base | Base |
| T2 | Veteran | 2 | 2 | 110% of T1 | Enhanced | Base |
| T3 | Master | 5 | 3 more | 132% of T1 (120% of T2) | Enhanced | Enhanced |

Attack speed, movement speed, range, critical chance, and Mana cost do not scale with tier.

## Synergies

Count each team's deployed units at battle start. Only units that carry a tag receive that tag's bonus. One matching unit does not activate a synergy. Three or more matching units use the 3+ bonus; it replaces the 2-unit bonus. Synergy strength remains fixed for the rest of the battle even if units die.

| Tag | Classes | 2 units | 3 or more units |
| --- | --- | --- | --- |
| Vanguard | Knight, Barbarian | Gain 1 Mana per 10 actual HP lost | Gain 1 Mana per 8 actual HP lost |
| Dominion | Knight, Mage | Outgoing hard CC lasts 15% longer | Outgoing hard CC lasts 25% longer |
| Skirmisher | Barbarian, Assassin | +10% movement speed | +20% movement speed |
| Precision | Assassin, Archer | +5 percentage points critical chance | +10 percentage points critical chance |
| Artillery | Archer, Mage | +5% attack speed | +10% attack speed |

Vanguard carries partial HP loss toward the next Mana pip. Shield absorption does not count. Dominion extends outgoing taunts and freezes only; it does not extend damage-over-time, shield duration, frost-field lifetime, or slow strength. Hard CC is capped at 2.5 seconds after the bonus and rounded to the nearest 50 ms tick. Precision adds percentage points rather than multiplying the base chance. Artillery modifies base attack speed before other attack-speed bonuses.

## Unit stats

Stats below are the unit's base stats at each tier, before synergy bonuses or temporary effects. AS means attacks per second; MS means hexes per second; Range is in hexes. Critical chance and Mana cost do not change by tier.

| Unit | Robot name | Shape | Tier | HP | ATK | DEF | AS | MS | Range | Crit | Mana |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Knight | E-403 | Square | T1 | 76 | 9 | 7 | 0.8 | 2 | 1 | 5% | 4 |
| Knight | E-403 | Square | T2 | 84 | 10 | 8 | 0.8 | 2 | 1 | 5% | 4 |
| Knight | E-403 | Square | T3 | 100 | 12 | 9 | 0.8 | 2 | 1 | 5% | 4 |
| Barbarian | rzr | Pentagon | T1 | 60 | 11 | 4 | 1.0 | 2 | 1 | 15% | 4 |
| Barbarian | rzr | Pentagon | T2 | 66 | 12 | 4 | 1.0 | 2 | 1 | 15% | 4 |
| Barbarian | rzr | Pentagon | T3 | 79 | 15 | 5 | 1.0 | 2 | 1 | 15% | 4 |
| Assassin | .exe | Triangle | T1 | 40 | 13 | 2 | 1.5 | 2 | 1 | 25% | 3 |
| Assassin | .exe | Triangle | T2 | 44 | 14 | 2 | 1.5 | 2 | 1 | 25% | 3 |
| Assassin | .exe | Triangle | T3 | 53 | 17 | 3 | 1.5 | 2 | 1 | 25% | 3 |
| Archer | ==&gt; | Circle | T1 | 38 | 8 | 2 | 1.3 | 1 | 4 | 20% | 4 |
| Archer | ==&gt; | Circle | T2 | 42 | 9 | 2 | 1.3 | 1 | 4 | 20% | 4 |
| Archer | ==&gt; | Circle | T3 | 50 | 11 | 3 | 1.3 | 1 | 4 | 20% | 4 |
| Mage | Z4P | Hexagon | T1 | 42 | 11 | 2 | 0.9 | 1 | 3 | 10% | 5 |
| Mage | Z4P | Hexagon | T2 | 46 | 12 | 2 | 0.9 | 1 | 3 | 10% | 5 |
| Mage | Z4P | Hexagon | T3 | 55 | 15 | 3 | 0.9 | 1 | 3 | 10% | 5 |

## Ability tooltip copy

**Lite** is the default tooltip. **Full** adds exact values, targeting rules, and interactions. **Tier 2** and **Tier 3** lines appear under the same ability once the unit reaches that tier. Damage values are before DEF, and listed attack rates and critical chances are base values.

## Knight - Main Tank

**Robot name:** E-403. **Tags:** Vanguard, Dominion. **Shape:** Square. **Display scale:** 1.00.

### Basic Attack · Sword Strike / Steel Strike

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Sword Strike** | Slash an adjacent enemy for 100% ATK. | **1 hex · 0.8 attacks/s · 5% crit**<br>Slash one adjacent enemy for 100% ATK and gain 1 Mana. |
| **Steel Strike** | Strike an adjacent enemy with a steel weapon for 100% ATK. | **1 hex · 0.8 attacks/s · 5% crit**<br>Land one mechanical melee strike for 100% ATK and gain 1 Mana. |

A sword slash for Humanity and a mechanical melee strike for E-403. Both have a one-hex range.

### Passive · Iron Resolve / Aggro Protocol

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Iron Resolve** | Every 7 hits taken, taunt enemies within 1 hex for 1s.<br>**Tier 2** · Taunt within 2 hexes for 1.5s. | Every 7 incoming hits, taunt visible enemies within 1 hex for 1s. Taunted enemies prioritize the Knight as their target. Shielded hits count. Ice Shatter and Aftershock are excluded. Dominion extends the taunt.<br>**Tier 2** · Range increases to 2 hexes and duration to 1.5s. |
| **Aggro Protocol** | Every 7 hits taken, redirect enemies within 1 hex toward E-403 for 1s.<br>**Tier 2** · Taunt within 2 hexes for 1.5s. | Every 7 incoming hits, taunt visible enemies within 1 hex for 1s. Taunted enemies prioritize E-403 as their target. Shielded hits count. Ice Shatter and Aftershock are excluded. Dominion extends the taunt.<br>**Tier 2** · Range increases to 2 hexes and duration to 1.5s. |

After every seventh incoming attack, taunt nearby enemies and reset the counter. The counter continues while a taunt is active. Shield-absorbed attacks count; freeze-shatter damage does not. Taunt forces target priority but does not increase attack range. Dominion can extend the taunt.

| Tier | Radius | Duration |
| --- | ---: | ---: |
| T1 | 1 hex | 1 second |
| T2-T3 | 2 hexes | 1.5 seconds |

### Super · Aegis Bastion / Code: Block

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Aegis Bastion** | **4 Mana** · Raise a shield for 20% of max HP for 5s.<br>**Tier 3** · Shield yourself for 30% and adjacent allies for 20%. | **4 Mana · 5s**<br>Shield yourself for 20% of your max HP. Recasting refreshes and replaces the shield.<br>**Tier 3** · Shield yourself for 30% of your max HP and allies adjacent when you cast for 20% of their own max HP. |
| **Code: Block** | **4 Mana** · Activate an energy shield for 20% of max HP for 5s.<br>**Tier 3** · Shield yourself for 30% and adjacent allies for 20%. | **4 Mana · 5s**<br>Deploy an energy shield for 20% of E-403’s max HP. Recasting refreshes and replaces the shield.<br>**Tier 3** · E-403 gains a 30% max HP shield. Allies adjacent at cast time gain shields equal to 20% of their own max HP. |

Humanity raises a protective barrier. E-403 generates an energy shield. Both cost 4 Mana and last 5 seconds. At T1-T2, shields the Knight for 20% of its maximum HP. At T3, the Knight receives a 30% maximum-HP shield and allied units adjacent at cast time each receive a shield equal to 20% of their own maximum HP. Recasting refreshes the shield instead of accumulating shield points.

**Strength:** Durability and formation protection. **Weakness:** Low damage; the passive needs incoming attacks.

## Barbarian - Bruiser

**Robot name:** rzr. **Tags:** Vanguard, Skirmisher. **Shape:** Pentagon. **Display scale:** 0.88.

### Basic Attack · Savage Chop / Razor Cleave

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Savage Chop** | Chop an adjacent enemy with an axe for 100% ATK. | **1 hex · 1.0 attacks/s · 15% crit**<br>Chop one adjacent enemy for 100% ATK and gain 1 Mana. Bloodrage can increase the strike’s damage and attack rate. |
| **Razor Cleave** | Cut an adjacent enemy with saw blades for 100% ATK. | **1 hex · 1.0 attacks/s · 15% crit**<br>Cut one adjacent enemy for 100% ATK and gain 1 Mana. Redline can increase the strike’s damage and attack rate. |

The Barbarian swings an axe. rzr attacks with saw blades. Both have a one-hex range.

### Passive · Bloodrage / Redline

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Bloodrage** | Once per battle below 50% HP, gain damage and speed for 7s. Every third basic attack heals 5% max HP.<br>**Tier 2** · Stronger frenzy bonuses. | Once per battle below 50% HP, gain 20% ATK, 20% attack speed, and 25% movement speed for 7s. The frenzy lasts even if you heal above 50% HP. Every third basic attack heals 5% of max HP, rounded up and capped at missing HP.<br>**Tier 2** · Frenzy grants 30% ATK, 35% attack speed, and 50% movement speed. |
| **Redline** | Once per battle below 50% HP, boost weapon power and speed for 7s. Every third basic attack repairs 5% max HP.<br>**Tier 2** · Stronger combat bonuses. | Once per battle below 50% HP, gain 20% ATK, 20% attack speed, and 25% movement speed for 7s. Redline lasts even if repairs take you above 50% HP. Every third basic attack repairs 5% of max HP, rounded up and capped at missing HP.<br>**Tier 2** · Redline grants 30% ATK, 35% attack speed, and 50% movement speed. |

Once per battle, when below 50% HP, gains temporary attack, attack-speed, and movement-speed bonuses for 7 seconds. The buff does not end early if the Barbarian heals above half HP and does not trigger again after expiring. Separately, every third basic attack heals 5% of maximum HP.

| Tier | ATK bonus | Attack-speed bonus | Movement-speed bonus |
| --- | ---: | ---: | ---: |
| T1 | +20% | +20% | +25% |
| T2-T3 | +30% | +35% | +50% |

### Super · Whirlwind Cleave / Searing Saws

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Whirlwind Cleave** | **4 Mana** · Sweep your axe for 20 damage to adjacent enemies.<br>**Tier 3** · Deal 28 damage and knock enemies back. | **4 Mana · Adjacent enemies**<br>Sweep your axe in a circle, dealing one hit of 20 damage to each enemy in the surrounding hexes.<br>**Tier 3** · Deal 28 damage, ignore 3 DEF, and push each survivor 1 hex away. A blocked push stuns the enemy for 1.5s. |
| **Searing Saws** | **4 Mana** · Sweep rotating saws for 20 damage to adjacent enemies.<br>**Tier 3** · Deal 28 damage and knock enemies back. | **4 Mana · Adjacent enemies**<br>Spin your saws through the surrounding hexes, dealing one hit of 20 damage to each enemy.<br>**Tier 3** · Deal 28 damage, ignore 3 DEF, and push each survivor 1 hex away. A blocked push stuns the enemy for 1.5s. |

The Barbarian sweeps its axe in a circle. rzr sweeps the same area with rotating saw blades. Both cost 4 Mana and hit the six adjacent hexes. T1-T2 deal 20 raw damage. T3 deals 28 raw damage, ignores 3 DEF, and knocks surviving targets back 1 hex. A target that cannot move because of a wall or occupied hex is stunned for 1.5 seconds.

**Strength:** Temporary melee burst, self-healing, and disruption. **Weakness:** Ranged pressure and kiting can limit attack uptime.

## Assassin - Burst Diver

**Robot name:** .exe. **Tags:** Skirmisher, Precision. **Shape:** Triangle. **Display scale:** 0.72.

### Basic Attack · Dagger Strike / Ghastly Grasp

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Dagger Strike** | Stab an adjacent enemy for 100% ATK. | **1 hex · 1.5 attacks/s · 25% crit**<br>Stab one adjacent enemy for 100% ATK and gain 1 Mana. Precision can increase crit chance. At Tier 2 and above, this strike consumes a ready damage bonus from Shadow Veil. |
| **Ghastly Grasp** | Slash an adjacent enemy with mechanical claws for 100% ATK. | **1 hex · 1.5 attacks/s · 25% crit**<br>Deliver one melee claw strike for 100% ATK and gain 1 Mana. Precision can increase crit chance. At Tier 2 and above, this strike consumes a ready damage bonus from Cloak Protocol. |

The Assassin uses a dagger. .exe uses its mechanical claws. Both are one-hex attacks.

### Passive · Shadow Veil / Cloak Protocol

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Shadow Veil** | Start invisible for 1s and vanish for 1s after a takedown. Attacking or casting breaks only takedown invisibility.<br>**Tier 2** · Both last 2s. Each activation empowers the next basic attack. | Start with 1s of invisibility that persists through attacks and casts. A takedown starts or refreshes a separate 1s window that ends when you next attack or cast. Invisible units evade direct targeting and remain vulnerable to area effects.<br>**Tier 2** · Both windows last 2s. Each activation adds 30% damage to your next basic attack. A new activation refreshes the bonus, which can outlast invisibility. |
| **Cloak Protocol** | Cloak for 1s at battle start and after takedowns. Attacking or casting breaks only the takedown cloak.<br>**Tier 2** · Both last 2s. Each activation empowers the next basic attack. | Start with a 1s cloak that persists through attacks and casts. A takedown starts or refreshes a separate 1s cloak that ends when you next attack or cast. Cloaked units evade direct targeting and remain vulnerable to area effects.<br>**Tier 2** · Both cloaks last 2s. Each activation adds 30% damage to your next basic attack. A new activation refreshes the bonus, which can outlast the cloak. |

Shadow Veil and Cloak Protocol have independent opening and kill-triggered timers. At the start of each battle, the Assassin is invisible for 1 second at T1 or 2 seconds at T2-T3. Attacking and casting Shadow Slash do not end this opening invisibility. It ends early only if the Assassin dies or normal combat ends.

Each enemy kill with a basic attack or Shadow Slash starts or refreshes a separate invisibility timer of 1 second at T1 or 2 seconds at T2-T3. A basic attack or Shadow Slash ends the kill-triggered timer before resolving the hit. If that hit kills an enemy, it starts a fresh timer. A kill during the opening window leaves the opening timer active for its full duration, and the kill timer can continue after the opening window expires.

Enemies drop an Assassin as a direct target when invisibility activates. Basic attacks, targeted Supers, and taunts skip invisible Assassins. Splash damage, area damage, and area crowd control can still hit them. Invisible Assassins can move through free hexes, attack, gain Mana, and cast normally.

At T2-T3, each activation grants one +30% raw damage bonus for the next successful basic attack. Ambush stays ready even if the timer expires or the Assassin casts Shadow Slash first. A new activation refreshes any unused bonus. T1 grants invisibility only. Both timers and the ambush bonus clear at death and at the end of normal combat.

Battle playback shows the invisibility effect from its opening frame, with independent countdowns in the unit details when both timers are active.

### Super · Shadow Slash / Phantom Execution

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Shadow Slash** | **3 Mana · 4 hexes**<br>Blink to the farthest reachable enemy and deal 13 damage plus 10% of their missing HP.<br>**Tier 3** · Send up to 3 clones within 5 hexes. Relocate to the one that removes the most HP. | **3 Mana**<br>Blink to a free hex beside the farthest targetable enemy within 4 hexes. Strike for 13 damage plus 10% of the target’s missing HP. Strikes can crit, and Mana stays full if there is no legal landing.<br>**Tier 3** · Up to 3 clones strike the farthest eligible enemies within 5 hexes from separate landing hexes. Each deals 12 damage plus 10% of the target’s missing HP, ignores 3 DEF, and can crit. Relocate to the clone that removed the most HP. At least one takedown activates Shadow Veil and refunds 1 Mana total. |
| **Phantom Execution** | **3 Mana · 4 hexes**<br>Teleport to the farthest reachable enemy and deal 13 damage plus 10% of their missing HP.<br>**Tier 3** · Send up to 3 clones within 5 hexes. Relocate to the one that removes the most HP. | **3 Mana**<br>Teleport to a free hex beside the farthest targetable enemy within 4 hexes. Strike for 13 damage plus 10% of the target’s missing HP. Strikes can crit, and Mana stays full if there is no legal landing.<br>**Tier 3** · Up to 3 execution clones strike the farthest eligible enemies within 5 hexes from separate landing hexes. Each deals 12 damage plus 10% of the target’s missing HP, ignores 3 DEF, and can crit. Relocate to the clone that removed the most HP. At least one takedown activates Cloak Protocol and refunds 1 Mana total. |

Shadow Slash costs 3 Mana at every tier. Each strike can critically hit at the Assassin's critical chance, including Precision, and adds 10% of the target's missing HP to its base raw damage.

| Tier | Base raw damage per strike | Range | Target priority | DEF ignored | Mana refunded on a kill |
| --- | ---: | ---: | --- | ---: | ---: |
| T1-T2 | 13 | 4 hexes | Furthest eligible enemy | 0 | 0 |
| T3 | 12 | 5 hexes | Up to three furthest eligible enemies | 3 | 1 per cast |

At T1-T2 the Assassin teleports to a free hex next to its target. At T3, the Assassin ranks living, directly targetable enemies by hex distance from the cast position, furthest first. Equal distances use ascending unit ID. Each clone reserves a different free hex next to its target and faces that target. Blocked enemies are skipped. The cast uses any of the battlefield's 70 hexes for landings, including the neutral zone and enemy deployment area. If no clone can land, the Assassin keeps its Mana and continues normal combat.

The clone strikes resolve together as one action. Each deals 12 raw damage plus 10% of the target's missing HP, ignores up to 3 DEF, and rolls its own critical hit. The original Assassin receives all kill and damage credit. It permanently moves to the landing hex of the clone that removed the most HP after shields, DEF, and the target's remaining HP limit. Equal damage, including all-zero results, follows the same distance and unit ID priority. The Assassin keeps its unit ID, stats and combat state and resumes normal target selection from the new position.

Casting clears kill-triggered invisibility and preserves the opening timer. One or more clone kills activate kill-triggered invisibility once and refund 1 Mana total. Clone strikes leave any Ambush bonus ready for the next basic attack and grant no basic-attack Mana.

Battle playback records the cast origin, each target and landing, actual HP lost, critical hits, kills, the winning destination, invisibility and the Mana refund. It animates the clones as temporary effects using the caster's faction and the existing 8-direction, 8-frame sprite sheets or faction-colored placeholders. The effect can finish after the last combat snapshot. GA and PSO use the same combat rules without recording playback.

**Strength:** High immediate basic-attack damage and execution pressure. **Weakness:** Durable targets, shields, and securing the first kill.

## Archer - Sustained Line DPS

**Robot name:** ==&gt;. **Tags:** Precision, Artillery. **Shape:** Circle. **Display scale:** 0.72.

### Basic Attack · Swift Shot / Pulse Shot

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Swift Shot** | Fire an arrow for 100% ATK at an enemy within 4 hexes. | **4 hexes · 1.3 attacks/s · 20% crit**<br>Fire one arrow for 100% ATK and gain 1 Mana. This shot advances Rapid Rhythm. Precision and Artillery can improve crit chance and attack speed. |
| **Pulse Shot** | Fire an energy pulse for 100% ATK at an enemy within 4 hexes. | **4 hexes · 1.3 attacks/s · 20% crit**<br>Fire one energy pulse for 100% ATK and gain 1 Mana. This shot advances Accelerated Cycle. Precision and Artillery can improve crit chance and attack speed. |

The Archer fires an arrow. ==> fires an energy pulse. Both have a four-hex range.

### Passive · Rapid Rhythm / Accelerated Cycle

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Rapid Rhythm** | Every third basic hit grants +15% attack speed for the battle, up to 3 stacks.<br>**Tier 2** · Stack every second hit, up to 5 stacks. | Every 3 successful basic attacks, gain a +15% additive attack-speed stack, up to 3 stacks (+45%). Stacks last through normal combat and reset each battle. Movement, retargeting, and crowd control preserve stacks. Only basic attacks build stacks. Maximum before other modifiers is 1.885 attacks/s. Artillery multiplies the stacked rate.<br>**Tier 2** · Gain a stack every 2 basic attacks. Cap increases to 5 (+75%, or 2.275 attacks/s before other modifiers). |
| **Accelerated Cycle** | Every third basic hit speeds up firing by 15% for the battle, up to 3 stacks.<br>**Tier 2** · Stack every second hit, up to 5 stacks. | Every 3 successful basic attacks, gain a +15% additive attack-speed stack, up to 3 stacks (+45%). Stacks last through normal combat and reset each battle. Movement, retargeting, and crowd control preserve stacks. Only basic attacks build stacks. Maximum before other modifiers is 1.885 attacks/s. Artillery multiplies the stacked rate.<br>**Tier 2** · Gain a stack every 2 basic attacks. Cap increases to 5 (+75%, or 2.275 attacks/s before other modifiers). |

Successful basic attacks build additive attack-speed stacks until normal combat ends. Stacks survive movement, target switches, and crowd control. Each battle starts at zero stacks, and Super casts leave the counter alone.

| Tier | Attacks per stack | Speed per stack | Maximum stacks | Maximum bonus | Max attacks/s before other modifiers |
| --- | ---: | ---: | ---: | ---: | ---: |
| T1 | 3 | +15% | 3 | +45% | 1.885 |
| T2–T3 | 2 | +15% | 5 | +75% | 2.275 |

The base rate is 1.3 attacks per second. Artillery multiplies the attack speed with the additive stack bonus.

### Super · Piercing Barrage / Rail Barrage

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Piercing Barrage** | **4 Mana · 6 hexes**<br>Fire 3 piercing arrows for 14 damage each. Up to 3 hits per enemy.<br>**Tier 3** · Fire 5 arrows for 12 damage each and ignore 2 DEF. | **4 Mana · 6 hexes**<br>Fire a spread of 3 piercing arrows for 14 damage each. Arrows stop at 6 hexes from the caster or at the board edge. Hits cannot crit and each enemy takes up to 3 hits per cast. Keep your Mana if no enemy can be targeted by the spread.<br>**Tier 3** · Fire 5 arrows for 12 damage each and ignore 2 DEF. |
| **Rail Barrage** | **4 Mana · 6 hexes**<br>Fire 3 piercing rail bolts for 14 damage each. Up to 3 hits per enemy.<br>**Tier 3** · Fire 5 bolts for 12 damage each and ignore 2 DEF. | **4 Mana · 6 hexes**<br>Fire a spread of 3 piercing rail bolts for 14 damage each. Bolts stop at 6 hexes from the caster or at the board edge. Hits cannot crit and each enemy takes up to 3 hits per cast. Keep your Mana if no enemy can be targeted by the spread.<br>**Tier 3** · Fire 5 bolts for 12 damage each and ignore 2 DEF. |

A narrow spread of piercing arrows or energy bolts costs 4 Mana. The spread reaches up to six hexes from the casting position and stops at the board edge. The Archer can target eligible enemies at five or six hexes and keeps its Mana when there is no firing solution. Each enemy can take up to three non-critical hits per cast.

| Tier | Projectiles | Raw damage per hit | DEF penetration |
| --- | ---: | ---: | ---: |
| T1–T2 | 3 | 14 | 0 |
| T3 | 5 | 12 | 2 |

**Strength:** Sustained ranged damage and attack-speed scaling. **Weakness:** Divers, DEF, and interrupted attack uptime.

## Mage - AoE Controller

**Robot name:** Z4P. **Tags:** Artillery, Dominion. **Shape:** Hexagon. **Display scale:** 0.82.

### Basic Attack · Firebolt / Twin Discharge

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Firebolt** | Hurl a firebolt for 100% ATK at an enemy within 3 hexes. | **3 hexes · 0.9 attacks/s · 10% crit**<br>Hit one enemy for 100% ATK and gain 1 Mana. The hit triggers Fiery Cascade on the far side of the target. |
| **Twin Discharge** | Two drones fire at one enemy within 3 hexes, dealing 100% ATK total. | **3 hexes · 0.9 attacks/s · 10% crit**<br>The two beams count as one basic attack for 100% ATK. Roll crit once, gain 1 Mana, and trigger Chain Surge once. |

The Mage launches a fire projectile. Z4P’s two drones aim lightning at the same target. The twin beams represent one basic attack with a three-hex range, one damage roll and one basic-attack Mana gain.

### Passive · Fiery Cascade / Chain Surge

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Fiery Cascade** | Basic attacks splash for 30% ATK in 2 hexes behind the target.<br>**Tier 2** · Splash for 50% ATK across 4 hexes. | Each basic attack spreads fire into 2 adjacent hexes on the far side of the primary target, based on the attack direction. Enemies in those hexes take 30% ATK each. Splash checks DEF separately and cannot crit.<br>**Tier 2** · Damage increases to 50% ATK and the spread covers 4 adjacent far-side hexes. |
| **Chain Surge** | Basic attacks arc lightning for 30% ATK in 2 hexes behind the target.<br>**Tier 2** · Arc for 50% ATK across 4 hexes. | Each basic attack arcs from the primary target into 2 adjacent far-side hexes, based on the attack direction. Enemies in those hexes take 30% ATK each. Each hit checks DEF separately and cannot crit. The arcs end in those hexes.<br>**Tier 2** · Damage increases to 50% ATK and the arcs cover 4 adjacent far-side hexes. |

Fire splash or electrical arcs hit the same far-side cells, oriented by the incoming attack direction. Splash damage is raw damage before DEF and is limited to the indicated cells.

| Tier | Splash damage | Splash cells |
| --- | ---: | --- |
| T1 | 30% ATK | 2 rear-adjacent hexes |
| T2-T3 | 50% ATK | 4 adjacent far-side hexes |

### Super · Glacial Nova / Thunder Pillar

| Ability | Lite (default) | Full |
| --- | --- | --- |
| **Glacial Nova** | **5 Mana · 3 hexes**<br>Blast the target and adjacent enemies for 20 damage and freeze survivors for 1.5s.<br>**Tier 3** · Deal 24 damage, freeze for 2s, and add Ice Shatter and a slowing Frost Field. | **5 Mana · 3-hex cast range**<br>Deal 20 damage in the target hex and its six neighbors. Survivors are **Frozen** for 1.5s and cannot move, attack, or cast. Dominion can extend the freeze up to 2.5s.<br>**Tier 3** · Deal 24 damage and freeze for 2s. **Ice Shatter** deals 7 damage when Frozen ends. **Frost Field** lasts 4s from the cast, reducing attack speed by 30% and movement speed by 50% for unfrozen enemies inside. |
| **Thunder Pillar** | **5 Mana · 3 hexes**<br>Focus both drones on the target for 20 area damage and paralyze survivors for 1.5s.<br>**Tier 3** · Deal 24 damage, paralyze for 2s, and add Aftershock and a slowing Static Field. | **5 Mana · 3-hex cast range**<br>Converge both drones’ beams for one 20-damage hit in the target hex and its six neighbors. Survivors are **Paralyzed** for 1.5s and cannot move, attack, or cast. Dominion can extend paralysis up to 2.5s.<br>**Tier 3** · Deal 24 damage and paralyze for 2s. **Aftershock** deals 7 damage when Paralyzed ends. **Static Field** lasts 4s from the cast, reducing attack speed by 30% and movement speed by 50% for non-paralyzed enemies inside. |

Glacial Nova detonates a freezing blast. Z4P’s drones converge their beams into a lightning pillar. Both cost 5 Mana and affect a seven-hex cluster centered on the target. Nonlethal hits apply Frozen or Paralyzed, with the same immobilization rules and 2.5-second Dominion cap.

| Tier | Initial raw damage | Frozen / Paralyzed | Ice Shatter / Aftershock | Frost Field / Static Field |
| --- | ---: | ---: | ---: | --- |
| T1-T2 | 20 | 1.5 seconds | None | None |
| T3 | 24 | 2 seconds | 7 raw damage when freeze expires | 4 seconds; 30% attack-speed slow and 50% movement-speed slow |

The T3 field slows enemies inside its cells once their immobilization ends. Overlapping fields share the same slow strength. Dominion extends immobilization. Field duration and slow strength are fixed.

**Strength:** Punishes clustered enemies and controls space. **Weakness:** Spread formations and backline divers.

## Notes

- Temporary counters, stacks, shields, and effects are local to a battle and reset when a new battle is created.
- Unit definitions and tier calculations live in `src/engine/classes.ts`; combat behavior and synergy activation live in `src/engine/simulator.ts`.
