import { Graphics } from 'pixi.js';
import { WHITE } from '../style';
import { playgroundLandmarks } from './landmarks';
import type { ArenaLook } from './look';
import { cloud, distant, drift, hills, pool, sky, slide } from './scenery';

/** The kids' splash zone, first thing in the morning. */
export const playground: ArenaLook = {
  solidSkin: 'vinyl',
  brittleSkin: 'foam',
  solid: { light: 0x8fa6ff, main: 0x5a78f2, dark: 0x3d56cc, edge: 0x293a92 },
  brittle: [
    { light: 0xffffff, main: 0xfff3d6, dark: 0xf6dba6, edge: 0xb98341 },
    { light: 0xffd0c2, main: 0xffb09c, dark: 0xf58f7b, edge: 0xa94f42 },
  ],
  raft: { light: 0xffd873, main: 0xffad2b, dark: 0xec7f18, edge: 0x9c4b10 },
  water: { top: 0x1fb4ee, deep: 0x0a62b8, foam: 0xffffff, far: 0xb9ecff },
  motes: { color: WHITE, rise: 22 },
  camera: { floor: true },
  landmarks: playgroundLandmarks,
  scenery() {
    const clouds = drift([[120, 150, 0.8, 5], [560, 210, 1, 4], [1050, 140, 0.9, 6]], WHITE, 0.85);
    const rainbow = new Graphics();
    [0xff8f98, 0xffbe78, 0xffec86, 0x9be8a0, 0x86cfff, 0xbfa2f5].forEach((color, i) => {
      rainbow.beginPath().arc(640, 620, 430 - i * 22, Math.PI, Math.PI * 2).stroke({ color, width: 23 });
    });
    const bases = new Graphics();
    cloud(bases, 210, 600, 1.1);
    cloud(bases, 1070, 600, 1.1);
    const brollies = new Graphics();
    for (const [x, y, s, color] of [[96, 590, 1, 0xff7f93], [1190, 586, 1.1, 0xffb14f], [960, 596, 0.7, 0x7fb0ff]] as const) {
      brollies.rect(x - 3 * s, y - 96 * s, 6 * s, 100 * s).fill(0xe8d9ee);
      brollies.moveTo(x - 74 * s, y - 88 * s).quadraticCurveTo(x, y - 178 * s, x + 74 * s, y - 88 * s).closePath().fill(color);
      brollies.moveTo(x - 26 * s, y - 88 * s).quadraticCurveTo(x, y - 178 * s, x + 26 * s, y - 88 * s).closePath().fill(0xfffaf4);
    }
    const view = distant([
      sky(0x58b8ff, 0x9bdcff, 0xffdfe6, 0xffeecf), rainbow, clouds.view, bases, hills(585, 40, 210, 2, 0x8adf9a),
      slide([1330, 250, 1130, 270, 1190, 520, 1010, 590], 52, 0xe2558f, 0xff86b4, 0xffd9e8), pool(592, WHITE, 0x8fe9ee, 0x43c8e8, 0x1fa2dc), brollies,
    ]);
    return { view, update: clouds.update };
  },
};
