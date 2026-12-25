import type { Layout, Place, Tiles } from './arenas/arena';
import { box, gridOf, hold, mass, on, over, slab } from './arenas/grid';
import { addArena } from './fixtures';
import { FOOTBALL, TILE } from './tuning';
import type { ArenaId, EventId } from './types';

/** Maps of any size for tests, one kind for each way to win. Not made to be fun. */

/** Storeys of short floors, each over the gaps of the one below. The outer ones break. */
function storeys({ cols, rows }: Tiles, bottom: number): Pick<Layout, 'blocks' | 'spawns' | 'crates'> {
  const [length, gap] = [8, 5];
  const { both } = gridOf({ cols, rows });
  const blocks: Place[] = [];
  for (let row = bottom, odd = false; row > 6; row -= 6, odd = !odd) {
    // Counted from the middle, so that any width gets as much on one side as on the other.
    for (let col = cols / 2 - (odd ? length + gap / 2 : length / 2); col >= 3; col -= length + gap) {
      const outer = col - length - gap < 3 && row !== bottom;
      const floor = outer ? mass(Math.floor(col), row, length) : [slab(Math.floor(col), row, length, 1)];
      blocks.push(...(col === cols / 2 - length / 2 ? floor : both(floor)));
    }
  }
  const starts = blocks.filter(({ y, kind }) => y === bottom * TILE && kind === 'solid').map(({ x }) => x / TILE).sort((a, b) => a - b);
  const ends = [starts[0], starts[starts.length - 1]];
  return { blocks, spawns: ends.flatMap(col => [on(col + 1, bottom), on(col + 6, bottom)]), crates: over(...ends.map(col => col + 3)) };
}

function room({ cols, rows }: Tiles): Layout {
  const { blocks, spawns, crates } = storeys({ cols, rows }, rows - 8);
  return { blocks: [slab(0, rows - 2, cols), box('solid', 0, 0, cols, 1), box('solid', 0, 1, 1, rows - 3), box('solid', cols - 1, 1, 1, rows - 3), ...blocks], spawns, crates };
}

/** The court with its floor, net and lamps, and walls just off the sides. */
function court({ cols, rows }: Tiles): Layout {
  const [floor, middle] = [rows - 4, cols / 2];
  const { both } = gridOf({ cols, rows });
  return {
    blocks: [
      slab(0, floor, cols, 4), box('net', middle - 1, floor - 8, 2, 8), box('solid', 0, -1, cols, 1),
      ...both([box('solid', -1, -1, 1, rows + 1), hold(10, floor - 12)]),
    ],
    spawns: [on(middle - 9, floor), on(middle - 16, floor), on(middle + 8, floor), on(middle + 15, floor)],
  };
}

/** The pitch, with its goals as high as they always are. On a taller one there is more room under them. */
function pitch({ cols, rows }: Tiles): Layout {
  const { depth, top, bottom } = FOOTBALL.goal;
  const [deep, high, low, floor, middle] = [depth / TILE, top / TILE, bottom / TILE, rows - 3, cols / 2];
  const { both } = gridOf({ cols, rows });
  return {
    blocks: [
      slab(0, floor, cols, 3), slab(0, 0, cols, 1),
      ...both([box('solid', 0, 1, deep, high - 1), box('solid', 0, high, 1, low - high), box('solid', 0, low, deep, floor - low), slab(deep + 5, low - 4, 6, 1)]),
    ],
    spawns: [on(middle - 10, floor), on(middle - 15, floor), on(middle + 9, floor), on(middle + 14, floor)],
  };
}

const LAYOUTS: Partial<Record<EventId, (size: Tiles) => Layout>> = { dry: size => storeys(size, size.rows - 8), volley: court, football: pitch };

/** The map for this event at this size. Returns its id. */
function sized(event: EventId, size: Tiles): ArenaId {
  return addArena({
    event, size, ...(event === 'dry' && { water: (size.rows - 2) * TILE, tideAfter: 21 }), build: () => (LAYOUTS[event] ?? room)(size),
  }, `${event} ${size.cols}x${size.rows}`);
}

/** Football needs its goals to fit, and those are at a fixed height. */
const small = (event: EventId): Tiles => (event === 'football' ? { cols: 44, rows: 34 } : { cols: 36, rows: 24 });

/** Every way to win on a small, a wide, a tall and a large map. */
export const SIZED = (['dry', 'fuse', 'catch', 'paint', 'volley', 'football'] as const).flatMap(event =>
  Object.entries({ small: small(event), wide: { cols: 150, rows: 34 }, tall: { cols: 60, rows: 70 }, large: { cols: 160, rows: 80 } })
    .map(([name, size]) => ({ name, event, size, arena: sized(event, size) })));
