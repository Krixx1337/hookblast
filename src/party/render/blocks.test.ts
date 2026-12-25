import { BrowserAdapter, Container, DOMAdapter, Graphics } from 'pixi.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ARENAS, createRound, step } from '../sim';
import { masher } from '../sim/fixtures';
import type { ArenaId, Block } from '../sim/types';
import { arenaLook } from './arenas';
import type { ArenaLook, BrittleSkin, LoadSkin, SolidSkin } from './arenas/look';
import { Blocks } from './blocks';
import { History } from './history';
import { madeOf } from './materials';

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

/** Every name once, or it doesn't compile. */
const names = <T extends string>(all: Record<T, 0>) => Object.keys(all) as T[];
const SOLID = names<SolidSkin>({ vinyl: 0, stone: 0, wood: 0, ice: 0, metal: 0, basalt: 0, marble: 0, turf: 0 });
const BRITTLE = names<BrittleSkin>({ foam: 0, bamboo: 0, pastry: 0, crate: 0, crystal: 0, crust: 0 });
const LOADS = names<LoadSkin>({ logs: 0, bell: 0 });

/** Two rows of five tiles, as one drawing sees them. */
function slabOf(look: Partial<ArenaLook>, extra: Partial<Block>) {
  const round = createRound({ event: 'dry', arena: 'cake', seed: 1, difficulty: 'normal', drivers: [0, 1, 2, 3].map(() => ({ kind: 'human' })) });
  round.blocks = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, kind: 'brittle', x: 320 + i % 5 * 32, y: 640 + Math.floor(i / 5) * 32, width: 32, height: 32, broken: false, ...extra }));
  const blocks = new Blocks(round, { ...arenaLook('cake'), ...look });
  const history = new History();
  history.start(round);
  blocks.update(round, history, 1, 0);
  return drawings(blocks.view).filter(g => g.getBounds().width > 0);
}

it.each<[string, Partial<ArenaLook>, Partial<Block>, number?]>([
  ...SOLID.map(solidSkin => [solidSkin, { solidSkin }, { kind: 'solid' }] as [string, Partial<ArenaLook>, Partial<Block>]),
  ['stone without moss', { solidSkin: 'stone', moss: false }, { kind: 'solid' }], ['stone with snow', { solidSkin: 'stone', moss: 0xffffff }, { kind: 'solid' }],
  ...BRITTLE.flatMap(brittleSkin => [{}, { tough: true }, { tough: true, cracked: true }].map(extra =>
    // The joints of bamboo stick out a little.
    [`${brittleSkin} ${Object.keys(extra).join(' ')}`, { brittleSkin }, extra, brittleSkin === 'bamboo' ? 5 : 0.5] as [string, Partial<ArenaLook>, Partial<Block>, number])),
  // So does the rope round a load.
  ...LOADS.flatMap(loadSkin => [{}, { tough: true }].map(extra => [`${loadSkin} ${Object.keys(extra).join()}`, { loadSkin }, { ...extra, load: 1 }, 5] as [string, Partial<ArenaLook>, Partial<Block>, number])),
])('draws %s inside its tiles, without a gap', (_, look, extra, spare = 0.5) => {
  const drawn = slabOf(look, extra);
  const boxes = drawn.map(g => g.getBounds());
  expect(Math.min(...boxes.map(box => box.minX))).toBeGreaterThanOrEqual(320 - spare);
  expect(Math.min(...boxes.map(box => box.minY))).toBeGreaterThanOrEqual(640 - spare);
  expect(Math.max(...boxes.map(box => box.maxX))).toBeLessThanOrEqual(480 + spare);
  expect(Math.max(...boxes.map(box => box.maxY))).toBeLessThanOrEqual(704 + spare);
  // Canes are round, with air between them, and the corners of anything else are too.
  if (look.brittleSkin === 'bamboo') return;
  for (let x = 320; x <= 480; x += 8) {
    for (let y = 640; y <= 704; y += 8) {
      if ((x < 336 || x > 464) && (y < 656 || y > 688)) continue;
      const at = { x: Math.min(479, Math.max(321, x)), y: Math.min(703, Math.max(641, y)) };
      expect(drawn.some(g => g.context.containsPoint(g.toLocal(at) as never)), `${at.x}, ${at.y}`).toBe(true);
    }
  }
});

/** Somewhere on the map. */
const TILE_AT = { kind: 'brittle', x: 320, width: 32 } as const;

