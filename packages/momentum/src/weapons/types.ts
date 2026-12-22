import type { Body, KillSource, PlayerState, RoomEvent, Vec2, WeaponId } from '../types';

export interface ShellSpec {
  velocity: Vec2;
  gravity: number;
  /** Seconds until it goes off by itself. */
  fuse: number;
  /** Carried to `impact` untouched. */
  boosted?: boolean;
}

/** A shell that touched something or ran out of fuse. */
export interface ShellImpact {
  readonly position: Vec2;
  /** Seconds in flight. */
  readonly age: number;
  readonly boosted: boolean;
}

export interface TraceHit {
  readonly position: Vec2;
  readonly distance: number;
  readonly body?: Readonly<Body>;
}

export interface BlastSpec {
  position: Vec2;
  radius: number;
  /** Full force up to here, then fading to nothing at `radius`. */
  fullRadius: number;
  /** Divided by mass. */
  bodyImpulse: number;
  bodyDamage: number;
  playerImpulse: number;
  /** Hits the player at full force anywhere in the radius. */
  playerBoosted?: boolean;
}

export interface VortexSpec {
  position: Vec2;
  radius: number;
  seconds: number;
  playerPull: number;
  /** The pull builds the player's speed to this. Above it, it only turns them. */
  playerSpeed: number;
  /** Neither pull nor pop raises the player faster than this. Excess speed goes sideways. */
  playerLift: number;
  /** Divided by mass for bodies heavier than the player. */
  bodyPull: number;
  bodySpeed: number;
  pop: Omit<BlastSpec, 'position'>;
}

/** Everything a weapon may do to the world. */
export interface WeaponContext {
  readonly player: Readonly<PlayerState>;
  /** Seeded, minimum to maximum. */
  random(minimum: number, maximum: number): number;
  /** True for the first call shortly after each ground jump. */
  takeJumpBoost(): boolean;
  spawnShell(shell: ShellSpec): void;
  /** Instant shot from the player to the nearest body or solid. Emits its `trace`. */
  trace(direction: Vec2, range: number): TraceHit;
  /** Emits `explosion` and pushes everything in range. */
  explode(blast: BlastSpec): void;
  openVortex(vortex: VortexSpec): void;
  setPlayerVelocity(velocity: Vec2): void;
  /** The impulse is divided by the body's mass. */
  pushBody(body: Readonly<Body>, impulse: Vec2): void;
  damageBody(body: Readonly<Body>, amount: number, source: KillSource): void;
  emit(event: RoomEvent): void;
}

export interface WeaponDefinition {
  readonly id: WeaponId;
  readonly name: string;
  readonly reloadTicks: number;
  fire(context: WeaponContext): void;
  /** Needed only by weapons that spawn shells. */
  impact?(context: WeaponContext, shell: ShellImpact): void;
}
