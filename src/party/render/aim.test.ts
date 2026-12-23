import { expect, it } from 'vitest';
import { withinSight } from './aim';

const sight = { left: 0, top: 0, right: 1000, bottom: 500, scale: 1 };

it('pulls a crosshair back into the picture along the line of the shot', () => {
  expect(withinSight({ x: 500, y: 250 }, { x: 200, y: 100 }, sight)).toEqual({ x: 700, y: 350 });
  const { x, y } = withinSight({ x: 900, y: 250 }, { x: 400, y: -100 }, sight);
  expect(x).toBeCloseTo(980);
  expect(y).toBeCloseTo(230);
});
