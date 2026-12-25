# Camera and map sizes: what is left

**Temporary file:** delete it once every point is done or dropped.

The camera (`src/party/render/camera/`) and maps of any size were built on 2026-12-25. The audit and the full plan are in this file's history. How to size a map and choose its camera is in the `party-modes` skill.

## Try it in play (owner decides)

- [ ] One small and one large map for Last One Dry, checked with `npm run bots` first.
- [ ] Couch play on normal maps: `group` with a closest zoom of about 1.25. It moves in when people meet.
- [ ] A bigger football pitch. For couch play with `ball: true`.

## Any size works, not every size is fun

The code should take any map. Good sizes per mode are still tuning:

- **Large maps with four players can feel empty.** Last One Dry could then be decided by the tide. Bots show that quickly.
- **Tide, crates and the football clock** are timed for one screen. They may have to depend on the map.
- **Following on a large map hides rivals.** The arrows at the edge exist, but have to be good enough.
- **Bots think harder on more floor.** Measure how long a step takes on the first large map.

**What bots showed on the test maps** (`sim/sizes.ts`)

- **Wide pitches hardly score:** 2 goals in 4 rounds at 150 tiles wide, against 12 today. Probably too far for 60 seconds.
- **Tall pitches work,** as goals and serves are measured from the floor: 11 goals in 4 rounds.
- **Last One Dry** on test maps took 6 to 14 s on the smallest and 51 to 57 s on the largest.

**Known limits**

- Sea and ground are drawn for windows up to 32:9 wide and 2:3 tall.
- `party.camera({ zoom })` further out than usual may show where the sea ends until the next round.

**Not planned:** following thrown weapons or gliding to new crates, as Brawlhalla does. The mouse aims through the camera, so every move nobody asked for spoils a shot. An arrow at the edge does that job. No menu of camera modes either.

## Leave alone

- Dead-centre follow. Stopping at the walls was tried and taken back on 2026-12-23.
- The numbers of `group` in `plans.ts` and `shots.ts`.
- Classic's camera.
- No scripted cameras, split screen or camera entities until a mode needs one.

## For the owner to decide

- After a knockout on a large map: show everybody who is left (as it is now), or follow one of them?
- Which mode gets the first large map? Last One Dry is the suggestion, as it needs no ball or halves.
