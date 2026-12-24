# Hookblast

Two games in one repo. Know which one you are in:

- **Party** (`/`): `src/party`, on top of `packages/physics`. This is what we work on. Plan: [docs/party-plan.md](docs/party-plan.md), open work: [docs/todo/](docs/todo/).
- **Classic** (`/classic.html`): `src/game`, `src/net` and most of `packages/`. Leave it alone unless asked.

For modes, maps, blocks, weapons and rules, read the [party-modes skill](.agents/skills/party-modes/SKILL.md) first.

## Commands

| | |
|---|---|
| `npm run dev` | Then `/party.html`. In its console: `party.start('dry', 'raft', 7, { weapon: 'hammer', endless: true, crates: undefined })` |
| `npx tsc -b` | Types. No other flags: `--noEmit false` litters the sources with `.js` files |
| `npm run test:quick` | 8 s, after every change to code |
| `npm run test:party` | 40 s, once, when a piece is finished |
| `npm run bots -- <mode>` | 32 rounds by bots. The `[code]` of a mode only changes when its play did |

## Where a new piece goes

Add its id in `src/party/sim/types.ts` and run `npx tsc -b`: it lists most of the files. **It can't see these:**

- **Block:** what it does is spread over `sim/terrain.ts`, `sim/queries.ts`, `sim/beachball.ts`, `sim/volleyball.ts`, `sim/boomerangs.ts`, and `bots/survey.ts` for how bots move on it.
- **Weapon:** `sim/crates.ts` to have crates drop it, `shell/hints.ts`, `shell/sound/cues.ts`, `shell/rumble.ts`, and `bots/fight.ts` so that bots can use it. Its row in `sim/interactions.test.ts` says what it does to everything else.
- **Event:** a brain in `bots/`, chosen in `bots/mind.ts`. Then `shell/hud.ts`, `shell/headlines.ts`, `shell/hints.ts`, `shell/sound/cues.ts` and `.mode.<id>` and `.intro.<id>` in `style.css`.
- **Recipe or map:** see the skill.

## Rules

- The sim is deterministic: chance comes from `random(round)`, never `Math.random`.
- Bots import `sim/queries`, `tuning` and `types`, never `sim` itself.
- Shared code asks `round.rules`, not which event it is.
- Every new block, weapon or rule has to work in all modes.
- `.ai/`, `docs/STATUS.md` and `docs/assets/party-directions.png` are the owner's own files. Don't commit them.
- Ask before pushing or deploying.
