# Hookblast Party: the plan

What the game is meant to be, and what the owner agreed to. What is in it right now is in the code, and the [party-modes skill](../.agents/skills/party-modes/SKILL.md) says where.

A party game with Teeworlds-style movement. Short rounds, one hook, one trigger, and a different reason to fly every round. The longer idea list (more minigames, worlds and objects) is in this file's first commit on `feat/party-mvp`.

**The bar.** Solo against bots has to be fun for many matches in a row. Every choice should fight sameness, waiting and weightless hits.

## Vision: a sandbox of building blocks

Party is a box of pieces that fit together, and a mode is one way to put them together. An AI agent should be able to make a new mini-game, map, weapon, tile, physics preset or rule quickly, mostly out of what is there. The long-term goal is 100 mini-games or more that really play differently, without getting slower to build or harder to look after.

1. **Mix first, build second.** New code is for what no mix can do.
2. **Build pieces, not features.** What a mode needs and doesn't have becomes a block, weapon, modifier, switch or number that every mode can use. Only how to win belongs to one mode.
3. **Every new piece makes old modes better too.** It works in all of them from the first day, and goes into the cards, crates or maps where it is fun.
4. **Variants are settings.** A mode changes from round to round through cards, map layouts, dealt weapons and physics, picked by chance from the round's seed. Never through a copy of its code.
5. **Different means a different thing to do.** The same fight with other numbers is a card, not a mode. A new mode needs a sentence that fits no other.
6. **Big box, small hands.** Pieces can keep coming, but the player still only moves, jumps, aims, fires and hooks, and gets a new mode from one line of text.

100 is what the box should be able to hold, not a quota: a mode that isn't fun goes, and its pieces stay. What still stands in the way is in [scaling-modes.md](todo/scaling-modes.md).

## Agreed with the owner

- Main focus is one human against three bots. Couch play for 1–4 works too, with bots in the empty seats.
- Many small modes, mixed from the same pieces. It started with Last One Dry and Sky Volley, and new ones begin as a recipe or a prototype that the owner plays and keeps or drops. Prototypes to try go in Quick Play, as that is the button the owner presses, but ask before adding one.
- Mixing the pieces is for whoever builds the game: no custom-game screen for players.
- Movement stays familiar to Teeworlds players, and novelty goes elsewhere. Hooks also grab rivals, and have no cooldown or limit.
- No invisible walls. Going off the side isn't death, only water is, so people can fight their way back.
- Several weapons, each of which also changes how you move.
- Keyboard and mouse or controller, for every screen. No mobile.
- Maps can be any size, and the screen never limits them. Alone, the camera follows you by default; other cameras are set per mode. Today's maps are 1920×1080 world pixels, except the playground. At 100% zoom that is also how much you see: the owner found 1280×720 far too small and zoomed in.
- Maps are roomy. Too much chaos is a known complaint about Last One Dry, so new ideas go in one at a time.
- Teeworlds proportions: one 32 px tile is about one player (the body is 28 px). Arenas are laid out on that grid.
- The picture fills any window shape. Other shapes than 16:9 show more of the world, never bars or margins.
- Gummy characters in the inflatable water park.
- Runs on Cloudflare Workers Free as static files. No online play, accounts or progression.
- Party is the home page. Classic stays at `/classic.html` with its existing saves.

## Modes

All of them are in Quick Play. Their names and goals are in `src/party/shell/words.ts`, how to win under `goal` in `src/party/sim/rules.ts`, what each brings along in `src/party/sim/events/`, and the ones mixed from others in `RECIPES` in `src/party/shell/match.ts`. What the owner thinks of each is in [playtest-feedback.md](todo/playtest-feedback.md).

- **Don’t get knocked out or caught:** Last One Dry, Layer Cake, Bonk & Freeze, Boomerang, Bomb Tag, zCatch
- **Two against two, with a ball:** Sky Volley, Hook Football
- **For points, and nobody goes out:** Paint Fight, Splash Count, Spear Joust

**Tried and dropped:** Vortex Pull, Recoil Duel, Meteor Shower, Moon Bounce and Partner Splash. The last three were Last One Dry with one thing changed. Low gravity and pairs live on as cards.

After the first round of a match, nearly every round has a surprise card that changes one thing. They are in `src/party/shell/variants.ts`.

### Last One Dry

Four players, one life, last one standing. The mode most others borrow from.

- **Hits build up.** Each hit raises your *wobble*, and wobble makes later hits launch you further. Fresh players survive a clean hit; a wobbly one flies off. A knockout should take about 4–8 hits. Wobble must be readable from the character alone.
- **The floor breaks.** Blasts tear holes in brittle sections, including under the shooter. Permanent anchors stay for hooks, never as a safe place to stand.
- **Hook rivals.** Grab and drag them, let go to fling them. The hold is short.
- **Crates** float down with a clear warning, somewhere worth fighting over.
- **Water rises** late in the round, so it always ends.
- **Out is not over.** An eliminated player floats back in a rubber duck and lobs water balloons that shove survivors but never break floor or raise wobble. If every human is out, they can also hurry the rest of the round along.
- **Ties** only when the last players fall on the same tick.

### Sky Volley

2v2 with a beach ball. Each time the ball crosses the net it heats up: smashes start weak and end up fierce, and the ball flies faster, until someone misses. Land the ball on their floor. Bodies bump it, blasts smash it, hooks pull it, players stay on their half. Your teammate covers for you but leaves you the reachable balls. An idle player should almost never win.

## Bots

Same inputs, physics and information as a human. No cheating. Easy, Normal and Hard change reaction, aim error and decision quality.

Pip, Zest, Mochi and Taffy keep their names and looks, not their character. Each match every bot rolls a new temper and keeps it until the match ends (`src/party/bots/temper.ts`): how close it fights, how careful it is, how much it likes hooks, crates, blast jumps and shooting the floor. And who it goes after:

| After | Goes for |
|---|---|
| Leader | Whoever is winning |
| Near | Whoever is close, best of all in the air |
| Floor | Whoever stands on floor that breaks |
| Wobbly | Whoever is easiest to finish |

Difficulty is how well a bot plays, temper is how. One never changes the other.

They fight each other as much as you, and make mistakes a human would.

## Match

Quick Play deals every mode once before any comes back, and avoids two of a kind in a row, such as two ball games. A round win is one point, in teams for both partners. First to four wins, and a tie at the top goes to a Last One Dry decider. The very first match of somebody playing alone goes to three. Rematch is instant. How long rounds, breaks and matches should be, and why, is in [pacing.md](pacing.md).

Each mode can also be played alone, plus a free Playground: any weapon with any modifier (`1`–`5` or the D-pad), `R` to start over, and in the pause menu the real football pitch and volleyball court without a clock or score.

## A mode is good when

- A whole match works from start to rematch on each input type.
- Bots play it healthily. What that means in numbers is in [try-a-mix.md](../.agents/skills/party-modes/references/try-a-mix.md).
- An idle player almost never wins. Easy is beatable by a weak player, Hard is not.
- Smooth with four players and everything on screen.
- The owner and friends want a rematch.
