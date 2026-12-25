import { Container, Graphics } from 'pixi.js';
import type { ArenaLook } from './look';
import { distant, drift, hills, PAST, pool, sky, sun } from './scenery';

/** Twilight cherry-blossom blocker room. Cobalt tiles, glowing magenta moon, and drifting petals. */
export const blocker: ArenaLook = {
  solidSkin: 'metal',
  brittleSkin: 'crystal',
  solid: { light: 0x7ab0ff, main: 0x3b6ee8, dark: 0x224299, edge: 0x152866 },
  brittle: [
    { light: 0xe6ffff, main: 0x8ceeff, dark: 0x45b8e6, edge: 0x1a6194 },
    { light: 0xd9f7ff, main: 0x72dbff, dark: 0x36a2d9, edge: 0x165180 },
  ],
  raft: { light: 0x7ab0ff, main: 0x3b6ee8, dark: 0x224299, edge: 0x152866 },
  water: { top: 0x3d3478, deep: 0x2a2458, foam: 0xffc7e6, far: 0x625396 },
  // No water to fall in, but people do go off the sides.
  camera: { sides: true },
  motes: { color: 0xff8ec8, rise: -12 },
  scenery() {
    const clouds = drift([[320, 210, 1.15, 3.2], [960, 165, 1.35, -2.4], [640, 310, 0.9, 2.0]], 0x7d6bb3, 0.34);
    const trees = new Container();
    trees.addChild(sakura(140, 610, 1.1), sakura(410, 625, 0.78), sakura(930, 620, 0.86), sakura(1155, 608, 1.15));
    const petals = new Container();
    const layers = [0, 1].map(set => {
      const g = new Graphics();
      for (let i = 0; i < 34; i++) {
        const x = ((i * 523 + set * 271) % (1280 + PAST * 2)) - PAST;
        const y = 60 + ((i * 229 + set * 149) % 520);
        g.ellipse(x, y, 4.5 + (i % 3), 2.4 + (i % 2) * 0.8);
      }
      return petals.addChild(g.fill({ color: set ? 0xffb3dc : 0xff7ec0, alpha: 0.62 }));
    });
    const view = distant([
      sky(0x2b285c, 0x4c4382, 0x6d5da3),
      sun(260, 195, 118, 0xff7ec0, 0xff5da8),
      clouds.view,
      hills(555, 85, 290, 4, 0x3b326e),
      trees,
      hills(620, 38, 190, 9, 0x30295e),
      petals,
      pool(622, 0xff9ad1, 0x4e428a, 0x352c6b, 0x241e4d),
    ], 2.4);
    return {
      view,
      update(time) {
        clouds.update(time);
        layers[0].position.set(Math.sin(time * 0.45) * 26, (time * 9) % 44);
        layers[1].position.set(Math.cos(time * 0.35) * 22, (time * 6.5 + 22) % 44);
      },
    };
  },
};

/** Soft cherry-blossom tree silhouette with curved trunk and layered pink canopy puffs. */
function sakura(x: number, y: number, scale: number): Graphics {
  const g = new Graphics();
  g.moveTo(-14, 0).quadraticCurveTo(-8, -80, -4, -145).lineTo(10, -145).quadraticCurveTo(16, -75, 22, 0).closePath().fill(0x271f4d);
  g.moveTo(0, -110).quadraticCurveTo(-48, -140, -72, -162).moveTo(6, -118).quadraticCurveTo(54, -145, 78, -160)
    .stroke({ color: 0x271f4d, width: 10, cap: 'round' });
  const puffs = [[-78, -168, 44], [-34, -196, 56], [24, -192, 54], [76, -164, 42], [-2, -156, 48]] as const;
  for (const [px, py, r] of puffs) g.circle(px, py + 8, r).fill({ color: 0x8f4c8a, alpha: 0.78 });
  for (const [px, py, r] of puffs) g.circle(px, py - 4, r * 0.88).fill({ color: 0xd97eb4, alpha: 0.82 });
  g.position.set(x, y);
  g.scale.set(scale);
  return g;
}
