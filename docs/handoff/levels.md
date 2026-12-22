# Handoff: levels

Area: `packages/momentum/src/levels/`. It typechecks. No tests are committed yet.

## Done
- `generateVault`, `createBossLevel`, `createRushLevel`, `createTrainingLevel`, `validateLevel`, exported from `levels/index.ts` and the package index.
- 43 handmade rooms in `chunks/`, including set-piece cores for depth 2 (Crucible) and depth 5 (Reactor).
- Content by depth, weapon hints without repeats per run seed, hearts, gem lines, lasers, turrets, reinforcements.

## Verified
- Validator on 60 seeds x 6 depths, heat 0-5: every vault generated. Only the one-tile gaps below failed.
- Boss (2 seeds), rush (1 seed) and training: no problems reported.
- Looked at renders of about 24 vaults plus boss, rush and training. Depth 1 was never looked at, and nothing was re-rendered after the last fixes.

## Known bugs
- One-tile gaps: 48 tiles over 360 vaults, first seen at depth 1, seed 388032, tiles 56-58,45. Cause not found. Likely a thin `=` with something solid right under it (porch in `carve.ts`, or masonry). Turning such a `=` into `#` before `toTiles` should fix it.
- Too slow: 23 ms average, 120 ms worst (target: well under 50). Time goes to `RouteMap` and `jumpReach`. Rejected layouts are the likely cost: check route length before `addRungs`, and build fewer grids there.

## Not started
- `levels.test.ts`: 300+ seeds x 6 depths, same seed gives the same level, the validator catches broken levels, every weapon hint differs within a run.
- Playing any level in the real `World`. Nothing here has been played, by a bot or a person.
- Final contact sheet (6 depths x 3 seeds, boss, rush, training).
- Tuning: `parSeconds` (now about 30-48 s) is a guess. Rush is a bit sparse low down. Boss stretch is one of three long halls.

## Next step
Fix the gaps, then speed, then write the tests, then render many seeds and critique them again.

## Design choices
- One art character is 2x2 tiles, so art can't make one-tile snags. `=` and `-` are half-height.
- Cells are 14x10 characters, one wall character apart. Bigger rooms fill in the wall between. Doorways are flush with the floor.
- Routes move a 3x3 tile box. `jumpReach` proves a double jump alone gets in and out; `addRungs` adds ledges until it does. Hook and weapons are only ever faster.
- `swap` in `vault.ts` replaces tiles a depth hasn't introduced, so one room works at many depths.
- Validator limits differ by kind: training allows climbs above a double jump, and its way out only has to be 5% shorter, not 20%.
- Turret position is 16 px off the wall surface (`TURRET_OFFSET`). `BODY_ROOM` in `placer.ts` guesses the new bodies' sizes: check both against `enemies/`.

## Contract changes wanted
None.

## Scratch tools
`C:/Users/User/AppData/Local/Temp/claude/s/702003820255/scratchpad/levels/`, may be cleared: `render.mts` (level to PNG), `v.mts <depth> <seed> <count>` (sheet), `check.mts <seeds>` (validator and timing). Run with `npx tsx`.
