import { describe, expect, it } from 'vitest';
import { edgePoint, rayCircle, raySolids } from './geometry';

describe('raySolids', () => {
  const wall = { x: 100, y: -50, width: 20, height: 100 };
  it('finds the nearest face and respects range and direction', () => {
    expect(raySolids({ x: 0, y: 0 }, 1, 0, 500, [{ ...wall, x: 300 }, wall])).toBe(100);
    expect(raySolids({ x: 0, y: 0 }, 1, 0, 80, [wall])).toBe(80);
    expect(raySolids({ x: 0, y: 0 }, -1, 0, 500, [wall])).toBe(500);
    expect(raySolids({ x: 0, y: 60 }, 1, 0, 500, [wall])).toBe(500);
  });
});

describe('rayCircle', () => {
  it('hits in front only', () => {
    expect(rayCircle({ x: 0, y: 0 }, 1, 0, { x: 50, y: 0 }, 10)).toBe(40);
    expect(rayCircle({ x: 0, y: 0 }, -1, 0, { x: 50, y: 0 }, 10)).toBe(Infinity);
    expect(rayCircle({ x: 0, y: 0 }, 1, 0, { x: 50, y: 11 }, 10)).toBe(Infinity);
  });
});

describe('edgePoint', () => {
  it('pins off-screen points to the inset border', () => {
    expect(edgePoint(400, 300, 800, 600, 30)).toBeUndefined();
    expect(edgePoint(2000, 300, 800, 600, 30)).toMatchObject({ x: 770, y: 300, angle: 0 });
    expect(edgePoint(400, -900, 800, 600, 30)).toMatchObject({ x: 400, y: 30 });
  });
});
