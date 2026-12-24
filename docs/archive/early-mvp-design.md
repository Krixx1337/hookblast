> Historical note: early MVP design brainstorm kept for reference, not the current spec.

# Hookblast
## MVP Game Design Document

### 1. Game Summary

Hookblast is a fast 2D physics arena combat game built around expressive movement, momentum, explosions, and grappling.

Players use two core mechanics:

1. A grenade launcher that damages opponents and launches the player through explosions.
2. A grappling hook that attaches to level geometry and lets players pull, swing, redirect, and preserve momentum.

The controls are intentionally simple, but the interaction between grenades, hooks, momentum, arena geometry, and other players should create a high skill ceiling.

The target feeling is:

"Easy to understand in seconds, satisfying within minutes, difficult to master after hundreds of matches."

Hookblast should work as a quick solo game against bots, a local party game, and eventually an online multiplayer game supporting larger player counts.

The MVP focuses on proving that the core movement and combat loop is fun.

---

# 2. High-Level Vision

Hookblast should sit somewhere between:

- Teeworlds movement
- zCatch-style grenade momentum
- Boomerang Fu accessibility
- Stick Fight chaos
- Rounds-style party potential
- Rocket League-style mechanical mastery

The game should not require complicated strategy, character builds, inventory management, or large amounts of reading.

A player should be able to enter a match and immediately understand:

"Move fast. Hook things. Blast people."

The deeper game emerges naturally through mechanics rather than additional systems.

---

# 3. Core Design Pillars

## 3.1 Movement Is the Game

Movement should be enjoyable even with no enemies present.

A player should be able to enter an empty arena and have fun experimenting with:

- grenade jumps
- hook swings
- hook releases
- momentum chaining
- aerial redirects
- wall interactions
- grenade and hook combinations
- high-speed traversal

If moving around an empty arena is not enjoyable, the MVP has not succeeded.

---

## 3.2 Simple Inputs, Deep Outcomes

The player should have very few fundamental controls:

- move
- jump
- aim
- fire grenade
- hook

Depth should come from timing, aim, momentum, positioning, and combining mechanics.

Avoid adding complexity through large ability sets or many buttons.

---

## 3.3 Momentum Should Be Preserved

The game should reward players for building and maintaining speed.

Movement abilities should generally add to existing velocity rather than replacing it.

For example, if a player is already moving quickly and receives an explosion impulse, the explosion should increase or redirect their momentum instead of resetting their speed.

Players should eventually discover movement techniques that were not explicitly designed as scripted abilities.

Finding ways to "break" movement should be part of mastering the game.

---

## 3.4 Fast Death, Fast Respawn

Death should not create meaningful downtime.

The default mode should have near-immediate respawning.

A typical loop should feel like:

Spawn.
Move.
Fight.
Get a kill.
Build a streak.
Die spectacularly.
Respawn.
Repeat.

The player should spend almost all of a match actively playing.

---

## 3.5 Readable Chaos

Matches can become chaotic, but players should still understand the most important information.

Players should be able to quickly identify:

- themselves
- opponents
- grenade trajectories
- explosion areas
- hooks
- dangerous players on kill streaks
- pickups
- current score

Visual effects should make actions satisfying without hiding gameplay.

---

# 4. Target Experience

## Session Length

A normal match should last approximately 2 to 4 minutes.

Players should frequently want to say:

"One more."

## Match Rhythm

Hookblast should have very little preparation.

Ideal flow:

Main Menu
-> Start Match
-> Immediate Gameplay
-> Results
-> Rematch

A rematch should require minimal input.

---

# 5. MVP Game Mode

## Free For All Deathmatch

The MVP starts with one game mode only.

Every player fights every other player.

Players respawn after dying.

Recommended initial win condition:

First player to 15 kills.

Alternative:

Most kills after 3 minutes.

The exact rule can be adjusted during playtesting.

### Why FFA First

FFA is the simplest mode for evaluating the core game.

It requires no:

- team logic
- objectives
- round drafting
- progression
- complex bot behavior
- multiplayer infrastructure

