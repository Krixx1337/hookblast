import type { Graphics } from 'pixi.js';
import type { Size } from '../sim/types';
import type { Vinyl } from './arenas/look';
import { edge, fill, shapeOf, stripe, type Box } from './solids';

/** Ground with grass on it. Plain for now. */
export function turf(g: Graphics, blocks: readonly Box[], look: Vinyl, size: Size, court = false): void {
  if (!blocks.length) return;
  const { loops } = shapeOf(blocks, size);
  fill(g, loops, look.main);
  if (court) for (const { sides } of loops) for (const { a, b } of sides) stripe(g, a, b, size.width / 2);
  edge(g, loops, look.edge);
}
