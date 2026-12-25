# Ways to win that mix

Plan of 2026-12-25 for the first point of [scaling-modes.md](scaling-modes.md). Not built, and not agreed with the owner yet.

Temporary file: delete it once every step is done or dropped.

## What is wrong now

Each file in `src/party/sim/events/` does three jobs at once: it runs a thing (the tide, the bomb, the ball), it decides who is out or scores, and it ends the round. So none of the three can be used without the others.

`teams` shows it best. Weapons and hooks know partners, but the end of a round doesn't. With `--rules '{"teams":true}'`, 32 rounds each: Last One Dry on the raft ends without one winning pair in 97%, Bomb Tag in 100%, Paint Fight in 94%.

## The parts

| Part | What it does | Today |
|---|---|---|
| **Sides** | Who plays together: everyone alone, or two pairs | `teams`, but the ends of rounds, the screen and seating go by event |
| **Things** | Something in the round with its own rules. It says who is out and who scores, never who won | tide, bomb, bubbles, paint, football, volleyball |
| **Goal** | What counts, and when it ends | spread over all seven files |

One **referee** reads the goal after everything has moved, and is the only one that ends a round. A goal is settings in `Rules`, so recipes and cards can change it:

- **counts:** nothing, goals, splashes (knocking a rival in), rivals held, paint
- **ends when:** one side is left, a side has so many points, or time is up. Any of them, whichever comes first
- **level when time is up:** a shared win, or play on for at most so many seconds

| Mode | Things | Counts | Ends when |
|---|---|---|---|
| Last One Dry | tide | nothing | one side left |
| Bomb Tag | bomb | nothing | one side left |
| zCatch | bubbles | rivals held | one side left, or 45 s |
| Paint Fight | paint | paint | 30 s |
| Hook Football | football | goals | 2 goals or 45 s, then 15 s golden goal |
| Sky Volley | volleyball | goals | 3 points or 45 s, then overtime |

All six fit, and the playground has no goal. The numbers stay in `tuning.ts`.

## What it opens up

- **In teams:** Last One Dry, Bomb Tag, zCatch, Paint Fight.
- **Splash count, a new mode:** nobody goes out, and knocking rivals in gives points until time is up. No waiting at all, where zCatch players now sit out 35% of the time.
- **Mixes:** Bomb Tag with rising water, a bomb in Paint Fight.
- **Cards:** next goal wins, a shorter clock, golden splash.

## Steps

Each one is its own branch, leaves the game working, and ends with something new to play. After step 2 the owner plays, and that decides whether 3 and 4 are worth it.

1. **Sides.** One place says who is on which side. "One left" becomes "one side left", and winners are whole sides. The screen, seating and headlines ask the rules for teams, not the event (`isTeamEvent`). Bots need a look: with a partner alive they should still go for rivals only, and use the bomb on them.
   *To play:* Last One Dry and Paint Fight two against two.
2. **The referee, for the four modes without a ball.** Going out is written twice now, in `dry.ts` and `fuse.ts`, with small differences: make it one. The clock and score on screen show what the goal says, not which mode it is.
   *To play:* splash count.
3. **Things as a list.** Tide, bomb and paint can be switched on in any mode. `problemWith` refuses what can't work, such as two balls.
   *To play:* Bomb Tag with rising water.
4. **The ball games.** Only their score, clock and golden goal move to the referee. How each ball flies stays its own.
   *To play:* a "next goal wins" card.

## How to know nothing broke

- The `[code]` of all nine modes in `npm run bots` stays the same after every step (12 s). If one has to change, say why, and compare 96 rounds before and after.
- Each new part gets a case in `mixing.test.ts`: every thing with every goal, for a few seconds. Not every mix on every map, or the tests get too slow.
- `npm run test:party` once at the end of a step.

## Leave alone

- **How the two balls fly.** They feel different on purpose.
- **`EventId`.** It stays as the name of a mode, as saved ratings, words and icons use it.
- **More than two sides of players in teams,** and more than four players. Nothing asks for it.
- **Rules as free scripts.** A short list of settings can be checked and tested, and bots can understand it.

## Risks

- **Bots play a new goal badly.** They know the bomb, paint and balls by what is in the round, which helps. Splash count needs them to value a knockout over staying safe. Check that before judging the mode.
- **Order inside a tick.** The modes count their clock at different moments. The codes show it if one moves.
- **It works but isn't fun.** More combinations aren't more fun by themselves. That is why each step ends in something to play.
