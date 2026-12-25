import { Container, Graphics } from 'pixi.js';
import { gradient, INK, mix, WHITE } from '../style';
import type { ArenaLook } from './look';
import { distant, drift, hills, PAST, pool, sky, sun } from './scenery';

/** The bamboo garden at dusk. Everything back here is dim, cool and upright, so bright gummies, floors and boomerangs stand out. */
export const grove: ArenaLook = {
  // Cold grey stone is what lasts, warm green bamboo is what can be cut.
  garden: true,
  solidSkin: 'stone',
  brittleSkin: 'bamboo',
  solid: { light: 0xc3cbdc, main: 0x8791aa, dark: 0x565f7d, edge: 0x232a45 },
  brittle: [
    { light: 0xffffff, main: 0xfff4df, dark: 0xeed3a6, edge: 0x8d5a3c },
    { light: 0xffd9bd, main: 0xffb98c, dark: 0xee9068, edge: 0x8d4a34 },
  ],
  raft: { light: 0xffb59c, main: 0xf4694f, dark: 0xc93f3c, edge: 0x701f30 },
  water: { top: 0x1d8fa8, deep: 0x0c4468, foam: 0xe8fbff, far: 0x86bcc4 },
  motes: { color: 0xfff0a0, rise: 7 },
  scenery() {
    const low = drift([[160, 560, 1.7, 5], [700, 590, 2, -4], [1150, 550, 1.6, 6]], 0x86b9bf, 0.42);
    const high = drift([[380, 330, 1.5, -4], [1000, 280, 1.4, 5]], 0x6fa5b0, 0.3);
    const lanterns = new Container();
    const swinging = [[92, 150, 1], [262, 96, 0.72], [1012, 104, 0.78], [1196, 168, 1.05]].map(([x, long, scale], i) => {
      const g = lanterns.addChild(lantern(long / scale, i % 2 ? 0xb08d74 : 0xa8706c));
      g.position.set(x, -20);
      g.scale.set(scale);
      return g;
    });
    const view = distant([
      sky(0x245068, 0x33708a, 0x5795a2, 0x8fbfba), sun(640, 250, 96, 0x8dbdba, 0x86b8ba),
      stalks(74, 3, 0x4d8795, 13), high.view, stalks(118, 11, 0x3f7686, 21), hills(640, 46, 220, 4, 0x5f9aa0), low.view,
      pool(650, 0xc9e8e6, 0x79b0b4, 0x4d8f9f, 0x34788c), stalks(190, 29, 0x31667a, 30), lanterns,
    ], 3.4);
    return {
      view,
      update(time) {
        low.update(time);
        high.update(time);
        swinging.forEach((g, i) => { g.rotation = Math.sin(time * 0.7 + i * 1.7) * 0.05; });
      },
    };
  },
};

/** A stand of bamboo, wider apart in the middle. Joints are only thin lines, never a ledge. */
function stalks(step: number, seed: number, color: number, width: number): Graphics {
  const g = new Graphics();
  const count = Math.ceil((1280 + PAST * 2) / step);
  for (let i = 0; i < count; i++) {
    const roll = (n: number) => ((i * 0.618 + seed * 0.37) * n) % 1;
    const x = -PAST + (i + roll(1.7) * 0.8) * step;
    // The nearest ones stay out of the fight.
    if (width > 25 && x > 230 && x < 1050) continue;
    const thick = width * (0.75 + roll(2.3) * 0.5);
    const lean = (roll(3.1) - 0.5) * 70;
    const at = (y: number) => x + lean * (1 - y / 740);
    g.poly([at(-80) - thick / 2, -80, at(-80) + thick / 2, -80, at(740) + thick / 2, 740, at(740) - thick / 2, 740]).fill(color);
    g.poly([at(-80) - thick * 0.3, -80, at(-80) - thick * 0.05, -80, at(740) - thick * 0.05, 740, at(740) - thick * 0.3, 740]).fill({ color: mix(color, WHITE, 0.3), alpha: 0.5 });
    for (let y = -30 + roll(5.3) * 90; y < 700; y += 92 + thick * 1.6) {
      g.moveTo(at(y) - thick / 2, y).lineTo(at(y) + thick / 2, y).stroke({ color: mix(color, INK, 0.3), width: 3 });
      if (roll(y * 0.13) < 0.55) continue;
      const side = roll(y * 0.07) < 0.5 ? -1 : 1;
      for (const [reach, droop] of [[62, 34], [46, 58]]) {
        g.moveTo(at(y), y).quadraticCurveTo(at(y) + side * reach * 0.6, y - 6, at(y) + side * reach, y + droop)
          .quadraticCurveTo(at(y) + side * reach * 0.4, y + droop * 0.7, at(y), y).fill(mix(color, WHITE, 0.1));
      }
    }
  }
  return g;
}

/** Round, so nobody takes one for a floor. It hangs from above the picture. */
function lantern(long: number, color: number): Graphics {
  const g = new Graphics().moveTo(0, 0).lineTo(0, long).stroke({ color: 0x24485c, width: 3 });
  const y = long + 40;
  g.circle(0, y, 92).fill({ color, alpha: 0.1 }).circle(0, y, 64).fill({ color, alpha: 0.12 });
  g.ellipse(0, y, 38, 42).fill(gradient(mix(color, WHITE, 0.25), color, mix(color, INK, 0.12)));
  for (const half of [14, 28]) g.ellipse(0, y, half, 42).stroke({ color: mix(color, INK, 0.2), width: 2, alpha: 0.5 });
  return g.moveTo(0, y + 42).lineTo(0, y + 74).stroke({ color, width: 5, cap: 'round' });
}
