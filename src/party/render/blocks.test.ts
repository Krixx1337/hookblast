import { BrowserAdapter, Container, DOMAdapter, Graphics } from 'pixi.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ARENAS, createRound, step } from '../sim';
import { masher } from '../sim/fixtures';
import type { ArenaId, Block } from '../sim/types';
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
      return middleX > 0 && middleX < round.size.width && middleY > 0 && middleY < round.size.height
        && !boxes.some(box => box.minX <= x + 1 && box.maxX >= x + width - 1 && box.minY <= y + 1 && box.maxY >= y + height - 1);
    });
    expect(missing).toEqual([]);
  }
});

it.each<[string, Partial<Block>, ArenaId?]>([
  ['solid', { kind: 'solid' }], ['a raft', { kind: 'raft' }], ['a bumper', { kind: 'bumper' }], ['a net', { kind: 'net' }],
  ['foam', {}], ['chocolate', { tough: true }], ['cracked chocolate', { tough: true, cracked: true }], ['stone', { kind: 'solid' }, 'grove'],
])('draws %s as big as it is', (_, extra, look = 'cake') => {
  const round = createRound({ event: 'dry', arena: 'cake', seed: 1, difficulty: 'normal', drivers: [0, 1, 2, 3].map(() => ({ kind: 'human' })) });
  const wide = extra.kind ? 160 : 32;
  round.blocks = Array.from({ length: 160 / wide }, (_, i) => ({ id: i + 1, kind: 'brittle', x: 320 + i * wide, y: 640, width: wide, height: 32, broken: false, ...extra }));
  const blocks = new Blocks(round, arenaLook(look));
  const history = new History();
  history.start(round);
  blocks.update(round, history, 1, 0);
  const boxes = drawings(blocks.view).map(g => g.getBounds()).filter(({ width }) => width > 0);
  const [minX, minY] = [Math.min(...boxes.map(box => box.minX)), Math.min(...boxes.map(box => box.minY))];
  const [maxX, maxY] = [Math.max(...boxes.map(box => box.maxX)), Math.max(...boxes.map(box => box.maxY))];
  expect([minX, minY, maxX, maxY].map(Math.round)).toEqual([320, 640, 480, 672]);
});

/** Drawings that can be seen, without what never changes, ropes and the outlines of floor to come. */
const seen = (children: readonly Container[]): Graphics[] => children.flatMap(child => {
  if (!child.visible || child.alpha < 0.99) return [];
  return child instanceof Graphics ? [child] : seen(child.children as Container[]);
});

it.each(ARENAS.map(({ id }) => id))('shows what is solid on %s, and nothing that is not, all round long', id => {
  const round = createRound({ event: 'dry', arena: id, seed: 3, difficulty: 'normal', rules: { regrow: 90 }, drivers: [0, 1, 2, 3].map(() => ({ kind: 'human' })) });
  const blocks = new Blocks(round, arenaLook(id));
  const history = new History();
  history.start(round);
  const hands = [1, 2, 3, 4].map(masher);
  while (!round.over && round.tick < 1500) {
    step(round, hands.map(hand => hand()));
    history.observe(round);
    if (round.tick % 25) continue;
    blocks.update(round, history, 1, 1 / 60);
    const boxes = seen(blocks.view.children.filter(child => !(child instanceof Graphics))).map(g => g.getBounds());
    // Shaking floor is a few pixels off.
    const drawn = ({ x, y, width, height }: Block) => boxes.some(box => box.minX <= x + 6 && box.maxX >= x + width - 6 && box.minY <= y + 6 && box.maxY >= y + height - 6);
    const { width: end, height: bottom } = round.size;
    const whole = round.blocks.filter(({ broken }) => !broken);
    const over = (a: Block, b: Block) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    for (const block of round.blocks) {
      const { x, y, width, height, kind, broken, velocity } = block;
      if (x + width <= 0 || x >= end || y + height <= 0 || y >= bottom || kind === 'solid' && !velocity) continue;
      if (!broken) expect(drawn(block), `${kind} ${block.id} at ${x},${y}, tick ${round.tick}`).toBe(true);
      else if (!whole.some(other => over(other, block))) expect(drawn(block), `broken ${block.id}, tick ${round.tick}`).toBe(false);
    }
  }
}, 20_000);
