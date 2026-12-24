# Playtest feedback

**Temporary file:** delete it once every point is done or dropped.

From the owner's playtest on 2026-12-24, on the live version (`9697657`). Nothing here is built yet. "Why" comes from reading the code. The ideas are proposals until the owner has played them.

| | Mode | Verdict | To do |
|---|---|---|---|
| 1 | Last One Dry | Kinda bad: hard to push or kill anyone | Stronger hits |
| 2 | Layer Cake | Needs two maps, both fully destructible | New map, no solid floor |
| 3 | Bonk & Freeze | Pretty good | – |
| 4 | Boomerang | Pretty good | – |
| 5 | Sky Volley | Pretty good, but the hook on the ball feels weird | Pull and hold, no cooldown |
| 6 | Bomb Tag | Not bad, but unclear passes and little to do without the bomb | Clear passes first, then something to do |
| 7 | Hook Football | Mostly good | – |
| 8 | zCatch | Mostly good | – |
| 9 | Paint Fight | Too boring, players should be able to mess with each other | Hits that matter |

## Order

Small and sure things first, one at a time, each played before the next:

1. Bomb Tag: make a pass clear
2. Last One Dry: stronger hits
3. Paint Fight: stronger hits
4. Sky Volley: pull and hold
5. Layer Cake: second map, no solid floor
6. Bomb Tag: something to do without the bomb

## 1. Last One Dry: hits don't get anyone out

**Why:** three things add up.

- A grenade is one of the weakest hits: 520 on a fresh player, a hammer has 780. It only gets strong after several hits (`HITS` in `tuning.ts`). The plan wanted 4–8 hits per knockout.
- Whoever gets thrown off gets their air jump back (`spareJump`).
- Hooks have no limit, so nearly everyone makes it back.

**Try, in this order:**

- [ ] `knock` 1.25, 1.4 and 1.6. One number, and the Heavy Hits card (1.3) shows it works.
- [ ] If fresh players then fly too far: leave the first hit alone and let wobble build up faster instead.
- [ ] Only if that isn't enough: no air jump back for wobbly players.

**Not freezing as the standard rule.** Bonk & Freeze is that mode already, and it would make the two alike. Ice Crates and Freeze crates can come up more often here instead.

**Good when** the tide decides fewer rounds, somebody goes out in the first 15 seconds of most rounds, and rounds still last over 20 s in the middle.

## 2. Layer Cake: two maps, all of it breakable

**Why:** there are two layouts already, the whole cake and the cut cake, but they look so alike that they feel like one map. Both have stretches of bottom floor that never break (`slab` in `arenas/cake.ts`).

- [ ] Swap those stretches for breakable floor. Tough floor takes two hits, so the bottom still lasts longest.
- [ ] A second map that looks and plays differently at first glance. Ideas: a tall tower cake with narrow floors and gaps around it, or cupcakes, several small stacks to hook between.
- [ ] Never the same one twice in a row.

**Watch out for:** without solid floor, everybody can end up in the water at once. Check ties, and that no round ends before 20 s.

## 5. Sky Volley: pull the ball and hold it

**Why it feels weird:** it isn't a cooldown but a hidden limit. The hook gives one yank up and towards you and lets go. After that your whole team can't hook the ball until it has crossed the net. Nothing on screen says so.

**The owner's idea:** on your own side, pull the ball and hold it, with no cooldown. Hook Football does this already and feels good, so use that.

- [ ] Hook the ball on your own half, and it hangs on the rope and swings with you. Let go to throw it.
- [ ] No limit per side any more.
- [ ] Bots must use it, or at least not get worse.

**Open question: stalling.** The limit is there so that a team in the lead can't hold the ball until time runs out. Holding needs another answer that players can see. Proposal: the ball heats up while it is on a rope, glows and burns through after about 1.5 s, and flies faster afterwards. Heat per touch exists already.

## 6. Bomb Tag

### Passing isn't clear

**Why:** for 75 ticks (1.25 s) after you get the bomb, you can't pass it on. Your hits land, look and sound normal, and do nothing. That is most likely the "did I pass it?" moment. When a pass does work, only the one who gets the bomb sees something big ("YOU'RE IT!"). Whoever got rid of it only sees a small "TAGGED!" over somebody else.

- [ ] A big "PASSED!" and a sound of its own for whoever got rid of the bomb.
- [ ] The bomb visibly flies from one to the other.
- [ ] While it can't be passed yet, show it: bomb greyed out or locked, and a dull "clonk" for hits.
- [ ] Try a shorter lock, about 40 ticks. It only has to stop an instant pass back.

### Little to do without the bomb

They can only run and hook. Pick one to try:

- **A shove (recommended):** everybody has a hammer that pushes but passes nothing. You can knock others towards the carrier or into the water. The carrier's hammer has to look different, or passes get unclear again. So do the part above first.
- **More crates:** simple, but it depends on luck.
- **Points for being close to the carrier:** rewards risk, but needs explaining.

## 9. Paint Fight: let players mess with each other

**Why:** hits are switched down to 75% here, and wobble is reset all the time, so the tenth hit throws no further than the first. Nobody goes out either. Shooting the wall is simply better than shooting a rival.

- [ ] `knock` 1.3 or more, and let wobble build up, reset when somebody falls in the water.
- [ ] A hard hit makes the victim burst in your colour. There is a small drop already (`PAINT.drop`), make it a big splash.
- [ ] If that isn't enough: freezing. Freeze Grenades and Ice Crates are surprise rounds here already, so try those cards first to see if it's fun.

**Good when** you go after the leader on purpose, because it wins you the round.

## Same for all of them

- Try numbers with `npm run bots -- <mode> --rules '…'` first, then have the owner play two or three of them.
- Numbers that change a mode also change its surprise rounds. Run `--mixes` for it.
- Bots only show that nothing is broken. Fun is the owner's call.
