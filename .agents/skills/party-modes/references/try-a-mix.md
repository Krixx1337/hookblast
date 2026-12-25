# Try a mix, and judge it

```
npm run bots -- <event>@<arena> --rules '<rules as JSON>'
npm run bots -- dry@grove --rules '{"loadout":["boomerang"],"endless":true,"strike":"out","crates":false}'
npm run bots -- dry --rules '{"loadout":["hammer","laser",{"weapon":"grenade","mod":"quick"}],"deal":"each"}'
npm run bots -- dry --rules '{"physics":{"move":{"gravity":900}}}'
npm run bots -- dry --mixes
npm run bots -- --help
```

`--mixes` plays every surprise card of a mode, or of `all`, worst first.

## Writing the rules

- `loadout` and `crates.pool` are both a `Pool`: weapons, and kits such as
  `{"weapon":"hammer","mod":"freeze","weight":0.25}`, weight 1 if left out. Either one
  replaces the whole list. `"deal":"each"` gives everyone their own.
- `crates` and `freeze` change field by field: `"crates":{"most":3}` keeps the rest
  of the mode's own. `"crates":false` turns crates off.

## Reading the report

`ok`, `look` or `BROKEN`, with the reasons below it. The limits for length, ties,
tide, seats and standing about are in `src/party/bots/check/verdict.ts`. The quick run is to
sift and to tune by. Run `--full` once at the end, before you trust ties, seats or
`temper even`: 19% ties in 16 rounds turned out to be 5% in 128.

What it can't tell you by itself:

- **Slow rounds and waiting.** A good middle length hides them. See
  [pacing.md](../../../../docs/pacing.md).
- **What the mode is about.** Splashes should come mostly from that. A boomerang mode
  where most people just fall in is really another mode.
- **Whether the bots play it at all.** They only know what they were taught, and
  waste grenades on people when `hurt` is off. Check first how often each weapon is used.
  If they ignore a piece, the numbers mean nothing: see [bots.md](bots.md).
- **Whether a weapon out of a crate wins too much.** `wins by weapon dealt` only knows what
  players started with. 32 rounds only flag the worst there, so look at the numbers, or use `--full`.
- **Length of `<event>@<arena>`.** It is judged by its event, so ignore a `look` for
  length there. With `"strike":"out"`, 16–32 s in the middle is right.
- **`playground`** never ends on purpose. Compare its 150 s reports by play code.
- In the `a round` line, `crate` counts dropping and landing, so halve it, `hook` counts every throw, also ones at the ceiling, and
  `hit` counts hitting yourself. `out by blast` is a hit by any weapon.

Bad numbers after a round or two of changes: drop the mix and say so. Most mixes
pass, so of those pick the one you can explain in a sentence that fits no other
card in the menu.

## Playing it by hand

In dev builds only: `/party.html?play=catch&map=range&seed=7&rules={"loadout":["grenade"]}`.
`map`, `seed` and `rules` can be left out. If it shows the menu, the console says why.

To feel out a weapon, `?play=playground`: every kit on the number keys. A dummy
is steady again after 2 s of standing still, so wait for that to feel a first hit.
With `&map=pitch` or `&map=court` it has the ball of that game, with no clock or score.

## Traps

- **`dry` is better with water.** On a map without it (`dome`, `pitch`, `court`, …)
  nobody can fall in until the tide comes up from below, and that ends the round.
- **Only cutting a clock makes ties.** Lower the points to win, speed play up or
  add a final as well.
- **`teams` works in every mode, but not without testing.** The last pair or the
  best pair wins, partner included. Ask `sideOf`, `sidesOf` and `winnersWith` in
  `rules.ts` who belongs together, never the seat or the event.
- **Nobody goes out for good?** Then `goal` needs `seconds` or `points`, and `regrow` keeps
  the floor from running out. `golden` seconds settle most ties.
  `away` is how many ticks they are gone after falling in.
- **`strike: 'catch'` only does something in zCatch.** Elsewhere nobody judges
  catches, so solid hits do nothing. `'out'` works everywhere.
- **`hurt: false` only stops hits.** Hooks, blasting yourself and
  breaking floor still work.
- **Football, zCatch and Paint Fight start with `crates: false`.** A mix that
  sets any crate field turns them on.
- **Only grenades, bomb boomerangs and orbs paint by themselves**, so other weapons in Paint Fight
  cost ground unless they pop somebody, smash ice or throw hard.
- **Ball events need their own kind of court.** On the raft, volley ends in
  seconds or in a tie when the clock runs out.
