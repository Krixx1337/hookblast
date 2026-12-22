import { Container, Graphics } from 'pixi.js';
import { WHITE } from '../style';
import type { ArenaLook } from './look';
import { cloud, drift, hills, pool, sky, slide } from './scenery';

/** The kids' splash zone, first thing in the morning. */
export const playground: ArenaLook = {
  solid: { light: 0x8fa6ff, main: 0x5a78f2, dark: 0x3d56cc, edge: 0x293a92 },
  brittle: [
    { light: 0xffffff, main: 0xfff3d6, dark: 0xf6dba6, edge: 0xb98341 },
    { light: 0xffd0c2, main: 0xffb09c, dark: 0xf58f7b, edge: 0xa94f42 },
  ],
  raft: { light: 0xffd873, main: 0xffad2b, dark: 0xec7f18, edge: 0x9c4b10 },
  water: { top: 0x1fb4ee, deep: 0x0a62b8, foam: 0xffffff, far: 0xb9ecff },
  motes: { color: WHITE, rise: 22 },
  scenery() {
    const view = new Container();
    const clouds = drift([[120, 150, 0.8, 5], [560, 210, 1, 4], [1050, 140, 0.9, 6]], WHITE, 0.85);
    const rainbow = new Graphics();
    [0xffc0c0, 0xffdcb0, 0xfff5b8, 0xc8f2c4, 0xbfe4ff, 0xdccdfb].forEach((color, i) => {
      rainbow.beginPath().arc(640, 620, 430 - i * 22, Math.PI, Math.PI * 2).stroke({ color, width: 23 });
    });
    const bases = new Graphics();
    cloud(bases, 210, 600, 1.1);
    cloud(bases, 1070, 600, 1.1);
    const brollies = new Graphics();
    for (const [x, y, s, color] of [[96, 590, 1, 0xffb3bd], [1190, 586, 1.1, 0xffcf96], [960, 596, 0.7, 0xb9d4ff]] as const) {
      brollies.rect(x - 3 * s, y - 96 * s, 6 * s, 100 * s).fill(0xe8d9ee);
      brollies.moveTo(x - 74 * s, y - 88 * s).quadraticCurveTo(x, y - 178 * s, x + 74 * s, y - 88 * s).closePath().fill(color);
      brollies.moveTo(x - 26 * s, y - 88 * s).quadraticCurveTo(x, y - 178 * s, x + 26 * s, y - 88 * s).closePath().fill(0xfffaf4);
    }
    view.addChild(
      sky(0xa9dcff, 0xcdeaff, 0xffeef2, 0xfff4e6), rainbow, clouds.view, bases, hills(585, 40, 210, 2, 0xc8efc6),
      slide([1330, 250, 1130, 270, 1190, 520, 1010, 590], 40, 0xf3c3d8, 0xfbd6e6, 0xfff2f8), pool(592, WHITE, 0xb4eef2, 0x84ddee, 0x62cbe8), brollies,
    );
    return { view, update: clouds.update };
  },
};
