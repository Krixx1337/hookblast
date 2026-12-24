# Random bot temperaments plan

**Temporary file:** delete it once this is built or dropped.

Agreed with the owner on 2026-12-24. Nothing here is built yet.

## The idea

Bots keep their names and looks, but lose their fixed characters. Each match, every bot rolls a new temperament and keeps it until the match ends.

- **Why:** variety. A rematch with the same rules should still feel different, and no name should always be the strong one.
- **Why not random from moment to moment:** that looks like a broken bot that keeps changing its mind. The roll is random, what follows from it is consistent, so you can notice "Zest is out for blood today" and react.
- **Difficulty stays as it is.** `skill.ts` says how *well* a bot plays, the temperament says *how* it plays. A roll never touches skill.

## What gets rolled

The same traits as in `bots/personalities/` now, each evenly between the lowest and highest value a bot has today. So every single value has already been played with, only the combinations are new.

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
| `likes.slash` | 0.7 | 1.7 |
| `likes.parry` | 0.6 | 1.7 |
| `likes.curve` | 0.3 | 1.7 |
| `likes.orbit` | 0.6 | 1.7 |

`likes.throw` stays 1.

**Who it goes after** is one pick out of today's four: whoever is winning, whoever is near or in the air, whoever stands on breakable floor, or whoever is wobbliest.

## Steps

- [ ] `bots/temper.ts`: the ranges, the four ways to pick a target, and `temperOf(seed)`, which rolls one. **Removes** `bots/personalities/`.
- [ ] The match rolls one number per bot contestant and hands it over in the `Driver`. Seats change between rounds, so it belongs to the contestant, not the seat. Without a number (tests, bot runs), it comes from the round's seed and the seat.
- [ ] `createMind` uses it. It must be the same in a replay: no `Math.random`.
- [ ] `npm run bots` rolls new ones every round, so its numbers cover the whole range. Wins per name mean nothing then. Show wins for the low and high half of each trait instead, which finds rolls that are too weak or too strong.
- [ ] `--set` and `--try` work on the ranges (`temper.range`), instead of on names (`pip.range`).
- [ ] Update what still promises a character: the table in `docs/party-plan.md`, the `party-modes` skill and `habits.ts`. Most taunts describe a character ("Floors are overrated"), so share one pool and pick by what the bot goes after.
- [ ] The imitation players in `bots/people.ts` keep their fixed style. They are for measuring.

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

## Not now

- Temperaments per mode, weapon or mix.
- Showing the temperament on screen. If nobody notices the difference while playing, make the ranges wider first.
- Changing mood during a match.
