import { Graphics, type Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { ARENAS, createRound } from '../sim';
import { TILE } from '../sim/tuning';
import type { ArenaId, Block, Round } from '../sim/types';
import { arenaLook } from './arenas';
import { lookIn, type ArenaLook } from './arenas/look';
import { Blocks } from './blocks';
import { fakeCanvas } from './fakeCanvas';
import { HOT } from './floors';
import { History } from './history';
import { chipsOf, isLoad, lookAt, madeOf } from './materials';

fakeCanvas();

const look = arenaLook('playground');
const parts = look.parts!;
const roundOn = (arena: ArenaId) => createRound({ event: 'dry', arena, seed: 1, difficulty: 'normal', drivers: [0, 1, 2, 3].map(() => ({ kind: 'human' })) });
const tile = (col: number, extra: Partial<Block> = {}): Block => ({ id: 1, kind: 'brittle', x: col * TILE, y: 320, width: TILE, height: TILE, broken: false, ...extra });
const partOf = ({ x }: Pick<Block, 'x'>) => parts.filter(({ from }) => from * TILE <= x).length;

const graphics = (view: Container): Graphics[] => view.children.flatMap(child => [...(child instanceof Graphics ? [child] : []), ...graphics(child as Container)]);
/** What is drawn, as far as it can be compared. */
function drawn(round: Round, arena: ArenaLook) {
  const blocks = new Blocks(round, arena);
  const history = new History();
  history.start(round);
  blocks.update(round, history, 1, 0);
  return graphics(blocks.view).flatMap(({ context }) => context.instructions.map(({ action, data }) => {
    const { path, style } = data as { path?: { instructions: unknown }; style?: { color: number; fill?: { colorStops?: unknown } } };
    return JSON.stringify([action, path?.instructions, style?.color, style?.fill?.colorStops]);
  }));
}
const colorsIn = (block: Block) => {
  const round = roundOn('playground');
  round.blocks = [block];
  return drawn(round, look).map(text => JSON.parse(text)[2] as number);
};

const KINDS: [string, Partial<Block>][] = [['plain', {}], ['tough', { tough: true }], ['stem', { stem: 1 }], ['load', { load: 1 }], ['tough load', { load: 1, tough: true }]];

describe.each(parts.map((part, i) => [part.from, part.look, parts[i + 1]?.from ?? 180] as const))('the part from column %i', (from, own, end) => {
  it.each(KINDS)('draws, breaks and sounds the same from its first column to its last: %s', (_, extra) => {
    const wanted = madeOf(tile(0, extra), own);
    for (const col of [from, end - 1]) {
      const block = tile(col, extra);
      expect(madeOf(block, look)).toEqual(wanted);
      expect(colorsIn(block)).toContain(wanted.colors[1].edge);
    }
    if (extra.load) expect(chipsOf(look, tile(from))).toEqual(madeOf(tile(from, { load: 1 }), look).colors[1]);
  });

  it('draws what lasts in its own colours', () => {
    for (const col of [from, end - 1]) expect(colorsIn(tile(col, { kind: 'solid' }))).toContain(own.solid.edge);
  });

  it('has no tile that looks about to fall', () => {
    const channels = (color: number) => [color >> 16, color >> 8 & 255, color & 255];
    for (const [, extra] of KINDS) for (const { main } of madeOf(tile(from, extra), look).colors) {
      const far = channels(main).map((channel, i) => channel - channels(HOT.main)[i]);
      expect(Math.hypot(...far)).toBeGreaterThan(60);
    }
  });
});

it('gives whatever lies outside the map to the nearest part', () => {
  expect(lookAt(look, tile(-1))).toBe(parts[0].look);
  expect(lookAt(look, tile(180))).toBe(parts.at(-1)!.look);
});

it('never turns floor that drifts into something else, nor a load that falls', () => {
  const drift = { raft: 1, at: 0, length: TILE, lap: 6000, past: 0 } as Block['drift'];
  for (const { from } of parts) expect(lookAt(look, tile(from, { drift, velocity: { x: 80, y: 0 } }))).toBe(look);
  const load = tile(110, { load: 1 });
  const before = madeOf(load, look);
  expect(madeOf({ ...load, y: 900, falling: true, velocity: { x: 0, y: 600 } } as Block, look)).toEqual(before);
});

it('keeps every block of the playground inside one part, and what breaks away from the next', () => {
  const { blocks } = roundOn('playground');
  for (const block of blocks) {
    const { x, width, kind } = block;
    if (x < 0 || x >= 180 * TILE) continue;
    expect(partOf({ x: x + width - 1 }), `${kind} at column ${x / TILE}`).toBe(partOf(block));
    // A row joins up with its neighbours.
    if (kind !== 'brittle' || isLoad(block)) continue;
    const next = blocks.filter(other => other.kind !== 'anchor' && other.y < block.y + block.height && block.y < other.y + other.height && (other.x === x + width || other.x + other.width === x));
    expect(next.filter(other => partOf(other) !== partOf(block))).toEqual([]);
  }
});

it.each(ARENAS.filter(({ id }) => !arenaLook(id).parts).map(({ id }) => id))('draws %s the same as one big part', id => {
  const own = arenaLook(id);
  expect(lookAt(own, tile(3))).toBe(own);
  expect(drawn(roundOn(id), { ...own, parts: [{ from: 0, look: own }] })).toEqual(drawn(roundOn(id), own));
});

it('parts change places when the layout is mirrored', () => {
  const size = { width: 180 * TILE, height: 51 * TILE };
  const turned = lookIn({ size, mirrored: true }, look);
  for (let col = 0; col < 180; col++) expect(lookAt(turned, tile(179 - col))).toBe(lookAt(look, tile(col)));
  expect(lookIn({ size }, look)).toBe(look);
});
