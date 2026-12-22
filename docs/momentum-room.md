# Momentum room

A grey-box toy room that answers one question: **is moving, slamming and throwing fun with no goal, on both keyboard/mouse and controller?** If it isn't, nothing gets built on top.

It lives beside the old game: simulation in `packages/momentum`, client in `src/momentum`, page `/room.html`. The old game is untouched. Contract: `packages/momentum/src/types.ts`.

Out of scope: vaults, breakable blocks, cores, menus, new art, scoring modes, online, touch.

## Rules

Weapons 1-4 on the number keys, mouse wheel, Q for the last one used. Controller: RB next, Y last used, D-pad picks directly.

All numbers are starting guesses, kept together in one tuning file.

### Movement (60 Hz, body 28x28)
**Teeworlds is the base: core movement must feel familiar to its players at once.** Numbers come from `TEE_PHYSICS_TUNING`. A change to it has to earn its place: it may quietly help, but a Teeworlds player must not feel it as wrong. New ideas belong in weapons, throwing and slamming.

As in Teeworlds:
- Gravity 1250. Run 500, acceleration 5000, ground friction 0.5 per 1/50 s with no direction held. Ground jump 660, one air jump 600.
- Air control 250, acceleration 3750. With no direction held, air friction is 0.95 per 1/50 s at any speed.
- Holding the direction you're moving in never costs speed, on the ground or in the air.

Kept changes, because they only help:
- Ground jump is **added** to upward speed. Air jump is `vy = min(vy - 250, -600)`, so it never cuts a launch short; when falling it is Teeworlds' air jump.
- Coyote time 6 ticks, jump buffer 6 ticks. Blast-then-jump and jump-then-blast within that window reach a similar height.
- No velocity ramp: speed is honest, since slams depend on it.
- Fall cap 1800, speed cap 2400.

Playtest switch (`looseAir`, T or the controller's View button): the earlier air control, limit 300 and 0.995 per 1/50 s above it. Off by default. One of the two gets deleted after the playtest.

### Hook
**On terrain it must feel exactly like Teeworlds** (playtest feedback: Teeworlds players should feel at home at once). The rules and numbers come from `updateHook` in `packages/physics/src/character.ts` and `TEE_PHYSICS_TUNING`:
- Range 380, flies at 4000, pull 7500. A miss retracts, and you press again to retry.
- Pull works beyond 46 from the anchor. Downward pull is x0.3. Sideways pull is x0.95 when holding that way, otherwise x0.75.
- A pull that would raise speed above 750 is ignored; one that lowers speed always applies. No speed-keeping turns, no hang damping, no rope-length limit.
- Speed above that comes from weapons, not from the hook.

Beyond Teeworlds, for grabbing things:
- Attaches to bodies too (generous body radius). Pull on a body splits by mass: the player gets `m/(1+m)`, the body `1/(1+m)`.
- A light body (mass < 1.5) reaching the player is caught and held. Releasing the hook throws it at player velocity + 900 along aim, and never slower than 900 along the aim, with slight recoil on the player.
- Controller only (`aimAssist`): a launch bends up to 10 degrees to a visible body in range, or to terrain if the straight ray would miss.

### Weapons
No ammo and no charges (playtest feedback: limits killed the chaos). **Every weapon is also a way to move.** Each reloads on its own, even when it isn't in hand, and switching is instant, so swapping fast is the skill. All are automatic: hold to keep firing.

| Slot | Weapon | Attack | Movement | Reload |
|---|---|---|---|---|
| 1 | Grenade | Arcing shell, blast radius 135 (full inside 48), bodies take 900 / mass and about 30 damage | Self-blast 768: the big launch, needs a surface | 0.35 s |
| 2 | Shotgun | 7 instant pellets, about 24 degree cone, range 300. Point blank throws a drone at about 1300 and nearly kills it | 600 kick opposite the aim, works in mid-air. First removes 60% of the speed going against the kick, so it is a sharp change of direction | 0.75 s |
| 3 | Gatling | 15 instant bullets a second, range 700, 7 damage each, small push | Steady thrust opposite the aim, weaker than gravity: glide, steer and slow a fall. Builds sideways speed up to 900, never beyond | 0.067 s |
| 4 | Vortex | Orb at 900 that opens on contact or after 0.25 s and pulls everything within 320 for 0.45 s, then pops with a 500 push. Bodies it gathers crash into each other | Pulls the player too: a slingshot you can place anywhere. It turns fast players instead of braking them, unlike the hook | 1.4 s |

- **No single weapon can climb forever in open air.** Aimed any way you like and held down, it loses height over 5 s. Combining weapons and the hook may climb: that is the reward for swapping.
- Shell speed gains the player's speed along the aim (only if positive). Grenades have gravity 1400, explode on contact, 2 s fuse.
- A slam kill reloads every weapon at once.
- Direct hits stay weak. **Weapons launch, collisions kill**, except the gatling, which slowly wears things down.
- Everything a weapon moves becomes `owned`, so knock-on kills count.
- Adding a weapon means one definition file, its id, and its look and sound. `World` must not know weapons by name.

### Slam
- Damage = `(closing speed - 600) / 5`, otherwise a harmless bump. The player's slams start at 850, body hits at 800. Neither a jump nor a double jump may kill.
- Closing speed between bodies is the full relative speed, so grazes count on purpose: at these speeds generous hits feel fair. Terrain uses straight-on speed.
- A slam that hurts but doesn't kill stuns a bruiser.
- `slamming` is true at player speed 850 or more. Touching a drone then always kills it.
- A kill keeps 92% of the player's speed. A hit that doesn't kill bounces the player at 70%.
- The same law applies body vs body and body vs terrain. Bodies the player threw or blasted stay `owned` for 1.5 s and their kills count.

### Bodies
| Kind | Mass | Health | Behaviour |
|---|---|---|---|
| Drone | 0.5 | 50 | Floats, drifts gently |
| Bruiser | 3 | 150 | Walks; 0.7 s windup, then a straight charge that knocks the player away. Stunned after hitting a wall |
| Crate | 0.3 | 40 | Inert ammo |

Keep about 6 drones, 2 bruisers and 8 crates alive. Respawn after about 2 s, away from the player. A drone and a crate are always visible from the start; bruisers never start or respawn near it.

### Failing
No health and no death screen. Falling out respawns in 0.4 s. A bruiser hit, a fall or 0.4 s standing on the ground breaks the chain. So does hanging almost still on the hook for 1.5 s.
Bruisers ignore the player until their first input. After a hit there are about 2.5 s of protection.
Restart is instant (R, or Start on a controller) and builds a new world.

## Feel
- Camera is locked to the player at a fixed zoom (playtest feedback: a moving view got in the way).
- Colour is a rule: cream = hookable, yellow = your weapons and explosives, red = will hurt you, cyan = yours and dangerous. Shape carries the same meaning.
- Short hit-stop on kills by the player only. Never freeze for events the player didn't cause.
- Every verb has a sound.

## Playtest gate
Ten minutes on each input. Pass if you keep messing around by choice on **both**.
