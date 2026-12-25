import type { Container } from 'pixi.js';
import { TILE } from '../../sim/tuning';
import type { Round } from '../../sim/types';
import type { CameraPlan } from '../camera/plans';

export interface WaterLook { top: number; deep: number; foam: number; far: number }

export interface Vinyl { light: number; main: number; dark: number; edge: number }

export type SolidSkin = 'vinyl' | 'stone' | 'wood' | 'ice' | 'metal' | 'basalt' | 'marble' | 'turf';
export type BrittleSkin = 'foam' | 'bamboo' | 'pastry' | 'crate' | 'crystal' | 'crust';
export type LoadSkin = 'logs' | 'bell';

/** All that says what tiles look like. */
export type TileLook = Pick<ArenaLook, 'solid' | 'solidSkin' | 'moss' | 'brittle' | 'brittleSkin' | 'tough' | 'loadSkin'>;

/** A stretch of the map with tiles of its own. It ends where the next one starts, and the first and last go on past the edges. */
export interface Part {
  /** Its first column. No block may cross it, and no breakable one touch one on the other side. */
  from: number;
  look: TileLook;
}

/** How a map looks this round: its parts change places along with the layout. */
export const lookIn = ({ size, mirrored }: Pick<Round, 'size' | 'mirrored'>, look: ArenaLook): ArenaLook => (mirrored && look.parts
  ? { ...look, parts: look.parts.map(({ look: own }, i, all) => ({ from: i + 1 < all.length ? size.width / TILE - all[i + 1].from : 0, look: own })).reverse() }
  : look);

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
  /** On a big map: tiles that differ from place to place, from left to right. Floor that drifts goes through all of them, so it wears the map's own. */
  parts?: readonly Part[];
  water: WaterLook;
  /** Bubbles, sparkles or fireflies drifting through the air. */
  motes?: { color: number; rise: number };
  /** How this map wants to be filmed, where that is different. */
  camera?: Partial<CameraPlan>;
  scenery(): Scenery;
  /** On a big map: what stands in one place, in world pixels, where the backdrop only drifts by. Has to mind `mirrored` itself. */
  landmarks?(round: Round): Scenery;
}

export interface Scenery {
  view: Container;
  /** `edges` is what the window shows and `action` the middle of the fight, both in the backdrop's own pixels. */
  update?(time: number, edges: { left: number; top: number; right: number }, action: { x: number; y: number }): void;
}
