import { Graphics } from 'pixi.js';
import { gradient } from '../style';
import type { ArenaLook } from './look';
import { distant, pool, sky } from './scenery';

/** Obsidian mirror hall. Deep midnight-teal interior and faint prism shafts so laser beams glow. */
export const prism: ArenaLook = {
  solidSkin: 'ice',
  brittleSkin: 'crystal',
  solid: { light: 0x8ad8ff, main: 0x3b4d7a, dark: 0x243154, edge: 0x111830 },
  brittle: [
    { light: 0xd9f7ff, main: 0x7ad6f5, dark: 0x3fa3d6, edge: 0x1c5685 },
    { light: 0xf0d9ff, main: 0xb788f5, dark: 0x7e52cc, edge: 0x3f237a },
  ],
  raft: { light: 0xa6f2ff, main: 0x3cc5e8, dark: 0x1c86b5, edge: 0x0e4469 },
  water: { top: 0x1f8fb8, deep: 0x0c2447, foam: 0xc9f7ff, far: 0x456091 },
  motes: { color: 0xb5f3ff, rise: 6 },
  scenery() {
    const pillars = new Graphics();
    for (const [x, w, h] of [[90, 95, 520], [235, 62, 410], [1045, 66, 430], [1190, 100, 540]] as const) {
      pillars.poly([x - w / 2, 620, x - w * 0.36, 620 - h, x, 620 - h - 68, x + w * 0.36, 620 - h, x + w / 2, 620])
        .fill(gradient(0x2a456e, 0x182545));
      pillars.poly([x, 620 - h - 68, x + w * 0.36, 620 - h, x + w / 2, 620, x, 620])
        .fill({ color: 0x62b6e6, alpha: 0.14 });
    }
    const shafts = [
      { color: 0x66e3ff, x: 260, w: 120, tilt: 260 },
      { color: 0xb57aff, x: 640, w: 150, tilt: -210 },
      { color: 0xff7ad9, x: 960, w: 110, tilt: 240 },
    ].map(({ color, x, w, tilt }) =>
      new Graphics().poly([x - w / 2, -80, x + w / 2, -80, x + tilt + w * 0.8, 720, x + tilt - w * 0.8, 720])
        .fill({ color, alpha: 0.1 }),
    );
    const view = distant([
      sky(0x0f1633, 0x182b4d, 0x223c5c, 0x2c3059),
      ...shafts,
      pillars,
      pool(606, 0x99ebff, 0x24426b, 0x162647, 0x0d1530),
    ], 2.8);
    return {
      view,
      update(time) {
        shafts.forEach((s, i) => { s.alpha = 0.65 + 0.35 * Math.sin(time * 0.9 + i * 2.1); });
      },
    };
  },
};