It allows development effort to focus almost entirely on movement and combat.

---

# 6. Future Game Modes

The game architecture should support multiple modes, but these should not be implemented for the MVP unless development finishes significantly ahead of schedule.

## Team Deathmatch

Two teams compete for kills.

Potential future player counts:

- 2v2
- 4v4
- 8v8

## Last Player Standing

No respawns during a round.

The final surviving player wins.

Designed primarily for 2 to 4 player local or party play.

## Blastbound

A party mode inspired by games such as Rounds.

Players compete in short elimination rounds and gain unusual modifiers or upgrades between rounds.

Possible upgrades include:

- triple grenades
- bouncing grenades
- cluster grenades
- stronger hook
- larger explosions
- faster reload
- unusual movement modifiers

This mode is intentionally separate from the primary FFA experience.

## Bounty

An FFA variation where players become increasingly valuable as their kill streak grows.

High-streak players become obvious targets.

## Additional Future Possibilities

- Capture the Flag
- King of the Hill
- Team objective modes
- Race or time trial
- Trick movement challenges
- Custom community modes

The core physics sandbox should be reusable across all of them.

---

# 7. Player Movement

Player movement is the highest priority system in Hookblast.

## Basic Movement

Players can:

- move horizontally
- jump
- fall under gravity
- influence movement while airborne

Movement should feel responsive rather than physically realistic.

Air control should exist, but preserving momentum should remain important.

Players should be able to correct mistakes without making high-speed movement trivial.

---

# 8. Grenade Launcher

The grenade launcher serves both combat and movement.

This dual purpose is fundamental to Hookblast.

## Grenade Behavior

A grenade should:

- travel as a physical projectile
- follow a predictable arc
- collide with level geometry
- explode after impact, a timer, or another chosen rule
- damage enemies
- apply knockback
- apply strong movement impulse to the player who fired it

Exact grenade behavior should be tuned based on feel.

## Self-Blast Movement

Players can intentionally use explosions to launch themselves.

Explosion force should depend on:

- distance from explosion
- direction from explosion
- existing velocity

Skillful players should be able to chain grenade explosions while preserving momentum.

## Combat

Grenades should be dangerous, but combat should not encourage players to stand still and spam projectiles.

Ideally, effective combat involves movement.

High-level play should look like players attacking while flying, hooking, redirecting, and predicting trajectories.

---

# 9. Grappling Hook

The grappling hook is the second fundamental movement mechanic.

## Basic Hook Behavior

The player aims and activates the hook.

The hook travels toward the selected direction.

If it reaches valid terrain, it attaches.

While attached, the player is pulled toward the anchor point.

The player can release the hook at any time.

## Momentum

The hook should not simply move the player directly toward the anchor at a fixed velocity.

Existing momentum should matter.

A fast-moving player hooking a ceiling or wall should create an arc or slingshot effect.

Releasing the hook preserves velocity.

This allows skilled players to convert:

- vertical speed into horizontal speed
- explosion momentum into swinging movement
- falling momentum into a slingshot
- one hook interaction into another

## Hook Restrictions for MVP

For the first implementation:

- hooks attach only to arena geometry
- hooks do not attach to players
- hooks do not attach to grenades
- no advanced rope simulation is required

The mechanic should be predictable and game-like rather than physically realistic.

Hooking other players can be explored later.

---

# 10. Grenade and Hook Interaction

The interaction between these mechanics is the core skill system.

Examples of intended emergent techniques:

### Grenade Jump

Fire a grenade near yourself and use the explosion to gain speed or height.

### Hook Redirect

Gain speed from a grenade, attach to a wall or ceiling, then use the hook to change direction.

### Slingshot

Hook terrain while moving rapidly, build an arc, then release at the correct moment to launch forward.

### Blast Slingshot

Hook terrain and use an explosion while attached to dramatically change velocity.

### Momentum Chain

Combine repeated grenades, hooks, jumps, and terrain interactions without losing speed.

These should not necessarily be implemented as named mechanics.

They should emerge naturally from the physics system.

---

# 11. Combat and Death

The MVP should keep combat rules simple.