/** How bright a colour looks, 0 to 255. */
const glow = (color: number) => 0.3 * (color >> 16 & 255) + 0.59 * (color >> 8 & 255) + 0.11 * (color & 255);

it.each(ARENAS.flatMap(({ id }) => (arenaLook(id).parts ?? [{ from: 0 }]).map(({ from }) => [id, from] as const)))('makes tough floor and loads on %s from column %i darker than plain ones', (id, from) => {
  for (const extra of [{}, { stem: 1 }, { load: 1 }]) {
    const [plain, tough] = [false, true].map(tough => madeOf({ ...TILE_AT, x: from * 32, tough, ...extra }, arenaLook(id)).colors[1]);
    expect(glow(tough.main)).toBeLessThan(glow(plain.main) - 20);
  }
});

it('draws every tile in the colour its pieces fly off in', () => {
  for (const brittleSkin of BRITTLE) for (const loadSkin of LOADS) for (const tough of [false, true]) for (const extra of [{}, { stem: 1 }, { load: 1 }]) {
    const look = { ...arenaLook('cake'), brittleSkin, loadSkin };
    const { colors: [, { edge }] } = madeOf({ ...TILE_AT, tough, ...extra }, look);
    const used = slabOf(look, { tough, ...extra }).flatMap(g => g.context.instructions.map(({ data }) => (data as { style: { color?: number } }).style?.color));
    expect(used, `${brittleSkin} ${loadSkin} ${tough} ${JSON.stringify(extra)}`).toContain(edge);
  }
});

it('lets a map choose its own tough colour, but never for bamboo or a load', () => {
  const mine = { light: 1, main: 2, dark: 3, edge: 4 };
  const look = { ...arenaLook('cake'), tough: mine };
  expect(madeOf({ ...TILE_AT, tough: true }, look).colors).toEqual([mine, mine]);
  expect(madeOf(TILE_AT, look).colors).toBe(look.brittle);
  for (const extra of [{ stem: 1 }, { load: 1 }]) expect(madeOf({ ...TILE_AT, tough: true, ...extra }, look).colors).not.toContain(mine);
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

it.each(LOADS)('draws a load of %s again only for what broke next to it or held it', loadSkin => {
  const round = createRound({ event: 'dry', arena: 'cake', seed: 1, difficulty: 'normal', drivers: [0, 1, 2, 3].map(() => ({ kind: 'human' })) });
  const tile = (id: number, x: number, y: number, extra: Partial<Block>): Block => ({ id, kind: 'brittle', x: 320 + x * 32, y: 320 + y * 32, width: 32, height: 32, broken: false, ...extra });
  // Five in a row on two stems, another load on its own stem, and some floor.
  round.blocks = [
    ...[0, 1, 2, 3, 4].map(x => tile(x, x, 0, { load: 1 })), tile(5, 0, 1, { stem: 1 }), tile(6, 4, 1, { stem: 1 }),
    tile(7, 10, 0, { load: 2 }), tile(8, 10, 1, { stem: 2 }), tile(9, 15, 0, {}),
  ];
  const blocks = new Blocks(round, { ...arenaLook('cake'), loadSkin });
  const history = new History();
  history.start(round);
  const roots = () => [0, 1, 2, 3, 4, 7].map(id => blocks['views'].get(id)?.root);
  /** Which loads are drawn again once this is so. */
  const redrawn = (change: () => void) => {
    const before = roots();
    change();
    blocks.update(round, history, 1, 1 / 60);
    return [0, 1, 2, 3, 4, 7].filter((_, i) => roots()[i] !== before[i]);
  };
  redrawn(() => {});
  expect(redrawn(() => { round.blocks[9].broken = true; })).toEqual([]);
  expect(redrawn(() => { round.blocks[5].broken = true; })).toEqual([0]);
  expect(redrawn(() => { round.blocks[2].broken = true; })).toEqual([1, 3]);
  expect(blocks['views'].get(2)!.root.visible).toBe(false);
  // One goes as another comes back.
  expect(redrawn(() => { round.blocks[5].broken = false; round.blocks[6].broken = true; })).toEqual([0, 4]);
  expect(redrawn(() => { round.blocks[4].cracked = true; })).toEqual([4]);
  expect(redrawn(() => { round.blocks[8].broken = true; })).toEqual([7]);
  expect(redrawn(() => { round.blocks[7].falling = true; })).toEqual([]);
  expect(redrawn(() => { round.blocks[2].broken = false; })).toEqual([1, 3]);
  expect(blocks['views'].get(2)!.root.visible).toBe(true);
});
