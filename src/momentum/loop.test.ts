import { describe, expect, it } from 'vitest';
import { DT } from '@hookblast/momentum';
import { FixedLoop } from './loop';

describe('FixedLoop', () => {
  it('runs the same number of ticks at any frame rate', () => {
    for (const fps of [30, 60, 144]) {
      const loop = new FixedLoop();
      let ticks = 0;
      for (let frame = 0; frame < fps * 2; frame += 1) loop.advance(1 / fps, () => { ticks += 1; });
      expect(Math.abs(ticks - 120)).toBeLessThanOrEqual(1);
    }
  });

  it('caps catch-up and drops the rest', () => {
    const loop = new FixedLoop();
    let ticks = 0;
    const tick = () => { ticks += 1; };
    loop.advance(10, tick);
    expect(ticks).toBe(5);
    loop.advance(DT, tick);
    expect(ticks).toBeLessThanOrEqual(7);
  });

  it('freezes on the tick that asked for it, holding still, then resumes', () => {
    const loop = new FixedLoop();
    let ticks = 0;
    const alpha = loop.advance(DT * 3, () => { ticks += 1; loop.freeze(0.05); });
    expect(ticks).toBe(1);
    expect(alpha).toBe(1);
    expect(loop.advance(0.03, () => { ticks += 1; })).toBe(1);
    expect(loop.frozen).toBe(true);
    expect(ticks).toBe(1);
    loop.advance(0.021, () => { ticks += 1; });
    expect(loop.frozen).toBe(false);
    expect(ticks).toBe(2);
  });

  it('does not add overlapping freezes together', () => {
    const loop = new FixedLoop();
    loop.freeze(0.05);
    loop.freeze(0.05);
    loop.advance(0.051, () => {});
    expect(loop.frozen).toBe(false);
  });
});

describe('slow motion', () => {
  it('runs fewer ticks while it lasts, then returns to full speed', () => {
    const loop = new FixedLoop();
    let ticks = 0;
    const tick = () => { ticks += 1; };
    loop.slow(0.25, 1);
    for (let frame = 0; frame < 60; frame += 1) loop.advance(1 / 60, tick);
    expect(ticks).toBeGreaterThan(15);
    expect(ticks).toBeLessThan(35);
    ticks = 0;
    for (let frame = 0; frame < 60; frame += 1) loop.advance(1 / 60, tick);
    expect(ticks).toBeGreaterThanOrEqual(59);
  });

  it('starts after a freeze has ended', () => {
    const loop = new FixedLoop();
    loop.slow(0.5, 0.1);
    loop.freeze(1);
    for (let frame = 0; frame < 30; frame += 1) loop.advance(1 / 60, () => {});
    expect(loop.rate).toBe(0);
    for (let frame = 0; frame < 31; frame += 1) loop.advance(1 / 60, () => {});
    expect(loop.rate).toBeLessThan(1);
  });
});
