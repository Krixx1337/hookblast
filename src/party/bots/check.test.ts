import { expect, it } from 'vitest';
import { play, type Fixture } from './check/play';
import { playAll } from './check/pool';
import { byWeapon } from './check/shares';
import { byTemper, uneven, type Rolled } from './check/tempers';
import { details, fingerprint, judge, waits } from './check/verdict';

const FIXTURES = [1, 2, 3, 4].map((seed): Fixture => ({ event: 'dry', arena: 'raft', seed, level: 'normal', who: 'bots' }));

it('rounds played side by side are the ones played here, in the same order', async () => {
  const [apart, changed] = await Promise.all([playAll(FIXTURES, {}, 2), playAll(FIXTURES, { 'normal.reaction': 40 }, 1)]);
  expect(apart.map(({ print }) => print)).toEqual(FIXTURES.map(fixture => play(fixture).print));
  expect(fingerprint(changed)).not.toBe(fingerprint(apart));
}, 30_000);

it('counts what a weapon does, also where one hit is enough', () => {
  const rules = { loadout: ['laser'], endless: true, crates: false } as const;
  for (const strike of ['throw', 'out'] as const) expect(play({ ...FIXTURES[0], rules: { ...rules, strike } }).worked.laser).toBeGreaterThan(0);
  expect(play({ ...FIXTURES[0], rules: { ...rules, hurt: false } }).worked).toEqual({ laser: 0 });
}, 30_000);

it('rounds keep the switches that a mode turns off', async () => {
  const fixture: Fixture = { event: 'dry', arena: 'raft', seed: 1, level: 'normal', who: 'bots', rules: { loadout: ['hammer'], endless: true, crates: false } };
  const [apart] = await playAll([fixture], {}, 1);
  expect(apart.seen.crate).toBeUndefined();
  expect(apart.print).toBe(play(fixture).print);
}, 30_000);

it('numbers that do not exist are refused', async () => {
  await expect(playAll(FIXTURES.slice(0, 1), { 'habits.nope': 1 }, 1)).rejects.toThrow('no such number: habits.nope');
  await expect(playAll(FIXTURES.slice(0, 1), { 'temper.range.low': 500 }, 1)).rejects.toThrow('temper.range runs from 500 to 400');
  await expect(playAll(FIXTURES.slice(0, 1), { 'pip.range': 200 }, 1)).rejects.toThrow('no such number: pip.range. Every bot rolls a temper now');
}, 30_000);

it('what bots can roll is a range that can be moved, or made one number for all', async () => {
  const [low, all] = [await playAll(FIXTURES, { 'temper.grabs.low': 0.9 }, 1), await playAll(FIXTURES, { 'temper.grabs': 0.9 }, 1)];
  expect(new Set([FIXTURES.map(fixture => play(fixture)), low, all].map(fingerprint)).size).toBe(3);
}, 30_000);

it('says which half of a trait wins, and only complains when it is more than luck', () => {
  const round = play(FIXTURES[0]);
  const [eager, calm]: Rolled[] = [{ after: 'near', high: ['drive', 'rest'] }, { after: 'floor', high: ['rest'] }];
  const won = (seat: number, tempers: Rolled[], winners = [seat]) => ({ ...round, tempers, winners });
  // The two with a lot of drive always win. Everybody has the same rest.
  const rigged = Array.from({ length: 40 }, (_, i) => won(i % 2, [eager, eager, calm, calm]));
  expect(byTemper(rigged)).toContain('drive 0/50%');
  expect(uneven(rigged)).toBe('drive 0/50%  after near 50%  after floor 0%');
  // 15 against 35% is no luck after 60 rounds: there is one win a round, not a chance for every bot.
  expect(uneven(Array.from({ length: 60 }, (_, i) => won(i % 10 < 7 ? 0 : 2, [eager, eager, calm, calm])))).toContain('drive 15/35%');
  // The same in teams, where a win counts for two. A round nobody won says nothing.
  expect(uneven(rigged.map(one => won(0, one.tempers as Rolled[], [0, 1])))).toBe(uneven(rigged));
  expect(byTemper([...rigged, won(0, [calm, calm, calm, eager], [])])).toBe(byTemper(rigged));
  expect(uneven(Array.from({ length: 40 }, (_, i) => won(i % 4, [eager, eager, calm, calm])))).toBe('even');
});

