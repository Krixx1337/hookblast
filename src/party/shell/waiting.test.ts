import { describe, expect, it } from 'vitest';
import { Waiting, type Watching } from './waiting';

const base: Watching = { out: true, alone: true, duck: true, jump: false, fire: false };
/** The speed after this many seconds of the same. */
function pass(waiting: Waiting, seconds: number, now: Partial<Watching> = {}): number {
  let speed = 1;
  for (let i = 0; i < Math.round(seconds * 60); i += 1) speed = waiting.update(1 / 60, { ...base, ...now });
  return speed;
}

describe('alone against bots', () => {
  it('shows the splash, then hurries by itself', () => {
    const waiting = new Waiting();
    expect(pass(waiting, 1)).toBe(1);
    expect(waiting.offer).toEqual({ kind: 'stay' });
    expect(pass(waiting, 0.5)).toBe(8);
  });

  it('goes back to normal for whoever fires, and offers to skip instead', () => {
    const waiting = new Waiting();
    pass(waiting, 2);
    expect(pass(waiting, 0.1, { fire: true })).toBe(1);
    expect(pass(waiting, 5)).toBe(1);
    expect(waiting.offer).toEqual({ kind: 'skip', held: 0 });
    expect(pass(waiting, 0.4, { jump: true })).toBe(8);
  });

  it('does not take the shot they went down with for a wish to stay', () => {
    const waiting = new Waiting();
    expect(pass(waiting, 3, { fire: true })).toBe(8);
    const clicking = new Waiting();
    pass(clicking, 0.1);
    pass(clicking, 0.1, { fire: true });
    expect(pass(clicking, 2)).toBe(8);
  });

  it('has nothing to stay for without water', () => {
    const waiting = new Waiting();
    pass(waiting, 2, { duck: false });
    expect(waiting.offer).toBeUndefined();
    expect(pass(waiting, 1, { duck: false, fire: true })).toBe(8);
  });

  it('starts over in the next round', () => {
    const waiting = new Waiting();
    pass(waiting, 1);
    pass(waiting, 0.1, { fire: true });
    expect(pass(waiting, 1, { out: false })).toBe(1);
    expect(waiting.offer).toBeUndefined();
    expect(pass(waiting, 2)).toBe(8);
  });
});

it('only hurries for a couch when somebody holds jump, pressed after the fall', () => {
  const waiting = new Waiting();
  expect(pass(waiting, 20, { alone: false })).toBe(1);
  expect(pass(waiting, 0.4, { alone: false, jump: true })).toBe(8);
  const falling = new Waiting();
  expect(pass(falling, 2, { alone: false, jump: true })).toBe(1);
});
