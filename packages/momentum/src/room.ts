import type { Rect, RoomDefinition } from './types';

const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });

/** Everything sits on a 32 px grid. The floor's top is y 1792. */
export const MOMENTUM_ROOM: RoomDefinition = {
  name: 'Momentum room',
  width: 3584,
  height: 1984,
  fallY: 2112,
  solids: [
    // Shell. Side walls continue below the pit so nothing leaves sideways.
    rect(0, 0, 3584, 64),
    rect(0, 64, 64, 2240),
    rect(3520, 64, 64, 2240),
    // Floors either side of the pit. The left one is the runway.
    rect(64, 1792, 1536, 512),
    rect(1984, 1792, 1536, 512),
    rect(3264, 1664, 256, 128),
    // Pillars, open above and below.
    rect(960, 448, 128, 864),
    rect(2496, 448, 128, 864),
    // Left
    rect(320, 1472, 320, 32),
    rect(64, 1152, 256, 32),
    rect(512, 896, 256, 32),
    rect(192, 544, 256, 32),
    // Centre
    rect(1632, 1376, 320, 32),
    rect(1344, 992, 224, 32),
    rect(2016, 992, 224, 32),
    rect(1664, 576, 256, 64),
    // Right
    rect(2848, 1440, 320, 32),
    rect(3264, 1152, 256, 32),
    rect(2816, 864, 256, 32),
    rect(3136, 544, 256, 32),
  ],
  playerSpawn: { x: 192, y: 1776 },
  droneSpawns: [
    { x: 576, y: 1600 },
    { x: 800, y: 1360 },
    { x: 1200, y: 720 },
    { x: 640, y: 640 },
    { x: 1440, y: 1280 },
    { x: 1792, y: 896 },
    { x: 1792, y: 320 },
    { x: 2240, y: 1408 },
    { x: 2368, y: 704 },
    { x: 2752, y: 1216 },
    { x: 2944, y: 608 },
    { x: 3360, y: 928 },
  ],
  // All at least 1200 px from the player spawn.
  bruiserSpawns: [
    { x: 1472, y: 1760 },
    { x: 2144, y: 1760 },
    { x: 2688, y: 1760 },
    { x: 3136, y: 1760 },
  ],
  crateSpawns: [
    { x: 512, y: 1776 },
    { x: 1088, y: 1776 },
    { x: 480, y: 1456 },
    { x: 160, y: 1136 },
    { x: 640, y: 880 },
    { x: 1456, y: 976 },
    { x: 1792, y: 1360 },
    { x: 2128, y: 976 },
    { x: 1792, y: 560 },
    { x: 2560, y: 1776 },
    { x: 3008, y: 1424 },
    { x: 3392, y: 1648 },
    { x: 2944, y: 848 },
  ],
};
