import { expect, it } from 'vitest';
import { cardOf } from '../shell/variants';
import { PARTY } from '../sim/physics';
import { spellKind } from './spells';

it.each([['moon', 'light'], ['turbo-surge', 'fast']] as const)('shows %s as %s', (card, kind) => {
  const { change } = cardOf(card).rules!.spells!;
  expect(spellKind({ physics: PARTY, spell: { change, from: 0, until: 1 } })).toBe(kind);
});

it('compares with the gravity of the round, and names no other change', () => {
  const spell = (move: object) => ({ change: { move }, from: 0, until: 1 });
  const physics = { ...PARTY, move: { ...PARTY.move, gravity: 400 } };
  expect(spellKind({ physics, spell: spell({ gravity: 500 }) })).toBe('heavy');
  expect(spellKind({ physics, spell: spell({ hookLength: 480 }) })).toBe('other');
});
