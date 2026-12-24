import { expect, it } from 'vitest';
import { createRound } from '../sim';
import { setup } from '../sim/fixtures';
import type { State } from '../sim/state';
import { mindOf } from './mind';
import { PREYS, RANGES, rollOf, seedOf, temperOf, TRAITS } from './temper';

const MANY = 2000;
/** As a match hands them out, one after the other, and by round and seat. */
const KINDS = {
  'handed out': Array.from({ length: MANY }, (_, i) => i),
  'by round and seat': Array.from({ length: MANY }, (_, i) => seedOf(createRoundLike((i >> 2) + 1), i % 4)),
};

function createRoundLike(seed: number): State {
  return { setup: { ...setup('dry', 'raft', seed) }, players: [0, 1, 2, 3].map(() => ({ driver: { kind: 'bot', bot: 'pip' } })) } as unknown as State;
}

it.each(Object.entries(KINDS))('numbers %s use every range to its ends, every prey equally often, and no two traits go together', (_, seeds) => {
  const rolls = seeds.map(rollOf);
  for (const id of PREYS) expect(Math.abs(rolls.filter(({ after }) => after === id).length / MANY - 0.25)).toBeLessThan(0.04);
  const columns = TRAITS.map(trait => rolls.map(({ traits }) => (traits[trait] - RANGES[trait].low) / (RANGES[trait].high - RANGES[trait].low)));
  for (const column of [...columns, rolls.map(({ after }) => PREYS.indexOf(after) / 3)]) {
    expect(Math.min(...column)).toBeGreaterThanOrEqual(0);
    expect(Math.min(...column)).toBeLessThan(0.02);
    expect(Math.max(...column)).toBeGreaterThan(0.98);
    expect(Math.max(...column)).toBeLessThanOrEqual(1);
    // Nor do they go with those of the next bot along.
    for (const other of [...columns.filter(one => one !== column), column.slice(1), column.slice(4)]) {
      const together = other.reduce((sum, value, i) => sum + (value - 0.5) * (column[i] - 0.5), 0) / other.length * 12;
      expect(Math.abs(together)).toBeLessThan(0.13);
    }
  }
});

it('a number always comes to the same temper', () => {
  expect(temperOf(5)).toEqual(temperOf(5));
  expect(temperOf(5)).not.toEqual(temperOf(6));
});

it('a bot goes by the number it was handed, wherever it sits, and rolling costs nobody any luck', () => {
  const drivers = [3, 4, 5, undefined].map(temper => ({ kind: 'bot', bot: 'pip', temper }) as const);
  const round = createRound({ ...setup('dry', 'raft'), drivers }) as State;
  const plain = createRound({ ...setup('dry', 'raft'), drivers: drivers.map(({ kind, bot }) => ({ kind, bot })) }) as State;
  const before = round.random;
  drivers.forEach(({ temper }, seat) => {
    if (temper !== undefined) expect(mindOf(round, seat).style).toEqual(temperOf(temper));
    expect(mindOf(round, seat).random).toBe(mindOf(plain, seat).random);
  });
  expect(mindOf(round, 3).style).toEqual(mindOf(plain, 3).style);
  expect(round.random).toBe(before);
});
