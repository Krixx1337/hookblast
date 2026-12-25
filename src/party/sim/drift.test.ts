import { describe, expect, it } from 'vitest';
import { createRound, step } from '.';
import { mirror, type Layout } from './arenas/arena';
import { gridOf, on, slab } from './arenas/grid';
import { addArena, check, masher, run, setup } from './fixtures';
import { EVENTS } from './events';
import type { State } from './state';
import { smashBlocks } from './terrain';
import { DRIFT_FADE } from './tuning';
import type { Drift, EventId } from './types';

const SIZE = { cols: 47, rows: 30 };
const { lane } = gridOf(SIZE);
const END = SIZE.cols * 32;
const build = (): Layout => ({
  blocks: [slab(4, 20, 39), ...lane(12, 2, 400, { length: 7, gap: 4 }), ...lane(8, 5, -400, { length: 7, gap: 4 })],
  spawns: [on(8, 20), on(16, 20), on(30, 20), on(38, 20)],
});
const lanes = addArena({ event: 'dry', size: SIZE, water: 900, build }, 'lanes');

const raftsOf = ({ blocks }: Pick<State, 'blocks'>) => {
  const rafts = new Map<number, { left: number; drift: Drift; lefts: number[] }>();
  for (const { x, drift } of blocks) {
    if (!drift) continue;
    const raft = rafts.get(drift.raft) ?? { left: x - drift.at, drift, lefts: [] };
    raft.lefts.push(x - drift.at);
    rafts.set(drift.raft, raft);
  }
  return [...rafts.values()];
};

describe('drifting floor', () => {
  it('goes round on a map of any width, every raft in one piece and only out of sight', () => {
    const round = createRound(setup('dry', lanes)) as State;
    let jumps = 0;
    let before = raftsOf(round);
    for (let tick = 0; tick < 900; tick++) {
      step(round, []);
      const now = raftsOf(round);
      now.forEach(({ left, drift, lefts }, i) => {
        for (const other of lefts) expect(other).toBeCloseTo(left, 6);
        if (Math.abs(left - before[i].left) < 100) return;
        jumps++;
        for (const at of [left, before[i].left]) expect(Math.max(at - END, -at - drift.length)).toBeGreaterThan(DRIFT_FADE - 10);
      });
      before = now;
    }
    expect(jumps).toBeGreaterThan(10);
  });

  it('is the same in a mirror', () => {
    const { blocks } = mirror(build(), SIZE);
    for (const { left, lefts } of raftsOf({ blocks: blocks.map((place, id) => ({ ...place, id, broken: false })) })) {
      for (const other of lefts) expect(other).toBe(left);
    }
  });

  it('comes back whole, and what broke before does not grow back early the next time', () => {
    const round = createRound({ ...setup('dry', lanes), rules: { regrow: 2000 } }) as State;
    const plank = round.blocks.find(({ kind, drift, velocity }) => kind === 'brittle' && drift && velocity!.x > 0)!;
    smashBlocks(round, [plank], { x: plank.x, y: plank.y });
    run(round, 2);
    expect(round.regrow.some(({ block }) => block === plank.id)).toBe(true);
    for (let i = 0; i < 600 && plank.broken; i++) step(round, []);
    expect(plank.broken).toBe(false);
    expect(round.regrow.some(({ block }) => block === plank.id)).toBe(false);
  });

  it.each(Object.keys(EVENTS) as EventId[])('works in %s', event => {
    const round = createRound(setup(event, lanes)) as State;
    const hands = [1, 2, 3, 4].map(masher);
    for (let i = 0; i < 900 && !round.over; i++) {
      step(round, hands.map(hand => hand()));
      check(round);
    }
  });
});
