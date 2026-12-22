import type { Vec2 } from '@hookblast/physics';
import type { State } from '../state';
import type { ArenaId, Block, EventId } from '../types';

/** A block before it gets its id. */
export type Place = Omit<Block, 'id' | 'broken'>;

export interface Layout {
  blocks: Place[];
  /** At least one per seat, just above a floor. Shuffled, so no seat owns a good start. */
  spawns: Vec2[];
  /** Where crates may fall, as x. */
  crates?: number[];
  /** Middle, foot and reach of each jet. */
  geysers?: { x: number; y: number; height: number; width?: number }[];
  weights?: { pivot: Vec2; length: number; angle: number; size: number }[];
}

export interface Arena {
  id: ArenaId;
  name: string;
  event: EventId;
  /** Water height at the start. None in volley. */
  water?: number;
  /** Seconds of play before the water starts to rise. */
  tideAfter?: number;
  /** `roll` gives numbers in [0, 1) from the round's seed, for variants. */
  build(roll: () => number): Layout;
  /** Runs each tick before blocks move. */
  update?(round: State): void;
}

export const block = (kind: Block['kind'], x: number, y: number, width: number, height = 30): Place => ({ kind, x, y, width, height });

/** Breakable floor in pieces of about 48 px. */
export function deck(x: number, y: number, width: number, height = 30): Place[] {
  const count = Math.max(1, Math.round(width / 48));
  return Array.from({ length: count }, (_, i) => block('brittle', x + i * width / count, y, width / count, height));
}

/** Something to hook in open air, given by its middle. */
export const anchor = (x: number, y: number): Place => block('anchor', x - 15, y - 15, 30);

/** The same layout seen in a mirror. */
export function mirror(layout: Layout): Layout {
  return {
    blocks: layout.blocks.map(place => ({ ...place, x: 1280 - place.x - place.width })),
    spawns: layout.spawns.map(({ x, y }) => ({ x: 1280 - x, y })),
    crates: layout.crates?.map(x => 1280 - x),
    geysers: layout.geysers?.map(geyser => ({ ...geyser, x: 1280 - geyser.x })),
    weights: layout.weights?.map(weight => ({ ...weight, pivot: { x: 1280 - weight.pivot.x, y: weight.pivot.y }, angle: -weight.angle })),
  };
}
