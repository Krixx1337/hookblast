import { describe, expect, it } from 'vitest';
import { createMatch, POINTS_TO_WIN, type Fixture, type Match } from './match';

const seeds = Array.from({ length: 40 }, (_, seed) => seed * 7919);

/** Gives the round to these contestants. */
function award(match: Match, fixture: Fixture, winners: readonly number[], bounty?: number): number[] {
  const seats = winners.map((id) => fixture.seats.indexOf(id));
  const bountySeat = bounty === undefined ? undefined : fixture.seats.indexOf(bounty);
  return match.finish({
    winners: seats,
    lasted: fixture.seats.map((_, seat) => (seats.includes(seat) ? Infinity : 100 + seat)),
    ...(bountySeat !== undefined && { bounty: bountySeat }),
  });
}

const play = (match: Match, rounds: number) => Array.from({ length: rounds }, () => match.next());

describe('Quick Play', () => {
  it('opens randomly across dry, volley, and fuse, and never puts two team events back-to-back', () => {
    const isTeam = (event: string) => event === 'volley' || event === 'fuse';
    const openers = new Set<string>();
    for (const seed of seeds) {
      const events = play(createMatch('quick', seed), 32).map(({ event }) => event);
      openers.add(events[0]);
      expect(events.filter((event) => event === 'dry')).toHaveLength(16);
      expect(events.filter((event) => event === 'volley')).toHaveLength(8);
      expect(events.filter((event) => event === 'fuse')).toHaveLength(8);
      expect(events.some((event, index) => isTeam(event) && isTeam(events[index + 1]))).toBe(false);
    }
    expect(openers).toEqual(new Set(['dry', 'volley', 'fuse']));
  });

  it('applies fitting round twists starting from round 2', () => {
    let sawDryTwist = false;
    let sawVolleyTwist = false;
    for (const seed of seeds) {
      const rounds = play(createMatch('quick', seed), 24);
      expect(rounds[0].twist).toBeUndefined();
      for (const { event, twist } of rounds) {
        if (!twist) continue;
        if (event === 'dry') {
          expect(['bounty', 'hammers', 'crates']).toContain(twist);
          sawDryTwist = true;
        } else if (event === 'volley') {
          expect(twist).toBe('unstable');
          sawVolleyTwist = true;
        } else {
          expect(twist).toBeUndefined();
        }
      }
    }
    expect(sawDryTwist).toBe(true);
    expect(sawVolleyTwist).toBe(true);
  });

  it('never repeats a dry arena before seeing the others', () => {
    for (const seed of seeds) {
      const arenas = play(createMatch('quick', seed), 45).filter(({ event }) => event === 'dry').map(({ arena }) => arena);
      arenas.slice(1).forEach((arena, index) => expect(arena).not.toBe(arenas[index]));
      expect(new Set(arenas.slice(0, 5)).size).toBe(5);
    }
  });

  it('can open on a chosen arena', () => {
    for (const seed of seeds) {
      const arenas = play(createMatch('dry', seed, 'raft'), 10).map(({ arena }) => arena);
      expect(arenas[0]).toBe('raft');
      expect(new Set(arenas.slice(0, 5)).size).toBe(5);
    }
  });

  it('is the same match for the same seed, and another for another', () => {
    const fixtures = (seed: number) => JSON.stringify(play(createMatch('quick', seed), 12));
    expect(fixtures(5)).toBe(fixtures(5));
    expect(fixtures(5)).not.toBe(fixtures(6));
  });
});

