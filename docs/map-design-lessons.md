# Map design lessons

Timeless guidelines for Hookblast arenas. Distilled while building semantic Kenney maps; apply to any new arena.

## Geometry

- Prefer **long horizontals** or **long verticals**. Avoid short stub pads (e.g. 2×2 bumps) glued onto a longer solid — they read as random protrusions and break the silhouette.
- A long pillar hanging from a runway (true T / inverted-T) is fine. A short bump off the side or underside is not.
- Solids are at least **2×2** tiles. No 1×1 / 2×1 / 1×2 collision.
- When two solids share an axis alignment, leave at least a **3-tile gap**. Touching (gap 0) is OK; 1–2 tile slits are not.
- Keep collision on the logical tile grid. Spawns sit just above a floor (`bodyHalf` clearance).
- `fallDeathY` sits below the lowest solid bottom. Use a full hook-recovery margin (~380) for open edges; use a tight margin under a death shaft so leaving the tunnel is instantly fatal.

## Connectivity and autotile

- Same-material `solidRect`s that share an **orthogonal** edge autotile as one mass. Design joins on purpose.
- **Diagonal-only** contact does not connect. Wall-to-floor and wall-to-roof need a real L: floor (or roof) cells under/over the wall column, or the wall extended into that row — not a near-miss corner.
- If a vertical pillar passes through a hole between horizontals, widen the hole so each side still has a ≥3-tile gap once they overlap in Y.
- Changing one solid’s length often forces neighbors to move to keep gaps legal. Adjust the band (roof → top → bridges → mid → floor) as a set.

## Movement, geometry, and fight space

- **Geometry before gimmicks.** A map's identity should come from intentional silhouette, sightlines, elevation, and vertical routes—not from piling on bumpers, belts, springs, or hook rings. Use at most one focused signature mechanic per layout, and never bolt extra gimmicks onto geometry that already carries the fight.
- **Bias toward continuous runways** so players can keep speed (nade boosts, hook swings, landing and running on). Prefer open traversals over fiddly ledges that kill momentum.
- **Avoid flat-deck clones and sealed side-caves.** Wide flat floors at the same height with a flat awning above turn fights into monotonous trading; roofed outer walls create unpunishable camping tunnels with no upward exit or edge-KO risk. Leave outer edges open or cut vertical shafts through upper decks.
- **Respect mechanic synergy.** Never put solid roofs over brittle floors on sky-hazard maps, never place low frost pits where early tide immediately drowns them, and never put giant permanent camping highways above dynamic moving lanes.
- **Trace every launch arc.** Whenever a directional launcher (`spring`) or jet points upward or angled, verify open airspace along its entire arc so players and balls never bonk an overhead slab.
- **Hook rings (`anchor`) are a last resort, not wallpaper.** A hook is 380 px long (~12 tiles). Never place rings under a hookable roof, right beside solid edges, or inside a map's signature hazard/movement channel where they bypass the toy. Fewer indestructible anchors keep knockouts tense.
- **Shield spawns in one-hit modes.** Break unobstructed tick-1 cross-map sightlines between spawn pairs with solid cover.
- **Symmetry** (mirror across the arena center) keeps spawns and routes fair in multiplayer.
- **A center hole or shortened pillar** that stops above a lower band gives intentional vertical travel without sealing the lane.

## Theme, materials, and visual identity

- **Every arena earns its own visual identity.** Pick a palette and themed tile skin (`solidSkin` / `brittleSkin` in Party) that match the fantasy instead of borrowing an unrelated look.
- **Protect solid-vs-brittle readability.** Permanent solids merge into one continuous mass with heavy edges; breakable tiles keep per-tile rhythm, clear damage states, and distinct value/hue contrast against solids and scenery.
- One dominant material plus at most one accent reads cleaner than many competing terrains.
- Shell pieces (side walls, floor, optional roof) should feel like one structure when they meet. Don't glue short bumper stubs onto solid walls that already bank shots cleanly.

## Roof vs closed room

- A **roof** spans wall-to-wall above a playable top runway; sides of that runway can stay open.
- A **closed room** seals sides at the top as well. Only use that when you truly want no escape upward/sideways.
- Roof underside to the platform below still needs the ≥3-tile gap — raise clearance by dropping the platform band, not by inventing illegal slits.

## Decorations

- Props are non-solid 1×1 tiles unless collision is intentional.
- Keep them sparse and on-theme. Skip “interactive-looking” clutter (levers, exit signs, button-like blocks) unless they do something.
- Hanging props (chains, ropes) should span the **full** vertical gap between the solids they hang from/to — a single dangling tile looks broken.
- Place props on platform tops (`y = platformTop - 1`), mirrored when the layout is symmetric.

## Naming and presentation

- Arena id and display name should match the fantasy (avoid leftover theme names after a retheme).
- Backdrop colors should support the materials, not fight them.

## Authoring checklist

1. Silhouette: only long H / long V solids, distinct from sibling maps, no sealed side-cave bunkers?
2. Geometry first: at most one focused signature mechanic per layout, no gratuitous bumpers/belts/springs or redundant hook rings?
3. Gaps & arcs: every aligned pair ≥3 tiles or touching, and every spring/jet launch arc 100% clear overhead?
4. Joins: every intended L/T has orthogonal shared edges and matching material?
5. Routes & spawns: can you hold speed across main runways, change height on purpose, and spawn safe from tick-1 cross-map snipes?
6. Symmetry & visual identity: mirrored solids/spawns/props, dedicated theme/tile skin, crisp solid-vs-brittle contrast?
7. Verify: run `npm run compile:maps` (Classic) or `npx tsc -b` + `arenas.slow.test.ts` + `blocks.test.ts` + `npm run bots` (Party).
