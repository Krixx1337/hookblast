# Shell handoff

**Done** (unit-tested, typechecks)
- `loop.ts`: hit-stop plus `slow(rate, seconds)`; `rate` is current game speed.
- `input.ts`, `devices.ts`, `weaponSelect.ts`: rebindable keys and pad buttons, only owned weapons, `hub.start()` ignores buttons still held from a menu, `takePause()`, pause on Escape, lost mouse capture, blur or a lost controller.
- `shell/bindings.ts` (names, Xbox/PlayStation glyphs, swap-on-conflict rebinding), `settings.ts`, `storage.ts` (never throws).
- `shell/music/`: 9 songs plus an escape track per theme. `songs.ts` data, `compose.ts` step to notes, `band.ts` instruments, `player.ts` scheduler, layers, core-grab `impact`, stings.

**Half-done**
- `main.ts` is a stand-in: random heists back to back, takes the first relic, no menus, HUD or sound.
- Music isn't connected to anything. Its last mix change (louder percussion, less bass, output trim 0.62) was never re-measured.
- `audio.ts` is still the old test-room version: no HeistEvents.

**Not started**
- App flow and all screens (title, setup, collection, settings, controls, pause, draft, results), menu navigation, HUD, hints and tips, saves, dev handle `window.__hookblast`, CSS, logo, favicon.
- Sound effects for heist events and menus, ambience loops (collapse rumble, wind, laser, core).
- Pages: `index.html` to the new game, old one to `classic.html`, drop `room.html`, `vite.config.ts` inputs, meta tags. `room.css` is old.

**Known problems**
- `shell/settings.ts` has no tests of its own yet, nor `storage.ts` and `bindings.ts` beyond what `input.test.ts` touches.
- `room.html` loads without errors but shows plain purple: the committed renderer was still a stub.

**Next step:** sound effects, then app flow with menus, then HUD, then pages.

**Verified:** music rendered offline in the browser, 20 s per song, before the last mix change: no empty bars, bars within about 3 dB, peaks up to +2 dB (hence the trim), 6 to 19% of real time to render. Nobody has listened to it. Tempo change, core-grab drop, mouse capture and real controllers are untested live.

**Contract changes wanted:** none.

**Decisions**
- Planned sound design: made-up sounds rendered once into buffers by plain maths (like `music/drums.ts`) and played as `Cue`s through the same voice limit as the recordings. `render`'s `weapons.ts` imports the `Cue` type from `audio.ts`: keep that export.
- Look: Chakra Petch only, cream "work order" paper, ink slabs, flat offset shadows, cyan is focus. HUD size from `clamp(13px, min(1.25vw, 2.22vh), 30px)`.
- The world has no chain timer; the HUD can count time on the ground against `TUNING.chain.groundTicks`.
- Call `hub.keyboard.followCursor(renderer.playerScreen)` every frame; the renderer no longer does. On a weapon pickup call `hub.ownWeapons` and pick it, or the selector switches back.
- Browsers swallow the Escape that ends mouse capture, so losing capture is what pauses.
- Payday: ignore input for about 0.45 s, one press ends the count-up, the next picks.
- To measure music offline, open `/favicon.svg` on the dev server: pages with the Vite client reload whenever anyone saves.
