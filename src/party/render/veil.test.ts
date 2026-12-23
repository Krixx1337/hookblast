import type { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { createRound } from '../sim';
import { setup } from '../sim/fixtures';
import { Veil } from './veil';

it('fills the gap above the net, and bends when the ball flies through', () => {
  const round = createRound(setup('volley', 'court', 1));
  const veil = new Veil(round);
  const width = () => {
    veil.update(round, seat => round.players[seat].position, 0, 1e-6);
    return (veil.view.children[0] as Graphics).context.bounds;
  };
  const { minY, maxX, maxY } = width();
  const net = round.blocks.find(({ kind }) => kind === 'net')!;
  expect(minY).toBeLessThan(0);
  expect(maxY).toBeGreaterThan(net.y - 8);
  round.events = [];
  for (const x of [900, 1000]) {
    round.ball!.position = { x, y: 300 };
    veil.observe(round);
  }
  expect(width().maxX).toBeGreaterThan(maxX + 10);
});
