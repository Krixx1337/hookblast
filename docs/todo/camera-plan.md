# Camera and map size plan

**Temporary file:** delete it once every step is done or dropped. Steps 1 to 4 are built on `feat/camera`. Step 5 is open. "What is broken" and "How it works now" describe the code before that.

From an audit on 2026-12-25 at `3dfe4bc`. Party only. Numbers come from running `Stage` in a throwaway test, not from looking at the screen.

## Decided by the owner on 2026-12-25

- **Maps can be any size:** small, medium or large. The screen never limits a map.
- **The camera follows the local player by default,** as nearly everyone plays solo.
- **Other cameras are set per mode.**

## Verdict: 5.5/10

The maths is good. The structure around it isn't: three cameras share one class, and nobody owns the answer to "what is on screen?".

| | Score | Why |
|---|---|---|
| Framing maths | 8 | `framing.ts` is pure, tested, and already does what platform fighters do |
| Consistency | 4 | Each camera has its own easing, limits and finale, and switching between them cuts |
| One source of truth | 4 | "What is on screen" exists in six versions |
| Maintainability | 5 | Small files, but one change touches `camera`, `stage`, `effects` and `input` |
| Extensibility | 4 | No config. A mode can't ask for anything, except by an `if` in `stage.ts` |
| Tests | 7 | Each camera alone is covered, the switches between them aren't |

## How it works now

`Stage.draw` picks one of three, `Effects` passes it on, `Camera.advance` branches:

| Camera | When | Limits | Easing |
|---|---|---|---|
| Follow | One human, still in, setting on (the default) | None | None on position |
| Group (`Framing`) | Map bigger than a screen, otherwise | Map edges | Own |
| Arena | Everything else | Window | Own, only for the sides |

So solo play already uses follow. The other two depend on whether a map is bigger than Full HD (`isBig`), which is the wrong question.

## What is broken

All measured, all with the default settings unless noted.

1. **Getting knocked out cuts the view.** From x 250 to 960 in a single frame.
2. **The final knockout can be off screen.** `camera.look()` is ignored by follow and group. With you at x 250 and the knockout at 1750, the view ended at 1083, and zoomed in on you.
3. **Big words miss the screen.** Callouts stay inside the arena, not inside the view (`shown` is only updated on big maps). At follow zoom 160%, "GOAL!" was at 960 while the view ended at 800.
4. **The water ends on screen in wide windows.** It stops 1400 px past the arena. At 32:9 that shows whenever you are left of x 520, at 21:9 with zoom 70% left of x 429. The right side is the same. 16:9 only gets there off the side of the map at 70%.
5. **Sound comes from the wrong side.** `cues.ts` has its own idea of the view. Your own jump at x 200 plays at -0.51 (the most is -0.65), though you are in the middle of the screen.
6. **Only Last One Dry opens up for people off the sides.** `stage.ts` asks for the event `dry`. In Bomb Tag people can be out there too, and the view stays shut.
7. **Name tags, edge arrows and landmarks use last frame's camera.** 20 px behind after a 20 px step. Small, but it is there on every moving frame.
8. **HUD panels fade for the wrong things.** `stepAside` in `hud.ts` works out what is behind a panel without asking the camera, so with follow on it checks the wrong spots. Found by reading, not measured.

## Why

- **Six versions of the view:** `frame`, `shown`, `sight()`, the copied transform in `input.ts` (`read` and `crosshair`), `panOf` in `cues.ts`, and `stepAside` in `hud.ts`.
- **`Camera` lives in `Effects`,** so what to look at travels through an unrelated class as six positional arguments.
- **Policy sits in `Stage.draw`:** who to follow, who counts, which event.
- **The camera moves after half of the scene is drawn.**
- **The backdrop has two rules for moving along,** 0.8 on small maps and `settle()` on big ones, and on big maps the second overwrites the first.
- **`ZOOM` is not the zoom.** It is a fixed 1.5 for the size of the artwork. Easy to mix up.

## Map size: the bigger problem

`WIDTH` and `HEIGHT` (1920 x 1080) mean three things at once: how big a map is, how much the screen shows, and where the middle is. 33 files use them, tests not counted.

**Tested:** the same maps, moved one screen to the right on a map two screens wide. Nothing else changed, so every mode should play the same. 12 bot rounds each:

| Mode | Normal | Moved |
|---|---|---|
| Last One Dry | 39 s | **12 s** |
| zCatch | 26 s | **77 s** |
| Hook Football | 67 s | **Crashes** |
| Sky Volley | 42 s | **Crashes** |
| Paint Fight | 32 s, 378 edges to paint | 32 s, but **438 edges**: tiles get mixed up |
| Bomb Tag | 29 s | 28 s |

In all six, bots saw **no floor at all**: `survey.ts` skips everything past x 1910. Bomb Tag only looks fine because its fuse ends the round anyway.

**Also tied to one screen**

- **Rules:** goals, team halves, serves (x 960), ducks, and the pull that brings a winner back in view.
- **Building maps:** `mirror()` and `both()` flip around Full HD. Bamboo numbers count on 60 columns.
- **Maps smaller than a screen** would sit off to one side, as the arena camera always looks at (960, 540).
- **The grid already suffers:** maps are drawn on 34 rows (1088 px), but the map ends at 1080.
- **A test demands it:** `size.test.ts` says every mode is one screen.

## Where to go

### Three things that never mix

| | What | Who owns it |
|---|---|---|
| **Map** | How big the world is, in tiles | Each map. `round.size` is the only answer |
| **View** | How much of it you see, and where | The camera |
| **Window** | Pixels and shape | The browser |

At 100% zoom you see at least 1920 x 1080 world pixels, whatever the map. That number stays because gummies are a good size with it, but it moves to the camera and gets a name of its own (`REACH`). The sim and bots can't import it.

### One camera, shots as data

```
round + settings -> plan -> shot -> smoothing + limits -> finale + shake -> View
```

- **Plan:** plain data. `cameraFor(round, settings)` starts from the defaults below, then applies what the map and the mode change, like `rules.ts` does. It stays in `render/`: the sim never knows there is a camera.
- **Shot:** where to look and how close. Three small pure functions: `follow`, `group`, `map`.
- **One rig** does easing, limits and switching for all three. A switch always glides.
- **Finale and shake** go on top, so they work with every shot.
- **View:** the only answer to "what is on screen". `sight`, `toWorld` and `toScreen`. Drawing, words, mouse, sound, HUD and backdrops all use it.

```ts
interface CameraPlan {
  /** With one person playing. */
  solo: Shot;
  /** With several, or nobody left. `auto` is `map` when it fits, or else `group`. */
  shared: Shot | 'auto';
  /** Keep the ball in view too. */
  ball: boolean;
  /** Furthest and closest. */
  zoom: readonly [number, number];
  /** Room around people, in world pixels. */
  room: number;
  /** How far people can move before the view does. Follow ignores it. */
  slack: Vec2;
  /** Open up for people off the sides. */
  sides: boolean;
}
type Shot = 'follow' | 'group' | 'map';
```

### What you get by default

| Who plays | Small map | Medium map | Large map |
|---|---|---|---|
| One person | Follow | Follow | Follow |
| One person, knocked out | Whole map | Whole map | Whoever is left |
| Couch | Whole map | Whole map | Everybody in view |
| Menu demo | Whole map | Whole map | Everybody in view |

- **No size classes in the code.** "Fits" means the whole map shows at 75% zoom or closer, so it also works for tall maps and odd windows. The 75% is a first guess.
- **`map` centres on the map and fits it to the window,** so a small map looks bigger instead of lost in the sea. At exactly one screen it is today's fixed camera.
- **`isBig` goes away.**
- The follow setting and its zoom stay. Off means the same as couch.

Files, in `src/party/render/camera/`: `view.ts`, `shots.ts` (from `framing.ts`), `rig.ts`, `plans.ts`.

## Steps

Each one lands alone and can be played. Steps 1 to 3 are the camera, 4 is the maps. They touch different code, so 4 can also go first.

### 1. One view (small, no change in feel)

- [x] `View` with `sight`, `toWorld`, `toScreen`. Remove `shown`, `sight()` and both copies in `input.ts`.
- [x] Move the camera before anything is drawn. Player positions are already worked out first.
- [x] Callouts, sound panning and HUD panels use the view. Fixes 3, 5, 7 and 8.
- [x] Rename `ZOOM` to `ART`.

**Done when** a test turns screen into world and back in all three cameras, and `WIDTH` is gone from `shell/`, except for where team halves are.

### 2. One rig (medium, this one changes feel)

