import type { Graphics } from 'pixi.js';
import type { Block } from '../sim/types';
import type { Vinyl } from './arenas/look';
import { gradient } from './style';
import { hungBy } from './timber';

/**
 * One tile of a bronze bell, from its top left corner. A load is often many tiles, each drawn by itself:
 * `blocks` says where in the bell this one is. Plain for now.
 */
export function bell(g: Graphics, block: Block, blocks: readonly Block[], look: Vinyl): void {
  const { width: w, height: h } = block;
  const { left, right } = hungBy(block, blocks);
  g.rect(0, 0, w, h).fill(gradient(look.light, look.main, look.dark));
  g.rect(0, 0, w, 3).rect(0, h - 3, w, 3);
  if (left) g.rect(0, 0, 3, h);
  if (right) g.rect(w - 3, 0, 3, h);
  g.fill(look.edge);
}
