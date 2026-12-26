# Playtest feedback

**Temporary file:** delete it once every point is done or dropped.

From the owner's playtest on 2026-12-24, on the live version (`9697657`). Ticked points are built. "Why" comes from reading the code. The ideas are proposals until the owner has played them.

| | Mode | Verdict | To do |
|---|---|---|---|
| 1 | Last One Dry | Kinda bad: hard to push or kill anyone | Stronger hits |
| 2 | Layer Cake | Needs two maps, both fully destructible | Floor done, second map open |
| 3 | Bonk & Freeze | Pretty good | – |
| 4 | Boomerang | Pretty good | – |
| 5 | Sky Volley | Pretty good, but the hook on the ball feels weird | Built: hook it like a player |
| 6 | Bomb Tag | Not bad, but unclear passes and little to do without the bomb | Clear passes first, then something to do |
| 7 | Hook Football | Mostly good | – |
| 8 | zCatch | Mostly good | – |
| 9 | Paint Fight | Too boring, players should be able to mess with each other | Hits that matter |

## Order

Small and sure things first, one at a time, each played before the next:

1. ~~Bomb Tag: make a pass clear~~ done
2. Last One Dry: stronger hits, built, waits for the owner to play it
3. Paint Fight: harder hits were still boring, so now one good hit pops a rival, built, waits for the owner to play it
4. Layer Cake: no solid floor, built, waits for the owner to play it
5. Sky Volley: hook the ball like a player, done
6. Layer Cake: second map
7. Bomb Tag: something to do without the bomb, built, waits for the owner to play it
8. Shorter rounds and breaks, built, waits for the owner to play it

## Shorter rounds and breaks (built, waits for the owner to play it)

**Why, and what was tried:** [pacing.md](../pacing.md). Once this is played, put the verdict there.

- [x] First to 4 points instead of 5. Somebody's very first match alone goes to 3, so they see a podium and a rematch soon. Both numbers are at `POINTS_TO_WIN` in `shell/match.ts`.
- [x] Breaks of 6 to 7 s (`shell/pace.ts`): the card before a round is long only for a mode that is new in this match, the countdown takes 1.5 s, the score 1.8 s. The score that decides the match keeps its 2.6 s.
- [x] Last One Dry, Layer Cake and Bonk & Freeze: the water rises about 5 s earlier.
- [x] Hook Football: first to 2 goals, in 45 s.
- [x] Sky Volley: 45 s, and rallies get faster sooner.
- [x] zCatch: 45 s. For the last 15 nobody is freed any more, and whoever catches a catcher takes over everyone they had.
- [x] zCatch: alone and caught, the round soon runs three times as fast until you are free. On a couch, once everybody is caught and somebody holds jump.

**Good when** you want another round before the score is gone. **Too short when** you miss who scored, or what the next surprise is.

## 1. Last One Dry: hits don't get anyone out

**Why:** three things add up.

- A grenade is one of the weakest hits: 520 on a fresh player, a hammer has 780 in this mode, 600 in the others. It only gets strong after several hits (`HITS` in `tuning.ts`). The plan wanted 4–8 hits per knockout.
- Whoever gets thrown off gets their air jump back (`spareJump`).
- Hooks have no limit, so nearly everyone makes it back.

- [x] Grenades throw 60% harder, in this mode only (`DRY_GRENADE`). Layer Cake and Bonk & Freeze keep the usual ones. All three keep the harder hammer (`DRY_HAMMER`), which got softer everywhere else.

**What bots showed** (135 rounds each): the first one goes out after 18 s instead of 25, and before 15 s in 42% of rounds instead of 21%. Rounds last as long as before, about 36 s.

**It is not a full fix.** Seven in ten who get thrown over the water still get back, mostly by steering in the air, however hard the hit is. If it still feels weak, try next:

- [ ] No air jump back (`spareJump: false`). With the usual grenades that alone does about as much: 15 s and 49%.
- [ ] Weak steering for longer after a hard hit. It worked for bots, but a rival who reloads faster than you recover can keep you helpless.

**Not freezing as the standard rule.** Bonk & Freeze is that mode already, and it would make the two alike. Ice Crates and Freeze crates can come up more often here instead.

**Good when** the tide decides fewer rounds, somebody goes out in the first 15 seconds of most rounds, and rounds still last over 20 s in the middle.

## 2. Layer Cake: two maps, all of it breakable

**Why:** there are two layouts already, the whole cake and the cut cake, but they look so alike that they feel like one map. Both have stretches of bottom floor that never break (`slab` in `arenas/cake.ts`).

- [x] Swap those stretches for breakable floor. All of the bottom takes two hits now. Bots: no ties in 32 rounds, half of them over 41 s, one in ten under 32 s.
- [x] Three floors at most, as the owner asked on 2026-12-26: both cakes had four, the Wedding Tower five. The floors are tougher instead, as rounds got 6 to 8 s shorter with the old mix of tiles. Waits for the owner to play it.
- [ ] A second map that looks and plays differently at first glance. Ideas: a tall tower cake with narrow floors and gaps around it, or cupcakes, several small stacks to hook between.
- [ ] Never the same one twice in a row.

## 5. Sky Volley: hook the ball like a player (done, the owner played it)

**Why it felt weird:** it wasn't a cooldown but a hidden limit. The hook gave one yank and let go, and after that the whole team couldn't hook the ball until it had crossed the net. Nothing on screen said so.

