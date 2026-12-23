import { expect, it } from 'vitest';
import { createRound, step } from '../sim';
import type { BotId, RoundSetup } from '../sim/types';

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
const canvas = (seed: number): RoundSetup => ({
  event: 'paint', arena: 'canvas', seed, difficulty: 'normal', drivers: BOTS.map((_, i) => ({ kind: 'bot', bot: BOTS[(i + seed) % 4] })),
});

it('bots cover the whole room, and none of them is left behind', () => {
  for (let seed = 0; seed < 6; seed++) {
    const round = createRound(canvas(seed));
    while (!round.over) step(round, []);
    const { edges, counts } = round.paint!;
    expect(counts.reduce((a, b) => a + b) / edges.length).toBeGreaterThan(0.85);
    expect(Math.min(...counts) / edges.length).toBeGreaterThan(0.08);
  }
});

it('plays the same round again from the same setup', () => {
  const [a, b] = [1, 2].map(() => createRound(canvas(5)));
  for (let i = 0; i < 1200; i++) {
    step(a, []);
    step(b, []);
  }
  expect(b).toEqual(a);
});
