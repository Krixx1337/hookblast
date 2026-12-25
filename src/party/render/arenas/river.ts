import { Container, Graphics } from 'pixi.js';
import { gradient, WHITE } from '../style';
import type { ArenaLook } from './look';
import { distant, drift, hills, palm, pool, rays, sky } from './scenery';

/** The jungle ride, early morning, still misty. */
export const river: ArenaLook = {
  solidSkin: 'vinyl',
  brittleSkin: 'foam',
  solid: { light: 0xff9a86, main: 0xf4574f, dark: 0xcf3344, edge: 0x8e1f36 },
  brittle: [
    { light: 0xfffbe8, main: 0xffefc8, dark: 0xf4d797, edge: 0xb27b3a },
    { light: 0xffc9b5, main: 0xffa48f, dark: 0xf5836f, edge: 0xa84438 },
  ],
  raft: { light: 0x63d3ff, main: 0x1f97ea, dark: 0x1470c4, edge: 0x0d4684 },
  water: { top: 0x17b6a6, deep: 0x086a7c, foam: 0xf2fff8, far: 0xc3f7e4 },
  motes: { color: 0xfdffd0, rise: 9 },
  scenery() {
    const mist = drift([[180, 420, 1.5, 6], [860, 370, 1.7, -5], [1180, 450, 1.3, 7]], 0xd9f7e0);
    const cliff = new Graphics().moveTo(470, 610).lineTo(490, 250).quadraticCurveTo(640, 190, 790, 250).lineTo(812, 610).closePath().fill(gradient(0xa3b98f, 0x74a07f))
      .roundRect(560, 226, 160, 390, 20).fill(gradient(0xffffff, 0xd2f7f2, 0xb5eeec));
    const falls = new Container();
    const drops = Array.from({ length: 9 }, (_, i) => {
      const g = new Graphics().roundRect(0, 0, 6, 70 + (i % 3) * 26, 3).fill({ color: i % 2 ? 0x8fdfe2 : WHITE, alpha: 0.75 });
      g.x = 572 + i * 16;
      return g;
    });
    falls.addChild(cliff, ...drops);
    // Big leaves lean in from the corners of the window and frame the ride.
    const corners = [-1, 1].map(side => {
      const leaves = new Graphics();
      const x = side * 30;
      for (const [y, len, droop] of [[40, 210, 90], [-10, 260, 40], [120, 150, 110]]) {
        const tip: [number, number] = [x - side * len, y + droop];
        leaves.moveTo(x, y - 34).quadraticCurveTo(x - side * len * 0.6, y - 40, ...tip)
          .quadraticCurveTo(x - side * len * 0.4, y + 66, x, y + 34).closePath().fill(gradient(0x2f9a63, 0x52bd7c));
        leaves.moveTo(x, y).quadraticCurveTo(x - side * len * 0.5, y, ...tip).stroke({ color: 0x8edca4, width: 6 });
      }
      return leaves;
    });
    const view = distant([
      sky(0x35c3b4, 0x86e2c0, 0xe6fbc8, 0xf0ffd6), rays(900, -200, 0xffffe0), hills(470, 120, 230, 1, 0x8fdcb0), mist.view, falls, hills(560, 90, 190, 3, 0x5cc294),
      pool(590, WHITE, 0x92ead0, 0x47cdb8, 0x1fa9a4), palm(120, 640, 1.25, 0xa58458, 0x3aa86c), palm(1170, 636, 1.35, 0xa58458, 0x3aa86c), ...corners,
    ]);
    return {
      view,
      update(time, { left, top, right }) {
        mist.update(time);
        corners[0].position.set(left, top);
        corners[1].position.set(right, top);
        drops.forEach((d, i) => { d.y = 232 + (time * 210 + i * 97) % 290; });
      },
    };
  },
};
