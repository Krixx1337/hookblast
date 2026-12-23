import { expect, it } from 'vitest';
import { createRound, step } from '../sim';
import type { BotId, Round } from '../sim/types';

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];

function play(seed: number, person: boolean): Round {
  const round = createRound({
    event: 'football', arena: 'pitch', seed, difficulty: 'normal',
    drivers: BOTS.map((_, i) => (person && i === 0 ? { kind: 'human' } : { kind: 'bot', bot: BOTS[(i + seed) % 4] })),
  });
  while (!round.over && round.tick < 128 * 60) step(round, []);
  expect(round.over).toBe(true);
  return round;
}

it('scores a few goals a match, for either side', () => {
  const rounds = Array.from({ length: 12 }, (_, seed) => play(seed, false));
  const goals = rounds.reduce((sum, { score }) => sum + score[0] + score[1], 0) / rounds.length;
  expect(goals).toBeGreaterThan(2);
  expect(goals).toBeLessThan(5);
  expect(rounds.filter(({ winners }) => winners.length === 0).length).toBeLessThan(3);
  for (const side of [0, 1]) expect(rounds.reduce((sum, { score }) => sum + score[side], 0)).toBeGreaterThan(8);
}, 30_000);

it('beats a team with somebody who does nothing, mostly', () => {
  const rounds = Array.from({ length: 10 }, (_, seed) => play(seed, true));
  expect(rounds.filter(({ winners }) => winners.includes(2)).length).toBeGreaterThan(6);
}, 30_000);