Initial recommendation:

Players have a small health pool.

Grenades deal damage based on explosion proximity.

A player dies when health reaches zero.

The exact number of hits required should be tuned through testing.

Combat should favor relatively fast kills.

Potential starting point:

- direct or near-direct grenade hit is highly damaging
- distant explosion causes lower damage and knockback
- players survive a small number of imperfect hits

Death should be visually satisfying and clear.

Respawn delay should be approximately 1 to 2 seconds at most.

---

# 12. Kill Streak System

Kill streaks are part of Hookblast's core personality.

A player's visual appearance changes based on the number of kills they have achieved since their last death.

Example progression:

0 kills: Normal
2 kills: Tier 1
4 kills: Tier 2
6 kills: Tier 3
8 kills: Tier 4
10 kills: Tier 5
15 kills: Extreme state

Exact colors and thresholds are not important for the MVP.

What matters is that players can immediately recognize:

"That player is cooking."

## Design Purpose

The streak system creates:

- status
- tension
- player-created objectives
- memorable moments
- bragging rights
- visual progression within a single life

Dying resets the streak.

## Important Rule

Kill streaks should not make a strong player mechanically stronger in the default game.

Avoid bonuses such as:

- increased damage
- more health
- faster movement

The reward is visual status.

This avoids a runaway feedback loop where the best player becomes increasingly difficult to kill.

Future modes may add a bounty value to high-streak players.

---

# 13. Powerups

Powerups are desirable, but they are secondary to movement.

The MVP does not require a large powerup system.

If time allows, implement one or two.

Powerups should preferably modify mechanics rather than provide boring statistical bonuses.

Good examples:

## Triple Grenade

Fire three grenades in a spread.

Useful both offensively and for unusual movement.

## Big Blast

Temporarily increases explosion radius and knockback.

## Rapid Fire

Temporarily reduces grenade reload time.

## Bouncy Grenades

Grenades bounce more aggressively before exploding.

## Cluster Grenade

Grenades split into several smaller explosions.

## Super Hook

Temporarily increases hook range or pulling force.

The goal is to create new situations and movement possibilities.

Avoid generic bonuses such as:

"+10 percent damage."

---

# 14. Arena Design

Initial arenas should be small and readable.

The arena itself is part of the movement system.

Useful geometry includes:

- floors
- walls
- ceilings
- platforms
- pillars
- gaps
- tunnels
- angled surfaces

Different geometry should enable different movement techniques.

A good arena should contain recognizable areas where experienced players discover useful hook and grenade routes.

## MVP Arena

Start with one simple test arena.

It should include enough geometry to test:

- open movement
- grenade jumping
- ceiling hooks
- wall hooks
- swinging
- narrow passages
- combat at different heights

Do not spend significant development time creating multiple polished maps before movement feels good.

If time remains, create 2 to 3 simple arenas using the same visual assets.

---

# 15. Bots

The MVP should support playing against bots.

Bots do not need to replicate expert human movement.

Their main purpose is to create targets, pressure, and chaos while testing the game alone.

## Bot Inputs

Bots should interact with the game using the exact same abstract input system as human players.

Example:

PlayerInput:

- moveX
- aimDirection
- jump
- fire
- hook

A bot produces PlayerInput just like keyboard, mouse, or controller input.

## MVP Bot Behavior

Bots should be able to:

- identify opponents
- move toward useful positions
- aim approximately at opponents
- fire grenades
- jump
- avoid obvious danger
- use the hook occasionally
- attempt basic grenade movement

They do not need advanced pathfinding initially.

Some imperfection is desirable.

The game should feel energetic rather than like a tactical AI demonstration.

---

# 16. Local Players

The game architecture should support multiple local players even if the initial testing focuses on one human plus bots.

Possible configuration:

Player 1: Keyboard and mouse
Player 2: Controller 1
Player 3: Controller 2
Player 4: Bot

All players should use the same PlayerInput abstraction.

This makes future local party modes much easier to implement.

---

# 17. Controls

## Keyboard and Mouse

A / D: Move

Space: Jump

