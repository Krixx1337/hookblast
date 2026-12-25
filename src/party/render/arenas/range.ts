import { Graphics } from 'pixi.js';
import { WHITE } from '../style';
import type { ArenaLook } from './look';
import { distant, PAST, sky } from './scenery';

/** Tactical test hall. Matte steel-grey surfaces, soft studio-slate backdrop, and calibration arcs. */
export const range: ArenaLook = {
  solidSkin: 'metal',
  brittleSkin: 'foam',
  solid: { light: 0xf2f5fa, main: 0xd5dde8, dark: 0xa8b5c7, edge: 0x4b5a78 },
  brittle: [
    { light: 0xffd9bd, main: 0xf59d62, dark: 0xc97038, edge: 0x733816 },
    { light: 0xffffff, main: 0xe3e9f2, dark: 0xbcc7d9, edge: 0x5b6a85 },
  ],
  raft: { light: 0xb8d4f2, main: 0x6b96c7, dark: 0x446c9c, edge: 0x243e61 },
  water: { top: 0x458cb8, deep: 0x224c70, foam: 0xf2f8ff, far: 0xb5c7d9 },
  scenery() {
    const bands = new Graphics();
    const step = 160;
    const first = -Math.ceil(PAST / step) * step;
    for (let x = first, i = 0; x <= 1280 + PAST; x += step, i++) {
      if (i % 2 === 0) bands.rect(x, -PAST, step, 720 + PAST * 2).fill({ color: WHITE, alpha: 0.06 });
      bands.moveTo(x, -PAST).lineTo(x, 720 + PAST).stroke({ color: 0xc8d6e6, width: 1.5, alpha: 0.2 });
    }
    const arcs = new Graphics();
    for (const r of [180, 320, 460, 600]) {
      arcs.circle(640, 360, r).stroke({ color: 0xdce6f2, width: 2.5, alpha: 0.18 });
    }
    arcs.moveTo(640, 40).lineTo(640, 680).moveTo(140, 360).lineTo(1140, 360)
      .stroke({ color: 0xdce6f2, width: 1.5, alpha: 0.16 });
    const floor = new Graphics()
      .rect(-PAST, 616, 1280 + PAST * 2, PAST).fill(0x7c8ca3)
      .rect(-PAST, 616, 1280 + PAST * 2, 6).fill({ color: WHITE, alpha: 0.3 });
    const view = distant([
      sky(0x526075, 0x6b7a91, 0x8a99ad, 0xadb9c9),
      bands,
      arcs,
      floor,
    ], 2.0);
    return { view };
  },
};
