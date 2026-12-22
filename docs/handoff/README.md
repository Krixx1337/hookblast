# Hookblast handoff: start here

For any AI or person picking this up cold. State as of 2026-12-22, branch `feat/momentum-room`
(cut from main at 10b0d79). Nothing is pushed and there is no PR. `git log` has the history.

## The goal

Finish a polished single-player browser game: smash into a vault, grab the core, escape the collapse.
The owner asked for a final product, "10x more fun", "unreasonably ambitious", built with sub-agents,
without playtest rounds in between. Make design calls yourself.

**Done means:** a complete heist run (6 vaults, boss), Daily, Rush and Training, playable with keyboard
+ mouse and controller, balanced, reviewed, full build and tests green.

## Read in this order

1. `../heist.md`: the design.
2. `packages/momentum/src/heist-types.ts` and `types.ts`: the contract between areas.
3. The note for your area in this folder: `core`, `levels`, `run`, `render`, `shell`.
4. `../momentum-room.md`: movement and slam rules. Some numbers are stale; the code wins.

## What the owner decided

- Movement, terrain hook and gravity feel like Teeworlds. Reference: `packages/physics/src/character.ts`.
- Camera locked to the character. No smoothing, lead or zoom.
- No blast limit beyond reload time. More chaos, several weapons, each making movement more fun.
- Keyboard + mouse and controller. No mobile work.
- Easy to extend with more modes and weapons. Single-player first.
- Hosting must fit free Cloudflare Workers. The game is static files, no backend.
- **Ask the owner before** pushing, merging, deploying, or deleting the old online game's code.

The plan is for the new game to become `index.html` and the old one to move to `classic.html`.

## Where it stands

It is **not playable**. Nothing below has been played by a person.

| Area | Folder | State |
| --- | --- | --- |
| core | `packages/momentum/src/`, `weapons/` | All rules written, mostly untested. **The 124 older tests fail**: they use the old room constructor. So Teeworlds movement is unproven since the split. Tuning is first guesses. |
| enemies | `packages/momentum/src/enemies/` | Drone, bruiser, crate work behind the new seam. Popper, turret, hunter and warden are placeholder copies. No note; see `enemies/types.ts` and `core.md`. |
| levels | `packages/momentum/src/levels/` | Generator with 43 rooms, boss, rush, training. A few one-tile gaps, slow worst case (120 ms), no committed tests. |
| run | `packages/momentum/src/run/` | Run flow, 30 relics, heat, daily, profile, 21 unlocks. 62 tests pass. Balance unknown, two kill-counting bugs. |
| render | `src/momentum/` drawing, `render/` | Parts written, never seen on screen. `GameRenderer` is still a stub, so the page shows a plain colour. |
| shell | `src/momentum/shell/`, main, input, audio, pages | Input, settings and music done. No menus, HUD, sound effects, saves or final pages. Music isn't connected and nobody has listened to it. |

`packages/momentum` typechecked at 7bac107. The full build and full test suite have not been run
since the heist work started.

## What to do next

1. Core: port the old tests, Teeworlds first. Then the rest of `core.md`.
2. Render: wire up `GameRenderer`, build the gallery page, look at it and iterate.
3. Shell: sound effects, app flow and menus, HUD, saves, pages.
4. Enemies: popper, turret, hunter, warden.
5. Levels: fix the gaps, speed, tests, then play them in the real world. Run: fix the two bugs.
6. Combine and play every screen and mode live, with screenshots.
7. A bot that plays whole runs, to find impossible levels and tune par, collapse, loot and hearts.
8. Independent reviews of the simulation, client, and level design and fun. Fix the findings.
9. Full build and all tests. Then delete this folder.

Steps 1 to 5 can run in parallel, one builder per area. Nobody edits another's area or, without the
coordinator's decision, the contract.

## Rules for working here

- The simulation is deterministic: seeded random only. No `Math.random`, `Date`, `Math.pow`,
  `Math.hypot` or trigonometry in its path. Fixed 60 Hz steps.
- Conventional commits, small, only your own paths. **No Co-Authored-By or AI attribution** in commits
  or PRs.
- `.ai/` is the owner's untracked folder. Don't touch or commit it.
- Talk to the owner in short, plain English with the answer first. Be honest about what is unproven.
- Match the code style: small files, few comments, no dead code. Tests must be able to fail.

## Commands and traps

- Windows, npm workspaces, TypeScript, PixiJS 8, Vite 7, Vitest 3.
- `npx vite --port 5197 --strictPort` serves the game; it is at `/room.html` for now.
- `npm run typecheck:momentum`, `npx tsc -b`, `npx vitest run <path>`.
- `npm run build` also rewrites `public/assets/kenney-new-platformer-pack/spritesheet-tiles-double.json`
  and `src/game/maps/generated/visuals.ts`. If only line endings changed, restore those two files.
- `packages/server/src/MatchRoom.test.ts` fails on main too (3 to 6 tests, it varies). Not ours.
- Port 5198 on the owner's PC may still serve an older build of the test room (commit 60cf079). It
  isn't the new game.
