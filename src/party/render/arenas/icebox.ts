import { Container, Graphics } from 'pixi.js';
import { gradient, WHITE } from '../style';
import type { ArenaLook } from './look';
import { distant, drift, hills, PAST, pool, sky, sun } from './scenery';

/** A block of ice as big as a house: a lit face and a shaded one. */
function berg(points: readonly (readonly [number, number])[], shade: readonly (readonly [number, number])[]): Graphics {
  return new Graphics().poly(points.flat()).fill(gradient(0xffffff, 0xd5e6ff, 0xa9c4f5)).poly(shade.flat()).fill({ color: 0x7f9fe6, alpha: 0.5 });
}

/** The park's freezer, late in the day. The door has been open for a while. */
export const icebox: ArenaLook = {
  solidSkin: 'ice',
  brittleSkin: 'crystal',
  solid: { light: 0x9d8bff, main: 0x6a55e0, dark: 0x4c39b8, edge: 0x2f2280 },
  brittle: [
    { light: 0xffffff, main: 0xeefaff, dark: 0xb5def2, edge: 0x24607f },
    { light: 0xf2fcff, main: 0xb4e6f8, dark: 0x74bedd, edge: 0x24607f },
  ],
  raft: { light: 0x9d8bff, main: 0x6a55e0, dark: 0x4c39b8, edge: 0x2f2280 },
  water: { top: 0x2f7fd6, deep: 0x1b3f9c, foam: 0xffffff, far: 0xc9d8ff },
  motes: { color: WHITE, rise: -16 },
  scenery() {
    const clouds = drift([[200, 170, 0.9, 5], [1060, 120, 1.1, 4], [700, 260, 0.6, 6]], 0xfff1fa);
    const bergs = [
      berg([[90, 600], [150, 330], [250, 250], [330, 380], [420, 600]], [[250, 250], [330, 380], [420, 600], [280, 600]]),
      berg([[830, 600], [900, 390], [1000, 300], [1060, 200], [1160, 360], [1230, 600]], [[1060, 200], [1160, 360], [1230, 600], [1080, 600]]),
    ].map(view => {
      const holder = new Container();
      holder.addChild(view);
      return holder;
    });
    const floes = new Graphics();
    for (let x = -PAST; x < 1280 + PAST; x += 170) floes.ellipse(x, 640 + (x * 7 % 5) * 11, 62, 11);
    floes.fill({ color: WHITE, alpha: 0.75 });
    const view = distant([
      sky(0x7d8cf0, 0xb7a8f5, 0xf5c4e4, 0xffe6dc), sun(640, 430, 90, 0xfff6e0, 0xffd9e6), clouds.view, hills(520, 130, 260, 5, 0xc6c4f7), ...bergs,
      pool(580, WHITE, 0xa9c6ff, 0x6f9cf0, 0x3f6fd6), floes,
    ]);
    return {
      view,
      update(time) {
        clouds.update(time);
        bergs.forEach((one, i) => { one.y = Math.sin(time * 0.5 + i * 2) * 5; });
      },
    };
  },
};
