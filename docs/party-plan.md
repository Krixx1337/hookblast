# Hookblast Party: MVP

A party game with Teeworlds-style movement. Short rounds, one hook, one trigger, and a different reason to fly every round. The longer idea list (more minigames, worlds and objects) is in this file's first commit on `feat/party-mvp`.

**The bar.** Solo against bots has to be fun for many matches in a row. Every choice should fight sameness, waiting and weightless hits.

## Agreed with the owner

- Main focus is one human against three bots. Couch play for 1–4 follows in the same MVP, with bots in the empty seats.
- Two events: **Last One Dry** and **Sky Volley**. More come only once these are fun.
- Movement stays familiar to Teeworlds players. Hooks also grab rivals.
- Several weapons, each of which also changes how you move.
- Keyboard and mouse or controller, for every screen. No mobile.
- Maps can be any size, and the screen never limits them. Alone, the camera follows you by default; other cameras are set per mode. Today's maps are 1920×1080 world pixels, except the playground. At 100% zoom that is also how much you see: the owner found 1280×720 far too small and zoomed in.
- Teeworlds proportions: one 32 px tile is about one player (the body is 28 px). Arenas are laid out on that grid.
- The picture fills any window shape. Other shapes than 16:9 show more of the world, never bars or margins.
- Gummy characters in the inflatable water park.
- Runs on Cloudflare Workers Free as static files. No online play, accounts or progression.
- Party is the home page. Classic stays at `/classic.html` with its existing saves.

## Last One Dry

Four players, one life, last one standing. Most rounds last 20–40 seconds.

- **Hits build up.** Each hit raises your *wobble*, and wobble makes later hits launch you further. Fresh players survive a clean hit; a wobbly one flies off. A knockout should take about 4–8 hits. Wobble must be readable from the character alone.
- **The floor breaks.** Blasts tear holes in brittle sections, including under the shooter. Permanent anchors stay for hooks, never as a safe place to stand.
- **Hook rivals.** Grab and drag them, let go to fling them. The hold is short, and the same victim can't be grabbed again at once.
- **Water rises** late in the round, so it always ends.
- **Out is not over.** An eliminated player floats back in a rubber duck and lobs water balloons that shove survivors but never break floor or raise wobble. If every human is out, they can also skip to the next round.
- **Ties** only when the last players fall on the same tick.

### Weapons

| Weapon | As a weapon | As movement |
|---|---|---|
| Grenade (always) | Blast and break floor | Blast jump |

Crates float down with a clear warning, somewhere worth fighting over.

### Arenas

1. **The Raft.** One broad breakable deck. The plain one.
2. **Bumper Pool.** Bouncy walls and bumpers return players and grenades.
3. **Lazy River.** Rafts drift, and carry riders and hooks.
4. **Geyser Grounds.** Water jets erupt after a warning. They launch players and grenades.
5. **Swing Set.** Little floor, swinging weights to hook.

## Sky Volley

2v2 with a beach ball, first to three, 45 seconds. Rallies get faster the longer they go. Land the ball on their floor. Bodies bump it, blasts smash it, players stay on their half. Your teammate covers for you but leaves you the reachable balls. An idle player should almost never win.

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

Quick Play mixes events, never the same arena twice in a row, about two Last One Dry rounds to one Sky Volley. A round win is one point (volley pays both teammates). First to four wins; a tie at four goes to a Last One Dry decider. The very first match of somebody playing alone goes to three. Couch matches always go to four. Between two fights there are 6 to 7 seconds, countdown included. Rematch is instant. Each event can also be played alone, plus a free Playground: any weapon with any modifier (`1`–`5` or the D-pad), `R` to start over, and in the pause menu the real football pitch and volleyball court without a clock or score.

## Done when

- A whole match works from start to rematch on each input type.
- Bot matches show: 4–8 hits per knockout, under 5% ties, hooks used often, every arena finishes, no bot stuck.
- An idle player almost never wins. Easy is beatable by a weak player, Hard is not.
- Smooth with four players and everything on screen.
- The owner and friends want a rematch.
