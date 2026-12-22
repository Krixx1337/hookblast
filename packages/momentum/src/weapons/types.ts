import type { HeistEvent, Mods } from '../heist-types';
import type { Body, KillSource, PlayerState, Vec2, WeaponId } from '../types';

export interface ShellSpec {
  velocity: Vec2;
  gravity: number;
  /** Seconds until it goes off by itself. */
  fuse: number;
  /** Carried to `impact` untouched. */
  boosted?: boolean;
  /** Its blast leaves the player alone. */
  pushless?: boolean;
  /** Times it carries on after hitting something solid. `impact` is called every time. */
  bounces?: number;
  /** Makes it a disc as big as the player that passes through bodies, dealing this. */
  cuts?: { readonly light: number; readonly heavy: number };
}

/** A shell that touched something or ran out of fuse. */
export interface ShellImpact {
  readonly position: Vec2;
  /** Seconds in flight. */
  readonly age: number;
  readonly boosted: boolean;
  readonly pushless: boolean;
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
  tileDamage: number;
  /** Tiles break out to here. Left out, a fixed share of `radius`. */
  tileRadius?: number;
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

/**
 * Everything a weapon may do to the world. Damage, blast size and recoil relics are applied in here,
 * so definitions only need `mods` for what is special to them.
 */
export interface WeaponContext {
  /** Who fires. For an echo this is a ghost standing where the shot was first fired. */
  readonly player: Readonly<PlayerState>;
  readonly mods: Readonly<Mods>;
  /** Seeded, minimum to maximum. */
  random(minimum: number, maximum: number): number;
  /** True for the first call shortly after each ground jump. */
  takeJumpBoost(): boolean;
  spawnShell(shell: ShellSpec): void;
  /** This weapon's shell in flight, oldest first. */
  flying(): { readonly position: Vec2; readonly velocity: Vec2 } | undefined;
  /** Moves the player to this weapon's oldest shell, arriving at `velocity`, and uses it up. Only for shells that cut. */
  blinkToShell(velocity: Vec2): void;
  /** Instant shot from the player to the nearest body or solid. Emits its `trace`. */
  trace(direction: Vec2, range: number, tileDamage: number): TraceHit;
  /** Emits `explosion` and pushes everything in range. */
  explode(blast: BlastSpec): void;
  /** A small extra blast from the cluster relic, a few ticks from now. */
  cluster(blast: BlastSpec, ticks: number): void;
  openVortex(vortex: VortexSpec): void;
  setPlayerVelocity(velocity: Vec2): void;
  /** The impulse is divided by the body's mass. */
  pushBody(body: Readonly<Body>, impulse: Vec2): void;
  damageBody(body: Readonly<Body>, amount: number, source: KillSource): void;
  emit(event: HeistEvent): void;
}

export interface WeaponDefinition {
  readonly id: WeaponId;
  readonly name: string;
  readonly reloadTicks: number;
  fire(context: WeaponContext): void;
  /** A fresh press, ready or not. True if it did something: that replaces the shot and starts the reload. */
  press?(context: WeaponContext): boolean;
  /** Needed only by weapons that spawn shells. */
  impact?(context: WeaponContext, shell: ShellImpact): void;
}
