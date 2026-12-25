import { BrowserAdapter, DOMAdapter, type Container } from 'pixi.js';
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

/** Between two axes, 0 to 90 degrees. */
export const apart = (a: number, b: number) => Math.abs(((a - b) % 180 + 270) % 180 - 90);

/** The long axis of a round thing drawn in here, in degrees, and how long and thin it gets. */
export function shapeOf(view: Container, scale = 1) {
  const { a, b, c, d } = view.getGlobalTransform(undefined, false);
  const angle = Math.atan2(2 * (a * b + c * d), a * a + c * c - b * b - d * d) / 2;
  const mean = (a * a + b * b + c * c + d * d) / 2;
  const off = Math.hypot((a * a + c * c - b * b - d * d) / 2, a * b + c * d);
  return { axis: angle * 180 / Math.PI, long: Math.sqrt(mean + off) / scale, thin: Math.sqrt(Math.max(0, mean - off)) / scale };
}
