import { Graphics } from 'pixi.js';
import { WHITE } from '../style';
import type { ArenaLook } from './look';
import { distant, drift, PAST, pool, sky, sun } from './scenery';

/** Harbor cranes. Crisp morning sky, red girders, crates of cargo, and distant port crane silhouettes. */
export const towers: ArenaLook = {
  solidSkin: 'metal',
  brittleSkin: 'crate',
  solid: { light: 0xd97a68, main: 0xa3403a, dark: 0x702730, edge: 0x35131f },
  brittle: [
    { light: 0xffe2b8, main: 0xe8b068, dark: 0xbd803c, edge: 0x6e4318 },
    { light: 0xffdca4, main: 0xe0ad6a, dark: 0xb27a40, edge: 0x5e3a18 },
  ],
  raft: { light: 0xffa885, main: 0xe36240, dark: 0xb03c23, edge: 0x661d10 },
  water: { top: 0x1c699e, deep: 0x0c2e59, foam: 0xf2fbff, far: 0x8ebad4 },
  scenery() {
    const clouds = drift([[180, 160, 0.9, 5], [760, 130, 1.1, 4], [1140, 210, 0.8, 6]], WHITE, 0.85);
    const skyline = new Graphics();
    for (let x = -PAST, i = 0; x < 1280 + PAST; x += 130, i++) {
      const h = 65 + (i * 37 % 75);
      skyline.rect(x, 585 - h, 112, h + 20).fill(0x7ca2bf);
    }
    const cranes = new Graphics();
    for (const [x, dir, h] of [[190, 1, 310], [1070, -1, 340], [-180, 1, 290], [1460, -1, 290]] as const) {
      const top = 585 - h;
      cranes.moveTo(x - 18, 585).lineTo(x - 10, top).lineTo(x + 10, top).lineTo(x + 18, 585);
      for (let y = top + 34; y < 580; y += 38) cranes.moveTo(x - 14, y).lineTo(x + 14, y - 24);
      cranes.moveTo(x - dir * 70, top + 28).lineTo(x + dir * 210, top - 62).lineTo(x, top - 28).closePath();
      cranes.moveTo(x + dir * 185, top - 52).lineTo(x + dir * 185, top + 65);
    }
    cranes.stroke({ color: 0x5c82a3, width: 6, join: 'round' });
    const view = distant([
      sky(0x4c95cf, 0x7cb8e0, 0xb8dcf0, 0xe4f2f7),
      sun(1060, 115, 52, 0xfffce0, 0xfff4c2),
      clouds.view,
      skyline,
      cranes,
      pool(582, 0xe8f7ff, 0x559bc4, 0x2d6d9e, 0x174573),
    ]);
    return { view, update: clouds.update };
  },
};
