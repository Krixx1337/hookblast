import { describe, expect, it } from 'vitest';
import { ARENAS, createRound } from '../sim';
import { createMatch, FAMILY, MODES, outcomeOf, POINTS_TO_WIN, targetFor, type Fixture, type Match, type Turns } from './match';
import type { VariantMode } from './variants';
import { lineUp, random } from './random';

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
  const nameOf = ({ mix, event }: Fixture): VariantMode => (mix ?? event) as VariantMode;
  const ALL = [...MODES].sort();
  const all = ALL.length;

  it('plays every mode before any comes back, and never two of a kind in a row', () => {
    expect(all).toBe(19);
    const openers = new Set<string>();
    for (const seed of seeds) {
      const rounds = play(createMatch('quick', seed), 4 * all);
      openers.add(nameOf(rounds[0]));
      for (let turn = 0; turn < 4 * all; turn += all) expect(rounds.slice(turn, turn + all).map(nameOf).sort()).toEqual(ALL);
      const kinds = rounds.map((fixture) => FAMILY[nameOf(fixture)]);
      expect(kinds.some((kind, i) => kind === kinds[i + 1])).toBe(false);
    }
    expect(openers.size).toBeGreaterThan(5);
  });

  it('carries on in the next match with what the last one left, also after a reload', () => {
    for (const seed of seeds) {
      const turns: Turns = {};
      const first = play(createMatch('quick', seed, undefined, turns), 5);
      const second = play(createMatch('quick', seed, undefined, JSON.parse(JSON.stringify(turns))), 2 * all - 5);
      const names = [...first, ...second].map(nameOf);
      expect(names.slice(0, all).sort()).toEqual(ALL);
      expect(names.slice(all).sort()).toEqual(ALL);
    }
  });

  it('gets over saved modes and maps that are gone', () => {
    const rounds = play(createMatch('quick', 3, undefined, { quick: ['gone', 'dry', 'paint'], dry: ['nowhere'] }), 2);
    expect(rounds.map(nameOf)).toEqual(['dry', 'paint']);
  });

  it('keeps recipe rules when mixing is disabled', () => {
    const rounds = seeds.flatMap((seed) => play(createMatch('quick', seed, undefined, {}, false), 24));
    for (const { mix, arena, rules, twist, variant } of rounds) {
      expect(twist).toBeUndefined();
      expect(variant).toBeUndefined();
      if (!mix) expect(rules).toBeUndefined();
      if (mix === 'boomerang') {
        expect(['grove', 'pagoda']).toContain(arena);
        expect(rules?.strike).toBe('out');
      }
      if (mix === 'cake') expect(['cake', 'cupcakes']).toContain(arena);
      if (mix === 'splash') expect(rules).toMatchObject({ goal: { counts: 'splashes' }, deadly: false });
      if (mix === 'paint') expect(rules).toEqual({ strike: 'out', away: 60 });
      if (mix === 'bonk') expect(rules).toMatchObject({ loadout: [{ weapon: 'hammer', mod: 'freeze' }] });
      if (mix === 'joust') expect(['towers', 'bumper', 'swing', 'raft', 'factory']).toContain(arena);
      if (mix === 'ricochet') expect(['range', 'prism', 'bumper']).toContain(arena);
      if (mix === 'moon') expect(['towers', 'swing', 'geyser', 'volcano']).toContain(arena);
      if (mix === 'duos') expect(['raft', 'towers', 'bumper', 'icebox', 'factory']).toContain(arena);
      if (mix === 'mayhem') expect(['raft', 'bumper', 'geyser', 'volcano', 'river', 'factory']).toContain(arena);
      if (mix === 'meteor') expect(arena).toBe('volcano');
      if (mix === 'kicker') expect(['moonpool', 'towers', 'swing', 'raft', 'factory']).toContain(arena);
      if (mix === 'vortex') expect(['raft', 'bumper', 'geyser', 'icebox', 'moonpool']).toContain(arena);
      if (mix === 'blocker') {
        expect(['blocker', 'lanterns', 'coldstore']).toContain(arena);
        expect(rules).toMatchObject({ loadout: ['hammer'], endless: true, crates: false, freeze: { hold: true, ticks: 180, safe: 60 } });
      }
    }
  });

  it('deals one variant each round after the opener, including recipes and ball games', () => {
    for (const seed of seeds) {
      const rounds = play(createMatch('quick', seed), 24);
      expect(rounds[0].twist).toBeUndefined();
      expect(rounds[0].variant).toBeUndefined();
      for (const { event, rules, twist, variant } of rounds.slice(1)) {
        expect(variant).toEqual({ name: expect.any(String), line: expect.any(String) });
        if (twist) expect([event, twist, variant?.name]).toEqual(['dry', 'bounty', 'Bounty']);
        else expect(rules).toBeDefined();
      }
    }
  });

  it('never repeats a dry arena before seeing the others', () => {
    for (const seed of seeds) {
      const arenas = play(createMatch('quick', seed), 8 * all).filter(({ event, mix }) => event === 'dry' && !mix).map(({ arena }) => arena);
      arenas.slice(1).forEach((arena, index) => expect(arena).not.toBe(arenas[index]));
      expect(new Set(arenas).size).toBe(8);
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

  it('uses the same modes, maps, seeds and seats whether mixing is enabled or not', () => {
    const fixtures = (vary: boolean) => play(createMatch('quick', 5, undefined, {}, vary), 24)
      .map(({ event, mix, arena, seed, seats, rules }) => ({ event, mix, arena, seed, seats, pairs: !!rules?.teams }));
    const plain = fixtures(false);
    // A card that makes pairs seats them its own way, and moves nothing else.
    expect(fixtures(true)).toEqual(fixtures(true).map(({ pairs, seats }, i) => ({ ...plain[i], pairs, seats: pairs ? seats : plain[i].seats })));
  });
});

describe('seating', () => {
  it('gives everyone every dry seat equally often', () => {
    const rounds = play(createMatch('dry', 3, undefined, {}, false), 8);
    for (let id = 0; id < 4; id += 1) {
      const seats = rounds.map((fixture) => fixture.seats.indexOf(id));
      expect([0, 1, 2, 3].map((seat) => seats.filter((other) => other === seat).length)).toEqual([2, 2, 2, 2]);
    }
  });

  it('partners everyone with everyone where a card makes pairs, too', () => {
    const rounds = play(createMatch('dry', 3), 60).filter(({ rules }) => rules?.teams).slice(0, 3);
    expect(rounds).toHaveLength(3);
    const partners = rounds.map(({ seats }) => seats[seats.indexOf(0) ^ 1]);
    expect(partners.sort()).toEqual([1, 2, 3]);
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
  it('plays Bomb Tag on its maps by turns and rotates seats evenly', () => {
    const rounds = play(createMatch('fuse', 3), 8);
    expect(new Set(rounds.map(({ arena }) => arena)).size).toBe(7);
    for (const { event, arena, twist } of rounds) {
      expect(event).toBe('fuse');
      expect(['ratrace', 'bumper', 'swing', 'towers', 'grove', 'pagoda', 'factory']).toContain(arena);
      expect(twist).toBeUndefined();
    }
    for (let id = 0; id < 4; id += 1) {
      const seats = rounds.map((fixture) => fixture.seats.indexOf(id));
      expect([0, 1, 2, 3].map((seat) => seats.filter((other) => other === seat).length)).toEqual([2, 2, 2, 2]);
    }
  });
});

describe('winning', () => {
  it('ends at four points', () => {
    const match = createMatch('dry', 1);
    for (let round = 1; round <= POINTS_TO_WIN; round += 1) {
      expect(match.champion).toBeUndefined();
      expect(award(match, match.next(), [2])).toEqual([2]);
      expect(match.points[2]).toBe(round);
    }
    expect(match.champion).toBe(2);
  });

  it('is shorter the first time somebody plays alone', () => {
    expect(targetFor(1, 0)).toBe(3);
    expect(targetFor(1, 1)).toBe(4);
    for (const people of [2, 3, 4]) expect(targetFor(people, 0)).toBe(4);
    const match = createMatch('dry', 1, undefined, {}, true, targetFor(1, 0));
    for (let round = 0; round < 3; round += 1) {
      expect(match.champion).toBeUndefined();
      award(match, match.next(), [2]);
    }
    expect(match.champion).toBe(2);
  });

  it('goes to a decider from a tie at three in that first match', () => {
    const match = createMatch('volley', 9, undefined, {}, true, targetFor(1, 0));
    for (let round = 0; round < 3; round += 1) award(match, match.next(), [1, 3]);
    expect(match.champion).toBeUndefined();
    expect(match.next()).toMatchObject({ event: 'dry', decider: [1, 3] });
  });

  it('pays both volley partners, and lets the one ahead win', () => {
    const match = createMatch('volley', 1);
    for (let round = 1; round < POINTS_TO_WIN; round += 1) award(match, match.next(), [0]);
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

  it('settles a tie in a plain dry decider, where only the tied players count', () => {
    const match = tied();
    expect(match.champion).toBeUndefined();
    const fixture = match.next();
    expect(fixture).toMatchObject({ event: 'dry', decider: [1, 3] });
    expect(fixture.variant).toBeUndefined();
    expect(fixture.rules).toBeUndefined();
    expect(fixture.twist).toBeUndefined();
    const lasted = fixture.seats.map((id) => ({ 0: Infinity, 1: 300, 2: 900, 3: 500 })[id]!);
    expect(match.finish({ winners: [fixture.seats.indexOf(0)], lasted })).toEqual([3]);
    expect(match.points).toEqual([0, 4, 0, 5]);
    expect(match.champion).toBe(3);
  });

  it('keeps the recipe in a plain recipe decider and leaves its variant deck alone', () => {
    const turns: Turns = {};
    const match = createMatch('bonk', 9, undefined, turns);
    const opening = match.next();
    award(match, opening, [1, 3]);
    for (let round = 1; round < POINTS_TO_WIN; round += 1) award(match, match.next(), [1, 3]);
    const waiting = [...turns['variant:bonk']!];
    const fixture = match.next();
    expect(fixture).toMatchObject({ event: 'dry', mix: 'bonk', decider: [1, 3], rules: opening.rules });
    expect(fixture.variant).toBeUndefined();
    expect(turns['variant:bonk']).toEqual(waiting);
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

describe('the order of things', () => {
  const alike = (a: string, b: string) => a[0] === b[0];
  const clashes = (row: readonly string[]) => row.filter((entry, i) => i > 0 && alike(row[i - 1], entry)).length;

  it('keeps two of a kind apart where it can', () => {
    for (const seed of seeds) {
      const order = lineUp(['d0'], ['d1', 'd2', 'd3', 'd4', 'a', 'b', 'c', 'e', 'f'], random(seed), alike);
      expect(clashes(['d0', ...order])).toBe(0);
    }
  });

  it('still comes up with one when there is too much of a kind', () => {
    const all = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'a', 'b'];
    const order = lineUp(['d0'], all, random(1), alike);
    expect([...order].sort()).toEqual([...all].sort());
    expect(clashes(['d0', ...order])).toBeLessThan(6);
    expect(lineUp(['only'], ['only'], random(1), alike)).toEqual(['only']);
  });
});

it('never keeps score in the playground', () => {
  const match = createMatch('playground', 1);
  expect(award(match, match.next(), [0])).toEqual([]);
  expect(match.points).toEqual([0, 0, 0, 0]);
  expect(match.next().variant).toBeUndefined();
});

it('plays Layer Cake on its own maps only, and nowhere else', () => {
  const rounds = play(createMatch('cake', 3), 6);
  for (const { event, arena } of rounds) {
    expect(event).toBe('dry');
    expect(['cake', 'cupcakes']).toContain(arena);
  }
  expect(new Set(rounds.map(({ arena }) => arena))).toEqual(new Set(['cake', 'cupcakes']));
  for (const mode of ['quick', 'dry'] as const) expect(play(createMatch(mode, 3), 40).some(({ arena, mix }) => (arena === 'cake' || arena === 'cupcakes') && !mix)).toBe(false);
});

it('throws instead of popping in the icy rounds of Paint Fight, or nobody would freeze', () => {
  const rounds = play(createMatch('paint', 3), 15);
  expect(rounds[0]).toMatchObject({ event: 'paint', arena: 'canvas', rules: { strike: 'out' } });
  for (const { rules, variant } of rounds) expect(rules?.strike, variant?.name).toBe(['Ice', 'Ice Rain'].includes(variant?.name ?? '') ? 'throw' : 'out');
});

it('has a real map for every mode, also for mixes that name none', () => {
  for (const mode of MODES) {
    const match = createMatch(mode, 3);
    for (let i = 0; i < 12; i++) expect(ARENAS.map(({ id }) => id), mode).toContain(match.next().arena);
  }
});

it('settles a tie in Splash Count by splashes, as nobody goes out', () => {
  const { rules } = createMatch('splash', 3).next();
  const round = createRound({ event: 'dry', arena: 'raft', seed: 1, difficulty: 'normal', drivers: Array.from({ length: 4 }, () => ({ kind: 'human' as const })), rules });
  Object.assign(round, { splashes: [4, 2, 3, 0], winners: [0], over: true });
  const { lasted } = outcomeOf(round);
  expect([0, 1, 2, 3].sort((a, b) => lasted[b] - lasted[a])).toEqual([0, 2, 1, 3]);
});
