import { expect, it } from 'vitest';
import { play, type Fixture } from './check/play';
import { playAll } from './check/pool';
import { fingerprint, judge } from './check/verdict';

const FIXTURES = [1, 2, 3, 4].map((seed): Fixture => ({ event: 'dry', arena: 'raft', seed, level: 'normal', who: 'bots' }));

it('rounds played side by side are the ones played here, in the same order', async () => {
  const [apart, changed] = await Promise.all([playAll(FIXTURES, {}, 2), playAll(FIXTURES, { 'normal.reaction': 40 }, 1)]);
  expect(apart.map(({ print }) => print)).toEqual(FIXTURES.map(fixture => play(fixture).print));
  expect(fingerprint(changed)).not.toBe(fingerprint(apart));
}, 30_000);

it('counts what a weapon does, also where one hit is enough', () => {
  const rules = { weapon: 'laser', endless: true, crates: undefined } as const;
  for (const strike of ['throw', 'out'] as const) expect(play({ ...FIXTURES[0], rules: { ...rules, strike } }).worked).toBeGreaterThan(0);
  expect(play({ ...FIXTURES[0], rules: { ...rules, hurt: false } }).worked).toBe(0);
}, 30_000);

it('rounds keep the switches that a mode turns off', async () => {
  const fixture: Fixture = { event: 'dry', arena: 'raft', seed: 1, level: 'normal', who: 'bots', rules: { weapon: 'hammer', endless: true, crates: undefined } };
  const [apart] = await playAll([fixture], {}, 1);
  expect(apart.seen.crate).toBeUndefined();
  expect(apart.print).toBe(play(fixture).print);
}, 30_000);

it('numbers that do not exist are refused', async () => {
  await expect(playAll(FIXTURES.slice(0, 1), { 'habits.nope': 1 }, 1)).rejects.toThrow('no such number: habits.nope');
}, 30_000);

it('rounds that never end are broken, and luck is not', () => {
  const round = { ...play(FIXTURES[0]), over: true, tie: false, stood: false, seconds: 30, how: { blast: 3 } };
  const rounds = Array.from({ length: 32 }, (_, i) => ({ ...round, winners: [i % 7 % 4] }));
  expect(judge(rounds, 'dry', true)).toEqual({ broken: [], odd: [] });
  expect(judge(rounds.map(one => ({ ...one, winners: [2] })), 'dry', true).odd).toContain('seat 2 wins 100%');
  expect(judge([...rounds, { ...round, over: false }], 'dry', true).broken).toEqual(['1 never ended']);
  expect(judge(rounds.map(one => ({ ...one, worked: 0 })), 'dry', true).odd).toEqual(['the grenade never did anything to a rival or the ball']);
  const lasting = (seconds: number, mode: string) => { const { broken, odd } = judge(rounds.map(one => ({ ...one, seconds })), mode, true); return [broken.length, odd.length]; };
  expect([lasting(8, 'dry'), lasting(17, 'dry'), lasting(17, 'boomerang'), lasting(60, 'volley'), lasting(60, 'dry@raft')]).toEqual([[1, 0], [0, 1], [0, 0], [0, 0], [0, 1]]);
  expect(judge(rounds.map(one => ({ ...one, how: { blast: 1, tide: 1 } })), 'dry', true).odd).toEqual(['tide 50%']);
});