- [x] The ball is pulled exactly like a rival (`tug` in `sim/hooks.ts`): it comes to you, pulls back a little, keeps its speed when let go, and the hook lets go by itself after 1.2 s.
- [x] No limit, no cooldown. On your own half only.
- [x] Bots hook what nobody can run to, and leave the ball alone while a teammate has it.

**Tried and dropped:** a ball that floats above whoever holds it, on a rope that burns through after 1.5 s. The owner found it weird and too custom.

**Stalling:** a search for the best way to keep the ball got 30 of 30 s with the hook and 23 to 26 s with bumps alone, but only with perfect play. With a human's reactions it was about 4 s either way, so there is no limit. If people manage it after all, add one they can see.

**A hook no longer stops a smash dead**, as the old yank did. It only bends its way.

## 6. Bomb Tag

### Passing is clear (done, the owner played it)

**Why it wasn't:** a new carrier could attack again after 45 ticks but only pass the bomb on after 75, so for half a second hits landed and did nothing. And only whoever got the bomb saw something big.

- [x] Both locks are 45 ticks now (`FUSE.lock`), so every hit with the bomb's own weapon passes it. No need for a dull "clonk".
- [x] A big "PASSED!", a sound and a rumble for whoever got rid of it.
- [x] The bomb flies from one to the other, is out while it is locked, and sits above the head instead of on the face.
- [x] Only a hit passes it, never a touch, and the carrier moves like everybody else. The old speed boost had no limit and also threw a new carrier 28% further.

### Something to do without the bomb (built, the owner has to play it)

**Tried and dropped:** a glove for a weak shove. It was just a worse hammer.

- [x] Everybody has the hammer, but only the carrier's hits pass the bomb.
- [x] Nothing knocks the carrier around, only hooks still hold them. With bots, runners batted them away about six times a round, and passes went from 11 to 8.
- [x] Crates hold a freeze hammer or a freeze laser, two shots each, for runners only.
- [x] A Freeze Hammers card. As the usual weapon it froze somebody 12 times a round, up to 3 s each.
- [ ] Is it clear who is dangerous, now that everybody has the same hammer? If not, make the carrier's glow red.

## 9. Paint Fight: let players mess with each other

**Why:** hits are switched down to 75% here, and wobble is reset all the time, so the tenth hit throws no further than the first. Nobody goes out either. Shooting the wall is simply better than shooting a rival.

- [x] `knock` 1.3, and wobble builds up, to 1 at most (`PAINT.wobble`), as the room has no water to reset it.
- [x] A hard hit makes the victim burst in your colour where they land ("SPLAT!"). That paints more than a shot at a wall.
- [x] Heavy Hits is no surprise round here any more, as it is the standard now.

**The owner on 2026-12-25: still boring with knockback only.** They left the pick among three versions to Claude, which chose popping as the standard: hitting somebody is painting there, so you get both at once.

- [x] One good hit pops a rival. They burst in your colour and are back after a second.
- [x] **Ice** is a card: every grenade freezes, for 2 s here instead of 3. Smashing the ice makes a big splat. Hits throw in it, as a pop would come before any freezing.
- [x] **Ice Rain** is a card: normal grenades, and nonstop crates with freeze grenades, hammers and lasers, two shots each.
- [x] Quick Grenades, Power Crates, Moon Bounce, Long Hooks and Team Up are back on top. Out: Hammer Time, as hammers paint no walls, and Yank Orbs.
- [ ] Does it feel too much like Splash Count? Then try Ice as the standard.
- [ ] Is being frozen annoying in Ice?

**What bots showed:** 13 pops a round, and 2% ties in 160 rounds. Ice has 14 freezes and 9 smashes, and everybody spends about 5 of the 30 s frozen. Ice Rain has about 18 crates, but only 5 freezes, as bots miss a lot with those weapons.

**Good when** you go after the leader on purpose, because it wins you the round.

## Same for all of them

- Try numbers with `npm run bots -- <mode> --rules '…'` first, then have the owner play two or three of them.
- Numbers that change a mode also change its surprise rounds. Run `--mixes` for it.
- Bots only show that nothing is broken. Fun is the owner's call.

## Which cards to keep

- [ ] Drop or down-weight cards the owner dislikes (`VARIANTS` in `src/party/shell/variants.ts`). A small good deck beats a big one. Rate rounds with G and B, then `copy(party.notes())`.
- [ ] Try ten rounds of one Events card. Do the changes feel different enough?
- [ ] Two matches in a row: do the bots feel different?
- [ ] One-hit boomerangs lasted a median of 18 s with bots, grenade zCatch 16 s. Do those feel too fast?

**Left out after 160 bot rounds each:** Grab Bag in Paint Fight (grenades win 86%, as little else paints) and in zCatch (a hammer wins 43%, a boomerang 12%). After 32 rounds each: one-hit grenades in Last One Dry and hammer zCatch, over in a median of 5 s and 12 s.

## Known and left as it is

As of 2026-12-24:

- Football bots ignore their temper, so they all play alike.
- Volleyball bots mostly stand about with boomerangs.
- Layer Cake bots stand about in 14% of rounds, up from 4% before the temperaments. Bonk & Freeze ties in 6%, up from 1%.
- G and B are keyboard only.

## Ideas, if wanted

- Hook Football, other ways for the ball to go after a goal: a balloon that whizzes off, a rocket through the roof, a net that swallows it, lots of small balls.
