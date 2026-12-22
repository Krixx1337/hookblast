# Render handoff

**State:** the parts are written and typecheck, but nothing is wired together and nothing has been seen on screen.
`src/momentum/render/index.ts` is still the API skeleton: every method is an empty stub, so SHELL shows a blank canvas.
Expect visual and shader bugs on first run.

**Written, never run** (all in `src/momentum/render/`)
- `themes`, `color`, `atlas` (canvas-drawn sprite sheet), `props` + `backdrop` (sky, sun, parallax, motes)
- `tileGrid` (outline runs, `DirtyChunks`), `tileArt`, `terrainView` (16x16-tile chunks, 3 redraws a frame, bouncers)
- `collapseFront` (which tiles go next, where the void lies), `collapseView` (one shader quad + shaking tiles)
- `particles` (pooled, capped, bounce off tiles), `strokes` (rings, tracers, lightning), `effects` (every HeistEvent)
- `bodyArt` + `bodies` (all small kinds), `warden`, `playerView` (tee, faces, feet, trail, weapon in hand)
- `objects`: core, pedestal, exit, pickups, lasers, bolts, shells, vortices
- Outside `render/`: `interpolation.ts` also tracks bolts and pickups and snaps on `blink`; `weapons.ts` has `blink`.

**Not started**
1. `telegraphs`: charge lanes through brittle, turret aim line (thin, then thick once locked), popper ring, ownership ring,
   bruiser health bar. Needs a tile raycast in `tileGrid`.
2. `overlay`: crosshair + reload, guide chevrons (escape, or after ~3 s without progress), edge markers per threat kind,
   red screen edge from `CollapseView.pull` and `gap`, loot popups (BitmapText, Chakra Petch), wind lines, colour wash.
3. `outro`: escaped = rays + confetti, died = dark iris closing on the player, time-up = bars.
4. `GameRenderer` itself. Hook rope, aim line and hook target port from the old `renderer.ts`. TNT lit blink.
5. `renderIdle`: plan is a scripted fake HeistWorld (tee with the core outruns the void) drawn by the same renderer.
6. `gallery.html` + `render/gallery.ts` + string-art fixture, port 5199. Then screenshots and many visual passes.
7. Unit tests: dirty chunks, outline runs, front mapping, particle caps. Stress scene CPU time. Context loss test.
8. Delete old `renderer.ts`, `effects.ts`, `bodyViews.ts`, `playerView.ts` once SHELL's `main.ts` stops using them.

**Known problems**
- `playerView.ts` doesn't compile until `packages/momentum/src/index.ts` exports `PLAYER_TRAILS` (run area).
- `effects.ts` `tilesBroken`: `direction` is a unit vector (see core's `demolition.ts`), so debris speed ignores player speed
  and always flies along it. Add "away from `event.position`" to the angle, and scale by `context.speed`.
- Turret wall normals aren't on `Body`: match each turret to the nearest turret in `level.enemies` for `Bodies.update`.

**Decisions**
- Loot is mint, hearts and bouncers pink: none of the four rule colours. Safes spill gold coins, for a moment only.
- `setPlayerStyle.trail` is an index into `PLAYER_TRAILS`.
- The void is drawn over the terrain, so buried chunks are hidden and never redrawn.
- Small sprites come from a canvas, not a render texture, so they should survive a lost WebGL context (untested).
- Body art uses a radius of 100, player art real px. Player is drawn at 18 px for a 14 px hitbox.

**Verified:** typecheck (one error, above); `interpolation` and `weapons` tests pass. **Contract changes wanted:** none.
