# Physics, hits and hook plan

Status: **proposed, nothing built yet.** Written 2026-12-23 for Hookblast Party (`src/party`), revised the same day after an independent review.

## Goal

- Stay close to Teeworlds by default. Every difference is a choice, written down here.
- Fix hit detection once, not weapon by weapon.
- Let modes and moments change physics and weapons, built only as far as something fun needs it.

**Heist and Classic must play exactly as they do now.** They share `packages/physics`, so changes go in `src/party`.

## What is wrong

A Teeworlds grenade hits within **34 px** of the tee's centre: 28 for the player plus 6 for the grenade. We used the player's half-width: 14 + 6 = **20 px**. On screen, characters and grenades touch at about 32 px.

Bots, 96 rounds, 8,316 grenades: 1,073 direct hits, and 569 more that touched someone on screen but didn't count. Some of those rivals still got a push, because the grenade blew up nearby. With a 34 px hit, about 98 such misses are left.

## Compared with Teeworlds

Reference: the DDNet-based code in krx-client.

| | Teeworlds | Ours | Decision |
|---|---|---|---|
| Body / tile | 28 / 32 | 28 / 32 | Same. No mode may change it |
| Jump, run, air movement | – | matches within about 1% | Same |
| **Hits** | | | |
| Grenade hits a player | 34 px | 20 px | **Fix** |
| Laser hits a player | 28 px | 18 px | **Fix** |
| **Grenade** | | | |
| Speed / gravity | 1000 / 1400 | 1200 / 800 | **Teeworlds** |
| Reload | 0.5 s | 0.93 s | **Teeworlds** |
| Blast radius / full strength | 135 / 48 | 150 / 36 | **Teeworlds** |
| Push on yourself | 600 | 640 | **Teeworlds** |
| Push on rivals | 600 | 520, more with wobble | Keep: wobble is the game |
| **Hook** | | | |
| Length | 380 | 540 | **Teeworlds** |
| A hard hit makes you drop your hook | never | yes, nearly every solid grenade | **Teeworlds** |
| Letting go of a player | they keep their speed | up to 1.9× with wobble | Owner compares both |
| Steering while hooked by someone | full | 45% weaker | **Teeworlds** |
| Pull starts | same tick | 15–30 ms later | Last, and only if it is felt |
| Flight, pull, 30 px grab, 1.2 s hold, re-hooking | – | same | Same |
| **Other** | | | |
| View | about 1430 × 804 | 1920 × 1080 | Keep: roomy, and there is a zoom slider |
| Hammer reach | about 63 px | 135 px | Keep |
| Late and early jumps | none | 6 ticks | Keep |
| Steering after a hit | full | weak for up to 48 ticks | Keep, but shorter (step 2) |
| Fall speed / top speed | 6000 / 6000 | 1800 / 2400 | Keep |

## Step 0: remove scatter and vortex

The owner finds them boring. The vortex also runs through the shot code that step 1 changes, so it goes first.

- Remove code, art, sounds, bot habits, tests and numbers. Git keeps them.
- Crates then hold a hammer or a boomerang. If that gets dull, try the triple, giant and bomb boomerangs in them first.
- The laser stays, also as a building block for other modes.
- The parked Black Hole branch needs the vortex. Bringing it back means bringing both back.
- **Bar for a new weapon:** it moves you or changes the map in a way no other weapon does, takes skill, and works in every mode.

## Step 1: one hit check

The body keeps its 28 px box for walls, floors, bumping and balls. Being **hit** gets its own circle, `HURT_RADIUS = 28`.

| | Now | After |
|---|---|---|
| Grenade | 20 | 34 |
| Water balloon | 24 | 38 |
| Laser | 18 | 28 |
| Boomerang | 45 | Leave it alone: it already matches its picture |

**Point-blank grenades need care.** Only making the circle bigger breaks them. With a rival 28 px in front, the grenade would go off in the middle of the shooter and throw them straight up instead of back. Do it as Teeworlds does:

- Walls are checked from the middle of the body, so shots at your feet still work.
- Players are checked from 21 px ahead, or from the wall if that is nearer.
- It explodes at the closest point of that tick's path, not where it first touches the circle.

**Laser:** check the line from beam to body, or it hits people tucked behind a corner. Draw the beam to its closest point.

**Grenades against balls keep their size.** Bots judge hits through the same function (`traceShot`).

Tests: a hit at 33 px and a miss at 35; a rival 28 and 33 px ahead, behind and above; while running; a shot at your feet; a corner for the laser. Check where the blast is and how the **shooter** is pushed, not only that it hit.

