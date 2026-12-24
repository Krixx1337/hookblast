import { HEIGHT, WIDTH, type Size } from '../sim/types';

/** How much further away the camera is than when words, sparks and backdrops were drawn. Keeps them the same size on screen. */
export const ZOOM = WIDTH / 1280;

/** Gummies are drawn on a large card and shrunk by this, so that a body is about as big as one floor tile. */
export const BODY = 0.68;

/** Scenery, sea and floors go on this far past the arena, enough for any window from upright to 32:9. */
export const BEYOND = 1400;

/** The part of the world a window shows, in world pixels. The whole arena is always in it, in the middle. */
export interface Frame { left: number; top: number; right: number; bottom: number; scale: number }

/** Too big to show whole. The camera then goes along with people instead. */
export const isBig = ({ width, height }: Size): boolean => width > WIDTH || height > HEIGHT;

/** `scale` is window pixels per world pixel. */
export function frameFor(width: number, height: number): Frame {
  const scale = Math.min(width / WIDTH, height / HEIGHT) || 1;
  const [x, y] = [(Math.max(WIDTH, width / scale) - WIDTH) / 2, (Math.max(HEIGHT, height / scale) - HEIGHT) / 2];
  return { left: -x, top: -y, right: WIDTH + x, bottom: HEIGHT + y, scale };
}
