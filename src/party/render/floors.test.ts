import { describe, expect, it } from 'vitest';
import { createRound, step } from '../sim';
import type { Block, BlockKind } from '../sim/types';
import { arenaLook } from './arenas';
import type { BrittleSkin } from './arenas/look';
import { fakeCanvas } from './fakeCanvas';
import { driftFade, endOf, Floors, pieces, refresh, rowsOf } from './floors';
import { History } from './history';

let ids = 0;
const cell = (column: number, row = 0, kind: BlockKind = 'brittle'): Block =>
  ({ id: ++ids, kind, x: 100 + column * 32, y: 400 + row * 32, width: 32, height: 32, broken: false });

/** Drawn floats as column spans, after working out what is still whole. */
const drawn = (row: ReturnType<typeof rowsOf>[number]) => {
  const cells = row.map(c => ({ ...c, state: -1 }));
  refresh(cells);
  return { cells, spans: pieces(cells) };
};

describe('floors', () => {
  it('joins neighbours into one float, and leaves gaps between separate ones', () => {
    const rows = rowsOf([cell(0), cell(1), cell(2), cell(5), cell(6), cell(0, 1)]);
    expect(rows.map(row => row.length).sort()).toEqual([1, 2, 3]);
  });

  it('tears in two where a cell breaks, and grows back together', () => {
    const blocks = [0, 1, 2, 3, 4].map(i => cell(i));
    const [row] = rowsOf(blocks);
    expect(drawn(row).spans).toEqual([[0, 5]]);
    const { cells } = drawn(row);
    expect(refresh(cells)).toBe(false);
    blocks[2].broken = true;
    expect(refresh(cells)).toBe(true);
    expect(pieces(cells)).toEqual([[0, 2], [3, 5]]);
    blocks[2].broken = false;
    expect(refresh(cells)).toBe(true);
    expect(pieces(cells)).toEqual([[0, 5]]);
  });

  it('splits a drifting float while some of its cells have already come back round', () => {
    const blocks = [0, 1, 2].map(i => cell(i));
    const { cells } = drawn(rowsOf(blocks)[0]);
    blocks[2].x -= 1800;
    expect(refresh(cells)).toBe(true);
    expect(pieces(cells)).toEqual([[0, 2], [2, 3]]);
  });

  it('redraws the row below when the floor above it goes', () => {
    const [above, below] = [cell(0, 0), cell(0, 1)];
    const row = rowsOf([above, below]).find(([{ block }]) => block === below)!;
    const { cells } = drawn(row);
    above.broken = true;
    expect(refresh(cells)).toBe(true);
  });

  it('keeps foam and tough apart in one row, and tears only beside a hole', () => {
    const blocks = [0, 1, 2, 3].map(i => ({ ...cell(i), tough: i > 1 }));
    const { cells } = drawn(rowsOf(blocks)[0]);
    expect(pieces(cells)).toEqual([[0, 2], [2, 4]]);
    expect(endOf(cells[1].right, cells[1].block)).toBe('seam');
    blocks[2].broken = true;
    refresh(cells);
    expect(pieces(cells)).toEqual([[0, 2], [3, 4]]);
    expect(endOf(cells[1].right, cells[1].block)).toBe('torn');
    expect(endOf(cells[0].left, cells[0].block)).toBe('open');
  });

  it('redraws a cracked tile in place, and lets shaking tiles come loose one by one', () => {
    const blocks: Block[] = [0, 1, 2, 3].map(i => ({ ...cell(i), tough: true }));
    const { cells } = drawn(rowsOf(blocks)[0]);
    blocks[1].cracked = true;
    expect(refresh(cells)).toBe(true);
    expect(pieces(cells)).toEqual([[0, 4]]);
    blocks[1].crumbleAt = blocks[2].crumbleAt = 90;
    expect(refresh(cells)).toBe(true);
    expect(pieces(cells)).toEqual([[0, 1], [1, 2], [2, 3], [3, 4]]);
    // Shaking on costs nothing more.
    expect(refresh(cells)).toBe(false);
  });

  it('keeps every raft whole on the map, and has it faded before any of it jumps back round', () => {
    const round = createRound({ event: 'dry', arena: 'river', seed: 1, difficulty: 'normal', drivers: [0, 1, 2, 3].map(() => ({ kind: 'human' })) });
    let jumps = 0;
    for (let tick = 0; tick < 1500; tick++) {
      const before = round.blocks.map(({ x }) => x);
      step(round, []);
      round.blocks.forEach((block, i) => {
        const alpha = driftFade(block, block.x, round.size.width);
        if (block.x + block.width > 0 && block.x < round.size.width) expect(alpha).toBe(1);
        if (Math.abs(block.x - before[i]) < 500) return;
        jumps++;
        for (const x of [before[i], block.x]) expect(driftFade(block, x, round.size.width)).toBeLessThan(0.1);
      });
    }
    expect(jumps).toBeGreaterThan(5);
  });
});

describe('what a hole leaves', () => {
  fakeCanvas();

  it.each<BrittleSkin>(['crate', 'crystal', 'crust'])('keeps torn %s off the tiles above and below, and out of the middle of the hole', brittleSkin => {
    for (const tough of [false, true]) {
      const blocks = [0, 1, 2].map(i => ({ ...cell(i), tough, broken: i === 1 }));
      const floors = new Floors(blocks, { ...arenaLook('cake'), brittleSkin }, 1920);
      floors.update(new History(), 1, 0);
      const ends = floors.view.children.flatMap(layer => layer.children[0].children).map(part => part.getBounds());
      expect(ends).toHaveLength(4);
      for (const { minX, maxX, minY, maxY } of ends) {
        expect(minY).toBeGreaterThanOrEqual(400 - 0.5);
        expect(maxY).toBeLessThanOrEqual(432 + 0.5);
        expect(maxX < 148 + 1 || minX > 148 - 1, `${minX} to ${maxX}`).toBe(true);
      }
    }
  });
});
