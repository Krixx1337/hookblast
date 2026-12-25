# Teach or tune bots

- **Where:** habits in `src/party/bots/habits.ts`, skill by level in `bots/skill.ts`. Taste is
  rolled every match, from the ranges in `bots/temper.ts`.
- **Tune by `--set` and `--try`**, then write down what won. `--set temper.range.low=200`
  moves the least a bot can roll, `.high` the most. `npm run bots -- --help` lists the rest.
- **No range per mode.** A new weapon or mix has to work with whatever they roll. If
  `--full` doesn't say `temper even`, some rolls are too strong or too weak in that mode.
- **Bots may not see more than a player could.** That is why they import `sim/queries`,
  `tuning` and `types`, never `sim` itself.
- **Check that they use it.** A bot that ignores a block, weapon or rule makes the numbers
  mean nothing. The report says how often each weapon is used.
- **Stop when it is good enough to play.** The owner would rather try rough bots today than
  wait an hour for tuned ones.
