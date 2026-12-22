# Handoff: run (`packages/momentum/src/run/`)

## Done
- `createRun` (`create-run.ts` wires the real world and levels, `run.ts` is the flow), grades, heat 0-5,
  30 relics, 12 named combos, offers, daily, share card, profile, 21 unlocks, 3 cosmetics lists.
- Exports are in `run/index.ts`.

## Not done
- `packages/momentum/src/index.ts` has no `export * from './run'` yet. Add it once the package typechecks.

## Known bugs
- `killsBySource` (run.ts `step`) counts crates, while `stats.kills` doesn't. Skip `event.kind === 'crate'`.
- A thrown body that dies on a wall has source `terrain`, so it doesn't count for the "25 kills with
  thrown bodies" unlock. Likely fix: count `terrain` without `event.weapon` as `throw`. Check in core first.

## Next step
1. Fix both bugs, with tests. 2. Add the export line. 3. Check the goals against real levels: chain goals
   (vault 8, boss 5, rush 20) against enemy counts, prices against loot from a skilled player.

## Verified
- 62 tests pass on 2026-12-22, including the real World and levels: seven levels stepped 120 ticks each,
  then ended by the test; rush and training started; a daily replayed identically for 900 ticks.
- A crude bot on 12 real first vaults: one escaped (257 loot in 101 s), some died, others got stuck.
- Not verified: a whole run won by real play, balance, relic effects in the simulation (tests check `Mods` only).

## Contract changes wanted (heist-types.ts)
- None needed to work. `createRun` returns `Run`, which extends `HeistRun` with `health`, `maxHealth`,
  `killsBySource`, `seenRelics`, `scoreMultiplier`, and relics with `cursed`, `stackable`, `hearts`.
  The draft screen needs `run.health`: `world.state.health` is stale after buying a heart.
- Rubber Rounds: bouncing grenades may ruin rocket jumps. Suggest core lets them blow on first touch near the player.

## Decisions
- Grades: S all three goals (par, no hits, chain), A par, B another goal, C none. Rush: surviving replaces par.
- `score` includes the heat multiplier; `wallet` doesn't. Score is banked when a level ends, not live.
- Prices: reroll 75, +75 per use across the run; heart 150 + 30 per depth, double from heat 3; skipping pays 100.
- Offers come from a weighted shuffle of all relics, filtered afterwards, so owning something barely
  changes a daily's offers. At most one cursed relic per draft while others are left.
- Dailies use `dailyOptions(key)`: every relic is in the pool, unlocked or not. Pass `recordRun` the start day's key.
- Call `recordRun` once per run, also when abandoned. A run without input changes nothing.
- Colours avoid red, yellow and cream, which have meanings in the game.
