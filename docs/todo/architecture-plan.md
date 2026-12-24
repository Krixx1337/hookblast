# Sandbox architecture plan

**Temporary file:** delete it once every step is done or dropped.

From three independent audits on 2026-12-24 (simulation; modes, bots and presentation; AI workflow), run on `1b49357`. The claims behind steps 1–3 were rechecked in the source at `36dffad`, unless marked *(auditor)*: those rest on an auditor's own run. Step 3 was rewritten around variants the same day.

## Status after weapon modifiers

Live on `main`. Steps 1, 2, 3a, 3b, 3c, 3d, random bot temperaments, and from 3e the rating key and `--mixes` are in.

**Play and Events** open with a plain round. After that each scored mode deals one named change per round, except deciders. The cards in `src/party/shell/variants.ts` are written once, by what they change: loadout, crates or world. Each of the nine decks deals six to eight of them, never the same kind twice in a row. Saved queues carry over between matches. The old twist names still work in dev links, notes and the bot CLI.

**Next up** is the [playtest feedback](playtest-feedback.md), and dropping what the owner dislikes (3e). The Yank Orb (first built as Switcheroo) waits for the owner to play it, see [weapons-plan.md](weapons-plan.md). Step 4 only comes with the features that need it. Football's exploding goals have [their own plan](goal-explosion-plan.md).

**New in the decks** are Grab Bag (a random weapon each), Lucky Dip (one powered-up weapon for all), Power Crates, quick and freeze grenades, three boomerang rounds, Quick Bonks and Bouncy Lasers. Football, zCatch and Paint Fight can have crates now, but only on a crate card. Plain modes kept their play codes, except Last One Dry and Layer Cake, where the rare crate is now a weight.

**Left out after 160 bot rounds each:** Grab Bag in Paint Fight (grenades win 86%, as little else paints) and in zCatch (a hammer wins 43%, a boomerang 12%). One-Hit Boomerangs in Last One Dry went too: that is the Boomerang mode.

**Playtest notes** from 32 bot rounds per mix. One-hit grenades in Last One Dry and hammer zCatch lasted a median of 5 s and 12 s, so both stayed out. One-hit boomerangs lasted 18 s, grenade zCatch 16 s. Check whether those feel too fast. Moon Bounce Football draws in 6% of 160 rounds, so the 13% before was luck. Plain Sky Volley draws in 12% of 320, and its crate cards in about as many.

**Waiting for the owner to play**

- Try ten rounds of one Events card. Do the changes feel different enough?
- Two matches in a row: do the bots feel different?
- Rate rounds with G and B, then `copy(party.notes())`.

**Known and left as it is**

- Football bots ignore their temper, so they all play alike.
- Volleyball bots mostly stand about with boomerangs.
- Layer Cake bots stand about in 14% of rounds, up from 4% before the temperaments. Bonk & Freeze ties in 6%, up from 1%.
- G and B are keyboard only.

## Verdict: 6.5/10, before steps 1 and 2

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
- [x] **Bomb Tag kills 30 px off the side**, on open maps too (`events/fuse.ts`). Everywhere else only water does. The owner dropped it.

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

## The goal from here: variants

Every mode should have many variants, made by configuration, so that even the same mode plays differently next time. The owner finds out what is fun by playing.

What worked before 3a, tried with 32 bot rounds each on `9692634`:

| Idea | Before 3a |
|---|---|
| Last One Dry with lasers, boomerangs or strong hammers | Works by configuration. Boomerangs lean on the tide (33%) |
| Freeze grenades for everyone | Works |
| Other crate weapons, more crates | Works, but every weapon is equally likely, plus one `rare` |
| Paint Fight with hammers | Works |
| zCatch with grenades or hammers | **Broken: 100% ties.** Only a laser beam can catch |
| Volleyball with boomerangs | **Does nothing to the ball**, and the bot check still says "ok" |
| One freeze grenade in a crate among normal ones | **Impossible.** Freezing belongs to a weapon's name, for the whole round |
| A hammer with more reach or a faster swing | **Impossible.** Only its force can be changed |
| Different weapons per player | **Impossible.** There is one `weapon` for all |
| Random mixes | Four handwritten twists, in 20% of Quick Play's plain Last One Dry rounds. A mode picked from Events never varies |

