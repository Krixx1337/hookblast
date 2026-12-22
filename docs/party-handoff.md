# Hookblast Party: handoff

Written 2026-12-23, at `edfaa1b` on `feat/party-mvp`. Nothing on this branch is pushed or deployed.

**Party is playable from the menus to the podium, but it isn't finished.** Finish the list below before adding anything new. No person has given feedback on the current version's fun yet.

- What we are building, and the bar for "done": [party-plan.md](party-plan.md)
- The original long idea list: `git show 9a9f5d8:docs/party-plan.md`

## Try it

`npm run dev`, then open `/party.html`. In dev builds the console has `party.start('dry', 'raft')`, `party.start('volley')`, `party.win(0)` and `party.open('settings')`.

## What exists

- **Last One Dry** in five arenas and **Sky Volley** (2v2), plus a free Playground.
- Grenade, scatter cannon and vortex. Rubber ducks for eliminated players.
- Four bot personalities, three difficulties, couch play for 1 to 4.
- Menus, sound, music, awards, saved settings. Keyboard and mouse, or controller.

| Folder in `src/party` | Holds |
|---|---|
| `sim/` | Rules, arenas, weapons, hazards. Seeded, 60 steps a second. `types.ts` is the contract, `tuning.ts` the numbers |
| `bots/` | One file per personality, `skill.ts` for difficulty, `report.ts` for measuring |
| `render/` | Everything drawn |
| `shell/` | Match flow, menus, input, sound, saves |

Bots import `../sim/queries` and `../sim/tuning`, never `../sim`: that makes an import cycle.

## Finish this first

1. **Try the latest fixes in a browser.** `ad2e4ba` passes the typecheck and existing tests, but nobody has run these: Escape closes pause, the last knockout plays out, unplugging one or two controllers, losing focus in the round intro.
2. **Re-measure the bots.** `f01e61f` changed the rules: a direct grenade now breaks a hook and blocks a new one for 24 ticks, and each volley side gets one hook-yank until the ball crosses the net. All earlier win rates are out of date. Run `npx tsx src/party/bots/report.ts [arenas] [difficulties] [rounds]`.
3. **Fix Easy.** It is easier mostly because bots ignore the person (6–13% of their targeting). Lower `mercy` in `skill.ts` and make the bots clumsier instead.
4. **Teach volley bots the yank limit** (`round.rally.tugged`). They may still try a useless second one.
5. **Full check.** `npm run build`, all tests, complete matches with each input type, other window shapes, frame time in a busy round, memory over a long session. Somebody has to listen to the sound and hold a real controller.
6. **Swap the home page.** Party at `/`, Heist at `/heist.html`, Classic stays at `/classic.html`. Touches `index.html`, `vite.config.ts` and `src/party/shell/links.ts`. Check that old saves still work.
7. **Play it with friends, then ask the owner** before pushing or deploying.

### Known and left alone

- A hook can miss a rival under 30 px away. Rare.
- A bowled-over player can still grab someone on that same tick.
- The first player always gets the front volley spawn.
- Unsupported controllers get no explanation on screen.

### Traps

- `packages/server/src/MatchRoom.test.ts` already failed before Party.
- `npm run build` rewrites `spritesheet-tiles-double.json` and `src/game/maps/generated/visuals.ts`. Restore them if only line endings changed.
- `.ai/`, `docs/STATUS.md` and `docs/assets/party-directions.png` are the owner's untracked files. Don't commit them.
- The owner disliked the earlier prototype (`feat/party-playground`). Don't use it as a reference for look or feel.

## What to build next

These are recommendations; the owner has not approved them. The risk to beat is "boring quick", so each one should change how a round plays, not just how it looks.

### 1. Sabotage: the arena changes during a match

A small version of *Build & Sabotage* from the original plan. Between Last One Dry rounds, whoever is last picks one of three objects and places it in one of a few marked spots. It stays for the match.

- **Why first:** it makes every match different, gives the loser something fun, and can start with objects we already have: bumper, geyser, swinging weight, anchor, brittle floor.
- **Needs a rule change:** matches never repeat an arena back to back today. This mode should stay in one arena, or carry the objects along.
- **Main risk:** bots getting lost in a changed arena. Start with one arena and a few safe spots.
- **Keep it if** people talk about what somebody placed and ask for a rematch.

### 2. A third event: Fuse Crew

2v2 with a lit bomb: keep it on their side when it blows. It gives hooks and blasts a new job, and can borrow volley's teams and ball physics. Build it after Sabotage, because a third event also needs its own bot behaviour.

### 3. A returning blade, as a crate weapon

*Return Address* from the original plan, but as a weapon first. Swing to bend its path back into someone. If people love it, give it its own event.

### 4. A second world: Volcano

Do this once the rules hold up. New look, plus one new interaction such as eruptions that break the floor.

### Not now

| Idea | Why |
|---|---|
| Ring Out, Demolition Derby | Already merged into Last One Dry |
| Rising Static | The rising water covers most of it |
| Switch Run, Bell Tower | Racing removes the fighting, which is the best part |
| Freight Escape, Smash & Grab | Too much to explain for a one-minute round |
| Bounty Bounce | Try it later as a round twist: the leader wears a crown worth double |
| Last Train | Good candidate for a fourth event |
| Online play, map editor, progression | Expensive, and they don't fix a boring round |
