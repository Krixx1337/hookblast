# Pacing

How long rounds, waits and breaks should be in Party, and what we learned getting there. The numbers in use are in the code, and `npm run bots` measures them.

**Where this comes from:** bots, on 2026-12-25. The owner hasn't judged the result by playing yet. Update this once they have.

## The goal

"One more round." A round that ends slightly too soon is better than one that goes on too long.

- Hardly any round goes past 60 s. The bots tool marks a mode where more than one in ten does.
- A Quick Play match takes 4 to 5 minutes.
- Whoever is out gets back in soon, has something to do, or can hurry it along.

## Judging a mode

The middle round hides the problems. Also look at:

1. **Slow rounds:** the last of the three lengths, which one round in ten goes past. zCatch looked fine at 24 s in the middle, but its slow rounds took 65 s.
2. **Waiting:** `wait 15/27s` is the longest anybody sat out, in the middle round and in a slow one. Whoever is out first pays for every second the others take.
3. **What ends the round:** players, water or a clock. In Last One Dry 95% of rounds went on until the water rose, so the water sets the pace there, more than the weapons.
4. **The break:** it comes with every round. 2 s less of it saves about as much as 2 s off every mode.
5. **The surprise cards:** nearly every round after the first has one, so they are the real game. `--mixes` plays them.

## What worked

- **Fewer points to win, with the shorter clock.** Football to 2 goals went from 63 to 39 s. A shorter clock and golden goal alone only got it to 48 s, with 11% ties.
- **Play that speeds up.** Volley rallies that get faster sooner went from 45 to 32 s, and hardly tie.
- **A final instead of a cut.** zCatch frees nobody in its last 15 s. Slow rounds went from 65 to 37 s without ties, where only a shorter clock left them running until it ran out.
- **Earlier water.** 5 s earlier took 3 to 5 s off a round. Much more and the water starts to decide who wins.
- **Hurrying whoever waits alone:** 8 times as fast when they are out for good, 3 times when they may be freed any moment, and back to normal on the very step they are.
- **Next to no waiting.** In Splash Count whoever is hit is back after a second, long enough for the camera to show who did it, and only the count goes on. One solid hit has to be enough for it: with hits that throw, bots save themselves so often that a round had 2 to 3 splashes and one in four was a tie. Now about 23, and 1%.

## What didn't

- **Only cutting the clock.** Rounds end undecided, and a tie in a ball game gives nobody a point. Volley with 45 s and a shorter overtime tied in 28% of rounds.
- **Judging ties by a few rounds.** Football with long hooks tied in 19% of 16 rounds, and in 5% of 128.

## How many points

| | A match | |
|---|---|---|
| 3 | about 5 rounds, 3 min | Somebody's very first match alone: they soon see a winner and a rematch. As the standard, one lucky streak ends it |
| **4** | about 8 rounds, 4.5 min | The standard. Room for match point and a comeback |
| 5 | about 10 rounds, 6 min | Too long as the standard |

Worked out from rounds between equal bots. One much better player ends a match sooner.

## What bots can't say

Whether it is fun, too hectic to follow, or over before you found yourself on the map. Paint Fight has perfect pacing on paper, 30 s and no waiting, and the owner found it boring.

## Before and after, 2026-12-25

A snapshot, so don't tune by it: 96 rounds each between normal bots, without cards. Middle round / slow round, and the share of the time that players sat out.

| | Before | After | Sat out |
|---|---|---|---|
| Last One Dry | 36 / 39 s | 31 / 34 s | 15 → 14% |
| Layer Cake | 41 / 47 s | 38 / 44 s | 15 → 14% |
| Bonk & Freeze | 28 / 38 s | 25 / 32 s | 21 → 19% |
| Boomerang | 18 / 26 s | the same | 24% |
| Sky Volley | 45 / 65 s | 32 / 48 s | – |
| Hook Football | 63 / 68 s | 39 / 53 s | – |
| Bomb Tag | 25 / 31 s | 23 / 28 s | 22 → 20% |
| zCatch | 24 / 65 s | 25 / 37 s | 35 → 35% |
| Paint Fight | 30 / 30 s | the same | – |

**Still weak:** in zCatch players spend a third of their time in a bubble, with nothing to do. On a couch they can only watch.