Mouse: Aim

Left Mouse Button: Fire grenade

Right Mouse Button: Hook

## Controller

Left Stick: Move

Right Stick: Aim

A or equivalent primary face button: Jump

Right Trigger: Fire grenade

Left Trigger: Hook

The game should be fully playable using either input method.

Neither control scheme should receive abilities unavailable to the other.

---

# 18. Camera

For the initial single-player-versus-bots prototype, the camera should prioritize readability.

Recommended starting behavior:

- camera loosely follows the human player
- slight look-ahead based on velocity or aim
- enough zoom to see nearby threats
- fast movement should not constantly move the player off-screen

Camera behavior may need substantial tuning once movement speeds become high.

For local multiplayer, a future mode may use a shared camera that dynamically zooms to contain all active players.

---

# 19. Game Feel

Game feel is more important than content quantity.

Prioritize:

- responsive input
- satisfying acceleration
- strong explosion impulse
- predictable hook behavior
- clear impact feedback
- screen shake
- particles
- trails at high speed
- impact flashes
- satisfying audio
- short hit-stop if appropriate
- visible high-speed movement

Juice should support readability rather than overwhelm it.

A grenade explosion should feel powerful even with placeholder graphics.

---

# 20. Art Direction

The MVP does not need polished art.

Use a simple, readable visual style.

Recommended approach:

- geometric player shapes or simple characters
- strongly differentiated player colors
- clean level geometry
- bright grenade projectiles
- obvious explosions
- visible hook line
- simple background

Avoid spending the weekend on animation pipelines or detailed character artwork.

Personality can come from:

- exaggerated movement
- particles
- funny ragdoll-like deaths
- expressive sound
- streak effects

Visual identity can be developed after gameplay proves itself.

---

# 21. Audio

Basic audio should exist before final playtesting because sound strongly affects perceived game feel.

MVP sounds:

- grenade fire
- grenade explosion
- hook fire
- hook attach
- jump
- player hit
- death
- kill
- respawn
- streak increase
- match victory

Sound does not need to be final quality.

---

# 22. HUD

Keep the HUD minimal.

Display:

- player score
- leading score
- current kill streak
- match target or timer

Optional:

- compact kill feed
- leader indicator
- current powerup

Avoid covering the arena with UI.

---

# 23. Match Flow

## Start

Player selects:

- number of bots
- arena
- score target

Then starts immediately.

## During Match

Players fight until the kill target is reached.

Players respawn rapidly after death.

Kill streak appearance updates during play.

## End

Display:

- winner
- kills
- deaths
- best streak

Primary actions:

- Rematch
- Return to menu

Rematch should restart quickly.

---

# 24. Technical Direction

## Platform

Browser-first.

The MVP should run as a web game.

This allows:

- extremely fast iteration
- easy AI-assisted development
- simple deployment
- instant sharing through a link
- keyboard and controller testing
- future online multiplayer experimentation

Desktop packaging can be explored later if the game proves successful.

---

# 25. Proposed Technology Stack

Language:

TypeScript

Build tooling:

Vite

Rendering:

PixiJS

Physics:

Custom player movement and momentum simulation.

A physics library such as Rapier2D may be used for collision queries or dynamic objects where helpful, but it should not define the feel of player movement.

Input:

Browser keyboard, pointer, and Gamepad APIs.

Audio:

Web Audio or a thin game audio wrapper.

Testing:

Vitest for simulation, game rules, physics helpers, and deterministic logic where practical.

---

# 26. Simulation Architecture

The game simulation should remain independent from rendering.

Rendering reads game state.

Physical input devices produce abstract input.

Game modes define match rules.

Recommended separation:

Game Simulation
-> Players
-> Grenades
-> Hooks
-> Arena
-> Pickups
-> Game Mode
-> Bots

Rendering
-> reads simulation state
-> draws using PixiJS

Input
-> KeyboardMouseController
-> GamepadController
-> BotController
-> produces PlayerInput

This separation should make future networking easier.

---

# 27. Fixed Timestep

The simulation should use a fixed update rate.

Recommended starting value:

