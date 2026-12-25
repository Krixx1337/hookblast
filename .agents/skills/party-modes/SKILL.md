---
name: party-modes
description: Build, mix or tune Hookblast Party modes, maps, blocks and weapons from what is already there. Use when asked for a new mode or mini-game, to combine modes, maps, weapons or rules, to add a map, block, hazard, crate or weapon to the party game (src/party), or to judge whether a mix works.
---

# Party modes

A mode is a **recipe**: a way to win + a map + switches. Most new modes need no
new game code. Try the mix with bots first, build second.

## What there is to mix

The code is the list. Read it there, not here:

| Piece | Where (`src/party/sim/`) |
|---|---|
| Ways to win | `EventId` in `types.ts`, one file each in `events/` |
| Switches, with what each does | `Rules` in `rules.ts`; what each event turns by default is `MODES` there |
| Maps | `arenas/`, one file each |
| Blocks | `BlockKind` and `Block` in `types.ts`; `tough` and `crumbleAt` are options of `brittle`. `stem` holds up whatever has the same number as `load`; build both with `hung()` and `bamboo()` in `arenas/grid.ts`, never over a start |
| Weapons | `weapons/`, numbers in `tuning.ts`, compatible modifiers in `mods.ts`. `loadout` and `crates.pool` are both a `Pool`: weapons and kits such as `{"weapon":"hammer","mod":"freeze","weight":0.25}`, weight 1 if left out. `"deal":"each"` gives everyone their own. In `sim/`, ask `player.own` for what somebody was dealt. Use the shot's mod after launch, even if its owner changes |
| Freezing | `Rules.freeze` controls duration and what still works. The freeze modifier and map frost both use it |
| Recipes and round changes | `RECIPES` in `../shell/match.ts`. The cards, by what they change (loadout, crates, world), and which mode deals which: `../shell/variants.ts` |

## 1. Try it

```
npm run bots -- <event>@<arena> --rules '<rules as JSON>'
npm run bots -- dry@grove --rules '{"loadout":["boomerang"],"endless":true,"strike":"out","crates":false}'
npm run bots -- dry --rules '{"loadout":["hammer","laser",{"weapon":"grenade","mod":"quick"}],"deal":"each"}'
npm run bots -- dry --rules '{"physics":{"move":{"gravity":900}}}'
npm run bots -- dry --mixes
npm run bots -- --help
```

`--mixes` plays every card of a mode, or of `all`, worst first. Run it after
adding a card: one entry in `CARDS`, plus its name in the decks. One card is one
change, and its line has to be true in every mode that deals it.

It plays 32 rounds in seconds, several at a time. Never write a loop of your
own for this, and never run two of these at once: each takes its share of the
cores.

`crates` and `freeze` change field by field: `"crates":{"most":3}` keeps the rest
of the mode's own. `"crates":false` turns crates off. A `loadout` or
`crates.pool` replaces the whole list.

To play a mix by hand, in dev builds only:
`/party.html?play=catch&map=range&seed=7&rules={"loadout":["grenade"]}`. `map`,
`seed` and `rules` can be left out. If it shows the menu, the console says why.
To feel out a weapon, `?play=playground`: every kit on the number keys. With
`&map=pitch` or `&map=court` it has the ball of that game, with no clock or score.

What healthy looks like at normal. The quick run to sift and to tune by, `--full`
once at the end, before you trust ties or seats:

- `never ended` means a broken mix, except for the deliberately endless
  `playground` event. Compare its 150 s reports by play code.
- Middle length 20–45 s, or 16–32 s with `"strike":"out"`. Under 15 s nobody gets to play.
  `<event>@<arena>` is judged by its event, so with that ignore a "look" for
  length.
- Hardly any round over 60 s, and no long `wait`. A good middle length hides
  slow rounds: see [pacing.md](../../../docs/pacing.md) before changing how long anything takes.
- Ties under 8%, wins spread over all four seats. Few rounds say little about
  ties: 19% of 16 turned out to be 5% of 128.
- Splashes come mostly from what the mode is about. A boomerang mode where
  most people just fall in is really another mode.
- `temper even` with `--full`; 32 rounds only show the worst. Otherwise some rolls are too strong or too weak here: `--help` says how to read it.
- `tide` under about 25%. Above that the water ends the round, not the players.

Reading it: in the `a round`
line `hook` counts every throw, also ones at the ceiling, and `hit` counts
hitting yourself.

Bad numbers after a round or two of changes: drop the mix and say so. Good
numbers only mean it isn't broken, and most mixes pass. Of those, pick the one
you can explain in a sentence that fits no other card in the menu. Whether it's
fun, the owner decides by playing.

## 2. Build it

A recipe on existing maps touches only the shell (`src/party/shell/`):

- `match.ts`: a line in `RECIPES`, and in `MODES` to have Quick Play deal it. Add its deck to `VARIANTS` in `variants.ts`.
- `words.ts`: a card in `MODES`, its line starting with "Prototype.", and its
  name and goal in `MIXES`.
- `art.ts`: an icon. `style.css`: a fill for `.mode.<id>` and `.intro.<id>`.
- `hints.ts`: read every tip and switch off the ones your rules make false.
  "Shoot the floor to blast off" is bad advice without grenades.
- `match.test.ts`: which event, maps and rules the recipe deals.
- The menu must fit 1280x720. Its two rows hold twelve cards at the size of
  `.modes .card`, and eleven are taken. Past that, ask which mode can go.

