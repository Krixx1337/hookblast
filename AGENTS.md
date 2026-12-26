# Hookblast

Two games in one repo. Know which one you are in:

- **Party** (`/`): `src/party`, on top of `packages/physics`. This is what we work on. Plan: [docs/party-plan.md](docs/party-plan.md), open work: [docs/todo/](docs/todo/). What the game should feel like, and how to judge an idea: [docs/DESIGN.md](docs/DESIGN.md). All docs, and where a new fact belongs: [docs/README.md](docs/README.md).
- **Classic** (`/classic.html`): `src/game`, `src/net` and most of `packages/`. Leave it alone unless asked.

For modes, maps, blocks, weapons and rules, read the [party-modes skill](.agents/skills/party-modes/SKILL.md) first. The compiler doesn't find every file that a new block, weapon or event needs: [new-piece.md](.agents/skills/party-modes/references/new-piece.md) lists the rest.

## Commands

| | |
|---|---|
| `npm run dev` | Then `/party.html`. In its console: `party.start('dry', 'raft', 7, { loadout: ['hammer'], endless: true, crates: false })`. G or B after a round rates it, `party.notes()` lists those with what plays them again. `party.grid()` shows the tile lines and what you really collide with, red where a block is off the lines. `party.camera({ shared: 'group', zoom: [0.5, 1.25] })` tries another camera, `party.camera()` goes back. `party.motion({ stretch: { most: 0.5 } })` does the same for how speed shows |
| `npx tsc -b` | Types. No other flags: `--noEmit false` litters the sources with `.js` files |
| `npm run test:quick` | 8 s, after every change to code |
| `npm run test:party` | 40 s, once, when a piece is finished |
| `npm run bots -- <mode>` | 32 rounds by bots. The `[code]` of a mode only changes when its play or its events did |

## Rules

- The sim is deterministic: chance comes from `random(round)`, never `Math.random`.
- Bots import `sim/queries`, `tuning` and `types`, never `sim` itself.
- Shared code asks `round.rules`, not which event it is.
- Party is a sandbox of building blocks, meant to grow to 100 modes and more. Mix what is there before you write code, and build what is missing as a piece that works in all modes. Why: **Vision** in [party-plan.md](docs/party-plan.md).
- Party and the shared tools stay on the latest stable major versions: one upgrade per commit, with types, build and tests. Leave what only Classic uses alone, such as Colyseus and DiceBear. `@fontsource` stays on 5: version 6 drops the `.woff` files that [scripts/readme](scripts/readme/kit.ts) reads.
- Ask before pushing or deploying.
