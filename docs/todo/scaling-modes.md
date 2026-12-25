# On the way to 100 modes

What in the code still makes each new mode cost more than it should. The goal itself is in [party-plan.md](../party-plan.md), under **Vision**. Found by reading the code on 2026-12-25. None of it is agreed with the owner or started.

Temporary file: delete it once every point is done or dropped.

Fix one when the next mode runs into it, not all of them up front. In order of what they hold back:

- [ ] **Ways to win don't mix.** Each is one file in `sim/events/`. `teams` doesn't decide who wins, `strike: 'catch'` and `carrierOnly` only work in one event. So "Paint Fight in teams" or "zCatch with a ball" needs new code. Split them into parts: who is still in, what scores, when it ends, who wins. This decides most how different the modes can be. Plan: [mixable-wins.md](mixable-wins.md).
- [ ] **One mode is spread over many files:** rules, deck, words, icon, colours and tips (the list is in the skill's `recipe.md`). Put a recipe in one file that the rest reads.
- [ ] **The menu is almost full.** It has room for twelve cards and eleven are taken. It needs groups, pages or a list that scrolls.
- [ ] **Quick Play deals every mode before one comes back.** With 100, a mode the player loves is gone for many matches, and most new ones would run on `dry`, which it tries not to deal twice in a row. It needs groups and weights, and the ratings from G and B could feed those.
- [ ] **Every deck is written by hand.** A new card has to be added to each mode that wants it. A card could say what it needs, and join every deck it fits, like new modifiers join `POWERED`.
- [ ] **Maps belong to one event.** Others get them by hand, through `GUESTS` in `shell/match.ts`. A map could say what it has (water, two sides, a floor that stays), and a mode what it needs.
- [ ] **Physics presets have no home.** `LOW_GRAVITY` is the only one with a name; the others sit inside cards. A named list could be used by cards, recipes, maps and spells.
- [ ] **The screen and tips ask which event it is,** in `shell/hud.ts` and `shell/hints.ts`. Let them ask for what is there: a clock, a score, a bomb.
- [ ] **Bots have a brain for each way to win.** Without one they play it like `dry`. Splitting up the ways to win should split these too.
