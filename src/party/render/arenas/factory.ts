import { Graphics } from 'pixi.js';
import { gradient } from '../style';
import type { ArenaLook } from './look';
import { cloud, distant, drift, PAST, pool, sky, sun } from './scenery';

/** Sunset foundry. Warm industrial haze, sawtooth factory roofs, and drifting smokestack steam. */
export const factory: ArenaLook = {
  solidSkin: 'metal',
  brittleSkin: 'crate',
  solid: { light: 0x9db4cc, main: 0x5d748f, dark: 0x3c4e66, edge: 0x1f2b3d },
  // Pale and yellow: orange is what is about to fall.
  brittle: [
    { light: 0xffeec0, main: 0xf0cf86, dark: 0xc0954a, edge: 0x6b4a1c },
    { light: 0xffe6ae, main: 0xe6c078, dark: 0xb48a44, edge: 0x5c3f18 },
  ],
  raft: { light: 0xffb36b, main: 0xe87330, dark: 0xb54918, edge: 0x66240a },
  water: { top: 0x3b6e8c, deep: 0x1a334d, foam: 0xffdfba, far: 0xc9967a },
  motes: { color: 0xffd28a, rise: 18 },
  scenery() {
    const haze = drift([[220, 210, 1.1, 6], [880, 170, 1.3, 4], [540, 290, 0.9, 5]], 0xd99e84, 0.45);
    const roofs = new Graphics().moveTo(-PAST, 640);
    for (let x = -PAST; x < 1280 + PAST; x += 140) {
      roofs.lineTo(x, 470).lineTo(x + 98, 412).lineTo(x + 98, 470);
    }
    roofs.lineTo(1280 + PAST, 640).closePath().fill(gradient(0x6e4359, 0x452c44));
    const stacks = new Graphics();
    const stackX = [170, 310, 960, 1120];
    for (const sx of stackX) {
      stacks.poly([sx - 18, 560, sx - 11, 240, sx + 11, 240, sx + 18, 560]).fill(gradient(0x5c374c, 0x362038));
      stacks.rect(sx - 14, 240, 28, 12).fill(0x78485c);
    }
    const steam = stackX.flatMap((sx, s) => Array.from({ length: 3 }, (_, i) => {
      const g = new Graphics();
      cloud(g, 0, 0, 0.45, 0xf2c8a8, 0.55);
      return { g, sx, offset: (s * 0.27 + i / 3) % 1 };
    }));
    const view = distant([
      sky(0x4a3556, 0x8f4d5e, 0xd47c5e, 0xf2b980),
      sun(640, 410, 110, 0xffe7b8, 0xffb97a),
      haze.view,
      ...steam.map(s => s.g),
      stacks,
      roofs,
      pool(600, 0xffe4bd, 0xc97b63, 0x7d4c61, 0x452d47),
    ]);
    return {
      view,
      update(time) {
        haze.update(time);
        for (const s of steam) {
          const t = (time * 0.09 + s.offset) % 1;
          s.g.position.set(s.sx + t * 130, 232 - t * 190);
          s.g.scale.set(0.5 + t * 1.4);
          s.g.alpha = Math.min(1, t * 5) * (1 - t) * 0.65;
        }
      },
    };
  },
};
