# Ways to win that mix

Plan of 2026-12-25 for the first point of [scaling-modes.md](scaling-modes.md). Steps 1 and 2 are built. The rest is not agreed with the owner yet.

Temporary file: delete it once every step is done or dropped.

## What is wrong now

Each file in `src/party/sim/events/` runs a thing (the tide, the bomb, the ball), and a round can only have the one of its own event. The ball games also still end the round themselves.

## The parts

| Part | What it does | Today |
|---|---|---|
| **Sides** | Who plays together: everyone alone, or two pairs | done: `teams` in the rules, asked through `sideOf` in `sim/rules.ts` |
| **Things** | Something in the round with its own rules. It says who is out and who scores, never who won | tide, bomb, bubbles, paint, football, volleyball |
| **Goal** | What counts, and when it ends | done but for the ball games: `goal` in the rules, read by `sim/referee.ts` |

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

- **Mixes:** Bomb Tag with rising water, a bomb in Paint Fight.
- **Cards:** next goal wins, a shorter clock, golden splash.

## Steps

Each one is its own branch, leaves the game working, and ends with something new to play. After step 2 the owner plays, and that decides whether 3 and 4 are worth it.

1. **Sides.** Done: `teams` works in every mode, and the Team Up card deals it in Last One Dry and Paint Fight. Bomb Tag and zCatch can have it too, but nobody has judged them as pairs, and zCatch rounds get very short (6 s in the middle).
2. **The referee, for the four modes without a ball.** Done, with Splash Count as the first mode on it. It plays differently from the plan: one solid hit is a splash, not only falling in. Why is in [pacing.md](../pacing.md).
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
