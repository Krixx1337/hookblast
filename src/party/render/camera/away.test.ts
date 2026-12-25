import type { Vec2 } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { createRound } from '../../sim';
import type { Round } from '../../sim/types';
import { AwayView } from './away';

const DIED = { x: 200, y: 300 };
const SPOT = { x: 900, y: 700 };

function hit(by?: number) {
  const round = createRound({ event: 'dry', arena: 'raft', seed: 1, difficulty: 'normal', drivers: Array.from({ length: 4 }, () => ({ kind: 'human' as const })) });
  Object.assign(round.players[0], { position: DIED, out: { tick: round.tick, place: 4, back: round.tick + 60, spot: SPOT, by } });
  const at = [DIED, { x: 1700, y: 300 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  return { round, at };
}

/** Where it looks, tick by tick. */
function watch(round: Round, at: Vec2[], each: (tick: number) => void = () => {}): Vec2[] {
  const view = new AwayView();
  return Array.from({ length: 61 }, (_, i) => {
    each(i);
    const seen = view.aim(round, 0, seat => at[seat], 0)!;
    round.tick++;
    return seen;
  });
}

/** The furthest it moves in one tick. */
const leap = (path: Vec2[]) => Math.max(...path.slice(1).map(({ x, y }, i) => Math.hypot(x - path[i].x, y - path[i].y)));

it('stays for a moment, goes to whoever did it, and ends where they come back', () => {
  const { round, at } = hit(1);
  const path = watch(round, at);
  expect(path[10]).toEqual(DIED);
  // Near enough to see them well.
  expect(Math.abs(path[37].x - 1700)).toBeLessThanOrEqual(420);
  expect(path[60]).toEqual(SPOT);
  expect(leap(path)).toBeLessThan(110);
});

it('stays put for whoever is on screen anyway, and goes straight back when nobody did it', () => {
  const near = hit(1);
  near.at[1] = { x: 500, y: 350 };
  expect(watch(near.round, near.at)[37]).toEqual(DIED);
  const alone = hit();
  const path = watch(alone.round, alone.at);
  expect(path.every(({ x }, i) => !i || x >= path[i - 1].x)).toBe(true);
  expect(path[60]).toEqual(SPOT);
});

it('stays where whoever did it was hit, also once they are back elsewhere', () => {
  const { round, at } = hit(1);
  const path = watch(round, at, tick => {
    if (tick === 20) round.players[1].out = { tick: round.tick, place: 4, back: round.tick + 10, spot: DIED };
    if (tick === 30) { round.players[1].out = undefined; at[1] = { x: 0, y: 900 }; }
  });
  expect(path[37].x).toBeGreaterThan(1200);
  expect(leap(path)).toBeLessThan(110);
});

it('has nothing to say about whoever is in, or out for good', () => {
  const { round, at } = hit(1);
  round.players[0].out = { tick: round.tick, place: 4 };
  expect(new AwayView().aim(round, 0, seat => at[seat], 0)).toBeUndefined();
  round.players[0].out = undefined;
  expect(new AwayView().aim(round, 0, seat => at[seat], 0)).toBeUndefined();
});
