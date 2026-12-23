import { describe, expect, it } from 'vitest';
import { fakeCanvas } from '../render/fakeCanvas';
import { SEAT_LOOKS } from '../render/style';
import { portrait } from './portrait';

const names = (svg: string) => [...svg.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
const uses = (svg: string) => [...svg.matchAll(/url\(#([^)]+)\)/g)].map((match) => match[1]);

describe('portraits', () => {
  fakeCanvas();

  it('never shares a gradient between two pictures on a page, even of the same gummy', () => {
    const drawn = [...SEAT_LOOKS, ...SEAT_LOOKS].map((look) => portrait(look));
    const all = drawn.flatMap(names);
    expect(all.length).toBeGreaterThan(0);
    expect(new Set(all).size).toBe(all.length);
    for (const svg of drawn) for (const use of uses(svg)) expect(names(svg)).toContain(use);
  });
});