So the layers in `rules.ts` are right. What was missing: hits that follow rules (done in 3a), weapons that carry modifiers, and something that deals mixes.

### Rules for all of step 3

- **A variant is data.** If one needs an `if` for its name, a block is missing.
- **Replace, don't add.** Each piece below names what it removes. Two systems for one thing is worse than either.
- **Chance is settled before the round.** The dealer turns it into plain `rules` in the fixture, so the sim, bots, tests and replays only see a concrete mix. Only what happens during a round (crates, who gets what) uses `random(round)`.
- **The plain version of every mode stays the same.** Its `[code]` in `npm run bots` may not change, unless events were renamed.

## 3. Variants (each piece is playable on its own)

### 3a. Hits follow rules, not weapon names

First, because it unlocks zCatch with anything.

- [x] One switch for what a hit on a rival does: `strike: 'throw' | 'catch' | 'out'`. **Removes** `catching` and `oneHit`.
- [x] All weapons report a hit on a rival the same way, and zCatch judges those instead of `beam` events. Keep today's fairness: hits in the same tick are all collected first.
- [x] Splash needs a limit, or grenades catch far too easily: only a solid hit catches or takes out. Start at half strength, one number in `tuning.ts`.
- [x] Bomb Tag passes on a hit with whatever the holder has, not only the hammer.
- [x] One way to push a ball: each ball event says how a push lands (`push` in `events/`), every weapon calls `pushBall`. Closes the four ball gaps.
- [x] Bots: zCatch uses its laser brain only with a laser, otherwise the normal fighting brain. Rough is fine.

**Done when** every `'gap'` in `sim/interactions.test.ts` is gone, `GAPS` and `IDLE` in `winnable.slow.test.ts` are empty, and `catch` with grenades has under 8% ties.

### 3b. Weapons carry modifiers

A **kit** is a weapon plus at most one modifier: `{ weapon: 'grenade', mod: 'freeze' }`. Players, crates and shots carry one, so a freeze grenade stays one in flight and when it gets deflected.

- [x] A typed `MODS` table. Each entry has a name, which weapons it fits, and either changed numbers (the existing `PhysicsChange`) or one effect.
- [x] Add hammer and laser numbers to `Physics`, so reach, reload and lunge can change like a grenade's.
- [x] Start with six: `freeze`, `strong`, `big`, `quick`, and the boomerang's `triple` and `bomb`. Its `giant` is `big`. **Removes** `Power`, `freeze.by` and the ice hammer's special case in `gummy.ts`. The boomerang code itself stays.
- [x] Every mod shows on the weapon: one shared tint or glow and a HUD badge per mod, not new art per combination.
- [x] Running out of ammo is its own setting. A weapon with `hold` never runs out by itself now, which would break Switcheroo too.

**Verified** in `interactions.test.ts` for all 12 compatible pairs. `mods.test.ts` checks that the shot retains its modifier after a deflection or parry. See `sim/mods.ts` for compatibility.

### 3c. Loadouts and crates draw from one kind of list

A **pool** is a list of weapons and kits, each with an optional weight: `['hammer', { weapon: 'laser', mod: 'freeze', weight: 0.25 }]`.

- [x] `loadout`: a pool, and `deal`: `same` for all, or `each` their own. **Removes** `weapon` and `mod`. In team modes both teams get the same two kits.
- [x] `crates.pool`. **Removes** `weapons` and `rare`. 3b already removed `powers`.
- [x] Crates change field by field, like `freeze` does, and `crates: false` turns them off.

**Verified** in `loadouts.slow.test.ts`: "random weapon each, rare powered-up crates" is one line and plays in every event. Football, zCatch and Paint Fight have spots for crates since 3d.

