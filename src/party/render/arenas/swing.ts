import { Container, Graphics } from 'pixi.js';
import type { ArenaLook } from './look';
import { bulbs, drift, hills, pool, sky } from './scenery';

/** The night carnival. Dark, so everything you can touch glows. */
export const swing: ArenaLook = {
  solid: { light: 0xffe07a, main: 0xffb224, dark: 0xf07f16, edge: 0x8f3f12 },
  brittle: [
    { light: 0xffffff, main: 0xfff0e0, dark: 0xf5ceb4, edge: 0xa65a4a },
    { light: 0xffb9c6, main: 0xff8fa6, dark: 0xec6785, edge: 0x94304f },
  ],
  raft: { light: 0x74ecff, main: 0x25bfe8, dark: 0x138fc4, edge: 0x0c5480 },
  water: { top: 0x2b6be8, deep: 0x101f6e, foam: 0xbfe6ff, far: 0x5b74c9 },
  motes: { color: 0xffe9a0, rise: 14 },
  scenery() {
    const view = new Container();
    const stars = [0, 1].map(set => {
      const g = new Graphics();
      for (let i = 0; i < 46; i++) g.circle((i * 211 + set * 97 + i * i * 7) % 1280, (i * 83 + set * 41) % 400, 1.2 + (i % 4) * 0.6);
      return g.fill(0xdfe6ff);
    });
    const moon = new Graphics().circle(1070, 130, 98).fill({ color: 0xfff3cf, alpha: 0.1 }).circle(1070, 130, 76).fill({ color: 0xfff3cf, alpha: 0.14 })
      .circle(1070, 130, 54).fill(0xfff1cc).circle(1052, 116, 11).circle(1088, 146, 8).circle(1078, 104, 6).fill(0xf0dcae);
    const clouds = drift([[300, 210, 0.9, 5], [820, 290, 1.1, 4]], 0x5a5aa8, 0.55);
    const tent = (x: number, y: number, w: number, h: number) => {
      const g = new Graphics();
      const n = 8;
      for (let i = 0; i < n; i++) {
        const [a, b] = [x - w / 2 + w * i / n, x - w / 2 + w * (i + 1) / n];
        const color = i % 2 ? 0x7468b8 : 0x56509f;
        g.poly([x, y - h, a, y, b, y]).fill(color).rect(a, y, w / n, 170).fill(color);
        g.circle((a + b) / 2, y, w / n / 2).fill(i % 2 ? 0x857ac8 : 0x655eb0);
      }
      return g.moveTo(x, y - h).lineTo(x, y - h - 46).stroke({ color: 0x857ac8, width: 5 })
        .poly([x, y - h - 46, x + 40, y - h - 34, x, y - h - 20]).fill(0xb06f9e);
    };
    const lights = bulbs(
      [[-20, 120, 330, 60, 36], [330, 60, 660, 46, 34], [660, 46, 980, 60, 34], [980, 60, 1300, 130, 36]],
      0x4c4a92, [0xffdf80, 0xff9db0, 0x8fe9ff, 0xc9a8ff],
    );
    view.addChild(
      sky(0x1d2466, 0x333388, 0x5a4aa3, 0x8a62b4), ...stars, moon, clouds.view, hills(560, 60, 250, 4, 0x443f8c),
      tent(300, 452, 330, 150), tent(900, 480, 240, 116), pool(596, 0xb9c4ff, 0x5d5bb4, 0x3f4aa4, 0x2c3a8e), lights.view,
    );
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
