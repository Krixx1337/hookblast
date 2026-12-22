import type { SimBody } from '../bodies';
import type { Vec2 } from '../types';

/** The goal of a level: what runs the clock, brings enemies and ends it. */
export interface Mode {
  step(): void;
  /** The player killed an enemy (not a crate). */
  killed(body: SimBody): void;
  /** Where the player should be heading, if there is one place. */
  readonly goal: Vec2 | undefined;
  /** See HeistWorld. */
  readonly coreDistance?: Float32Array;
}
