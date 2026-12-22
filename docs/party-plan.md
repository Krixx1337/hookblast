# Hookblast • Party playbook

## Party prototype • saved on feat/party-playground at cfd3f72

The active project is back on Heist. Demolition Derby is planned only. To play the saved prototype on its branch, run `npm run dev` and open `/party.html` on the printed local URL. Heist and Classic keep their original routes. No deployment or migration is required.

- **Playable now.** Playground with a moving target, Ring Out, Sky Volley and Switch Run. Select a mode directly or press 1–4. Each competitive event has three local bots and instant rematches.
- **Controls.** A/D to move, Space to jump twice, mouse to aim, left click to fire and hold right click to grapple. R restarts, Esc pauses and M toggles sound. A standard gamepad uses the sticks, LB or A to jump, RT to fire, LT to hook, RB to cycle modes and Y to restart.
- **Movement choice.** Classic character physics with additive blast jumps, six-tick jump buffering and ledge forgiveness, and a 540 px hook. Automated traces cover the shelf route and timing. Human preference is still open.
- **Next party experiment.** Compare Demolition Derby with Ring Out on matching layouts. Keep Sky Volley for team play. Switch Run remains playable on the prototype branch and moves to the backlog for further development.
- **Later.** Party playlists, session points, pickups, new worlds and polish remain proposals.

**One hook, one trigger, a different reason to fly every round.** The most promising moment is a player who misses a volleyball spike, fires at their own feet, swings under the ball and saves it. That same recovery should win a race or ruin someone's escape.

## Agreed direction

