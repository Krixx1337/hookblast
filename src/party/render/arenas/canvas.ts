import { Graphics } from 'pixi.js';
import { WHITE } from '../style';
import { court } from './court';
import type { ArenaLook } from './look';
import { cloud, distant, drift, sky } from './scenery';

/** Clean white vinyl under a pale sky, so that the only colour in the room is the players'. */
export const canvas: ArenaLook = {
  ...court,
  solidSkin: 'marble',
  brittleSkin: 'foam',
  solid: { light: 0xffffff, main: 0xf0f4fb, dark: 0xc9d4e8, edge: 0x66769c },
  scenery() {
    const clouds = drift([[160, 190, 0.9, 4], [620, 300, 1.2, 3], [1040, 170, 0.8, 5]], WHITE, 0.7);
    const banks = new Graphics();
    cloud(banks, 250, 640, 1.5);
    cloud(banks, 1010, 640, 1.5);
    return { view: distant([sky(0x7ea6d8, 0x9cc0e6, 0xb9d5ee, 0xd3e5f4), clouds.view, banks]), update: clouds.update };
  },
};
