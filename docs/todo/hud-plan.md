# The HUD: audit and plan

Audit of 2026-12-26, on `0bc9192`, Party only. Nothing here is built, and nothing is agreed with the owner yet.

Temporary file: delete it once every step is done or dropped.

**In short:** no rewrite. The HUD shows the match score biggest, which can't change during a round, and the score that decides the round smallest. Under it, one slot at the top can only say one thing at a time, which is what stops modes from mixing.

## Scores

| Area | /10 | Why | An 8 needs |
|---|---|---|---|
| Information hierarchy | 3 | Match score 46 px, live splash count 22 px | The round first, the match small |
| Mixing several things at once | 3 | Bomb, clock, score and tide share one slot | They stack |
| Accessibility | 3 | Scores by colour alone, no reduced motion | Faces, calmer motion, contrast |
| Tests | 3 | One test, on panels fading | A sweep over all rule mixes |
| Correctness | 4 | Wrong text or status in live modes | Step 1 |
| New mechanics | 4 | Each one adds branches to `hud.ts` | One small function each |
| Architecture | 5 | What to show is decided twice, by different conditions | One pure function decides |
| Maintainability | 5 | Event ids, child positions and CSS classes must agree by hand | Named parts |
| Readability | 5 | Tips and modifier names are 15 px, panels cover arrows | 20 px or more, nothing under panels |
| Consistency across modes | 5 | Six forms of the middle, changing order | One place for the round score |
| Guidance | 5 | Tips show for 2 s, once ever | Tips that stay until understood |
| Visual design | 6 | Good faces and colours, but flat navy pills next to inflated menus | The same vinyl look, fewer boxes |
| New modes from a recipe | 7 | Eight recipe modes took no change in `hud.ts` | One recipe file, see [scaling-modes.md](scaling-modes.md) |
| Performance | 8 | A little wasteful, too small to matter. Read from the code, not profiled | Leave it |

## Decisions worth changing

| Now | Why not | Instead |
|---|---|---|
| Match score is the biggest number | It only changes between rounds, and the swim rings show it well there | Small pips |
| Four wide panels along the top | They cover playable space, so they have to fade, and then can't be read | One slim strip in the middle |
| Everybody's weapon is always listed | In Spear Joust that is four times the same spear | Only what differs. Yours near you |
| The middle picks one layout per mode | Two things at once hide each other | Parts that stack |
| A tip is learned once it was on screen | It is gone after 2 s, maybe while see-through | Learned when done, or after two showings |

**Keep:** intro card, countdown, swim rings, edge arrows, the YOU tag, zCatch faces, sulking portraits with who did it, keys that follow the device. In code: `tallyOf`, contestant apart from seat, `Hints` and `Waiting` without DOM, news on the canvas and lasting state in the DOM.

## Steps

Each is its own branch and leaves the game working. Sizes: S, M, L.

### 1. Fix what is wrong today, with tests (M)

First the sweep, as it guards everything after it: every event × goal × teams that `problemWith` allows has a score with numbers, a clock if one runs, a fuse if there is a bomb, and no overtime unless there is one. On the day of the audit 46 of 214 mixes failed. No current mode or card seems to use one of them. Mixes that need step 2 start as a list of known gaps.

| # | Bug | Where | How sure |
|---|---|---|---|
| 1 | Blocker never marks who is frozen out: 37 at the end of 12 bot rounds, 0 marked | `watch` in `hud.ts` | proved |
| 2 | "Golden goal!" or "Next one wins!" after a team already won on time | `update` | proved |
| 3 | Sky Volley says "Next point wins!" at 1–2, where a point can also level it | `update` | proved |
| 4 | In a showdown, the match-point badge goes to somebody who can't win | `startRound`, ignores `fixture.decider` | proved |
| 5 | zCatch hides plain weapons from crates, and their ammo | `event === 'catch'` in `update` | proved |
| 6 | On wide windows panels fade for things that aren't behind them: 500 px off at 32:9 | `stepAside`, ignores where `.badges` starts | measured |
| 7 | An arrow for somebody above the screen sits under the panels | `INSET` in `render/markers.ts` | seen live |
| 8 | A knockout by the bomb carrier can stop their badge pulsing | `.cheer` in `style.css` | read |
| 9 | "YOU'RE IT!" doesn't say who with several people, and hides the last-3-seconds cue | `update` | read |