60 simulation ticks per second.

Example:

TICK_RATE = 60
DT = 1 / 60

Rendering can run independently.

Fixed simulation timing will help with:

- consistent physics
- reproducible behavior
- bots
- debugging
- future replays
- future networking

---

# 28. Game Mode Architecture

Even though only Deathmatch exists in the MVP, game rules should not be hardcoded directly into player physics.

Create a lightweight GameMode abstraction.

Possible responsibilities:

- match start
- player spawn
- player death
- scoring
- win condition
- match end

Future modes should be able to reuse the same player and physics systems.

Avoid overengineering a generalized rules engine.

The abstraction only needs to prevent Deathmatch-specific rules from becoming entangled with the simulation.

---

# 29. Important Physics Parameters

Movement values should be centralized and easy to modify.

Examples:

- gravity
- ground acceleration
- air acceleration
- ground friction
- maximum ground speed
- jump velocity
- grenade projectile speed
- grenade reload time
- explosion radius
- explosion damage
- explosion impulse
- self-explosion multiplier
- hook range
- hook pull force
- hook firing speed
- hook release behavior
- maximum velocity if required

Tuning these values is part of game design, not implementation cleanup.

They should be easy to modify during playtesting.

---

# 30. AI Coding Agent Guidelines

Agents working on Hookblast should follow these principles:

1. Keep the game simulation independent from PixiJS rendering.
2. Keep physical input devices independent from player behavior.
3. Human players and bots must both generate the same PlayerInput structure.
4. Use a fixed simulation timestep.
5. Do not introduce large frameworks without clear immediate benefit.
6. Avoid an ECS for the MVP.
7. Prefer simple classes, functions, and interfaces.
8. Centralize gameplay tuning constants.
9. Prioritize gameplay feel over abstractions.
10. Do not implement hypothetical future systems unless they directly improve MVP architecture.
11. Keep future multiplayer possible, but do not implement networking during the MVP.
12. Keep game modes separate from core movement and combat rules.

Primary architectural rule:

"The game simulation must not depend on rendering or physical input devices. Rendering reads simulation state. Controllers produce abstract PlayerInput. Game modes define match rules independently of player physics."

---

# 31. MVP Scope

## Must Have

The MVP is complete when it contains:

- playable browser build
- one human player
- keyboard and mouse controls
- controller controls
- horizontal movement
- jumping
- aiming
- grenade launcher
- grenade explosions
- self-blast movement
- momentum preservation
- grappling hook
- hook momentum preservation
- player damage
- death
- respawn
- FFA Deathmatch
- scoring
- kill streak tracking
- visible streak progression
- at least one bot
- one functional arena
- match ending
- rematch

## Strongly Desired

If time allows:

- 2 to 4 bots
- multiple local controllers
- basic particles
- screen shake
- basic audio
- kill feed
- high-speed trails
- 2 or 3 arenas
- one powerup

## Optional

Only implement if the core game already feels good:

- second powerup
- player customization
- additional bot difficulty
- detailed match statistics
- sophisticated menu
- advanced visual effects

---

# 32. Explicitly Out of Scope for MVP

Do not implement:

- online multiplayer
- accounts
- matchmaking
- dedicated servers
- ranked play
- progression system
- cosmetics store
- unlocks
- Steam integration
- achievements
- map editor
- replay system
- advanced character animation
- complex weapon selection
- multiple character classes
- card drafting
- teams
- Last Player Standing
- Bounty mode
- player-to-player hooking
- sophisticated bot navigation
- procedural maps

These can be explored after the gameplay prototype succeeds.

---

# 33. Recommended Development Order

## Phase 1: Movement Sandbox

Build:

- arena collision
- player movement
- jumping
- aiming
- grenade projectile
- explosions
- self-blast momentum
- hook
- momentum preservation

Test with no enemies.

Do not continue until movement is enjoyable.

Success question:

"Would I willingly spend five minutes moving around this empty arena?"

---

## Phase 2: Combat Sandbox

Add:

- second player or dummy target
- damage
- knockback
- deaths
- respawns
- kill attribution

