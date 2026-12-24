import { Graphics } from 'pixi.js';
import { TILE } from '../sim/tuning';
import type { Block, Round } from '../sim/types';

/** Meant to stay where the map put it, so it should be on the tile lines. */
const still = ({ velocity, load, pivot }: Block) => !velocity && load === undefined && !pivot;

export const offGrid = (block: Block): boolean => still(block) && [block.x, block.y, block.width, block.height].some(at => at % TILE !== 0);

/** For whoever builds maps: the tile lines, a stronger one every five, and what you really collide with. Off the lines is red. */
export class Grid {
  readonly view = new Graphics();

  update({ size: { width, height }, blocks }: Round, shown: boolean): void {
    const g = this.view;
    g.visible = shown;
    if (!shown) return;
    g.clear();
    for (const [every, alpha] of [[1, 0.22], [5, 0.4]]) {
      for (let x = 0; x <= width; x += TILE * every) g.moveTo(x, 0).lineTo(x, height);
      for (let y = 0; y <= height; y += TILE * every) g.moveTo(0, y).lineTo(width, y);
      g.stroke({ color: 0x000000, width: 1.5, alpha });
    }
    for (const block of blocks) {
      if (block.broken) continue;
      g.rect(block.x, block.y, block.width, block.height).stroke({ color: offGrid(block) ? 0xff2020 : 0x00e5ff, width: 1.5, alignment: 1 });
    }
  }
}
