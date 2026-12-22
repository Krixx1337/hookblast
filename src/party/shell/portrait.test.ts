import { BrowserAdapter, DOMAdapter } from 'pixi.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SEAT_LOOKS } from '../render/style';
import { portrait } from './portrait';

const names = (svg: string) => [...svg.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
const uses = (svg: string) => [...svg.matchAll(/url\(#([^)]+)\)/g)].map((match) => match[1]);

describe('portraits', () => {
  // Gradients paint themselves on a canvas, which there is none of here. The exported picture doesn't use it.
  beforeAll(() => {
    const context = { createLinearGradient: () => ({ addColorStop() {} }), fillRect() {}, translate() {}, rotate() {}, scale() {} };
    const canvas = { width: 0, height: 0, getContext: () => context };
    DOMAdapter.set({ ...BrowserAdapter, createCanvas: () => canvas as unknown as HTMLCanvasElement });
  });
  afterAll(() => DOMAdapter.set(BrowserAdapter));

  it('never shares a gradient between two pictures on a page, even of the same gummy', () => {
    const drawn = [...SEAT_LOOKS, ...SEAT_LOOKS].map((look) => portrait(look));
    const all = drawn.flatMap(names);
    expect(all.length).toBeGreaterThan(0);
    expect(new Set(all).size).toBe(all.length);
    for (const svg of drawn) for (const use of uses(svg)) expect(names(svg)).toContain(use);
  });
});