Test whether fighting while moving feels natural.

---

## Phase 3: Bots

Add:

- BotController
- basic target selection
- aiming
- grenade firing
- movement
- basic hook use

The goal is not intelligent AI.

The goal is making solo matches entertaining.

---

## Phase 4: Match Rules

Add:

- Deathmatch mode
- scoring
- win condition
- match restart
- results
- kill streak tracking

---

## Phase 5: Game Feel

Add:

- explosion particles
- player hit feedback
- hook feedback
- camera tuning
- screen shake
- sound
- streak effects
- high-speed effects

---

## Phase 6: Extra Content

Only after the previous phases work:

- additional arena
- extra bots
- first powerup
- local multiplayer improvements

---

# 34. MVP Success Criteria

The prototype should be considered successful if most of the following are true.

## Movement

Players enjoy moving around even without combat.

Players naturally begin experimenting with grenade and hook combinations.

Players can noticeably improve their movement after a short amount of practice.

There are movement techniques that require timing and precision.

High-speed movement remains controllable enough to be intentional.

## Combat

Moving aggressively is usually more effective and enjoyable than standing still.

Grenades feel useful both as weapons and movement tools.

Deaths are fast enough that losing does not become frustrating.

Players frequently create surprising or funny moments.

## Accessibility

A new player understands the controls within approximately one minute.

A controller player can perform the same important mechanics as a keyboard and mouse player.

Basic actions are forgiving enough for beginners.

## Mastery

Experienced players can:

- move faster
- preserve momentum longer
- use arena geometry better
- aim while moving
- combine hooks and grenades
- escape dangerous situations
- chase opponents more efficiently

Skill should visibly affect how a player moves through the arena.

## Replayability

After one match, players want another match without needing additional progression or rewards.

This is the most important test.

---

# 35. Main Design Risks

## Risk 1: Grenade Movement Feels Weak

If explosions do not produce satisfying movement, the game loses its identity.

Solution:

Prioritize strong impulse, momentum preservation, responsive control, and extensive tuning.

## Risk 2: Hook Makes Movement Too Easy

If holding the hook button automatically solves traversal, skill expression disappears.

Solution:

Make basic hooking accessible while rewarding precise aim, timing, release, and geometry usage.

## Risk 3: Combat Encourages Camping

If stationary grenade spam is effective, the movement system becomes irrelevant.

Solution:

Tune arenas, projectile behavior, reload timing, knockback, and player vulnerability to favor mobility.

## Risk 4: High Speed Becomes Unreadable

If players regularly leave the camera or cannot understand what killed them, mechanical depth becomes frustration.

Solution:

Tune camera behavior, projectile visibility, speed effects, arena scale, and maximum practical velocity.

## Risk 5: Too Much Weekend Scope

Powerups, modes, art, bots, menus, and polish can distract from the core.

Solution:

Movement first.

Everything else is optional until grenade plus hook movement feels excellent.

---

# 36. Long-Term Direction

If the MVP succeeds, Hookblast can grow into a broader physics arena platform.

Potential structure:

## Solo

Human versus bots.

## Local Party

2 to 4 players plus optional bots.

Modes such as:

- Deathmatch
- Teams
- Last Player Standing
- Blastbound

## Online

Potentially:

- small private matches
- 8-player FFA
- 16-player FFA
- team modes
- custom servers

## Competitive Depth

Long-term mastery can emerge from:

- movement routes
- hook geometry
- grenade timing
- aerial aiming
- momentum optimization
- predictive combat
- map knowledge
- advanced movement techniques

The goal is not to continuously add abilities.

The goal is to let players become increasingly skilled with a small number of expressive mechanics.

---

# 37. Hookblast in One Sentence

Hookblast is a fast 2D arena game where players use grenades and grappling hooks to fight, build ridiculous momentum, and master a simple physics system with a deep mechanical skill ceiling.

---

# 38. MVP North Star

When deciding whether to add, remove, or change a feature, ask:

"Does this make moving, fighting, or mastering momentum more fun?"

If the answer is no, it probably does not belong in the MVP.