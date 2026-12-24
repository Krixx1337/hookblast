import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound } from '.';
import { ARENAS } from './arenas';
import { block } from './arenas/arena';
import type { Disc } from './boomerangs';
import { room, run } from './fixtures';
import { HEIGHT, ONE_SCREEN, WIDTH } from './types';

/** Three screens of floor, and somebody at either end. */
function wide(size = { width: WIDTH * 3, height: 1620 }) {
  const round = room([vec(300, 606), vec(5000, 606)], [block('solid', 0, 620, WIDTH * 3, 50)], 'playground');
  return Object.assign(round, { size, water: undefined });
}

describe('the size of a map', () => {
  it('is one screen in every mode with rules to win by', () => {
    for (const { id, event } of ARENAS) {
      if (event === 'playground') continue;
      const { size } = createRound({ event, arena: id, seed: 1, difficulty: 'normal', drivers: Array.from({ length: 4 }, () => ({ kind: 'human' as const })) });
      expect(size, id).toEqual({ width: WIDTH, height: HEIGHT });
    }
  });

  it('is how far crates and boomerangs get', () => {
    const left = (size?: typeof ONE_SCREEN) => {
      const round = wide(size);
      round.crates.push({ id: 99, weapon: 'hammer', position: vec(4000, 590), falling: false });
      const disc: Disc = { id: 98, kind: 'boomerang', owner: 0, position: vec(4200, 500), velocity: vec(300, 0), age: 5, charge: 1, turnAt: 60, bounces: 0, struck: [] };
      round.shots.push(disc);
      run(round, 2);
      return { crates: round.crates.length, shots: round.shots.length };
    };
    expect(left()).toEqual({ crates: 1, shots: 1 });
    expect(left(ONE_SCREEN)).toEqual({ crates: 0, shots: 0 });
  });
});
