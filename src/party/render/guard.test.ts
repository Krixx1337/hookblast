import { expect, it } from 'vitest';
import { createRound } from '../sim';
import { SAFE_TICKS } from '../sim/tuning';
import { Guard } from './guard';

it('blinks for as long as nothing can hit them, and ends on solid', () => {
  const round = createRound({ event: 'dry', arena: 'raft', seed: 1, difficulty: 'normal', drivers: Array.from({ length: 4 }, () => ({ kind: 'human' as const })) });
  const guard = new Guard();
  round.players[0].safeUntil = round.tick + SAFE_TICKS;
  const seen: number[] = [];
  for (let i = 0; i < SAFE_TICKS; i++, round.tick++) {
    guard.update(round, 0, 0, 0);
    expect(guard.view.visible).toBe(true);
    seen.push(guard.alpha);
  }
  expect(Math.min(...seen)).toBeLessThan(0.5);
  expect(seen.at(-1)).toBeGreaterThan(0.8);
  guard.update(round, 0, 0, 0);
  expect(guard).toMatchObject({ alpha: 1, view: { visible: false } });
});
