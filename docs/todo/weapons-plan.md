# New weapons plan

Status on 2026-12-24: The Yank Orb is built, and the owner played it and keeps it. The rest are ideas.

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
| 1. Yank Orb | High | High | High | Low–medium | Stick to things, pull things in |
| 2. Tow Rocket | High | High | Very high | High | Hook anything that moves |
| 3. Bungee | High | High | Very high | High | Tie any two things together |
| 4. Ball & Chain | High | Medium | High | Medium after 2 and 3, high before | Mostly reuses 2 and 3 |
| 5. Gulper | High | Medium | Medium | Medium | Hold and spit out objects |
| 6. Pause Bubble | Uncertain | Medium | High | Medium–high | Slow time in an area |

Gulper moves up to third if ball modes become the focus.

### 1. Yank Orb (built, was Switcheroo)

A slow orb that sticks to walls and floors, then pulls in every rival around it.

- **Fire:** shoot it. It goes off by itself 1.5 s after it sticks. Press again to set it off right away, also in the air.
- **Never** its owner or their partners. Footballs and volleyballs, yes.
- **Hits a rival:** goes off right there, and they fly back towards the owner. Where hits catch or take out, only that or standing right on it counts.
- **Risk:** a hammer or a blast knocks it away, and then it belongs to whoever did that.
- **As built:** 700 px/s, pulls from 210 px away, 3 shots, only from the Yank Orbs card in Last One Dry, Layer Cake, Bonk & Freeze, Hook Football and Splash Count. It has no card in Sky Volley: bots hardly use it there.

**Tried and dropped:** trading places with whoever it hits, going along with the orb like an ender pearl, and arriving with a shockwave. The owner didn't like teleporting: it was good for escaping, not for fighting.

**Still open:** should it also be in the usual crates and Grab Bag? Bouncy orbs could be a power later.

### Spear (rough version, waits for the owner to play it)

Heavy, and thrown harder the longer you hold. Takes along whoever it hits, and a hard throw pins them if they meet a wall. Meant to replace the Yank Orb, which felt weak: it pulls people to safe floor, and aiming it hardly matters.

- **Tap:** a short lob, 600 px/s and about 340 px at most on flat ground. Carries for 0.2 s, no pin. Speed grows with the square of the charge, or a normal click would already get far. It was 900 px/s with less gravity, and the owner found that too light and too far.
- **Full hold (0.75 s):** 1700 px/s and nearly flat, carries for 0.5 s. From half charge up it pins for 0.55 s. Getting hit starts the charge over.
- **As built:** 3 shots. Only in the Playground, on key `6`. No card or crate has it.
- **Smashes tiles:** one layer from half charge up, four after a full throw, 2 or 3 tiles wide, with whoever is on it. Each layer takes 15% of its speed. What it sticks in then shakes and falls after 0.75 s, once a pin has ended. Tough tiles stop it and crack. Taps and flat throws along the floor smash nothing.
- **Gets them off:** any other hit, or a hook while they are pinned.
- **A miss** sticks for 1.5 s and hurts nobody. A blast or hammer knocks it loose, and then it belongs to whoever did that.
- **Where one hit is enough** it is a hit like any other. Balls just get hit hard.
- **Bots:** tap up close, wind up for anybody further off, all the way when that ends in the water, and throw through breakable tiles. See `bots/spear.ts`.
- **How strong, by bots:** 800 rounds of Last One Dry, everybody with a different weapon and no crates. The Spear wins 20% and gets 0.46 knockouts a round, where 25% is even. The Orb wins 25% and gets 0.74, the hammer 30% and 0.66. Bots that only tap the Spear win 14%.
- **Next, if it feels good:** standing on stuck spears, pulling them out to throw back, carrying balls, modifiers, a card.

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

## Build together with the feature that needs it

From the architecture audit on 2026-12-24. Not before, and not on their own.

| Feature | Block to build with it |
|---|---|
| Next weapon | Small bot tables: how to use a weapon, whom to chase, what is dangerous |
| Tow Rocket | One hook system for rivals, crates, balls and moving objects. **Highest risk to feel:** record today's hooks first and match them |
| Wind, slow time | Areas that push, and that also affect balls, crates and timber |
| Next timed or zone mode | A shared clock, and an objective spot that bots understand |
| Next block | One traits table per block kind: solid, standable, hookable, stops shots, stops balls. Replaces lists in `terrain.ts`, `beachball.ts`, `volleyball.ts`, `queries.ts` and `bots/survey.ts` |
| Teams in a mode that has none | UI, seating and who wins ask `rules.teams` and `round.ball`, not the event's name |

**Leave alone**

- `packages/physics` and the Teeworlds reference tests, `physicsAt`, the layering in `rules.ts`, the round's event list, arena grid helpers, bot rehearsal, `npm run bots`.
- The different flight of the two balls. Share how they get hit, not how they fly.
- `boomerangs.ts`, `app.ts` and `effects.ts`: long, but they hang together.

**Don't build**

- An entity-component system, plugin system or scripting language for modes. The compiler already lists what is missing wherever a typed table is used.
- Free stacking of modifiers. One per kit until playing shows that two are fun.
- A rule engine for which ingredients go together. One function with a few checks is enough.
- A custom-game screen for players. Mixing is for whoever builds the game.
- One big weapon definition with simulation, art, sound and bots in it.
- A general physics engine, or code shared with Classic.

## Combos to aim for

- Tie a rival to your rocket, then let it fly.

## Fit by mode

These are guesses until played.

| Weapon | Last One Dry | Football | Volleyball |
|---|---|---|---|
| Yank Orb | Great | Good: pulls the ball | Weak |
| Tow Rocket | Great | Great | Weak |
| Bungee | Great | Great: tie the ball to a rival | Weak |
| Ball & Chain | Great | Good | Okay |
| Gulper | Good | Great | Great |
| Pause Bubble | Good | Good | Good |

- **Paint Fight:** most need a paint rule. The Yank Orb splashes where it goes off.
- **Bomb Tag:** only the bomb holder can use a weapon. Tow Rocket and Bungee suit that chase best.

Every weapon must still work in every mode and on every map. Use the `party-modes` skill and add each one to `src/party/sim/mixing.test.ts`.

## How to test each one

1. Add one weapon at a time, as a crate with 2–3 shots. Last One Dry has been too chaotic before.
2. Give bots basic use of it, then have the owner play it. Bots will probably cost more than the weapon.
3. Keep it only if people go out of their way to grab the crate and it creates moments nobody planned.

If the Yank Orb isn't fun, drop it and still try Tow Rocket.

## Skipped

- **Shotgun, homing missile, sticky bomb:** just different ways to deal a hit.
- **Black hole:** takes control away and needs little skill.
- **Portals:** hooks, ropes and bots would all have to work through them.
