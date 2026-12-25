import { TILE } from '../tuning';
import type { Frost } from '../types';
import type { Layout, Tiles } from './arena';
import { slab } from './grid';

/** An area of frost, in tiles. */
export const frost = (col: number, row: number, cols: number, rows: number): Omit<Frost, 'id'> =>
  ({ x: col * TILE, y: row * TILE, width: cols * TILE, height: rows * TILE });

/** The frost around a room goes on this far past the map. Nobody gets knocked further, and walls out there make sure. */
const PAST = 60;
const [TOP, DEPTH] = [-20, 80];

/**
 * Where the air ends, in tiles. Put it half a tile in: then the edge runs through the middle of the tiles around the room, so
 * there is never a strip without frost behind them, and nobody freezes by touching them from inside.
 */
export interface Room { left: number; right: number; top: number; bottom: number }

/** Nothing but frost around a room, for Blocker. Its floor is far below the picture, so that whoever drops out of the room sinks out of sight. */
export function freezeAround({ cols }: Tiles, { left, right, top, bottom }: Room): Required<Pick<Layout, 'blocks' | 'frost'>> {
  return {
    blocks: [slab(-PAST, TOP + DEPTH, cols + PAST * 2), slab(-PAST - 1, TOP, 1, DEPTH + 2), slab(cols + PAST, TOP, 1, DEPTH + 2)],
    frost: [
      frost(-PAST, TOP, PAST + left, DEPTH), frost(right, TOP, PAST + cols - right, DEPTH),
      frost(left, TOP, right - left, top - TOP), frost(left, bottom, right - left, TOP + DEPTH - bottom),
    ],
  };
}
