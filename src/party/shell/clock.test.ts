import { expect, it } from 'vitest';
import { Clock } from './clock';

const run = (clock: Clock, frames: number, seconds: number, rate = 1) => {
  let steps = 0;
  for (let frame = 0; frame < frames; frame += 1) clock.advance(seconds, rate, () => { steps += 1; return true; });
  return steps;
};

it('runs 60 steps a second at any frame rate', () => {
  for (const rate of [30, 60, 75, 144, 240]) {
    expect(Math.abs(run(new Clock(), rate * 2, 1 / rate) - 120)).toBeLessThanOrEqual(1);
  }
});

it('follows the speed, and stops for zero', () => {
  expect(run(new Clock(), 60, 1 / 60, 8)).toBe(480);
  expect(Math.abs(run(new Clock(), 60, 1 / 60, 0.25) - 15)).toBeLessThanOrEqual(1);
  expect(run(new Clock(), 60, 1 / 60, 0)).toBe(0);
});

it('does not race to catch up after a stall', () => {
  expect(run(new Clock(), 1, 5)).toBeLessThanOrEqual(6);
});

it('blends between steps, and stops where the round ends', () => {
  const clock = new Clock();
  expect(clock.advance(1 / 120, 1, () => true)).toBeCloseTo(0.5);
  let steps = 0;
  expect(clock.advance(0.1, 1, () => { steps += 1; return false; })).toBe(0);
  expect(steps).toBe(1);
});
