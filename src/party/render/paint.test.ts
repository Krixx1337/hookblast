import { expect, it } from 'vitest';
import { createRound } from '../sim';
import { setup } from '../sim/fixtures';
import { PaintView } from './paint';
import { SEAT_LOOKS } from './style';

it('redraws a tile only when it or a neighbour changes hands, and shares drawings', () => {
  const round = createRound(setup('paint', 'canvas'));
  const { edges } = round.paint!;
  const view = new PaintView(round, SEAT_LOOKS);
  const arts = view.view.children as unknown as { visible: boolean; context: unknown }[];
  const floor = edges.flatMap(({ side, y }, i) => (side === 0 && y === 31 * 32 ? [i] : []));
  expect(floor).toHaveLength(58);
  view.update(round, 0.016);
  expect(arts.some(({ visible }) => visible)).toBe(false);

  for (const i of floor.slice(0, 20)) edges[i].owner = 0;
  view.update(round, 0.016);
  expect(arts.filter(({ visible }) => visible)).toHaveLength(20);
  const before = arts.map(({ context }) => context);
  // Tiles in the middle of a stretch look alike every third one.
  expect(before[floor[4]]).toBe(before[floor[7]]);

  edges[floor[10]].owner = 1;
  view.update(round, 0.016);
  const redrawn = arts.flatMap(({ context }, i) => (context === before[i] ? [] : [i]));
  expect(redrawn.sort((a, b) => a - b)).toEqual([floor[9], floor[10], floor[11]].sort((a, b) => a - b));
  view.destroy();
});
