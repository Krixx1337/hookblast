import { Container, Graphics } from 'pixi.js';
import { gradient, INK, mix, WHITE } from '../style';
import type { ArenaLook } from './look';
import { distant, drift, hills, pool, sky, sun } from './scenery';

/** Twilight temple spire. Deep indigo dusk, layered pagoda eaves, and warm paper-lantern motes. */
export const pagoda: ArenaLook = {
  // Dark red lacquer is what lasts, bamboo is what can be cut, bronze is what comes down.
  solidSkin: 'wood',
  brittleSkin: 'bamboo',
  loadSkin: 'bell',
  solid: { light: 0xe2604c, main: 0x92262e, dark: 0x5c1626, edge: 0x260a18 },
  brittle: [
    { light: 0xf4f7d8, main: 0xd9e3a8, dark: 0xaab878, edge: 0x546338 },
    { light: 0xdff0c4, main: 0xb2cf86, dark: 0x82a35c, edge: 0x3f542a },
  ],
  raft: { light: 0xff8a7a, main: 0xd93838, dark: 0x9e1d26, edge: 0x520d16 },
  water: { top: 0x265b78, deep: 0x122845, foam: 0xffead6, far: 0x7c6f94 },
  motes: { color: 0xffcf70, rise: 10 },
  scenery() {
    const mistHigh = drift([[260, 290, 1.5, 4], [940, 250, 1.4, -3]], 0x7d628c, 0.32);
    const mistLow = drift([[180, 560, 1.8, -4], [740, 580, 2.0, 5], [1160, 540, 1.5, 4]], 0x94799e, 0.4);
    const spire = new Container();
    spire.addChild(tier(170, 590, 0.9, 0x3d2e5c), tier(1110, 595, 1.05, 0x332650));
    const view = distant([
      sky(0x1f1d45, 0x3a2a5e, 0x6b4574, 0xa86f84),
      sun(980, 175, 66, 0xffe9c7, 0xd99e9a),
      mistHigh.view,
      hills(540, 95, 290, 7, 0x4b3869),
      spire,
      hills(620, 42, 180, 3, 0x5e4675),
      mistLow.view,
      pool(638, 0xffd7b5, 0x78567f, 0x4a3869, 0x29234f),
    ], 3.2);
    return {
      view,
      update(time) {
        mistHigh.update(time);
        mistLow.update(time);
      },
    };
  },
};

/** Layered upturned pagoda eaves silhouette with a thin finial spire. */
function tier(x: number, y: number, scale: number, color: number): Graphics {
  const g = new Graphics();
  const top = mix(color, WHITE, 0.14);
  const dark = mix(color, INK, 0.25);
  for (let i = 0; i < 4; i++) {
    const w = 135 - i * 24;
    const base = -i * 86;
    g.rect(-w * 0.48, base - 76, w * 0.96, 76).fill(gradient(top, color, dark));
    g.moveTo(-w - 28, base - 58)
      .quadraticCurveTo(-w * 0.45, base - 64, 0, base - 102)
      .quadraticCurveTo(w * 0.45, base - 64, w + 28, base - 58)
      .quadraticCurveTo(w * 0.5, base - 44, 0, base - 54)
      .quadraticCurveTo(-w * 0.5, base - 44, -w - 28, base - 58)
      .closePath().fill(dark);
  }
  g.moveTo(0, -340).lineTo(0, -408).stroke({ color: dark, width: 6, cap: 'round' });
  g.position.set(x, y);
  g.scale.set(scale);
  return g;
}
