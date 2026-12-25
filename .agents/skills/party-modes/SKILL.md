---
name: party-modes
description: Build, mix or tune Hookblast Party modes, maps, blocks and weapons from what is already there. Use when asked for a new mode or mini-game, a random variant or surprise card, to combine modes, maps, weapons or rules, to add a map, block, tile, hazard, crate, weapon, mechanic or physics preset to the party game (src/party), or to judge whether a mix works.
---

# Party modes

Party is a sandbox of pieces that should grow to 100 modes and more: see **Vision** in
[party-plan.md](../../../docs/party-plan.md). A mode is a **recipe**: a way to win + a map +
switches. Most new modes need no new game code. Try the mix with bots first, build second.

## Take the cheapest that does it

1. **A card:** the same mode with one thing changed for a round.
2. **A recipe:** existing pieces, but players do something different.
3. **A map or a layout** for it.
4. **A new piece:** a number, switch, modifier, weapon or block, which every other mode gets too.
5. **A new way to win.** The only part that may belong to one mode.

Never copy an event, weapon or map to change it a little. Give the original a setting.

## Load what the task needs

| When you... | Load |
|---|---|
| try or judge a mix, read a bots report, or play a mix by hand | [references/try-a-mix.md](references/try-a-mix.md) |
| add a mode out of existing pieces, or a surprise card | [references/recipe.md](references/recipe.md) |
| add or resize a map, put water or frost on one, or change its camera | [references/map.md](references/map.md) |
| add or change a block, weapon, modifier, switch or way to win | [references/new-piece.md](references/new-piece.md) |
| teach bots something, or tune how they play | [references/bots.md](references/bots.md) |
| change how long rounds, waits or breaks take | [docs/pacing.md](../../../docs/pacing.md) |

Most work needs two: whatever you build, `try-a-mix.md` is how you check it.

## What there is to mix

The code is the list. Read it there, not here:

| Piece | Where (`src/party/sim/`) |
|---|---|
| Ways to win | `Goal` in `rules.ts`: what counts, and when it ends. `referee.ts` reads it |
| What a mode brings along: tide, bomb, bubbles, paint, balls | `EventId` in `types.ts`, one file each in `events/` |
| Switches, with what each does | `Rules` in `rules.ts`; what each event turns by default is `MODES` there |
| Maps | `arenas/`, one file each |
| Blocks | `BlockKind` and `Block` in `types.ts` |
| Weapons | `weapons/`, numbers in `tuning.ts`, compatible modifiers in `mods.ts` |
| Freezing | `Rules.freeze` controls duration and what still works. The freeze modifier and map frost both use it |
| Recipes | `RECIPES` in `../shell/match.ts` |
| Surprise cards, by what they change, and which mode deals which | `../shell/variants.ts` |

## Always

- **What the owner wants** is in [party-plan.md](../../../docs/party-plan.md), under
  **Agreed with the owner**. Ask before adding a mode to Quick Play.
- **Rules for all code** are in [AGENTS.md](../../../AGENTS.md). The one that breaks most
  often: every new piece has to work in **every** mode and on every map.
- **Never run two `npm run bots` at once**, and never write a loop of your own
  for it. It plays 32 rounds in seconds and takes its share of the cores.
- **Changing shared code changes other modes quietly.** Run `npm run bots`
  before and after: the [code] of a mode only changes when its play or its events did.
- **Good numbers only mean it isn't broken.** Whether it's fun, the owner decides
  by playing, and would rather try something rough today than wait for it to be tuned.

## Before you hand it over

Test as much as the change needs, no more:

- **A number, text or look:** `npx tsc -b`, nothing else.
- **Code:** `npx tsc -b` and `npm run test:quick`.
- **A new map, block, weapon or mode, or shared sim or bot code:** also
  `npm run test:party`, once, when it is finished. Not again after a merge
  that brought no other code.

For anything a player sees, also one real round in a browser: `/party.html`,
then Events and your card (Play starts Quick Play). Tests don't see a wrong
name, a cut-off card or a missing look.

Tests that play whole rounds go in a `*.slow.test.ts`, which the quick run skips.
Files run side by side but the tests in one don't, so split a file that takes
over 20 s.

## Keep this skill current

When something goes wrong for a reason that isn't here, add it in a line or two
to the reference for that task. Here only goes what every task needs. When a list
moves, fix the pointer; never paste the list in.
