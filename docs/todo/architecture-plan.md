# Sandbox architecture plan

**Temporary file:** delete it once every step is done or dropped.

From three independent audits on 2026-12-24 (simulation; modes, bots and presentation; AI workflow), run on `1b49357`. The claims behind steps 1–3 were rechecked in the source at `36dffad`, unless marked *(auditor)*: those rest on an auditor's own run. Steps 1 and 2 are done, apart from one question for the owner.

## Verdict: 6.5/10

Cheap to remix, expensive to extend. Recipes, rules, physics and maps are real building blocks. Weapons, balls, hooks and win conditions only partly are. The biggest problem for AI agents is silence: a half-finished feature can pass every check. No rewrite is needed.

| Area | Score | Why |
|---|---|---|
| Physics | 8 | Pinned Teeworlds core, and `physicsAt` works everywhere |
| Maps | 8 | Declarative, about 5 files, best tests in the repo |
| Rendering, sound | 7 | Well split, but some omissions draw nothing |
| Game modes, recipes | 6.5 | Recipes are data; UI often asks for the mode's name, not its rules |
| Environment, blocks | 6 | Good pieces, but a block's traits are spread over many files |
| Bots | 6 | Movement is reusable; weapon and goal knowledge is not |
| Tests, docs for agents | 6 | Fast, but mostly prove "doesn't crash" |
| Weapons | 5 | Clean interface; what a hit does depends on the weapon's name |
| Hooks and interactions | 4 | Every hookable thing has its own system |

Cost of the latest mechanic: freezing, its recipe and the Icebox map touched 51 files (+840 lines).

## 1. Fix what is broken or about to break (small)

- [x] **Quick Play can hang the tab.** `shell/match.ts`, `take()` reshuffles without a limit until no neighbours are `alike`. With 4 of 9 modes on `dry` it still works; two more `dry` recipes make some orders impossible. Cap the tries, take the best order, test a lopsided list.
- [x] **`endless` with default crates takes the crate weapon away at once.** `rearm` only respects `crates.lasts`. Give it a default.
- [x] **`dry` on a map without water** ends in broken positions *(auditor)*. Guard `round.water!` in `events/dry.ts`.
- [x] **Bomb Tag reuses the ball's `touch` event**, so passes count as smashes in awards and hints. Give it its own event.
- [x] **A hammer takes over a partner's grenade.** Add a `mates` check in `weapons/hammer.ts`.
- [x] **`npm test` also runs old agent worktrees** *(auditor)*. Exclude `.claude/worktrees` in `vite.config.ts`.
- [ ] **Owner decides:** Bomb Tag kills 30 px off the side, on open maps too (`events/fuse.ts`). Everywhere else only water does.

## 2. Make mistakes loud (small to medium)

The best value for AI-assisted work. Do it before new content.

- [x] Take the event and weapon lists in `mixing.test.ts` from the registries, not by hand.
- [x] Test every weapon against every target (rival, both balls, tile, weight, shot) and every win condition. Write down "intentionally nothing" where that is the design.
- [x] Test that somebody can win each event with each weapon it allows.
- [x] Test that every mode has a menu card, an icon and a colour.
- [x] Exhaustive checks for block kinds in `render/blocks.ts` and shot kinds in `sim/shots.ts`, where anything unknown now explodes as a grenade.
- [x] Bot check: judge round length and tide in every mode. Length is only judged for `boomerang` now.
- [x] Let `party.start` take rules, so an agent can look at a mix without building a recipe.
- [x] A short `AGENTS.md`: Party is `src/party`; Classic is `src/game`, `src/net` and most of `packages/`. Add the commands and "touch these files" lists for a block, weapon and event. Archive `docs/party-handoff.md`.

## 3. Share the pieces that only look shared (medium)

The gaps are listed in `sim/interactions.test.ts`, which fails as soon as one closes. Keep today's numbers, so nothing feels different. Compare `npm run bots` before and after.

- [ ] **What a hit does comes from rules, not weapon names.** Bomb Tag passes only on hammer hits, zCatch catches only with lasers, `oneHit` works only for boomerangs. Copy `freeze.by`, which already does this right.
- [ ] **One way to push a ball.** Boomerang and laser ignore both balls, and a hammer uses volley's spike in football. Each ball event says how a push lands; every weapon calls the same function.
- [ ] **One traits table per block kind:** solid, standable, hookable, stops shots, stops balls. Replaces lists in `terrain.ts`, `beachball.ts`, `volleyball.ts`, `queries.ts` and `bots/survey.ts`.
- [ ] **UI follows rules.** Ask `rules.teams`, `rules.deadly` and `round.ball` in HUD, headlines, hints, mood, stage and seating, not the event's name.
- [ ] **Running out of ammo is its own setting.** A weapon with `hold` now never runs out by itself, which would break Switcheroo's second press.

## 4. Build only together with the feature that needs it

| Feature | Block to build with it |
|---|---|
| Switcheroo | Small bot tables: how to use a weapon, whom to chase, what is dangerous |
| Tow Rocket | One hook system for rivals, crates, balls and moving objects. **Highest risk to feel:** record today's hooks first and match them |
| Wind, slow time | Areas that push, and that also affect balls, crates and timber |
| Next timed or zone mode | A shared clock, and an objective spot that bots understand |

## Leave alone

- `packages/physics` and the Teeworlds reference tests, `physicsAt`, the layering in `rules.ts`, the round's event list, arena grid helpers, bot rehearsal, `npm run bots`.
- The different flight of the two balls. Share how they get hit, not how they fly.
- `boomerangs.ts`, `app.ts` and `effects.ts`: long, but they hang together.

## Don't build

- An entity-component system, plugin system or scripting language for modes. The compiler already lists what is missing wherever a typed table is used.
- One big weapon definition with simulation, art, sound and bots in it.
- A general physics engine, or code shared with Classic.

## Not checked

Nobody looked at the game in a browser or measured performance. Classic and the server were not audited. The freeze feature landed during the audit and was only read as a diff.
