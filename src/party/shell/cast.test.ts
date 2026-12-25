import { expect, it } from 'vitest';
import { mindOf } from '../bots/mind';
import { rollOf } from '../bots/temper';
import { createRound, step } from '../sim';
import type { Round } from '../sim/types';
import { castOf, type Contender } from './cast';
import { matchHeadline } from './headlines';
import { createMatch, type Fixture } from './match';
import { random } from './random';
import { TAUNTS } from './words';

const start = (cast: readonly Contender[], { event, arena, seed, seats, rules }: Fixture): Round =>
  createRound({ event, arena, seed, difficulty: 'normal', rules, drivers: seats.map(id => cast[id].driver) });
const tempers = (cast: readonly Contender[]) => cast.map(({ driver }) => driver.kind === 'bot' && driver.temper);

it('every bot keeps its temper for the match: in any seat, any mode and the decider', () => {
  const cast = castOf([{ device: 'keyboard', gummy: 'cat' }], random(3));
  const match = createMatch('quick', 5);
  const seats = new Set<number>();
  let last: Fixture;
  const styles = Array.from({ length: 13 }, (_, i) => {
    // Everybody has five now.
    if (i === 12) match.points.fill(5);
    last = match.next();
    const round = start(cast, last);
    seats.add(last.seats.indexOf(1));
    return [1, 2, 3].map(id => mindOf(round, last.seats.indexOf(id)).style);
  });
  expect(last!.decider).toBeDefined();
  expect(new Set(match.fixtures.map(({ event }) => event)).size).toBeGreaterThan(4);
  expect(seats.size).toBe(4);
  for (const style of styles) expect(style).toEqual(styles[0]);
});

it('every match rolls new tempers, and they change the very same round', () => {
  const [one, other] = [castOf([]), castOf([])];
  expect(new Set([...tempers(one), ...tempers(other)]).size).toBe(8);
  const fixture = createMatch('dry', 5).next();
  const [a, again, b] = [one, one, other].map(cast => start(cast, fixture));
  for (let i = 0; i < 900; i++) for (const round of [a, again, b]) step(round, []);
  expect(again).toEqual(a);
  expect(b.players.map(({ position }) => position)).not.toEqual(a.players.map(({ position }) => position));
});

it('a winning bot says something that fits whoever it goes after', () => {
  for (let match = 0; match < 40; match++) {
    const cast = castOf([], random(match));
    const { after } = rollOf(tempers(cast)[0] as number);
    const line = matchHeadline(cast, 0, { points: [4, 0, 0, 0], target: 4 }, 0).line.replace(/^.*?: /, '');
    expect([...TAUNTS.any, ...TAUNTS[after]]).toContain(line);
  }
});
