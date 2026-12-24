import { describe, expect, it } from 'vitest';
import { ARENAS } from '../sim/arenas';
import { TILE } from '../sim/tuning';
import { outlines, type Loop } from './solids';

const box = (col: number, row: number, cols: number, rows: number) => ({ x: col * TILE, y: row * TILE, width: cols * TILE, height: rows * TILE });
const corners = ({ sides }: Loop) => sides.map(({ a }) => [a.x / TILE, a.y / TILE]);
const round = ({ sides }: Loop) => sides.filter(({ from }) => from).length;
/** In tiles. Holes count against it. */
const area = (loops: readonly Loop[]) => loops.flatMap(({ sides }) => sides).reduce((sum, { a, b }) => sum + a.x * b.y - b.x * a.y, 0) / 2 / TILE ** 2;

describe('outlines', () => {
  it('goes round a block exactly where it is solid', () => {
    const [loop, ...more] = outlines([box(2, 3, 5, 1)]);
    expect(more).toEqual([]);
    expect(corners(loop)).toHaveLength(4);
    expect(corners(loop)).toEqual(expect.arrayContaining([[2, 3], [7, 3], [7, 4], [2, 4]]));
    expect(round(loop)).toBe(4);
  });

  it('makes one shape of a floor and the wall beside it, round only where it sticks out', () => {
    const [loop, ...more] = outlines([box(0, 4, 6, 2), box(6, 0, 1, 6)]);
    expect(more).toEqual([]);
    expect(corners(loop)).toHaveLength(6);
    expect(round(loop)).toBe(5);
  });

  it('counts blocks that overlap once', () => {
    expect(area(outlines([box(0, 0, 4, 2), box(2, 0, 4, 2)]))).toBe(12);
  });

  it('keeps shapes apart that only meet at a corner', () => {
    const loops = outlines([box(0, 0, 2, 2), box(2, 2, 2, 2)]);
    expect(loops.map(loop => [loop.sides.length, loop.hole])).toEqual([[4, false], [4, false]]);
  });

  it('leaves the air in a closed room', () => {
    const loops = outlines([box(0, 0, 9, 1), box(0, 8, 9, 1), box(0, 1, 1, 7), box(8, 1, 1, 7), box(3, 3, 2, 1)]);
    expect(loops.map(({ hole }) => hole).sort()).toEqual([false, false, true]);
    expect(area(loops)).toBe(81 - 49 + 2);
  });

  it('takes blocks that are off the grid', () => {
    const [loop] = outlines([{ x: 5, y: 7, width: 50, height: 30 }]);
    expect(loop.sides).toHaveLength(4);
  });
});

it('every map is laid out in whole tiles', () => {
  for (const { id, build } of ARENAS) {
    for (let seed = 1; seed <= 30; seed++) {
      let state = seed * 7919;
      const roll = () => (state = state * 48271 % 2147483647) / 2147483647;
      const off = build(roll).blocks.filter(({ x, y, width, height }) => [x, y, width, height].some(at => at % TILE));
      expect(off, id).toEqual([]);
    }
  }
});