it('says which weapon wins, and only complains when it is more than luck', () => {
  const round = play({ ...FIXTURES[0], rules: { loadout: [{ weapon: 'laser', mod: 'freeze' }, 'laser'], deal: 'each', endless: true, crates: false } });
  expect([...round.owns].sort()).toEqual(['freeze laser', 'freeze laser', 'laser', 'laser']);
  const owns = ['freeze laser', 'laser', 'freeze laser', 'laser'];
  const won = (winners: number[], dealt = owns) => ({ ...round, over: true, tie: false, stood: false, seconds: 30, how: { blast: 3 }, worked: {}, gifts: {}, seen: {}, owns: dealt, winners });
  const of = (count: number, winner: (i: number) => number[]) => Array.from({ length: count }, (_, i) => won(winner(i)));
  const texts = (rounds: ReturnType<typeof of>) => byWeapon(rounds).map(({ text }) => text);
  // The freezing ones win three rounds in four, in either seat.
  const rigged = of(80, i => [i % 4 === 3 ? 1 + i % 8 % 3 % 2 * 2 : i % 2 * 2]);
  expect(texts(rigged)).toEqual(['freeze laser 38%', 'laser 13%']);
  expect(judge(rigged, 'dry', true).odd).toContain('wins with freeze laser 38%  laser 13%, 25% is fair');
  expect(details(rigged)).toContain('wins by weapon dealt: freeze laser 38%  laser 13%');
  const fair = of(80, i => [i % 4]);
  expect(texts(fair)).toEqual(['freeze laser 25%', 'laser 25%']);
  expect(judge(fair, 'dry', true).odd).toEqual([]);
  // A shared win counts for two halves, and a round that nobody won or where all had the same says nothing.
  expect(texts(of(8, () => [0, 1]))).toEqual(['freeze laser 25%', 'laser 25%']);
  expect(texts([...fair, won([]), won([0], ['laser', 'laser', 'laser', 'laser'])])).toEqual(texts(fair));
  expect(byWeapon([won([0], ['laser', 'laser', 'laser', 'laser'])])).toEqual([]);
  // A person wins or loses for other reasons than the weapon.
  expect(texts(fair.map(one => ({ ...one, names: ['idle', 'bots', 'bots', 'bots'], winners: [0] })))).toEqual(['freeze laser 0%', 'laser 0%']);
});

it('says how long players sat out, also in a bubble', () => {
  const dry = play(FIXTURES[0]);
  // Everybody but the winner sat out from when they fell in, and the first of them the longest.
  expect(dry.wait).toBeCloseTo(dry.seconds - dry.first!.at, 1);
  expect(dry.sat[dry.first!.seat]).toBeCloseTo(dry.wait, 5);
  for (const winner of dry.winners) expect(dry.sat[winner]).toBe(0);
  expect(play({ ...FIXTURES[0], event: 'catch', arena: 'range' }).wait).toBeGreaterThan(0);
  const rounds = [2, 4, 6].map(wait => ({ ...dry, seconds: 20, wait, sat: [wait, 0, 0, 0] }));
  expect(waits(rounds)).toBe('wait 4/4s, 5% of the time');
  expect(waits(rounds.map(one => ({ ...one, wait: 0, sat: [0, 0, 0, 0] })))).toBe('no waiting');
});

it('rounds that never end are broken, and luck is not', () => {
  // Only what counts here, not how that one round happened to go.
  const round = { ...play(FIXTURES[0]), over: true, tie: false, stood: false, seconds: 30, how: { blast: 3 }, gifts: {}, seen: {} };
  const rounds = Array.from({ length: 32 }, (_, i) => ({ ...round, winners: [i % 7 % 4] }));
  expect(judge(rounds, 'dry', true)).toEqual({ broken: [], odd: [] });
  expect(judge(rounds.map(one => ({ ...one, winners: [2] })), 'dry', true).odd).toContain('seat 2 wins 100%');
  expect(judge([...rounds, { ...round, over: false }], 'dry', true).broken).toEqual(['1 never ended']);
  expect(judge(rounds.map(one => ({ ...one, worked: { grenade: 0 } })), 'dry', true).odd).toEqual(['the grenade never did anything to a rival or the ball']);
  const opened = (gifts: typeof round.gifts, seen: typeof round.seen) => judge(rounds.map(one => ({ ...one, gifts, seen })), 'dry', true).odd;
  expect(opened({ hammer: 0 }, { crate: 3, 'got strong hammer': 1 })).toEqual(['the hammer out of 32 crates never did anything']);
  expect(opened({ hammer: 1 }, { crate: 3, 'got strong hammer': 1 })).toEqual([]);
  expect(opened({}, { crate: 3 })).toEqual(['nobody opened a crate']);
  const lasting = (seconds: number, mode: string) => { const { broken, odd } = judge(rounds.map(one => ({ ...one, seconds })), mode, true); return [broken.length, odd.length]; };
  expect([lasting(8, 'dry'), lasting(17, 'dry'), lasting(17, 'boomerang'), lasting(40, 'volley'), lasting(60, 'football'), lasting(60, 'dry@raft')]).toEqual([[1, 0], [0, 1], [0, 0], [0, 0], [0, 1], [0, 1]]);
  const slow = (count: number) => judge(rounds.map((one, i) => (i < count ? { ...one, seconds: 61 } : one)), 'dry', true).odd;
  expect([slow(3), slow(8)]).toEqual([[], ['over 60s 25%']]);
  expect(judge(rounds.map(one => ({ ...one, how: { blast: 1, tide: 1 } })), 'dry', true).odd).toEqual(['tide 50%']);
});
