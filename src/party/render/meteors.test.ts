import { expect, it } from 'vitest';
import { createRound, step } from '../sim';
import { landingOf } from '../sim/queries';
import { METEOR } from '../sim/tuning';
import type { Meteor } from '../sim/types';
import { History } from './history';

const volcano = (seed: number) => {
  const round = createRound({ event: 'dry', arena: 'volcano', seed, difficulty: 'normal', drivers: [0, 1, 2, 3].map(() => ({ kind: 'human' })) });
  // Nobody falls in and ends it.
  return Object.assign(round, { rules: { ...round.rules, endless: true } });
};

it('marks the spot where each meteor really goes off, on a floor and over open lava', () => {
  const over = new Set<string>();
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const round = volcano(seed);
    round.meteors = [];
    while (round.tick <= round.startsAt + 100) step(round, []);
    const edge = Math.min(...round.blocks.filter(({ kind }) => kind !== 'anchor').map(({ x }) => x));
    for (const x of [edge - 40, 240, 640, 960, 1400]) {
      const meteor: Meteor = { id: 9000 + x, x, y: -40, warn: METEOR.warn };
      round.meteors = [meteor];
      const said = landingOf(round, meteor);
      let blast: number | undefined;
      for (let i = 0; i < 200 && blast === undefined; i++) {
        round.meteors = round.meteors.filter(({ id }) => id === meteor.id);
        step(round, []);
        for (const event of round.events) if (event.type === 'blast' && event.position.x === x) blast = event.position.y;
      }
      expect(Math.abs(blast! - said)).toBeLessThan(1);
      over.add(said === round.water ? 'lava' : 'floor');
    }
  }
  expect([...over].sort()).toEqual(['floor', 'lava']);
});

it('lands lower once the floor under it is gone', () => {
  const round = volcano(1);
  const floor = round.blocks.find(({ kind }) => kind === 'solid')!;
  const at = { x: floor.x + floor.width / 2, y: -40 };
  round.blocks = [floor];
  expect(landingOf({ ...round }, at)).toBe(floor.y);
  expect(landingOf({ ...round, blocks: [] }, at)).toBe(round.water ?? round.size.height);
});

it('blends a falling rock between two steps', () => {
  const round = volcano(1);
  const meteor: Meteor = { id: 9, x: 500, y: 100, warn: 0 };
  round.meteors = [meteor];
  const history = new History();
  history.start(round);
  meteor.y += METEOR.speed;
  history.observe(round);
  expect(history.at('m9', meteor, 0.5, { x: 0, y: 0 }).y).toBe(100 + METEOR.speed / 2);
});
