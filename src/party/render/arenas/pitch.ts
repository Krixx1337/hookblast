import { court } from './court';
import type { ArenaLook } from './look';

/** The same stands as centre court, around a mown pitch cut into the ground. */
export const pitch: ArenaLook = {
  ...court,
  solidSkin: 'turf',
  brittleSkin: 'foam',
  // Two stripes of grass, and the earth under them.
  solid: { light: 0x9be25a, main: 0x5fc148, dark: 0x9a6a48, edge: 0x3c2a24 },
};
