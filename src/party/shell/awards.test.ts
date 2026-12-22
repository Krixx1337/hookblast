import { describe, expect, it } from 'vitest';
import type { Player, Round, RoundEvent } from '../sim/types';
import { pickAwards } from './awards';
import { MatchTally } from './tally';

const at = (x: number, y: number) => ({ x, y });

function roundWith(events: RoundEvent[], changes: Partial<Player>[] = [], tick = 100): Round {
  const players = [0, 1, 2, 3].map((seat) => ({ seat, position: at(0, 0), grounded: false, ...changes[seat] }));
  return { tick, players, events } as unknown as Round;
}

/** Seat 0 is contestant 2, and so on. */
const SEATS = [2, 3, 0, 1];

describe('counting', () => {
  it('credits the contestant, not the seat', () => {
    const tally = new MatchTally();
    tally.watch(roundWith([
      { type: 'splash', seat: 1, by: 0, how: 'blast', position: at(0, 0) },
      { type: 'splash', seat: 2, by: 2, how: 'floor', position: at(0, 0) },
      { type: 'splash', seat: 3, how: 'tide', position: at(0, 0) },
    ]), SEATS);
    expect(tally.players.map(({ knockouts }) => knockouts)).toEqual([0, 0, 1, 0]);
    expect(tally.players.map(({ selfSplashes }) => selfSplashes)).toEqual([1, 0, 0, 0]);
    expect(tally.players.map(({ splashes }) => splashes)).toEqual([1, 1, 0, 1]);
  });

  it('gives broken floor to the closest blast', () => {
    const tally = new MatchTally();
    tally.watch(roundWith([
      { type: 'blast', position: at(900, 500), radius: 90, weapon: 'grenade', owner: 0 },
      { type: 'blast', position: at(210, 500), radius: 90, weapon: 'grenade', owner: 1 },
      { type: 'break', blocks: [4, 5, 6], position: at(200, 520) },
    ]), SEATS);
    expect(tally.players.map(({ broken }) => broken)).toEqual([0, 0, 0, 3]);
  });

  it('measures a fling until its victim lands', () => {
    const tally = new MatchTally();
    const victim = (x: number, grounded = false) => [{}, { position: at(x, 0), grounded }];
    tally.watch(roundWith([{ type: 'fling', seat: 0, victim: 1, speed: 900 }], victim(100)), SEATS);
    tally.watch(roundWith([], victim(500)), SEATS);
    tally.watch(roundWith([], victim(520, true)), SEATS);
    tally.watch(roundWith([], victim(1200)), SEATS);
    expect(tally.players[2].longestFling).toBe(420);
  });
});

describe('awards', () => {
  const tallies = (changes: Partial<MatchTally['players'][number]>[]) =>
    new MatchTally().players.map((tally, id) => ({ ...tally, splashes: 5, ...changes[id] }));

  it('goes to whoever did it, and spreads them out', () => {
    const awards = pickAwards(tallies([{ knockouts: 12, broken: 90, grabs: 30 }, { selfSplashes: 3 }, { saves: 4 }, {}]));
    expect(awards.map(({ winner }) => winner).sort()).toEqual([0, 1, 2]);
    expect(awards.find(({ winner }) => winner === 1)?.title).toBe('Own Worst Enemy');
  });

  it('never gives more than four, and skips ties and small feats', () => {
    const busy = { knockouts: 9, broken: 60, saves: 6, grabs: 20, smashes: 9, jumps: 300 };
    expect(pickAwards(tallies([busy, {}, {}, {}])).length).toBe(2);
    expect(pickAwards(tallies([busy, busy, busy, busy]))).toEqual([]);
    expect(pickAwards(tallies([{ knockouts: 1 }, { saves: 1 }]))).toEqual([]);
    const each = [{ knockouts: 9 }, { broken: 60 }, { saves: 6 }, { grabs: 20 }];
    expect(pickAwards(tallies(each))).toHaveLength(4);
  });
});
