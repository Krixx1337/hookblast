import { Graphics } from 'pixi.js';
import { WHITE } from '../style';
import type { ArenaLook } from './look';
import { distant, drift, PAST, rays, sky } from './scenery';

/** Modern art atrium. Pale alabaster marble and vaulted skylights so paint and gummies pop with maximum contrast. */
export const gallery: ArenaLook = {
  solidSkin: 'marble',
  brittleSkin: 'foam',
  solid: { light: 0xffffff, main: 0xf4f2ed, dark: 0xd9d5cc, edge: 0x6f7588 },
  brittle: [
    { light: 0xffffff, main: 0xe9ecf2, dark: 0xc8d0de, edge: 0x667085 },
    { light: 0xfbf8f1, main: 0xe6dfd3, dark: 0xc9beae, edge: 0x786e60 },
  ],
  raft: { light: 0xfff8eb, main: 0xe8dec8, dark: 0xc4b59b, edge: 0x6f6556 },
  water: { top: 0x5299c7, deep: 0x26547c, foam: 0xffffff, far: 0xc8d6e3 },
  scenery() {
    const clouds = drift([[200, 150, 1.0, 3], [780, 190, 1.2, 2.5], [1160, 140, 0.9, 3.5]], WHITE, 0.5);
    const mullions = new Graphics();
    const step = 220;
    const first = -Math.ceil(PAST / step) * step;
    for (let x = first; x <= 1280 + PAST; x += step) {
      mullions.moveTo(x, 620).lineTo(x, 190).arc(x + step / 2, 190, step / 2, Math.PI, Math.PI * 2).lineTo(x + step, 620);
      mullions.moveTo(x + step / 2, 80).lineTo(x + step / 2, 620);
    }
    mullions.stroke({ color: 0xb8c4d4, width: 8, alpha: 0.55 });
    const floor = new Graphics()
      .rect(-PAST, 610, 1280 + PAST * 2, PAST).fill(0xd6dce6)
      .rect(-PAST, 610, 1280 + PAST * 2, 8).fill({ color: WHITE, alpha: 0.65 });
    const view = distant([
      sky(0x7c90ad, 0x9eb0c7, 0xc3d0de, 0xe2e7ee),
      clouds.view,
      rays(210, -40, WHITE),
      rays(960, -40, WHITE),
      mullions,
      floor,
    ], 2.4);
    return { view, update: clouds.update };
  },
};
