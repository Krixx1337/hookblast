import { Graphics } from 'pixi.js';
import { gradient } from '../style';
import type { ArenaLook } from './look';
import { cloud, distant, drift, hills, pool, rays, sky, sun } from './scenery';

/** Hot springs under a sleepy volcano, late afternoon. */
export const geyser: ArenaLook = {
  solidSkin: 'stone',
  brittleSkin: 'crust',
  moss: false,
  solid: { light: 0xe59a68, main: 0xb4603c, dark: 0x823e2c, edge: 0x3e1a18 },
  brittle: [
    // Rust between the plates, then the plates: what hot springs leave behind as they dry.
    { light: 0xc4683c, main: 0xf3e2bd, dark: 0xc9a878, edge: 0x5e3322 },
    { light: 0xfffaea, main: 0xf3e2bd, dark: 0xcfae80, edge: 0x5e3322 },
  ],
  tough: { light: 0xf6dcae, main: 0x8f6d5c, dark: 0x5f4238, edge: 0x36201c },
  raft: { light: 0xffd873, main: 0xffad2b, dark: 0xec7f18, edge: 0x9c4b10 },
  water: { top: 0x1fc3c9, deep: 0x0b6f96, foam: 0xffffff, far: 0xffe7b8 },
  scenery() {
    const haze = drift([[180, 300, 0.9, 5], [1080, 230, 1.1, 4]], 0xfffbe6, 0.7);
    const volcano = new Graphics().moveTo(330, 610).quadraticCurveTo(540, 520, 590, 262).quadraticCurveTo(660, 284, 730, 262)
      .quadraticCurveTo(790, 520, 1000, 610).closePath().fill(gradient(0xc65f66, 0xa9486b));
    volcano.moveTo(590, 262).quadraticCurveTo(660, 284, 730, 262).lineTo(744, 320).quadraticCurveTo(720, 370, 704, 326)
      .quadraticCurveTo(680, 440, 652, 330).quadraticCurveTo(620, 380, 606, 322).quadraticCurveTo(592, 350, 577, 318).closePath().fill(gradient(0xffd95a, 0xff7a3a));
    volcano.ellipse(660, 264, 70, 11).fill(0xfff3a6);
    const steam = Array.from({ length: 6 }, () => {
      const g = new Graphics();
      cloud(g, 0, 20, 0.5, 0xfffaf0, 0.9);
      return g;
    });
    const mesas = new Graphics();
    for (const [x, y, w] of [[60, 450, 190], [1120, 420, 230], [250, 520, 110], [980, 520, 120]]) {
      mesas.poly([x - w * 0.42, y, x + w * 0.42, y, x + w * 0.56, 620, x - w * 0.56, 620]).fill(gradient(0xe88a5a, 0xc7634f))
        .roundRect(x - w * 0.47, y - 10, w * 0.94, 22, 9).fill(0xf9b27a)
        .poly([x - w * 0.47, y + 50, x + w * 0.47, y + 50, x + w * 0.5, y + 66, x - w * 0.5, y + 66]).fill(0xc25a4d);
    }
    const view = distant([
      sky(0xff8f3c, 0xffb850, 0xffe08c, 0xfff0bc), sun(1090, 140, 58, 0xfffbd8, 0xfff0b0), rays(1090, 140, 0xfff6d0), haze.view, ...steam, volcano, mesas,
      hills(600, 34, 160, 2, 0xf0a066), pool(604, 0xffffff, 0x9fe8d0, 0x4fcdd0, 0x22a7c4),
    ]);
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
