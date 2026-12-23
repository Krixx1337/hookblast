import { BrowserAdapter, DOMAdapter } from 'pixi.js';
import { afterAll, beforeAll } from 'vitest';

/** For tests that draw gummies: gradients paint themselves on a canvas, which Node has none of. Nobody looks at it. */
export function fakeCanvas(): void {
  beforeAll(() => {
    const context = { createLinearGradient: () => ({ addColorStop() {} }), fillRect() {}, translate() {}, rotate() {}, scale() {} };
    const canvas = { width: 0, height: 0, getContext: () => context };
    DOMAdapter.set({ ...BrowserAdapter, createCanvas: () => canvas as unknown as HTMLCanvasElement });
  });
  afterAll(() => DOMAdapter.set(BrowserAdapter));
}