A new map: `ArenaId` in `types.ts`, `sim/arenas/<id>.ts` and its index,
`render/arenas/index.ts` (a look, or borrow one), `ARENAS` in `words.ts`.
Read [map-design-lessons.md](../../../docs/map-design-lessons.md) first. Give
it `alone: true` if it is only for its own recipe, or its event deals it too.
Any `size` works, in tiles, in every mode: the screen never limits a map. Take
widths and middles from the map or `round.size`, never from a number that fits
one screen. Bigger isn't better by itself: four players get lost on a large map,
and tide, crates and clocks were tuned on 60 × 34 tiles. Check with bots.
Football measures goals and serves from the floor, so a pitch needs solid ground
in the middle that reaches the bottom of the map.
Alone, the camera follows you. Another camera for a mode goes in `MODES` in
`render/camera/plans.ts`, for a map in `camera` of its look.

A new block, weapon or switch must work in **every** mode and on every map.
Shared code asks `round.rules`, never which event it is; only `events/`, bot
brains and mode-specific visuals may. `sim/everywhere.ts` runs every event on
every map, and `sim/mixing.test.ts` tries every piece in every event: add a
new block or switch there. A weapon gets a row in `sim/interactions.test.ts`;
`'gap'` in it means "should work, doesn't yet".

A new way to win is the expensive kind: a file in `events/` plus a bot brain in
`bots/`. Look for a recipe that gets close first. [AGENTS.md](../../../AGENTS.md)
lists the files the compiler won't tell you about.

## Traps

- **`dry` is better with water.** On a map without it (`dome`, `pitch`, `court`, …)
  nobody can fall in until the tide comes up from below, and that ends the round.
- **Only cutting a clock makes ties.** Lower the points to win, speed play up or
  add a final as well.
- **`teams` is not a free switch.** Partners stop hurting each other, but who
  wins, the seating and the score display still go by the event. `dry` with
  `teams` ends with one player left, not one pair.
- **`strike: 'catch'` only does something in zCatch.** Elsewhere nobody judges
  catches, so solid hits do nothing. `'out'` works everywhere.
- **`hurt: false` only stops hits.** Hooks, blasting yourself and
  breaking floor still work.
- **Football, zCatch and Paint Fight start with `crates: false`.** A mix that
  sets any crate field turns them on. Only grenades, bomb boomerangs and orbs paint, so
  other weapons in Paint Fight cost ground.
- **Frost over open water is a death trap**, as nobody hooks out of it. Keep it
  in gaps, off every floor, and leave the outer sides clear.
- **Ball events need their own kind of court.** On the raft, volley ends in
  seconds or in a tie when the clock runs out.
- **Bots only know what they were taught.** A bot that ignores a
  block, weapon or rule makes the numbers mean nothing: they waste grenades
  on people when `hurt` is off. Check how often each weapon is used in the
  report first.
- **Tune by `--set` and `--try`, then write down what won.** Bot habits are in
  `bots/habits.ts`, skill by level in `bots/skill.ts`. Taste is
  rolled every match, from the ranges in `bots/temper.ts` (`--set temper.range.low=200`).
  No range per mode: a new weapon or mix has to work with whatever they roll. Stop when it is good enough to play: the owner
  would rather try rough bots today than wait an hour for tuned ones.
- **Bots import `sim/queries`, `tuning` and `types`, never `sim` itself.** They
  may not see more than a player could.
- **Ask `physicsAt(round, spot)` in sim, bots and rendering.** Reading
  `round.physics` or tuning constants skips spells and areas. See
  `sim/physics.ts` for overrides. Body size (28 px) and tiles (32 px) stay fixed.
- **Keep solid blocks 32 px thick.** Only lasers check line of sight to the body, so
  grenades and balloons hit people through a platform thinner than about 24 px.
- **The sim is deterministic.** Chance comes from the round (`random(round)`),
  never `Math.random`, or replays and tests drift.
- **Changing shared code changes other modes quietly.** Run `npm run bots`
  before and after: the [code] of a mode only changes when its play or its events did.

## The owner's taste

- Core movement stays Teeworlds-like. Novelty goes elsewhere.
- Hooks have no cooldown or limit. No invisible walls. Going off the side isn't
  death: only water is, so people can fight their way back.
- Maps are roomy, a tile is about a player's size.
- Too much chaos is a known complaint about `dry`. Add one idea at a time.
- Keyboard and mouse or controller. No mobile.
- Prototypes the owner wants to try go in Quick Play: it is the button they
  press, and one kept out of it never got played. Ask before adding a new one.
- Mixing is for whoever builds the game: no custom-game screen for players.

## Before you hand it over

Test as much as the change needs, no more:

- **A number, text or look:** `npx tsc -b`, nothing else.
- **Code:** `npx tsc -b` and `npm run test:quick` (8 s).
- **A new map, block, weapon or mode, or shared sim or bot code:** also
  `npm run test:party` (40 s), once, when it is finished. Not again after a merge
  that brought no other code.

Tests that play whole rounds go in a `*.slow.test.ts`, which the quick run skips.
Files run side by side but the tests in one don't, so split a file that takes
over 20 s.

For anything a player sees, also one real
round in a browser: `/party.html`, then Events and your card (Play starts Quick
Play). Tests don't see a wrong name, a cut-off card or a missing look.

## Keep this skill current

When a mix fails for a reason that isn't here, add it under Traps in a line or
two. When a list above moves, fix the pointer; never paste the list in.
