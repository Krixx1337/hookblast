import { Container, Graphics } from 'pixi.js';
import { mix, TEAMS, WHITE } from '../style';
import type { ArenaLook } from './look';
import { bulbs, distant, drift, palm, PAST, rays, sky, strings, sun } from './scenery';

const fans = [0xff7fae, 0xb2e36a, 0xb795f2, 0xffd75e, 0xff9f6e, 0x7fd6f2];

/** Centre court. The stands are full of gummies. */
export const court: ArenaLook = {
  solidSkin: 'vinyl',
  brittleSkin: 'foam',
  solid: { light: 0xffe9b0, main: 0xf7cd80, dark: 0xdc9f54, edge: 0x94622e },
  brittle: [
    { light: 0xffffff, main: 0xeaf6ff, dark: 0xc3def5, edge: 0x5a86b5 },
    { light: 0xd2ecff, main: 0xa9d8fb, dark: 0x82bdf0, edge: 0x3f73ab },
  ],
  raft: { light: 0x6fe0ff, main: 0x24b4f0, dark: 0x1188cc, edge: 0x0d5c96 },
  water: { top: 0x1fb4ee, deep: 0x0a62b8, foam: 0xffffff, far: 0xb9ecff },
  scenery() {
    const stands: Container[] = [];
    const clouds = drift([[180, 150, 0.9, 6], [620, 100, 0.6, 9], [980, 190, 0.8, 5]]);
    const rows = [0, 1, 2, 3].map(row => {
      const y = 372 + row * 50;
      const stand = new Graphics();
      const seats = new Container();
      const crowds = [0, 1, 2].map(() => seats.addChild(new Graphics()));
      let mixed = row * 977 + 13;
      for (let i = 0, x = -14 - 46 * 26 + (row % 2) * 23; x < 1300 + 46 * 26; i++, x += 46) {
        const g = crowds[(i * 5 + row) % 3];
        mixed = (mixed * 73 + 41) % 1009;
        const color = mix(fans[mixed % fans.length], 0x9fd4f5, 0.2);
        const kind = (mixed >> 3) % 4;
        if (kind === 0) g.poly([x - 16, y - 12, x - 13, y - 36, x - 1, y - 22, x + 13, y - 36, x + 16, y - 12]).fill(color);
        if (kind === 2) g.ellipse(x - 7, y - 32, 5, 14).ellipse(x + 7, y - 32, 5, 14).fill(color);
        g.ellipse(x, y - 8, 18, 18).fill(color);
        g.circle(x - 6, y - 11, 2).circle(x + 6, y - 11, 2).fill(0x4b4f8c);
        g.ellipse(x, y - 4, 3.5, 2.6).fill(0x4b4f8c);
      }
      const front = new Graphics().rect(-PAST, y + 2, 1280 + PAST * 2, 50).fill(mix(0x74bfe8, 0x3f8fd0, row / 3))
        .rect(-PAST, y + 2, 1280 + PAST * 2, 6).fill({ color: WHITE, alpha: 0.75 });
      stand.rect(-PAST, y - 48, 1280 + PAST * 2, 52).fill(mix(0x9fd6f2, 0x64aee0, row / 3));
      stands.push(stand, seats, front);
      return crowds;
    });
    const flags = new Graphics();
    for (let x = -10 - 64 * 20, i = 0; x < 1290 + 64 * 20; x += 64, i++) {
      const color = mix(TEAMS[x + 32 < 640 ? 0 : 1], WHITE, i % 2 ? 0.8 : 0.15);
      flags.poly([x + 4, 306, x + 60, 306, x + 32, 344]).fill(color);
    }
    flags.rect(-PAST, 302, 1280 + PAST * 2, 5).fill(0xf4fbff);
    const lights = bulbs([[-20, 250, 640, 210, 46], [640, 210, 1300, 250, 46], ...strings(250)], 0x3f7fc4, [0xffd75e, 0xff7fae, 0xb2e36a, WHITE]);
    // Palms on both sides, further out ones for wide windows.
    const palms = [[34, 1.3], [118, 0.95], [-190, 1.4], [-420, 1.5]].flatMap(([x, size]) => [palm(x, 600, size, 0xd9b48c, 0x86d6a0), palm(1280 - x, 600, size, 0xd9b48c, 0x86d6a0)]);
    const view = distant([
      sky(0x0a8fee, 0x3cbcfa, 0xa8ecff, 0xd6f8ff), sun(1100, 96, 46, 0xfffbd0, 0xfffce0), rays(1100, 96, WHITE), clouds.view, ...stands, flags, lights.view,
      new Graphics().rect(-PAST, 572, 1280 + PAST * 2, PAST).fill(0xf3cf8e).rect(-PAST, 572, 1280 + PAST * 2, 8).fill({ color: WHITE, alpha: 0.5 }), ...palms,
    ], 2);
    return {
      view,
      update(time) {
        clouds.update(time);
        lights.update(time);
        rows.forEach((crowds, row) => crowds.forEach((c, i) => {
          c.y = -Math.max(0, Math.sin(time * 5 + i * 2.1 + row * 1.3)) * 9;
        }));
      },
    };
  },
};
