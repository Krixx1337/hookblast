import { Container, Graphics } from 'pixi.js';
import { gradient } from '../style';
import type { ArenaLook } from './look';
import { bulbs, distant, drift, hills, PAST, pool, sky, strings, sun } from './scenery';

/** A paper lantern on its string: dark caps, a glow around it and ribs across. */
function lantern(size: number, paper: number): Container {
  const view = new Container();
  const g = view.addChild(new Graphics());
  g.moveTo(0, -260).lineTo(0, -30).stroke({ color: 0x0c2f35, width: 3 });
  for (const r of [74, 52]) g.circle(0, 0, r).fill({ color: paper, alpha: 0.16 });
  g.ellipse(0, 0, 32, 28).fill(gradient(0xffe9b0, paper));
  for (const y of [-14, 0, 14]) g.moveTo(-Math.sqrt(1 - (y / 28) ** 2) * 32, y).lineTo(Math.sqrt(1 - (y / 28) ** 2) * 32, y);
  g.stroke({ color: 0xb5482f, width: 2, alpha: 0.45 });
  g.roundRect(-13, -33, 26, 8, 3).roundRect(-13, 25, 26, 8, 3).fill(0x0c2f35);
  g.moveTo(0, 33).lineTo(0, 52).stroke({ color: paper, width: 4, cap: 'round' });
  view.scale.set(size);
  return view;
}

/** A row of houses with stacked roofs, their eaves turned up. */
function town(y: number, step: number, tall: number, color: number, window: number): Container {
  const g = new Graphics();
  const lit = new Graphics();
  for (let x = -PAST, i = 0; x < 1280 + PAST; x += step, i++) {
    const floors = 1 + (i * 7) % 3;
    for (let f = 0; f < floors; f++) {
      const wide = step * (0.42 - f * 0.08);
      const top = y - (f + 1) * tall;
      g.rect(x - wide * 0.78, top, wide * 1.56, tall + 2);
      g.moveTo(x - wide * 1.2, top - 6).quadraticCurveTo(x - wide * 0.7, top + 2, x - wide * 0.5, top - tall * 0.42)
        .lineTo(x + wide * 0.5, top - tall * 0.42).quadraticCurveTo(x + wide * 0.7, top + 2, x + wide * 1.2, top - 6).lineTo(x + wide * 0.9, top + 8).lineTo(x - wide * 0.9, top + 8).closePath();
      if ((i + f) % 2) lit.rect(x - 9, top + tall * 0.42, 18, tall * 0.34);
    }
  }
  g.fill(color);
  g.rect(-PAST, y - 2, 1280 + PAST * 2, 200).fill(color);
  lit.fill({ color: window, alpha: 0.8 });
  const view = new Container();
  view.addChild(g, lit);
  return view;
}

/** A lantern festival at night. Teal dark, warm paper lights, and red lacquered wood to stand on. */
export const lanterns: ArenaLook = {
  solidSkin: 'wood',
  brittleSkin: 'crystal',
  solid: { light: 0xff9a6b, main: 0xd9503f, dark: 0x9c2f35, edge: 0x4d1424 },
  brittle: [
    { light: 0xfff6d9, main: 0xffdf94, dark: 0xe0a94c, edge: 0x6b4312 },
    { light: 0xfff0c4, main: 0xffd27a, dark: 0xcf963c, edge: 0x5c390e },
  ],
  raft: { light: 0xff9a6b, main: 0xd9503f, dark: 0x9c2f35, edge: 0x4d1424 },
  water: { top: 0x1c5a63, deep: 0x0f3640, foam: 0xffe2a8, far: 0x3f8288 },
  // No water to fall in, but people do go off the sides.
  camera: { sides: true },
  motes: { color: 0xffc46b, rise: 22 },
  scenery() {
    const clouds = drift([[260, 190, 1.1, 3], [980, 130, 1.3, -2], [660, 280, 0.8, 2.4]], 0x3f8f92, 0.3);
    const lights = bulbs([[-20, 90, 640, 70, 60], [640, 70, 1300, 90, 60], ...strings(90)], 0x0c2f35, [0xffc46b, 0xff8f5a]);
    const hung = ([[90, 330, 1.05, 0xff9a4d], [270, 240, 0.8, 0xffb95c], [450, 360, 0.7, 0xff7d52], [820, 350, 0.72, 0xffb95c], [1010, 230, 0.85, 0xff7d52], [1190, 340, 1.05, 0xff9a4d]] as const)
      .map(([x, y, size, paper]) => {
        const one = lantern(size, paper);
        // Swings from where its string is fixed.
        one.pivot.set(0, -260);
        one.position.set(x, y - 260 * size);
        return one;
      });
    const view = distant([
      sky(0x0d2f3d, 0x175059, 0x2f7d7c), sun(1020, 170, 62, 0xfff1cf, 0x8fd6c6), clouds.view,
      hills(540, 90, 270, 3, 0x1d5f66), town(620, 150, 46, 0x15474f, 0xffc46b), lights.view, ...hung,
      pool(640, 0xffc46b, 0x1f626a, 0x174b55, 0x0f3640),
    ], 2.4);
    return {
      view,
      update(time) {
        clouds.update(time);
        lights.update(time);
        hung.forEach((one, i) => { one.rotation = Math.sin(time * 0.8 + i * 1.7) * 0.05; });
      },
    };
  },
};
