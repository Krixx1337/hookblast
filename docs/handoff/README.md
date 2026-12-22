# Heist build: where it stands

Design: `../heist.md`. Contract: `packages/momentum/src/heist-types.ts`. One note per area in this folder.
Delete this folder when the game is finished.

**Finish condition:** a complete heist run (6 vaults, boss), Daily, Rush and Training, playable with
keyboard + mouse and controller, balanced, reviewed, full build and tests green.

**Areas** (one builder each, nobody edits another's):
core `packages/momentum/src/` + `weapons/` · enemies `enemies/` · levels `levels/` · run `run/` ·
render `src/momentum/` drawing + `render/` · shell `src/momentum/shell/`, main, input, audio, HUD, pages

**Order of work**
1. Finish the five started areas from their notes.
2. Enemies (not started): popper, turret, hunter, warden. Needs core's enemy seam committed first.
3. Combine and play it live, with screenshots of every screen.
4. A bot that plays whole runs, to find impossible levels and tune par, collapse, loot and hearts.
5. Independent reviews: simulation, client, fun and level design. Fix the findings.
6. Full `npm run build` (restore the two generated files if only line endings changed) and all tests.
   `packages/server/src/MatchRoom.test.ts` already failed before this work.

**Decided:** movement, hook and gravity stay Teeworlds; camera locked; no mobile; the old online game
moves to `classic.html` and is not deleted without the owner's OK; no push or merge without it either.