## Step 2: Teeworlds grenade

- Speed 1000, gravity 1400, reload 30 ticks, blast 135 / 48, push on yourself 600.
- **Weak steering after a hit must end before the next grenade.** It can last 48 ticks, fine with today's 56-tick reload but not with 30: a good shot could keep you helpless. Cap it at 24 ticks to start with, and test it.
- The blast numbers feed other things too. Decide each one:

| Also uses them | Decision |
|---|---|
| Volleyball and football | Keep as now |
| Swing Set weights, knocking shots away | Follow the grenade |
| Boomerang bomb, water balloons, meteors | Keep as now |
| Bots' blast jumps | Follow the grenade |

What to expect, from bots with everything but the new blast, self-push and steering cap (32 rounds per mode, so rough):

- Last One Dry: first player out at 22 s instead of 27 s, blast knockouts 57% → 71%. Rounds stay about 36 s.
- Hook Football: ties 0 → 9%, rounds 63 → 71 s.
- No mode broke.
- People will shoot more than bots, which pause between shots.

If Last One Dry gets too chaotic, make its floors tougher or the bite smaller. Don't slow the grenade.

**The owner plays steps 0–2 here.**

## Step 3: Teeworlds hook

On its own, so hook and grenade feel can be judged apart.

- `hookLength` 380 in Party's own numbers.
- Hits no longer make you drop your hook, or whoever you hold.
- Full steering while someone hooks you.
- Throws: the owner tries them with and without the wobble boost, then picks.

Maps at 380, from the reviewer's random jump-and-hook runs, so they show how hard and not what is impossible:

| Map | Effect | Do |
|---|---|---|
| Twin Towers, the twins | Both lower decks cut off | **Lower or move the lamps** |
| Twin Towers, the cranes | Saves from the water 23% → 5% | Lower the hooks too |
| Geyser Grounds | Crater water saves 22% → 14%, far off the side 35% → 6% | Check by playing |
| Magma Crater, twin cones | Far off the side 22% → 3% | Check by playing |
| Bumper Pool, first layout | Far off the side 2% → none found | Check by playing |
| Splash Court, Pitch, Bounce Box | Anchors need a jump or double jump first | Check by playing |
| Raft, Pier, River, Grove, Layer Cake, Swing Set | Hardly any | Nothing |

Fix maps by moving anchors and ceilings, never by stretching the hook. `arenas.test.ts` should catch cut-off floors.

Bots at 380: zCatch rounds 25 → 40 s, volleyball ties 6 → 13%, and more standing about in Last One Dry (6 → 19%). Look at those three first.

**The owner plays step 3 here.**

## Step 4: is changing physics fun?

Before any big rework, try it the cheap way: **a few seconds of low gravity** on one map, with a warning first. Rough is fine.

If it isn't fun, stop here.

## Step 5: flexible physics, as far as it is needed

Only if step 4 is fun. The numbers become part of the round:

```
Teeworlds preset  →  Party  →  mode  →  twist  →  recipe  →  temporary change
```

- `round.physics`, plain data, layered like `rulesOf` in `rules.ts`. Sim, bots and renderer read it.
- Temporary changes are `{ change, until }`.
- Weapons: a mode can override the numbers that exist already (speed, gravity, hit size, reload, blast, knockback). Bounces or curves get added when a mode wants them.
- Then low gravity in every mode and on every map, and tiles that change physics nearby.

Moving the numbers must not change play. Compare bot `[code]`s before and after with `--level easy,normal,hard`, `--who bots,decent,thrower`, and `playground@playground`. Normal bots alone leave gaps.

Update the `party-modes` skill at the end.

## Checking against real Teeworlds

Record a few movement and hook runs from krx-physics, and test our Teeworlds preset against them, with a small allowance for 60 instead of 50 ticks a second. Do it with step 3, as that is when the hook changes.

## Rules while building

- One commit per step at least, so each can be undone alone.
- Try numbers with `npm run bots -- <mode> --set …`, never a separate script. Some code copies its numbers at the start, so changing them later does nothing. That is how an earlier version of this plan got the reload wrong.
- Every mode is run with bots before and after each step.

## Risks

- **Fights get deadlier.** Balance with knockback or floors, not hit size.
- **A shorter hook makes comebacks harder,** and going off the side is meant to be survivable. This is the one most likely to need map work.
- **Bots get better at hitting.** If too hard, lower their aim.