describe('seating', () => {
  it('gives everyone every dry seat equally often', () => {
    const rounds = play(createMatch('dry', 3), 8);
    for (let id = 0; id < 4; id += 1) {
      const seats = rounds.map((fixture) => fixture.seats.indexOf(id));
      expect([0, 1, 2, 3].map((seat) => seats.filter((other) => other === seat).length)).toEqual([2, 2, 2, 2]);
    }
  });

  it('partners everyone with everyone, and swaps sides', () => {
    for (const seed of seeds) {
      const rounds = play(createMatch('volley', seed), 6);
      const partners = rounds.slice(0, 3).map(({ seats }) => seats[seats.indexOf(0) ^ 1]);
      expect([...partners].sort()).toEqual([1, 2, 3]);
      const lefts = rounds.map(({ seats }) => seats.indexOf(0) < 2);
      expect(lefts).toEqual(lefts.map((_, index) => lefts[index % 2]));
      expect(lefts[0]).not.toBe(lefts[1]);
      for (const { seats } of rounds) expect([...seats].sort()).toEqual([0, 1, 2, 3]);
    }
  });
  it('plays bomb tag (fuse) in the enclosed Bounce Box dome and rotates seats evenly', () => {
    const rounds = play(createMatch('fuse', 3), 8);
    for (const { event, arena, twist } of rounds) {
      expect(event).toBe('fuse');
      expect(arena).toBe('dome');
      expect(twist).toBeUndefined();
    }
    for (let id = 0; id < 4; id += 1) {
      const seats = rounds.map((fixture) => fixture.seats.indexOf(id));
      expect([0, 1, 2, 3].map((seat) => seats.filter((other) => other === seat).length)).toEqual([2, 2, 2, 2]);
    }
  });
});

describe('winning', () => {
  it('ends at five points', () => {
    const match = createMatch('dry', 1);
    for (let round = 1; round <= POINTS_TO_WIN; round += 1) {
      expect(match.champion).toBeUndefined();
      expect(award(match, match.next(), [2])).toEqual([2]);
      expect(match.points[2]).toBe(round);
    }
    expect(match.champion).toBe(2);
  });

  it('pays both volley partners, and lets the one ahead win', () => {
    const match = createMatch('volley', 1);
    for (let round = 0; round < 4; round += 1) award(match, match.next(), [0]);
    const fixture = match.next();
    const partner = fixture.seats[fixture.seats.indexOf(0) ^ 1];
    award(match, fixture, [0, partner]);
    expect(match.points[partner]).toBe(1);
    expect(match.champion).toBe(0);
  });

  it('gives nobody a point for a draw', () => {
    const match = createMatch('volley', 1);
    expect(award(match, match.next(), [])).toEqual([]);
    expect(match.points).toEqual([0, 0, 0, 0]);
  });

  function tied(): Match {
    const match = createMatch('volley', 9);
    for (let round = 0; round < POINTS_TO_WIN; round += 1) award(match, match.next(), [1, 3]);
    return match;
  }

  it('settles a tie in a dry decider, where only the tied players count', () => {
    const match = tied();
    expect(match.champion).toBeUndefined();
    const fixture = match.next();
    expect(fixture).toMatchObject({ event: 'dry', decider: [1, 3] });
    const lasted = fixture.seats.map((id) => ({ 0: Infinity, 1: 300, 2: 900, 3: 500 })[id]!);
    expect(match.finish({ winners: [fixture.seats.indexOf(0)], lasted })).toEqual([3]);
    expect(match.points).toEqual([0, 5, 0, 6]);
    expect(match.champion).toBe(3);
  });

  it('awards a +1 bounty bonus point to whoever splashed the crown', () => {
    const match = createMatch('dry', 1);
    const first = match.next();
    expect(award(match, first, [1], 3)).toEqual([1, 3]);
    expect(match.points).toEqual([0, 1, 0, 1]);
    const second = match.next();
    expect(award(match, second, [2], 2)).toEqual([2]);
    expect(match.points).toEqual([0, 1, 2, 1]);
  });

  it('plays another decider when they fall together', () => {
    const match = tied();
    const fixture = match.next();
    match.finish({ winners: [fixture.seats.indexOf(1), fixture.seats.indexOf(3)], lasted: fixture.seats.map((id) => (id % 2 ? Infinity : 5)) });
    expect(match.champion).toBeUndefined();
    expect(match.next().decider).toEqual([1, 3]);
  });
});

it('never keeps score in the playground', () => {
  const match = createMatch('playground', 1);
  expect(award(match, match.next(), [0])).toEqual([]);
  expect(match.points).toEqual([0, 0, 0, 0]);
});

it('plays Layer Cake on its own map only, and keeps it out of everything else', () => {
  expect(play(createMatch('cake', 3), 6).map(({ event, arena }) => `${event} ${arena}`)).toEqual(Array(6).fill('dry cake'));
  for (const mode of ['quick', 'dry'] as const) expect(play(createMatch(mode, 3), 40).some(({ arena }) => arena === 'cake')).toBe(false);
});
