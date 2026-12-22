import { describe, expect, it } from 'vitest';
import { edgePoint, extendOutwards, fadeOut, raySolids } from './geometry';

describe('raySolids', () => {
  const wall = { x: 100, y: -50, width: 20, height: 100 };
  it('finds the nearest face and respects range and direction', () => {
    expect(raySolids({ x: 0, y: 0 }, 1, 0, 500, [{ ...wall, x: 300 }, wall])).toBe(100);
    expect(raySolids({ x: 0, y: 0 }, 1, 0, 80, [wall])).toBe(80);
    expect(raySolids({ x: 0, y: 0 }, -1, 0, 500, [wall])).toBe(500);
    expect(raySolids({ x: 0, y: 60 }, 1, 0, 500, [wall])).toBe(500);
  });
});

describe('edgePoint', () => {
  it('pins off-screen points to the inset border', () => {
    expect(edgePoint(400, 300, 800, 600, 30)).toBeUndefined();
    expect(edgePoint(2000, 300, 800, 600, 30)).toMatchObject({ x: 770, y: 300, angle: 0 });
    expect(edgePoint(400, -900, 800, 600, 30)).toMatchObject({ x: 400, y: 30 });
  });
});

describe('extendOutwards', () => {
  const room = { width: 1000, fallY: 800 };
  it('grows only the sides that touch the outer shell', () => {
    expect(extendOutwards({ x: 0, y: 64, width: 64, height: 900 }, room, 500))
      .toEqual({ x: -500, y: 64, width: 564, height: 1400 });
    expect(extendOutwards({ x: 200, y: 300, width: 100, height: 20 }, room, 500))
      .toEqual({ x: 200, y: 300, width: 100, height: 20 });
  });
});

describe('fadeOut', () => {
  it('is full up close and gone at the far edge', () => {
    expect([0, 100, 500, 900, 2000].map((distance) => fadeOut(distance, 100, 900))).toEqual([1, 1, 0.5, 0, 0]);
  });
});
