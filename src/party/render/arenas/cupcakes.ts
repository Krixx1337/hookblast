import { Container, Graphics } from 'pixi.js';
import { gradient, INK, mix, WHITE } from '../style';
import type { ArenaLook } from './look';
import { bulbs, distant, drift, hills, pool, sky, strings } from './scenery';

/** Pastel patisserie. Strawberry-cream sister palette to cake with berry-rose sky and frosted silhouettes. */
export const cupcakes: ArenaLook = {
  solidSkin: 'vinyl',
  brittleSkin: 'pastry',
  solid: { light: 0xffc2d9, main: 0xeb6fa0, dark: 0xc2487b, edge: 0x752148 },
  brittle: [
    { light: 0xffffff, main: 0xfff2e0, dark: 0xf0cfa8, edge: 0x8f5934 },
    { light: 0xffd9e8, main: 0xffa8c8, dark: 0xe07aa2, edge: 0x8a385b },
  ],
  raft: { light: 0xffe3a8, main: 0xf7b95c, dark: 0xd48b31, edge: 0x7d4b12 },
  water: { top: 0x40b8d9, deep: 0x1b6699, foam: 0xfff5f8, far: 0xf5c9d8 },
  motes: { color: 0xfff5d6, rise: 8 },
  scenery() {
    const clouds = drift([[210, 230, 1.05, 5], [790, 175, 1.25, 4], [1110, 290, 0.95, 6]], 0xfce0e8, 0.65);
    const lights = bulbs(
      [...strings(68), [-20, 68, 420, 68, 44], [420, 68, 860, 68, 44], [860, 68, 1300, 68, 44]],
      0xa65a7d, [0xfff0b8, 0xffc7da, 0xdff7e8],
    );
    const macarons = new Container();
    const floating = [[125, 310, 0.9, 0xf2b6c8], [210, 235, 0.72, 0xf7dca8], [1075, 240, 0.8, 0xc7e8d8], [1165, 315, 0.95, 0xe8b8dc]].map(([x, y, scale, color]) => {
      const g = macarons.addChild(macaron(color));
      g.position.set(x, y);
      g.scale.set(scale);
      return { g, y };
    });
    const view = distant([
      sky(0x9e4b73, 0xc77596, 0xe8a7ba, 0xf7d6db),
      clouds.view,
      lights.view,
      macarons,
      hills(565, 56, 250, 4, 0xd999ae),
      frosting(310, 638, 0.78, 0xf2bdd0),
      frosting(640, 650, 0.92, 0xfae6c5),
      frosting(975, 640, 0.8, 0xd4eadb),
      hills(622, 32, 160, 7, 0xe6b0c0),
      pool(642, 0xfff2f6, 0xe3a8be, 0xbd7898, 0x945275),
    ], 3.8);
    return {
      view,
      update(time) {
        clouds.update(time);
        lights.update(time);
        floating.forEach(({ g, y }, i) => {
          g.y = y + Math.sin(time * 0.65 + i * 1.8) * 11;
          g.rotation = Math.sin(time * 0.5 + i) * 0.08;
        });
      },
    };
  },
};

function macaron(color: number): Graphics {
  const g = new Graphics();
  g.ellipse(0, -14, 44, 18).fill(gradient(mix(color, WHITE, 0.3), color, mix(color, INK, 0.1)));
  g.roundRect(-42, -5, 84, 12, 6).fill(0xfff5e6);
  g.ellipse(0, 14, 44, 18).fill(gradient(color, mix(color, INK, 0.16)));
  return g;
}

function frosting(x: number, y: number, scale: number, color: number): Graphics {
  const g = new Graphics().poly([-68, -40, 68, -40, 50, 60, -50, 60]).fill(gradient(0xd696aa, 0xb8758e));
  for (const [r, up] of [[78, 44], [58, 86], [36, 124]]) {
    g.ellipse(0, -up, r, r * 0.45).fill(gradient(mix(color, WHITE, 0.35), color, mix(color, INK, 0.1)));
  }
  g.circle(0, -158, 15).fill(0xd96888);
  g.position.set(x, y);
  g.scale.set(scale);
  return g;
}
