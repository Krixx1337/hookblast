import type { Vec2 } from '@hookblast/physics';
import type { State } from '../state';
import { TILE } from '../tuning';
import type { ArenaId, Block, EventId, Frost, PhysicsArea } from '../types';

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
  /** Left and right have changed places. */
  mirrored?: boolean;
}

/** How big a map is, in tiles. Any size will do: the screen is up to the camera. The last row may be cut short, as on every map 1080 px high. */
export interface Tiles { cols: number; rows: number }

export interface Arena {
  id: ArenaId;
  name: string;
  event: EventId;
  /** Has its own entry in the menu, and stays out of every other mode. */
  alone?: boolean;
  /** Ball games have their goals at the sides, and teams meet in the middle. */
  size: Tiles;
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
export function mirror(layout: Layout, { cols }: Pick<Tiles, 'cols'>): Layout {
  const width = cols * TILE;
  return {
    mirrored: !layout.mirrored,
    blocks: layout.blocks.map(place => ({
      ...place, x: width - place.x - place.width, ...(place.velocity && { velocity: { x: -place.velocity.x, y: place.velocity.y } }),
      ...(place.drift && { drift: { ...place.drift, raft: -place.drift.raft, at: place.drift.length - place.drift.at - place.width } }),
      ...(place.stem && { stem: -place.stem }), ...(place.load && { load: -place.load }),
      ...(place.beltSpeed !== undefined && { beltSpeed: -place.beltSpeed }),
      ...(place.springDir && { springDir: { x: -place.springDir.x, y: place.springDir.y } }),
    })),
    spawns: layout.spawns.map(({ x, y }) => ({ x: width - x, y })),
    returns: layout.returns?.map(({ x, y }) => ({ x: width - x, y })),
    crates: layout.crates?.map(x => width - x),
    geysers: layout.geysers?.map(geyser => ({ ...geyser, x: width - geyser.x })),
    areas: layout.areas?.map(area => ({ ...area, x: width - area.x })),
    frost: layout.frost?.map(zone => ({ ...zone, x: width - zone.x - zone.width })),
    weights: layout.weights?.map(weight => ({ ...weight, pivot: { x: width - weight.pivot.x, y: weight.pivot.y }, angle: -weight.angle })),
  };
}