- [x] First write down today's follow, group and arena paths in tests, so only switches change.
- [x] Take `Camera` out of `Effects`. Effects only say "shake" and "look here".
- [x] Switching glides, about 0.4 s. Fixes 1.
- [x] The finale leans towards the knockout in every shot. Nobody aims any more by then. Fixes 2.
- [x] One rule for how backdrops move along, at any map size.
- [x] Water, and whatever else stops at `BEYOND`, reaches as far as the view can. Fixes 4.

**Done when** no switch moves the view more than an eased step per frame, and follow still has you dead in the middle.

### 3. Plans as data (small)

- [x] `CameraPlan`, `cameraFor` and the defaults above. No event names left in `stage.ts`, and no `isBig`.
- [x] `map` fits any size, small ones too.
- [x] `sides` follows `rules.deadly`, which covers Last One Dry and Bomb Tag. Fixes 6.
- [x] Changes per mode in a table typed by mode, so the compiler asks about new ones. A map can change them too.
- [x] `party.camera({ ... })` in the console, to try a plan while playing.

### 4. Maps of any size (large: sim, bots and drawing)

- [x] First, the test from above for good: every map moved over on a wider one has to play **exactly** the same, in every mode. It fails today.
- [x] Every map says its own size in tiles. `mirror()`, `both()` and bamboo take it from there.
- [x] Sim: goals, halves, ducks, serves, paint and the pull after a win use `round.size`.
- [x] Bots: the same in `survey`, `spots`, `plans`, `dry`, `football`, `volley` and `people`.
- [x] Drawing: goals, veil, floors and big words too.
- [x] Delete `WIDTH`, `HEIGHT` and `ONE_SCREEN` from the sim. Then the compiler finds what is left, and nobody can bring it back by accident.
- [x] `size.test.ts` checks small, wide and tall maps instead of demanding one screen.
- [x] Update the `party-modes` skill, the comment on `size` in `arena.ts`, and `party-plan.md`.

**Done when** the moved maps play the same, and `[code]` in `npm run bots` is unchanged for every mode. Today's maps keep their exact size, 1080 px high included, or old replays break.

### 5. Try it in play (owner decides)

- [ ] One small and one large map for Last One Dry, checked with `npm run bots` first.
- [ ] Couch play on normal maps: `group` with a closest zoom of about 1.25. It moves in when people meet.
- [ ] A bigger football pitch. For couch play with `ball: true`.

## Any size works, not every size is fun

The code should take any map. Good sizes per mode are still tuning:

- **Large maps with four players can feel empty.** Last One Dry could then be decided by the tide. Bots show that quickly.
- **Tide, crates and the football clock** are timed for one screen. They may have to depend on the map.
- **Following on a large map hides rivals.** The arrows at the edge exist, but have to be good enough.
- **Bots think harder on more floor.** Measure how long a step takes on the first large map.

**What bots showed on the test maps** (`sim/sizes.ts`)

- **Wide pitches hardly score:** 2 goals in 4 rounds at 150 tiles wide, against 12 today. Probably too far for 60 seconds.
- **Tall pitches work,** as goals and serves are measured from the floor: 11 goals in 4 rounds.
- **Last One Dry** on test maps took 6 to 14 s on the smallest and 51 to 57 s on the largest.

**Known limits**

- Sea and ground are drawn for windows up to 32:9 wide and 2:3 tall.
- `party.camera({ zoom })` further out than usual may show where the sea ends until the next round.

## From Brawlhalla

Its camera puts a box around everyone, adds room, limits the zoom and smooths it. `Framing` already does all of that.

- **Worth trying:** moving in when people are close (step 5). The modes there are the same camera with other limits, which is what `CameraPlan` gives.
- **Not here:** following thrown weapons or gliding to new crates. The mouse aims through the camera, so every move nobody asked for spoils a shot. An arrow at the edge does that job.
- **Not as a menu:** four camera modes for players. Follow on or off and its zoom are enough.

## Leave alone

- Dead-centre follow. Stopping at the walls was tried and taken back on 2026-12-23.
- The numbers in `framing.ts`.
- Classic's camera.
- No scripted cameras, split screen or camera entities until a mode needs one.

## For the owner to decide

- After a knockout on a large map: show everybody who is left (planned), or follow one of them?
- Which mode gets the first large map? Last One Dry is the suggestion, as it needs no ball or halves.
