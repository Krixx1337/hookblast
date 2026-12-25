import { Graphics } from 'pixi.js';
import type { ArenaLook } from './look';
import { bulbs, distant, drift, hills, PAST, pool, sky, strings } from './scenery';

/** The night carnival. Dark, so everything you can touch glows. */
export const swing: ArenaLook = {
  solidSkin: 'wood',
  brittleSkin: 'crate',
  solid: { light: 0x8af0dc, main: 0x2fa89e, dark: 0x1c7480, edge: 0x0e2c4a },
  brittle: [
    { light: 0xffffff, main: 0xfff0d8, dark: 0xeec9a0, edge: 0x7a1f30 },
    { light: 0xffeccf, main: 0xe8484e, dark: 0xb02840, edge: 0x5c1430 },
  ],
  raft: { light: 0x74ecff, main: 0x25bfe8, dark: 0x138fc4, edge: 0x0c5480 },
  water: { top: 0x2b6be8, deep: 0x101f6e, foam: 0xbfe6ff, far: 0x5b74c9 },
  motes: { color: 0xffe9a0, rise: 14 },
  scenery() {
    const stars = [0, 1].map(set => {
      const g = new Graphics();
      for (let i = 0; i < 200; i++) g.circle((i * 211 + set * 97 + i * i * 7) % (1280 + PAST * 2) - PAST, (i * 83 + set * 41) % 800 - 400, 1.2 + (i % 4) * 0.6);
      return g.fill(0xdfe6ff);
    });
    const moon = new Graphics().circle(1070, 130, 98).fill({ color: 0xfff3cf, alpha: 0.1 }).circle(1070, 130, 76).fill({ color: 0xfff3cf, alpha: 0.14 })
      .circle(1070, 130, 54).fill(0xfff1cc).circle(1052, 116, 11).circle(1088, 146, 8).circle(1078, 104, 6).fill(0xf0dcae);
    const clouds = drift([[300, 210, 0.9, 5], [820, 290, 1.1, 4]], 0x4c47a0);
    const tent = (x: number, y: number, w: number, h: number) => {
      const g = new Graphics();
      const n = 8;
      for (let i = 0; i < n; i++) {
        const [a, b] = [x - w / 2 + w * i / n, x - w / 2 + w * (i + 1) / n];
        const color = i % 2 ? 0x9a5fc0 : 0x51409c;
        g.poly([x, y - h, a, y, b, y]).fill(color).rect(a, y, w / n, 170).fill(color);
        g.circle((a + b) / 2, y, w / n / 2).fill(i % 2 ? 0xb274d2 : 0x6450b2);
      }
      return g.moveTo(x, y - h).lineTo(x, y - h - 46).stroke({ color: 0xb274d2, width: 5 })
        .poly([x, y - h - 46, x + 40, y - h - 34, x, y - h - 20]).fill(0xff7f8e);
    };
    const lights = bulbs(
      [...strings(120), [-20, 120, 330, 60, 36], [330, 60, 660, 46, 34], [660, 46, 980, 60, 34], [980, 60, 1300, 120, 36]],
      0x4c4a92, [0xffdf80, 0xff9db0, 0x8fe9ff, 0xc9a8ff],
    );
    const view = distant([
      sky(0x120f4a, 0x2a2480, 0x5b3aa8, 0xb35cb4), ...stars, moon, clouds.view, hills(560, 60, 250, 4, 0x33297c),
      tent(300, 452, 330, 150), tent(900, 480, 240, 116), pool(596, 0xb9c4ff, 0x7c50b8, 0x4540a4, 0x262a86), lights.view,
    ]);
    return {
      view,
      update(time) {
        clouds.update(time);
        lights.update(time);
        stars.forEach((s, i) => { s.alpha = 0.6 + 0.35 * Math.sin(time * 1.3 + i * 3); });
      },
    };
  },
};
