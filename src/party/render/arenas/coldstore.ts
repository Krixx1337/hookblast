import { Container, Graphics } from 'pixi.js';
import { gradient } from '../style';
import type { ArenaLook } from './look';
import { distant, PAST, rays } from './scenery';

const FULL = 1280 + PAST * 2;

/** Racks up to the ceiling, with boxes on every shelf but a few. */
function racks(): Graphics {
  const g = new Graphics();
  const boxes = [0x6f66b0, 0x8478c4, 0x5f589e, 0x9a86c8];
  for (let x = -PAST, i = 0; x < 1280 + PAST; x += 58, i++) {
    for (let shelf = 0; shelf < 4; shelf++) {
      const kind = (i * 5 + shelf * 7) % 9;
      if (i % 5 === 4 || kind === 0) continue;
      const tall = 46 + kind * 4;
      const y = 270 + shelf * 112;
      g.roundRect(x + 4, y - tall, 50, tall, 3).fill(boxes[kind % 4]);
      g.rect(x + 25, y - tall, 8, tall).fill({ color: 0xd8ccff, alpha: 0.3 });
    }
  }
  for (let shelf = 0; shelf < 4; shelf++) g.rect(-PAST, 270 + shelf * 112, FULL, 9);
  for (let x = -PAST - 10; x < 1280 + PAST; x += 290) g.rect(x, 130, 12, 590);
  return g.fill(0x2f2c66);
}

/** A big warehouse with the freezer door left open. Dusk between the racks, lamps on, and orange steel to stand on. */
export const coldstore: ArenaLook = {
  solidSkin: 'metal',
  brittleSkin: 'crate',
  solid: { light: 0xffb866, main: 0xf07f2e, dark: 0xb9501c, edge: 0x5a210c },
  brittle: [
    { light: 0xffeec0, main: 0xf0cf86, dark: 0xc0954a, edge: 0x6b4a1c },
    { light: 0xffe6ae, main: 0xe6c078, dark: 0xb48a44, edge: 0x5c3f18 },
  ],
  raft: { light: 0xffb866, main: 0xf07f2e, dark: 0xb9501c, edge: 0x5a210c },
  water: { top: 0x47448c, deep: 0x2a2860, foam: 0xffe0b0, far: 0x6f68b4 },
  // No water to fall in, but people do go off the sides.
  camera: { sides: true },
  motes: { color: 0xfff0d6, rise: -10 },
  scenery() {
    const lamps = Array.from({ length: 12 }, (_, i) => {
      const lamp = new Container();
      lamp.addChild(new Graphics()
        .poly([-34, 96, 34, 96, 170, 640, -170, 640]).fill({ color: 0xfff0c4, alpha: 0.12 })
        .moveTo(0, 0).lineTo(0, 74).stroke({ color: 0x23204f, width: 4 })
        .poly([-13, 72, 13, 72, 38, 98, -38, 98]).fill(0x23204f)
        .ellipse(0, 98, 30, 8).fill(0xfff6da));
      lamp.x = -PAST + 120 + i * 270;
      return lamp;
    });
    const wall = new Graphics().rect(-PAST, -PAST, FULL, PAST + 1).fill(0x34326f)
      .rect(-PAST, 0, FULL, 720).fill(gradient(0x34326f, 0x4a4690, 0x625bab)).rect(-PAST, 719, FULL, PAST).fill(0x2c2a62);
    const view = distant([wall, racks(), new Graphics().rect(-PAST, 640, FULL, PAST).fill(gradient(0x4b4791, 0x2c2a62)), rays(-80, -60, 0xfff0c4), ...lamps], 2.8);
    return {
      view,
      update(time) {
        lamps.forEach((lamp, i) => { lamp.rotation = Math.sin(time * 0.6 + i * 1.3) * 0.03; });
      },
    };
  },
};
