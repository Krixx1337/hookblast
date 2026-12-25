import { expect, it } from 'vitest';
import { introSeconds, resultSeconds } from './pace';

const variant = { name: 'One Hit', line: 'A clean hit takes you out.' };

it('gives the card before a round as long as there is something new to read', () => {
  expect(introSeconds({}, true)).toBe(2.2);
  expect(introSeconds({ variant }, true)).toBe(2.2);
  expect(introSeconds({ decider: [0, 1] }, false)).toBe(2.2);
  expect(introSeconds({ variant }, false)).toBe(1.6);
  expect(introSeconds({ twist: 'moon' }, false)).toBe(1.6);
  expect(introSeconds({}, false)).toBe(1.3);
});

it('only lingers on the score that decides the match', () => {
  expect(resultSeconds(false)).toBe(1.8);
  expect(resultSeconds(true)).toBe(2.6);
});
