import { Graphics } from 'pixi.js';
import { WHITE } from '../style';
import type { ArenaLook } from './look';
import { bulbs, distant, PAST, sky, strings } from './scenery';

/** Night arcade stadium. Floodlight towers, glowing beams, and distant stadium stands. */
export const pinpitch: ArenaLook = {
  solidSkin: 'metal',
  brittleSkin: 'foam',
  solid: { light: 0x6ed4c2, main: 0x2a8f88, dark: 0x195e61, edge: 0x0d333b },
  brittle: [
    { light: 0xffd1e6, main: 0xff7fb8, dark: 0xd44a88, edge: 0x7a1c4a },
    { light: 0xfff0b3, main: 0xffc847, dark: 0xd4941e, edge: 0x7a4e0c },
  ],
  raft: { light: 0x99b8ff, main: 0x4d74eb, dark: 0x2b49b0, edge: 0x15276b },
  water: { top: 0x2675b8, deep: 0x0e2c5c, foam: 0xe6f7ff, far: 0x6488b8 },
  motes: { color: 0xfff0a6, rise: 9 },
  scenery() {
    const stands = new Graphics()
      .moveTo(-PAST, 720).lineTo(-PAST, 470).quadraticCurveTo(640, 390, 1280 + PAST, 470)
      .lineTo(1280 + PAST, 720).closePath().fill(0x1b2754);
    for (let row = 0; row < 3; row++) {
      const y = 475 + row * 48;
      stands.rect(-PAST, y, 1280 + PAST * 2, 10).fill({ color: 0x3b5294, alpha: 0.45 });
    }
    const towers = new Graphics();
    const beams = [175, 1105].map(tx => {
      towers.rect(tx - 10, 140, 20, 440).fill(0x233366);
      towers.roundRect(tx - 46, 108, 92, 38, 8).fill(0x3a4f8a);
      for (let i = -2; i <= 2; i++) towers.circle(tx + i * 16, 127, 6).fill(0xfff6cc);
      const aim = tx < 640 ? 520 : 760;
      return new Graphics()
        .poly([tx - 38, 144, tx + 38, 144, aim + 260, 720, aim - 260, 720])
        .fill({ color: 0xdff6ff, alpha: 0.11 });
    });
    const lights = bulbs(
      [...strings(54), [-20, 54, 420, 40, 36], [420, 40, 860, 40, 36], [860, 40, 1300, 54, 36]],
      0x344a85, [0xffe07a, 0xff7fc4, 0x7affea, WHITE],
    );
    const view = distant([
      sky(0x0e1433, 0x192452, 0x263870, 0x354d8a),
      ...beams,
      towers,
      stands,
      lights.view,
    ], 2.4);
    return {
      view,
      update(time) {
        lights.update(time);
        beams.forEach((b, i) => { b.alpha = 0.8 + 0.2 * Math.sin(time * 1.4 + i * 2.2); });
      },
    };
  },
};
