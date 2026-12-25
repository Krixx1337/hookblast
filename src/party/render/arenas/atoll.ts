import { WHITE } from '../style';
import type { ArenaLook } from './look';
import { distant, drift, hills, palm, pool, rays, sky, sun } from './scenery';

/** Coral lagoon court. Bright tropical turquoise sky, warm boardwalk timber, and sunlit palm islets. */
export const atoll: ArenaLook = {
  solidSkin: 'wood',
  brittleSkin: 'foam',
  solid: { light: 0xf7dbb8, main: 0xd9ab75, dark: 0xb07e4a, edge: 0x6b4522 },
  brittle: [
    { light: 0xffd6cc, main: 0xff9480, dark: 0xd96452, edge: 0x853227 },
    { light: 0xffffff, main: 0xe6fbf7, dark: 0xb3e8e0, edge: 0x4b9991 },
  ],
  raft: { light: 0x85f2e6, main: 0x2cc9bd, dark: 0x169691, edge: 0x0c595c },
  water: { top: 0x24d6d0, deep: 0x0d7fa3, foam: 0xffffff, far: 0xaef7f0 },
  scenery() {
    const clouds = drift([[260, 170, 0.9, 5], [760, 130, 1.05, 4], [1120, 210, 0.75, 6]], WHITE, 0.85);
    const palms = [
      palm(120, 560, 0.95, 0xd4ad82, 0x6bd49c),
      palm(215, 565, 0.7, 0xd4ad82, 0x7ee0aa),
      palm(1080, 565, 0.75, 0xd4ad82, 0x7ee0aa),
      palm(1175, 558, 1.0, 0xd4ad82, 0x6bd49c),
    ];
    const view = distant([
      sky(0x1da8e0, 0x4cd0f2, 0x9ceeff, 0xdbfcff),
      sun(220, 120, 56, 0xfff8c7, 0xfff0a6),
      rays(220, 120, WHITE),
      clouds.view,
      hills(552, 42, 340, 3, 0xf2d5a0),
      ...palms,
      pool(558, WHITE, 0x7bf0eb, 0x35d4db, 0x16a8c4),
    ], 2.2);
    return { view, update: clouds.update };
  },
};
