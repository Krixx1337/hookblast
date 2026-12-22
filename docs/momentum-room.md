# Momentum room

A grey-box toy room that answers one question: **is moving, slamming and throwing fun with no goal, on both keyboard/mouse and controller?** If it isn't, nothing gets built on top.

It lives beside the old game: simulation in `packages/momentum`, client in `src/momentum`, page `/room.html`. The old game is untouched. Contract: `packages/momentum/src/types.ts`.

Out of scope: vaults, breakable blocks, cores, menus, new art, scoring modes, online, touch.

## Rules

All numbers are starting guesses, kept together in one tuning file.

### Movement (60 Hz, body 28x28)
- Gravity 1250, fall cap 1800, speed cap 2400. No Teeworlds velocity ramp.
- Run 500. Ground speed above 500 decays gently, even with a direction held.
- Ground jump 660, **added** to any upward speed. One air jump: `vy = min(vy - 250, -600)`.
- Coyote time 6 ticks, jump buffer 6 ticks. Blast-then-jump and jump-then-blast within that window must reach a similar height.
- Air control accelerates to 300 but never removes speed in the held direction. Holding the opposite way brakes.
- With no direction held in the air: speed above 300 is almost kept (0.995 per 1/50 s); below it, 0.95 for precise landings.

### Hook
- Range 520. Attaches to terrain and to bodies (generous body radius). Pull acceleration 7500.
- Pull can build speed to 900. Above that it **turns** you and keeps your speed. Loss while hooked is at most about 50% per second while faster than 600; below 600 it brakes normally so you can hang.
- Never drifts further than the range: outward speed becomes sideways speed.
- Pull on a body splits by mass. The player gets `m/(1+m)`, the body `1/(1+m)`. Terrain counts as infinite mass.
- A light body (mass < 1.5) reaching the player is caught and held. Releasing the hook throws it at player velocity + 900 along aim, and never slower than 900 along the aim, with slight recoil on the player.
- Controller only (`aimAssist`): a launch bends up to 10 degrees to a visible body in range, or to terrain if the straight ray would miss.

### Blasts
- Two charges, minimum 0.18 s between shots. +1 per 0.5 s on the ground (paused above 600), +1 on hook attach (at most once per 0.35 s, and only to an anchor about 150 px away or more), +1 per slam kill.
- Shell speed 1000 plus the player's speed along the aim (only if positive). Gravity 1400, explodes on contact, 2 s fuse.
- Radius 135 (full force inside 48). Self impulse 768. Bodies take 900 / mass and only about 30 damage. **Grenades launch, collisions kill.**
- Firing backwards while running must not be a good way to travel: under 900 px/s on average, or about 1000 with hook taps added.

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
- Colour is a rule: cream = hookable, yellow = explosive, red = will hurt you, cyan = yours and dangerous. Shape carries the same meaning.
- Short hit-stop on kills by the player only. Never freeze for events the player didn't cause.
- Every verb has a sound.

## Playtest gate
Ten minutes on each input. Pass if you keep messing around by choice on **both**.
