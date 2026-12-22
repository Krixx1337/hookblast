import { describe, expect, it } from 'vitest';
import { TILE, TILE_SIZE } from '@hookblast/momentum';
import { CHUNK, DirtyChunks, outlineRuns, rayTiles, type Grid } from './tileGrid';

function makeGrid(rows: string[]): Grid {
  const map: Record<string, number> = { '.': TILE.empty, '#': TILE.steel, b: TILE.brittle, $: TILE.safe, t: TILE.tnt };
  const height = rows.length;
  const width = rows[0].length;
  const tiles = new Uint8Array(width * height);
  rows.forEach((line, r) => {
    for (let c = 0; c < width; c += 1) tiles[r * width + c] = map[line[c]] ?? TILE.empty;
  });
  return { columns: width, rows: height, tiles };
}

describe('DirtyChunks', () => {
  it('marks neighbouring chunks when a border tile changes', () => {
    const columns = CHUNK * 2;
    const rows = CHUNK * 2;
    const dirty = new DirtyChunks(columns, rows);

    // Interior tile in chunk (0,0) only dirties chunk 0.
    dirty.markTile(5 * columns + 5);
    expect(dirty.size).toBe(1);
    expect(dirty.take(10, { x: 0, y: 0 })).toEqual([0]);

    // Corner tile at (CHUNK-1, CHUNK-1) touches all 4 chunks.
    dirty.markTile((CHUNK - 1) * columns + (CHUNK - 1));
    expect(dirty.size).toBe(4);
    expect(dirty.take(10, { x: 0, y: 0 }).sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
  });

  it('hands out dirty chunks nearest first up to the limit', () => {
    const columns = CHUNK * 3;
    const rows = CHUNK;
    const dirty = new DirtyChunks(columns, rows);
    dirty.markTile(2 * columns + 2); // chunk 0
    dirty.markTile(2 * columns + CHUNK + 2); // chunk 1
    dirty.markTile(2 * columns + CHUNK * 2 + 2); // chunk 2

    const nearRight = { x: CHUNK * TILE_SIZE * 2.5, y: TILE_SIZE * 4 };
    expect(dirty.take(2, nearRight)).toEqual([2, 1]);
    expect(dirty.size).toBe(1);
    expect(dirty.take(2, nearRight)).toEqual([0]);
    expect(dirty.size).toBe(0);
  });

  it('drop removes a chunk without returning it', () => {
    const dirty = new DirtyChunks(CHUNK * 2, CHUNK);
    dirty.markTile(2);
    dirty.drop(0);
    expect(dirty.size).toBe(0);
  });
});

describe('outlineRuns', () => {
  it('joins contiguous exposed edges into single runs', () => {
    const grid = makeGrid([
      '......',
      '.###..',
      '......',
    ]);
    const runs = outlineRuns(grid, 0, 0, 6, 3);
    expect(runs).toContainEqual({ side: 'top', column: 1, row: 1, length: 3 });
    expect(runs).toContainEqual({ side: 'bottom', column: 1, row: 1, length: 3 });
    expect(runs).toContainEqual({ side: 'left', column: 1, row: 1, length: 1 });
    expect(runs).toContainEqual({ side: 'right', column: 3, row: 1, length: 1 });
  });

  it('omits shared interior edges between adjacent solid tiles', () => {
    const grid = makeGrid([
      '....',
      '.##.',
      '.##.',
      '....',
    ]);
    const runs = outlineRuns(grid, 0, 0, 4, 4);
    expect(runs).toHaveLength(4);
    expect(runs).toContainEqual({ side: 'top', column: 1, row: 1, length: 2 });
    expect(runs).toContainEqual({ side: 'bottom', column: 1, row: 2, length: 2 });
    expect(runs).toContainEqual({ side: 'left', column: 1, row: 1, length: 2 });
    expect(runs).toContainEqual({ side: 'right', column: 2, row: 1, length: 2 });
  });
});

describe('rayTiles', () => {
  it('returns range when nothing blocks the ray', () => {
    const grid = makeGrid([
      '........',
      '........',
      '........',
    ]);
    const hit = rayTiles(grid, { x: TILE_SIZE * 0.5, y: TILE_SIZE * 1.5 }, 1, 0, 150);
    expect(hit).toBeCloseTo(150, 5);
  });

  it('hits steel at the exact tile boundary', () => {
    const grid = makeGrid([
      '....#',
    ]);
    const hit = rayTiles(grid, { x: TILE_SIZE * 0.5, y: TILE_SIZE * 0.5 }, 1, 0, 500);
    expect(hit).toBeCloseTo(TILE_SIZE * 3.5, 5);
  });

  it('passes through brittle when passThrough allows it and stops at steel behind it', () => {
    const grid = makeGrid([
      '..bb#',
    ]);
    const origin = { x: TILE_SIZE * 0.5, y: TILE_SIZE * 0.5 };
    const blockedByBrittle = rayTiles(grid, origin, 1, 0, 500);
    expect(blockedByBrittle).toBeCloseTo(TILE_SIZE * 1.5, 5);

    const throughBrittle = rayTiles(grid, origin, 1, 0, 500, (tile) => tile === TILE.brittle);
    expect(throughBrittle).toBeCloseTo(TILE_SIZE * 3.5, 5);
  });

  it('handles diagonal rays and out-of-bounds steel', () => {
    const grid = makeGrid([
      '...',
      '...',
      '..#',
    ]);
    const hit = rayTiles(grid, { x: TILE_SIZE * 0.5, y: TILE_SIZE * 0.5 }, 1, 1, 500);
    expect(hit).toBeCloseTo(Math.hypot(TILE_SIZE * 1.5, TILE_SIZE * 1.5), 4);

    // Shooting left hits the implicit out-of-bounds steel at x = 0.
    const oob = rayTiles(grid, { x: TILE_SIZE * 0.5, y: TILE_SIZE * 0.5 }, -1, 0, 500);
    expect(oob).toBeCloseTo(TILE_SIZE * 0.5, 5);
  });

  it('returns 0 when starting inside a blocking tile', () => {
    const grid = makeGrid(['#..']);
    expect(rayTiles(grid, { x: 10, y: 10 }, 1, 0, 200)).toBe(0);
  });
});
