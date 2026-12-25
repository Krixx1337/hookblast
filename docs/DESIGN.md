# Hookblast design notes

Evergreen product and architecture notes. The feel, pillars and ideas go for both games. **Core mechanics**, **Modes** and **Architecture** describe Classic; for Party see [`party-plan.md`](party-plan.md) and [`AGENTS.md`](../AGENTS.md). The original brainstorm is [`early-mvp-design.md`](archive/early-mvp-design.md). For maps see [`map-design-lessons.md`](map-design-lessons.md) and [`maps/README.md`](../maps/README.md). For package boundaries see [`packages/game-core/README.md`](../packages/game-core/README.md) and [`packages/physics/README.md`](../packages/physics/README.md).

## Feel

Fast 2D arena combat around grenades, grappling, and preserved momentum.

> Easy to understand in seconds. Satisfying within minutes. Hard to master after hundreds of matches.

Players should immediately get: **Move fast. Hook things. Blast people.**

Depth comes from timing, aim, momentum, and geometry — not ability wheels or builds.

## Where it sits

Somewhere between:

- **Teeworlds** movement
- **zCatch**-style grenade momentum
- **Boomerang Fu** accessibility
- **Stick Fight** chaos
- **Rounds**-style party potential
- **Rocket League**-style mechanical mastery

## The question to ask

Before adding, removing or changing anything:

> Does this make moving, fighting, or mastering momentum more fun?

If not, it probably doesn't belong. Growth means players getting better with a few expressive mechanics, not an ever longer list of abilities to learn. Party does grow without end in modes, maps and pieces, but all of them use the same few controls: see its [vision](party-plan.md).

## Pillars

1. **Movement is the game** — An empty arena should still be fun (nade jumps, hook swings, chaining).
2. **Simple inputs, deep outcomes** — Move, jump, aim, fire, hook. That’s the set.
3. **Momentum is preserved** — Impulses add and redirect; they should not reset speed.
4. **Fast death, fast respawn** — Almost no downtime. Spawn → fight → die spectacularly → repeat.
5. **Readable chaos** — Chaotic is fine; identity, grenades, hooks, and streak status must stay clear.

Sessions aim for short matches (~2–4 minutes) and “one more” rematches with almost no lobby friction.

## Techniques players should discover

None of these is a scripted ability. They come out of the physics, and finding ways to "break" movement is part of mastering the game.

- **Grenade jump:** blast yourself for speed or height.
- **Hook redirect:** gain speed from a blast, then hook a wall or ceiling to turn it.
- **Slingshot:** hook at speed, build an arc, let go at the right moment.
- **Blast slingshot:** set off a blast while hooked.
- **Momentum chain:** blasts, hooks, jumps and walls in a row without losing speed.

## Signs it works

- You would happily spend five minutes moving around an empty arena.
- A new player gets the controls within a minute, and basic actions forgive mistakes.
- You can see skill in how somebody moves, not only in who wins.
- Attacking on the move beats standing still.
- Surprising, funny moments keep happening.
- People want another match without unlocks or rewards. **This is the most important one.**

## Ways it goes wrong

| Problem | What to do |
|---|---|
| Blasts barely move you, and the game loses its identity | Strong push, keep existing speed, tune a lot |
| Holding the hook solves everything | Easy to use, but reward aim, timing, release and geometry |
| Camping and grenade spam work | Tune arenas, reload, knock-back and vulnerability to favour moving |
| Too fast to read, or you can't tell what got you | Camera, visible shots, arena scale, a sensible top speed |
| Extras pull attention from the core | Movement first |

## Power-ups

They should change how something works and open up new movement, never add a dull "+10% damage".

Ideas: triple, bouncy or cluster grenades, a much bigger blast, rapid fire, a super hook.

## Core mechanics

- **Grenades** are combat and movement. Self-blasts chain with existing velocity.
- **Hooks** attach to terrain, pull with momentum mattering, and preserve velocity on release.
- **Kill streaks** are visual status (“that player is cooking”), not power-ups. No damage/health/speed bonuses for streak in the default mode — avoids runaway snowballs.
- **Bots and humans** share the same abstract `PlayerInput`. Controllers and bot AI only produce inputs.

## Modes

Default: FFA deathmatch (first to kill target). Architecture should stay mode-pluggable.

Backlog ideas (not commitments):

- **Blastbound:** a Rounds-style party mode. Short elimination rounds, with an odd upgrade picked between them: triple, bouncing or cluster grenades, a stronger hook, bigger blasts, faster reload, strange movement.
- **Bounty:** the longer somebody's streak, the more they are worth, so the leader becomes everyone's target.
- **Races and trick challenges** that are about movement alone.
- Team deathmatch, last player standing, capture the flag, king of the hill, community modes.

## Architecture

- Simulation must not import PixiJS, DOM, or audio. Render and UI sit outside `@hookblast/game-core`.
- Custom kinematic movement for feel; don’t hand player control to a general rigid-body solver.
- Fixed-step simulation (60 Hz). Presentation can interpolate; it must not drive gameplay rules.
- Online uses Colyseus + shared `RoomAuthority`; offline/bots use the same simulation package.
