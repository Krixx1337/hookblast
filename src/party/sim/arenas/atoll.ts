import { LOW_GRAVITY, TILE } from '../tuning';
import type { Arena, Layout } from './arena';
import { box, hold, line, on, over } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const COURT_FLOOR_ROW = 30;

const COURTS: (() => Layout)[] = [
  // Geyser Court: higher ceiling clearance, narrow back-wall geysers for emergency saves, and four staggered anchors.
  () => ({
    // `blocks[0]` must stay the flat solid floor: `volleyball.ts` checks `blocks[0].y` for landing points.
    blocks: [
      box('solid', 0, COURT_FLOOR_ROW, 60, 4),
      box('net', 29, 22, 2, 8),
      box('solid', 0, -1, 60, 8),
      box('solid', -1, -1, 1, 35),
      box('solid', 60, -1, 1, 35),
      hold(11, 19), hold(22, 15), hold(37, 15), hold(48, 19),
    ],
    spawns: [on(21, COURT_FLOOR_ROW), on(10, COURT_FLOOR_ROW), on(38, COURT_FLOOR_ROW), on(49, COURT_FLOOR_ROW)],
    crates: over(13, 23, 36, 46),
    geysers: [
      { x: line(4), y: COURT_FLOOR_ROW * TILE, height: 18 * TILE, width: 2 * TILE },
      { x: line(56), y: COURT_FLOOR_ROW * TILE, height: 18 * TILE, width: 2 * TILE },
    ],
  }),
  // Float Net: upper corner wall bumpers, a low-gravity bubble centered right above the net, and four spike anchors.
  () => ({
    blocks: [
      box('solid', 0, COURT_FLOOR_ROW, 60, 4),
      box('net', 29, 22, 2, 8),
      box('solid', 0, -1, 60, 10),
      box('solid', -1, -1, 1, 35),
      box('solid', 60, -1, 1, 35),
      box('bumper', 0, 9, 3, 3),
      box('bumper', 57, 9, 3, 3),
      hold(10, 18), hold(23, 15), hold(36, 15), hold(49, 18),
    ],
    spawns: [on(21, COURT_FLOOR_ROW), on(10, COURT_FLOOR_ROW), on(38, COURT_FLOOR_ROW), on(49, COURT_FLOOR_ROW)],
    crates: over(13, 23, 36, 46),
    areas: [{ x: line(30), y: 16 * TILE, radius: 220, change: LOW_GRAVITY }],
  }),
];

/** Volley court variants: back-wall rescue geysers with high clearance, or corner bumpers with a low-G net bubble. */
export const atoll: Arena = {
  id: 'atoll',
  name: 'Geyser Court',
  event: 'volley',
  size: SIZE,
  build: roll => COURTS[Math.floor(roll() * COURTS.length)](),
};
