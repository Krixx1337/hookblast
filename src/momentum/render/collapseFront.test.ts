import { describe, expect, it } from 'vitest';
import { TILE, TILE_SIZE } from '@hookblast/momentum';
import { CollapseFront } from './collapseFront';
import { CHUNK, type Grid } from './tileGrid';

describe('CollapseFront', () => {
  it('marks a chunk buried only once front passes its furthest tile plus margin', () => {
    const columns = CHUNK * 2;
    const rows = CHUNK;
    const tiles = new Uint8Array(columns * rows).fill(TILE.steel);
    const distance = new Float32Array(columns * rows);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < columns; c += 1) {
        distance[r * columns + c] = c * TILE_SIZE;
      }
    }
    const front = new CollapseFront({ columns, rows, tiles }, distance);
    const chunk0Max = (CHUNK - 1) * TILE_SIZE;

    expect(front.buried(0, chunk0Max + 50, 100)).toBe(false);
    expect(front.buried(0, chunk0Max + 101, 100)).toBe(true);
    expect(front.buried(1, chunk0Max + 101, 100)).toBe(false);
  });

  it('visits doomed solid tiles in distance order, skips empty, and stops when visit returns false', () => {
    const columns = 6;
    const rows = 1;
    const tiles = new Uint8Array([TILE.steel, TILE.empty, TILE.brittle, TILE.steel, TILE.steel, TILE.steel]);
    const distance = new Float32Array([10, 20, 30, 50, 90, 200]);
    const grid: Grid = { columns, rows, tiles };
    const front = new CollapseFront(grid, distance);

    const visited: { index: number; closeness: number }[] = [];
    front.eachDoomed(15, 100, (index, closeness) => {
      visited.push({ index, closeness });
      return true;
    });
    // index 0 is < 15, index 1 is empty, index 5 is > 115.
    expect(visited.map((v) => v.index)).toEqual([2, 3, 4]);
    expect(visited[0].closeness).toBeCloseTo(1 - (30 - 15) / 100, 5);
    expect(visited[2].closeness).toBeCloseTo(1 - (90 - 15) / 100, 5);

    const capped: number[] = [];
    front.eachDoomed(0, 300, (index) => {
      capped.push(index);
      return capped.length < 2;
    });
    expect(capped).toEqual([0, 2]);
  });

  it('computes sourceDirection downhill towards lower distance', () => {
    const columns = 20;
    const rows = 5;
    const tiles = new Uint8Array(columns * rows).fill(TILE.empty);
    const distance = new Float32Array(columns * rows);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < columns; c += 1) {
        distance[r * columns + c] = Math.hypot(c * TILE_SIZE, (r - 2) * TILE_SIZE);
      }
    }
    const front = new CollapseFront({ columns, rows, tiles }, distance);
    const out = front.sourceDirection({ x: 15 * TILE_SIZE, y: 2.5 * TILE_SIZE }, { x: 0, y: 0 });
    expect(out.x).toBeCloseTo(-1, 5);
    expect(out.y).toBeCloseTo(0, 5);
  });
});