- Make Hookblast a collection of short, replayable physics minigames. Heist is an optional candidate.
- Preserve the Teeworlds-inspired feel of movement, hooks, momentum and gunplay. Keep the controls consistent across events.
- **MVP input requirement.** Every minigame and menu must be fully usable with either keyboard and mouse (KBM) or a standard controller. Players must be able to complete a session without switching devices.
- **Make the arena part of the game.** Choose [environmental mechanics](#environmental-mechanics) around each minigame’s objective. Give players a way to turn a hazard into an advantage through timing, aim or movement.
- Prioritize solo competition against bots in both free-for-all and team play. Online play can wait.
- **MVP priority agreed.** Prove movement, bot play and replay value before investing in visual polish. Fix visual problems immediately when they make a round hard to understand or control.
- **Visual direction agreed.** Keep [Gummy Chaos](#gummy-chaos) as the character and action style. The inflatable water park is the first world. Future worlds can have their own settings, materials, palettes and lighting.
- **First characters.** Start with both the gummy cat and the round gummy blob. Give them equal prominence in early mockups.
- Favor breadth and quick playtests. Keep hosting compatible with Cloudflare Workers Free.
- Preserve the existing games, routes and saves during prototyping.

**Decision ownership agreed.** Codex chooses and verifies technical approaches. Bring trade-offs to the owner when they materially affect gameplay, visual direction, scope, cost or existing player data.

## Engineering defaults

- **Codebase.** Build a local round loop alongside Classic and Heist. Start with the existing multi-character physics and validate the feel against Heist before expanding.
- **Rendering.** Start with simple 2D shapes and sprites in PixiJS v8. Use basic hit and movement feedback for the MVP. Check readability and frame time with four players before producing a full asset set.
- **Hosting.** Run physics and bots in the browser. Keep the existing Cloudflare Workers Free static deployment.

These are starting choices. Adjust them as tests reveal problems. The remaining gameplay proposals and numbers are experimental. The original audit reflects source inspection at f6fcbd1. Human playtesting is pending. STATUS.md and the original MVP notes are local context and may be absent from a fresh clone.

## Decisions still open

| Decision | Current recommendation | Who decides and when |
|---|---|---|
| Mascot and future roster | The cat and blob could share the spotlight. A dumpling could be a later skin. | Decide later whether either needs to be the lead mascot and which characters to add. |
| Couch multiplayer | Start with one human against bots. Use a fixed shared arena where possible. | Owner decides whether multiple local players are a launch goal. Both input methods are required either way. |
| Hook targets and weapons | Always allow terrain hooks. Start with grenade self-launch. Test player pulling, object grabbing and trigger replacements separately. | Playtest for control, griefing and readability before standardizing. |
| Session format | Direct event selection plus shuffle. No persistent power advantage. | Test round length, points, partner rotation and rematch friction once several events work. |
| Fate of Heist | Keep the existing game available during experiments. Try a short team variant later. | Owner decides on retention and the default public route only after comparison. |

## Proposed sequence and checkpoints

1. **Direction.** Use the water park as inspiration for the approved three-event prototype.
2. **Movement lab.** Compare both existing control models in the same room. Include a moving target and a grenade jump route. Save the preferred input traces as regression fixtures. Check that players can see hook attachments, landings and blast direction. Test crowded scenes once the rounds are playable.
3. **Next three-event lineup.** Ring Out, Sky Volley and Demolition Derby. Test the destructible island against the existing fixed arena before adding more tile types.
4. **Party session.** Stitch together a short playlist, repeat individual events on demand and rotate teammates. Use a three-event sampler until five distinct events exist. Verify clean round resets, controller navigation and no leftovers from the previous event.
5. **Expand or cut.** Use replay choices to pick the next experiment. Try a new interaction before adding a second map for a weak event. Revisit the list after each playtest.
6. **Release check, later.** Test the production build on the free static hosting configuration. Verify existing entry points and saves, first-load performance, local bot load, audio and physical controller feel before changing the default route.

## What survives the pivot

The [original vision](../.ai/ideas/mvp-ideas.md) put blast jumps, expressive hooks, immediate respawns and human-equivalent bot inputs first. Keep those. Shorten its 2–4 minute deathmatch into one event. Leave Blastbound's upgrade draft for a separate experiment. The [status report](STATUS.md) documents a thoroughly tested run structure. Its bot completions establish reachability, not the desire to play twice.

**Start a small local round loop alongside both games.** Refactoring Heist would make every sport pay for assumptions about a single hero, enemies and runs. Turning Classic into a general sandbox in place would drag network prediction and snapshots into experiments. Starting from zero risks losing the hardest work to reproduce, the movement. Leave both entry points intact as comparisons.

| Evidence in the checkout | Decision and failure to avoid |
|---|---|
| packages/physics/src/character.ts, stepCharacterWorld at 154, and ballistics.ts | Start here for static collision, hook travel, impulses, swept player contact and shells. Pairwise contact rewinds positions in sequence. Test three players piling onto a ball in mirrored spawn orders before trusting crowded scoring. A ball needs bounce and spin rules of its own. |
| packages/game-core/src/Simulation.ts around 207–251 and 402–490 | Reuse the ordered input pattern and extract grenade launch, blast falloff and self-launch behavior. Firing, damage, prediction, death and respawn are intertwined. An impulse on a ball must never accidentally count as a kill. |
| packages/game-core/src/modes/GameMode.ts | Replace for party play. Its central callback is a kill and standings require combat stats. A clean volleyball rally may generate zero kills. |
| packages/game-core/src/bots/BotController.ts, read | Keep seeded decisions, ground probes and ballistic lead. Nearest living non-self targeting attacks allies. Edge avoidance actively fights gap races. |
| packages/momentum/src/world.ts at 38 and 123–155, hook.ts at 219–272 | Use the shipped feel as a reference. Port reel, release and inherited throw velocity as needed. Held objects follow one world.player. Two grapplers need explicit ownership and simultaneous-hit rules. |
| packages/momentum/src/weapons and hazards.ts | Borrow individual effects and warning cues when demanded. Avoid importing the world, enemy progression, vault generation, relics, shops or boss flow. |
| src/momentum/input.ts, devices.ts, audio.ts, render/gallery.ts | Reuse bindings, glyphs, sound primitives and the gallery technique where independent. Replace player-follow framing in compact arenas with a stable full-court view. Keep the earlier art with the existing games. |

**First decision gate.** Compare Classic and Heist in matched geometry with the same timed inputs at 60 Hz. Measure jump apex, hook attach/release, speed out of a swing, self-blast distance, wall scrape and chaining a blast into a second hook. Record both trajectories and ask which feels better blind. Classic replaces vertical speed on jump. Heist preserves upward momentum and supports buffered jumps and a short grace period after leaving a ledge. Test jumping one tick before, on and one tick after a blast, pressing jump just before landing and jumping just after leaving a ledge. Count intentional recoveries onto a marked shelf alongside trajectory measurements. Prefer the model that preserves deliberate chains and gives players reliable control. Classic is the starting candidate. If it loses, move the winning control math behind the multi-player step before making maps. Keep one tuning set across rounds. Never silently change air control for a pickup.

## First playable experiment and proposed playlist

One human plus three local bots. Once five events are ready, Quick Play starts a five-event shuffle, with direct practice and instant replay of any event. Once the catalog permits, avoid back-to-back events from the same family. Show a five-second playable example on first encounter, skip thereafter. One line states the goal. Award 3/2/1/0 in FFA, 3/0 per teammate and 1.5 each for a team draw. Split tied FFA places evenly. Rotate partners across team events. Show the next goal during results. No economy or persistent advantage.

**First three bets** use a single kit of ceiling anchors, side shelves, two spawn pairs and a center gap. Swap the floor, net and boundaries. Pair each with a visual test at actual player size.

### Ring Out

Blast opponents off the stage. No HP. Keep an underside hook point for last-second saves.

- Award one point to the opponent who delivered the strongest single knockback in the last three seconds before a fall. Measure the actual velocity change, excluding self-blasts. For equal strength prefer the later tick, then the lower stable player ID for exact same-tick ties. Show one credited attacker.
- Clear hit history after half a second continuously grounded on safe terrain or on respawn. A fall with no eligible hit costs the falling player one point.
- Respawn after one second. For the first second back, ignore enemy impulses and exclude them from scoring history. End protection early on firing. Keep self-launches available.
- Test a strong launch followed by a graze, simultaneous blasts, a recovery followed by a fresh fall and a blast on the spawn tick.

### Sky Volley

Land the ball on the opposing floor. Two players per side, body bumps and blast impulses, scenery hooks only. Keep players on their half. Use a high serve toward the side that conceded and show a landing shadow. If spam dominates, tune how often blasts affect the ball without changing player movement.

- First to three wins immediately. At 60 seconds, finish only a rally already in play. Stop after ten extra seconds even if the ball is airborne. Count a point on the final tick, then compare scores. An unfinished rally awards nothing. Allow a draw.
- If the ball remains within one ball radius of the same spot for two seconds during play, reset to a neutral serve without awarding a point or pausing the clock. At or after 60 seconds, end a trapped rally instead of serving again.
- The bot covers deep when the human moves or jumps toward a reachable interception. It steps in if the human misses or can no longer reach the ball. Test a long rally, a stuck ball, a last-tick point and a missed human save.

### Demolition Derby • next prototype

**Last player on the island wins.** One human and three bots start on a floating island made of breakable sections. A grenade can launch a rival, cut off their landing or blow away the ground you need for your own recovery.

- **First map.** Reuse Ring Out’s jump distances and water boundary. Build a broad brittle deck with two lower recovery shelves and a few exposed permanent hook anchors. Keep permanent anchors off the walking surface so nobody can camp on indestructible ground. Remove invisible ceiling hooks for this event.
- **First rules.** Keep normal self-launch and knockback. A blast breaks a small patch of brittle floor, including under the shooter. Aim for a gap a player can fall through. No automatic collapse in the first test, so players can tell what caused each hole.
- **Finish.** One life each. Resolve falls together at the end of the tick. The last survivor wins. Share first if the final players fall together or multiple players survive 45 seconds. Offer an immediate retry after human elimination in solo play. Rebuild the island on every restart.
- **Bots.** Aim at a rival’s landing spot when it offers a better shot than a direct hit. Check the planned foothold and escape anchor after each break. Recover before attacking again.
- **Keep or cut.** Alternate fixed and destructible versions with the same survival rules, layout and bot seeds. Look for deliberate floor shots, improvised hook saves and voluntary rematches. If most deaths feel random, shrink the blast footprint or widen recovery routes before adding more mechanics.

### Switch Run • retained for later

Race two laps through three ordered gates. Offer a safe ground route and a faster, riskier swing shortcut on fixed terrain. Keep self-blasts. Disable player blocking and all effects of enemy shots. Step racers individually with `stepCharacter` to skip pairwise pushes. Reset falls to the last gate. If one path dominates, change the geometry first. Defer moving supports, switches and dynamic hook anchors.

## Minigame candidates

Times are suggested regulation lengths in seconds. Share tied places. Sky Volley has a hard maximum of 70 seconds.

| Event | Players / cap | One-line goal | Bot decision or twist |
|---|---|---|---|
| Ring Out | FFA 45 | Blast rivals off the stage. | Recover first, then attack exposed edges. |
| Sky Volley | 2v2 60 | Land the ball on their floor, first to three. | Cover a committed teammate and rescue missed returns. |
| Demolition Derby | FFA 45 | Be the last player above water. | Cut off landings while preserving an escape route. |
| Switch Run | FFA 50 | Clear the gates in order twice. | Compare swing risk against the safe route. Rank unfinished racers by gates then route distance. |
| Return Address | FFA 40 | Score hits with the returning blade. | Swing past a rival to bend the return path. Outbound only pushes. |
| Bounty Bounce | FFA 45 | Get knockouts, the crown pays double. | Hunt the leader or take a safer shot. |
| Rising Static | FFA 40 | Spend the most time above the electric tide. | Read the next safe anchor. Respawn high after a dunk. |
| Bell Tower | FFA 35 | Ring the highest sequence of bells without touching ground. | Chain swings, bank best chain on landing. |
| Tow War | 2v2 50 | Pull the heavy buoy over your line. | One reels while the other blasts from behind. Closest line wins at time. |
| Fuse Crew | 2v2 45 | Keep the lit fuse in enemy territory longest. | Attack the carrier or guard the rebound. |
| Freight Escape | 2v2 60 | Seat a crate on a plate and exit together first. | Mirrored lanes. One moves freight, one rides the lift to latch the gate. Reset stuck cargo. Rank by latched steps. |
| Last Train | FFA 40 | Stay aboard the moving train longest. | Duck warning beams or swing around the carriage. Score cumulative time. |
| Smash & Grab | 2v2 55 | Crack the safe and bring the core home. | One shared core, hit to dislodge. Escort or intercept. At timeout count possession time. |

Try Return Address next if combat wins, Freight Escape if team play wins, Bell Tower if traversal wins. Retire Smash & Grab if it needs a tutorial beyond the goal line. Hold off on procedural maps until handmade variants prove which geometry matters.

**Pickups should change the next play.** Spawn a clearly announced contested item, one slot, automatic expiry, base weapon returns. A two-shot scatter cannon clears a wide ledge at close range. A one-shot vortex pulls several rivals off a safe perch after a visible windup. A single ricochet shell reaches behind cover with a preview kink. A shield absorbs the next enemy blast, never your own jump. Start with none in races and sports. Test one at a time against the vanilla round. Move or cut any item the leader can monopolize. Pair one visible hazard with one escape route before stacking hazards.

## Shared controls and scope

Test each event twice, once with KBM and once with a physical controller. From the title screen, select the event, move, aim, jump, grapple, fire, use event-specific interactions, pause, resume, finish, rematch and return to the menu. Check that prompts match the active device and that aiming while jumping and grappling feels practical on both.

Move, jump, aim, fire and hook should be enough to start. A different weapon can change what firing does. Teach the difference during warm-up. Keep the same input for a hook release and the same physics for a self-blast. Test whether a returning blade needs a separate way to blast jump before accepting it as a full weapon replacement.

Defer a map editor, general-purpose physics engine rewrite, online services, progression economy, procedural level generation and a large art pipeline. Reconsider a deferred feature when a successful game needs it.

## Environmental mechanics

Start with one signature interaction per minigame. Keep a plain version for comparison. Add a second interaction only if it creates a useful new choice and players can still tell what happened. **Destructible terrain in Demolition Derby comes first.** The other ideas below are candidates for later playtests.

### Pick the mechanic to fit the objective

| Minigame | Arena interaction | Decision for the player |
|---|---|---|
| Demolition Derby | Grenades break the floor | Cut off a rival’s landing or save that patch for your own recovery. |
| Ring Out | Elastic side walls | Bank a grenade around cover or bounce yourself back onto the stage. |
| Sky Volley | A water jet pulses beside the net | Spike before the pulse or let it lift the ball over a defender. |
| Switch Run | Moving hook anchors | Take a reliable ground route or time a release for a shortcut. |
| Freight Escape | A pressure plate controls a lift | Leave the crate on the plate or have a teammate hold it while you lift the cargo. |

### World ideas to mix and match

| World | Possible interactions |
|---|---|
| Water park | Inflatables, slides, water jets and currents |
| Volcano | Brittle rock, rising lava and eruptions with visible warnings |
| Factory | Conveyors, crushers, magnetic cranes and swinging wrecking balls |
| Arctic | Slippery paths, ice that cracks under weight and drifting floes |
| Sky islands | Wind tunnels, shifting platforms and marked low-gravity zones |
| Music festival | Speaker shockwaves and platforms that move on a visible beat |
| Giant kitchen | Rolling fruit, bouncing jelly and rotating blades |

Keep world themes and mechanics interchangeable. A factory fan and a water jet can use the same push force. A volcanic volleyball court can keep the same scoring rules. Other experiments could include momentum-preserving portals, gravity reversal, rearranging platforms or a meteor shower with marked landing zones.

### Playtest one change at a time

1. Pick a specific play the mechanic should enable, such as grappling onto a rising crusher to launch across a gap. Keep the usual controls and movement tuning outside clearly marked effects.
2. Show what will move, when it activates and where it is safe. Give players a chance to react. Bots must respond to the same cues and physics.
3. Compare rounds with the mechanic on and off using the same layout, rules and bot seeds. Check whether players can explain the outcome, deliberately repeat a trick and choose to replay. Watch for bots getting stuck or one route always winning.
4. Simplify or drop the mechanic if it mostly adds surprise deaths. Build reusable support when another event needs it.

### Reusable world objects • future experiments

Take inspiration from Ultimate Chicken Horse. Give each object one predictable behavior and let the layout create surprising combinations. Start with objects placed by hand in a map. Add them as specific minigames need them.

| Object family | Candidates | A play worth testing |
|---|---|---|
| Launch and redirect | Springboards, fans, cannons, seesaws | Redirect a grenade with a fan to hit an explosive barrel behind cover. |
| Moving grapple targets | Rotating arms, pendulums, ropes, ziplines | Hook a swinging weight and release at the top of its arc to clear a gap. |
| Traps | Timed crossbows, saws, pistons, trapdoors, proximity mines | Bait a shot, then cross during the reload window. |
| Triggers and machinery | Pressure plates, buttons, levers, doors, elevators | Roll a boulder onto a plate to hold a shortcut open. |
| Movable and breakable props | Crates, barrels, support beams, suspended platforms | Break a support so a falling platform launches a rival off a seesaw. |
| Unusual physics | Sticky surfaces, magnets, portals, black holes, laser mirrors | Send a cannon shot through a portal while preserving its speed. |

For each object, specify what can trigger it, what it affects, whether a hook can attach and how it resets. Use the same behavior across worlds. A map should be able to place, rotate or link an object without changing its code. Keep the data usable for future player placement or generated layouts. Defer the editor, placement tools and generator.

**First combination to try.** Put one fan beside a gap on a handmade course. Test riding the airflow, then shooting through it. Add a barrel only once players can predict both trajectories. Check that bots can use or avoid the fan and that a missed shot leaves a recovery route.

### Build & Sabotage • future minigame

1. Each player and bot picks one object from a small selection and places it on a shared course. Start with a few legal slots. Protect spawns, the finish and at least one viable route.
2. Everyone races through the modified course using normal hooks and grenades. Reward finishing first and give a smaller bonus for a trap that catches a rival. Avoid rewarding an impassable course.
3. Keep placements between heats, reset moving parts and hazards, then add another object. Clear the course at the end of the match.

Test whether players discover new routes and counters as the course changes. Bots follow the same placement rules and reconsider routes after each heat. Make selection, placement and confirmation playable with either KBM or controller. Try this only after individual objects work well in handmade courses.

## Proposed sandbox architecture

- **Round definition** selects a handmade map, teams, equipment, legal targets, respawn policy, time cap and a small rules function. Map data places shapes, paths, spawn groups, anchors, pickups and named connections. Keep scoring in ordinary typed code. Skip a scripting language and editor.
- **Fixed step** samples identical human and bot inputs, moves players and props, resolves projectiles and contacts, then evaluates sensors, rules and scores once. Sort simultaneous events by stable IDs and explicitly share truly simultaneous finishes. Apply door changes next tick. Render and audio read the result.
- **Interactions** distinguish damage, impulse and tether permission per target. Start with static terrain and a swept bouncing ball. Defer sliding boxes, plates, doors and moving supports until a later event needs them. When added, advance platforms before players and move attached hook points with their supports. A plate senses weight, signals a door or starts a platform. Carry riders by platform displacement, defer closure on overlap, reset trapped props. For contested pulls sum capped forces, never let the last update teleport a prop. Test fast crossings and simultaneous goals.
- **Rules** consume facts like boundary crossed, ball grounded, checkpoint entered and plate pressed. Output points, resets and finish. One scoreboard supports players or teams. A second sport should need a new map and scoring rule, with no change to character motion. Extract shared machinery only on the second use.
- **Bots** choose an objective, reserve a team role briefly, choose a reachable route, then emit the same move/jump/aim/fire/hook inputs as humans. Start with authored jump, swing and blast links verified by simulation. Replan on missed landings. Vary reaction delay, aim error and route ambition. No hidden acceleration or future input. Puzzle bots can use authored subgoals. General puzzle solving is out of scope.
- **Hosting** retain wrangler.jsonc serving dist. Simulate, mix audio and save settings locally. Lazy-load art by theme. No match server, accounts or remote AI. [Static asset requests](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) are free. Check the [Free limits](https://developers.cloudflare.com/workers/platform/limits/) of 20,000 files per version and 25 MiB per file at build time.

### Optional destructible terrain

Maps opt in. Keep fixed terrain as the default. Start with **brittle** sections that break in one blast and **permanent** anchor blocks. Show the difference through seams and shape as well as color. A popped inflatable in the water park and a cracked ice slab in a winter map can follow the same rule.

- [Heist demolition](../packages/momentum/src/demolition.ts) already handles blast footprints, damage thresholds, delayed TNT, loose fragments and break events. Borrow the relevant calculations. Leave safe loot, enemy kills and the single-player world in Heist.
- Collect tile damage during the tick, remove each broken section once and update collision, bot navigation and visuals together. Release hooks attached to vanished sections without erasing momentum. Verify overlapping blasts, disappearing footholds, simultaneous falls, valid surviving hooks and complete terrain reset.
- **Later options.** Reinforced tiles take multiple hits. TNT chains after a visible fuse. Unstable tiles crumble after a step. Regenerating tiles must wait until the space is clear. Add each only when a game needs it.

| Follow-up idea | What changes |
|---|---|
| Spleef | Remove enemy knockback and win by breaking footing alone. |
| Buried Treasure | Expose and collect prizes before rivals reach them. |
| Drill Race | Blast a route downward through layers of rock. |
| Fortress | Protect your team’s core while breaching the opposing walls. |
| Avalanche | Break supports to drop obstacles onto rivals. |
| Escape Velocity | Open a path upward ahead of rising lava. |
| Unstable Volleyball | Each point removes a section of the losing side’s court. |

## Gummy Chaos

### MVP visual scope

- **Build now.** Simple cat and blob silhouettes, flat colors, a readable water park layout, player and team markers, clear edges, hooks, projectiles, objectives and score. Use a brief hit cue and a ball landing shadow where they help players react.
- **Polish later.** Detailed expressions, layered shading, elaborate deformation, particle trails, decorative scenery and additional world art can wait.
- **When to start polishing.** Playtest the rough rounds first. Once movement feels reliable, players can explain the scoring, their actions matter alongside bots and they voluntarily replay an event, polish that event first. Keep experimenting cheaply on the others.

### Art direction

**Use row A for inspiration.** Keep the sunny water park, bold colors and playful energy. Simplify the shapes and shading for gameplay. Matching the reference’s 3D materials, lighting and level of detail is unnecessary.

![Row A shows a pink gummy cat swinging over orange inflatables in a sunny water park. Rows B and C are unused alternatives.](assets/party-gummy-reference.png)

### What to preserve

- **First world.** Try a cyan sky, turquoise water and chunky orange inflatables with a few palm silhouettes. Keep the background quiet enough to follow a flying player.
- **Characters.** Start with a solid body color, one shadow shape and an optional highlight. Let the cat’s ears and tail, the blob’s round silhouette and both characters’ exaggerated reactions do the work. Sell the gummy feel through motion. Leave out pixel art, cyberpunk gear and space costumes.
- **Action.** Make the swing, hit and launch easy to follow in a short, silent clip. Keep the hook line visible. Reserve the brightest burst for contact, then let the launch trajectory tell the joke.

### Variety across worlds

Keep the cast recognizable and the action easy to follow. Each world can change the scenery, platform shapes, materials, lighting, sounds and interactive set pieces. A bounce surface might be a diving board, a drumhead or a spring-loaded conveyor. Give each the same recognizable bounce marking and windup so players can predict the result.

Let level design change with the setting. A music festival could have speakers that launch players on the beat. A clock tower could offer swinging pendulums as hook targets. These are examples, not commitments.

Keep collision, hook targets, hazards and scoring independent of artwork. Maps define behavior and placement. World assets supply the appearance, effects and sounds. Keep editable source art and portable exports so future worlds can use different tools without rewriting gameplay.

**After the MVP gameplay test.** Before expanding the water park asset set, mock up one arena in a contrasting setting with no water or inflatables. Verify that the same rules still work and players can recognize safe ground, bounce surfaces, anchors and hazards.

### Proposed first tests

1. **Cast.** Give the cat triangular ears and a trailing tail. Give the blob a round silhouette that squashes on landing. Keep their collision shapes and movement identical. Try a dumpling later if its pleats stay recognizable at a distance.
2. **Arena kit.** Reuse one inflatable obstacle course across Ring Out, Sky Volley and Demolition Derby. Try a floating ring, a pool net and a breakable island respectively. Give actual bounce pads a distinct surface pattern so players can predict which platforms launch them.
3. **Motion polish after playtesting.** Stretch on hook acceleration, compress on impact and spring back on release. Keep deformation visual. Check that the hook attachment, weapon muzzle and feet still line up with the simulation.
4. **Readability.** The reference is a close-up. Test a full court at 960×540 with four players, crossing hooks, two blasts and a pickup. Use a local player marker and team symbols alongside color. Check in grayscale and at phone size. After a three-second silent clip, can viewers identify their player, the danger, who hit whom and where the victim went? Repeat with Sky Volley in motion. Can viewers identify their teammate, track the ball and predict the landing from its shadow before the save?

## What the references suggest

These are design hypotheses drawn from published mechanics. None demonstrates that our version will be fun.

- [Pummel Party](https://store.steampowered.com/app/880940/Pummel_Party/) offers direct minigames and bots. Make solo shuffle a first-class experience.
- [Mario Party Jamboree](https://www.nintendo.com/us/whatsnew/super-mario-party-jamboree-you-want-more-modes-we-got-more-modes/) offers different ways to get familiar with games. Give newcomers a playable rehearsal and repeat players an immediate start.
- [Boomerang Fu](https://www.boomerangfu.com/) combines quick rounds, bots and stackable powers. Test how one returning weapon changes positioning before introducing combinations.
- [Brawl Stars](https://support.supercell.com/brawl-stars/en/articles/game-modes-14.html) changes team priorities through objectives. Use the same blast for a goal, denial or rescue.
- [Portal](https://store.steampowered.com/app/400/Portal/) makes spatial reasoning playable. Teach one cause and effect in view, then ask for timing under pressure.
- [Stick Fight](https://store.steampowered.com/app/674940/Stick_Fight_The_Game/) centers combat on physics. Let a collapsing perch change the fight without another button.

## How to decide what earns more time

Run seeded bot matches first for stuck time, own goals, abandoned objectives, side bias and resets. Mirror sides and swap IDs. Use repeated input logs to reproduce failures. Then give six new players the three events in rotated order, twice each. Offer a free choice of replay or quit. Record unprompted replay choices, time to first purposeful action, inactive seconds, whether they can explain the last point, and one moment they deliberately tried to repeat.

**Does the human matter?** Replay the same set of Sky Volley serves with the human idle and then actively attempting saves. Compare rally outcomes, successful human returns, saves and times the bot takes a reachable ball after the human commits. Ask players which point they changed. If the bot routinely takes over or the human cannot affect outcomes, revise coverage and repeat before expanding team modes. Win rate alone cannot demonstrate participation.

Provisional gates per event: five of six can explain scoring after one round, nobody spends more than three consecutive seconds involuntarily spectating (offer immediate retry in solo elimination rounds), at least two voluntarily choose a replay when multiple replays are allowed. Small-sample signals only. If players understand the goal but never replay, change the central decision or shelve the event. If all three fall flat, revisit movement and bot pressure before adding content.

