import { expect, it } from 'vitest';
import { createRound, step } from '../sim';
import type { BotId, RoundSetup } from '../sim/types';

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
const canvas = (seed: number): RoundSetup => ({
  event: 'paint', arena: 'canvas', seed, difficulty: 'normal', drivers: BOTS.map(bot => ({ kind: 'bot', bot })),
});

it('bots cover the whole room, and none of them is left behind', () => {
  const rounds = Array.from({ length: 6 }, (_, seed) => {
    const round = createRound(canvas(seed));
    while (!round.over) step(round, []);
    const { edges, counts } = round.paint!;
    return { covered: counts.reduce((a, b) => a + b) / edges.length, last: Math.min(...counts) / edges.length };
  });
  // On average: whoever plays, one round in three covers less than this, and one in 200 has somebody under 8%.
  const mean = (key: 'covered' | 'last') => rounds.reduce((sum, round) => sum + round[key], 0) / rounds.length;
  expect(mean('covered')).toBeGreaterThan(0.85);
  expect(mean('last')).toBeGreaterThan(0.12);
  // Nobody got stuck.
  expect(Math.min(...rounds.map(({ last }) => last))).toBeGreaterThan(0.05);
});

it('plays the same round again from the same setup', () => {
  const [a, b] = [1, 2].map(() => createRound(canvas(5)));
  for (let i = 0; i < 1200; i++) {
    step(a, []);
    step(b, []);
  }
  expect(b).toEqual(a);
});
