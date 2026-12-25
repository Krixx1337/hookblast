import { WHITE } from '../style';
import { playgroundLandmarks } from './landmarks';
import type { ArenaLook, TileLook } from './look';
import { distant, drift, hills, pool, sky } from './scenery';

/*
 * Six places under one sky. What lasts is always the deeper and cooler of the two, what breaks the paler or warmer one,
 * and nothing is as orange as floor that is about to fall.
 */

const springWorks: TileLook = {
  solidSkin: 'metal',
  brittleSkin: 'crate',
  solid: { light: 0xadc3da, main: 0x6d86a5, dark: 0x4a607e, edge: 0x26354d },
  brittle: [
    { light: 0xffe4b4, main: 0xf0bf7c, dark: 0xbb8444, edge: 0x643c1a },
    { light: 0xffdaa2, main: 0xe6b06a, dark: 0xb27a3e, edge: 0x5c3818 },
  ],
};

const lagoon: TileLook = {
  solidSkin: 'vinyl',
  brittleSkin: 'foam',
  solid: { light: 0x8fa6ff, main: 0x5a78f2, dark: 0x3d56cc, edge: 0x293a92 },
  brittle: [
    { light: 0xffffff, main: 0xfff3d6, dark: 0xf6dba6, edge: 0xb98341 },
    { light: 0xffd0c2, main: 0xffb09c, dark: 0xf58f7b, edge: 0xa94f42 },
  ],
};

const picnicHill: TileLook = {
  solidSkin: 'turf',
  brittleSkin: 'pastry',
  solid: { light: 0x93dc5e, main: 0x5fbf50, dark: 0x9a6f50, edge: 0x3f2d28 },
  brittle: [
    // Icing, then sponge.
    { light: 0xffbdd8, main: 0xff94c0, dark: 0xdc6699, edge: 0x8a4a4a },
    { light: 0xffffff, main: 0xfff0d2, dark: 0xefcb98, edge: 0x8a5a3c },
  ],
};

const bellTemple: TileLook = {
  solidSkin: 'stone',
  brittleSkin: 'bamboo',
  loadSkin: 'bell',
  solid: { light: 0xd8ccbc, main: 0xa39687, dark: 0x71665d, edge: 0x352c2e },
  // Bamboo has its own.
  brittle: lagoon.brittle,
};

const hotQuarry: TileLook = {
  solidSkin: 'basalt',
  brittleSkin: 'crust',
  solid: { light: 0x8b7fa3, main: 0x574d6c, dark: 0x382f49, edge: 0x1d1729 },
  brittle: [
    // What glows between the plates, then the plates.
    { light: 0xffae48, main: 0xd24638, dark: 0x942c1c, edge: 0x35100e },
    { light: 0xbd7c74, main: 0x985450, dark: 0x623235, edge: 0x35100e },
  ],
  tough: { light: 0xffae48, main: 0x5c2c34, dark: 0x3d1a20, edge: 0x200b10 },
};

const iceVault: TileLook = {
  solidSkin: 'ice',
  brittleSkin: 'crystal',
  solid: { light: 0xb4deff, main: 0x6fb0ea, dark: 0x4585c8, edge: 0x1f467f },
  brittle: [
    { light: 0xffffff, main: 0xf4fcff, dark: 0xc4e8f4, edge: 0x2c6480 },
    { light: 0xf6feff, main: 0xcff2f8, dark: 0x8fd0de, edge: 0x2c6480 },
  ],
};

/** A park with everything in it, first thing in the morning. */
export const playground: ArenaLook = {
  ...lagoon,
  parts: [
    { from: 0, look: springWorks }, { from: 27, look: lagoon }, { from: 70, look: picnicHill },
    { from: 101, look: bellTemple }, { from: 128, look: hotQuarry }, { from: 154, look: iceVault },
  ],
  raft: { light: 0xffd873, main: 0xffad2b, dark: 0xec7f18, edge: 0x9c4b10 },
  water: { top: 0x1fb4ee, deep: 0x0a62b8, foam: 0xffffff, far: 0xb9ecff },
  motes: { color: WHITE, rise: 22 },
  camera: { floor: true },
  landmarks: playgroundLandmarks,
  // Pale and simple, as it has to go with all of them.
  scenery() {
    const clouds = drift([[120, 150, 0.8, 5], [560, 210, 1, 4], [1050, 140, 0.9, 6]], WHITE, 0.75);
    const view = distant([
      sky(0x6cc0fb, 0xa4defb, 0xdcf2fb, 0xfff3df), clouds.view, hills(585, 52, 330, 4, 0xb4dfd8), hills(590, 34, 210, 2, 0x9cdcb4), pool(592, WHITE, 0xa6ecee, 0x66d0e8, 0x35aede),
    ]);
    return { view, update: clouds.update };
  },
};
