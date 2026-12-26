# Docs

Start here. How to work in the code, with its commands and rules, is in [AGENTS.md](../AGENTS.md).

## What is where

| You want to | Read |
|---|---|
| Judge whether an idea fits the game | [DESIGN.md](DESIGN.md): the feel, the pillars, what goes wrong. Its mechanics and architecture are about Classic |
| Know the vision for Party, and what was agreed with the owner | [party-plan.md](party-plan.md) |
| Change how long rounds, waits, breaks or matches take | [pacing.md](pacing.md) |
| Shape a map | [map-design-lessons.md](map-design-lessons.md). Map files of Classic: [maps/README.md](../maps/README.md) |
| Build or tune a mode, map, block or weapon | [party-modes skill](../.agents/skills/party-modes/SKILL.md) |
| Use the Kenney tiles in Classic | [assets/kenney-new-platformer-tiles.md](assets/kenney-new-platformer-tiles.md) |
| Change a picture in the README | [scripts/readme/build.mjs](../scripts/readme/build.mjs): one command draws and films them all |
| Host the game, or run Classic online | [hosting.md](hosting.md) |
| Work on a package of Classic | [game-core](../packages/game-core/README.md), [physics](../packages/physics/README.md) (Party uses it too), [server](../packages/server/README.md) |

**Open work**, in [`todo/`](todo/). Each file goes once it is done:

- [playtest-feedback.md](todo/playtest-feedback.md): what the owner said after playing, by mode
- [scaling-modes.md](todo/scaling-modes.md): what stands in the way of 100 modes
- [mixable-wins.md](todo/mixable-wins.md): plan to split up ways to win, so they can be combined
- [weapons-plan.md](todo/weapons-plan.md): weapons still to build
- [camera-plan.md](todo/camera-plan.md): what is left of the camera and map sizes
- [hud-plan.md](todo/hud-plan.md): audit of the HUD, and the plan to fix it

**Old:** [`archive/`](archive/) is history, not the spec. So far that is the [first design](archive/early-mvp-design.md). Pictures are in `assets/` and `media/`.

## One fact, one home

Every fact is written down in one place, and everything else links there. Two copies drift apart, and then nobody knows which one is right.

| What it is | Its home |
|---|---|
| A number, a list of modes, maps or weapons, how something works | The code. A doc says why, and names the file |
| How something measures right now | The tool that measures it, such as `npm run bots` |
| Why it is this way, what was tried, what failed | A doc on that topic, here |
| What the owner agreed to for Party | `party-plan.md` |
| Steps and traps when building | The skill |
| Commands, and rules for all code | `AGENTS.md` |
| Something still to do or to be played | A file in `todo/` |
| What changed when | Git history |

When two places disagree, the code shows what the game does now, and what the owner said last decides what it should do. Fix the wrong one in the same change.

## Adding or changing a doc

- **Add to a doc that exists** before starting a new one. A new one needs a topic that will still matter in months, and a line in the table above.
- **Say how sure it is:** measured by bots, played by the owner, or only an idea. Bots can't say what is fun.
- **Date a snapshot.** Numbers copied out of a tool are only true for that day.
- **Finishing a todo:** move what lasts to its home, then delete the file. Git keeps the rest.
- **Moving or deleting a doc:** search the repo for its name and fix the links, also in code comments.
- **Short.** Leave out what somebody would find in the code just as fast.
