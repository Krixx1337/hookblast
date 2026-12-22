import { Container, Graphics } from 'pixi.js';
import { WHITE } from '../style';
import type { ArenaLook } from './look';
import { drift, palm, pool, ringFloat, sky, slide, sun } from './scenery';

/** High noon at the main pool. */
export const raft: ArenaLook = {
  solid: { light: 0xffc04a, main: 0xff8420, dark: 0xf2501f, edge: 0xb53a17 },
  brittle: [
    { light: 0xfff6d8, main: 0xffe7a6, dark: 0xffcf74, edge: 0xc9782a },
    { light: 0xffcfa0, main: 0xffae66, dark: 0xff9148, edge: 0xb9521d },
  ],
  raft: { light: 0x6fe0ff, main: 0x24b4f0, dark: 0x1188cc, edge: 0x0d5c96 },
  water: { top: 0x1fb4ee, deep: 0x0a62b8, foam: 0xffffff, far: 0xb9ecff },
  scenery() {
    const view = new Container();
    const clouds = drift([[160, 175, 1.1, 5], [700, 120, 0.6, 8], [1010, 260, 0.9, 6], [420, 300, 0.5, 9]]);
    const birds = new Graphics();
    for (const [x, y, s] of [[508, 182, 15], [557, 161, 11], [586, 190, 9]]) {
      birds.moveTo(x - s, y).quadraticCurveTo(x - s / 2, y - 5, x, y + s / 3).quadraticCurveTo(x + s / 2, y - 6, x + s, y - 3)
        .stroke({ color: WHITE, width: 3, cap: 'round' });
    }
    view.addChild(
      sky(0x36bdfb, 0x86e0ff, 0xd9f9ff, 0xd9f9ff), sun(1110, 120, 48, 0xfff8b8, 0xfffce0), clouds.view, birds,
      slide([1330, 330, 1080, 330, 1160, 545, 900, 560], 46, 0x7cc9ea, 0x9fdcf5, 0xd9f6ff),
      slide([-60, 420, 140, 400, 130, 545, 330, 566], 34, 0xf2b8a6, 0xffcfbd, 0xfff0e6),
      pool(560, WHITE, 0xa4f1ee, 0x62dcea, 0x3cc4e6),
      palm(58, 600, 1.2, 0x74c6d3, 0x63cfc4), palm(168, 580, 0.68, 0x8fd6dc, 0x86dccf), palm(1226, 596, 1, 0x74c6d3, 0x63cfc4),
      ringFloat(372, 588, 40, 0xffb9a0, 0xfffaf0), ringFloat(836, 582, 30, 0xffd98f, 0xfffaf0),
    );
    return { view, update: clouds.update };
  },
};
