# New weapons plan

Status on 2026-12-24: Switcheroo is built and waits for the owner to play it. The rest are ideas.

**Temporary file:** delete it once the plan is done, meaning every weapon here is built or dropped.

## The bar

A new weapon needs its own mechanic, not another way to deal a hit. The boomerang works because:

- it stays in the world after you throw it,
- one button does several things,
- it can be turned against you.

It should also leave behind a building block that other weapons, maps and modes can use.

## Build order

| | Fun | Versatility | Emergent play | Cost | Reusable block |
|---|---|---|---|---|---|
| 1. Switcheroo | High | Medium–high | High | Low–medium | Swap any two things |
| 2. Tow Rocket | High | High | Very high | High | Hook anything that moves |
| 3. Bungee | High | High | Very high | High | Tie any two things together |
| 4. Ball & Chain | High | Medium | High | Medium after 2 and 3, high before | Mostly reuses 2 and 3 |
| 5. Gulper | High | Medium | Medium | Medium | Hold and spit out objects |
| 6. Pause Bubble | Uncertain | Medium | High | Medium–high | Slow time in an area |

Gulper moves up to third if ball modes become the focus.

### 1. Switcheroo (built)

**As built:** 700 px/s, 1.5 s, 3 shots, only from the Switcheroo card in Last One Dry, Layer Cake, Bonk & Freeze, Hook Football and Paint Fight. Left out elsewhere: a volleyball lands at your own feet, zCatch can't be won with it, and in Bomb Tag and Boomerang hardly anybody traded.

**After the first playtests:** it was only good for escaping. Now the orb sticks to walls and floors for 2 s. Press fire again, while it flies or sticks, and you go there with a shockwave as hard as a hammer up close. Whoever you swap with doesn't get their air jump back. Going along with every orb by itself, like an ender pearl, was tried and dropped: you should choose.

**For the owner to decide after playing:**

- Is it fun enough for the usual crates and Grab Bag?
- Football: stand in the rival goal, hit the ball, and it's a goal. From up to half the pitch away. Funny or cheap? If cheap, the orb pops there instead.


A slow orb that trades places and speed with whoever it hits.

- **Fire:** launch the orb. Press again mid-flight to swap with the orb itself.
- **Skill:** you hand over your momentum. Dive at the water, hit someone, and now they are diving.
- **Risk:** you get their spot and speed too.
- **Why first:** one shot plus a swap, with no new physics. A cheap test of whether weird weapons are fun here.
- **Reuse:** swap with balls and crates, or an "everyone swaps" round twist.
- **Watch out for:** swapping into walls, hooks attached during a swap, and knockout credit when someone is swapped over water.

### 2. Tow Rocket

A slow, heavy rocket that anyone can hook.

- **Fire:** launch it, then hook it to get towed.
- **Skill:** your weight bends its path. Let go at the right moment to fling yourself and send it into someone.
- **Risk:** rivals can hook it too, and drag it back into you.
- **Foundation:** hooking rivals, crates and balls is separate code today (`holding`, `reeling`, `hauling`, and the volley tug). Build one shared rule: anything can be hookable and have weight.
- **Reuse:** minecarts, balloons, a payload to fight over.
- **Watch out for:** existing hooks must feel exactly as they do now.

### 3. Bungee

Elastic between any two things.

- **Tap twice:** link two targets, such as player to player or player to swinging weight.
- **Hold for the second shot:** tie the other end to yourself for a slingshot.
- **Skill:** more stretch means a harder snap.
- **Risk:** whatever you are tied to can drag you along. Shooting out the floor frees that end.
- **Reuse:** bridges, hanging platforms, chained players.

### 4. Ball & Chain

You drag a real iron ball.

- **Always on:** swing on your hook and the ball swings with you, hitting anyone in the way.
- **Fire:** hurl it, and it yanks you along.
- **Risk:** it is heavy, smashes weak floor and can pull you into the water. Rivals can hook it.

### 5. Gulper

Swallow things and spit them back.

- **Hold:** suck in shots, crates and the ball. Players only get dragged closer.
- **Release:** spit it out harder, with recoil that doubles as a jump.
- **Risk:** a swallowed grenade keeps ticking.

### 6. Pause Bubble

A bubble where everything crawls but keeps its speed.

- **Fire:** place it. Press again to pop it.
- **Skill:** park several grenades inside, then release them together.
- **Risk:** anyone can add shots, or pop it by hitting it.
- **Limit:** about a second for players.
- **Watch out for:** slowing time touches everything that moves.

## Combos to aim for

- Tie a rival to your rocket, then let it fly.
- Swap with someone riding a rocket and steal the ride.
- Tie yourself to a rival, then swap so they get the slingshot.

## Fit by mode

These are guesses until played.

| Weapon | Last One Dry | Football | Volleyball |
|---|---|---|---|
| Switcheroo | Great | Great: swap with the ball | Only on your own half |
| Tow Rocket | Great | Great | Weak |
| Bungee | Great | Great: tie the ball to a rival | Weak |
| Ball & Chain | Great | Good | Okay |
| Gulper | Good | Great | Great |
| Pause Bubble | Good | Good | Good |

- **Paint Fight:** most need a paint rule. Switcheroo could splash both swap spots.
- **Bomb Tag:** only the bomb holder can use a weapon. Tow Rocket and Bungee suit that chase best.

Every weapon must still work in every mode and on every map. Use the `party-modes` skill and add each one to `src/party/sim/mixing.test.ts`.

## How to test each one

1. Add one weapon at a time, as a crate with 2–3 shots. Last One Dry has been too chaotic before.
2. Give bots basic use of it, then have the owner play it. Bots will probably cost more than the weapon.
3. Keep it only if people go out of their way to grab the crate and it creates moments nobody planned.

If Switcheroo isn't fun, drop it and still try Tow Rocket.

## Skipped

- **Shotgun, homing missile, sticky bomb:** just different ways to deal a hit.
- **Black hole:** takes control away and needs little skill.
- **Portals:** hooks, ropes and bots would all have to work through them.
