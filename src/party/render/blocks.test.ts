import { BrowserAdapter, Container, DOMAdapter, Graphics } from 'pixi.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ARENAS, createRound } from '../sim';
import { HEIGHT, WIDTH } from '../sim/types';
import { arenaLook } from './arenas';
import { Blocks } from './blocks';
import { History } from './history';

// Gradients paint themselves on a canvas, which there is none of here.
beforeAll(() => {
  const context = { createLinearGradient: () => ({ addColorStop() {} }), fillRect() {}, translate() {}, rotate() {}, scale() {} };
  DOMAdapter.set({ ...BrowserAdapter, createCanvas: () => ({ getContext: () => context }) as never });
});
afterAll(() => DOMAdapter.set(BrowserAdapter));

const drawings = (view: Container): Graphics[] =>
  view.children.flatMap(child => (child instanceof Graphics ? [child] : drawings(child as Container)));

it.each(ARENAS.map(({ id, event }) => ({ id, event })))('paints every block of $id that is in the arena', ({ id, event }) => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const round = createRound({ event, arena: id, seed, difficulty: 'normal', drivers: [0, 1, 2, 3].map(() => ({ kind: 'human' })) });
    const blocks = new Blocks(round, arenaLook(id));
    const history = new History();
    history.start(round);
    blocks.update(round, history, 1, 0);
    const boxes = drawings(blocks.view).map(g => g.getBounds()).filter(({ width }) => width > 0);
    const missing = round.blocks.filter(({ x, y, width, height }) => {
      const [middleX, middleY] = [x + width / 2, y + height / 2];
      return middleX > 0 && middleX < WIDTH && middleY > 0 && middleY < HEIGHT
        && !boxes.some(box => box.minX <= x + 1 && box.maxX >= x + width - 1 && box.minY <= y + 1 && box.maxY >= y + height - 1);
    });
    expect(missing).toEqual([]);
  }
});
