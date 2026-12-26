# Add or change a block, weapon, modifier, switch or way to win

It must work in every mode and on every map, not only the one it is for. Shared
code asks `round.rules`, never which event it is; only `events/`, bot brains and
mode-specific visuals may.

## Make it a piece

- **Split the idea up.** "A sticky bomb for the heist mode" is a modifier, a thing to carry and
  a way to win. Each is worth more alone.
- **Its numbers go in `tuning.ts`,** and those a card or map may want to change also in `Physics` in
  `sim/physics.ts`. Then every recipe, card, spell and area can turn them.
- **How it behaves in a mode is a switch in `Rules`,** with a default that leaves the other modes as they are.
- **Give it to modes that are there already:** a card, a crate pool or a map. If none gets better
  from it, ask whether it is worth building.

## Files

Add its id in `src/party/sim/types.ts` and run `npx tsc -b`: for a weapon or event it
lists most of the files, for a block only the drawing. **It can't see these**, all in `src/party/`:

- **Block:** what it does is spread over `sim/terrain.ts` (what is solid, what a hook catches), `sim/motion.ts`, `sim/shots.ts`, `sim/queries.ts`, `sim/beachball.ts`, `sim/volleyball.ts`, `sim/boomerangs.ts`, and for bots `bots/survey.ts`, `bots/plans.ts`, `bots/threats.ts`, `bots/spots.ts` and `bots/carve.ts`. If it joins up with floor: `render/floors.ts`.
- **Weapon:** `sim/crates.ts` to have crates drop it, `shell/hints.ts`, `shell/sound/cues.ts`, `shell/rumble.ts`, and `bots/fight.ts` so that bots can use it, `bots/swat.ts` on a ball. It moves balls through `pushBall`.
- **Way to win:** try a `goal` in the rules first. Something new to count goes in `Goal`, `tallyOf` and `problemWith` in `sim/rules.ts`. Something new in the round is an event: a brain in `bots/`, chosen in `bots/index.ts` (without one, bots play it like `dry`). Then `shell/readouts.ts` if it has something new to show, `shell/headlines.ts`, `shell/hints.ts`, `shell/sound/cues.ts` and `.mode.<id>` and `.intro.<id>` in `style.css`. This is the expensive kind: look for a recipe that gets close first.

## Tests

- `sim/everywhere.ts` runs every event on every map, and `sim/mixing.test.ts` tries every
  piece in every event: add a new block or switch there.
- A weapon gets a row in `sim/interactions.test.ts`, which says what it does to everything
  else. `'gap'` in it means "should work, doesn't yet".

## Traps

- **Ask `physicsAt(round, spot)` in sim, bots and rendering.** Reading
  `round.physics` or tuning constants skips spells and areas. See
  `sim/physics.ts` for overrides. Body size (28 px) and tiles (32 px) stay fixed.
- **Ask `player.own` in `sim/` for what somebody was dealt.** What they hold may be from a crate.
- **Use the shot's mod after launch**, even if its owner changes.
- **Bots only know what they were taught**, so until they can use or avoid the piece,
  their numbers say nothing about it. See [bots.md](bots.md).
