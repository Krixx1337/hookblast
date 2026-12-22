import { RectCollisionWorld } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { Random } from './random';
import { fill } from './test-support';
import { TileGrid } from './tiles';
import type { Rect, Vec2 } from './types';

const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });

/** The old momentum room: a shell, a pit, pillars and many small platforms. */
const SOLIDS: readonly Rect[] = [
  rect(0, 0, 3584, 96), rect(0, 64, 64, 1920), rect(3520, 64, 64, 1920),
  rect(64, 1792, 1536, 192), rect(1984, 1792, 1536, 192), rect(3264, 1664, 256, 128),
  rect(960, 416, 128, 992), rect(2496, 416, 128, 992),
  rect(320, 1472, 320, 32), rect(736, 1408, 64, 32), rect(1280, 1440, 128, 32), rect(1632, 1376, 320, 32),
  rect(2176, 1440, 128, 32), rect(2848, 1440, 320, 32), rect(64, 1152, 256, 32), rect(512, 1120, 64, 32),
  rect(1344, 1088, 224, 32), rect(2016, 1088, 224, 32), rect(3008, 1120, 64, 32), rect(256, 800, 64, 32),
  rect(544, 800, 256, 32), rect(1536, 736, 64, 32), rect(2784, 800, 256, 32), rect(192, 480, 256, 32),
  rect(1664, 480, 256, 64), rect(1408, 448, 64, 32), rect(3136, 480, 256, 32),
];
const COLUMNS = 3584 / 32;
const ROWS = 1984 / 32;

function room(): TileGrid {
  const tiles = new Uint8Array(COLUMNS * ROWS);
  for (const solid of SOLIDS) fill(tiles, COLUMNS, solid, 1);
  return new TileGrid({ columns: COLUMNS, rows: ROWS, tiles });
}
// Outside the grid is steel, so the rectangles need a floor under the pit.
const rects = new RectCollisionWorld([...SOLIDS, rect(0, 1984, 3584, 200)]);

describe('tile grid', () => {
  const grid = room();
  const random = new Random(3);
  /** Often exactly on a tile edge, where the two could differ. */
  const point = (): Vec2 => {
    const at = { x: random.between(70, 3510), y: random.between(100, 1970) };
    const pick = random.next();
    if (pick < 0.2) at.x = Math.round(at.x / 32) * 32;
    if (pick > 0.1 && pick < 0.3) at.y = Math.round(at.y / 32) * 32;
    if (pick > 0.9) at.x = Math.round(at.x / 32) * 32 + 14;
    if (pick > 0.95) at.y = Math.round(at.y / 32) * 32 - 14;
    return at;
  };

  it('casts rays exactly like the rectangles', () => {
    let hits = 0;
    for (let index = 0; index < 60000; index += 1) {
      const from = point();
      const to = index % 3 === 0 ? point() : { x: from.x + random.between(-400, 400), y: from.y + random.between(-400, 400) };
      if (index % 7 === 0) to.x = from.x;
      if (index % 11 === 0) to.y = from.y;
      const expected = rects.castSegment(from, to);
      const actual = grid.castSegment(from, to);
      expect(actual?.fraction, JSON.stringify({ from, to })).toBe(expected?.fraction);
      if (!expected || !actual) continue;
      hits += 1;
      expect(actual.point).toEqual(expected.point);
      // From inside a solid there is no face to report.
      if (expected.fraction > 0) {
        const outside = { x: actual.point.x + actual.normal.x, y: actual.point.y + actual.normal.y };
        expect(Math.abs(actual.normal.x) + Math.abs(actual.normal.y)).toBe(1);
        expect(rects.overlapsBox(outside, { x: 0.5, y: 0.5 }) && actual.normal.x !== expected.normal.x).toBe(false);
      }
      if (actual.tile >= 0) expect(grid.tiles[actual.tile]).toBe(1);
    }
    expect(hits).toBeGreaterThan(20000);
  });

  it('moves boxes exactly like the rectangles, over long random runs', () => {
    let blocked = 0;
    for (const size of [14, 26]) {
      const box = { x: size, y: size };
      for (let start = 0; start < 250; start += 1) {
        let position = point();
        if (rects.overlapsBox(position, box)) continue;
        let velocity = { x: random.between(-2400, 2400), y: random.between(-2400, 2400) };
        for (let tick = 0; tick < 120; tick += 1) {
          if (random.next() < 0.1) velocity = { x: random.between(-1500, 1500), y: random.between(-1500, 1500) };
          velocity.y += 1250 / 60;
          const expected = rects.moveBox(position, velocity, box, 1 / 60);
          const actual = grid.moveBox(position, velocity, box, 1 / 60);
          expect(actual).toEqual(expected);
          expect(grid.isGrounded(actual.position, box)).toBe(rects.isGrounded(actual.position, box));
          if (actual.hitX || actual.hitY) blocked += 1;
          ({ position, velocity } = actual);
        }
      }
    }
    expect(blocked).toBeGreaterThan(5000);
  });

  it('counts everything outside as steel, and forgets a cleared tile', () => {
    const small = new TileGrid({ columns: 2, rows: 2, tiles: Uint8Array.from([0, 0, 0, 2]) });
    expect(small.overlapsBox({ x: 10, y: 16 }, { x: 14, y: 14 })).toBe(true);
    expect(small.overlapsBox({ x: 16, y: 16 }, { x: 14, y: 14 })).toBe(false);
    expect(small.castSegment({ x: 16, y: 48 }, { x: 60, y: 48 })).toMatchObject({ point: { x: 32 }, normal: { x: -1 }, tile: 3 });
    small.clear(3);
    expect(small.castSegment({ x: 16, y: 48 }, { x: 80, y: 48 })).toMatchObject({ point: { x: 64 }, tile: -1 });
  });
});
