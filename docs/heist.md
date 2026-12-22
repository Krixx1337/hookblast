# Hookblast: the heist

> Smash in. Grab the core. Get out before it all comes down.

A single-player, run-based action game built on the momentum room's movement (`momentum-room.md`).
A run is 6 vaults and a boss, 8–12 minutes. Keyboard + mouse or controller, desktop only, no server.

Movement, terrain hook and gravity stay Teeworlds. New fun comes from weapons, bodies, breakable
walls, relics and goals. Weapons and hook have no ammo limit beyond reload.

## One vault (60–100 s)

1. **Break in.** Start at the door. The core is deep inside. There is always an open route; brittle
   walls are shortcuts and hide loot. Enemies are fuel and ammo as much as threats. Lingering past
   par raises the alarm, and hunters start to arrive.
2. **Grab the core.** Touch it. Big moment: hit-stop, the music flips, the vault starts to die.
3. **Get out.** The collapse spreads outwards from the core room along the open paths, always
   speeding up, eating walls and floors. **Overdrive** runs until you leave: weapons reload twice as
   fast and the chain can't break. The way out is the door you came in by, so walls smashed on the
   way in are your fast way back.
4. **Payday.** Loot, time, best chain, grade (S/A/B/C). Pick 1 of 3 relics. Loot buys a reroll or a heart.

The collapse never kills outright: it costs a heart and throws you towards the exit, at most once
every 1.2 s. Hearts: 3 at the start, 6 at most. At 0 the run ends; the next one is one button away.

## Tiles (32 px)

| Char | Tile | Rule |
| --- | --- | --- |
| `.` | empty | |
| `#` | steel | Only the collapse removes it. |
| `b` | brittle | Breaks from blasts, slams, thrown bodies, bruiser and warden charges. Breaking it while slamming costs little speed. |
| `$` | safe | Tough brittle, full of loot. |
| `t` | TNT | Any damage lights it; it blows up shortly after, sets off neighbours, and launches you. |
| `^` | spikes | Solid. Touching costs a heart and knocks you off. |
| `o` | bouncer | Solid. Throws you off its face at high speed, sideways speed kept. |

Everything solid can be hooked. A connected group of 1–4 brittle tiles breaks per hit area, not whole walls.

## Bodies

| Kind | Role |
| --- | --- |
| drone | Drifting fodder. Harmless. Light. |
| crate | Ammo. Light. |
| popper | Floating mine. Arms when you come close, and blows up after a clear blink. Hook it and throw it: a free bomb. Light. |
| turret | Fixed to walls. Shows its aim line, locks, then fires a slow bolt. Can't be moved. |
| bruiser | Heavy charger. Smashes brittle walls: bait it into opening the way. |
| hunter | Fast homing chaser that comes with the alarm and the escape. Hurts on touch unless you are slamming. Light: catch it and throw it. |
| warden | The boss. A huge bruiser that demolishes its own arena to reach you. |

Slamming always beats contact damage, except spikes and a charging bruiser or warden head-on.

## Relics

Rule changes, not +5%. A relic is a small change to `Mods`; the simulation reads only `Mods`.

## Modes

- **Heist**: the full run, seeded at random. Winning unlocks the next heat (0–5).
- **Daily**: same seed for everyone that day, fixed start weapon and heat 1. Shareable text result.
- **Rush**: 3 minutes in one arena. Never touch the floor: the chain multiplies loot and kills add time.
- **Training**: one short handmade vault that teaches by doing.

## Look

Colour is a rule: cream can be hooked, yellow explodes, red hurts, cyan is yours. Themes change only
background and steel. Dark silhouettes on a vivid sky, thick outlines, chunky debris.

## Code

- `packages/momentum/src/heist-types.ts` is the contract.
- `world*`, `weapons/`, `enemies/`: simulation. `levels/`: generator, chunks, boss, arena, training.
- `run/`: run flow, relics, scoring, daily seed, unlocks. No DOM.
- `src/momentum/`: rendering. `src/momentum/shell/`: app flow, menus, HUD, music, settings, saves.
- The simulation is deterministic: seeded random only, no Math.random, Date, Math.pow, Math.hypot.
