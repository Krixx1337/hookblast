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
