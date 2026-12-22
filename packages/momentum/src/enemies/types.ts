import type { SimBody } from '../bodies';
import type { HeistEvent, HurtCause } from '../heist-types';
import type { BodyKind, PlayerState, Vec2 } from '../types';

/** Mass of a body that nothing can move. */
export const FIXED = 1e9;

export interface EnemyBlast {
  position: Vec2;
  /** Full force up to a third of this, then fading. */
  radius: number;
  /** To other bodies. */
  damage: number;
  /** Push on other bodies, divided by mass, and on the player. */
  impulse: number;
  /** Costs the player a heart when in reach. */
  hurtsPlayer: boolean;
  /** Ticks until it goes off, at least 1. */
  delayTicks?: number;
}

/** Everything an enemy may see and do. Anything it causes while `owned` counts as the player's work. */
export interface EnemyContext {
  readonly tick: number;
  readonly player: Readonly<PlayerState>;
  /** The player can't be hurt right now: don't notice them, don't start anything. */
  readonly playerProtected: boolean;
  readonly bodies: readonly Readonly<SimBody>[];
  /** Multiplies windups, aim time and fuses. Below 1 is harder. */
  readonly reaction: number;
  /** Seeded, minimum to maximum. */
  random(minimum: number, maximum: number): number;

  /** No solid between two points. */
  canSee(from: Vec2, to: Vec2): boolean;
  /** First solid point on the way, if any. */
  cast(from: Vec2, to: Vec2): Vec2 | undefined;
  /** A square of this half size would overlap something solid. */
  blocked(position: Vec2, halfSize: number): boolean;
  /** Unit vector along the shortest open way to the player, or undefined when there is none nearby. */
  pathToPlayer(from: Vec2): Vec2 | undefined;

  fireBolt(body: SimBody, position: Vec2, velocity: Vec2): void;
  explode(body: SimBody, blast: EnemyBlast): void;
  /** Breaks brittle tiles, safes and TNT inside a square. */
  breakTiles(centre: Vec2, halfSize: number, direction: Vec2): void;
  /** Undefined when the place is blocked or the level is full. */
  spawn(kind: BodyKind, position: Vec2, velocity?: Vec2): SimBody | undefined;
  /** Costs a heart and throws the player at `knock`. False if they can't be hurt now. */
  hurtPlayer(body: SimBody, cause: HurtCause, knock: Vec2): boolean;
  /** Dies on the spot, `died` included. */
  destroy(body: SimBody): void;
  emit(event: HeistEvent): void;
}

/** One per kind. Shared by all bodies of it, so anything that changes belongs on the body. */
export interface EnemyDefinition {
  readonly kind: BodyKind;
  readonly radius: number;
  /** The player is 1. Under 1.5 it can be reeled in and thrown. FIXED can't be moved. */
  readonly mass: number;
  readonly health: number;
  /** For a kill at chain 1. */
  readonly loot: number;
  /** No gravity. */
  readonly floats?: boolean;
  /** Not an enemy: killing it is worth no loot, chain or reload. */
  readonly ammo?: boolean;
  /** Changes velocity and phase once a tick, before the body moves. Not called while it is held. */
  step(body: SimBody, context: EnemyContext): void;
  /** True while it goes through breakable tiles it runs into. */
  smashes?(body: SimBody): boolean;
  /** Ran sideways into something solid. */
  hitWall?(body: SimBody, context: EnemyContext): void;
  /**
   * The player touches it without slamming. Return true to pass through each other, false for the usual
   * push. Not called for bodies the player just threw.
   */
  touched?(body: SimBody, context: EnemyContext): boolean;
  /** True when a slam from this side loses: `touched` is called instead. `normal` points at the body. */
  unstoppable?(body: SimBody, normal: Vec2): boolean;
  /** Survived a slam. */
  slammed?(body: SimBody, context: EnemyContext): void;
  /** However it died. */
  died?(body: SimBody, context: EnemyContext): void;
}
