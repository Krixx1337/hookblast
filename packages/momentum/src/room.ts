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
    rect(0, 0, 3584, 96),
    rect(0, 64, 64, 2240),
    rect(3520, 64, 64, 2240),
    // Floors either side of the pit. The left one is the runway.
    rect(64, 1792, 1536, 512),
    rect(1984, 1792, 1536, 512),
    rect(3264, 1664, 256, 128),
    // Pillars, open above and below.
    rect(960, 416, 128, 992),
    rect(2496, 416, 128, 992),
    // Rows of platforms and small blocks. Gaps suit the 380 px hook: from any open spot, something
    // overhead is in reach, and each swing ends within reach of the next anchor.
    // Low row, over the floors and the pit.
    rect(320, 1472, 320, 32),
    rect(736, 1408, 64, 32),
    rect(1280, 1440, 128, 32),
    rect(1632, 1376, 320, 32),
    rect(2176, 1440, 128, 32),
    rect(2848, 1440, 320, 32),
    rect(3360, 1344, 64, 32),
    // Middle row.
    rect(64, 1152, 256, 32),
    rect(512, 1120, 64, 32),
    rect(736, 1088, 64, 32),
    rect(1344, 1088, 224, 32),
    rect(1760, 1024, 64, 32),
    rect(2016, 1088, 224, 32),
    rect(2752, 1120, 64, 32),
    rect(3008, 1120, 64, 32),
    rect(3264, 1088, 256, 32),
    // High row.
    rect(256, 800, 64, 32),
    rect(544, 800, 256, 32),
    rect(1248, 768, 64, 32),
    rect(1536, 736, 64, 32),
    rect(1984, 736, 64, 32),
    rect(2272, 768, 64, 32),
    rect(2784, 800, 256, 32),
    rect(3264, 800, 64, 32),
    // Under the ceiling.
    rect(192, 480, 256, 32),
    rect(704, 448, 64, 32),
    rect(1664, 480, 256, 64),
    rect(1408, 448, 64, 32),
    rect(2112, 448, 64, 32),
    rect(2816, 448, 64, 32),
    rect(3136, 480, 256, 32),
  ],
  playerSpawn: { x: 192, y: 1776 },
  droneSpawns: [
    { x: 576, y: 1600 },
    { x: 864, y: 1248 },
    { x: 1184, y: 640 },
    { x: 608, y: 640 },
    { x: 1504, y: 1280 },
    { x: 1792, y: 864 },
    { x: 1792, y: 320 },
    { x: 2080, y: 1280 },
    { x: 2400, y: 640 },
    { x: 2752, y: 1280 },
    { x: 2976, y: 640 },
    { x: 3392, y: 944 },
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
    { x: 672, y: 784 },
    { x: 1456, y: 1072 },
    { x: 1792, y: 1360 },
    { x: 2128, y: 1072 },
    { x: 1792, y: 464 },
    { x: 2560, y: 1776 },
    { x: 3008, y: 1424 },
    { x: 3392, y: 1648 },
    { x: 2912, y: 784 },
  ],
};
