# Add a mode out of existing pieces, or a surprise card

Try it first: [try-a-mix.md](try-a-mix.md).

## A mode

A recipe on existing maps touches only the shell (`src/party/shell/`):

- `match.ts`: a line in `RECIPES`, and in `MODES` to have Quick Play deal it. Add its deck to `VARIANTS` in `variants.ts`.
- `words.ts`: a card in `MODES`, and its name and goal in `MIXES`.
- `art.ts`: an icon. `style.css`: a fill for `.mode.<id>` and `.intro.<id>`.
- `hints.ts`: read every tip and switch off the ones your rules make false.
  "Shoot the floor to blast off" is bad advice without grenades.
- `match.test.ts`: which event, maps and rules the recipe deals.
- `docs/party-plan.md`: its place in the list of modes.
- Many modes already run on `dry`. One more can land next to another in Quick Play, and
  `match.test.ts` may fail over it.
- The menu must fit 1280x720. Its two rows hold twelve cards at the size of
  `.modes .card`, and all are taken. Ask which mode can go, or make room first.

## Variety without new code

- **Chance:** a weighted `Pool` for weapons and crates, `"deal":"each"`, a deck of cards, and several
  layouts for one map, picked with `roll`.
- **Physics:** `physics` in the rules for the whole round, `spells` for now and then, `areas` in a map
  layout for one place, a modifier for one weapon. All take the same kind of change, so a preset
  used twice gets a name in `sim/tuning.ts`, like `LOW_GRAVITY`.

## A surprise card

One entry in `CARDS` in `variants.ts`, plus its name in the decks of the modes that deal it.

- One card is one change, and its line has to be true in every mode that deals it.
- No kind of card (`loadout`, `crates`, `world`) may be more than half of a deck, or it comes up twice in a row.
- Run `--mixes` afterwards for each of those modes.
