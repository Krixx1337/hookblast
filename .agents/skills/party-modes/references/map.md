# Add or change a map

Read [map-design-lessons.md](../../../../docs/map-design-lessons.md) first, for the shapes. Its
`solidRect`, `fallDeathY`, 2×2 minimum and `compile:maps` are only for Classic.

A new one goes in `ArenaId` in `sim/types.ts`, `sim/arenas/<id>.ts` and its index,
`render/arenas/index.ts` (a look, or borrow one), and `ARENAS` in `shell/words.ts`. Give
it `alone: true` if it is only for its own recipe, or its event deals it too,
also in Quick Play. What a layout can hold is in `sim/arenas/arena.ts`; `raft.ts` is the plain example.
`sim/arenas.slow.test.ts` checks that every floor can be reached and that there is a way back from the sides.

## Size and camera

- Any `size` works, in tiles, in every mode: the screen never limits a map. Take
  widths and middles from the map or `round.size`, never from a number that fits
  one screen.
- Bigger isn't better by itself: four players get lost on a large map, and tide,
  crates and clocks were tuned on 60 × 34 tiles. Check with bots.
- Alone, the camera follows you. Another camera for a mode goes in `MODES` in
  `render/camera/plans.ts`, for a map in `camera` of its look.

## Blocks

- `tough` and `crumbleAt` are options of `brittle`.
- `stem` holds up whatever has the same number as `load`. Build both with `hung()` and
  `bamboo()` in `sim/arenas/grid.ts`, never over a start.
- **Drifting rafts:** `lane(row, offset, speed)` from `gridOf` in `sim/arenas/grid.ts`, on a map of any
  width; `river.ts` is the example. Not for stems and loads. Bots leave a raft before it gets to the edge.
- **Solid means visible.** Whatever can be stood on is fully drawn while it is on the map, and floor that is about to go
  or come back says so first: it shakes, creaks or shows an outline. `render/blocks.test.ts` checks the first half on every map.
- **Keep solid blocks 32 px thick.** Only lasers check line of sight to the body, so
  grenades and balloons hit people through a platform thinner than about 24 px.

## Traps

- **Frost over open water is a death trap**, as nobody hooks out of it. Keep it
  in gaps, off every floor, and leave the outer sides clear.
- **A football pitch needs solid ground in the middle** that reaches the bottom of the
  map: goals and serves are measured from the floor.
- **Last One Dry needs water**, and ball events their own kind of court. See the traps in
  [try-a-mix.md](try-a-mix.md).
