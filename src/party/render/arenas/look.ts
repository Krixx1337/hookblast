import type { Container } from 'pixi.js';
import type { Round } from '../../sim/types';
import type { CameraPlan } from '../camera/plans';

export interface WaterLook { top: number; deep: number; foam: number; far: number }

export interface Vinyl { light: number; main: number; dark: number; edge: number }

/** One place in the water park. Scenery stays paler than anything you can touch. */
export interface ArenaLook {
  solid: Vinyl;
  /** Brittle cushions alternate between these two. */
  brittle: readonly [Vinyl, Vinyl];
  raft: Vinyl;
  /** Stone that lasts and bamboo that can be cut, where other places have vinyl and foam. */
  garden?: boolean;
  water: WaterLook;
  /** Bubbles, sparkles or fireflies drifting through the air. */
  motes?: { color: number; rise: number };
  /** How this map wants to be filmed, where that is different. */
  camera?: Partial<CameraPlan>;
  scenery(): Scenery;
  /** On a big map: what stands in one place, in world pixels, where the backdrop only drifts by. */
  landmarks?(round: Round): Scenery;
}

export interface Scenery {
  view: Container;
  /** `edges` is what the window shows and `action` the middle of the fight, both in the backdrop's own pixels. */
  update?(time: number, edges: { left: number; top: number; right: number }, action: { x: number; y: number }): void;
}
