import { expect, it } from 'vitest';
import { Couch, type Human } from './couch';

const couch = (humans: Human[] = []) => new Couch(humans, ['cat', 'blob', 'bunny', 'candy']);

it('lets each device join once, up to four', () => {
  const party = couch();
  expect(party.press('keyboard', 'join')).toBe(true);
  expect(party.press('keyboard', 'join')).toBe(false);
  for (const pad of [0, 1, 2, 3]) party.press({ pad }, 'join');
  expect(party.humans).toHaveLength(4);
  expect(new Set(party.humans.map(({ gummy }) => gummy)).size).toBe(4);
});

it('remembers favourites, unless someone has that gummy', () => {
  const party = couch();
  party.press({ pad: 0 }, 'join', ['bunny', 'bunny']);
  party.press({ pad: 1 }, 'join', ['bunny', 'bunny']);
  expect(party.humans.map(({ gummy }) => gummy)).toEqual(['bunny', 'cat']);
});

it('skips taken gummies when changing', () => {
  const party = couch([{ device: 'keyboard', gummy: 'cat' }, { device: { pad: 0 }, gummy: 'blob' }]);
  party.press('keyboard', 'next');
  expect(party.humans[0].gummy).toBe('bunny');
  party.press('keyboard', 'previous');
  expect(party.humans[0].gummy).toBe('cat');
});

it('frees the place and the gummy of someone who leaves', () => {
  const party = couch([{ device: 'keyboard', gummy: 'cat' }, { device: { pad: 0 }, gummy: 'blob' }]);
  expect(party.press({ pad: 5 }, 'leave')).toBe(false);
  party.press('keyboard', 'leave');
  expect(party.humans).toEqual([{ device: { pad: 0 }, gummy: 'blob' }]);
  party.press({ pad: 0 }, 'previous');
  expect(party.humans[0].gummy).toBe('cat');
});
