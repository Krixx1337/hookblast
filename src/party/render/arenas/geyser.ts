import { Container, Graphics } from 'pixi.js';
import type { ArenaLook } from './look';
import { cloud, drift, hills, pool, sky, sun } from './scenery';

/** Hot springs under a sleepy volcano, late afternoon. */
export const geyser: ArenaLook = {
  solid: { light: 0x74b2ff, main: 0x2f74f0, dark: 0x1c4fc4, edge: 0x143684 },
  brittle: [
    { light: 0xffffff, main: 0xe8f0ff, dark: 0xbccdf5, edge: 0x4c63b0 },
    { light: 0xb5d2ff, main: 0x86b1fb, dark: 0x608fe8, edge: 0x2c4fa3 },
  ],
  raft: { light: 0xffd873, main: 0xffad2b, dark: 0xec7f18, edge: 0x9c4b10 },
  water: { top: 0x1fc3c9, deep: 0x0b6f96, foam: 0xffffff, far: 0xffe7b8 },
  scenery() {
    const view = new Container();
    const haze = drift([[180, 300, 0.9, 5], [1080, 230, 1.1, 4]], 0xfffbe6, 0.7);
    const volcano = new Graphics().moveTo(330, 610).quadraticCurveTo(540, 520, 590, 262).quadraticCurveTo(660, 284, 730, 262)
      .quadraticCurveTo(790, 520, 1000, 610).closePath().fill(0xe5a59a);
    volcano.moveTo(590, 262).quadraticCurveTo(660, 284, 730, 262).lineTo(744, 320).quadraticCurveTo(720, 370, 704, 326)
      .quadraticCurveTo(680, 440, 652, 330).quadraticCurveTo(620, 380, 606, 322).quadraticCurveTo(592, 350, 577, 318).closePath().fill(0xffd08a);
    volcano.ellipse(660, 264, 70, 11).fill(0xffeeb0);
    const steam = Array.from({ length: 6 }, () => {
      const g = new Graphics();
      cloud(g, 0, 20, 0.5, 0xfffaf0, 0.9);
      return g;
    });
    const mesas = new Graphics();
    for (const [x, y, w] of [[60, 450, 190], [1120, 420, 230], [250, 520, 110], [980, 520, 120]]) {
      mesas.poly([x - w * 0.42, y, x + w * 0.42, y, x + w * 0.56, 620, x - w * 0.56, 620]).fill(0xf0b795)
        .roundRect(x - w * 0.47, y - 10, w * 0.94, 22, 9).fill(0xf8ceaa)
        .poly([x - w * 0.47, y + 50, x + w * 0.47, y + 50, x + w * 0.5, y + 66, x - w * 0.5, y + 66]).fill(0xe8a688);
    }
    view.addChild(
      sky(0xffc56e, 0xffdc93, 0xfff0c4, 0xfff6dc), sun(1090, 140, 52, 0xfffbe0, 0xfff6cc), haze.view, ...steam, volcano, mesas,
      hills(600, 34, 160, 2, 0xf6c79c), pool(604, 0xffffff, 0xcff2dc, 0x9ee5de, 0x6fd2d8),
    );
    return {
      view,
      update(time) {
        haze.update(time);
        steam.forEach((s, i) => {
          const t = (time * 0.09 + i / steam.length) % 1;
          s.position.set(660 + Math.sin(i * 4 + t * 4) * 34 + t * 60, 262 - t * 210);
          s.scale.set(0.5 + t * 1.6);
          s.alpha = Math.min(1, t * 7) * (1 - t);
        });
      },
    };
  },
};
