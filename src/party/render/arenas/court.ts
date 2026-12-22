import { Container, Graphics } from 'pixi.js';
import { mix, TEAMS, WHITE } from '../style';
import type { ArenaLook } from './look';
import { drift, sky, sun } from './scenery';

const fans = [0xf7a9c8, 0xc9ec9b, 0xd3b9f5, 0xffe38c, 0xffc09b, 0xa8e2f5];

/** Centre court. The stands are full of gummies. */
export const court: ArenaLook = {
  solid: { light: 0xffe9b0, main: 0xf7cd80, dark: 0xdc9f54, edge: 0x94622e },
  brittle: [
    { light: 0xffffff, main: 0xeaf6ff, dark: 0xc3def5, edge: 0x5a86b5 },
    { light: 0xd2ecff, main: 0xa9d8fb, dark: 0x82bdf0, edge: 0x3f73ab },
  ],
  raft: { light: 0x6fe0ff, main: 0x24b4f0, dark: 0x1188cc, edge: 0x0d5c96 },
  water: { top: 0x1fb4ee, deep: 0x0a62b8, foam: 0xffffff, far: 0xb9ecff },
  scenery() {
    const view = new Container();
    const clouds = drift([[180, 150, 0.9, 6], [620, 100, 0.6, 9], [980, 190, 0.8, 5]]);
    view.addChild(sky(0x4cc6ff, 0x94e2ff, 0xdcf8ff, 0xdcf8ff), sun(1100, 96, 40, 0xfff8b8, 0xfffce0), clouds.view);
    const rows = [0, 1, 2, 3].map(row => {
      const y = 372 + row * 50;
      const stand = view.addChild(new Graphics());
      const seats = view.addChild(new Container());
      const crowds = [0, 1, 2].map(() => seats.addChild(new Graphics()));
      let mixed = row * 977 + 13;
      for (let i = 0, x = -14 + (row % 2) * 23; x < 1300; i++, x += 46) {
        const g = crowds[(i * 5 + row) % 3];
        mixed = (mixed * 73 + 41) % 1009;
        const color = mix(fans[mixed % fans.length], 0xd6f1ff, 0.34);
        const kind = (mixed >> 3) % 4;
        if (kind === 0) g.poly([x - 16, y - 12, x - 13, y - 36, x - 1, y - 22, x + 13, y - 36, x + 16, y - 12]).fill(color);
        if (kind === 2) g.ellipse(x - 7, y - 32, 5, 14).ellipse(x + 7, y - 32, 5, 14).fill(color);
        g.ellipse(x, y - 8, 18, 18).fill(color);
        g.circle(x - 6, y - 11, 2).circle(x + 6, y - 11, 2).fill(0x7f8fb8);
        g.ellipse(x, y - 4, 3.5, 2.6).fill(0x7f8fb8);
      }
      const front = view.addChild(new Graphics()).rect(-30, y + 2, 1340, 50).fill(mix(0xb9dff2, 0x8fc6e6, row / 3))
        .rect(-30, y + 2, 1340, 6).fill({ color: WHITE, alpha: 0.75 });
      stand.rect(-30, y - 48, 1340, 52).fill(mix(0xcfeaf8, 0xb0daf0, row / 3));
      return { crowds, front };
    });
    const flags = new Graphics();
    for (let x = -10, i = 0; x < 1290; x += 64, i++) {
      const color = mix(TEAMS[x + 32 < 640 ? 0 : 1], WHITE, i % 2 ? 0.75 : 0.42);
      flags.poly([x + 4, 306, x + 60, 306, x + 32, 344]).fill(color);
    }
    flags.rect(-30, 302, 1340, 5).fill(0xf4fbff);
    view.addChild(flags);
    return {
      view,
      update(time) {
        clouds.update(time);
        rows.forEach(({ crowds }, row) => crowds.forEach((c, i) => {
          c.y = -Math.max(0, Math.sin(time * 5 + i * 2.1 + row * 1.3)) * 9;
        }));
      },
    };
  },
};
