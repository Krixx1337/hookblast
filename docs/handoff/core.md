# Core simulation: handoff

## State
`World(level, options)` is the heist world, split into parts under `packages/momentum/src`. It typechecks; the 8 old test files fail (124 tests) until ported.
**Only tile collision has been tested.** Everything else has had one 20 s random-input smoke run, no more.

- Written, untested: tiles (brittle, safe, TNT, spikes, bouncers), hearts, second winds, pickups, loot, core, escape, collapse, Overdrive, guide, alarm, rush, boss, lasers, bolts, all Mods, weapon 5 `blink`.
- Written, no biting test yet: review findings (a) air-jump clamp removed, slams ignore `airJumpLift`; (b) knock-on credit follows the faster body along the normal.
- Stubs: `enemies/popper|turret|hunter` copy the drone, `warden` copies the bruiser. The ENEMIES builder replaces them.

## Not started
- **Old tests don't work yet**: combat, movement, preview, crossing, teeworlds, soak, room and weapons tests still use the old room constructor and removed helpers. Port them to `flat`/`drawn`/`createWorld` in `test-support.ts` (positions through `on()`, blocks on the 32 px grid). Teeworlds first: movement is unproven after the split.
- Finding (c) shotgun kick and 5-10 degree aim steps; (d) the listed extra tests; a tap-fire no-climb test for blink.
- Soak test, performance measurement, `docs/momentum-room.md` numbers.
- Delete `room.ts` and its export once nobody in `src/momentum` uses it.

## Known gaps
- Escape pace uses route length only, not `parSeconds`. All collapse, loot, rush and blink numbers are first guesses.
- The collapse can catch the player where nothing is left to hook; only the throw and a 0.7 s pause help.

## Enemy seam (`enemies/types.ts`)
- One `EnemyDefinition` per kind, listed in `enemies/index.ts`: stats, `step`, and optional `smashes`, `hitWall`, `touched`, `unstoppable`, `slammed`, `died`.
- `EnemyContext`: sight, tile queries, `pathToPlayer`, `fireBolt`, `explode`, `breakTiles`, `spawn`, `hurtPlayer`, `destroy`, `random`, `reaction`, `playerProtected`, `emit`.
- Definitions are shared: per-body numbers go in `body.memory`. `FIXED` mass never moves. Turrets get `body.normal`.
- `died` runs for every death. `explode` is always delayed by at least a tick, so chains can't recurse.

## Decisions not obvious from the code
- `TileGrid` extends `RectCollisionWorld` and overrides only the queries, so moves are the same code as Teeworlds'.
- `Demolition.ram` clears the way before the normal move, so a slam never touches the wall. It needs 250 px/s into the wall.
- Tiles are only ever removed; that is what keeps bodies out of solids.
- The blink disc is a player-sized box, so its position always fits the player. Reload restarts on the teleport.
- Bouncing grenades explode on every contact, not only the last, or the relic would ruin grenade jumps. Only the first blast pushes the player.
- Training never takes the last heart, and its collapse runs at 60%.
- Outside the grid is steel, so falling out and respawning are gone.

## Contract changes wanted
None. The comment on `shellBounces` should say it explodes on each bounce.

## Next step
Port the Teeworlds and movement tests, then combat and weapons, then test each new system with small `drawn` maps.
