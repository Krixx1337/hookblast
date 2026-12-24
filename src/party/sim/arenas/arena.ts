import type { Vec2 } from '@hookblast/physics';
import type { State } from '../state';
import { TILE } from '../tuning';
import { WIDTH, type ArenaId, type Block, type EventId, type Frost, type PhysicsArea, type Size } from '../types';

/** A block before it gets its id. */
export type Place = Omit<Block, 'id' | 'broken'>;

export interface Layout {
  blocks: Place[];
  /** At least one per seat, just above a floor. Shuffled, so no seat owns a good start. */
  spawns: Vec2[];
  /** On a big map: where falling in puts you back, whichever is closest. Otherwise that is the start. */
  returns?: Vec2[];
  /** Where crates may fall, as x. */
  crates?: number[];
  /** Middle, foot and reach of each jet. */
  geysers?: { x: number; y: number; height: number; width?: number }[];
  areas?: Omit<PhysicsArea, 'id'>[];
  frost?: Omit<Frost, 'id'>[];
  weights?: { pivot: Vec2; length: number; angle: number; size: number }[];
}

export interface Arena {
  id: ArenaId;
  name: string;
  event: EventId;
  /** Has its own entry in the menu, and stays out of every other mode. */
  alone?: boolean;
  /** When it is bigger than one screen. The camera then goes along with the people. Only for the playground: teams, paint, crates and bots count on one screen. */
  size?: Size;
  /** Water height at the start. None in volley. */
  water?: number;
  /** Seconds of play before the water starts to rise. */
  tideAfter?: number;
  /** `roll` gives numbers in [0, 1) from the round's seed, for variants. */
  build(roll: () => number): Layout;
  /** Runs each tick before blocks move. */
  update?(round: State): void;
}

export const block = (kind: Block['kind'], x: number, y: number, width: number, height = TILE): Place => ({ kind, x, y, width, height });

/** Breakable floor in pieces of about one tile, for test rooms. Arenas use the grid. */
export function deck(x: number, y: number, width: number, height = TILE): Place[] {
  const count = Math.max(1, Math.round(width / TILE));
  return Array.from({ length: count }, (_, i) => block('brittle', x + i * width / count, y, width / count, height));
}

/** Something to hook in open air, given by its middle. */
export const anchor = (x: number, y: number): Place => block('anchor', x - TILE / 2, y - TILE / 2, TILE);

/** The same layout seen in a mirror. Stems and loads count from 1, so the mirrored ones get numbers of their own: negative ones. */
export function mirror(layout: Layout): Layout {
  return {
    blocks: layout.blocks.map(place => ({
      ...place, x: WIDTH - place.x - place.width, ...(place.velocity && { velocity: { x: -place.velocity.x, y: place.velocity.y } }),
      ...(place.stem && { stem: -place.stem }), ...(place.load && { load: -place.load }),
    })),
    spawns: layout.spawns.map(({ x, y }) => ({ x: WIDTH - x, y })),
    returns: layout.returns?.map(({ x, y }) => ({ x: WIDTH - x, y })),
    crates: layout.crates?.map(x => WIDTH - x),
    geysers: layout.geysers?.map(geyser => ({ ...geyser, x: WIDTH - geyser.x })),
    areas: layout.areas?.map(area => ({ ...area, x: WIDTH - area.x })),
    frost: layout.frost?.map(zone => ({ ...zone, x: WIDTH - zone.x - zone.width })),
    weights: layout.weights?.map(weight => ({ ...weight, pivot: { x: WIDTH - weight.pivot.x, y: weight.pivot.y }, angle: -weight.angle })),
  };
}
