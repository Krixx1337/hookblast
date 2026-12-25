import type { Graphics, GraphicsContext } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { Block } from '../sim/types';
import type { BrittleSkin } from './arenas/look';
import { Bamboo, Cuttings, endOf, stalksOf } from './bamboo';
import { fakeCanvas } from './fakeCanvas';
import { HOT } from './floors';
import { History } from './history';
import { isBamboo } from './materials';
import { hungBy, undersides } from './timber';

fakeCanvas();

let ids = 0;
const block = (kind: Block['kind'], x: number, y: number, width = 32, height = 32, extra: Partial<Block> = {}): Block => ({ id: ++ids, kind, x, y, width, height, broken: false, ...extra });
const canesOf = (blocks: readonly Block[], brittleSkin: BrittleSkin) => new Set(blocks.filter(one => isBamboo(one, { brittleSkin })));
const stalks = (blocks: readonly Block[], skin: BrittleSkin = 'bamboo') => stalksOf(blocks, canesOf(blocks, skin));
/** A board on two stems of three tiles, over a floor. */
const frame = () => {
  const load = block('solid', 100, 100, 200, 32, { load: 1 });
  const stems = [100, 268].flatMap(x => [0, 1, 2].map(i => block('brittle', x, 132 + i * 32, 32, 32, { stem: 1 })));
  const ground = block('solid', 0, 228, 500, 32);
  return { load, stems, ground, blocks: [load, ...stems, ground] };
};

describe('bamboo', () => {
  it('is whatever can be cut where that is the skin, and stems everywhere, but never stone or a load', () => {
    expect(isBamboo(block('brittle', 0, 0), { brittleSkin: 'foam' })).toBe(false);
    expect(isBamboo(block('brittle', 0, 0), { brittleSkin: 'bamboo' })).toBe(true);
    expect(isBamboo(block('brittle', 0, 0, 32, 32, { stem: 1 }), { brittleSkin: 'foam' })).toBe(true);
    expect(isBamboo(block('solid', 0, 0), { brittleSkin: 'bamboo' })).toBe(false);
    expect(isBamboo(block('brittle', 0, 0, 32, 32, { load: 1 }), { brittleSkin: 'bamboo' })).toBe(false);
  });

  it('stands where it is stacked, and lies where it is laid out in a row', () => {
    expect(stalks([0, 1, 2].map(i => block('brittle', 0, i * 32))).every(({ upright }) => upright)).toBe(true);
    expect(stalks([0, 1, 2].map(i => block('brittle', i * 32, 0))).some(({ upright }) => upright)).toBe(false);
    expect(stalks([block('brittle', 0, 0, 32, 128)])[0].upright).toBe(true);
  });

  it('is tied to its load, grows on into its own, and shows a clean cut where a piece is gone', () => {
    const { stems, blocks } = frame();
    const canes = canesOf(blocks, 'foam');
    const [top, middle, bottom] = stalksOf(blocks, canes);
    expect([endOf(top, top.before, canes), endOf(top, top.after, canes)]).toEqual(['tied', 'joined']);
    expect(endOf(bottom, bottom.after, canes)).toBe('butt');
    stems[1].broken = true;
    expect([endOf(top, top.after, canes), endOf(bottom, bottom.before, canes)]).toEqual(['cut', 'cut']);
    expect(endOf(middle, undefined, canes)).toBe('open');
  });

  it('lets go of a load that came down', () => {
    const { load, blocks } = frame();
    const canes = canesOf(blocks, 'foam');
    const [top] = stalksOf(blocks, canes);
    load.y += 300;
    expect(endOf(top, top.before, canes)).toBe('cut');
  });

  it('hides broken pieces and swaps only drawings of the ones next to them', () => {
    const { stems, blocks } = frame();
    const bamboo = new Bamboo(blocks, 1920, canesOf(blocks, 'foam'));
    const drawings = () => bamboo.view.children.map(child => (child as unknown as { context: unknown }).context);
    bamboo.update(new History(), 1, 0);
    const before = drawings();
    stems[1].broken = true;
    bamboo.update(new History(), 1, 0);
    expect(bamboo.view.children.map(({ visible }) => visible)).toEqual([true, false, true, true, true, true]);
    expect(drawings().map((art, i) => art !== before[i])).toEqual([true, false, true, false, false, false]);
  });

  it('turns hot while it is about to fall, and back when it is mended', () => {
    const tiles = [false, true].map(tough => block('brittle', tough ? 64 : 0, 0, 32, 32, { tough }));
    const bamboo = new Bamboo(tiles, 1920, canesOf(tiles, 'bamboo'));
    const drawn = (crumbleAt?: number) => {
      for (const tile of tiles) tile.crumbleAt = crumbleAt;
      bamboo.update(new History(), 1, 0);
      return bamboo.view.children.map(child => (child as Graphics).context);
    };
    const colors = ({ instructions }: GraphicsContext) => instructions.map(({ data }) => (data as { style: { color?: number } }).style?.color);
    const cold = drawn();
    for (const art of cold) expect(colors(art)).not.toContain(HOT.main);
    for (const art of drawn(90)) expect(colors(art)).toContain(HOT.main);
    expect(drawn()).toEqual(cold);
  });

  it('drops cuttings that go away, and never too many', () => {
    const cuttings = new Cuttings();
    for (let i = 0; i < 100; i++) cuttings.add(block('brittle', 0, 0), true, 1);
    expect(cuttings.count).toBeLessThanOrEqual(36);
    for (let i = 0; i < 70; i++) cuttings.advance(1 / 60);
    expect(cuttings.count).toBe(0);
  });
});

describe('loads', () => {
  it('warn along their whole underside, once per piece side by side', () => {
    const { load, blocks } = frame();
    const beside = block('brittle', 300, 100, 32, 32, { load: 1 });
    const hanging = block('brittle', 140, 132, 32, 32, { load: 1 });
    expect(undersides({ blocks: [...blocks, beside], tick: 5 })).toEqual([]);
    load.creaksUntil = beside.creaksUntil = hanging.creaksUntil = 30;
    expect(undersides({ blocks: [...blocks, beside], tick: 5 })).toEqual([{ x: 100, width: 232, y: 132, load: 1, falling: false }]);
    expect(undersides({ blocks: [...blocks, beside], tick: 30 })).toEqual([]);
    // What hangs lower takes the warning over, there only.
    expect(undersides({ blocks: [load, hanging], tick: 5 }).map(({ x, width, y }) => [x, width, y])).toEqual([[100, 40, 132], [172, 128, 132], [140, 32, 164]]);
  });

  it('hang on every stem that still touches them', () => {
    const { load, stems, blocks } = frame();
    expect(hungBy(load, blocks)).toMatchObject({ left: true, right: true, ties: [16, 184] });
    stems[0].broken = true;
    expect(hungBy(load, blocks).ties).toEqual([184]);
  });
});