### 2. One function says what to show (M)

`shell/readouts.ts`: a round goes in, plain data comes out, no DOM. It asks what is in the round, never which event it is. **Same look as before**, so that a difference is a bug.

```ts
/** What the HUD says about a round. Several can show at once. */
type Readout =
  | { kind: 'clock'; ticks: number; hurry: boolean; level: boolean }
  | { kind: 'tally'; as: 'count' | 'share'; sides: readonly { seats: readonly Seat[]; count: number }[]; of?: number }
  | { kind: 'alarm'; id: 'bomb' | 'tide' | 'frost'; ticks?: number; seat?: Seat }
  | { kind: 'mark'; seat: Seat; id: 'bomb' | 'held' | 'gone'; count?: number };
```

- A recipe declares nothing, a new thing adds one function, a new way to count adds a case in `tallyOf`.
- One question for who is out: playing, away on a duck, caught, frozen, out. The referee's `isStuck` and `isGone` answer it, so the two can't disagree.
- The list of known gaps from step 1 ends up empty.
- **Before step 3 of [mixable-wins.md](mixable-wins.md),** or Bomb Tag with rising water hides one of the two.

### 3. The new layout (L)

The owner picks a direction from a playable prototype first. Three modes are enough to judge: Splash Count, Bomb Tag, Last One Dry.

- **A. Tidy the bar:** swap the sizes, add faces. Cheap, but still four panels over the play area.
- **B. A slim strip, with cues in the world (suggested):** clock or fuse, then four faces with their *round* state, you bigger, match score as pips. A target such as "first to 5" fits here.
- **C. Almost nothing:** all on the characters. The prettiest, but Paint Fight and Splash Count need standings.

The fuse stays in the strip too, as the carrier can be out of view. The risk of B is clutter around the characters, so only *your* ammo goes there. In the same step: faces on every score, the same order everywhere, the vinyl look, a "match point" tag.

### 4. What is missing in the world (S, can go first)

- [ ] An edge arrow for the ball. It was out of view 33% of one bot round of Sky Volley, 15% of one of Hook Football. The `ball` option of the camera is the other way.
- [ ] A short warning before the water rises, and not said twice.

### 5. Tips and accessibility (M)

- [ ] Tips at 20 px, for about 4 s, never see-through, learned when done or shown twice.
- [ ] Reduced motion for the HUD. The bomb panel grows to 135% twice a second: pulse only its border.
- [ ] Contrast: white on the pink clock is 3.1:1, on "Water rising" 3.7:1 at best.
- [ ] Paint Fight on the walls is colour alone. Green and yellow look nearly the same to red-blind players. Patterns would help, but are a job of their own.

### 6. Write it down (S)

`new-piece.md` lists `hud.ts` for every new way to win: point it to `readouts.ts`. Tick the HUD half of the point in [scaling-modes.md](scaling-modes.md); its tips half stays open.

**Order:** 1, the arrow from 4, 2, 3, the rest of 4, 5, 6. If only two happen, do 1 and 3 for the player, or 1 and 2 for more modes.

## What future modes would need

| Idea | Today | After step 2 |
|---|---|---|
| Bomb Tag with rising water | Shows one, hides the other | Works |
| Bomb in Paint Fight | No fuse | Works |
| Next splash wins | Works, but doesn't say so | Shows the target |
| King of the hill, race, 2v2 with a new score | New layout, CSS and count | A new count |
| Carry something | Only the bomb has a mark | A new mark |
| Lives | New badge code | A mark with a number |
| Boss or co-op | New code, also in the referee | Still new code |

## Don't build

- A framework, HUD plugins, a HUD class per mode, or layout settings in `Rules`.
- Boss bars, lives, checkpoints or a hidden score before a mode needs them.
- Cooldown bars, as the arena shows those.
- More than four players or two teams.

## Not checked

- Surprise-card intro, podium, pause, real overtime, Bounty, four people, controllers.
- Most modes at 1280×720 only. One each at 1920×1080, 2560×1080 and 1024×768.
- Shares of time off screen come from one bot round per mode.
- Nobody but bots played. What reads well in a real fight is the owner's call.
