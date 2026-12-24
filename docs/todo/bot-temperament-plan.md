# Random bot temperaments plan

**Temporary file:** delete it once this is built or dropped.

Agreed with the owner on 2026-12-24. Built the same day, see [What came out](#what-came-out). Still open: watching two matches in the browser.

## The idea

Bots keep their names and looks, but lose their fixed characters. Each match, every bot rolls a new temperament and keeps it until the match ends.

- **Why:** variety. A rematch with the same rules should still feel different, and no name should always be the strong one.
- **Why not random from moment to moment:** that looks like a broken bot that keeps changing its mind. The roll is random, what follows from it is consistent, so you can notice "Zest is out for blood today" and react.
- **Difficulty stays as it is.** `skill.ts` says how *well* a bot plays, the temperament says *how* it plays. A roll never touches skill.

## What gets rolled

The same traits as in `bots/personalities/` before, each evenly between the lowest and highest value a bot has today. So every single value has already been played with, only the combinations are new.

| Trait | From | To |
|---|---|---|
| `range`: distance it likes to fight from | 130 | 400 |
| `drive`: how hard it closes in | 1 | 2.8 |
| `caution`: pull of safe ground | 0.35 | 1 |
| `crates`: pull of crates | 0.15 | 0.7 |
| `grabs`: how often it hooks people | 0.1 | 1 |
| `floorShots`: shots meant for the floor | 0 | 1 |
| `rest`: pause between shots | 0.75 | 1.2 |
| `blasts`: blast jumps | 0.1 | 1 |
| `slash` | 0.7 | 1.7 |
| `parry` | 0.6 | 1.7 |
| `curve` | 0.3 | 1.7 |
| `orbit` | 0.6 | 1.7 |

`likes.throw` stays 1.

**Who it goes after** is one pick out of today's four: whoever is winning, whoever is near or in the air, whoever stands on breakable floor, or whoever is wobbliest.

## Steps

- [x] `bots/temper.ts`: the ranges, the four ways to pick a target, and `temperOf(seed)`, which rolls one. **Removes** `bots/personalities/`.
- [x] The match rolls one number per bot contestant and hands it over in the `Driver`. Seats change between rounds, so it belongs to the contestant, not the seat. Without a number (tests, bot runs), it comes from the round's seed and the seat.
- [x] `createMind` uses it. It must be the same in a replay: no `Math.random`.
- [x] `npm run bots` rolls new ones every round, so its numbers cover the whole range. Wins per name mean nothing then. Show wins for the low and high half of each trait instead, which finds rolls that are too weak or too strong.
- [x] `--set` and `--try` work on the ranges (`temper.range`), instead of on names (`pip.range`).
- [x] Update what still promises a character: the table in `docs/party-plan.md`, the `party-modes` skill and `habits.ts`. Most taunts describe a character ("Floors are overrated"), so share one pool and pick by what the bot goes after.
- [x] The imitation players in `bots/people.ts` keep their fixed style. They are for measuring.

## When it is good

- Same seed, same temperament, same round. Another match gives other temperaments, and a bot keeps its own when the seats change.
- No mode turns BROKEN, and nothing that was "ok" becomes "look" without a reason written down.
- No half of any trait wins more than 35% or less than 15% of its rounds over all plain modes (a fair share is 25%). If one does, narrow its range. Don't tune per mode.
- Two matches in a row, watched in the browser, look different.

## Expect

- **Every `[code]` changes once.** That is the point of it, so check lengths, ties and tide against today's numbers and write down the new codes.
- **Some tests lean on a certain bot winning or behaving a certain way.** Find out what they were meant to prove. Don't just swap the seed.

## When

After the review of step 3a in [architecture-plan.md](architecture-plan.md), before 3b. The new codes are then the baseline for modifiers.

## What came out

`npm run bots`, 32 rounds, normal. Before is 6a6c5c8. Lengths are 10/50/90%, tide is its share of everybody who went out.

| Mode | Before | | | | After | | | |
|---|---|---|---|---|---|---|---|---|
| | length | ties | tide | code | length | ties | tide | code |
| dry | look 30/38/40s | 3% | 28% | 02a48e2c | look 23/36/40s | 3% | 23% | b3d88131 |
| cake | ok 30/41/47s | 0% | 10% | 956b8d87 | look 30/42/47s | 3% | 7% | 6b22ae19 |
| bonk | look 17/30/37s | 0% | 8% | d3f04f69 | look 16/30/39s | 9% | 10% | dc279e23 |
| boomerang | ok 12/18/27s | 0% | 0% | 2d7a3117 | ok 12/22/27s | 0% | 1% | 554a37fb |
| volley | ok 42/56/73s | 9% | – | e0e4d69f | ok 34/53/64s | 9% | – | 4598df3a |
| football | ok 43/65/68s | 6% | – | 43ae020b | ok 43/65/68s | 6% | – | 43ae020b |
| fuse | look 17/24/27s | 0% | 0% | e24ae6f4 | look 18/24/28s | 0% | 0% | 7281d057 |
| catch | ok 10/26/51s | 3% | – | 0a26187f | ok 13/25/71s | 0% | – | fe5b3f33 |
| paint | ok 30/30/30s | 6% | – | 2d980f5e | ok 30/30/30s | 3% | – | 99dc26c4 |

- **Cake went from "ok" to "look":** somebody stood about in 19% of the rounds, it was 3% (over 160 rounds 4% before). Bots that press on hard (`drive`) hold their favourite distance to somebody who does not move either, and go on shooting from there. With `drive` 1 for everybody it is under 6%, with 1.6 it is 8%, with 2.2 and up 12%. Pip had that drive too, but it was one of four. Dry and Bomb Tag had this all along. Left alone: it is no win or length problem, and a smaller range would cost variety in every mode.
- **Football kept its code:** its brain never looked at a character and does not look at a temper, so bots play it the same every match.
- **Wins by temper**, all nine modes, 160 rounds each, low/high half in %. A win shared by a team or in a tie counts as a part of one, so 25% is fair everywhere. No range had to be narrowed.

| range | drive | caution | crates | grabs | floorShots | rest | blasts | slash | parry | curve | orbit |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 25/25 | 26/24 | 25/25 | 26/24 | 24/26 | 25/25 | 26/24 | 24/26 | 25/25 | 25/25 | 24/26 | 24/26 |

After the leader 26, near 25, floor 26, wobbly 23.

## Not now

- Temperaments per mode, weapon or mix.
- Showing the temperament on screen. If nobody notices the difference while playing, make the ranges wider first.
- Changing mood during a match.
