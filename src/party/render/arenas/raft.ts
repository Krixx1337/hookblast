import { Graphics } from 'pixi.js';
import { WHITE } from '../style';
import type { ArenaLook } from './look';
import { arch, distant, drift, palm, pool, rays, ringFloat, sky, slide, sun } from './scenery';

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
    const clouds = drift([[160, 175, 1.1, 5], [700, 120, 0.6, 8], [1010, 260, 0.9, 6], [420, 300, 0.5, 9]]);
    const birds = new Graphics();
    for (const [x, y, s] of [[508, 182, 15], [557, 161, 11], [586, 190, 9]]) {
      birds.moveTo(x - s, y).quadraticCurveTo(x - s / 2, y - 5, x, y + s / 3).quadraticCurveTo(x + s / 2, y - 6, x + s, y - 3)
        .stroke({ color: WHITE, width: 3, cap: 'round' });
    }
    const view = distant([
      sky(0x0a8fee, 0x3cbcfa, 0xa8ecff, 0xd6f8ff), sun(1110, 110, 50, 0xfffbd0, 0xfffce0), rays(1110, 110, WHITE), clouds.view, birds,
      slide([1330, 330, 1080, 330, 1160, 545, 900, 560], 58, 0xf0a51e, 0xffc940, 0xfff2b0),
      slide([-60, 420, 140, 400, 130, 545, 330, 566], 44, 0xe2558f, 0xff86b4, 0xffd9e8),
      pool(560, WHITE, 0x7fe9ee, 0x35c6e8, 0x1a9fdc),
      arch(640, 600, 215, 62, [0x25c3dd, 0x25c3dd, 0xf2fdff]), palm(58, 610, 1.3, 0xc98d5e, 0x3fb873), palm(176, 584, 0.72, 0xd6a27a, 0x66c98d), palm(1222, 604, 1.12, 0xc98d5e, 0x3fb873),
      ringFloat(350, 612, 52, 0xff6f7d, 0xfff6ea), ringFloat(1010, 602, 38, 0xffcf45, 0xfff6ea),
    ]);
    return { view, update: clouds.update };
  },
};
