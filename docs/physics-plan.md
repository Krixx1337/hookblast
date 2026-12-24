# Physics, hits and hook plan

Status: **Steps 0–5 implemented locally for Party.** Playtest the feel of the hook, grenade and Moon Bounce. The comparisons below describe the starting point on 2026-12-23.

## Implementation notes

- Grenade hits weaken steering for at most 24 ticks. Other knocks keep up to 48.
- Only lasers check line of sight to the body. The thinnest current block is 32 px. A platform thinner than about 20 px could allow a grenade hit through it (24 px for balloons).
- The hook reference uses a TypeScript port checked against `gamecore.cpp`. We did not run the C++.
- Open `/party.html?twist=moon` to start Last One Dry immediately. A 2 s warning precedes 6.5 s at 40% gravity, with a final cue 1.25 s before normal gravity returns. Players, grenades, balloons and loose boomerangs float. Balls, crates and timber keep their weight.
- Physics was split out before Moon Bounce. The playground also has a permanent low-gravity bubble. Playtesting can decide whether to keep the twist independently of the physics work.

## Goal

- Stay close to Teeworlds by default. Every difference is a choice, written down here.
- Fix hit detection once, not weapon by weapon.
- Let modes and moments change physics and weapons, built only as far as something fun needs it.

**Keep Classic gameplay unchanged.** Party and Classic share `packages/physics`, so Party changes go in `src/party`.

## Original hit detection problem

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
- **Weak steering after a grenade hit ends before the next grenade.** The 24-tick cap leaves six ticks of control before the shooter can fire again.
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

## Step 3: Teeworlds hook

On its own, so hook and grenade feel can be judged apart.

- `hookLength` 380 in Party's own numbers.
- Hits no longer release a hooked player or wall. In Hook Football a rival hit still knocks the ball off your hook.
- Full steering while someone hooks you.
- Throws: the owner tries them with and without the wobble boost, then picks.

Maps at 380, from the reviewer's random jump-and-hook runs, so they show how hard and not what is impossible:

| Map | Effect | Do |
|---|---|---|
| Twin Towers, the twins | Both lower decks cut off | **Lower or move the lamps** |
| Twin Towers, the cranes | Saves from the water 23% → 5% | Lower the hooks too |
| Geyser Grounds, basin and crater | Fewer saves from the water and off the side | Check by playing |
| Magma Crater, arch | Far off the side 22% → 3% | Check by playing |
| Bumper Pool, mushroom | Far off the side 2% → none found | Check by playing |
| Splash Court, Pitch, Bounce Box | Anchors need a jump or double jump first | Check by playing |
| Raft, Pier, River, Grove, Layer Cake, Swing Set | Hardly any | Nothing |

Fix maps by moving anchors and ceilings, never by stretching the hook. `arenas.test.ts` should catch cut-off floors.

Bots at 380: zCatch rounds 25 → 40 s, volleyball ties 6 → 13%, and more standing about in Last One Dry (6 → 19%). Look at those three first.

## Step 4: is changing physics fun?

Last One Dry can deal Moon Bounce. The URL override works across modes. It has no separate menu card.

With Moon Bounce forced, all 160 normal bot rounds per event ended. An idle round is one where at least one active bot stayed within 60 px for five seconds.

| Event | Median | Ties | Idle rounds without Moon | Idle rounds with Moon |
|---|---:|---:|---:|---:|
| Last One Dry | 38 s | 4% | 14% | 11% |
| Bomb Tag | 24 s | 0% | 17% | 23% |
| zCatch | 26 s | 1% | 2% | 1% |

The tide caused 21% of Last One Dry eliminations. Bomb Tag still has trouble on Grove and Towers. Forcing a twist also uses the round's random sequence, so these runs compare whole rounds, including different draws.

## Step 5: flexible physics, as far as it is needed

Physics layers apply in this order.

```
Teeworlds preset  →  Party  →  mode  →  twist  →  recipe  →  active spell  →  areas in layout order
```

Use `physicsAt(round, spot)` in sim, bots and rendering. The spell applies from `from` inclusive to `until` exclusive. Each circular area then overrides only its specified fields. The last matching area wins on overlap.

Step-by-step bot forecasts sample scheduled changes and area boundaries up to four seconds ahead. Custom shots can live longer in the simulation.

Without Moon Bounce, all 72 regular-mode bot play codes matched `6f98627` over 2,304 rounds with `--level easy,normal,hard --who bots,decent,thrower`. Easy bots sometimes aim behind the target or too far ahead. Clamping their lead changed play even though normal reports matched.

Expect `playground@playground` to change because of the bubble. This practice event never declares a winner, so the bot runner stops at 150 seconds on both versions.

## Checking against real Teeworlds

Compare movement and hook trajectories with an allowance for 60 instead of 50 ticks a second. See the reference limitation above.

## Rules while building

- One commit per step at least, so each can be undone alone.
- Try numbers with `npm run bots -- <mode> --set …`, never a separate script. Some code copies its numbers at the start, so changing them later does nothing. That is how an earlier version of this plan got the reload wrong.
- Every mode is run with bots before and after each step.

## Risks

- **Fights get deadlier.** Balance with knockback or floors, not hit size.
- **A shorter hook makes comebacks harder,** and going off the side is meant to be survivable. This is the one most likely to need map work.
- **Bots get better at hitting.** If too hard, lower their aim.