### 3d. The mixer: Play is one big shuffle

Agreed with the owner on 2026-12-24. The Play button deals a random mode, map and one change each round. Everything is in from the first match, nothing gets unlocked. A new weapon, mod or map is one line in a list, and Play starts using it.

- [x] Picks per mode covering weapons, crates, world changes and Bounty. Only Bounty needs a scoring flag.
- [x] One change per round. Each deck deals every pick before reshuffling.
- [x] Play and Events both keep the first round and deciders plain.
- [x] Bonk & Freeze and Boomerang stay as cards using the shared ingredient rules.
- [x] Dealer, tests and bot reports check mixes with `problemWith(event, rules)`.
- [x] The intro names the change and hints follow the current rules and equipment.
- [x] After 3c, group picks by loadout, crates and world, and use the new pools.

**Done when** ten rounds of any one mode in Events feel different, and each says why on its intro.

**Left out on purpose:** picking between two cards, a wheel, rounds that escalate, handicaps for the leader, themed matches. Add one only if playing shows that something is missing.

### 3e. Find the fun faster

- [x] `npm run bots -- <mode|all> --mixes`: 32 rounds of every card in every mode, worst first. Bots sift out broken mixes, they can't judge fun.
- [x] The bot check says when a weapon does nothing, as `winnable.slow.test.ts` does. It missed the volleyball case above.
- [x] A dev-only key after a round: G for good, B for bad. It saves the mix, map and seed in the browser, and `party.notes()` prints them, each with the `party.start(...)` line that plays it again.
- [ ] Drop or down-weight ingredients the owner dislikes. A small good deck beats a big one.

## Order

3a → random bot temperaments → good or bad key (3e) → small shuffle (3d) → 3b → Switcheroo → 3c → revisit 3d → 3e. Play after 3a (zCatch with grenades) and after 3c. If those aren't fun, change course before building the mixer.

The good or bad key from 3e comes early, right after the bot temperaments: it's small, and it makes every playtest count.

Switcheroo from [weapons-plan.md](weapons-plan.md) comes right after 3b, as a crate drop. It's strange enough to show whether the blocks are too narrow, before the mixer is built on them. The other new weapons come after 3c.

## 4. Build only together with the feature that needs it

| Feature | Block to build with it |
|---|---|
| Switcheroo | Small bot tables: how to use a weapon, whom to chase, what is dangerous |
| Tow Rocket | One hook system for rivals, crates, balls and moving objects. **Highest risk to feel:** record today's hooks first and match them |
| Wind, slow time | Areas that push, and that also affect balls, crates and timber |
| Next timed or zone mode | A shared clock, and an objective spot that bots understand |
| Next block | One traits table per block kind: solid, standable, hookable, stops shots, stops balls. Replaces lists in `terrain.ts`, `beachball.ts`, `volleyball.ts`, `queries.ts` and `bots/survey.ts` |
| Teams in a mode that has none | UI, seating and who wins ask `rules.teams` and `round.ball`, not the event's name |

## Leave alone

- `packages/physics` and the Teeworlds reference tests, `physicsAt`, the layering in `rules.ts`, the round's event list, arena grid helpers, bot rehearsal, `npm run bots`.
- The different flight of the two balls. Share how they get hit, not how they fly.
- `boomerangs.ts`, `app.ts` and `effects.ts`: long, but they hang together.

## Don't build

- An entity-component system, plugin system or scripting language for modes. The compiler already lists what is missing wherever a typed table is used.
- Free stacking of modifiers. One per kit until playing shows that two are fun.
- A rule engine for which ingredients go together. One function with a few checks is enough.
- A custom-game screen for players. Mixing is for whoever builds the game.
- One big weapon definition with simulation, art, sound and bots in it.
- A general physics engine, or code shared with Classic.

## Not checked

The original audit did not cover the browser or performance. The small shuffle was checked in Edge at 1280x720 through Play and Events. Classic and the server were not audited. The freeze feature landed during the audit and was only read as a diff.
