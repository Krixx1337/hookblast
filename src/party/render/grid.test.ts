import { expect, it } from 'vitest';
import type { Block } from '../sim/types';
import { offGrid } from './grid';

const block = (extra: Partial<Block>): Block => ({ id: 1, kind: 'solid', x: 64, y: 32, width: 96, height: 32, broken: false, ...extra });

it('points out what is off the tile lines, but nothing that moves', () => {
  expect(offGrid(block({}))).toBe(false);
  expect(offGrid(block({ y: 40 }))).toBe(true);
  expect(offGrid(block({ width: 90 }))).toBe(true);
  expect(offGrid(block({ x: 70, velocity: { x: 1, y: 0 } }))).toBe(false);
});
