# Goal explosion plan

**Temporary file:** delete it once this is built or dropped.

The owner's idea from 2026-12-24: when somebody scores in football, the ball should blow up or disappear in a fun way. Built, waits for the owner to play it.

## Today

After a goal there are 100 ticks (1.7 s) of celebration. "GOAL!" and confetti show up in the middle of the screen, the camera shakes, and the ball just keeps rolling around in the net. Everybody can still run about. Then all go back to their spots for the next kick-off.

So the most exciting place, the net, is where nothing happens.

## The idea: the ball pops and throws everybody

1. **The net catches it** (about 0.2 s). The ball slows down, swells and shakes.
2. **BOOM.** It bursts into its coloured pieces, in the colour of the team that scored. The net bulges.
3. **Everybody nearby gets thrown**, the scorer too. That is the fun part: defenders fly out of their own goal, and whoever dives in after the ball pays for it.
4. **Pieces of ball rain down** while "GOAL!" shows. The next kick-off drops in a new ball.

Why it fits: it's a game about being thrown around, and the throw costs nothing, because the goal already counts and everybody restarts from their spot.

**A fast shot makes a bigger bang.** A ball that trickles in pops with a sad little "pfff". Same rule, two very different moments, and a reason to smash it in.

## Rules

- **It can't change the result.** The goal counts first, then it blows up. No second goal, no touches or credit, and it isn't a hit by anybody in the statistics.
- **It throws everybody the same way,** partners and the scorer included, whatever `hurt`, `strike` or `teams` say. Nobody gets caught, frozen or knocked out by it. So it needs its own small push and not `explode()`, which has an owner and does all of that.
- **It breaks nothing** and pushes no shots.
- **No ball during the rest of the celebration:** hooks on it let go, and bots, the ball view and the shadow have to manage without one.
- **The celebration doesn't get longer,** or it gets annoying by the third goal. Try 100 ticks first, 120 at most.
- **The last goal too.** It ends the round, so the bang has to work after `over` as well, when only `epilogue` still runs.
- **Same seed, same round.** The sim does the push, drawing does the pieces.

## Steps

- [x] Sim: a `pop` on the round's event list, with where, how strong and for which team. Tuning beside `FOOTBALL`: ticks until the bang, reach and push, each for the softest and the hardest shot.
- [x] Sim tests: thrown whoever it is, score and touches unchanged, nobody out or caught with `strike: 'catch'` and `'out'`, works on the winning goal, kick-off brings a new ball.
- [x] Drawing: swelling, bang, pieces, bulging net. Reuse the sparks, confetti and camera shake there are. "GOAL!" stays in the middle, the confetti moves to the net.
- [x] Sound: a pop that gets deeper with the shot's strength, and the "pfff". A rumble for everybody who gets thrown.
- [x] Bots: check that they don't chase a ball that is gone, and don't stand still either.
- [x] `npm run bots -- football`: length, ties and wins stay about the same. The `[code]` changes.

## Is it fun?

Play three rounds. Keep it if people start diving after the ball, or laugh at somebody thrown out of their own goal. If the push is annoying, keep the bang and drop the push.

## Later, only if this one is a hit

Other ways for the ball to go, one picked per goal:

- **Balloon:** it deflates and whizzes around the pitch before it drops.
- **Rocket:** it shoots straight up through the roof, and the next ball falls down out of the same hole.
- **Swallowed:** the net gulps it down and burps confetti.
- **Party bomb:** it's full of small balls that bounce all over the place.

The same pop could serve elsewhere: volleyball's last point, or a ball that blows up if nobody scores for too long. That one would be an ingredient for the mixer in [architecture-plan.md](architecture-plan.md).

## When

It needs nothing from the other plans, so it can come at any time after the bot temperaments are merged. They touch the football bots too.
