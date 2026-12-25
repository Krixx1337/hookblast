import { Graphics } from 'pixi.js';
import type { ArenaLook } from './look';
import { distant, PAST, sky } from './scenery';

/** Neon kinetic lab. Blueprint-indigo backdrop, architectural grid, and pneumatic tube arcs. */
export const ratrace: ArenaLook = {
  solidSkin: 'metal',
  brittleSkin: 'foam',
  solid: { light: 0x8cb3c4, main: 0x4b6b7d, dark: 0x2e4554, edge: 0x162430 },
  brittle: [
    { light: 0xe0fff7, main: 0x8cf0d8, dark: 0x4ec4ad, edge: 0x1f6e62 },
    { light: 0xfff5c7, main: 0xffd56b, dark: 0xd9a236, edge: 0x7d5614 },
  ],
  raft: { light: 0x8ce8ff, main: 0x30b8e6, dark: 0x1780b0, edge: 0x0c4466 },
  water: { top: 0x1ca3c9, deep: 0x0e3a61, foam: 0xd9fbff, far: 0x699cb8 },
  motes: { color: 0x7ef7ff, rise: 12 },
  scenery() {
    const grid = new Graphics();
    const step = 80;
    const first = -Math.ceil(PAST / step) * step;
    for (let x = first; x <= 1280 + PAST; x += step) grid.moveTo(x, -PAST).lineTo(x, 720 + PAST);
    for (let y = -PAST; y <= 720 + PAST; y += step) grid.moveTo(-PAST, y).lineTo(1280 + PAST, y);
    grid.stroke({ color: 0x6cb8e6, width: 1.5, alpha: 0.16 });
    const tubes = new Graphics();
    for (const [cx, cy, r] of [[240, 620, 320], [1040, 620, 350], [640, 740, 460]] as const) {
      tubes.beginPath().arc(cx, cy, r, Math.PI, Math.PI * 2).stroke({ color: 0x4b7ea8, width: 26, alpha: 0.32 });
      tubes.beginPath().arc(cx, cy, r, Math.PI, Math.PI * 2).stroke({ color: 0x99ebff, width: 4, alpha: 0.28 });
    }
    const pods = [0, 1, 2].map(() => new Graphics().circle(0, 0, 10).fill({ color: 0x8cf7ff, alpha: 0.7 }));
    const tracks = [[240, 620, 320, 0.28], [1040, 620, 350, -0.24], [640, 740, 460, 0.18]] as const;
    const view = distant([sky(0x16254a, 0x1f3666, 0x28477d, 0x32588f), grid, tubes, ...pods], 2.2);
    return {
      view,
      update(time) {
        pods.forEach((p, i) => {
          const [cx, cy, r, speed] = tracks[i];
          const a = Math.PI + (((time * speed + i * 0.37) % 1) + 1) % 1 * Math.PI;
          p.position.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        });
      },
    };
  },
};
