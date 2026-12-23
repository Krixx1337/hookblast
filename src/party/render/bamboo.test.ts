import { describe, expect, it } from 'vitest';
import type { Block } from '../sim/types';
import { Bamboo, Cuttings, endOf, isBamboo, stalksOf } from './bamboo';
import { fakeCanvas } from './fakeCanvas';
import { History } from './history';
import { dropOf, hungBy } from './timber';

fakeCanvas();

let ids = 0;
const block = (kind: Block['kind'], x: number, y: number, width = 32, height = 32, extra: Partial<Block> = {}): Block => ({ id: ++ids, kind, x, y, width, height, broken: false, ...extra });
/** A board on two stems of three tiles, over a floor. */
const frame = () => {
  const load = block('solid', 100, 100, 200, 32, { load: 1 });
  const stems = [100, 268].flatMap(x => [0, 1, 2].map(i => block('brittle', x, 132 + i * 32, 32, 32, { stem: 1 })));
  const ground = block('solid', 0, 228, 500, 32);
  return { load, stems, ground, blocks: [load, ...stems, ground] };
};

describe('bamboo', () => {
  it('is whatever can be cut in a garden, and stems everywhere, but never stone or a load', () => {
    expect(isBamboo(block('brittle', 0, 0))).toBe(false);
    expect(isBamboo(block('brittle', 0, 0), true)).toBe(true);
    expect(isBamboo(block('brittle', 0, 0, 32, 32, { stem: 1 }))).toBe(true);
    expect(isBamboo(block('solid', 0, 0), true)).toBe(false);
    expect(isBamboo(block('brittle', 0, 0, 32, 32, { load: 1 }), true)).toBe(false);
  });

  it('stands where it is stacked, and lies where it is laid out in a row', () => {
    expect(stalksOf([0, 1, 2].map(i => block('brittle', 0, i * 32)), true).every(({ upright }) => upright)).toBe(true);
    expect(stalksOf([0, 1, 2].map(i => block('brittle', i * 32, 0)), true).some(({ upright }) => upright)).toBe(false);
    expect(stalksOf([block('brittle', 0, 0, 32, 128)], true)[0].upright).toBe(true);
  });

  it('is tied to its load, grows on into its own, and shows a clean cut where a piece is gone', () => {
    const { stems, blocks } = frame();
    const [top, middle, bottom] = stalksOf(blocks);
    expect([endOf(top, top.before), endOf(top, top.after)]).toEqual(['tied', 'joined']);
    expect(endOf(bottom, bottom.after)).toBe('butt');
    stems[1].broken = true;
    expect([endOf(top, top.after), endOf(bottom, bottom.before)]).toEqual(['cut', 'cut']);
    expect(endOf(middle, undefined)).toBe('open');
  });

  it('lets go of a load that came down', () => {
    const { load, blocks } = frame();
    const [top] = stalksOf(blocks);
    load.y += 300;
    expect(endOf(top, top.before)).toBe('cut');
  });

  it('hides broken pieces and swaps only drawings of the ones next to them', () => {
    const { stems, blocks } = frame();
    const bamboo = new Bamboo(blocks);
    const drawings = () => bamboo.view.children.map(child => (child as unknown as { context: unknown }).context);
    bamboo.update(new History(), 1, 0);
    const before = drawings();
    stems[1].broken = true;
    bamboo.update(new History(), 1, 0);
    expect(bamboo.view.children.map(({ visible }) => visible)).toEqual([true, false, true, true, true, true]);
    expect(drawings().map((art, i) => art !== before[i])).toEqual([true, false, true, false, false, false]);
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
  it('say how far they will fall: past their own stems, onto the nearest thing under any part of them', () => {
    const { ground, blocks } = frame();
    expect(dropOf(1, blocks)).toBe(96);
    const step = block('solid', 260, 190);
    expect(dropOf(1, [...blocks, step])).toBe(58);
    ground.broken = true;
    expect(dropOf(1, blocks, 600)).toBe(468);
  });

  it('hang on every stem that still touches them', () => {
    const { load, stems, blocks } = frame();
    expect(hungBy(load, blocks)).toEqual({ left: true, right: true, ties: [16, 184] });
    stems[0].broken = true;
    expect(hungBy(load, blocks).ties).toEqual([184]);
  });
});
