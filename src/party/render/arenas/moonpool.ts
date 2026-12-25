import { Graphics } from 'pixi.js';
import { WHITE } from '../style';
import type { ArenaLook } from './look';
import { distant, drift, hills, PAST, pool, sky, sun } from './scenery';

/** Lunar lagoon. Starry cerulean night, giant cratered moon, and bioluminescent water. */
export const moonpool: ArenaLook = {
  solidSkin: 'stone',
  brittleSkin: 'crust',
  solid: { light: 0xd4e2f5, main: 0x8ea2c2, dark: 0x5c6e8f, edge: 0x2b3652 },
  brittle: [
    { light: 0x9efcff, main: 0xb2c2f2, dark: 0x7d90cf, edge: 0x28305c },
    { light: 0xdfe6ff, main: 0xa3b1e0, dark: 0x6d7cb8, edge: 0x28305c },
  ],
  // Moonstone, lit from inside.
  tough: { light: 0x7df4ff, main: 0x45599a, dark: 0x2a3768, edge: 0x10173a },
  raft: { light: 0x9ef7ff, main: 0x36cde0, dark: 0x1b8fa8, edge: 0x0f4c66 },
  water: { top: 0x18d8e6, deep: 0x0a3866, foam: 0xd9ffff, far: 0x62b8d4 },
  motes: { color: 0x9efcff, rise: 14 },
  scenery() {
    const clouds = drift([[220, 260, 1.1, 3.5], [960, 210, 1.3, 2.5]], 0x3d6896, 0.38);
    const stars = [0, 1].map(set => {
      const g = new Graphics();
      for (let i = 0; i < 60; i++) {
        const x = ((i * 547 + set * 293) % (1280 + PAST * 2)) - PAST;
        const y = 20 + ((i * 317 + set * 179) % 410);
        g.circle(x, y, 1.8 + (i % 3) * 0.9);
      }
      return g.fill({ color: WHITE, alpha: 0.72 });
    });
    const craters = new Graphics()
      .ellipse(602, 206, 26, 20).ellipse(678, 254, 34, 24).ellipse(620, 282, 18, 13)
      .fill({ color: 0xb8cce6, alpha: 0.55 });
    const view = distant([
      sky(0x0c1b3d, 0x13305e, 0x1f4e82, 0x2f6c96),
      ...stars,
      sun(640, 235, 112, 0xeef6ff, 0x7ac8eb),
      craters,
      clouds.view,
      hills(565, 55, 280, 6, 0x204775),
      pool(582, 0x9efcff, 0x2499bd, 0x145d8c, 0x0c345e),
    ], 2.4);
    return {
      view,
      update(time) {
        clouds.update(time);
        stars[0].alpha = 0.55 + 0.35 * Math.sin(time * 1.8);
        stars[1].alpha = 0.55 - 0.35 * Math.sin(time * 1.8);
      },
    };
  },
};
