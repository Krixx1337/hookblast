import { Container, Graphics } from 'pixi.js';
import { gradient, INK, mix, WHITE } from '../style';
import type { ArenaLook } from './look';
import { bulbs, distant, drift, hills, pool, sky, strings } from './scenery';

/** The birthday party. The backdrop is one hazy blue, so cream, chocolate and all four gummies stand out. */
export const cake: ArenaLook = {
  solidSkin: 'vinyl',
  brittleSkin: 'pastry',
  // The plate: blue china, the one thing here nobody could eat.
  solid: { light: 0xa9bcff, main: 0x5673ec, dark: 0x3449bd, edge: 0x1a2468 },
  brittle: [
    { light: 0xd2f8e4, main: 0x9fe6c8, dark: 0x6cc3a4, edge: 0x8a5a35 },
    { light: 0xffffff, main: 0xfff3dc, dark: 0xf0cf9f, edge: 0x8a5a35 },
  ],
  raft: { light: 0xffc3b0, main: 0xff9a86, dark: 0xee705f, edge: 0x8a4a35 },
  water: { top: 0x1fa5ea, deep: 0x0d4a9c, foam: 0xf2fbff, far: 0x9fd8f2 },
  motes: { color: 0xffffff, rise: 8 },
  scenery() {
    const clouds = drift([[240, 250, 1.1, 5], [760, 180, 1.3, 4], [1120, 310, 1, 6]], 0x86bfdf, 0.7);
    const lights = bulbs(
      [...strings(70), [-20, 70, 420, 70, 46], [420, 70, 860, 70, 46], [860, 70, 1300, 70, 46]],
      0x3f7fae, [0xffe6a8, 0xffc4cf, 0xd6f7ff],
    );
    const balloons = new Container();
    const floating = [[110, 330, 1, 0xb9a6d2], [190, 250, 0.8, 0xbccfcb], [1090, 240, 0.85, 0xa3aede], [1180, 320, 1.05, 0x9ad0d2]].map(([x, y, scale, color]) => {
      const g = balloons.addChild(balloon(color));
      g.position.set(x, y);
      g.scale.set(scale);
      return { g, y };
    });
    const view = distant([
      sky(0x2f74b0, 0x4a96c8, 0x7cbcdc, 0xaad9e6), clouds.view, lights.view, balloons,
      hills(560, 60, 260, 2, 0x7fb3d6), cupcake(300, 640, 0.75, 0xb0b4d8), cupcake(640, 655, 0.95, 0xa9c9dc), cupcake(985, 642, 0.8, 0xa9b4dd),
      hills(620, 34, 150, 5, 0x8fc6de), pool(640, 0xe4f6fb, 0x8fcbe2, 0x5aa9d2, 0x3a86bd),
    ], 4);
    return {
      view,
      update(time) {
        clouds.update(time);
        lights.update(time);
        floating.forEach(({ g, y }, i) => {
          g.y = y + Math.sin(time * 0.6 + i * 1.9) * 12;
          g.rotation = Math.sin(time * 0.45 + i) * 0.06;
        });
      },
    };
  },
};

function balloon(color: number): Graphics {
  const g = new Graphics().moveTo(0, 52).quadraticCurveTo(14, 100, -4, 150).stroke({ color: mix(color, WHITE, 0.4), width: 2.5 });
  g.poly([-8, 60, 8, 60, 0, 48]).fill(mix(color, INK, 0.2));
  return g.ellipse(0, 0, 42, 52).fill(gradient(mix(color, WHITE, 0.35), color, mix(color, INK, 0.14))).ellipse(-15, -20, 8, 14).fill({ color: WHITE, alpha: 0.5 });
}

/** Pointed and round all over: nothing back here may look like a floor. */
function cupcake(x: number, y: number, scale: number, color: number): Graphics {
  const g = new Graphics().poly([-70, -40, 70, -40, 52, 60, -52, 60]).fill(gradient(0x7f93bd, 0x6d8fc0));
  for (const [r, up] of [[80, 44], [60, 88], [38, 126]]) {
    g.ellipse(0, -up, r, r * 0.46).fill(gradient(mix(color, WHITE, 0.35), color, mix(color, INK, 0.1)));
  }
  g.moveTo(-22, -136).quadraticCurveTo(-4, -160, 4, -186).quadraticCurveTo(12, -156, 22, -136).fill(mix(color, WHITE, 0.3)).circle(2, -184, 14).fill(0xc096b4);
  g.position.set(x, y);
  g.scale.set(scale);
  return g;
}
