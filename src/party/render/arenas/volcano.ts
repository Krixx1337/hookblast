import { Graphics } from 'pixi.js';
import { gradient } from '../style';
import type { ArenaLook } from './look';
import { cloud, distant, drift, hills, pool, sky } from './scenery';

/** Second World — Volcano: fiery twilight sky, jagged obsidian peaks, glowing lava caldera, and rising embers. */
export const volcano: ArenaLook = {
  solidSkin: 'basalt',
  brittleSkin: 'crust',
  solid: { light: 0x766987, main: 0x41384f, dark: 0x261f31, edge: 0x161120 },
  brittle: [
    // What glows between the plates, then the plates.
    { light: 0xff9a2e, main: 0xe05226, dark: 0x942416, edge: 0x260a0c },
    { light: 0xa8604e, main: 0x7f4038, dark: 0x4e2224, edge: 0x260a0c },
  ],
  tough: { light: 0xff8a24, main: 0x4e2428, dark: 0x2c1218, edge: 0x17070b },
  raft: { light: 0xffb84d, main: 0xe05226, dark: 0x942416, edge: 0x4d1010 },
  water: { top: 0xff6e1a, deep: 0x8f180b, foam: 0xffe45e, far: 0xffa62b },
  motes: { color: 0xffcf3d, rise: 55 },
  scenery() {
    const ash = drift([[220, 210, 1.0, 6], [980, 160, 1.2, 5], [620, 280, 0.8, 4]], 0x57263e, 0.55);
    // Distant volcanic ridges.
    const ridge = new Graphics()
      .moveTo(-40, 620).lineTo(130, 390).lineTo(290, 480).lineTo(430, 350).lineTo(580, 520)
      .lineTo(740, 500).lineTo(910, 360).lineTo(1080, 460).lineTo(1240, 370).lineTo(1340, 620)
      .closePath().fill(gradient(0x521b38, 0x2f1024));
    // Central erupting caldera with glowing lava veins.
    const peak = new Graphics()
      .moveTo(290, 620).quadraticCurveTo(500, 500, 565, 220).quadraticCurveTo(640, 246, 715, 220)
      .quadraticCurveTo(780, 500, 990, 620).closePath().fill(gradient(0x47172f, 0x240b1c));
    peak.moveTo(565, 220).quadraticCurveTo(640, 246, 715, 220)
      .lineTo(735, 310).quadraticCurveTo(705, 370, 686, 320)
      .quadraticCurveTo(656, 460, 628, 330).quadraticCurveTo(598, 395, 582, 318)
      .quadraticCurveTo(568, 356, 550, 308).closePath().fill(gradient(0xffe066, 0xff4d1f));
    peak.ellipse(640, 222, 76, 13).fill(0xfff08a);
    const glow = new Graphics().circle(640, 222, 165).fill({ color: 0xff7a26, alpha: 0.22 });
    const plumes = Array.from({ length: 7 }, () => {
      const g = new Graphics();
      cloud(g, 0, 18, 0.58, 0x3b172b, 0.85);
      return g;
    });
    const view = distant([
      sky(0x360f30, 0x7a1d36, 0xd44628, 0xff9a36),
      glow,
      ash.view,
      ridge,
      ...plumes,
      peak,
      hills(604, 30, 150, 2, 0x611c30),
      pool(606, 0xffe45e, 0xff8b2b, 0xe84118, 0x9c1c10),
    ]);
    return {
      view,
      update(time) {
        ash.update(time);
        glow.alpha = 0.18 + Math.sin(time * 3.5) * 0.06;
        plumes.forEach((p, i) => {
          const t = (time * 0.11 + i / plumes.length) % 1;
          p.position.set(640 + Math.sin(i * 3.2 + t * 4.5) * 40 + t * 50, 218 - t * 230);
          p.scale.set(0.55 + t * 1.7);
          p.alpha = Math.min(1, t * 6) * (1 - t) * 0.8;
        });
      },
    };
  },
};
