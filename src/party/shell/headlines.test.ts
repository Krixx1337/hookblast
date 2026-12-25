import { expect, it } from 'vitest';
import { castOf } from './cast';
import { roundHeadline } from './headlines';
import type { Fixture } from './match';

const fixture: Fixture = { event: 'dry', arena: 'raft', seed: 7, seats: [0, 1, 2, 3], twist: 'bounty' };
const cast = castOf([{ device: 'keyboard', gummy: 'cat' }]);

it('names the Bounty hunter and round winner when they are different', () => {
  expect(roundHeadline(cast, [0, 1], fixture, { hunter: 1, points: 1 })).toEqual({
    headline: 'Bounty claimed!',
    line: `Round point for you. Bonus point for ${cast[1].look.name}.`,
  });
});

it('credits two points when the Bounty hunter also wins the round', () => {
  expect(roundHeadline(cast, [0], fixture, { hunter: 0, points: 2 })).toEqual({
    headline: 'Bounty claimed!',
    line: 'Two points for you, including the bounty.',
  });
});

it('says nobody went down when the zCatch clock runs out on a tie', () => {
  const tie = (event: Fixture['event']) => roundHeadline(cast, [0, 1], { event, arena: 'range', seed: 7, seats: [0, 1, 2, 3] }).line;
  expect(tie('catch')).toBe(`You and ${cast[1].look.name} held out equally well. A point each.`);
  expect(tie('dry')).toContain('went down together');
});

it('cheers a pair, and doesn’t call it a photo finish', () => {
  const { headline, line } = roundHeadline(cast, [0, 1], { event: 'dry', arena: 'raft', seed: 7, seats: [0, 1, 2, 3], rules: { teams: true } });
  expect(headline).not.toBe('Photo finish!');
  expect(line).toBe(`A point each for you and ${cast[1].look.name}.`);
});
