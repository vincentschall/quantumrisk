# Balance

Why the rule values are what they are, and the evidence behind them. The values themselves live in
`RULEBOOK.md` and `src/engine/config.ts`.

**Method:** heuristic bots play the full rules in the TypeScript engine (`npm run sim`), with at
least 4,000 games per configuration. A game counts as a timeout after 30 rounds.
- **greedy:** attacks whenever it can win and commits everything.
- **turtle:** defends first and attacks rarely.
- **quantum:** greedy, plus it splits.
- **qturtle:** turtle, plus it splits.

The bots are simple and aggressive, so treat the numbers as relative comparisons between rule
variants, not exact human timings. Fair win rates are 50% (2 players), 33% (3) and 25% (4).

## Current rules at a glance

| | Seat win % | Missions: median rounds (p10–p90) | Domination: median rounds (p10–p90) | Timeouts |
|---|---|---|---|---|
| 2p | 52 / 48 | 5 (3–10) | 8 (5–12) | 0% |
| 3p | 35 / 34 / 31 | 5 (2–10) | 9 (5–15) | 0% |
| 4p | 25 / 27 / 24 / 24 | 5 (2–10) | 10 (6–16) | 0% |

**Missions fit the 30-minute target:** an average of 6 rounds × 4 players is 24 turns, about
25–30 minutes at about 1 minute per turn. Domination is the long mode, at 40+ minutes.

## Cluster bonuses

Risk's continent bonuses follow **bonus ≈ 0.85 × (sectors + entry sectors) / 2**, accurate to within
about 1 across all six continents. The cluster bonuses follow the same pattern:

| Cluster | Sectors | Entry sectors | Formula | Bonus |
|---|---|---|---|---|
| CPU | 6 | 3 | 3.8 | +4 |
| GPU | 5 | 2 | 3.0 | +3 |
| RAM | 5 | 2 | 3.0 | +3 |
| SSD | 4 | 1 | 2.1 | +2 |
| Power | 4 | 3 | 3.0 | +3 |

## Income and cards

Base income is `max(3, sectors ÷ 3)`, which is **almost always 3**: you need 12 sectors to get 4. The
economy runs on cluster bonuses (+2 to +4) and card sets:
- A set is worth +4 or +6, plus +2 for every owned sector shown on its cards.
- So a set gives up to +12 troops and a Quantum card.

**Fixed set values, no escalation.** Classic escalation (4, 6, 8, 10, 12, 15, …) didn't shorten
games, because there were no stalemates to break. It only added big late-game swings:

| | Median rounds (fixed) | Median rounds (escalating) | Biggest set per game, avg (escalating) |
|---|---|---|---|
| 3p missions / domination | 5 / 9 | 5 / 9 | 7 / 19 troops |
| 4p missions / domination | 5 / 10 | 5 / 10 | 10 / 29 troops |

## Starting deal

Random dealing rarely hands someone a complete cluster before turn 1 (200,000 simulated deals):
3.2% with 2 players, 4.7% with 3 and 1.2% with 4, almost always the SSD or Power. That's
acceptable.

## Seat compensation and the Expansion mission

Seat win rates (missions, greedy bots):

| Variant | 2p | 3p | 4p |
|---|---|---|---|
| **Current:** seat bonus 2p +0/+2, 3p +0/+1/+2, 4p none | **52 / 48** | **35 / 34 / 31** | **25 / 27 / 24 / 24** |
| No seat bonus | 61 / 39 | 37 / 34 / 30 | 25 / 27 / 24 / 24 |
| No seat bonus, no attacks in round 1 | 62 / 38 | 36 / 34 / 30 | 26 / 24 / 24 / 25 |
| Seat bonus +0 / +2 / +4 / +6 | 52 / 48 | 32 / 33 / 35 | 19 / 21 / 27 / 33 |

**Expansion needs 18 / 16 / 14 sectors** (2 / 3 / 4 players). Players start with 8 sectors in 2- and
3-player games, so a flat target of 14 was too easy:
- 2-player games lasted a median of 4 rounds instead of 5, and 10% ended in round 1.
- Together with no seat bonus, the first player won 68% of 2-player games.

## Combat

- **Taking a sector with D defenders costs exactly D troops,** or D + 1 on a Stronghold. Add 1 per
  sector left behind when you chain attacks. A stack of 12 can blitz through about 5 one-troop
  sectors, which is comparable to Risk.
- **Strongholds:** when an attack fails, the defender loses N − 2 instead of N − 1. That way a
  Stronghold can never be emptied by a failed attack (N ≤ D + 1 means at most D − 1 losses).
- **Probe rule:** an attack on a sector holding a quantum branch must commit at least the stack's
  size.
  - Without it, a minimum attack of 2 into a defended sector would reveal any stack for a net cost of
    about 1 troop (attacker −2, defender −1).
  - The bots never probe on purpose, because their all-in attacks always meet the minimum anyway.
    So this rule is untested by simulation.
- **Minimum attack 2:** a sector with 3 troops can attack. Two attackers only ever beat a single
  troop outside a Stronghold, so the change is small. Compared with a minimum of 3 (missions, greedy
  bots, 20,000 games each):

  | Minimum attack | Average rounds (2p / 3p / 4p) | Seat win % (4p) |
  |---|---|---|
  | **2 (current)** | 5.9 / 5.6 / 5.9 | 27 / 26 / 24 / 24 |
  | 3 | 6.0 / 6.0 / 6.4 | 27 / 26 / 24 / 24 |

  The cost is more very quick wins: with 3 or 4 players, 10% of missions games end by round 2.

## Forced Measurement before placing troops

The card can be played in Reinforce, so troops can be placed knowing the result. To value the timing,
`src/sim/forcedTiming.ts` takes positions from bot games in which a player holds the card next to an
enemy stack, and plays both orders out many times (measured with a minimum attack of 3):

| Mode | Positions | Win chance: place first | Win chance: measure first | Gain (points) |
|---|---|---|---|---|
| 2p missions | 151 | 35.0% | 36.1% | +1.1 ± 0.3 |
| 2p domination | 100 | 45.0% | 45.8% | +0.8 ± 0.3 |
| 4p missions | 115 | 33.2% | 33.6% | +0.4 ± 0.5 |

- It helps the attacker a little and doesn't change game length or seat win rates.
- The bots win no more often with the card than without it, at either timing. Measuring also turns
  the enemy's superposed troops into usable ones.

## Superposition

Win rates of a bot that splits against an otherwise identical bot that doesn't (rotated seats):

| Line-up | **Split in Fortify, 1/turn (current)** | Split in Fortify, unlimited | Split in Quantum phase |
|---|---|---|---|
| 2p quantum vs greedy | 49% | 49% | 45% |
| 4p quantum vs 3× greedy | 26% | 26% | 24% |
| 2p qturtle vs turtle | 48 / 45 | 49 / 45 | 43 / 45 |
| 4p 2× qturtle vs 2× turtle | 26 / 20 | 26 / 20 | 21 / 21 |
| Timeouts, 2p qturtle vs turtle | 6% | 6% | 12% |

- **Splitting in Fortify** turns superposition into a real edge. You superpose troops that would
  otherwise sit idle, and defensive games stall half as often as when splitting before attacking.
- **Splitting before attacking** costs tempo and is a net disadvantage.
- **One split per turn** plays the same as unlimited. It keeps the Extra Split card meaningful.

## Open questions for human playtests

- How strong is superposition when players bluff and probe deliberately? The bots barely do either.
- Does the probe rule (commit ≥ stack size) feel right?
- How long do turns take for humans? This decides whether 4-player Missions really fits 30 minutes.
