# Physics work: handoff

Written 2026-12-24. The plan is [physics-plan.md](physics-plan.md); the owner approved all of it and said to build it without stopping for playtests. This says what is done and what is left. Delete this file when the work is finished.

## Where things are

| | Branch | State |
|---|---|---|
| Steps 0-3: scatter and vortex gone, hit fix, Teeworlds grenade, Teeworlds hook, lamps moved | `feat/party-mvp`, code at `fd00e58` | Done. Types and all 798 Party tests passed |
| Step 5, first part: every round carries its own physics | `build/hook`, `6f98627` | Done. 81 bot lines identical before and after |
| Step 4: low gravity twist, "Moon Bounce" | `build/hook`, `c750eed` | **WIP, 5 tests fail** |
| Step 5, second part: an area that changes physics nearby | - | Not started |
| Skill and plan docs | - | Not started |

- `build/hook` is `feat/party-mvp` plus those two commits. It is checked out in `.claude/worktrees/hook`. **Continue there.**
- That folder's `node_modules` is a junction to the main checkout's. Don't run `npm install` there. Remove the junction only with `cmd /c rmdir`, never with a recursive delete.
- Nothing from this work is pushed or deployed.

## Left to do, in order

### 1. Finish Moon Bounce

How it works now: 2 s warning, 6.5 s of light, a "fading" call for the last 1.25 s. The clock is `sim/spells.ts` (`round.spell`, rule `spells`), the numbers are `LOW_GRAVITY` in `sim/tuning.ts`, the look is `render/floaty.ts`. People, grenades, balloons and loose boomerangs get 0.4 of normal gravity. Balls, crates and timber don't.

- **Fix the 5 failing tests**, "gets light for a while" in `sim/mixing.test.ts`. The four that were seen had 115-159 light ticks where the test wants 190. Probably those rounds just end early and the test asks too much. Not confirmed: find out before changing the number.
- **Bots stand about more** with it: Last One Dry 16 -> 22%, Bomb Tag 9 -> 28%, zCatch now 22%. zCatch ties went 3 -> 9%. These are 32-round runs, so repeat with `--full` before tuning.
- **Check how Last One Dry ends** with it: the `tide` share should stay under about 25%.
- **Look at it in a browser.** Nobody has seen or heard it yet. `/party.html?twist=moon` should start it.
- Run the full Party tests, and check that rounds without the twist still play the same: compare the `[code]`s with `6f98627`.

Bots with it, 32 rounds, normal, middle length without -> with: dry 37 -> 38 s, volley 56 -> 49, football 65 -> 67, fuse 23 -> 24, catch 26 -> 34, paint 45 -> 45, cake 41 -> 45, boomerang 18 -> 18. Every round ended.

### 2. Area with low gravity

A building block like the others: whoever is inside gets other physics, and the change is data, so it isn't only for gravity. Suggested by the last builder, not tried:

- `round.areas` built like `geysers`: id, x, y, radius, `change`, from `layout.areas`.
- Applied in `physicsAt(round, spot)`, whose `_spot` is still unused, with the mixed result cached.
- Art: a soap bubble in the `LIGHT` violet, with small bubbles rising.
- Only on the playground map for now, around x 1280, y 774, radius 150.
- Bots have to cope. Add it to `sim/mixing.test.ts`.

### 3. Docs

- `.agents/skills/party-modes/SKILL.md`, short: where physics lives, how to try overrides, any real trap. Load `skill-writing` first if you have it.
- `physics-plan.md`: change the status, and add what turned out different:
  - Short weak steering (24 ticks) is for grenades only. Other knocks keep up to 48.
  - The maps that lost comebacks were Magma's **arch**, Bumper's **mushroom** and Geyser's **basin** and **crater**. The plan names some of them wrongly.
  - Grenades have no line-of-sight check, only lasers do. Nothing leaks today, as the thinnest block is 32 px, but a platform under about 20 px would let hits through (balloons: 24 px).

### 4. Review, then finish

- **Independent review** of `cbb0f35..HEAD` on `build/hook`: the hook, the map changes, physics per round, the twist and the area. None of it has been reviewed. Steps 0-2 were, and the finding that mattered is fixed.
- Look at the moved lamps. Seen in pictures: both Towers layouts, Geyser basin, Magma arch, Pitch. **Not seen:** Geyser crater, Bumper mushroom, volleyball court, Bounce Box.
- Run everything below, then bring `feat/party-mvp` up: `git merge --ff-only build/hook`.
- Give the owner a local build to play. **Ask before pushing, deploying or opening a PR.**

## Known weak spots

- Last One Dry bots stand about in 13% of rounds (160 rounds, hook branch alone; 6% before). Mostly the lower decks of Twin Towers' twins, where a probe found no way across for bots, even with the old hook.
- Coming back from the water in Geyser's basin: 46% before, 38% now, from random jump-and-hook tries.
- Volleyball ties are 11-14%, about as before.
- The Teeworlds reference test uses numbers from a TypeScript port checked against `gamecore.cpp`, not from running the C++.
- `fff36d9` alone fails the twins test. Undo it only together with `fcd7d67`.

## For the owner to judge by playing

1. Grenade fights: satisfying or too chaotic? If too much floor breaks, try a smaller `BLAST.bite`. Don't slow the grenade.
2. Do knockouts take too many hits? `STAGGER.grenade`, which has to stay under the 30-tick reload.
3. Comebacks from off the side with the shorter hook.
4. Throws with and without the wobble boost: `gain: 0` in `FLING` in `sim/tuning.ts`.
5. Being held: shooting whoever holds you no longer frees you.
6. Is low gravity fun? If not, take the twist out and keep the per-round physics.

## Checks

```
npx tsc -b
npx vitest run --dir src/party --maxWorkers=4
npm run bots
npm run bots -- <mode> --full
npm run bots -- <mode> --twist moon
```

- One bot run at a time: it uses 6 cores, and this PC has crashed under load.
- Tune with `--set`, `--try` or `--rules '{"physics":...}'`, never a script of your own.
- To play: `npm run dev`, then `/party.html`.

## Rules

- Read `.agents/skills/party-modes/SKILL.md` first. It has the traps and the owner's taste.
- In sim, bots and render, ask `physicsAt(round, spot)`. Never `round.physics` or the constants.
- Body size and tiles stay 28 and 32 everywhere.
- **Heist and Classic must not change:** nothing outside `src/party`, and nothing in `packages/`.
- Never commit the owner's untracked `.ai/`, `docs/STATUS.md` or `docs/assets/party-directions.png`.
- Conventional commits, small, with no AI attribution or `Co-Authored-By`.
- No new mode or card in the menu or Quick Play without asking. Moon Bounce is a twist, so it needs none.
- Talk to the owner in short, plain English, answer first.
