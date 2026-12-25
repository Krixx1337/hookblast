import type { Container } from 'pixi.js';
import type { Round } from '../../sim/types';
import type { CameraPlan } from '../camera/plans';

export interface WaterLook { top: number; deep: number; foam: number; far: number }

export interface Vinyl { light: number; main: number; dark: number; edge: number }

export type SolidSkin = 'vinyl' | 'stone' | 'wood' | 'ice' | 'metal' | 'basalt' | 'marble' | 'turf';
export type BrittleSkin = 'foam' | 'bamboo' | 'pastry' | 'crate' | 'crystal' | 'crust';
export type LoadSkin = 'logs' | 'bell';

/** One place in the water park. Scenery stays paler than anything you can touch. */
export interface ArenaLook {
  solid: Vinyl;
  /**
   * What takes one hit, where the skin has no colours of its own. The second is the main one. The first is the bands on foam and
   * crystal, the frosting on pastry and, by its `light`, the seams of crust. Crates don't show it, but pieces fly off in both.
   */
  brittle: readonly [Vinyl, Vinyl];
  raft: Vinyl;
  /** What lasts is made of. */
  solidSkin: SolidSkin;
  /** What breaks is made of. `materials.ts` has all that comes with it. */
  brittleSkin: BrittleSkin;
  /** Tiles that take two hits, where the skin's own dark colour doesn't suit. Bamboo is the same everywhere. */
  tough?: Vinyl;
  /** Whatever hangs from stems: logs, unless it says so here. */
  loadSkin?: LoadSkin;
  /** What grows on stone: green, unless it says so here. */
  moss?: number | false;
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
