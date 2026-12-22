import type { Bolt, HeistEvent, Pickup, RoomWorld, Vec2 } from '@hookblast/momentum';

/** The moving things of a world. */
export type MovingWorld = Pick<RoomWorld, 'player' | 'bodies' | 'shells'> & {
  readonly bolts?: readonly Readonly<Bolt>[];
  readonly pickups?: readonly Readonly<Pickup>[];
};

/** Further than anything can travel in one tick (speed cap is 40 px per tick). */
const TELEPORT_DISTANCE = 120;

export interface Track {
  previousX: number;
  previousY: number;
  x: number;
  y: number;
  seen: number;
}

function createTrack(position: Readonly<Vec2>, seen: number): Track {
  return { previousX: position.x, previousY: position.y, x: position.x, y: position.y, seen };
}

function snap(track: Track, position: Readonly<Vec2>): void {
  track.previousX = track.x = position.x;
  track.previousY = track.y = position.y;
}

function advance(track: Track, position: Readonly<Vec2>): void {
  if (Math.hypot(position.x - track.x, position.y - track.y) > TELEPORT_DISTANCE) {
    snap(track, position);
    return;
  }
  track.previousX = track.x;
  track.previousY = track.y;
  track.x = position.x;
  track.y = position.y;
}

export function sampleTrack(track: Readonly<Track>, alpha: number, output: Vec2): Vec2 {
  output.x = track.previousX + (track.x - track.previousX) * alpha;
  output.y = track.previousY + (track.y - track.previousY) * alpha;
  return output;
}

/** Copies positions after every tick, because the world mutates its state in place. */
export class MotionTracker {
  readonly player: Track;
  readonly hook: Track;
  readonly bodies = new Map<number, Track>();
  readonly shells = new Map<number, Track>();
  readonly bolts = new Map<number, Track>();
  readonly pickups = new Map<number, Track>();
  private hookActive = false;
  private alive = true;
  private capture = 0;

  constructor(world: MovingWorld) {
    this.player = createTrack(world.player.position, 0);
    this.hook = createTrack(world.player.hook.position, 0);
    this.reset(world);
  }

  reset(world: MovingWorld): void {
    this.bodies.clear();
    this.shells.clear();
    this.bolts.clear();
    this.pickups.clear();
    snap(this.player, world.player.position);
    snap(this.hook, world.player.hook.position);
    this.hookActive = world.player.hook.phase !== 'idle';
    this.alive = world.player.alive;
    this.capture += 1;
    this.syncAll(this.bodies, world.bodies);
    this.syncAll(this.shells, world.shells);
    this.syncAll(this.bolts, world.bolts ?? []);
    this.syncAll(this.pickups, world.pickups ?? []);
  }

  afterTick(world: MovingWorld, events: readonly HeistEvent[]): void {
    this.capture += 1;
    const { player } = world;
    let teleported = player.alive !== this.alive;
    let launched = false;
    for (const event of events) {
      if (event.type === 'respawn' || event.type === 'blink') teleported = true;
      else if (event.type === 'hook-launch') launched = true;
      else if (event.type === 'body-spawn') this.bodies.delete(event.bodyId);
    }
    this.alive = player.alive;
    if (teleported) snap(this.player, player.position);
    else advance(this.player, player.position);

    const hookActive = player.hook.phase !== 'idle';
    if (hookActive && !teleported && (launched || !this.hookActive)) {
      // A fresh hook leaves from the player, not from where the last one ended.
      this.hook.previousX = this.player.previousX;
      this.hook.previousY = this.player.previousY;
      this.hook.x = player.hook.position.x;
      this.hook.y = player.hook.position.y;
    } else if (teleported || !hookActive) {
      snap(this.hook, player.hook.position);
    } else {
      advance(this.hook, player.hook.position);
    }
    this.hookActive = hookActive;
    this.syncAll(this.bodies, world.bodies);
    for (const { id, position } of world.shells) {
      if (this.shells.has(id)) continue;
      // A new shell leaves from the player, not from where its first tick ended.
      const track = createTrack(position, this.capture);
      track.previousX = track.x = this.player.previousX;
      track.previousY = track.y = this.player.previousY;
      this.shells.set(id, track);
    }
    this.syncAll(this.shells, world.shells);
    this.syncAll(this.bolts, world.bolts ?? []);
    this.syncAll(this.pickups, world.pickups ?? []);
  }

  private syncAll(tracks: Map<number, Track>, items: readonly { readonly id: number; readonly position: Readonly<Vec2> }[]): void {
    for (const item of items) {
      const track = tracks.get(item.id);
      if (track) {
        advance(track, item.position);
        track.seen = this.capture;
      } else {
        tracks.set(item.id, createTrack(item.position, this.capture));
      }
    }
    for (const [id, track] of tracks) if (track.seen !== this.capture) tracks.delete(id);
  }
}
