# Add or change a map

Read [map-design-lessons.md](../../../../docs/map-design-lessons.md) first, for the shapes. Its
`solidRect`, `fallDeathY`, 2×2 minimum and `compile:maps` are only for Classic.

A new one goes in `ArenaId` in `sim/types.ts`, `sim/arenas/<id>.ts` and its index,
a dedicated `ArenaLook` in `render/arenas/<id>.ts` + `render/arenas/index.ts` (avoid borrowing
an unrelated look), and `ARENAS` in `shell/words.ts`. Set `solidSkin` and `brittleSkin` on
`ArenaLook` (`render/arenas/look.ts`) to match the environment while keeping permanent solids
and breakable tiles unmistakably distinct. The layout only says what a tile does; how tough tiles, loads
and moss look is `tough`, `loadSkin` and `moss` there. What a skin's pieces, cracks and sound are is in
`render/materials.ts`, and its drawing in `SKINS` in `render/floors.ts`. A big map can
give each stretch tiles of its own with `parts`, as `playground.ts` does. Give it `alone: true` if it is only for its own recipe,
or its event deals it too, also in Quick Play. What a layout can hold is in `sim/arenas/arena.ts`;
`raft.ts` is the plain example. `sim/arenas.slow.test.ts` checks that every floor can be reached
and that there is a way back from the sides.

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
  `bamboo()` in `sim/arenas/grid.ts`, never over a start. Put twin hanging stems on adjacent
  columns (never with a 1–2 tile gap between them), or the top of the load forms an unreachable pocket.
- **Drifting rafts:** `lane(row, offset, speed)` from `gridOf` in `sim/arenas/grid.ts`, on a map of any
  width; `river.ts` is the example. Not for stems and loads. Bots leave a raft before it gets to the edge.
  Place `lane()` after ground zones in `blocks` so `explore.ts::cutOff` starts from ground level.
- **Conveyors & springs:** `belt(col, row, w, speed)` and `spring(col, row, w, h, dir)` in `sim/arenas/grid.ts`.
  Use sparingly—only when they are the layout's clear signature mechanic. When recessed flush into a floor,
  match the under-slab's `(x, width)` 1-to-1 to the pad so `groundsOf()` marks the buried slab covered.
- **Hook rings (`hold`):** Minimize them. Never place rings under a hookable roof, next to solid outer slabs,
  or inside a map's signature hazard/movement channel. Check `arenas.slow.test.ts` after cutting outer rings
  so side recovery and >80% waterline save coverage still pass.
- **Solid means visible.** Whatever can be stood on is fully drawn while it is on the map, and floor that is about to go
  or come back says so first: it shakes, creaks or shows an outline. `render/blocks.test.ts` checks the first half on every map.
- **Keep solid blocks 32 px thick.** Only lasers check line of sight to the body, so
  grenades and balloons hit people through a platform thinner than about 24 px.

## Traps

- **Rooms in endless frost (Blocker):** `freezeAround()` in `sim/arenas/freeze-room.ts` makes all of it. Open sides end rounds
  in seconds: wall them in, down to a window of 3 tiles or so, and let the drops in the middle do the work.
  Crates come from above, so their spots go under the gaps in the roof. A new one needs a line in
  `FREEZE_ROOMS` in `arenas.slow.test.ts` and in `MORE_ROOM` in `moved.slow.test.ts`.
- **Frost over open water or low under early tide:** Frost over open outer water is a death trap
  (nobody hooks out of it), and frost placed near the starting waterline drowns immediately when
  the tide rises. Keep it off every floor, leave outer sides clear, and elevate it into mid-air gaps.
- **Volley `blocks[0]`:** `volleyball.ts::isFloor` checks `round.blocks[0].y`, and `gridOf().pick()`
  sorts blocks by `y` then `x`—which displaces the floor. Index volley layouts directly with `roll`.
- **Spring contact margin & launch arcs:** `stepSprings()` triggers within `BODY_RADIUS + 2` (16 px)
  horizontally. Keep spawns, `returns` checkpoints, and 1-tile floor slivers clear of springs, and
  trace every launch vector to confirm zero overhead ceiling bonks.
- **2v2 spawn balance:** Every map is tested with `teams: true` (`sim/mixing.test.ts`). Put at least
  two spawns on each side of the map's horizontal midpoint.
- **Dry brittle share & waterline overhangs:** Shared `dry` arenas must keep `0.10 < area('brittle') / area('brittle', 'solid', 'raft') < 0.35`,
  and back 1-tile deck-level `spring`/`belt` pads with a 1-tile `solid` slab underneath so waterline
  recovery probes don't spawn trapped under overhangs.
- **Drifting lanes and wide-map tests:** Maps with `lane()` rafts (or enclosed paint rooms where bots
  lead past floor edges) need an entry in `MORE_ROOM` in `sim/moved.slow.test.ts`.
- **A football pitch needs solid ground in the middle** that reaches the bottom of the
  map: goals and serves are measured from the floor.
- **Last One Dry needs water**, and ball events their own kind of court. See the traps in
  [try-a-mix.md](try-a-mix.md).
