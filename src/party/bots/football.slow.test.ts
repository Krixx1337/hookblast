import { expect, it } from 'vitest';
import type { Fixture, Played } from './check/play';
import { playAll } from './check/pool';

/** Whole matches are long, and three times as slow in here. */
async function matches(count: number, who: Fixture['who']): Promise<Played[]> {
  const rounds = await playAll(Array.from({ length: count }, (_, seed): Fixture => ({ event: 'football', arena: 'pitch', seed, level: 'normal', who })), {}, 3);
  for (const { over } of rounds) expect(over).toBe(true);
  return rounds;
}

it('scores a goal or two a match, for either side', async () => {
  const rounds = await matches(12, 'bots');
  const goals = rounds.reduce((sum, { score }) => sum + score[0] + score[1], 0) / rounds.length;
  expect(goals).toBeGreaterThan(1.4);
  expect(goals).toBeLessThan(2.8);
  expect(rounds.filter(({ winners }) => winners.length === 0).length).toBeLessThan(3);
  for (const side of [0, 1]) expect(rounds.reduce((sum, { score }) => sum + score[side], 0)).toBeGreaterThan(5);
}, 30_000);

it('beats a team with somebody who does nothing, mostly', async () => {
  const rounds = await matches(10, 'idle');
  expect(rounds.filter(({ winners }) => winners.includes(2)).length).toBeGreaterThan(6);
}, 30_000);
