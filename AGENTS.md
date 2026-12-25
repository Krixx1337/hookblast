# Hookblast

Two games in one repo. Know which one you are in:

- **Party** (`/`): `src/party`, on top of `packages/physics`. This is what we work on. Plan: [docs/party-plan.md](docs/party-plan.md), open work: [docs/todo/](docs/todo/). What the game should feel like, and how to judge an idea: [docs/DESIGN.md](docs/DESIGN.md). How long rounds, waits and breaks should be, and why: [docs/pacing.md](docs/pacing.md).
- **Classic** (`/classic.html`): `src/game`, `src/net` and most of `packages/`. Leave it alone unless asked.

For modes, maps, blocks, weapons and rules, read the [party-modes skill](.agents/skills/party-modes/SKILL.md) first.

## Commands

| | |
|---|---|
| `npm run dev` | Then `/party.html`. In its console: `party.start('dry', 'raft', 7, { loadout: ['hammer'], endless: true, crates: false })`. G or B after a round rates it, `party.notes()` lists those with what plays them again. `party.grid()` shows the tile lines and what you really collide with, red where a block is off the lines. `party.camera({ shared: 'group', zoom: [0.5, 1.25] })` tries another camera, `party.camera()` goes back. `party.motion({ stretch: { most: 0.5 } })` does the same for how speed shows |
| `npx tsc -b` | Types. No other flags: `--noEmit false` litters the sources with `.js` files |
| `npm run test:quick` | 8 s, after every change to code |
| `npm run test:party` | 40 s, once, when a piece is finished |
| `npm run bots -- <mode>` | 32 rounds by bots. The `[code]` of a mode only changes when its play or its events did |

## Where a new piece goes

Add its id in `src/party/sim/types.ts` and run `npx tsc -b`: for a weapon or event it lists most of the files, for a block only the drawing. **It can't see these:**

- **Block:** what it does is spread over `sim/terrain.ts`, `sim/queries.ts`, `sim/beachball.ts`, `sim/volleyball.ts`, `sim/boomerangs.ts`, and for bots `bots/survey.ts`, `bots/plans.ts`, `bots/threats.ts` and `bots/carve.ts`.
- **Weapon:** `sim/crates.ts` to have crates drop it, `shell/hints.ts`, `shell/sound/cues.ts`, `shell/rumble.ts`, and `bots/fight.ts` so that bots can use it, `bots/swat.ts` on a ball. It moves balls through `pushBall`. Its row in `sim/interactions.test.ts` says what it does to everything else.
- **Event:** a brain in `bots/`, chosen in `bots/index.ts` (without one, bots play it like `dry`). Then `shell/hud.ts`, `shell/headlines.ts`, `shell/hints.ts`, `shell/sound/cues.ts` and `.mode.<id>` and `.intro.<id>` in `style.css`.
- **Recipe or map:** see the skill.

## Rules

- The sim is deterministic: chance comes from `random(round)`, never `Math.random`.
- Bots import `sim/queries`, `tuning` and `types`, never `sim` itself.
- Shared code asks `round.rules`, not which event it is.
- Every new block, weapon or rule has to work in all modes.
- Ask before pushing or deploying.
