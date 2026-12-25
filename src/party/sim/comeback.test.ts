import { vec } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { createRound } from '.';
import { only, run, setup } from './fixtures';
import type { State } from './state';

const wide = () => {
  const round = createRound({ ...setup('playground', 'playground', 1, 2), drivers: [{ kind: 'human' }, { kind: 'dummy' }] }) as State;
  run(round, 5);
  return round;
};

it('falling in puts you back close by on a big map', () => {
  for (const x of [880, 1344, 4944]) {
    const round = wide();
    // Straight into the water, in three of its gaps.
    Object.assign(round.players[0], { position: vec(x, round.water! + 5) });
    expect(only(run(round, 1), 'splash')).toHaveLength(1);
    expect(Math.abs(round.players[0].position.x - x)).toBeLessThan(330);
    run(round, 30);
    expect(round.players[0].grounded).toBe(true);
  }
});

it('a dummy left far behind comes to you after a while, but not onto you', () => {
  const round = wide();
  Object.assign(round.players[0], { position: vec(300, 1394) });
  const away = () => Math.abs(round.players[1].position.x - round.players[0].position.x);
  run(round, 120);
  expect(away()).toBeGreaterThan(2000);
  run(round, 90);
  expect(away()).toBeLessThan(1000);
  expect(away()).toBeGreaterThan(100);
});

it('no spring there keeps a dummy bouncing', () => {
  for (const spring of wide().blocks.filter(({ kind }) => kind === 'spring')) {
    for (const at of [0.2, 0.5, 0.8]) {
      const round = wide();
      const x = spring.x + spring.width * at;
      Object.assign(round.players[0], { position: vec(x < 2880 ? 1500 : 4400, 1394) });
      Object.assign(round.players[1], { position: vec(x, spring.y - 20), velocity: vec(0, 0) });
      run(round, 1500);
      expect(only(run(round, 300), 'bounce')).toHaveLength(0);
    }
  }
});

it('a dummy close by stays where it is', () => {
  const round = wide();
  const { x } = round.players[1].position;
  run(round, 400);
  expect(round.players[1].position.x).toBeCloseTo(x);
});
